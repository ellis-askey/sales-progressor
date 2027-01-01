// lib/mcp/repo/canonical-chase.ts
//
// Phase 2 Batch 2A write tools — the INTERNAL (class-D) chase + pause lifecycle and
// the task assign/reopen extension, run on the restricted tsp_mcp role through the
// SAME canonical services the UI uses (extracted in commit 1), never reimplemented.
//
// Class D = clear user instruction + stated consequence, audited, NO approval token —
// because every op here is internal, reversible, and sends NOTHING to a client:
//   manage_chase: record · snooze · snooze_many · extend · wake · escalate · hold_lane
//                 · pause_file/resume_file · pause_party/resume_party · pause_contact/resume_contact
//   manage_task : assign · reassign · reopen
//
// An actual chase SEND (to a client/solicitor) is NOT here: that is the shipped,
// class-C preview_email -> send_email flow (bind the chaseTaskId to advance the chase
// idempotently under approval + the staging delivery intercept). Building a second send
// path would risk a double-send / double chase-advance, so manage_chase deliberately has
// no send action and its description points at send_email.
//
// The ONLY external effect in this file is escalate's push to the FILE OWNER (internal
// staff, not a client); it runs AFTER commit and honours the staging delivery intercept
// (held, never sent), reported honestly. No external send ever runs inside a DB tx.

import { z } from "zod";
import { handover } from "@/lib/mcp/actions/account-requests";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { executeIdempotentWrite, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import { repeatedTaskRequest } from "@/lib/mcp/response-accuracy";
import {
  recordManualChase,
  escalateChaseTask,
  extendReminderSnooze,
  wakeUpReminderLog,
} from "@/lib/services/reminders";
import { chaseHoldDate, rescheduleChaseThread, type ChaseLaneTarget } from "@/lib/services/chase-reschedule";
import {
  setFileClientEmailsPaused,
  setAudienceEmailsPaused,
  setContactChaseEmailsPaused,
  type EmailAudience,
} from "@/lib/services/chase-automation";
import { notifyTaskChange, taskError, updateLinkedTask } from "@/lib/services/mcp-tasks";
import { listAssignableAgentsForAgency } from "@/lib/services/agency-team";
import { touchLastActivity } from "@/lib/services/activity";
import { snoozeForAssistant, snoozeChoice, SnoozeRefusal } from "@/lib/services/mcp-reminders";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}

function agencyOf(scope: AccessScope): string {
  return scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
}

// hold_lane refusals from rescheduleChaseThread are a terse "This chase has already finished."
// Make them lane-aware + actionable so the caller knows WHY and where to look — without
// weakening the canonical validation (the refusal itself is unchanged).
function holdLaneRefusal(target: ChaseLaneTarget, milestoneCode: string | undefined, rawError: string): string {
  if (!/already finished/i.test(rawError)) return rawError;
  if (target.kind === "client") return `No active client chase for milestone ${milestoneCode ?? "?"} on this file, so there is nothing to hold. Check get_sale_tasks for a live chase/reminder on that milestone (a completed, cancelled or snoozed-away chase cannot be held).`;
  if (target.kind === "solicitor") return `No active ${target.side} solicitor chase for milestone ${milestoneCode ?? "?"} on this file, so there is nothing to hold. Check get_automation_state / get_sale_milestones for a live solicitor step on that side.`;
  if (target.scope === "raise") return `The initial-enquiries RAISE chase is anchored to PM14 (the milestoneCode you pass is ignored for the enquiry lane). It has already finished — PM14 is complete, so enquiries have been raised and there is no raise lane left to hold.`;
  return `The enquiry reply-loop is closed on this file, so there is nothing to hold.`;
}

const CHASE_ACTIONS = [
  "start_from_log", "mark_chased", "mark_steps", "record", "snooze", "snooze_many", "extend", "wake", "escalate", "hold_lane",
  "pause_file", "resume_file", "pause_party", "resume_party", "pause_contact", "resume_contact",
] as const;
type ChaseAction = (typeof CHASE_ACTIONS)[number];

export function registerCanonicalChaseTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const idem = { idempotencyKey: z.string().optional().describe("Pass so a retry cannot double-apply") };
  const agencyId = agencyOf(scope);

  server.registerTool(
    "manage_chase",
    {
      title: "Manage a reminder or mark a chase",
      description:
        "Never emails a client. For a reviewed change use one transactionId and either start_from_log with logId (open an early task without recording contact), mark_steps with milestoneCodes (mark only selected steps the user explicitly confirms they already chased manually, no portal update) or mark_chased with taskIds (advance selected open tasks, can notify clients by portal and push on the first chase). Check skipped selections. These three require separate approval. First omit approvalRef, then repeat with that reference after human approval in TSP. " +
        "Actions: record (log that you chased, e.g. by phone - bumps the chase count, no send; it captures NO free-text note - the record always reads 'Manual chase recorded.' and any note you supply is ignored, so add context with add_sale_note instead); snooze (pause one pending chase task), snooze_many (selected pending taskIds on ONE transactionId, check succeededTaskIds and skippedTaskIds, one shared internal Activity note), extend (change the date of an active future snooze by logId). For these three choose days in working days from today OR dateISO. Check the actual return date and tell the user that a new snooze records the reason on the file. " +
        "wake (remove snooze from `logId`, report the actual due time at 6 am UK today, never sends); escalate (flag a chase task to the file owner - notifies internal staff only, held on staging); " +
        "hold_lane (move ONE chase lane to a future date, check holdUntil for the working day used - lane chosen by target: client needs `contactId` + `milestoneCode`, solicitor needs `side` + `milestoneCode`, enquiry needs `enquiryScope` only - the enquiry raise lane is anchored to PM14 automatically so `milestoneCode` is NOT used there; a lane whose chase has already finished can't be held); " +
        "pause_file/resume_file (the file-wide Automatic-chasing master); pause_party/resume_party (`audience`: vendor | purchaser | vendorSolicitor | purchaserSolicitor); pause_contact/resume_contact (`contactId`). " +
        "To actually SEND a chase email to a client or solicitor, use preview_email then send_email with the chaseTaskId bound (that path is approval-gated and advances the chase safely). " +
        "Canonical write through the restricted role; idempotent via idempotencyKey; audited. State the consequence to the user.",
      inputSchema: {
        action: z.enum(CHASE_ACTIONS),
        approvalRef: z.string().min(1).optional().describe("Only for start_from_log, mark_chased and mark_steps after a separate TSP decision."),
        milestoneCodes: z.array(z.string().min(1)).min(1).optional().describe("Only mark_steps. Codes already chased by the user, from get_sale_tasks."),
        taskId: z.string().optional().describe("Chase task id (record / escalate / snooze) - from get_sale_tasks"),
        taskIds: z.array(z.string().min(1)).min(1).optional().describe("Pending chase task ids on the specified sale for snooze_many or mark_chased"),
        logId: z.string().optional().describe("Reminder log id (wake / extend / start_from_log) - from get_sale_tasks"),
        transactionId: z.string().optional().describe("Sale id (start_from_log / mark_chased / mark_steps / snooze_many / hold_lane / pause_* / resume_*)"),
        contactId: z.string().optional().describe("Contact id (pause_contact / resume_contact; or hold_lane client lane)"),
        audience: z.enum(["vendor", "purchaser", "vendorSolicitor", "purchaserSolicitor"]).optional().describe("Party (pause_party / resume_party)"),
        side: z.enum(["vendor", "purchaser"]).optional().describe("Solicitor side (hold_lane solicitor lane)"),
        enquiryScope: z.enum(["raise", "reply"]).optional().describe("Enquiry lane (hold_lane enquiry lane)"),
        milestoneCode: z.string().optional().describe("Milestone code for a client/solicitor hold_lane - the chase to hold, from get_sale_tasks. NOT used by the enquiry lane (raise is anchored to PM14 automatically; reply targets the reply-loop)."),
        dateISO: z.string().optional().describe("yyyy-mm-dd (hold_lane, snooze, snooze_many or extend)"),
        days: z.number().int().min(1).max(365).optional().describe("Snooze: working days from today"),
        reason: z.string().optional().describe("Snooze / escalate reason (optional)"),
        ...idem,
      },
    },
    async (a) => {
      const action = a.action as ChaseAction;
      if (action === "mark_chased" || action === "mark_steps" || action === "start_from_log") {
        const { approvalRef, transactionId, idempotencyKey: _idem, ...choice } = a;
        const { reviewChase } = await import("@/lib/services/mcp-chase-steps");
        return reviewChase({ scope, actor, mcp, baseUrl }, { ...choice, saleRef: transactionId }, approvalRef);
      }
      if (a.approvalRef || a.milestoneCodes) return out("Choose the original reviewed action. Nothing was changed.");
      const idempotencyKey = a.idempotencyKey ? String(a.idempotencyKey) : undefined;
      const corr = idempotencyKey ?? `manage_chase:${action}:${a.taskId ?? a.logId ?? a.transactionId ?? ""}`;
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_chase", action, outcome: "attempted" }).catch(() => {});
      try {
        switch (action) {
          case "record": {
            if (!a.taskId) return out("record needs a taskId (from get_sale_tasks).");
            const taskId = String(a.taskId);
            const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, async (tx) => {
              const r = await recordManualChase(taskId, scope, actor.userId, tx);
              await touchLastActivity(r.transactionId, tx); // matches the UI action's post-commit touch
              return r;
            });
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_chase", action, saleId: result?.transactionId ?? null, outcome: "completed", resultSummary: duplicate ? "idempotent replay - not re-applied" : "manual chase recorded" }).catch(() => {});
            return out(duplicate ? "That chase was already recorded - nothing changed." : "Recorded that you chased this. The chase count went up; no email or push was sent.", { duplicate });
          }
          case "snooze":
          case "snooze_many":
          case "extend": {
            const choice = snoozeChoice(a.days, a.dateISO, a.reason);
            const key = { idempotencyKey, agencyId };
            if (action === "extend") {
              if (!a.logId) return out("Choose a snoozed reminder from get_sale_tasks.");
              const logId = a.logId;
              const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, key, async (tx) => {
                const changed = await extendReminderSnooze(logId, choice, scope, tx);
                if (!changed.ok) throw new SnoozeRefusal("Choose an active reminder that is still snoozed on a file you can access.");
                return changed.wakeDate;
              });
              await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_chase", action, outcome: "completed", resultSummary: duplicate ? "idempotent replay" : "return date changed" }).catch(() => {});
              if (!result) return out("This date change was already applied. Check get_sale_tasks.", { duplicate });
              return out(`The snooze now ends at 6 am UK time on ${result.toISOString().slice(0, 10)}.`, { wakeDate: result.toISOString() });
            }
            const bulk = action === "snooze_many";
            const taskIds = bulk ? a.taskIds : a.taskId ? [a.taskId] : [];
            if (!taskIds?.length || (bulk && !a.transactionId)) return out(bulk
              ? "Choose one sale and its pending chase task IDs from get_sale_tasks."
              : "Choose a pending chase task from get_sale_tasks.");
            const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, key, (tx) =>
              snoozeForAssistant(tx, scope, actor.userId, taskIds, bulk ? a.transactionId : undefined, choice),
            );
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_chase", action, saleId: result?.transactionId ?? null, outcome: "completed", resultSummary: duplicate ? "idempotent replay" : `snoozed ${result?.succeededTaskIds.length}` }).catch(() => {});
            if (!result) return out("This snooze was already applied. Check get_sale_tasks.", { duplicate });
            const skipped = result.skippedTaskIds.length;
            const subject = bulk ? `${result.succeededTaskIds.length} reminders` : `"${result.milestoneNames[0]}"`;
            const extra = skipped ? ` Skipped ${skipped} unavailable tasks. Check get_sale_tasks.` : "";
            return out(`Snoozed ${subject} until 6 am UK time on ${result.wakeDate.slice(0, 10)}. Added one internal Activity note.${extra}`, result);
          }
          case "wake": {
            if (!a.logId) return out("wake needs a logId (the reminder log id, from get_sale_tasks).");
            const logId = String(a.logId);
            const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) => wakeUpReminderLog(logId, scope, tx));
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_chase", action, saleId: result?.transactionId ?? null, outcome: "completed", resultSummary: duplicate ? "idempotent replay" : "snooze cleared" }).catch(() => {});
            if (!result) return out("Already applied. Check get_sale_tasks for the current schedule.", { duplicate });
            const nextDueDate = result.nextDueDate.toISOString();
            const active = result.status === "active";
            const dueNow = active && result.nextDueDate.getTime() <= Date.now();
            const day = result.nextDueDate.toLocaleDateString("en-GB", { timeZone: "Europe/London", dateStyle: "long" });
            const timing = !active ? "The reminder is inactive."
              : dueNow ? `The reminder is due now. Its scheduled time was 6 am UK time on ${day}.`
              : `The reminder will be due at 6 am UK time on ${day}.`;
            return out(`The snooze is off. ${timing} Nothing was sent.`, { nextDueDate, dueNow, active });
          }
          case "escalate": {
            if (!a.taskId) return out("escalate needs a taskId (from get_sale_tasks).");
            const taskId = String(a.taskId);
            const reason = a.reason ? String(a.reason) : null;
            const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, async (tx) => {
              const r = await escalateChaseTask(taskId, scope, reason, actor.userId, tx);
              // The internal activity note is written on the transition only (matches the UI),
              // INSIDE the tx (an internal DB row, not an external send).
              if (!r.wasEscalated) {
                const label = r.milestoneLabel ?? "chase";
                const suffix = reason ? ` Reason: ${reason}` : "";
                await tx.outboundMessage.create({ data: { transactionId: r.transactionId, type: "internal_note", contactIds: [], content: `"${label}" escalated.${suffix}`, createdById: actor.userId } });
              }
              return r;
            });
            // External effect (post-commit, never in the tx): the file-owner PUSH. Internal
            // staff only - but still honour the delivery mode, so nothing actually goes out on
            // staging (held). Fired only on the non-escalated -> escalated transition.
            let pushOutcome = "not sent (already escalated)";
            if (!duplicate && result && !result.wasEscalated) {
              const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
              const mode = await getMcpDeliveryMode().catch(() => "intercept");
              if (mode === "live") {
                const { pushChaseEscalation } = await import("@/lib/agent/push-events");
                await pushChaseEscalation(result.transactionId, result.milestoneLabel).catch(() => {});
                pushOutcome = "sent to the file owner";
              } else {
                pushOutcome = "HELD on this environment (nothing actually sent)";
              }
            }
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_chase", action, saleId: result?.transactionId ?? null, outcome: "completed", resultSummary: duplicate ? "idempotent replay" : `escalated (push ${pushOutcome})` }).catch(() => {});
            if (duplicate) return out("That escalation was already recorded - nothing changed.", { duplicate });
            if (result?.wasEscalated) return out("This chase was already escalated - left as is, no new notification.", { alreadyEscalated: true });
            return out(`Escalated to the file owner. The owner notification was ${pushOutcome}.`, { pushOutcome });
          }
          case "hold_lane": {
            if (!a.transactionId || !a.dateISO) return out("hold_lane needs transactionId and dateISO (yyyy-mm-dd).");
            if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a.dateISO))) return out("hold_lane needs dateISO as yyyy-mm-dd.");
            let target: ChaseLaneTarget;
            if (a.contactId) target = { kind: "client", contactId: String(a.contactId) };
            else if (a.side) target = { kind: "solicitor", side: a.side as "vendor" | "purchaser" };
            else if (a.enquiryScope) target = { kind: "enquiry", scope: a.enquiryScope as "raise" | "reply" };
            else return out("hold_lane needs a lane: pass contactId (client), side (solicitor), or enquiryScope (enquiry).");
            // milestoneCode identifies WHICH client/solicitor chase to hold; the enquiry lane is not
            // milestone-keyed (raise is anchored to PM14 automatically, reply targets the reply-loop),
            // so it is neither required nor used there.
            if ((target.kind === "client" || target.kind === "solicitor") && !a.milestoneCode) {
              return out(`hold_lane on the ${target.kind} lane needs a milestoneCode (the chase to hold, from get_sale_tasks).`);
            }
            const movedBy = (await mcp.readIdentity(actor.userId))?.name ?? "the team";
            if ([a.contactId, a.side, a.enquiryScope].filter(Boolean).length !== 1) return out("Choose exactly one chase to move.");
            const { untilISO } = snoozeChoice(undefined, a.dateISO);
            const holdUntil = chaseHoldDate(untilISO).toISOString().slice(0, 10);
            const { result, duplicate } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
              rescheduleChaseThread({ transactionId: String(a.transactionId), target, milestoneCode: String(a.milestoneCode ?? ""), dateISO: untilISO }, movedBy, tx),
            );
            if (result && !result.ok) return out(holdLaneRefusal(target, a.milestoneCode ? String(a.milestoneCode) : undefined, result.error));
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_chase", action, saleId: String(a.transactionId), outcome: "completed", resultSummary: duplicate ? "idempotent replay" : `held to ${holdUntil}` }).catch(() => {});
            if (duplicate) return out("Already processed. Check get_automation_state for the current schedule.", { duplicate });
            return out(`Moved that one chase lane to ${holdUntil}. Nothing was sent.`, { holdUntil });
          }
          case "pause_file":
          case "resume_file": {
            if (!a.transactionId) return out(`${action} needs a transactionId.`);
            const paused = action === "pause_file";
            const { result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
              setFileClientEmailsPaused(String(a.transactionId), paused, scope, actor.userId, tx),
            );
            if (result && !result.ok) return out(result.error ?? "Not found.");
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_chase", action, saleId: String(a.transactionId), outcome: "completed", resultSummary: paused ? "file chasing paused" : "file chasing resumed" }).catch(() => {});
            return out(paused
              ? "Paused automatic client chasing for the WHOLE file. No client on this file is chased until you resume it."
              : "Resumed automatic client chasing for the file.");
          }
          case "pause_party":
          case "resume_party": {
            if (!a.transactionId || !a.audience) return out(`${action} needs a transactionId and an audience (vendor | purchaser | vendorSolicitor | purchaserSolicitor).`);
            const paused = action === "pause_party";
            const { result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
              setAudienceEmailsPaused(String(a.transactionId), a.audience as EmailAudience, paused, scope, actor.userId, tx),
            );
            if (result && !result.ok) return out(result.error ?? "Not found.");
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_chase", action, saleId: String(a.transactionId), outcome: "completed", resultSummary: `${a.audience} ${paused ? "paused" : "resumed"}` }).catch(() => {});
            return out(`${paused ? "Paused" : "Resumed"} chasing for the ${a.audience} on this file only. Other parties and the file-wide master are unchanged.`);
          }
          case "pause_contact":
          case "resume_contact": {
            if (!a.transactionId || !a.contactId) return out(`${action} needs a transactionId and a contactId.`);
            const paused = action === "pause_contact";
            const { result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
              setContactChaseEmailsPaused(String(a.transactionId), String(a.contactId), paused, scope, tx),
            );
            if (result && !result.ok) return out(result.error ?? "Not found.");
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_chase", action, saleId: String(a.transactionId), outcome: "completed", resultSummary: `contact ${paused ? "paused" : "resumed"}` }).catch(() => {});
            return out(`${paused ? "Paused" : "Resumed"} chasing for that one contact only. Everyone else on the file is unchanged.`);
          }
          default:
            return out(`Unknown action "${action}".`);
        }
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_chase", action, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        if (action === "snooze" || action === "snooze_many" || action === "extend" || action === "wake" || action === "hold_lane") {
          return out(err instanceof SnoozeRefusal ? err.message : "Could not change the reminder. Check the date and available tasks on this file.");
        }
        return out(`Could not ${action}: ${(err as Error).message}`);
      }
    },
  );

  server.registerTool(
    "manage_task",
    {
      title: "Assign, request or update a to-do",
      description:
        "Use action handover with saleRef and handover.type request, nudge or update. Get recipientRef, taskRef and version from get_sale_tasks view handovers. Requests follow the sale. Only a returned restoreDateRef allows undo of a previous overdue date. Repeat the saved version with previousDueDate as dueDate and no other edits. A nudge alerts the current assignee once in 24 hours. Only the person responsible can change progress. Omit approvalRef for a review, then repeat the exact handover with its separate TSP approvalRef. " +
        "For an existing internal task: assign / reassign (hand the task to a colleague - pass assigneeUserId; the assignee must be an ACTIVE member who already works files in your scope); " +
        "reopen (return a completed task or shared review to open, keeping its due date). Use create_task / complete_task / amend_task / reschedule_task / snooze_task for the other task operations. Only the creator can remove a task permanently in TSP. " +
        "Use taskId for assign, reassign and reopen only. For a shared review, use its taskRef as taskId. A hold return date is separate.",
      inputSchema: {
        action: z.enum(["assign", "reassign", "reopen", "handover"]),
        saleRef: z.string().min(1).optional(),
        handover: handover.optional(),
        approvalRef: z.string().min(1).optional(),
        taskId: z.string().min(1).optional().describe("The task id from get_sale_tasks or taskRef from get_work_queue lens todos"),
        assigneeUserId: z.string().optional().describe("Who to assign to (assign / reassign). Must be an active teammate in your scope."),
        ...idem,
      },
    },
    async (a) => {
      const action = String(a.action);
      if (action === "handover") {
        const { approvalRef, action: _action, idempotencyKey: _key, ...input } = a;
        const { reviewHandover } = await import("@/lib/services/mcp-task-requests");
        return reviewHandover({ mcp, scope, actor, baseUrl }, input, approvalRef);
      }
      if (!a.taskId || a.approvalRef || a.handover || a.saleRef) return out("Select one existing task by taskId.");
      const taskId = String(a.taskId);
      const idempotencyKey = a.idempotencyKey ? String(a.idempotencyKey) : undefined;
      const corr = idempotencyKey ?? `manage_task:${action}:${taskId}`;
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_task", action, outcome: "attempted" }).catch(() => {});
      try {
        if (action === "reopen") {
          const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
            updateLinkedTask(tx, scope, actor.userId, taskId, { status: "open" }),
          );
          if (!duplicate && result) await notifyTaskChange(scope, actor.userId, result).catch(() => {});
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_task", action, saleId: result?.transactionId ?? null, outcome: "completed", resultSummary: duplicate ? "idempotent replay" : "reopened" }).catch(() => {});
          if (duplicate) return out(repeatedTaskRequest, { duplicate: true });
          return out("Reopened the task.", { taskId, status: result?.status, duplicate });
        }
        // assign / reassign
        if (!a.assigneeUserId) return out(`${action} needs an assigneeUserId.`);
        const assigneeId = String(a.assigneeUserId);
        const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, async (tx) => {
          // Assignee ELIGIBILITY (requirement 4: not merely "the id exists"), matching the ordinary
          // application's canonical rule.
          if (scope.kind === "agency") {
            // Agency scope: the canonical assignable pool is listAssignableAgentsForAgency (same
            // agency, director/negotiator, non-demo, non-@tsp). Reused verbatim on the scoped tx
            // (visible via mcp_user_teammate), so an otherwise-eligible teammate is NOT excluded
            // just because they do not currently work a file the actor can see. Plus an active-
            // membership check (deactivated accounts can never be assigned work).
            const pool = await listAssignableAgentsForAgency(scope.agencyIds[0], tx);
            if (!pool.some((u) => u.id === assigneeId)) {
              throw new Error("that person isn't an assignable member of your agency (an active director or negotiator in your agency)");
            }
            const row = await tx.user.findFirst({ where: { id: assigneeId }, select: { deactivatedAt: true } });
            if (row?.deactivatedAt) throw new Error("that teammate's account is deactivated");
          } else {
            // Business / assigned (internal) scope: no same-agency roster policy applies, so keep the
            // bounded visibility check - the assignee must be visible via mcp_user_sender (an
            // owner/progressor of an in-scope file), active, and in the same tenant. No User-visibility
            // widening for non-agency callers.
            const assignee = await tx.user.findFirst({
              where: { id: assigneeId },
              select: { id: true, deactivatedAt: true, progressionBusinessId: true },
            });
            if (!assignee) throw new Error("that person isn't an eligible assignee in your scope (an active teammate who already works files you can see)");
            if (assignee.deactivatedAt) throw new Error("that teammate's account is deactivated");
            if (scope.kind === "business" && assignee.progressionBusinessId !== scope.businessId) throw new Error("that teammate is in a different business");
          }
          return updateLinkedTask(tx, scope, actor.userId, taskId, { assignedToId: assigneeId });
        });
        if (!duplicate && result) await notifyTaskChange(scope, actor.userId, result).catch(() => {});
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_task", action, saleId: result?.transactionId ?? null, outcome: "completed", resultSummary: duplicate ? "idempotent replay" : `assigned to ${assigneeId}` }).catch(() => {});
        if (duplicate) return out(repeatedTaskRequest, { duplicate: true });
        return out(action === "assign" ? "Assigned the task." : "Reassigned the task.", { taskId, assignedToId: assigneeId, duplicate });
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_task", action, outcome: "failed", resultSummary: taskError(err) }).catch(() => {});
        return out(`Could not ${action} that task: ${taskError(err)}`);
      }
    },
  );
}
