// lib/mcp/write-tools-canonical.ts
//
// Canonical write tools (deps/real mode): add note, record telephone call, create
// manual task, create follow-up reminder — all canonical writes to the real tables
// through the restricted role, persistent idempotency + audit. Plus the grounded
// milestone-confirmation PREVIEW and the canonical milestone EXECUTION (confirm_milestone),
// which runs the real confirmation + post-commit system effects and reports the actual
// persisted outcomes in plain English. Separate from the synthetic write-tools.ts (which
// stays the default for the synthetic transports/tests).

import { toUKDateStr } from "@/lib/utils";
import { directBooking } from "./direct-booking";
import { activityChange } from "./actions/activity-entry";
import { safeActivityInput } from "./secure-copy";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { canonicalAddNote, canonicalCreateTask, canonicalMilestonePreview, enquiryCloseState, canonicalUpdateTask } from "@/lib/mcp/repo/canonical-write";
import { canonicalMilestones } from "@/lib/mcp/repo/canonical-detail";
import { consumeAndExecute, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import { confirmationHash, selectReminder, lockReminder, finishReminder } from "@/lib/mcp/repo/reminder-confirmation";
import { loadEvidenceSource, insertMilestoneEvidenceInTx, attributionLine } from "@/lib/mcp/repo/canonical-correspondence-action";
import { AUTO_COUNTERPART_OF } from "@/lib/services/exchange-completion-rules";
import { milestoneCounterpartOutcome, enquiryLoopOutcome, repeatedTaskRequest } from "@/lib/mcp/response-accuracy";

type MRow = { code: string; status: string; title: string; side: string; prerequisites: string[] };
type ToolOutput = { content: Array<{ type: "text"; text: string }> };

// D-3 (Phase 4 Batch 4B): the consequential codes that ordinary confirm_milestone must refuse so they
// can only go through the dedicated exchange/completion preview+approval tools (which disclose the
// billing, reconciliation sweep, chain effects and near-irreversibility). Readiness gate (VM18/PM25)
// + exchange (VM19/PM26) + completion (VM20/PM27). Kept here next to the only tool that enforces it.
const EXCHANGE_CAP_CODES = new Set(["VM19", "PM26"]);
const COMPLETION_CAP_CODES = new Set(["VM20", "PM27"]);
const GATE_CAP_CODES = new Set(["VM18", "PM25"]);
const D3_CONSEQUENTIAL_CODES = new Set([...EXCHANGE_CAP_CODES, ...COMPLETION_CAP_CODES, ...GATE_CAP_CODES]);

function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}

export function registerCanonicalWriteTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const saleRef = { saleRef: z.string().min(1).describe("The sale id") };
  const reminderFields = {
    booking: directBooking.optional().describe("New PM9 survey or PM6 valuation only. Include eventDate separately unless a desktop valuation. Confirm access arrangements. For a provisional booking use preview_manage_booking."),
    chaseTaskId: z.string().min(1).optional().describe("To complete a reminder, use its pending chase id from get_sale_tasks and its matching milestoneCode. Use the same id for approval and execution."),
    confirmationDate: z.string().optional().describe("Only with chaseTaskId. Day confirmed, YYYY-MM-DD, defaults to today in the UK. Separate from the required eventDate for a booking."),
  };
  const idem = { idempotencyKey: z.string().optional().describe("Pass so a retry cannot create a duplicate") };
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };

  server.registerTool(
    "preview_manage_sale_activity",
    {
      description: "Review one file action in TSP. For the staff pilot only, check get_sale_details view fileMessages first. Give its side and version with fileMessagesRead to mark it read for yourself or fileMessage and plain content to save a message and mark that side read. No client notification or chase. For the TSP survey quote email, use surveyQuote with the current purchaser contactRef from get_sale_contacts. Check the buyer in TSP. Never request a portal token or send a private link yourself. Use propertyInformation or areaSales only with the matching lookup returned by get_sale_details. Each external lookup requires its own approval. Use the chainJourneys lookup from get_chain_workspace only when asked to check missing routes. Review postcode sharing in TSP. Use get_chain_checkins with notices true before chainResponse or dismissChainDecline. Copy the version and notificationRef for the selected response. WAITING needs a future reviewDate. WITHDRAW withdraws the whole sale and can notify neighbours. Always check the consequences in TSP. Dismissing a decline clears only your own banner. To apply a saved agent give savedChainAgent with nodeRef and agentRef from the chain search. Check the complete replacement in TSP. For private chain details use nodeRef and version from get_chain_checkins with chainTags for the whole label list, chainSearch for a client still looking or selling, or removeSolicitorNote for one side. Omit unchanged search fields. Null clears a field. For an already claimed sale use claimHistory and its version from get_sale_details view setup. Record only user-confirmed earlier events. Never claim a link, guess a date or assume a reported step is confirmed. After replacement use relistSetup with the current version from get_sale_details view setup. Provide a setup note in content for all professionals with file access or checkSellerOnward true to flag manual chain setup, or both. No link changes. For a listed Hub prompt use its exact hubItem change from get_work_queue lens hub. Snooze hides that issue for everyone on the file for 14 days. Clear a chain prompt only after checking it. This never edits the chain. For an explicit request to generate a shared File Summary use refreshSummary with no other change fields. This uses TSP’s AI service after approval. Use get_sale_activity view noteOptions for a new note or a manual log with named participants. For a reply, edit, removal or reaction use activityRef and version from view thread. Choose selected true to react, false to undo. Removal permanently deletes your own internal note or reply with no replies. For an explicitly requested reply alert, use view replyOptions. Pass the original author's personRef in notifyAuthorRef or include each @Full Name and its personRef in mentionRefs. Never include the same person twice. For a direct clientUpdate use final content and shareWithRefs from portalChoices. A device alert comes first with email as backup. For a conversation use shareLog. Use contactRefs for conversation participants and shareWithRefs for explicit names from portalChoices. Sharing can send email and device alerts. Review everyone and all wording in TSP. No chase.",
      inputSchema: activityChange.shape,
    },
    async request => {
      const { manageSaleActivity } = await import("@/lib/services/mcp-activity-threads");
      return manageSaleActivity({ mcp, scope, actor, baseUrl }, request);
    },
  );

  server.registerTool(
    "manage_sale_activity",
    {
      description: "Save only the exact file Activity change approved in TSP. Each change needs its own approval on this connection. For surveyQuote check delivery. Only provider_accepted confirms a handoff. A held or blocked request sends nothing. Do not retry an unknown outcome. For refreshSummary check refreshed and read get_sale_details view fileSummary again. For discussions reopen the thread. A clientUpdate posts immediately. Check activityRefs. Never infer receipt or repeat the post.",
      inputSchema: { ...activityChange.shape, approvalRef: z.string().min(1) },
    },
    async ({ approvalRef, ...request }) => {
      const { manageSaleActivity } = await import("@/lib/services/mcp-activity-threads");
      return manageSaleActivity({ mcp, scope, actor, baseUrl }, request, approvalRef);
    },
  );

  server.registerTool(
    "add_sale_note",
    {
      title: "Save a basic sale note",
      description: "Directly record a basic transaction note or call record without a discussion thread. Use preview_manage_sale_activity for TSP’s Activity screen, private team notes, conversations with named people and replies. Never use this shortcut to avoid an approval.",
      inputSchema: { ...saleRef, content: z.string().min(1), kind: z.enum(["note", "call"]).optional(), ...idem },
    },
    async (a) => {
      if (!safeActivityInput(String(a.content))) return out("Keep links, credentials and payment details in TSP.");
      const r = await canonicalAddNote(mcp, scope, actor, { saleId: String(a.saleRef), content: String(a.content), kind: (a.kind as "note" | "call") ?? "note", idempotencyKey: a.idempotencyKey ? String(a.idempotencyKey) : undefined });
      if (!r.ok) return out(`Could not record that: ${r.error}`);
      return out(r.duplicate ? "An identical entry was already recorded — not duplicated." : `Recorded on the file.`, { noteId: r.noteId ?? null, duplicate: !!r.duplicate });
    },
  );

  server.registerTool(
    "create_task",
    {
      title: "Create a manual task or follow-up reminder",
      description: "Create a manual task, or a follow-up reminder (kind:'reminder', with a dueDate), on a sale. Canonical write through the restricted role; idempotent via idempotencyKey.",
      inputSchema: { ...saleRef, title: z.string().min(1), dueDate: z.string().optional().describe("ISO date"), kind: z.enum(["task", "reminder"]).optional(), ...idem },
    },
    async (a) => {
      const r = await canonicalCreateTask(mcp, scope, actor, { saleId: String(a.saleRef), title: String(a.title), dueDate: a.dueDate ? String(a.dueDate) : undefined, kind: (a.kind as "task" | "reminder") ?? "task", idempotencyKey: a.idempotencyKey ? String(a.idempotencyKey) : undefined });
      if (!r.ok) return out(`Could not create that: ${r.error}`);
      if (r.duplicate) return out(repeatedTaskRequest, { duplicate: true });
      return out(`Created on the file.`, { taskId: r.taskId ?? null, duplicate: false });
    },
  );

  const taskRef = { taskId: z.string().min(1).describe("The task id from get_sale_tasks or taskRef from get_work_queue lens todos") };

  server.registerTool(
    "complete_task",
    {
      title: "Mark a task complete",
      description: "Finish a file task you are responsible for or a shared file review. Pass its taskRef as taskId. A hold return date has no task to complete. Use manage_task action reopen to put a completed item back. Check the current list after a repeat.",
      inputSchema: { ...taskRef, ...idem },
    },
    async (a) => {
      const r = await canonicalUpdateTask(mcp, scope, actor, { taskId: String(a.taskId), patch: { status: "done" }, opLabel: "complete_task", idempotencyKey: a.idempotencyKey ? String(a.idempotencyKey) : undefined });
      if (!r.ok) return out(`Could not complete that task: ${r.error}`);
      if (r.duplicate) return out(repeatedTaskRequest, { duplicate: true });
      return out("Marked the task complete.", { taskId: r.taskId, status: r.status, duplicate: false });
    },
  );

  server.registerTool(
    "amend_task",
    {
      title: "Amend a task's title or notes",
      description: "Edit an existing manual task's title and/or notes. Does NOT reassign ownership, move the task between sales or agencies, or change due dates (use reschedule_task). Canonical update through the restricted role; idempotent; audited.",
      inputSchema: { ...taskRef, title: z.string().min(1).optional(), notes: z.string().optional(), ...idem },
    },
    async (a) => {
      if (a.title === undefined && a.notes === undefined) return out("Nothing to amend — provide a new title and/or notes.");
      const patch: { title?: string; notes?: string | null } = {};
      if (a.title !== undefined) patch.title = String(a.title);
      if (a.notes !== undefined) patch.notes = String(a.notes);
      const r = await canonicalUpdateTask(mcp, scope, actor, { taskId: String(a.taskId), patch, opLabel: "amend_task", idempotencyKey: a.idempotencyKey ? String(a.idempotencyKey) : undefined });
      if (!r.ok) return out(`Could not amend that task: ${r.error}`);
      if (r.duplicate) return out(repeatedTaskRequest, { duplicate: true });
      return out("Updated the task.", { taskId: r.taskId, duplicate: false });
    },
  );

  server.registerTool(
    "reschedule_task",
    {
      title: "Reschedule a task (set its due date)",
      description: "Set an existing manual task's due date to a specific date (ISO). Pass an empty string to clear the due date. Canonical update through the restricted role; idempotent; audited.",
      inputSchema: { ...taskRef, dueDate: z.string().describe("ISO date, or empty string to clear"), ...idem },
    },
    async (a) => {
      const dueDate = String(a.dueDate).trim() === "" ? null : String(a.dueDate);
      const r = await canonicalUpdateTask(mcp, scope, actor, { taskId: String(a.taskId), patch: { dueDate }, opLabel: "reschedule_task", idempotencyKey: a.idempotencyKey ? String(a.idempotencyKey) : undefined });
      if (!r.ok) return out(`Could not reschedule that task: ${r.error}`);
      if (r.duplicate) return out(repeatedTaskRequest, { duplicate: true });
      return out(dueDate ? `Rescheduled the task to ${dueDate}.` : "Cleared the task's due date.", { taskId: r.taskId, dueDate, duplicate: false });
    },
  );

  server.registerTool(
    "snooze_task",
    {
      title: "Snooze a task by a number of days",
      description: "Push an existing manual task's due date out by a number of days from today (e.g. 'snooze 7 days'). A convenience over reschedule_task. Canonical update through the restricted role; idempotent; audited.",
      inputSchema: { ...taskRef, days: z.number().int().min(1).max(365).describe("Days from today to snooze until"), ...idem },
    },
    async (a) => {
      const days = Number(a.days);
      const due = new Date(toUKDateStr(new Date()));
      due.setUTCDate(due.getUTCDate() + days);
      const dueDate = due.toISOString().slice(0, 10);
      const r = await canonicalUpdateTask(mcp, scope, actor, { taskId: String(a.taskId), patch: { dueDate }, opLabel: "snooze_task", idempotencyKey: a.idempotencyKey ? String(a.idempotencyKey) : undefined });
      if (!r.ok) return out(`Could not snooze that task: ${r.error}`);
      if (r.duplicate) return out(repeatedTaskRequest, { duplicate: true });
      return out(`Snoozed the task ${days} day${days === 1 ? "" : "s"} (now due ${due.toISOString().slice(0, 10)}).`, { taskId: r.taskId, dueDate, duplicate: false });
    },
  );

  server.registerTool(
    "preview_milestone_confirmation",
    {
      title: "Preview a milestone confirmation",
      description: "For a new survey or lender valuation, check the date, key collection, firm and level in booking. For PM9 use preview_manage_booking with operation options first. Show the real consequences of confirming a milestone, WITHOUT changing anything. To mark a specific reminder done, include chaseTaskId. Use get_sale_tasks first. Do not drop a rejected selection or date. Grounded in the canonical rules: the step being confirmed, the matching step on the other side (if any), which next steps become available, the reminder/chase that will be completed or cancelled, which clients will be notified (and who won't, and why), the client-portal effect, and any exchange/completion/billing effect. Each is marked guaranteed, conditional or not-yet-determinable. If confirmable, mints a bound, persistent approval requiring the user's independent confirmation. Optionally pass correspondenceRef (from search_inbound_correspondence) to base this on an inbound email; the evidence is shown on the approval page and BOUND into the approval, so confirm_milestone must cite the same email and it cannot be swapped after the human approves.",
      inputSchema: { ...saleRef, ...reminderFields, milestoneCode: z.string().min(1).describe("e.g. VM12 / PM20"), eventDate: z.string().optional(), correspondenceRef: z.string().optional().describe("The source inbound email this confirmation is based on (from search_inbound_correspondence)") },
    },
    async (a) => {
      if (a.booking !== undefined || a.milestoneCode === "PM9" || a.milestoneCode === "PM6") {
        const { reviewDirectBooking } = await import("@/lib/services/mcp-direct-booking");
        return reviewDirectBooking({ mcp, scope, actor, baseUrl }, a, false);
      }
      // D-3 cap mirrored at preview so the AI is routed to the dedicated tool BEFORE an approval is
      // ever minted (not just refused at execute).
      const previewCode = String(a.milestoneCode);
      if (D3_CONSEQUENTIAL_CODES.has(previewCode)) {
        const tool = COMPLETION_CAP_CODES.has(previewCode) ? "preview_confirm_completion" : "preview_confirm_exchange";
        return out(`${previewCode} records ${EXCHANGE_CAP_CODES.has(previewCode) ? "exchange of contracts" : COMPLETION_CAP_CODES.has(previewCode) ? "completion" : "exchange readiness"} — a consequential event. Use ${tool} instead; it previews the reconciliation sweep, the exact billing effect and the chain consequences before you confirm. No approval issued here.`, { confirmable: false, useInstead: tool });
      }
      const p = await canonicalMilestonePreview(mcp, scope, actor, { saleId: String(a.saleRef), chaseTaskId: a.chaseTaskId, confirmationDate: a.confirmationDate, milestoneCode: String(a.milestoneCode), eventDate: a.eventDate ? String(a.eventDate) : undefined, correspondenceRef: a.correspondenceRef ? String(a.correspondenceRef) : undefined });
      if (!p) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      const url = p.approvalRef ? approvalUrl(p.approvalRef) : null;
      const note = url
        ? `${p.note}\n\nGive the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL). They review and approve it in TSP; you cannot approve it yourself:\n[Open for approval](${url})\nAfter they approve, call confirm_milestone with this approvalRef, or check_approval_status to see if they've approved.`
        : p.note;
      return out(note, { ...p, approvalUrl: url });
    },
  );

  server.registerTool(
    "confirm_milestone",
    {
      title: "Confirm a milestone",
      description: "Repeat the exact approved booking and date for a new survey or valuation. Execute a user-approved milestone confirmation through the canonical confirmation operation (completeMilestone + bilateral counterpart + exchange-date + the in-transaction consequences: reminders/chase, billing stamp, trackers, reflections), run on the restricted DB connection inside the one-time, bound, human-confirmed approval. For a reminder keep the exact approved chaseTaskId and confirmationDate. Succeeds only if the user independently confirmed this exact action. Post-commit system effects (client notifications, completion status-flip, onward-chain cascade, chain + internal activity log) are dispatched immediately after commit and reported back per effect with their actual outcome (completed / held / suppressed / pending / failed); an intercepted notification is reported as held, never as sent or delivered. Optionally pass correspondenceRef (from search_inbound_correspondence) to record that this confirmation was evidenced by that inbound email; the attribution is written atomically with the confirmation. The human approval is still required regardless; correspondence only grounds an action you're already entitled and approved to take, never authorises it.",
      inputSchema: { ...saleRef, ...reminderFields, milestoneCode: z.string().min(1), approvalRef: z.string().min(1), eventDate: z.string().optional(), correspondenceRef: z.string().optional().describe("The source inbound email that evidenced this confirmation (from search_inbound_correspondence)") },
    },
    async (a) => {
      if (a.booking !== undefined || a.milestoneCode === "PM9" || a.milestoneCode === "PM6") {
        const { reviewDirectBooking } = await import("@/lib/services/mcp-direct-booking");
        return reviewDirectBooking({ mcp, scope, actor, baseUrl }, a, true);
      }
      const saleId = String(a.saleRef);
      const code = String(a.milestoneCode);
      const eventDate = a.eventDate ? String(a.eventDate) : undefined;
      // Re-establish confirmability + the current state-version from real data.
      const checklist = (await canonicalMilestones(mcp, scope, saleId)) as { vendor: Array<MRow>; purchaser: Array<MRow> } | null;
      if (!checklist) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      const entry = [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === code);
      if (!entry) return out(`${code} is not applicable to this sale.`);
      if (entry.status !== "available") return out(`"${entry.title}" cannot be confirmed (${entry.status}).`, { executed: false });
      // D-3 (Phase 4 Batch 4B): confirm_milestone must NOT be a back door to the consequential
      // exchange / completion / readiness-gate events — those carry billing, a reconciliation sweep,
      // chain effects and near-irreversibility, so they require the dedicated preview+approval tools
      // whose previews disclose all of that. Capped at BOTH preview and execute. Every ordinary step
      // stays confirmable here. (Confirming one of these via completeMilestone would otherwise trigger
      // maybeStampExchange + the bilateral cascade without the exchange-specific disclosure.)
      if (D3_CONSEQUENTIAL_CODES.has(code)) {
        const tool = COMPLETION_CAP_CODES.has(code) ? "preview_confirm_completion" : EXCHANGE_CAP_CODES.has(code) ? "preview_confirm_exchange" : null;
        return out(
          tool
            ? `"${entry.title}" records ${EXCHANGE_CAP_CODES.has(code) ? "exchange of contracts" : "completion"} — a consequential event with billing, a reconciliation sweep and chain effects. Use ${tool} instead, which shows the full consequences before you confirm. Not confirmed here.`
            : `"${entry.title}" is the exchange-readiness gate and is handled as part of recording exchange — use preview_confirm_exchange (it reconciles the readiness steps). Not confirmed here.`,
          { executed: false, useInstead: tool ?? "preview_confirm_exchange" },
        );
      }
      const side = checklist.vendor.some((m) => m.code === code) ? "vendor" : "purchaser";
      const nameOf = (c: string): string => [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === c)?.title ?? c;

      const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";

      // D3 evidence: if a source email is cited, re-validate it is an INBOUND email in the actor's
      // scope BEFORE confirming (req 4), and capture the durable snapshot. Refuse to attribute to
      // evidence we can't independently see — but NEVER let the email authorise the action: the
      // human-bound approval below is still the sole authoriser.
      const evidence = a.correspondenceRef ? await loadEvidenceSource(mcp, scope, String(a.correspondenceRef)) : null;
      if (a.correspondenceRef && !evidence) {
        return out(`I won't attribute this confirmation to evidence I can't see: that correspondenceRef isn't an inbound email on one of your sales. Nothing was confirmed — open it with get_correspondence first, or omit correspondenceRef.`, { executed: false });
      }
      // The correspondenceRef is part of the bound payload (it was hashed into the approval at preview
      // time), so a confirm that cites a DIFFERENT email — or omits one when the approval bound one, or
      // vice versa — fails the payload-hash check in consumeAndExecute. Evidence cannot be substituted
      // after human approval.
      // state_version binds the milestone STATUS *and* its authoritative position version (`<status>@<seq>`),
      // recomputed here from live data by the SAME helper the preview used. This closes the ABA hole: an
      // approval minted before an intervening confirm/reverse (even one that returned the step to the same
      // status) carries a stale seq and is refused below with a re-preview prompt. Two independently approved
      // requests for the same transition can't both land — the first advances the seq, the second is stale.
      const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
      const authority = await mcp.withScope(scope, (tx) =>
        milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }),
      );
      const closing = code === "PM20" || code === "VM21" ? await mcp.withScope(scope, tx =>
        enquiryCloseState(tx, scope, saleId, code)) : null;
      const stateVersion = closing ? authority + ":" + closing.snapshot : authority;
      const lookup = await mcp.withScope(scope, tx => selectReminder(tx, scope, saleId, code, a));
      if ("error" in lookup) return out(lookup.error, { executed: false });
      const { selected } = lookup;
      const binding = { action: "confirm_milestone", agencyId, saleId,
        payloadHash: confirmationHash(code, eventDate, a.correspondenceRef || undefined, selected), stateVersion };
      // Resolve the confirmer's REAL display name through the restricted own-row read
      // (the same identity read used per request; no extra grant), so the canonical
      // confirmation records the actual person — matching a UI confirm — rather than
      // an empty name in any rendered summary.
      const confirmerName = (await mcp.readIdentity(actor.userId))?.name ?? "";
      // Durable, uniform integration audit (doc 27 §14 fix): the milestone-confirm path
      // previously wrote McpApproval + McpConfirmationEffect + CorrespondenceAction but NO
      // McpIntegrationAudit row, so its auditCorrelationId resolved to nothing — unlike the
      // chain + email writes. This correlationId is written here (attempted -> completed/failed)
      // AND stamped on the CorrespondenceAction below, so the durable audit trail is uniform and
      // every evidence row's auditCorrelationId resolves. Fire-and-forget: an audit hiccup never
      // fails the confirmation. Business ACTION (write) only — reads stay ephemeral telemetry.
      const auditCorrelationId = randomUUID();
      await recordPersistentAudit(mcp, { correlationId: auditCorrelationId, actorUserId: actor.userId, agencyId, tool: "confirm_milestone", action: "confirm_milestone", saleId, outcome: "attempted", resultSummary: `${code}${a.correspondenceRef ? " evidenced" : ""}` }).catch(() => {});
      try {
        // Dynamic import keeps the confirmation chain (server-only-coupled) out of the
        // MCP server's import graph until a confirm is actually executed.
        const { confirmMilestoneCore } = await import("@/lib/services/milestones");
        const { createConfirmationEffects } = await import("@/lib/services/mcp-confirm/system-effects-runner");
        // Idempotency / effect-dedup / evidence key is scoped to the INDIVIDUAL APPROVAL, not permanently
        // to (sale, milestone). Replaying the SAME approved action is still refused (its approval flips to
        // 'executed'; a second execute hits that guard) and a concurrent double-run collides on this same
        // key — but a genuinely NEW approval after a legitimate reversal gets a fresh key and can execute,
        // instead of being rejected forever as a "duplicate" of the first confirmation. (obs: 22 Elm Grove.)
        const confirmationKey = `confirm:${saleId}:${code}:${String(a.approvalRef)}`;
        const CONFIRM_PAIRS: Record<string, string> = { VM19: "PM26", PM26: "VM19", VM20: "PM27", PM27: "VM20" };
        // We AWAIT the canonical execution for its effects; the counterpart + enquiry-loop outcomes
        // reported below are derived from canonical before/after state (not this return value).
        await consumeAndExecute(mcp, scope, actor.userId, { ref: String(a.approvalRef), expected: binding, idempotencyKey: confirmationKey, executingGrantId: actor.grantId }, async (tx) => {
          if (closing && (await enquiryCloseState(tx, scope, saleId, code, true))?.snapshot !== closing.snapshot)
            throw new Error("Enquiries changed. Review the latest replies before confirming.");
          const def = await tx.milestoneDefinition.findFirst({ where: { code }, select: { id: true } });
          if (!def) throw new Error(`milestone ${code} not found`);
          // Pass the VALIDATED evidence key so the canonical milestone decision records basisKind='evidence'
          // (not 'manual') when this confirmation is grounded in correspondence. Evidence is never inferred
          // from the actor — only from this already-loaded + validated source.
          if (selected) await lockReminder(tx, scope, saleId, code, selected, eventDate);
          const core = await confirmMilestoneCore({ transactionId: saleId, milestoneDefinitionId: def.id, confirmer: { kind: "user", id: actor.userId, name: confirmerName }, eventDate: eventDate ? new Date(eventDate) : null, completedAt: selected ? new Date(selected.confirmationDate) : undefined, skipSystemSideEffects: true, decisionEvidenceKey: evidence?.correspondenceKey ?? null, decisionApprovalRef: String(a.approvalRef) }, tx);
          if (selected) await finishReminder(tx, scope, saleId, selected);
          // Durably queue the post-commit SYSTEM effects INSIDE this restricted tx, so
          // the effect ledger is atomic with the confirmation (if the confirm rolls
          // back, no effects exist; UNIQUE(confirmation_key,kind) => a retry never
          // duplicates the set).
          await createConfirmationEffects(tx, {
            confirmationKey, transactionId: saleId, milestoneCode: code,
            counterpartCode: core.counterpartCompleted ? (CONFIRM_PAIRS[code] ?? null) : null,
            side, actorUserId: actor.userId, agencyId,
          });
          // D4 source attribution: write the evidence ledger row INSIDE this restricted confirm tx,
          // so a committed confirmation always carries its attribution and a rolled-back one has
          // neither (atomic, like the effect ledger above). The partial unique on executed rows makes
          // re-confirming the identical step from the identical email a no-op (belt-and-braces over the
          // milestone state machine, which already blocks a second confirm of a complete step).
          if (evidence) {
            await insertMilestoneEvidenceInTx(tx, {
              source: evidence, agencyId, actorUserId: actor.userId, targetId: saleId,
              actionKey: `milestone:${code}:confirmed`, approvalRef: String(a.approvalRef),
              resultRef: confirmationKey, auditCorrelationId,
            });
          }
          return { result: core, summary: `confirmed ${core.code}${core.counterpartCompleted ? " + counterpart" : ""}` };
        });

        // Normal execution path: run the queued effects IMMEDIATELY after commit
        // (privileged, confirmation-specific). Best-effort — any effect left pending or
        // failed is recovered by the hourly drain sweep, so a runner hiccup never fails
        // the confirmation response or loses an effect.
        let effectCounts: unknown = null;
        try {
          const { processConfirmationEffects } = await import("@/lib/services/mcp-confirm/system-effects-runner");
          effectCounts = await processConfirmationEffects({ confirmationKey });
        } catch (e) {
          effectCounts = { deferredToSweep: true, error: (e as Error).message };
        }

        // Report the ACTUAL persisted outcomes, in plain English, with no internal codes.
        const { describeConfirmationEffects } = await import("@/lib/services/mcp-confirm/system-effects-runner");
        const report = await describeConfirmationEffects(confirmationKey).catch(() => null);
        // Re-read the checklist + this step's reminder/chase AFTER the commit, so what we report
        // is what persisted (newly-available next steps, reminder completed, chase cancelled).
        const after = (await canonicalMilestones(mcp, scope, saleId)) as { vendor: Array<MRow>; purchaser: Array<MRow> } | null;
        const newlyAvailable = after
          ? [...after.vendor, ...after.purchaser].filter((m) => m.status === "available" && (m.prerequisites ?? []).includes(code)).map((m) => m.title)
          : [];
        const rc = await mcp.withScope(scope, async (tx) => {
          const sale = await tx.$queryRaw<Array<{ a: string }>>`SELECT "propertyAddress" AS a FROM "PropertyTransaction" WHERE id = ${saleId}`;
          const reminder = await tx.reminderLog.findFirst({ where: { id: selected?.logId, transactionId: saleId, reminderRule: { targetMilestoneCode: code } }, select: { status: true } });
          const chase = await tx.chaseTask.findFirst({ where: { id: selected?.id, transactionId: saleId, reminderLog: { reminderRule: { targetMilestoneCode: code } } }, orderBy: { updatedAt: "desc" }, select: { status: true, chaseCount: true } });
          // Re-read the enquiry tracker so the summary reports the ACTUAL open/close outcome this
          // confirm produced (PM14/VM10 open it, PM20/VM21 close it — via completeMilestone's
          // syncEnquiryTracker), not merely the preview's projection.
          const tracker = await tx.enquiryTracker.findFirst({ where: { transactionId: saleId }, select: { closedAt: true } });
          return { reminder, chase, address: sale[0]?.a ?? saleId, tracker };
        }).catch(() => ({ reminder: null as { status: string } | null, chase: null as { status: string; chaseCount: number } | null, address: saleId, tracker: null as { closedAt: Date | null } | null }));

        // Counterpart outcome derived from CANONICAL before/after state, not confirmMilestoneCore's
        // `counterpartCompleted` (which is set only for the exchange/completion bilateral pairs —
        // PM14→VM10 and PM20→VM21 complete via completeMilestone's reflection, so that flag is false
        // for them and the response wrongly read null). AUTO_COUNTERPART_OF is the same canonical
        // auto-counterpart map the preview uses. We distinguish a NEWLY completed counterpart from one
        // that was ALREADY complete before this confirm (idempotent re-confirm / out-of-order ticks).
        const counterpartCode = AUTO_COUNTERPART_OF[code] ?? null;
        const cpBefore = counterpartCode ? [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === counterpartCode)?.status : undefined;
        const cpAfter = counterpartCode && after ? [...after.vendor, ...after.purchaser].find((m) => m.code === counterpartCode)?.status : undefined;
        const { newlyCompleted: counterpartNewly, alreadyComplete: counterpartAlready } = milestoneCounterpartOutcome(cpBefore, cpAfter);
        const enquiryLoop = enquiryLoopOutcome(code, rc.tracker?.closedAt ?? null, !!rc.tracker);

        const lines: string[] = [`Confirmed "${entry.title}" on ${rc.address}${eventDate ? ` dated ${eventDate}` : ""}.`];
        if (counterpartCode && counterpartNewly) lines.push(`• Also completed its automatic counterpart "${nameOf(counterpartCode)}" (the matching step on the other side).`);
        else if (counterpartCode && counterpartAlready) lines.push(`• Its automatic counterpart "${nameOf(counterpartCode)}" was already complete — no change.`);
        // Enquiry reply-loop: report the ACTUAL tracker transition this confirm produced.
        if (enquiryLoop === "opened") lines.push(`• Opened the enquiry reply-loop (the ball is with the seller's solicitor; the pre-loop "get enquiries raised" chase is closed).`);
        else if (enquiryLoop === "closed") lines.push(`• Closed the enquiry reply-loop (no further enquiry chases; its reply clock / pack hold stop applying — movement history kept).`);
        if (selected) lines.push(`• Recorded “${selected.name}” as done on ${selected.confirmationDate}. This step’s reminders are closed.`);
        else if (rc.reminder?.status === "completed") lines.push(`• This step's reminder was marked complete${rc.chase?.status === "cancelled" ? ` and its active chase cancelled (${rc.chase.chaseCount} recorded, history kept)` : ""}.`);
        else if (rc.chase?.status === "cancelled") lines.push(`• The active chase for this step was cancelled (${rc.chase.chaseCount} recorded, history kept).`);
        if (newlyAvailable.length) lines.push(`• Now available: ${newlyAvailable.join(", ")}.`);
        for (const e of report?.effects ?? []) {
          if (e.effect === "client_notification" && report?.notifications) {
            const parts = report.notifications.recipients.map((r) => `the ${r.party} (${r.outcome === "held" ? "held, not sent" : r.outcome === "suppressed" ? `not emailed, ${r.reason}` : r.outcome === "pending" ? "queued briefly, pending" : "notified"})`);
            lines.push(`• Client notifications: ${report.notifications.delivery === "intercepted_held" ? "INTERCEPTED on this environment, nothing sent or delivered" : "sent via the usual channel"}. ${parts.join("; ")}.`);
          } else {
            lines.push(`• ${e.label}: ${e.status}.`);
          }
        }
        lines.push(`• The step now shows as complete on the client portal.`);
        if (evidence) lines.push(`• ${attributionLine(evidence)}`);

        await recordPersistentAudit(mcp, { correlationId: auditCorrelationId, actorUserId: actor.userId, agencyId, tool: "confirm_milestone", action: "confirm_milestone", saleId, outcome: "completed", resultSummary: `confirmed ${code}${counterpartNewly ? ` + counterpart ${counterpartCode}` : ""}${enquiryLoop ? ` (enquiry loop ${enquiryLoop})` : ""}${evidence ? ` evidenced by ${evidence.sender ?? "correspondence"}` : ""}` }).catch(() => {});
        return out(lines.join("\n"), {
          executed: true,
          evidence: evidence ? { from: evidence.sender, subject: evidence.subject, receivedAt: evidence.receivedAt?.toISOString() ?? null } : null,
          milestone: entry.title,
          side: side === "vendor" ? "seller" : "buyer",
          eventDate: eventDate ?? null,
          // The ACTUAL counterpart outcome from canonical state: name + whether THIS confirm
          // completed it (newlyCompleted) or it was already complete (alreadyComplete). null when the
          // step has no auto-counterpart.
          counterpartCompleted: counterpartCode
            ? { name: nameOf(counterpartCode), newlyCompleted: counterpartNewly, alreadyComplete: counterpartAlready && !counterpartNewly }
            : null,
          enquiryLoop,
          nowAvailable: newlyAvailable,
          reminderCompleted: !!selected || rc.reminder?.status === "completed",
          ...(selected && { chaseDone: selected.id, confirmationDate: selected.confirmationDate }),
          chaseCancelled: rc.chase?.status === "cancelled" ? { count: rc.chase.chaseCount } : null,
          effects: report?.effects ?? [],
          notifications: report?.notifications ?? null,
          effectCounts,
          portal: "shows complete",
        });
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: auditCorrelationId, actorUserId: actor.userId, agencyId, tool: "confirm_milestone", action: "confirm_milestone", saleId, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not confirmed: ${(err as Error).message}`, { executed: false });
      }
    },
  );
}
