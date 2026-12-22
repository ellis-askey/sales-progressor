import { prisma } from "@/lib/prisma";
import { pushToContact } from "@/lib/services/push";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { createNotification } from "@/lib/services/notifications";
import { maybeUnlockExchangeGate, maybeLockExchangeGate } from "@/lib/services/milestones";
import { requiredParties } from "@/lib/checkpoints/blocking";
// A client confirm rings the bell of BOTH the file's people — the assigned
// progressor and the agent/CM, deduped (founder Rule B, 2026-11-10; was the
// single serviceType-switched "overseer", which cut the in-house progressor
// out of checkpoint confirms on self-managed files).
import { filePeopleIds } from "@/lib/services/file-people";
import type { CheckpointAudience, CheckpointParty, Prisma, PrismaClient } from "@prisma/client";

// I-1B injectable-db contract (shared by the UI server actions and the restricted MCP
// transaction). Defaults to the app singleton so the ordinary application path is
// byte-identical; the MCP write path passes its scoped restricted-role tx so the row
// write AND the exchange-gate effect commit atomically under RLS (the gate helpers already
// accept a tx). Cross-user notifications (file-people bell) + the client push can't run on
// the restricted role, so they are the CALLER's post-commit concern (see each fn).
type InjectableDb = Prisma.TransactionClient | PrismaClient;
// Pass the injected tx straight through to the gate helpers; undefined on the singleton path.
const gateTx = (db: InjectableDb): Prisma.TransactionClient | undefined => (db === prisma ? undefined : (db as Prisma.TransactionClient));

// Per-file "Checkpoints" (client-facing: "Things to confirm") — critique #21+#23.
// The team creates them; anyone can be confirmed by the team at any time, and a
// checkpoint can additionally be shown to a side's portal so that client can
// confirm it too. See the interactive prototype for the full UX.

export type CheckpointConfirmer =
  | { kind: "user"; id: string; name: string }
  | { kind: "contact"; id: string; name: string };

export type CheckpointConfirmationView = {
  party: string;
  byName: string;
  byKind: "user" | "contact";
  eventDate: string | null;
  at: string;
};

export type CheckpointView = {
  id: string;
  label: string;
  showTo: CheckpointAudience;
  targetDate: string | null;
  blocksExchange: boolean;
  lastNudgedAt: string | null;
  requiredParties: string[];
  confirmations: CheckpointConfirmationView[];
  isComplete: boolean;
  // Whether that side's client currently has push (drives whether Nudge shows).
  pushVendor: boolean;
  pushPurchaser: boolean;
};

export async function listCheckpoints(transactionId: string): Promise<CheckpointView[]> {
  const rows = await prisma.checkpoint.findMany({
    where: { transactionId, archivedAt: null },
    orderBy: { createdAt: "desc" },
    include: { confirmations: true },
  });

  // Push availability per side — a client can only be nudged if they have a live
  // portal subscription. A stale row can exist, but count > 0 is the gate.
  const contacts = await prisma.contact.findMany({
    where: { propertyTransactionId: transactionId, roleType: { in: ["vendor", "purchaser"] } },
    select: { roleType: true, _count: { select: { pushSubscriptions: true } } },
  });
  const pushBySide: Record<string, boolean> = { vendor: false, purchaser: false };
  for (const c of contacts) {
    if ((c._count.pushSubscriptions ?? 0) > 0) pushBySide[c.roleType] = true;
  }

  return rows.map((r) => {
    const req = requiredParties(r.showTo);
    const done = new Set<string>(r.confirmations.map((c) => c.party));
    return {
      id: r.id,
      label: r.label,
      showTo: r.showTo,
      targetDate: r.targetDate ? r.targetDate.toISOString() : null,
      blocksExchange: r.blocksExchange,
      lastNudgedAt: r.lastNudgedAt ? r.lastNudgedAt.toISOString() : null,
      requiredParties: req,
      confirmations: r.confirmations.map((c) => ({
        party: c.party,
        byName: c.confirmedByName,
        byKind: (c.confirmedByContactId ? "contact" : "user") as "contact" | "user",
        eventDate: c.eventDate ? c.eventDate.toISOString() : null,
        at: c.createdAt.toISOString(),
      })),
      isComplete: req.every((p) => done.has(p)),
      pushVendor: pushBySide.vendor,
      pushPurchaser: pushBySide.purchaser,
    };
  });
}

export async function createCheckpoint(input: {
  transactionId: string;
  label: string;
  showTo: CheckpointAudience;
  targetDate?: string | null;
  blocksExchange?: boolean;
  createdById: string | null;
}, db: InjectableDb = prisma): Promise<{ id: string }> {
  const label = input.label.trim();
  if (!label) throw new Error("A checkpoint needs a label");
  const cp = await db.checkpoint.create({
    data: {
      transactionId: input.transactionId,
      label,
      showTo: input.showTo,
      targetDate: input.targetDate ? new Date(input.targetDate) : null,
      blocksExchange: input.blocksExchange ?? false,
      createdById: input.createdById,
    },
    select: { id: true, blocksExchange: true },
  });
  // A fresh "must be done before exchange" checkpoint can re-shut an open gate.
  if (cp.blocksExchange) {
    await maybeLockExchangeGate(input.transactionId, "vendor", gateTx(db));
    await maybeLockExchangeGate(input.transactionId, "purchaser", gateTx(db));
  }
  return { id: cp.id };
}

export type ConfirmCheckpointResult = {
  // false when the checkpoint was missing/archived or the party had already confirmed (no-op).
  changed: boolean;
  nowComplete: boolean;
  blocksExchange: boolean;
  gateOpened: boolean;
  // Populated only when a CONTACT confirmed AND notifications were deferred (opts.deferNotifications):
  // the file-people bell targets the caller must fire post-commit (cross-user writes can't run on
  // the restricted role). Null otherwise.
  pendingClientNotify: { userIds: string[]; contactName: string; label: string; transactionId: string } | null;
};

export async function confirmCheckpoint(input: {
  checkpointId: string;
  party: CheckpointParty;
  by: CheckpointConfirmer;
  eventDate?: string | null;
}, db: InjectableDb = prisma, opts?: { deferNotifications?: boolean }): Promise<ConfirmCheckpointResult> {
  const cp = await db.checkpoint.findUnique({
    where: { id: input.checkpointId },
    include: {
      confirmations: { select: { party: true } },
      transaction: { select: { id: true, serviceType: true, assignedUserId: true, agentUserId: true } },
    },
  });
  if (!cp || cp.archivedAt) return { changed: false, nowComplete: false, blocksExchange: false, gateOpened: false, pendingClientNotify: null };
  // One confirmation per party — idempotent no-op if already there.
  if (cp.confirmations.some((c) => c.party === input.party)) {
    const req0 = requiredParties(cp.showTo);
    const done0 = new Set<string>(cp.confirmations.map((c) => c.party));
    return { changed: false, nowComplete: req0.every((p) => done0.has(p)), blocksExchange: cp.blocksExchange, gateOpened: false, pendingClientNotify: null };
  }

  await db.checkpointConfirmation.create({
    data: {
      checkpointId: cp.id,
      party: input.party,
      confirmedByUserId: input.by.kind === "user" ? input.by.id : null,
      confirmedByContactId: input.by.kind === "contact" ? input.by.id : null,
      confirmedByName: input.by.name,
      eventDate: input.eventDate ? new Date(input.eventDate) : null,
    },
  });

  const req = requiredParties(cp.showTo);
  const done = new Set<string>(cp.confirmations.map((c) => c.party));
  done.add(input.party);
  const nowComplete = req.every((p) => done.has(p));

  // Completing a blocking checkpoint may open the exchange gate. Runs on the SAME db (the MCP
  // path passes its restricted tx, so the gate decision sees this just-written confirmation and
  // commits atomically with it; the gate helper itself still accounts for every OTHER blocker).
  let gateOpened = false;
  if (nowComplete && cp.blocksExchange) {
    const actor = input.by.kind === "user" ? input.by.id : null;
    // gateOpened reflects whether the canonical gate helper ACTUALLY opened the gate — it returns
    // false while ANY other blocker remains (another open blocking checkpoint, or an unmet
    // blocksExchange milestone). Previously this was hardcoded true whenever a blocking checkpoint
    // completed, so confirming one of several blockers wrongly reported the gate as opened when it
    // was still held shut (Phase 2 defect 4). Exchange is joint, so either side flipping counts.
    const openedVendor = await maybeUnlockExchangeGate(cp.transaction.id, "vendor", actor, gateTx(db));
    const openedPurchaser = await maybeUnlockExchangeGate(cp.transaction.id, "purchaser", actor, gateTx(db));
    gateOpened = openedVendor || openedPurchaser;
  }

  // A client confirming rings the bell of both the file's people (Rule B). On the restricted
  // path this is DEFERRED (a cross-user Notification write can't run as tsp_mcp) — returned so the
  // caller fires it post-commit via the same canonical createNotification.
  if (input.by.kind === "contact") {
    const userIds = filePeopleIds(cp.transaction);
    if (opts?.deferNotifications) {
      return { changed: true, nowComplete, blocksExchange: cp.blocksExchange, gateOpened, pendingClientNotify: { userIds, contactName: input.by.name, label: cp.label, transactionId: cp.transaction.id } };
    }
    for (const uid of userIds) {
      await createNotification({
        userId: uid,
        type: "checkpoint_confirmed",
        transactionId: cp.transaction.id,
        payload: { contactName: input.by.name, checkpointLabel: cp.label },
      });
    }
  }
  return { changed: true, nowComplete, blocksExchange: cp.blocksExchange, gateOpened, pendingClientNotify: null };
}

export async function unconfirmCheckpoint(input: { checkpointId: string; party: CheckpointParty }): Promise<void> {
  const cp = await prisma.checkpoint.findUnique({
    where: { id: input.checkpointId },
    select: { transactionId: true, blocksExchange: true },
  });
  if (!cp) return;
  await prisma.checkpointConfirmation.deleteMany({ where: { checkpointId: input.checkpointId, party: input.party } });
  // Reopening a blocking checkpoint can re-lock the gate.
  if (cp.blocksExchange) {
    await maybeLockExchangeGate(cp.transactionId, "vendor");
    await maybeLockExchangeGate(cp.transactionId, "purchaser");
  }
}

export async function archiveCheckpoint(checkpointId: string, db: InjectableDb = prisma): Promise<{ archived: boolean; blocksExchange: boolean }> {
  const cp = await db.checkpoint.findUnique({
    where: { id: checkpointId },
    select: { transactionId: true, blocksExchange: true },
  });
  if (!cp) return { archived: false, blocksExchange: false };
  await db.checkpoint.update({ where: { id: checkpointId }, data: { archivedAt: new Date() } });
  // Removing a blocking checkpoint may unblock the gate.
  if (cp.blocksExchange) {
    await maybeUnlockExchangeGate(cp.transactionId, "vendor", null, gateTx(db));
    await maybeUnlockExchangeGate(cp.transactionId, "purchaser", null, gateTx(db));
  }
  return { archived: true, blocksExchange: cp.blocksExchange };
}

// Nudge a client to confirm — push only, for now. Returns delivered=0 when the
// client has no live subscription (the UI hides the option in that case, but we
// stay safe if it's called anyway). No email fallback yet (future).
export async function nudgeCheckpoint(input: {
  checkpointId: string;
  side: "vendor" | "purchaser";
}, db: InjectableDb = prisma, opts?: { deliver?: boolean }): Promise<{ delivered: number; held?: boolean; hadSubscription?: boolean }> {
  const deliver = opts?.deliver ?? true;
  const cp = await db.checkpoint.findUnique({
    where: { id: input.checkpointId },
    select: { id: true, label: true, transactionId: true },
  });
  if (!cp) return { delivered: 0 };
  // Dead-round guard: on a relisted file both the live buyer and the superseded
  // (fallen-through) buyer are roleType 'purchaser' with a portalToken, so an
  // unscoped findFirst could nudge the past buyer. Resolve the active round and
  // pick the active-round contact via isActiveRoundContact (which also keeps
  // legacy null-round contacts, so pre-rounds files are unaffected).
  const tx = await db.propertyTransaction.findUnique({
    where: { id: cp.transactionId },
    select: { activeBuyerRoundId: true },
  });
  const candidates = await db.contact.findMany({
    where: { propertyTransactionId: cp.transactionId, roleType: input.side, portalToken: { not: null } },
    select: { id: true, portalToken: true, roleType: true, buyerRoundId: true },
  });
  const contact = candidates.find((c) => isActiveRoundContact(c, tx?.activeBuyerRoundId ?? null)) ?? null;
  if (!contact?.portalToken) return { delivered: 0, hadSubscription: false };
  // The push is EXTERNAL — the MCP path passes deliver=false under the staging intercept, holding
  // it (nothing sent). The lastNudgedAt stamp still records the nudge either way.
  let delivered = 0;
  let held = false;
  if (deliver) {
    const res = await pushToContact(contact.id, {
      title: "Confirmation needed",
      body: `Please confirm: ${cp.label}`,
      url: `/portal/${contact.portalToken}`,
    });
    delivered = res.delivered;
  } else {
    held = true;
  }
  await db.checkpoint.update({ where: { id: cp.id }, data: { lastNudgedAt: new Date() } });
  return { delivered, held, hadSubscription: true };
}
