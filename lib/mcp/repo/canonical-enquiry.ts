// lib/mcp/repo/canonical-enquiry.ts
//
// Phase 2 Batch 2B write tool — the INTERNAL (class-D) enquiry reply-loop operations,
// run on the restricted tsp_mcp role through the SAME canonical tracker services the UI
// uses (made injectable in commit 1), never reimplemented.
//
//   manage_enquiry: log_movement · touch · record_chase · set_expected · pack_hold   (all class D)
//
// NOT here (by design, same discipline as Batch 2A's chase_now):
//   - raise (PM14) / satisfy (PM20): these ARE milestone confirmations. markEnquiriesRaisedAction
//     and markEnquiriesSatisfiedAction both delegate to confirmMilestoneAction, so the SHIPPED
//     preview_milestone_confirmation + confirm_milestone (class C, approval-gated, gate + client
//     email + evidence) already perform them. Use PM14 to raise, PM20 to satisfy. No parallel tool.
//   - chase_now (send an enquiry chase to the court solicitor): a distinct EXTERNAL-comms surface
//     (sendEnquiryChaseAction -> sendChainEmail, which does NOT pass through the MCP OutboundEmailQueue
//     delivery-intercept). It needs its own class-C preview/approval/intercept story and is deferred
//     to a dedicated increment (see docs/active/connected-intelligence/42 and the Batch-2B report).
//
// The ONLY client-facing effect here is the portal "echo" for replies-in movements; it runs AFTER
// commit and honours the staging delivery intercept (held, never sent), reported honestly.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { executeIdempotentWrite, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import {
  logEnquiryMovement,
  markEnquiryChased,
  setEnquirySnooze,
  setEnquirySnoozeUntil,
  setEnquiryPackHold,
  type EnquiryCourt,
  type EnquiryMovementKind,
} from "@/lib/enquiries/tracker";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}
function agencyOf(scope: AccessScope): string {
  return scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
}

const ENQ_ACTIONS = ["log_movement", "touch", "record_chase", "set_expected", "pack_hold"] as const;
type EnqAction = (typeof ENQ_ACTIONS)[number];
// Kinds that mirror to the client portal (replies-in). The others stay internal.
const ECHO_KINDS = new Set<EnquiryMovementKind>(["replies_sent", "partial_replies", "raised"]);

export function registerCanonicalEnquiryTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma): void {
  const idem = { idempotencyKey: z.string().optional().describe("Pass so a retry cannot double-apply") };
  const agencyId = agencyOf(scope);

  server.registerTool(
    "manage_enquiry",
    {
      title: "Manage the enquiry reply loop (internal)",
      description:
        "Perform an INTERNAL enquiry reply-loop operation on a sale in your scope. Actions: " +
        "log_movement (record that the ball moved - pass kind: replies_sent | replies_received | partial_replies | update | correction, and flipsCourtTo: seller_solicitor | buyer_solicitor when it changes hands; replies-in movements mirror to the client portal, held on staging); " +
        "touch (a soft 'still with them / solicitors spoken' signal - a short breather, no court flip, no client mirror); " +
        "record_chase (log that you chased the solicitor, e.g. by phone - NO email sent); " +
        "set_expected (hold the chase until a date the solicitor promised replies by - pass dateISO; omit to clear); " +
        "pack_hold (held:true pauses the loop 'waiting on the management pack', held:false lifts it). " +
        "To RAISE enquiries, confirm PM14; to mark enquiries SATISFIED, confirm PM20 - both via preview_milestone_confirmation then confirm_milestone (the approval-gated path, which fires the client email + exchange gate). To SEND a chase email to the court solicitor, that path is handled separately. " +
        "Canonical write through the restricted role; idempotent via idempotencyKey; audited.",
      inputSchema: {
        action: z.enum(ENQ_ACTIONS),
        transactionId: z.string().min(1).describe("The sale id"),
        note: z.string().optional().describe("A short human description (log_movement / record_chase)"),
        kind: z.enum(["replies_sent", "replies_received", "partial_replies", "solicitors_spoken", "update", "correction", "raised"]).optional().describe("Movement kind (log_movement)"),
        flipsCourtTo: z.enum(["seller_solicitor", "buyer_solicitor"]).optional().describe("Who now holds the ball (log_movement, when it changes hands)"),
        occurredAt: z.string().optional().describe("Backdate the movement (yyyy-mm-dd)"),
        dateISO: z.string().optional().describe("Expected-replies date (set_expected); omit to clear"),
        held: z.boolean().optional().describe("pack_hold: true to hold for the management pack, false to lift"),
        ...idem,
      },
    },
    async (a) => {
      const action = a.action as EnqAction;
      const transactionId = String(a.transactionId);
      const idempotencyKey = a.idempotencyKey ? String(a.idempotencyKey) : undefined;
      const corr = idempotencyKey ?? `manage_enquiry:${action}:${transactionId}`;
      const occurredAt = a.occurredAt ? new Date(String(a.occurredAt)) : undefined;
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "attempted" }).catch(() => {});
      try {
        switch (action) {
          case "log_movement": {
            const kind = (a.kind as EnquiryMovementKind | undefined) ?? "update";
            const flips = (a.flipsCourtTo as EnquiryCourt | undefined) ?? null;
            const note = (a.note ? String(a.note) : "").trim() || (flips ? `Now with ${flips === "seller_solicitor" ? "the seller's solicitor" : "the buyer's solicitor"}` : "Enquiry update");
            const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
              logEnquiryMovement({ transactionId, note, flipsCourtTo: flips, mode: "handover", kind, occurredAt, createdByUserId: actor.userId }, tx),
            );
            if (result === false) return out("This enquiry loop isn't open (no tracker, or it's closed) - nothing recorded.");
            // Client portal mirror for replies-in movements: post-commit, intercept-aware.
            let echoOutcome = "none (internal movement)";
            if (!duplicate && ECHO_KINDS.has(kind)) {
              const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
              const mode = await getMcpDeliveryMode().catch(() => "intercept");
              if (mode === "live") {
                const { postEnquiryEcho } = await import("@/lib/services/chase-echo");
                await postEnquiryEcho({ transactionId, kind: kind as "replies_sent" | "partial_replies" | "raised", actorUserId: actor.userId }).catch(() => {});
                echoOutcome = "mirrored to the client portal(s)";
              } else {
                echoOutcome = "HELD on this environment (client portal mirror not sent)";
              }
            }
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "completed", resultSummary: duplicate ? "idempotent replay" : `movement ${kind}; echo ${echoOutcome}` }).catch(() => {});
            return out(duplicate ? "That movement was already recorded - nothing changed." : `Recorded the movement (${kind}). Client portal mirror: ${echoOutcome}.`, { kind, echoOutcome, duplicate });
          }
          case "touch": {
            const note = (a.note ? String(a.note) : "").trim() || "They've been in touch, still with them";
            const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
              logEnquiryMovement({ transactionId, note, flipsCourtTo: null, mode: "touch", kind: "solicitors_spoken", createdByUserId: actor.userId }, tx),
            );
            if (result === false) return out("This enquiry loop isn't open - nothing recorded.");
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "completed", resultSummary: duplicate ? "idempotent replay" : "touch" }).catch(() => {});
            return out(duplicate ? "Already recorded - nothing changed." : "Recorded a soft touch (a short breather; the escalation clock is untouched; no client mirror).", { duplicate });
          }
          case "record_chase": {
            const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
              markEnquiryChased({ transactionId, createdByUserId: actor.userId, recordMovement: true, note: a.note ? String(a.note) : undefined }, tx),
            );
            if (result === false) return out("This enquiry loop isn't open - nothing recorded.");
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "completed", resultSummary: duplicate ? "idempotent replay" : "chase recorded" }).catch(() => {});
            return out(duplicate ? "That chase was already recorded - nothing changed." : "Recorded that you chased the solicitor. No email was sent.", { duplicate });
          }
          case "set_expected": {
            const dateISO = a.dateISO ? String(a.dateISO) : null;
            await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
              dateISO ? setEnquirySnoozeUntil(transactionId, new Date(dateISO), tx) : setEnquirySnooze(transactionId, null, tx),
            );
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "completed", resultSummary: dateISO ? `expected ${dateISO}` : "cleared" }).catch(() => {});
            return out(dateISO ? `Holding the enquiry chase until ${dateISO}; it resumes by itself then.` : "Cleared the expected-replies date; the chase cadence resumes.");
          }
          case "pack_hold": {
            if (a.held == null) return out("pack_hold needs held: true (hold for the pack) or false (lift).");
            const held = Boolean(a.held);
            const { result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, async (tx) => {
              await setEnquiryPackHold(transactionId, held, tx);
              // Mirror the UI action: record the reason as a movement (relabel when holding so the
              // clock is untouched; a handover reset when lifting), kind "update" (no client echo).
              return logEnquiryMovement({
                transactionId,
                note: held ? "On hold: waiting on the management pack" : "Management pack received, resuming",
                createdByUserId: actor.userId,
                mode: held ? "relabel" : "handover",
                kind: "update",
              }, tx);
            });
            if (result === false) return out("This enquiry loop isn't open - nothing changed.");
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "completed", resultSummary: held ? "pack hold on" : "pack hold lifted" }).catch(() => {});
            return out(held ? "Put the enquiry loop on hold for the management pack; the chase clock is paused." : "Lifted the pack hold; the enquiry chase resumes.");
          }
          default:
            return out(`Unknown action "${action}".`);
        }
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Could not ${action}: ${(err as Error).message}`);
      }
    },
  );
}
