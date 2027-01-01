import type { Prisma } from "@prisma/client";
import type { AccountPlan, BusinessChange } from "@/lib/mcp/actions/account-requests";
import type { Membership } from "@/lib/mcp/oauth/permissions";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { BUSINESS_PER_MEMBER_PENCE } from "@/lib/progression/business-billing";
import { progressionBillingCollectEnabled, progressionBusinessesEnabled } from "@/lib/progression/flags";
import { isMcpDeliveryLive, isMcpEnabledForUser } from "./mcp-controls";

type Db = Prisma.TransactionClient;
type Operator = Membership & { id: string };
type Change = Extract<BusinessChange, { operation: "progressionMember" }>;
type Saved = NonNullable<Awaited<ReturnType<AccountPlan["apply"]>>["progressionTeam"]>;

function ownerBusiness(user: Operator) {
  if (!progressionBusinessesEnabled() || user.role !== "sales_progressor" || user.agencyId ||
      !user.progressionBusinessId || user.progressionBusinessRole !== "owner") throw new Error();
  return user.progressionBusinessId;
}

// Return the setup state alone. Neither the settings read nor a review needs the credential.
export async function progressionStates(db: Db, businessId: string) {
  const where = { progressionBusinessId: businessId, agencyId: null, isDemo: false,
    role: "sales_progressor", progressionBusinessRole: "progressor" } as const;
  const rows = await db.user.findMany({ where, select: { id: true, updatedAt: true, sessionVersion: true,
    name: true, email: true, deactivatedAt: true, canViewAllFiles: true } });
  const waiting = await db.user.findMany({ where: { ...where, OR: [{ password: null }, { password: "" }] }, select: { id: true } });
  const pendingIds = new Set(waiting.map(r => r.id));
  return new Map(rows.map(row => {
    const pending = pendingIds.has(row.id);
    return [row.id, { ...row, pending, version: hashPayload({ businessId, pending, ...row }) }];
  }));
}

async function assignedWork(db: Db, businessId: string, memberId: string) {
  const tasks = { where: { assignedToId: memberId, transaction: { progressionBusinessId: businessId } },
    select: { id: true, transactionId: true }, orderBy: { id: "asc" as const } };
  const sales = await db.propertyTransaction.findMany({
    where: { progressionBusinessId: businessId, assignedUserId: memberId },
    select: { id: true }, orderBy: { id: "asc" },
  });
  const manual = await db.manualTask.findMany(tasks);
  const chase = await db.chaseTask.findMany(tasks);
  return { sales, manual, chase };
}

async function deliveryEnabled() {
  return process.env.VERCEL_ENV === "production" && await isMcpDeliveryLive();
}

export async function progressionMemberPlan(db: Db, user: Operator, { choice }: Change): Promise<AccountPlan> {
  const businessId = ownerBusiness(user);
  const business = await db.progressionBusiness.findFirstOrThrow({
    where: { id: businessId, mcpEnabled: true, isTsp: false }, select: { name: true, updatedAt: true },
  });
  const target = choice.kind === "invite" ? null : (await progressionStates(db, businessId)).get(choice.memberRef);
  if (choice.kind !== "invite") {
    if (!target || target.id === user.id || choice.version !== target.version ||
        (choice.kind === "reinstate") !== !!target.deactivatedAt ||
        (choice.kind === "resend" || choice.kind === "cancel") !== target.pending) throw new Error();
  }
  const { name, email } = choice.kind === "invite" ? choice : target!;
  if (!name || !safeActivityInput(name) || !safeActivityInput(email) || !safeActivityInput(business.name) ||
      /[\r\n]/.test(name) || email !== email.toLowerCase() || email.length > 255 ||
      !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) throw new Error();
  const existing = choice.kind === "invite" ?
    await db.user.findUnique({ where: { email }, select: { id: true } }) : null;
  const kind = choice.kind;
  const sending = kind === "invite" || kind === "resend";
  const work = target && (kind === "remove" || kind === "cancel") ? await assignedWork(db, businessId, target.id) : null;
  if (kind === "cancel" && work && (work.manual.length || work.chase.length)) throw new Error();
  const live = await deliveryEnabled();
  const delta = kind === "resend" ? 0 : kind === "remove" || kind === "cancel" ? -1 : 1;
  const collect = !!delta && progressionBillingCollectEnabled();
  // A held email is not protection against a real seat being billed by the daily reconciliation.
  if (collect && !live) throw new Error();
  const active = await db.user.count({ where: { progressionBusinessId: businessId, deactivatedAt: null } });
  const seats = Math.max(0, active - 1);
  const price = BUSINESS_PER_MEMBER_PENCE;
  const rate = "£" + (price / 100).toFixed(2);
  const title = {
    invite: "Invite a progressor", resend: "Resend a progressor invitation", cancel: "Cancel a progressor invitation",
    remove: "Remove a progressor", reinstate: "Reinstate a progressor",
  };
  const effect = {
    invite: "An eligible invitation adds a seat immediately, even before acceptance. The new progressor starts with assigned files only.",
    resend: "Send a fresh setup invitation to this pending member. No additional seat.",
    cancel: "Cancel this pending invitation and release the email address. Any assigned sales return to the unassigned queue.",
    remove: "End access and sessions. Release assigned sales, tasks and chases in this business. History stays in TSP.",
    reinstate: "Restore access with the previous file visibility. Released work stays unassigned.",
  };
  const rows = [
    { label: "Business", value: business.name }, { label: "Progressor", value: name }, { label: "Email", value: email },
    { label: "File visibility", value: target?.canViewAllFiles ? "All business files" : "Assigned files only" },
    { label: "Extra seats if applied", value: delta ? seats + " to " + (seats + delta) : seats + " (unchanged)" },
  ];
  if (delta) rows.push({ label: "Monthly seat price", value: rate + " per extra seat. " +
    (collect ? "Billing adjustments may apply. Check Billing in TSP." : "Collection disabled. No billing request.") });
  if (sending) rows.push({ label: "Setup email", value: live ? "One attempt if eligible. Link valid for seven days." : "Held for testing. No email." });
  if (work) rows.push({ label: "Work released", value: "Sales " + work.sales.length + ", tasks " + work.manual.length + ", chases " + work.chase.length });

  return {
    heading: title[kind], bodyLabel: "Effect", body: effect[kind], rows,
    state: { businessId, business, version: target?.version ?? null, work, live, collect, price, seats,
      eligibility: existing && hashPayload(existing) },
    apply: async () => {
      const paths: [string][] = [["/agent/team"], ["/agent/settings/billing"], ["/agent/hub"]];
      const saved: Saved = { businessId, live, collect, member: null };
      const result = { paths, progressionTeam: saved };
      let memberId: string;
      if (choice.kind === "invite") {
        // Do not identify an account in another organisation. No duplicate seat or setup email.
        if (existing) return result;
        const created = await db.user.create({ data: {
          name, email, role: "sales_progressor", agencyId: null, progressionBusinessId: businessId,
          progressionBusinessRole: "progressor", canViewAllFiles: false,
        }, select: { id: true } });
        memberId = created.id;
      } else {
        if (!target) throw new Error();
        memberId = target.id;
        const where = { id: memberId, progressionBusinessId: businessId, agencyId: null, isDemo: false,
          role: "sales_progressor", progressionBusinessRole: "progressor",
          updatedAt: target.updatedAt, sessionVersion: target.sessionVersion, deactivatedAt: target.deactivatedAt } as const;
        if (choice.kind === "remove" || choice.kind === "reinstate") {
          const changed = await db.user.updateMany({ where, data: choice.kind === "remove"
            ? { deactivatedAt: new Date(), sessionVersion: { increment: 1 } } : { deactivatedAt: null } });
          if (changed.count !== 1) throw new Error();
        }
        if (work) {
          const released = await db.propertyTransaction.updateMany({
            where: { progressionBusinessId: businessId, assignedUserId: memberId }, data: { assignedUserId: null },
          });
          if (released.count !== work.sales.length) throw new Error();
          if (choice.kind === "remove") {
            const release = { where: { assignedToId: memberId, transaction: { progressionBusinessId: businessId } },
              data: { assignedToId: null } };
            const manual = await db.manualTask.updateMany(release);
            const chase = await db.chaseTask.updateMany(release);
            if (manual.count !== work.manual.length || chase.count !== work.chase.length) throw new Error();
          }
        }
        if (choice.kind === "cancel") {
          // Reject unexpected dependencies instead of deleting linked work. Email logs retain their own history.
          const { _count } = await db.user.findFirstOrThrow({ where, select: { _count: true } });
          if (Object.entries(_count).some(([key, n]) => key !== "agentEmailLogs" && n > 0)) throw new Error();
          await db.verificationToken.deleteMany({ where: { identifier: email } });
          const cancelled = await db.user.deleteMany({ where: { ...where, OR: [{ password: null }, { password: "" }] } });
          if (cancelled.count !== 1) throw new Error();
        }
      }
      if (sending) {
        const current = (await progressionStates(db, businessId)).get(memberId);
        if (!current?.pending || current.deactivatedAt) throw new Error();
        saved.member = { id: memberId, version: current.version, businessName: business.name };
      }
      return result;
    },
  };
}

export async function finishProgressionTeam(saved: Saved, kind: Change["choice"]["kind"],
    currentOwner: (db: Db) => Promise<Operator>) {
  const { businessId, member } = saved;
  const sending = kind === "invite" || kind === "resend";
  const outcome = {
    membership: kind === "invite" ? "checkTeam" : kind === "resend" ? "unchanged" : "updated",
    setupEmail: sending ? (saved.live ? "unconfirmed" : "held") : "none",
    billing: saved.collect ? "checkBilling" : kind === "resend" ? "unchanged" : "held",
  };
  if (!saved.live || (sending && !member) || !await deliveryEnabled()) return outcome;
  const { prisma } = await import("@/lib/prisma");
  const getContext = () => prisma.$transaction(async db => {
    const actor = await currentOwner(db);
    if (ownerBusiness(actor) !== businessId || !await isMcpEnabledForUser(actor.id)) throw new Error();
    const business = await db.progressionBusiness.findFirstOrThrow({ where: { id: businessId, isTsp: false, mcpEnabled: true },
      select: { name: true } });
    if (!member) return null;
    const person = (await progressionStates(db, businessId)).get(member.id);
    if (!person?.pending || person.deactivatedAt || !person.name || person.version !== member.version ||
        member.businessName !== business.name) throw new Error();
    return { userId: person.id, name: person.name, email: person.email, businessName: business.name };
  });
  await getContext();
  if (saved.collect && progressionBillingCollectEnabled() && await deliveryEnabled()) {
    try {
      const { syncBusinessSubscription } = await import("@/lib/progression/business-stripe");
      const synced = await syncBusinessSubscription(businessId);
      if (synced && kind !== "invite") outcome.billing = "updated";
    } catch { /* Daily billing reconciliation can retry. Do not repeat membership changes. */ }
  }
  if (member && await deliveryEnabled()) {
    const { sendTeammateSetupEmail } = await import("@/lib/emails/teammate-invite");
    const context = await getContext();
    if (context && await sendTeammateSetupEmail(context) && kind === "resend") outcome.setupEmail = "accepted";
  }
  return outcome;
}
