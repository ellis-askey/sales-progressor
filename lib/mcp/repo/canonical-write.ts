// lib/mcp/repo/canonical-write.ts
//
// I-5a canonical writes: notes, telephone records, manual tasks and follow-up
// reminders, written to the REAL tables through the RESTRICTED role via the
// canonical services (createNote / createManualTask, dependency-injected with the
// restricted client) — NOT reimplemented. Each runs through the persistent
// idempotency path (I-4) and is audited (attempted / completed / failed) in its own
// transaction. Plus the milestone-confirmation PREVIEW, grounded in the ACTUAL
// business rules (prerequisites, exchange gate, the real counterpart map), which
// EXPLICITLY marks the consequences it cannot yet establish — the canonical
// milestone EXECUTION is deliberately NOT enabled here (it lands in I-5b).

import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { McpActor } from "@/lib/mcp/audit";
import { createNote } from "@/lib/services/transaction-notes";
import { createManualTask, updateInternalManualTask } from "@/lib/services/manual-tasks";
import { AUTO_COUNTERPART_OF } from "@/lib/services/exchange-completion-rules";
import { canonicalMilestones } from "@/lib/mcp/repo/canonical-detail";
import { executeIdempotentWrite, recordPersistentAudit, createPersistentApproval, hashPayload } from "@/lib/mcp/actions/persistence";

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
      createManualTask({ agencyId: agencyId || null, createdById: actor.userId, title: args.title, transactionId: args.saleId, dueDate: args.dueDate, isInternalSelfAssigned: true }, tx),
    );
    await recordPersistentAudit(mcp, { correlationId: args.idempotencyKey ?? args.saleId, actorUserId: actor.userId, agencyId, tool: "create_task", action: "create_task", saleId: args.saleId, outcome: "completed", resultSummary: duplicate ? "idempotent replay - not duplicated" : `task ${result?.id}` });
    return { ok: true, taskId: result?.id, duplicate };
  } catch (err) {
    await recordPersistentAudit(mcp, { correlationId: args.idempotencyKey ?? args.saleId, actorUserId: actor.userId, agencyId, tool: "create_task", action: "create_task", saleId: args.saleId, outcome: "failed", resultSummary: (err as Error).message });
    return { ok: false, error: (err as Error).message };
  }
}

// A restricted, field-whitelisted patch. Only these fields are ever mutable through MCP
// (1B safeguard): title, notes (amend), status (complete), dueDate (reschedule/snooze).
// Ownership / transaction / agency / assignee are NOT representable here, so they cannot
// be reassigned — matching the canonical service, which only patches these fields.
export type McpTaskPatch = Partial<{ title: string; notes: string | null; status: "open" | "done"; dueDate: string | null }>;

/**
 * Complete / amend / reschedule / snooze an EXISTING internal-self-assigned manual task
 * through the canonical `updateInternalManualTask` service (reused, not reimplemented),
 * on the restricted role with persistent idempotency + a before/after integration-audit
 * record. The service's own AccessScope ownership guard (internalTaskScopeWhere) + the
 * ManualTask UPDATE RLS policy both bind the write to a task the caller can see on an
 * in-scope sale. `opLabel` names the operation for the audit (e.g. "complete_task").
 */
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
      tx.manualTask.findFirst({ where: { id: args.taskId, isInternalSelfAssigned: true }, select: { title: true, notes: true, status: true, dueDate: true } }),
    );
  } catch { /* audit is best-effort; a read failure must not block the write path */ }
  await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: args.opLabel, action: args.opLabel, outcome: "attempted", before });
  try {
    const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey: args.idempotencyKey, agencyId }, (tx) =>
      updateInternalManualTask(args.taskId, scope, actor.userId, args.patch, tx),
    );
    const after = result ? { title: result.title, notes: result.notes, status: result.status, dueDate: result.dueDate } : null;
    await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: args.opLabel, action: args.opLabel, saleId: result?.transactionId ?? null, outcome: "completed", before, after, resultSummary: duplicate ? "idempotent replay - not re-applied" : `${args.opLabel} ${result?.id ?? args.taskId}` });
    return { ok: true, taskId: result?.id ?? args.taskId, duplicate, status: result?.status };
  } catch (err) {
    await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: args.opLabel, action: args.opLabel, outcome: "failed", before, resultSummary: (err as Error).message });
    return { ok: false, error: (err as Error).message };
  }
}

export interface MilestonePreview {
  found: boolean;
  confirmable: boolean;
  blockedReason?: string;
  consequences?: {
    counterpartMilestone: string | null;
    exchangeOrBilling: string;
    tasksRemindersChase: string;
    chainUpdates: string;
    portalUpdates: string;
    clientNotifications: string;
    activityRecord: string;
  };
  approvalRef?: string | null;
  requiresUserConfirmation?: boolean;
  canonicalExecutionEnabled: false; // I-5a never executes — see I-5b
  note: string;
}

const UNESTABLISHED = "not yet precisely established — determined by the confirmation workflow (lands in I-5b)";

/**
 * Preview a milestone confirmation, grounded in the real rules. Confirmability +
 * the counterpart are established from real data; the other consequences are
 * explicitly marked unestablished (never assumed) because they are produced by the
 * confirmation orchestration being extracted in I-5b. On a confirmable milestone a
 * persistent, bound approval is minted for that future execution — but nothing is
 * executed here.
 */
export async function canonicalMilestonePreview(
  mcp: McpPrisma,
  scope: AccessScope,
  actor: McpActor,
  args: { saleId: string; milestoneCode: string; eventDate?: string },
): Promise<MilestonePreview | null> {
  const checklist = (await canonicalMilestones(mcp, scope, args.saleId)) as
    | { vendor: Array<{ code: string; status: string; prerequisites: string[]; title?: string; side?: string }>; purchaser: Array<{ code: string; status: string; prerequisites: string[]; title?: string; side?: string }> }
    | null;
  if (!checklist) return null; // sale not found / out of scope

  const entry = [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === args.milestoneCode);
  if (!entry) {
    return { found: false, confirmable: false, blockedReason: `${args.milestoneCode} is not applicable to this transaction type`, canonicalExecutionEnabled: false, note: "No such milestone for this sale's transaction type." };
  }

  const confirmable = entry.status === "available";
  let blockedReason: string | undefined;
  if (!confirmable) {
    blockedReason =
      entry.status === "complete" ? "already complete"
      : entry.status === "not_required" ? "not applicable for this transaction type"
      : `prerequisites not met (${entry.prerequisites.join(", ") || "upstream steps"})`;
  }

  const consequences = {
    counterpartMilestone: AUTO_COUNTERPART_OF[args.milestoneCode] ?? null, // real counterpart map
    exchangeOrBilling: EXCHANGE_CODES.has(args.milestoneCode) ? "exchange of contracts — triggers the progression fee/billing; exact figures determined by the confirmation workflow (I-5b)" : "none at this milestone",
    tasksRemindersChase: UNESTABLISHED,
    chainUpdates: UNESTABLISHED,
    portalUpdates: UNESTABLISHED,
    clientNotifications: UNESTABLISHED + " (and externally-notifying sends stay on synthetic transport until I-6)",
    activityRecord: "an activity record is written on confirmation",
  };

  let approvalRef: string | null = null;
  if (confirmable) {
    const agencyId = agencyOf(scope);
    const payloadHash = hashPayload({ code: args.milestoneCode, eventDate: args.eventDate ?? null });
    const stateVersion = `${entry.status}`; // changes if the milestone state moves, invalidating the approval
    const address = await mcp.withScope(scope, async (tx) => {
      const rows = await tx.$queryRaw<Array<{ a: string }>>`SELECT "propertyAddress" AS a FROM "PropertyTransaction" WHERE id = ${args.saleId}`;
      return rows[0]?.a ?? args.saleId;
    });
    // IMMUTABLE display for the approval page — the exact change + its consequences,
    // derived from the same inputs as the bound payload.
    const display = {
      kind: "milestone" as const,
      propertyAddress: address,
      heading: `Confirm milestone: ${entry.title ?? args.milestoneCode}`,
      rows: [
        { label: "Milestone", value: `${entry.code} — ${entry.title ?? ""}`.trim() },
        { label: "Side", value: entry.side ?? "" },
        { label: "Proposed change", value: `Mark complete${args.eventDate ? ` (dated ${args.eventDate})` : ""}` },
        { label: "Counterpart", value: consequences.counterpartMilestone ? `also completes ${consequences.counterpartMilestone}` : "none" },
        { label: "Billing", value: EXCHANGE_CODES.has(args.milestoneCode) ? "triggers the exchange / progression fee" : "none at this milestone" },
      ],
      body: "On confirmation the recorded status updates and the usual downstream effects run — client notifications, chain and Command-Centre updates, and the completion status-flip where applicable.",
      bodyLabel: "What happens",
    };
    const a = await createPersistentApproval(mcp, actor.userId, { action: "confirm_milestone", agencyId, saleId: args.saleId, payloadHash, stateVersion }, display);
    approvalRef = a.ref;
  }

  return {
    found: true,
    confirmable,
    blockedReason,
    consequences,
    approvalRef,
    requiresUserConfirmation: confirmable,
    canonicalExecutionEnabled: false,
    note: confirmable
      ? "Confirmable. A bound, persistent approval has been minted and requires the user's independent confirmation. Canonical execution is NOT yet enabled — it lands in I-5b, where the full confirmation consequences are executed. Consequences marked 'not yet precisely established' must not be assumed."
      : `Not confirmable: ${blockedReason}. No approval issued.`,
  };
}
