// lib/mcp/write-tools.ts
//
// Write tools for the MCP foundation (P-F): add notes / telephone records, create
// tasks / reminders, and preview → confirm a milestone. Everything runs through
// the reusable guarded-write pipeline (lib/mcp/actions/execute.ts): scope-checked,
// idempotent, audited, and — for the sensitive milestone confirmation — gated on a
// TSP-minted, bound, one-time approval token. NO external notifications are sent;
// milestone confirmation records state only in this synthetic build.
//
// Reuse note: the canonical production writes (confirmMilestoneCanonical,
// createCommunicationRecord, createTaskCanonical — ADR-006) plug in as the
// `apply` step once real data is authorised behind the DB-isolation gate; here the
// applier is the synthetic store.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { SyntheticSale } from "@/lib/mcp/synthetic/fixtures";
import { readableSaleByRef } from "@/lib/mcp/scope";
import { recordAudit, type McpActor } from "@/lib/mcp/audit";
import { runGuardedWrite, type WriteCtx } from "@/lib/mcp/actions/execute";
import { addNote, addTask, confirmMilestone, stateVersionFor } from "@/lib/mcp/actions/store";
import { computeMilestonePreview } from "@/lib/mcp/actions/milestone-preview";
import { createPendingApproval, hashPayload } from "@/lib/mcp/actions/approval";
import { enqueueMilestoneNotifications } from "@/lib/mcp/comms/notify";
import { milestoneRecipients } from "@/lib/mcp/comms/recipients";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}

export function registerWriteTools(server: McpServer, scope: AccessScope, sales: SyntheticSale[], actor: McpActor): void {
  const ctx: WriteCtx = { actor, scope, sales };
  const saleRef = { saleRef: z.string().min(1).describe("The sale reference, e.g. SALE-A1") };
  const idem = { idempotencyKey: z.string().optional().describe("Optional key so a retried request cannot create a duplicate") };

  // ── add_sale_note (including telephone conversation records) ──
  server.registerTool(
    "add_sale_note",
    {
      title: "Add a note or telephone record",
      description: "Record a note, or a telephone-conversation record (kind:'call'), on a sale. Low-risk and attributable. Idempotent — pass idempotencyKey so a retry cannot create a duplicate.",
      inputSchema: { ...saleRef, content: z.string().min(1).describe("The note / call summary"), kind: z.enum(["note", "call"]).optional(), ...idem },
    },
    async (a) =>
      runGuardedWrite(ctx, {
        tool: "add_sale_note",
        action: "add_sale_note",
        saleRef: String(a.saleRef),
        payload: { content: String(a.content), kind: (a.kind as "note" | "call") ?? "note" },
        idempotencyKey: a.idempotencyKey ? String(a.idempotencyKey) : undefined,
        apply: (sale) => {
          const n = addNote(sale.id, { kind: (a.kind as "note" | "call") ?? "note", content: String(a.content), byUserId: actor.userId });
          return { output: out(`Recorded a ${n.kind} on ${sale.saleRef}.`, { noteId: n.id, kind: n.kind, at: n.at }), summary: `note ${n.id}` };
        },
      }),
  );

  // ── create_task / reminder ──
  server.registerTool(
    "create_task",
    {
      title: "Create a task or follow-up reminder",
      description: "Create a manual task or a follow-up reminder (kind:'reminder') on a sale. Idempotent via idempotencyKey.",
      inputSchema: { ...saleRef, title: z.string().min(1), dueDate: z.string().optional().describe("ISO date, optional"), kind: z.enum(["task", "reminder"]).optional(), ...idem },
    },
    async (a) =>
      runGuardedWrite(ctx, {
        tool: "create_task",
        action: "create_task",
        saleRef: String(a.saleRef),
        payload: { title: String(a.title), dueDate: a.dueDate ? String(a.dueDate) : null, kind: (a.kind as "task" | "reminder") ?? "task" },
        idempotencyKey: a.idempotencyKey ? String(a.idempotencyKey) : undefined,
        apply: (sale) => {
          const t = addTask(sale.id, { title: String(a.title), kind: (a.kind as "task" | "reminder") ?? "task", dueDate: a.dueDate ? String(a.dueDate) : null, byUserId: actor.userId });
          return { output: out(`Created a ${t.kind} on ${sale.saleRef}.`, { taskId: t.id, kind: t.kind, dueDate: t.dueDate }), summary: `task ${t.id}` };
        },
      }),
  );

  // ── preview_milestone_confirmation (read-only; mints the approval) ──
  server.registerTool(
    "preview_milestone_confirmation",
    {
      title: "Preview a milestone confirmation",
      description: "Show the full side-effects of confirming a milestone — counterpart milestone, per-recipient notifications, tasks/reminders, chain updates, billing — WITHOUT changing anything. If it can be confirmed, returns a one-time, expiring approvalToken bound to this exact action and the sale's current state. You MUST pass that token to confirm_milestone.",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1).describe("e.g. VM12 or PM20"), eventDate: z.string().optional() },
    },
    async (a) => {
      const input = { saleRef: a.saleRef, milestoneCode: a.milestoneCode, eventDate: a.eventDate };
      const sale = readableSaleByRef(scope, sales, String(a.saleRef));
      if (!sale) {
        recordAudit({ actor, tool: "preview_milestone_confirmation", input, outcome: "not_found", resultSummary: "not found / out of scope" });
        return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      }
      const preview = computeMilestonePreview(sale, String(a.milestoneCode), a.eventDate ? String(a.eventDate) : undefined);
      if ("error" in preview) {
        recordAudit({ actor, tool: "preview_milestone_confirmation", input, outcome: "error", resultSummary: preview.error });
        return out(preview.error);
      }
      let approvalRef: string | null = null;
      let expiresInS: number | null = null;
      if (preview.confirmable) {
        const payload = { milestoneCode: preview.milestoneCode, eventDate: preview.eventDate };
        const pending = createPendingApproval({ action: "confirm_milestone", actorUserId: actor.userId, saleId: sale.id, payloadHash: hashPayload(payload), stateVersion: preview.stateVersion });
        approvalRef = pending.ref;
        expiresInS = pending.expiresInS;
      }
      recordAudit({ actor, tool: "preview_milestone_confirmation", input, outcome: "proposed", resultSummary: preview.confirmable ? `pending approval for ${preview.milestoneCode} (awaiting user confirmation)` : `preview only (${preview.blockedReason})` });
      const note = preview.confirmable
        ? `Preview of confirming ${preview.milestoneCode} on ${sale.saleRef}. This action is NOT yet approved — it requires the user's INDEPENDENT confirmation in TSP (you cannot approve it yourself). Ask the user to confirm; once they have, call confirm_milestone with this approvalRef (expires in ${expiresInS}s, single use, bound to this exact action + the sale's current state). No notifications are sent.`
        : `${preview.milestoneCode} on ${sale.saleRef} cannot be confirmed: ${preview.blockedReason}. No approval issued.`;
      return out(note, { preview, approvalRef, requiresUserConfirmation: preview.confirmable });
    },
  );

  // ── confirm_milestone (requires the approval; synthetic apply; no external sends) ──
  server.registerTool(
    "confirm_milestone",
    {
      title: "Confirm a milestone",
      description: "Confirm a milestone using the approvalRef from preview_milestone_confirmation. This only succeeds if the USER has independently confirmed the action in TSP — you cannot approve it yourself. The approval must be unexpired, unused, and still match the action, user, property, payload and current state. Confirmation records state only — NO external client notifications are sent in this build. Idempotent + first-writer-wins (a repeat is a safe no-op).",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1), eventDate: z.string().optional(), approvalRef: z.string().min(1).describe("From preview_milestone_confirmation (must be user-confirmed)"), ...idem },
    },
    async (a) =>
      runGuardedWrite(ctx, {
        tool: "confirm_milestone",
        action: "confirm_milestone",
        saleRef: String(a.saleRef),
        payload: { milestoneCode: String(a.milestoneCode), eventDate: a.eventDate ? String(a.eventDate) : null },
        idempotencyKey: a.idempotencyKey ? String(a.idempotencyKey) : undefined,
        approval: { ref: String(a.approvalRef), stateVersion: (sale: SyntheticSale) => stateVersionFor(sale, sale.id, String(a.milestoneCode)) },
        apply: (sale) => {
          const r = confirmMilestone(sale.id, String(a.milestoneCode));
          // On a real confirmation, decide + enqueue the per-recipient milestone
          // notifications (short vs full, independent per recipient, prefs, the
          // Graph-delay deferral). A no-op repeat does not re-notify (idempotent
          // here and in the notification keying). Captured transport only.
          const notifications = r.applied
            ? enqueueMilestoneNotifications(sale.id, String(a.milestoneCode), milestoneRecipients(sale), Date.now())
            : [];
          return {
            output: out(
              r.applied
                ? `Confirmed ${a.milestoneCode} on ${sale.saleRef} (synthetic — recorded). Per-recipient notifications decided below (captured transport, no real email).`
                : `${a.milestoneCode} on ${sale.saleRef} was already complete — no change, no duplicate, no re-notification.`,
              { milestoneCode: a.milestoneCode, applied: r.applied, notifications, note: "A recipient already reached by a confirmed bespoke email gets a SHORT notification; everyone else gets the FULL template; an unconfirmed bespoke (e.g. Graph awaiting Sent-Items) is held, with a bounded fallback; opted-out recipients get nothing." },
            ),
            summary: r.applied ? `confirmed ${a.milestoneCode} (${notifications.map((n) => `${n.side}:${n.decision}`).join(", ")})` : "already complete (no-op)",
          };
        },
      }),
  );
}
