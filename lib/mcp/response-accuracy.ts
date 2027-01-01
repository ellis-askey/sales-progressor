// lib/mcp/response-accuracy.ts
//
// Pure response-wording derivations for the MCP milestone + checkpoint EXECUTION responses (Phase 2
// closure — final response accuracy corrections). Extracted so the exact wording/outcome logic is
// unit-testable WITHOUT a server runtime (the tool handlers import server-only), and so the response
// never drifts from the canonical outcome it describes. Every input is a CANONICAL fact read from the
// DB (milestone states, tracker closedAt, gate milestone states, open-blocking-checkpoint flag) — these
// helpers only PHRASE the already-determined outcome; they NEVER recompute the gate rule.

// A repeated key returns no row. It cannot verify the task, date, assignee
// or current status, even if this attempt supplied the same details.
export const repeatedTaskRequest = "This attempt made no changes. Check the current task in To Do before trying again.";

export type MilestoneStatus = "locked" | "available" | "complete" | "not_required" | string;

// A milestone's automatic counterpart (e.g. PM14→VM10, PM20→VM21) derived from canonical before/after
// state. newlyCompleted = THIS confirmation completed it; alreadyComplete = it was already complete
// before (idempotent re-confirm / out-of-order ticks). Both false = not completed (shouldn't happen for
// a real auto-counterpart, but reported honestly).
export function milestoneCounterpartOutcome(
  beforeStatus: MilestoneStatus | undefined,
  afterStatus: MilestoneStatus | undefined,
): { newlyCompleted: boolean; alreadyComplete: boolean } {
  const wasDone = beforeStatus === "complete" || beforeStatus === "not_required";
  const nowDone = afterStatus === "complete";
  return { newlyCompleted: nowDone && !wasDone, alreadyComplete: wasDone };
}

// The enquiry reply-loop transition this confirm produced, from the code + the ACTUAL post-commit
// tracker state. PM14/VM10 open the loop; PM20/VM21 close it. Returns the real outcome (null when the
// step isn't an enquiry code, or the tracker state doesn't reflect the expected transition).
const ENQUIRY_OPEN_CODES = new Set(["PM14", "VM10"]);
const ENQUIRY_CLOSE_CODES = new Set(["PM20", "VM21"]);
export function enquiryLoopOutcome(code: string, trackerClosedAt: Date | null | undefined, trackerExists: boolean): "opened" | "closed" | null {
  if (!trackerExists) return null;
  if (ENQUIRY_OPEN_CODES.has(code) && trackerClosedAt == null) return "opened";
  if (ENQUIRY_CLOSE_CODES.has(code) && trackerClosedAt != null) return "closed";
  return null;
}

// ── Checkpoint exchange-gate outcome wording (create / confirm / archive) ─────────────────────────
// `locked*` = the canonical gate milestone (VM18/PM25) is still locked (exchange not ready) at that
// point; `openBlocking*` = at least one blocking checkpoint is still unconfirmed (hasOpenBlockingCheckpoints).
// Each returns the human line for the response + a short audit summary. The distinction demanded by the
// closure brief: whether the checkpoint-specific restriction changed vs whether OVERALL exchange
// readiness changed vs whether OTHER prerequisites still hold the gate.
export type GateCtx = { gateLocked: boolean; openBlockingCheckpoints: boolean };

export function describeCreateGate(blocks: boolean, before: GateCtx | null, after: GateCtx | null): { line: string; summary: string } {
  if (!blocks || !before || !after) return { line: "", summary: "" };
  if (!before.gateLocked && after.gateLocked) {
    return { line: " This blocking checkpoint re-locked the exchange gate; it stays locked until the checkpoint is confirmed.", summary: " (blocking -> gate re-locked)" };
  }
  if (after.gateLocked) {
    const why = before.openBlockingCheckpoints ? "another blocking checkpoint was outstanding" : "milestone prerequisites are still outstanding";
    return { line: ` It blocks exchange, but the exchange gate was already locked (${why}), so overall exchange readiness is unchanged — exchange will now also require this checkpoint to be confirmed.`, summary: " (blocking -> gate already locked, restriction added)" };
  }
  return { line: " It blocks exchange and will need confirming before exchange.", summary: " (blocking -> added)" };
}

export function describeConfirmGate(nowComplete: boolean, blocksExchange: boolean, gateOpened: boolean, after: GateCtx | null): { line: string; summary: string } {
  if (gateOpened) return { line: " The exchange gate opened — all blockers are now cleared.", summary: " -> exchange gate opened" };
  if (nowComplete && blocksExchange) {
    return after?.openBlockingCheckpoints
      ? { line: " This checkpoint is cleared, but the exchange gate stays locked because another blocking checkpoint is still outstanding.", summary: " (complete; gate held by another checkpoint)" }
      : { line: " This was the last blocking checkpoint, but the exchange gate stays locked because milestone prerequisites are still outstanding.", summary: " (complete; gate held by milestone prerequisites)" };
  }
  return { line: "", summary: "" };
}

export function describeArchiveGate(blocksExchange: boolean, before: GateCtx | null, after: GateCtx | null): { line: string; summary: string } {
  if (!blocksExchange || !before || !after) return { line: "", summary: "" };
  if (before.gateLocked && !after.gateLocked) {
    return { line: " It was the last blocker, so the exchange gate opened.", summary: " (blocking -> gate opened)" };
  }
  if (after.gateLocked) {
    const why = after.openBlockingCheckpoints ? "another blocking checkpoint remains" : "milestone prerequisites are still outstanding";
    return { line: ` The exchange gate remains locked because ${why}.`, summary: after.openBlockingCheckpoints ? " (blocking removed; gate held by another checkpoint)" : " (blocking removed; gate held by milestone prerequisites)" };
  }
  return { line: "", summary: "" };
}
