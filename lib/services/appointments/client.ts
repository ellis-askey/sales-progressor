import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { check, type Access, type DB } from "./access";
import { asSlot, options, snapshot, type DirectTarget } from "./direct";
import { applyChange } from "./direct-change";
import { withAppointment, hostScope } from "./scoped";
import { locked } from "./direct";
import { loadPolicy } from "./settings";
import { grantDigest, seal, unseal } from "./records";
import { media } from "./meeting-link";
import { contents } from "./jobs";
import { connectedFlow } from "./test-boundary";
import { parsePortalSettings } from "@/lib/portal/settings";
import { todayInLondon } from "@/lib/todo/recurrence";

type Credential = { kind: "portal" | "link"; token: string };
const action = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("read"), forAppointment: z.string().length(64).optional() }),
  z.strictObject({ action: z.literal("refresh") }),
  z.strictObject({ action: z.literal("again"), revision: z.string().length(64) }),
  z.strictObject({ action: z.enum(["join", "cancel", "callback"]), revision: z.string().length(64) }),
  z.strictObject({
    action: z.enum(["book", "move"]),
    revision: z.string().length(64),
    start: z.iso.datetime(),
    question: z.string().trim().max(500),
  }),
]);
// Only the opposite party's projection is possible when this person has no invitation.
export async function otherForPortal(client: PrismaClient, token: string) {
  check(connectedFlow() && token, "denied");
  const person = await client.contact.findFirst({
    where: { portalToken: token, portalEligible: true, isPrincipal: true },
    select: {
      id: true,
      roleType: true,
      buyerRoundId: true,
      propertyTransactionId: true,
      transaction: { select: { agentUserId: true, assignedUserId: true } },
    },
  });
  check(person && ["vendor", "purchaser"].includes(person.roleType), "denied");
  const id = person.transaction.assignedUserId ?? person.transaction.agentUserId;
  check(id, "denied");
  return locked(
    client,
    await hostScope(client, id),
    {
      transactionId: person.propertyTransactionId,
      contactId: person.id,
      buyerRoundId: person.buyerRoundId,
      side: person.roleType,
    },
    async (db, access) => {
      check(
        await db.contact.findFirst({
          where: { id: person.id, portalToken: token, portalEligible: true },
          select: { id: true },
        }),
        "denied",
      );
      const { settings } = await loadPolicy(db, access.binding);
      if (settings.portal && settings.enabled) return opposite(db, access, settings.otherParty);
    },
  );
}
async function opposite(db: DB, access: Access, visibility: string) {
  if (visibility === "private") return;
  const { transactionId, side, ...binding } = access.binding;
  const other = side === "vendor" ? "purchaser" : "vendor";
  const sale = await db.propertyTransaction.findUniqueOrThrow({
    where: { id: transactionId },
    select: { activeBuyerRoundId: true },
  });
  const row = await db.appointment.findFirst({
    where: {
      ...binding,
      transactionId,
      side: other,
      buyerRoundId: other === "vendor" ? null : sale.activeBuyerRoundId,
      reviewRequiredAt: null,
      contact: { isPrincipal: true, roleType: other },
    },
    orderBy: { createdAt: "desc" },
    select: { status: true, occurrences: { where: { state: "confirmed" }, select: { startsAt: true } } },
  });
  if (!row || !(row.status === "invited" || row.status === "booked" || row.status === "completed")) return;
  return {
    party: other === "vendor" ? ("Seller" as const) : ("Buyer" as const),
    status:
      row.status === "booked"
        ? "Appointment booked"
        : row.status === "completed"
          ? "Completed"
          : "Awaiting booking",
    date:
      visibility === "date"
        ? row.occurrences[0]?.startsAt.toLocaleDateString("en-GB", {
            dateStyle: "long",
            timeZone: "Europe/London",
          })
        : undefined,
  };
}

async function project(db: DB, access: Access, target: DirectTarget, now: Date, portal: boolean) {
  const state = await snapshot(db, access, target, now);
  const { occurrence: o, row, policy } = state;
  check(row && ["invited", "booked"].includes(row.status) && (!portal || policy.portal), "denied");
  const data = await db.appointment.findFirstOrThrow({
    where: { id: row.id, ...access.binding },
    select: {
      contact: { select: { name: true, email: true, portalSettings: true } },
      host: { select: { name: true } },
      transaction: { select: { propertyAddress: true, agency: { select: { name: true } } } },
    },
  });
  check(data.contact && data.host, "denied");
  const slot = o && o.state === "confirmed" ? asSlot(o) : null;
  const offer = state.connected && (!o || o.startsAt > now) ? await options(db, access, state, now) : null;
  const days = new Map<string, ReturnType<typeof asSlot>[]>();
  for (const item of offer?.slots ?? []) {
    const date = todayInLondon(new Date(item.id));
    if (!days.has(date)) days.set(date, []);
    days.get(date)!.push(item);
  }
  const canManage = state.connected && (!o || o.startsAt > now);
  return {
    // Identifies the same appointment across grant rotation. This confers no access.
    reference: grantDigest("appointment:" + row.id),
    revision: grantDigest(JSON.stringify(state.stamp)),
    slot,
    canManage,
    side: target.side === "vendor" ? ("sale" as const) : ("purchase" as const),
    name: data.contact.name,
    email: data.contact.email ?? "",
    accent: parsePortalSettings(data.contact.portalSettings).accent ?? undefined,
    address: data.transaction.propertyAddress,
    host: {
      name: data.host.name,
      agency: data.transaction.agency.name,
      medium: media[o?.platform ?? policy.platform],
      duration: o ? (+o.endsAt - +o.startsAt) / 60000 : (offer?.duration ?? policy.durationMin),
    },
    question: row.questionCiphertext ? unseal("question:" + row.id, row.questionCiphertext) : "",
    days: Array.from(days, ([date, slots]) => ({ date, slots, label: slots[0].day })),
    other: portal ? await opposite(db, access, policy.otherParty) : undefined,
  };
}
export type ClientView = Awaited<ReturnType<typeof project>>;
export type ClientResult = {
  view?: ClientView;
  issue?:
    | "expired"
    | "withdrawn"
    | "requested"
    | "invalid"
    | "contact"
    | "pending"
    | "cancelled"
    | "busy"
    | "offline";
  join?: string;
  management?: string;
  syncId?: string;
};

export async function clientAction(
  client: PrismaClient,
  auth: Credential,
  input: unknown,
): Promise<ClientResult> {
  check(connectedFlow(), "disabled");
  const req = action.parse(input);
  const portal = auth.kind === "portal";
  check(typeof auth.token === "string" && auth.token.length > 0 && auth.token.length <= 1024, "denied");
  // A short-lived receipt is issued only to the browser which cancelled.
  // Neither the old email link nor this receipt can read the cancelled call.
  if (!portal && auth.token.startsWith("pending.") && req.action === "read") {
    const [id, occurrenceId, expiry, email] = JSON.parse(
      unseal("pending", Buffer.from(auth.token.slice(8), "base64url")),
    );
    if (req.forAppointment && req.forAppointment !== grantDigest("appointment:" + id))
      return { issue: "withdrawn" };
    return withAppointment<ClientResult>(client, id, async (db, access, target, now) => {
      const row = await db.appointment.findUniqueOrThrow({
        where: { id },
        select: { contact: { select: { email: true } }, reviewRequiredAt: true },
      });
      check(expiry > +now && email && email === row.contact?.email?.trim(), "denied");
      const slot = await db.appointmentOccurrence.findFirstOrThrow({
        where: { id: occurrenceId, appointmentId: id },
      });
      if (row.reviewRequiredAt && slot.state === "held") return { issue: "pending" };
      if (slot.state !== "confirmed") return { issue: "withdrawn" };
      const job = await db.appointmentJob.findFirstOrThrow({
        where: {
          appointmentId: id,
          kind: { in: ["confirm", "move"] },
          state: { in: ["waiting", "running", "done", "captured"] },
        },
        orderBy: { id: "desc" },
      });
      const p = contents(job);
      check(p.occurrence === occurrenceId && p.email === email, "denied");
      return { view: await project(db, access, target, now, false), management: p.token };
    });
  }
  if (req.action === "again") {
    const [id, version, expiry, email] = JSON.parse(
      unseal("rebook:" + req.revision, Buffer.from(auth.token, "base64url")),
    );
    return withAppointment(client, id, async (db, access, target, now) => {
      const state = await snapshot(db, access, target, now);
      check(
        expiry > +now &&
          state.connected &&
          state.row?.id === id &&
          state.row?.version === version &&
          state.row?.status === "cancelled",
        "denied",
      );
      const contact = await db.contact.findUniqueOrThrow({ where: { id: target.contactId } });
      check(email && email === contact.email?.trim(), "denied");
      const next = await applyChange(db, access, target, now, "booking_link", {
        target,
        stamp: state.stamp,
        requestId: "again:" + id,
        change: { action: "invite" },
      });
      const job = await db.appointmentJob.findFirstOrThrow({
        where: { appointmentId: next.receipt.id, kind: "invite" },
      });
      return { view: await project(db, access, target, now, false), management: contents(job).token };
    });
  }
  const digest = Buffer.from(grantDigest(auth.token), "hex");
  const where = portal
    ? {
        contact: { portalToken: auth.token, portalEligible: true, isPrincipal: true },
        status: { in: ["invited", "booked"] as ("invited" | "booked")[] },
      }
    : { grants: { some: { tokenDigest: digest } } };
  const owner = await client.appointment.findFirst({ where, select: { id: true } });
  check(owner, "denied");
  // A second tab may have opened a different buyer's or seller's link in
  // this browser. Never hydrate the original tab with that cookie's details.
  if (req.action === "read" && req.forAppointment && req.forAppointment !== grantDigest("appointment:" + owner.id))
    return { issue: "withdrawn" };
  return withAppointment<ClientResult>(client, owner.id, async (db, access, target, now) => {
    const row = await db.appointment.findFirst({
      where: { ...where, id: owner.id, ...access.binding },
      select: {
        id: true,
        reviewRequiredAt: true,
        status: true,
        contact: { select: { email: true } },
        grants: { where: { tokenDigest: digest } },
      },
    });
    check(row, "denied");
    const source = portal ? "portal" : "booking_link";
    const g = row.grants[0];
    if (!portal) {
      check(g, "denied");
      if (g.revokedAt || g.consumedAt) return { issue: "withdrawn" };
      const job = await db.appointmentJob.findFirst({
        where: {
          appointmentId: row.id,
          dedupeKey: { endsWith: ":" + g.id },
          kind: { in: ["invite", "confirm", "move"] },
          state: { in: ["waiting", "running", "done", "captured", "review"] },
        },
      });
      const p = job && contents(job);
      check(p && p.grant === g.id && p.email && p.email === row.contact?.email?.trim(), "denied");
      if (g.expiresAt <= now) {
        if (req.action !== "refresh" || g.purpose !== "book")
          return { issue: g.purpose === "book" ? "expired" : "withdrawn" };
        const state = await snapshot(db, access, target, now);
        await applyChange(db, access, target, now, source, {
          target,
          stamp: state.stamp,
          requestId: "refresh:" + g.id,
          change: { action: "resend" },
        });
        return { issue: "requested" };
      }
      check(g.purpose === "book" ? row.status === "invited" : row.status === "booked", "denied");
    }
    const state = await snapshot(db, access, target, now);
    check(state.row?.id === row.id && (!portal || state.policy.portal), "denied");
    if (req.action === "read") return { view: await project(db, access, target, now, portal) };
    check(req.action !== "refresh" && req.revision === grantDigest(JSON.stringify(state.stamp)), "stale");
    const o = state.occurrence;
    if (req.action === "join") {
      check(o && o.state === "confirmed" && o.endsAt > now, "stale");
      const slot = await db.appointmentOccurrence.findUniqueOrThrow({ where: { id: o.id } });
      check(slot.joinLinkCiphertext, "review");
      return { join: unseal("join:" + o.id, slot.joinLinkCiphertext) };
    }
    check(state.connected && (!o || o.startsAt > now), "denied");
    if (req.action === "callback") {
      const id = "appointment-callback:" + row.id,
        b = access.binding;
      await db.manualTask.upsert({
        where: { id },
        update: {},
        create: {
          id,
          agencyId: b.operatorAgencyId,
          createdById: b.hostUserId,
          assignedToId: b.hostUserId,
          transactionId: b.transactionId,
          title: "Call client about video appointment",
          dueDate: now,
        },
      });
      return { issue: "contact" };
    }
    check(req.action === "cancel" || req.action === "book" || req.action === "move", "invalid");
    const change =
      "start" in req ? { action: req.action, start: req.start, link: "" } : { action: "cancel" as const };
    const result = await applyChange(
      db,
      access,
      target,
      now,
      source,
      { target, stamp: state.stamp, requestId: "client:" + req.revision, change },
      "question" in req ? req.question : undefined,
    );
    if (result.pending)
      return {
        issue: "pending",
        syncId: result.receipt.id,
        management: portal
          ? undefined
          : "pending." +
            seal(
              "pending",
              JSON.stringify([
                row.id,
                result.receipt.occurrenceId,
                +now + 900000,
                row.contact?.email?.trim(),
              ]),
            ).toString("base64url"),
      };
    if (req.action === "cancel")
      return {
        issue: "cancelled",
        management: seal(
          "rebook:" + req.revision,
          JSON.stringify([row.id, result.receipt.version, +now + 900000, row.contact?.email?.trim()]),
        ).toString("base64url"),
      };
    return {
      view: await project(db, access, target, now, portal),
      management: portal ? undefined : result.management,
    };
  });
}
