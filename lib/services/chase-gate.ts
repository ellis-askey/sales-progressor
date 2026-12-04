// Shared, dependency-light evaluator for the client-chase pause gate.
//
// The chase pause state collapses three INDEPENDENT layers to ONE reason with
// most-global priority: global (env) > agency > file. This single source of
// precedence is consumed by:
//   • lib/services/automated-emails-preview.ts — the file-detail "Reminders" tab pill
//   • lib/mcp/repo/canonical-detail.ts (get_automation_state) — the MCP read-back
// so the two never drift. PURE: no prisma, no queries, no env beyond the one
// documented global gate below. Callers pass already-fetched flags.
//
// This is a behaviour-preserving extraction of the logic that previously lived
// privately in automated-emails-preview.ts — same inputs, same output.

// Strict-equals match for the chase cron's own gate (lib/api/cron/client-chase).
// Anything other than the literal string "true" leaves chases globally dormant.
export function getChaseGlobalDisabled(): boolean {
  return process.env.CLIENT_CHASE_ENABLED !== "true";
}

export type ChaseGateInput = {
  // CLIENT_CHASE_ENABLED !== "true" (usually getChaseGlobalDisabled()).
  globalDisabled: boolean;
  // agency.chaseEmailsEnabled === false.
  agencyChaseDisabled: boolean;
  // transaction.clientEmailsPaused === true (the file master pause).
  fileClientEmailsPaused: boolean;
};

export type ChasePauseReason = "global" | "agency" | "file" | null;

// Most-global reason wins. null => chasing is active at the file-master level
// (party / contact / lane restrictions may still apply ON TOP of this — they are
// evaluated by the caller, since they are narrower than this file-wide gate).
export function resolveChasePauseReason(i: ChaseGateInput): ChasePauseReason {
  return i.globalDisabled
    ? "global"
    : i.agencyChaseDisabled
      ? "agency"
      : i.fileClientEmailsPaused
        ? "file"
        : null;
}
