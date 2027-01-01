// lib/mcp/repo/canonical-write.ts
//
// I-5a canonical writes: notes, telephone records, manual tasks and follow-up
// reminders, written to the REAL tables through the RESTRICTED role via the
// canonical services (createNote / createLinkedTask, dependency-injected with the
// restricted client) — NOT reimplemented. Each runs through the persistent
// idempotency path (I-4) and is audited (attempted / completed / failed) in its own
// transaction. Plus the milestone-confirmation PREVIEW, grounded in the ACTUAL
// business rules (prerequisites, exchange gate, the real counterpart map) — it computes
// the real consequences (next-milestone unlocks, reminder/chase completion, per-recipient
// client-notification intent, portal, and exchange/completion/billing) from the same
// canonical rules the engine uses, and tags each guaranteed / conditional / undetermined.

import type { Prisma } from "@prisma/client";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { liveContacts } from "./current-buyer";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { McpActor } from "@/lib/mcp/audit";
import { createNote } from "@/lib/services/transaction-notes";
import { createLinkedTask, linkedTaskWhere, notifyTaskChange, taskError, updateLinkedTask } from "@/lib/services/mcp-tasks";
import { AUTO_COUNTERPART_OF } from "@/lib/services/exchange-completion-rules";
import { canonicalMilestones } from "@/lib/mcp/repo/canonical-detail";
import { extractFirstName } from "@/lib/contacts/displayName";
import { executeIdempotentWrite, recordPersistentAudit, createPersistentApproval } from "@/lib/mcp/actions/persistence";
import { confirmationHash, selectReminder } from "./reminder-confirmation";
import { loadEvidenceSource } from "@/lib/mcp/repo/canonical-correspondence-action";
import { milestoneConfirmStateVersion } from "@/lib/services/milestone-transition";
import { suppressionReasonFor } from "@/lib/mcp/comms/canonical-notify";

// Canonical UK human-readable date for approval-page evidence (e.g. "6 December 2026"), not raw ISO.
const ukDate = (d: Date | null | undefined): string | null => (d ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(d) : null);

// Exchange-of-contracts milestones carry the fee/billing consequence.
const EXCHANGE_CODES = new Set(["VM19", "PM26"]);

function agencyOf(scope: AccessScope): string {
  return scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
}

export async function canonicalAddNote(
  mcp: McpPrisma,
  scope: AccessScope,
  actor: McpActor,
  args: { saleId: string; content: string; kind: "note" | "call"; idempotencyKey?: string },
): Promise<{ ok: boolean; noteId?: string; duplicate?: boolean; error?: string }> {
  const agencyId = agencyOf(scope);
  const body = args.kind === "call" ? `[Telephone call] ${args.content}` : args.content;
  await recordPersistentAudit(mcp, { correlationId: args.idempotencyKey ?? args.saleId, actorUserId: actor.userId, agencyId, tool: "add_sale_note", action: "add_sale_note", saleId: args.saleId, outcome: "attempted" });
  try {
    const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey: args.idempotencyKey, agencyId }, (tx) => createNote(args.saleId, body, actor.userId, tx));
    await recordPersistentAudit(mcp, { correlationId: args.idempotencyKey ?? args.saleId, actorUserId: actor.userId, agencyId, tool: "add_sale_note", action: "add_sale_note", saleId: args.saleId, outcome: "completed", resultSummary: duplicate ? "idempotent replay - not duplicated" : `note ${result?.id}` });
    return { ok: true, noteId: result?.id, duplicate };
  } catch (err) {
    await recordPersistentAudit(mcp, { correlationId: args.idempotencyKey ?? args.saleId, actorUserId: actor.userId, agencyId, tool: "add_sale_note", action: "add_sale_note", saleId: args.saleId, outcome: "failed", resultSummary: (err as Error).message });
    return { ok: false, error: (err as Error).message };
  }
}

export async function canonicalCreateTask(
  mcp: McpPrisma,
  scope: AccessScope,
  actor: McpActor,
  args: { saleId: string; title: string; dueDate?: string; kind: "task" | "reminder"; idempotencyKey?: string },
): Promise<{ ok: boolean; taskId?: string; duplicate?: boolean; error?: string }> {
  const agencyId = agencyOf(scope);
  await recordPersistentAudit(mcp, { correlationId: args.idempotencyKey ?? args.saleId, actorUserId: actor.userId, agencyId, tool: "create_task", action: "create_task", saleId: args.saleId, outcome: "attempted" });
  try {
    const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey: args.idempotencyKey, agencyId }, (tx) =>
      // A follow-up reminder is a manual task with a due date (the app models both as ManualTask).
      createLinkedTask(tx, scope, actor.userId, args),
    );
    await recordPersistentAudit(mcp, { correlationId: args.idempotencyKey ?? args.saleId, actorUserId: actor.userId, agencyId, tool: "create_task", action: "create_task", saleId: args.saleId, outcome: "completed", resultSummary: duplicate ? "idempotent replay - not duplicated" : `task ${result?.id}` });
    return { ok: true, taskId: result?.id, duplicate };
  } catch (err) {
    await recordPersistentAudit(mcp, { correlationId: args.idempotencyKey ?? args.saleId, actorUserId: actor.userId, agencyId, tool: "create_task", action: "create_task", saleId: args.saleId, outcome: "failed", resultSummary: taskError(err) });
    return { ok: false, error: taskError(err) };
  }
}

// A restricted, field-whitelisted patch. Only these fields are ever mutable through MCP
// (1B safeguard): title, notes (amend), status (complete), dueDate (reschedule/snooze).
// Ownership / transaction / agency / assignee are NOT representable here, so they cannot
// be reassigned — matching the canonical service, which only patches these fields.
export type McpTaskPatch = Partial<{ title: string; notes: string | null; status: "open" | "done"; dueDate: string | null }>;

// Apply the same task ownership rules as the app inside the restricted transaction.
export async function canonicalUpdateTask(
  mcp: McpPrisma,
  scope: AccessScope,
  actor: McpActor,
  args: { taskId: string; patch: McpTaskPatch; opLabel: string; idempotencyKey?: string },
): Promise<{ ok: boolean; taskId?: string; duplicate?: boolean; status?: string; error?: string }> {
  const agencyId = agencyOf(scope);
  const corr = args.idempotencyKey ?? `${args.opLabel}:${args.taskId}`;
  // Best-effort BEFORE snapshot (scoped read; RLS hides out-of-scope rows) for the audit delta.
  let before: unknown = null;
  try {
    before = await mcp.withScope(scope, async (tx) =>
      tx.manualTask.findFirst({ where: { id: args.taskId, ...linkedTaskWhere(scope, actor.userId) }, select: { status: true, dueDate: true } }),
    );
  } catch { /* audit is best-effort; a read failure must not block the write path */ }
  await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: args.opLabel, action: args.opLabel, outcome: "attempted", before });
  try {
    const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey: args.idempotencyKey, agencyId }, (tx) =>
      updateLinkedTask(tx, scope, actor.userId, args.taskId, args.patch),
    );
    if (!duplicate && result) await notifyTaskChange(scope, actor.userId, result).catch(() => {});
    const after = result ? { status: result.status, dueDate: result.dueDate } : null;
    await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: args.opLabel, action: args.opLabel, saleId: result?.transactionId ?? null, outcome: "completed", before, after, resultSummary: duplicate ? "idempotent replay - not re-applied" : `${args.opLabel} ${result?.id ?? args.taskId}` });
    return { ok: true, taskId: result?.id ?? args.taskId, duplicate, status: result?.status };
  } catch (err) {
    await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: args.opLabel, action: args.opLabel, outcome: "failed", before, resultSummary: taskError(err) });
    return { ok: false, error: taskError(err) };
  }
}

type Certainty = "guaranteed" | "conditional" | "undetermined";

// PM20 and VM21 close the same enquiry loop. A fresh reply, outstanding
// note, changed buyer or promise matters even when the milestone is still available.
export async function enquiryCloseState(tx: Prisma.TransactionClient, scope: AccessScope,
  saleId: string, code: string, lock = false) {
  if (code !== "PM20" && code !== "VM21") return null;
  if (lock) {
    await tx.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${saleId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "EnquiryTracker" WHERE "transactionId" = ${saleId} FOR UPDATE`;
  }
  const sale = await tx.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, saleId),
    select: { id: true, activeBuyerRoundId: true, status: true, propertyAddress: true, agentUserId: true, assignedUserId: true },
  });
  if (!sale) throw new Error("Check the sale and file access.");
  const tracker = await tx.enquiryTracker.findUnique({ where: { transactionId: saleId },
    select: { id: true, currentlyWith: true, openedAt: true, closedAt: true, updatedAt: true, lastMovementAt: true,
      outstandingNote: true, partialRepliesAt: true, snoozedUntil: true, awaitingPackAt: true, chaseClaimedAt: true,
      movements: { orderBy: [{ occurredAt: "desc" }, { id: "desc" }], take: 1, select: { id: true, status: true } } } });
  const snapshot = hashPayload({ sale, tracker, code });
  const rows = !tracker || tracker.closedAt ? [] : [
    { label: "Waiting for", value: tracker.currentlyWith === "buyer_solicitor" ? "Buyer’s solicitor" : "Seller’s solicitor" },
    ...(tracker.partialRepliesAt ? [{ label: "Replies", value: "Partial replies recorded. Check every question before closing." }] : []),
    ...(tracker.outstandingNote ? [{ label: "Outstanding", value: "An outstanding note remains. Check it on the file first." }] : []),
    ...(tracker.awaitingPackAt ? [{ label: "Management pack", value: "Check the pack hold before closing." }] : []),
  ];
  return { snapshot, rows };
}

export interface MilestonePreview {
  found: boolean;
  confirmable: boolean;
  blockedReason?: string;
  consequences?: MilestoneConsequences;
  approvalRef?: string | null;
  requiresUserConfirmation?: boolean;
  note: string;
}

export interface MilestoneConsequences {
  milestone: { name: string; side: string; eventDate: string | null };
  counterpart: { name: string } | null; // bilateral partner also completed (guaranteed)
  unlocks: Array<{ name: string; certainty: Certainty; note?: string }>;
  reminders: { stepReminderCompleted: boolean; chaseCancelled: { count: number } | null; selected?: { name: string; due: string; confirmationDate: string } };
  notifications: {
    recipients: Array<{ party: string; name: string; outcome: "will_notify" | "suppressed"; reason?: string }>;
    delivery: "intercepted_held" | "live";
    shapeNote: string;
  };
  portal: string;
  chainExchangeCompletionBilling: { applies: boolean; certainty: Certainty; summary: string };
  // Enquiry reply-loop effect: PM14 / VM10 OPEN the loop (tracker created, ball with the seller's
  // solicitor); PM20 / VM21 CLOSE it. null when the step has no enquiry-loop effect (Acceptance B
  // Item 2 added close; Phase 2 defect 1 adds open — PM14 previously reported null despite the
  // tracker being created on confirmation).
  enquiryLoop: { opens: boolean; closes: boolean; certainty: Certainty; summary: string } | null;
}

const COMPLETION_CODES = new Set(["VM20", "PM27"]);
// Mirror of lib/services/milestones.ts ENQUIRY_CLOSE_CODES (not exported): confirming either
// CLOSES the enquiry reply-loop (buyer "all enquiries satisfied" + its seller reflection).
const ENQUIRY_CLOSE_CODES = new Set(["PM20", "VM21"]);
// Mirror of lib/services/milestones.ts ENQUIRY_OPEN_CODES: confirming either OPENS the enquiry
// reply-loop (buyer "enquiries raised" + its seller "enquiries received" reflection) — the
// executor's syncEnquiryTracker creates the tracker with the ball on the seller's solicitor.
const ENQUIRY_OPEN_CODES = new Set(["PM14", "VM10"]);

/**
 * Compute the REAL consequences of a confirmation from the canonical rules (the same checklist,
 * prerequisite map, bilateral map, reminder/chase rows, client-notification recipient resolution
 * and exchange/completion/billing code sets the engine itself uses) — no MCP-specific rules engine.
 * Each consequence is tagged guaranteed / conditional / undetermined. Nothing is executed.
 */
export async function buildConsequences(
  tx: Prisma.TransactionClient,
  saleId: string,
  code: string,
  eventDate: string | undefined,
  checklist: { vendor: Array<MChecklistRow>; purchaser: Array<MChecklistRow> },
): Promise<MilestoneConsequences> {
  const all = [...checklist.vendor, ...checklist.purchaser];
  const entry = all.find((m) => m.code === code)!;
  const nameOf = (c: string): string => all.find((m) => m.code === c)?.title ?? c;
  const completeSet = new Set(all.filter((m) => m.status === "complete" || m.status === "not_required").map((m) => m.code));

  // Counterpart (bilateral) — also completed, guaranteed, when not already done.
  const counterpartCode = AUTO_COUNTERPART_OF[code] ?? null;
  const counterpartDone = counterpartCode ? completeSet.has(counterpartCode) : false;
  const counterpart = counterpartCode && !counterpartDone ? { name: nameOf(counterpartCode) } : null;

  // Subsequent milestones: those that list `code` as a prerequisite and are currently locked.
  // Completing `code` (and the counterpart) satisfies that prereq; guaranteed to unlock when every
  // OTHER prerequisite is already met, otherwise conditional (named blockers).
  const nowComplete = new Set(completeSet);
  nowComplete.add(code);
  if (counterpartCode) nowComplete.add(counterpartCode);
  const unlocks = all
    .filter((m) => (m.prerequisites ?? []).includes(code) && m.status === "locked")
    .map((m) => {
      const outstanding = (m.prerequisites ?? []).filter((p) => !nowComplete.has(p));
      return outstanding.length === 0
        ? { name: m.title, certainty: "guaranteed" as Certainty }
        : { name: m.title, certainty: "conditional" as Certainty, note: `still needs ${outstanding.map(nameOf).join(", ")}` };
    });

  // Existing reminder + chase for THIS step — auto-completed / cancelled on confirmation (guaranteed).
  const reminder = await tx.reminderLog.findFirst({ where: { transactionId: saleId, status: "active", reminderRule: { targetMilestoneCode: code } }, select: { id: true } });
  const chase = await tx.chaseTask.findFirst({ where: { transactionId: saleId, status: "pending", reminderLog: { reminderRule: { targetMilestoneCode: code } } }, select: { chaseCount: true } });

  // Client-notification recipients — the SAME portal-eligible vendor/purchaser contacts the
  // notification planner uses, with the same suppression inputs. The exact FULL/SHORT/HELD shape is
  // settled at send (depends on delivery coverage), so it is marked as finalised-at-send.
  const saleRow = await tx.propertyTransaction.findUniqueOrThrow({ where: { id: saleId }, select: { activeBuyerRoundId: true, suppressPortalConfirmEmails: true } });
  const contacts = await tx.contact.findMany({
    where: { propertyTransactionId: saleId, roleType: { in: ["vendor", "purchaser"] }, portalEligible: true, ...liveContacts(saleRow.activeBuyerRoundId) },
    select: { name: true, roleType: true, email: true, unsubscribedAt: true, emailBouncedAt: true, stepConfirmPausedAt: true },
  });
  const fileSuppressed = !!saleRow?.suppressPortalConfirmEmails;
  const recipients = contacts.map((c) => {
    const party = c.roleType === "vendor" ? "seller" : "buyer";
    // Shared precedence helper so the preview reason matches the executor's exactly.
    const suppressedReason = suppressionReasonFor(c, fileSuppressed);
    return suppressedReason
      ? { party, name: firstNameOf(c.name), outcome: "suppressed" as const, reason: suppressedReason }
      : { party, name: firstNameOf(c.name), outcome: "will_notify" as const };
  });
  const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
  const mode = await getMcpDeliveryMode().catch(() => "intercept");
  const delivery: "intercepted_held" | "live" = mode === "live" ? "live" : "intercepted_held";

  // Exchange / completion / billing / chain — from the canonical code sets.
  const isExchange = EXCHANGE_CODES.has(code);
  const isCompletion = COMPLETION_CODES.has(code);
  const chainExchangeCompletionBilling = isExchange
    ? { applies: true, certainty: "guaranteed" as Certainty, summary: "Records exchange of contracts and triggers the progression fee; the exchange date is locked in. Chain parties are notified and any onward or related sale is cascaded where one is linked." }
    : isCompletion
      ? { applies: true, certainty: "guaranteed" as Certainty, summary: "Records completion. Chain parties are notified and, if the whole chain is now complete, the completion celebration may be sent." }
      : { applies: false, certainty: "none" as Certainty, summary: "No exchange, completion, chain or billing effect at this step." };

  // Enquiry reply-loop: PM14 / VM10 OPEN it, PM20 / VM21 CLOSE it — mirroring the executor's
  // syncEnquiryTracker. Report the actual effect against the tracker's current state (a loop
  // already open won't re-open; one already closed won't re-close).
  let enquiryLoop: MilestoneConsequences["enquiryLoop"] = null;
  if (ENQUIRY_OPEN_CODES.has(code)) {
    const tracker = await tx.enquiryTracker.findFirst({ where: { transactionId: saleId }, select: { closedAt: true } });
    // syncEnquiryTracker creates a tracker when none exists, and re-opens a previously-closed
    // one (relist); an already-open loop is a no-op.
    const willOpen = !tracker || tracker.closedAt !== null;
    enquiryLoop = willOpen
      ? { opens: true, closes: false, certainty: "guaranteed" as Certainty, summary: "Opens the enquiry reply-loop: the enquiry tracker is created with the ball on the seller's solicitor (who owes the replies), and the pre-loop \"get enquiries raised\" chase is closed. Enquiry reply chasing runs from here." }
      : { opens: false, closes: false, certainty: "none" as Certainty, summary: "The enquiry reply-loop is already open — no further effect." };
  } else if (ENQUIRY_CLOSE_CODES.has(code)) {
    const tracker = await tx.enquiryTracker.findFirst({ where: { transactionId: saleId }, select: { closedAt: true } });
    enquiryLoop = tracker && tracker.closedAt === null
      ? { opens: false, closes: true, certainty: "guaranteed" as Certainty, summary: "Closes the enquiry reply-loop: no further enquiry chases are sent, and its reply clock / pack hold stop applying. The movement history is kept." }
      : { opens: false, closes: false, certainty: "none" as Certainty, summary: tracker ? "The enquiry reply-loop is already closed — no further effect." : "No enquiry reply-loop has been opened on this sale — nothing to close." };
  }

  return {
    milestone: { name: entry.title, side: entry.side, eventDate: eventDate ?? null },
    counterpart,
    unlocks,
    reminders: { stepReminderCompleted: !!reminder, chaseCancelled: chase ? { count: chase.chaseCount } : null },
    notifications: { recipients, delivery, shapeNote: "Each recipient receives the milestone update; the exact wording (full or brief) is settled when it sends, based on what they've already been told." },
    portal: "The step shows as complete on the client portal timeline.",
    chainExchangeCompletionBilling,
    enquiryLoop,
  };
}

interface MChecklistRow { code: string; status: string; prerequisites: string[]; title: string; side: string }

function firstNameOf(name: string): string {
  return extractFirstName(name) || name || "the client";
}

// Plain-English, code-free summary of the consequences for the human-facing note + approval page.
export function consequenceProse(c: MilestoneConsequences): string {
  const lines: string[] = [];
  lines.push(`Confirming "${c.milestone.name}"${c.milestone.eventDate ? ` dated ${c.milestone.eventDate}` : ""} will:`);
  if (c.counterpart) lines.push(`• also complete "${c.counterpart.name}" (the matching step on the other side)`);
  const chosen = c.reminders.selected;
  if (chosen) lines.push(`• record “${chosen.name}” (due ${chosen.due}) as done on ${chosen.confirmationDate}. This closes this step’s reminders and cancels its other pending chases. The history stays on the file.`);
  else if (c.reminders.stepReminderCompleted) lines.push(`• mark this step's reminder complete${c.reminders.chaseCancelled ? ` and cancel its active chase (${c.reminders.chaseCancelled.count} recorded so far), keeping the chase history` : ""}`);
  else if (c.reminders.chaseCancelled) lines.push(`• cancel the active chase for this step (${c.reminders.chaseCancelled.count} recorded so far), keeping the history`);
  const guaranteedUnlocks = c.unlocks.filter((u) => u.certainty === "guaranteed").map((u) => u.name);
  const conditionalUnlocks = c.unlocks.filter((u) => u.certainty === "conditional");
  if (guaranteedUnlocks.length) lines.push(`• open up the next step${guaranteedUnlocks.length > 1 ? "s" : ""}: ${guaranteedUnlocks.join(", ")}`);
  for (const u of conditionalUnlocks) lines.push(`• move "${u.name}" closer (${u.note})`);
  const willNotify = c.notifications.recipients.filter((r) => r.outcome === "will_notify").map((r) => `the ${r.party}`);
  const suppressed = c.notifications.recipients.filter((r) => r.outcome === "suppressed");
  if (willNotify.length) lines.push(`• notify ${willNotify.join(" and ")}${c.notifications.delivery === "intercepted_held" ? " (held on this test environment, nothing is actually sent)" : ""}`);
  for (const s of suppressed) lines.push(`• not email the ${s.party} (${s.reason})`);
  if (c.enquiryLoop?.opens) lines.push(`• open the enquiry reply-loop (the seller's solicitor owes the replies; enquiry chasing begins, and the "get enquiries raised" chase is closed)`);
  if (c.enquiryLoop?.closes) lines.push(`• close the enquiry reply-loop (no more enquiry chases; its reply clock / pack hold stop applying — history kept)`);
  lines.push(`• show the step as complete on the client portal`);
  if (c.chainExchangeCompletionBilling.applies) lines.push(`• ${c.chainExchangeCompletionBilling.summary}`);
  return lines.join("\n");
}

/**
 * Preview a milestone confirmation, grounded in the real rules and the real consequences (computed
 * by buildConsequences from the canonical checklist, prerequisite/bilateral maps, reminder/chase
 * rows, notification recipients and exchange/completion/billing code sets). On a confirmable
 * milestone a persistent, bound approval is minted; nothing is executed here.
 */
export async function canonicalMilestonePreview(
  mcp: McpPrisma,
  scope: AccessScope,
  actor: McpActor,
  args: { saleId: string; milestoneCode: string; eventDate?: string; correspondenceRef?: string; chaseTaskId?: string; confirmationDate?: string },
): Promise<MilestonePreview | null> {
  const checklist = (await canonicalMilestones(mcp, scope, args.saleId)) as
    | { vendor: Array<MChecklistRow>; purchaser: Array<MChecklistRow> }
    | null;
  if (!checklist) return null; // sale not found / out of scope

  // D3 evidence binding: if a source email is cited, re-validate it is an INBOUND email in the
  // actor's scope BEFORE minting the approval, and BIND it into the approval's payload hash (below)
  // so the exact evidence is part of what the human confirms — it cannot be substituted at execute
  // time. Refuse to mint an approval bound to evidence we can't independently see.
  const evidence = args.correspondenceRef ? await loadEvidenceSource(mcp, scope, args.correspondenceRef) : null;
  if (args.correspondenceRef && !evidence) {
    return { found: true, confirmable: false, blockedReason: "cited correspondence is not an inbound email on one of your sales", requiresUserConfirmation: false, note: "I won't mint an approval bound to evidence I can't see: that correspondenceRef isn't an inbound email on one of your sales. Open it with get_correspondence first, or omit correspondenceRef." };
  }

  const entry = [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === args.milestoneCode);
  if (!entry) {
    return { found: false, confirmable: false, blockedReason: `${args.milestoneCode} is not applicable to this transaction type`, note: "No such milestone for this sale's transaction type." };
  }

  const confirmable = entry.status === "available";
  let blockedReason: string | undefined;
  if (!confirmable) {
    blockedReason =
      entry.status === "complete" ? "already complete"
      : entry.status === "not_required" ? "not applicable for this transaction type"
      : `prerequisites not met (${(entry.prerequisites ?? []).map((p) => checklist.vendor.concat(checklist.purchaser).find((m) => m.code === p)?.title ?? p).join(", ") || "upstream steps"})`;
  }

  if (!confirmable) {
    return { found: true, confirmable: false, blockedReason, requiresUserConfirmation: false, note: `Not confirmable: ${blockedReason}. No approval issued.` };
  }

  const lookup = await mcp.withScope(scope, tx => selectReminder(tx, scope, args.saleId, args.milestoneCode, args));
  if ("error" in lookup) {
    return { found: true, confirmable: false, blockedReason: lookup.error, requiresUserConfirmation: false, note: lookup.error };
  }
  const { selected } = lookup;
  // Real consequences, computed from the canonical rules (nothing executed).
  const { consequences, closing } = await mcp.withScope(scope, async tx => {
    const db = tx as unknown as Prisma.TransactionClient;
    const closing = await enquiryCloseState(db, scope, args.saleId, args.milestoneCode);
    const consequences = await buildConsequences(db, args.saleId, args.milestoneCode, args.eventDate, checklist);
    return { consequences, closing };
  });

  if (selected) {
    consequences.reminders.selected = { name: selected.name, due: selected.due, confirmationDate: selected.confirmationDate };
    consequences.reminders.chaseCancelled = null;
  }
  const agencyId = agencyOf(scope);
  // correspondenceRef is part of the bound payload: confirm_milestone must present the SAME ref (or
  // none, if none was previewed) or the payload-hash check in consumeAndExecute rejects it.
  const payloadHash = confirmationHash(args.milestoneCode, args.eventDate, args.correspondenceRef, selected);
  // state_version = milestone STATUS + authoritative position version (`<status>@<seq>`). Binding the
  // authority seq as well as the status closes the ABA hole: a milestone that returns to "available" after
  // a confirm→reverse carries a HIGHER seq, so an approval minted earlier no longer matches and must be
  // re-previewed. Computed by the SAME helper the execute path uses, so preview and execute always agree.
  const side: "vendor" | "purchaser" = checklist.vendor.some((m) => m.code === args.milestoneCode) ? "vendor" : "purchaser";
  const authority = await mcp.withScope(scope, (tx) =>
    milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: args.saleId, code: args.milestoneCode, status: entry.status }),
  );
  const stateVersion = closing ? authority + ":" + closing.snapshot : authority;
  const address = await mcp.withScope(scope, async (tx) => {
    const rows = await tx.$queryRaw<Array<{ a: string }>>`SELECT "propertyAddress" AS a FROM "PropertyTransaction" WHERE id = ${args.saleId}`;
    return rows[0]?.a ?? args.saleId;
  });
  const explanation = consequenceProse(consequences);
  // IMMUTABLE display for the approval page — customer-facing: milestone NAMES, no internal codes.
  const display = {
    kind: "milestone" as const,
    ...(closing ? { enquiryClose: { code: args.milestoneCode, snapshot: closing.snapshot } } : {}),
    propertyAddress: address,
    heading: `Confirm: ${entry.title}`,
    rows: [
      { label: "Step", value: entry.title },
      ...(selected ? [
        { label: "Reminder", value: selected.name },
        { label: "Due", value: selected.due },
        { label: "Confirmed on", value: selected.confirmationDate },
      ] : []),
      { label: "Side", value: entry.side === "vendor" ? "Seller" : "Buyer" },
      { label: "Change", value: `Mark complete${args.eventDate ? ` (dated ${args.eventDate})` : ""}` },
      ...(closing?.rows ?? []),
      ...(consequences.counterpart ? [{ label: "Also completes", value: consequences.counterpart.name }] : []),
      ...(consequences.chainExchangeCompletionBilling.applies ? [{ label: "Note", value: consequences.chainExchangeCompletionBilling.summary }] : []),
      // Bound evidence shown on the approval page so the human sees what grounds the action.
      ...(evidence ? [{ label: "Evidence", value: `Email from ${evidence.sender ?? "unknown sender"}${evidence.subject ? ` ("${evidence.subject}")` : ""}${evidence.receivedAt ? `, received ${ukDate(evidence.receivedAt)}` : ""}` }] : []),
    ],
    body: explanation,
    bodyLabel: "What happens on confirmation",
    // R3 (obs #10): the grounding email as inspectable evidence (source identity, subject, received date).
    ...(evidence ? { evidence: [{ role: "Evidence", from: evidence.sender ?? null, subject: evidence.subject ?? null, receivedAt: ukDate(evidence.receivedAt) }] } : {}),
  };
  const a = await createPersistentApproval(mcp, actor.userId, { action: "confirm_milestone", agencyId, saleId: args.saleId, payloadHash, stateVersion }, display, undefined, actor.grantId);

  return {
    found: true,
    confirmable: true,
    consequences,
    approvalRef: a.ref,
    requiresUserConfirmation: true,
    note: `Confirmable. ${explanation}\n\nThis is a preview. Nothing is changed yet. A bound approval has been minted and requires the user's independent confirmation in TSP.`,
  };
}
