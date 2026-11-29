// lib/mcp/actions/approval.ts
//
// TSP-verifiable approval for sensitive MCP actions, with INDEPENDENT HUMAN
// CONFIRMATION. A preview does NOT itself approve anything: it creates a *pending*
// approval bound to the exact action (action + authenticated user + property +
// payload + current state + expiry). The approval only becomes executable after
// the user independently confirms it through an authenticated TSP path
// (activateApproval) — which is NOT exposed to the AI. So Claude cannot approve
// its own proposed action; it can only propose and then execute what a human has
// separately confirmed. Approvals are one-time (consumed on use).

import { randomUUID, createHash } from "node:crypto";

const APPROVAL_TTL_S = 5 * 60;
function nowS(): number {
  return Math.floor(Date.now() / 1000);
}

export function hashPayload(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload ?? null)).digest("base64url");
}

export interface ApprovalBinding {
  action: string;
  actorUserId: string;
  saleId: string;
  payloadHash: string;
  stateVersion: string;
}
interface PendingApproval {
  binding: ApprovalBinding;
  exp: number;
  status: "awaiting_user_confirmation" | "confirmed";
  consumed: boolean;
}

const approvals = new Map<string, PendingApproval>();

export class ApprovalError extends Error {}

/** Preview step: create a PENDING approval. Returns a reference only — not an
 *  executable credential. The user must independently confirm it next. */
export function createPendingApproval(binding: ApprovalBinding): { ref: string; expiresInS: number } {
  const ref = randomUUID();
  approvals.set(ref, { binding, exp: nowS() + APPROVAL_TTL_S, status: "awaiting_user_confirmation", consumed: false });
  return { ref, expiresInS: APPROVAL_TTL_S };
}

/**
 * HUMAN confirmation step — independent of the AI. In production this is reached
 * via an authenticated TSP confirmation link/UI; it is NOT an MCP tool, so the AI
 * cannot call it. The confirming user must be the same authenticated user the
 * action is bound to.
 */
export function activateApproval(ref: string, confirmingUserId: string): void {
  const a = approvals.get(ref);
  if (!a) throw new ApprovalError("unknown approval");
  if (a.exp < nowS()) throw new ApprovalError("approval expired");
  if (a.consumed) throw new ApprovalError("approval already used");
  if (confirmingUserId !== a.binding.actorUserId) throw new ApprovalError("only the acting user can confirm this action");
  a.status = "confirmed";
}

/** Returns whether an approval is awaiting confirmation / confirmed (for a UI). */
export function approvalStatus(ref: string): PendingApproval["status"] | "unknown" {
  return approvals.get(ref)?.status ?? "unknown";
}

/**
 * Execute step: consume the approval IF it was human-confirmed, still valid, and
 * still bound to the exact live action. Throws (deny) otherwise — including
 * "awaiting independent user confirmation" when the human step hasn't happened.
 */
export function consumeApproval(ref: string | undefined, expected: ApprovalBinding): void {
  if (!ref) throw new ApprovalError("no approval reference presented");
  const a = approvals.get(ref);
  if (!a) throw new ApprovalError("unknown approval");
  if (a.exp < nowS()) throw new ApprovalError("approval expired");
  if (a.consumed) throw new ApprovalError("approval already used (replay)");
  if (a.status !== "confirmed") throw new ApprovalError("awaiting independent user confirmation — a human has not approved this action");
  const b = a.binding;
  if (b.action !== expected.action) throw new ApprovalError("approval is for a different action");
  if (b.actorUserId !== expected.actorUserId) throw new ApprovalError("approval is for a different user");
  if (b.saleId !== expected.saleId) throw new ApprovalError("approval is for a different property");
  if (b.payloadHash !== expected.payloadHash) throw new ApprovalError("approval payload mismatch - the action changed since it was previewed");
  if (b.stateVersion !== expected.stateVersion) throw new ApprovalError("approval is stale - the sale state changed since it was previewed");
  a.consumed = true; // one-time
}

/** Test-only. */
export function _resetApprovals(): void {
  approvals.clear();
}
