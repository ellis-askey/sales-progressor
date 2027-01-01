import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import { resolveAgentVisibility, resolveInternalVisibility } from "./agent";
import { buildTxWhere } from "./hub";
import { canUseClientCare, readCareBook } from "./client-care";
import { applyCareChange, changes, saveCallback, validateCallback } from "./client-care-changes";
import { assess, careQueue, date, planOf, type Side } from "@/components/focus/client-care/care";
import { isWorkingDay } from "@/lib/emails/working-hours";
import { consumeApprovalOnTx, hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import type { CareContext, CareRequest } from "@/lib/mcp/care-tools-canonical";
import { careContactEdits, saveCareContacts } from "./mcp-care-contacts";

// Client Care needs the user's actual Hub visibility, preference and versioned
// care plans. These are not available to tsp_mcp. Intersect the restricted
// sale IDs with the normal Client Care book before reading the app service.
// No session impersonation and no caller-supplied role, agency or visibility.
async function contextFor(ctx: CareContext, saleRef?: string) {
  const u = ctx.identity;
  if (u.id !== ctx.actor.userId || !canUseClientCare(u.role) ||
      !["director", "negotiator", "sales_progressor"].includes(u.role)) throw new FileRefusal("Client Care unavailable.");
  const agency = u.role !== "sales_progressor";
  if (agency && !u.agencyId) throw new FileRefusal("Client Care unavailable.");
  const ids = await ctx.mcp.withScope(ctx.scope, tx => tx.propertyTransaction.findMany({
    where: { AND: [scopeTransactionWhere(ctx.scope), { status: "active", isDemo: false, ...(saleRef ? { id: saleRef } : {}) }] },
    select: { id: true },
  }));
  const visibility = agency ? await resolveAgentVisibility(u.id, u.agencyId!)
    : resolveInternalVisibility(u.id, u.role, false, u.progressionBusinessId, u.progressionBusinessRole, u.canViewAllFiles);
  const where: Prisma.PropertyTransactionWhereInput = {
    AND: [scopeTransactionWhere(ctx.scope), buildTxWhere(visibility), { id: { in: ids.map(x => x.id) } }],
    isDemo: false, status: "active",
  };
  return { where, userId: u.id, role: u.role, agency, scope: ctx.scope };
}

function record(row: Side, interval: number, day: string) {
  const { state, due, late, missing, last, latest, automated, failed } = assess(row, interval, day);
  const plan = planOf(row);
  const data = {
    saleRef: row.transactionId, address: [row.address, row.town].filter(Boolean).join(", "), side: row.side,
    people: row.people.map(x => ({ contactRef: x.id, name: x.name, hasPhone: !!x.phone, hasEmail: !!x.email })),
    state, due: row.paused ? null : due, workingDaysLate: state === "Overdue" ? late : 0, missing,
    lastPersonal: last?.at ?? null, lastAutomated: automated?.at ?? null, lastEmailFailed: !!failed,
    latest: latest ? { type: latest.kind, date: latest.at, channel: latest.channel } : null,
    interval: row.interval ?? interval, customInterval: row.interval != null,
    preference: row.preference, primary: row.primary, deferredUntil: row.until, reason: row.reason,
  };
  return { ...data, reviewRef: hashPayload({ data, day, key: row.id, version: row.version, people: row.people,
    plan, last: last?.timestamp, latest: latest?.timestamp }) };
}

// Only the same small set of Client Care signals used on the file.
// Never pass notes, message text, subjects, actors, links, IDs or provider data here.
function contactTiming(a: ReturnType<typeof assess>) {
  const { row, last } = a;
  const signal = (event: Side["events"][number]) => {
    const { kind, at, channel, emailStatus } = event;
    const medium = kind === "attempt" ? "call attempt" :
      channel ?? (kind === "personal" ? "introduction call" : "record");
    const reason = kind === "attempt" ? "Attempt only. A retry date is separate." :
      kind === "incoming" ? "Incoming contact." : kind === "auto" ? "Automated update." :
      kind === "failed" ? "A failed or bounced contact does not count." :
      medium === "voicemail" ? "Recorded as a voicemail left for the client." :
      medium === "email" ? "Recorded as a personal email. This alone does not prove delivery." :
      "Recorded as personal contact.";
    return { date: at, type: kind, medium, countsAsPersonal: kind === "personal", reason,
      ...(emailStatus ? { emailStatus } : {}) };
  };
  return {
    basis: row.paused ? "paused" : row.until ? "deferred" : last ? "personal" : "first_contact",
    started: row.started, lastPersonal: last ? signal(last) : null,
    nextContact: row.paused ? "Paused. No active contact deadline." :
      row.until ? "A separate date is set for this side." :
      last ? "The working-day interval runs from the last personal contact." :
      "First contact is due one working day after this side started.",
    recent: row.events.filter(e => e.kind !== "progress" && e.kind !== "note").slice(0, 20).map(signal),
  };
}

export async function careList(ctx: CareContext, saleRef: string | undefined, view: string, offset: number, limit: number) {
  const access = await contextFor(ctx, saleRef);
  const { day, interval, rows } = await readCareBook(access, { summary: true, contactSignals: !!saleRef });
  const ordered = careQueue(rows.map(row => assess(row, interval, day)), view);
  const items = ordered.slice(offset, offset + limit).map(a => ({
    ...record(a.row, interval, day), ...(saleRef ? { contactTiming: contactTiming(a) } : {}),
  }));
  return { day, defaultInterval: interval, view, totalSides: ordered.length, items,
    nextOffset: offset + items.length < ordered.length ? offset + items.length : null };
}

function refuse(message: string): never { throw new FileRefusal(message); }

export async function planCare(ctx: CareContext, request: CareRequest,
  locked?: { access: Awaited<ReturnType<typeof contextFor>>; db: Prisma.TransactionClient; round: string | null }) {
  const { operation, saleRef, side, note, date: due, contactRefs, interval } = request;
  const access = locked?.access ?? await contextFor(ctx, saleRef);
  const book = await readCareBook(access, { summary: true, transactionId: saleRef }, locked);
  const row = book.rows.find(r => r.transactionId === saleRef && r.side === side);
  if (!row) refuse("This side of the sale is unavailable in Client Care.");
  const snapshot = record(row, book.interval, book.day);
  if (snapshot.reviewRef !== request.reviewRef) refuse("The client record has changed. Review the latest details.");
  const key = String(row.id);
  const plan = planOf(row);
  const lines = [
    { label: "Property", value: snapshot.address }, { label: "Side", value: side },
    { label: "Current contacts", value: row.people.map(x => x.name).join(", ") || "None" },
    { label: "Current schedule", value: snapshot.due ?? "Paused" },
  ];
  const contacts = operation === "update_contacts";
  if (contacts !== (request.people !== undefined)) refuse("Only include contact details for a contact change.");
  const people = contacts ? careContactEdits(row, request, lines) : undefined;
  const callback = operation === "promise_callback";
  const changesDate = operation === "defer" || callback;
  if (changesDate !== !!due || (operation === "set_interval") !== !!interval || callback !== !!contactRefs ||
      (note && !["pause", "defer", "promise_callback"].includes(operation))) refuse("Include only the details for this action.");
  if (due && (!isWorkingDay(date(due)) || due < book.day || (callback && due === book.day))) {
    refuse(callback ? "Choose a future working day for the call." : "Choose a working day from today onwards.");
  }
  if (note) lines.push({ label: callback ? "Phone note" : "Reason", value: note });
  let consequence: string;
  if (contacts) {
    const newAddress = people?.some(p => p.email && p.email !== row.people.find(c => c.id === p.contactRef)?.email);
    consequence = "Save these contact details together. " +
      (newAddress ? "Future messages and portal invitations may go to the new address. " : "") +
      "No message or invitation will be sent now.";
  } else if (callback) {
    if (!contactRefs?.length || !note || !due) refuse("Select the people you spoke to and provide a phone note and callback date.");
    const clients = row.people.filter(p => p.id && contactRefs.includes(p.id));
    if (clients.length !== contactRefs.length) refuse("Choose each current contact on this side once.");
    lines.push({ label: "Call back", value: clients.map(c => c.name).join(", ") }, { label: "Due", value: due });
    consequence = "Record the phone conversation that took place and create a linked to-do for you. No message will be sent.";
  } else if (operation === "pause") {
    if (!note) refuse("Give the reason for pausing.");
    Object.assign(plan, { paused: true, until: undefined, reason: note });
    consequence = "Pause this side’s Client Care schedule. This does not stop automated emails.";
  } else if (operation === "defer") {
    Object.assign(plan, { paused: false, until: due, reason: note });
    consequence = "Defer this side’s next contact to " + due + ". Later personal contact can restart the schedule.";
  } else if (operation === "resume") {
    if (!plan.paused && !plan.until) refuse("This schedule is already running.");
    Object.assign(plan, { paused: false, until: undefined, reason: undefined });
    consequence = "Remove the pause or deferral and return to the usual contact schedule.";
  } else {
    plan.interval = interval;
    consequence = interval ? "Set this side’s contact interval to " + interval + " working days."
      : "Return this side to the default interval of " + book.interval + " working days.";
  }
  const binding = {
    action: "manage_client_care", saleId: saleRef, agencyId: ctx.identity.agencyId ?? ctx.identity.progressionBusinessId ?? ctx.actor.agency,
    payloadHash: hashPayload(request), stateVersion: hashPayload({ key, snapshot, lines, consequence }),
  };
  return { access, lines, consequence, binding, plan, key, people, version: row.version ?? 0 };
}

export async function executeCare(ctx: CareContext, request: CareRequest, ref: string) {
  const prepared = await planCare(ctx, request);
  const { access, binding } = prepared;
  const sale = await prisma.propertyTransaction.findFirst({
    where: { AND: [access.where, { id: request.saleRef }] },
    select: { id: true, agentUserId: true, assignedUserId: true },
  });
  if (!sale || !(await ctx.canOpen(sale))) refuse("Client Care unavailable.");
  return prisma.$transaction(async tx => {
    const [locked] = await tx.$queryRaw<{activeBuyerRoundId: string | null}[]>`
      SELECT "activeBuyerRoundId" FROM "PropertyTransaction" WHERE id = ${sale.id} FOR UPDATE`;
    if (!locked) refuse("Client Care unavailable.");
    if (request.operation === "update_contacts") {
      // Re-read Client Care only after locking the file and its contacts.
      await tx.$queryRaw`SELECT id FROM "Contact" WHERE "propertyTransactionId" = ${sale.id} ORDER BY id FOR UPDATE`;
    }
    const fresh = await planCare(ctx, request, { access, db: tx, round: locked.activeBuyerRoundId });
    if (fresh.binding.stateVersion !== binding.stateVersion) refuse("The client record changed. Review it again.");
    const result = await consumeApprovalOnTx(tx, {
      actorUserId: ctx.actor.userId, executingGrantId: ctx.actor.grantId, ref, expected: fresh.binding, idempotencyKey: "client-care:" + ref,
    }, async db => {
      if (request.operation === "update_contacts") {
        if (!fresh.people) refuse("Check the current contacts before making changes.");
        await saveCareContacts(db, fresh.access.scope, fresh.access.userId, request, fresh.people);
        return "Saved the reviewed contact details. No email or invitation was sent.";
      }
      if (request.operation === "promise_callback") {
        const { contactRefs, date, note } = request;
        const side = validateCallback(fresh.key, contactRefs!, date!, note!);
        await saveCallback(db, fresh.access, side, fresh.key, contactRefs!, date!, note!);
        return "Phone call recorded and a linked callback to-do created.";
      }
      const change = changes.parse({ id: fresh.key, version: fresh.version, plan: fresh.plan });
      await applyCareChange(db, fresh.access.where, fresh.access.userId, change);
      return "Client Care schedule updated.";
    });
    if ("replay" in result) refuse("This approval has already been used. Check the client record.");
    return result.result;
  });
}
