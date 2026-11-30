// lib/services/milestone-transition.ts
//
// THE single canonical mechanism for mutating a milestone's AUTHORITY state (complete / reverse-to-
// available / not_required) AND atomically recording the authoritative decision that explains it.
//
// Why this exists (obs #12, 2026-11-30): milestone authority state was written from ~12 independent
// sites across lib/services/milestones.ts, lib/services/portal.ts and app/actions/transactions.ts.
// Every such write MUST route through applyMilestoneTransition so (a) the decision log is complete
// product-wide (not just for the MCP chain path), and (b) no future caller can introduce an un-recorded
// authority mutation path (enforced by scripts/check-milestone-authority-writes.mjs).
//
// SCOPE DISCIPLINE: this centralises ONLY the authoritative completion write + its decision. All
// surrounding orchestration — prerequisite guards, dependent unlocks, exchange gates, notifications,
// reminders, billing, portal behaviour, activity, cascades — stays exactly where it already is in the
// callers. This module never performs those side effects.
//
// DECISION INTEGRITY:
//  • Atomic: the completion write + the decision insert run in the caller's SAME transaction. If either
//    throws, the whole transaction rolls back (no half-recorded authority).
//  • Gated: decisionsActive() is the kill-switch/table-presence gate. Callers doing bulk/cascade evaluate
//    it ONCE and pass `decisionsEnabled` so there is no per-milestone feature-check query.
//  • No duplicate decisions: a decision is recorded only when the authority state actually CHANGES
//    (priorState !== toState). A reconfirm / no-op update records no decision.
//  • Mechanism + actor are both preserved and distinguishable WITHOUT a schema change (basisKind is
//    CHECK-locked to evidence|manual|reapplication|conflict_unresolved):
//       - basisKind = 'evidence' ONLY when a VALIDATED correspondence relationship is supplied
//         (evidenceCorrespondenceKey). Never inferred from actor/context. Otherwise 'manual'.
//       - actorUserId carries the REAL initiating user when there is one (agent action, MCP evidence);
//         for client-portal confirmations it is the sentinel 'portal'; for system-driven transitions it
//         is 'automated[:<trigger>]'. Sentinels never invent a human and keep the mechanism legible.
//    The read-back derives the four-way label (manual / portal / automated / evidence) from
//    (basisKind, actorUserId) — see mechanismOf() below.
//  • Isolation: positionKey = sha256(`agency:<agencyId>:<side>` | transaction | <transactionId> |
//    milestone:<code>) — isolating by agency, transaction, side and milestone. Confirm → reverse →
//    not_required → reconfirm on the same (agency, tx, side, code) share one positionKey, so seq is a
//    single coherent history.

import type { Prisma, PrismaClient } from "@prisma/client";
import { decisionsActive, insertDecision } from "@/lib/mcp/repo/evidence-decisions";

type AnyDb = Prisma.TransactionClient | PrismaClient;

export type MilestoneAuthorityState = "complete" | "available" | "not_required";
export type MilestoneMechanism = "manual" | "portal" | "automated" | "evidence";

export interface MilestoneDecisionContext {
  agencyId: string | null; // the sale's owning agency (scope). null is tolerated (decision still records).
  side: "vendor" | "purchaser";
  code: string; // milestone code → positionFamily `milestone:<code>`
  transactionId: string;
  mechanism: MilestoneMechanism;
  actorUserId: string | null; // real initiating user (agent / MCP evidence); null ⇒ a sentinel is used
  automatedTrigger?: string | null; // e.g. 'counterpart' | 'cascade' | 'auto-complete' (mechanism='automated')
  evidenceCorrespondenceKey?: string | null; // REQUIRED for a true 'evidence' basis (validated upstream)
  approvalRef?: string | null;
  auditCorrelationId?: string | null;
  reason?: string | null;
}

// The write the caller would otherwise have performed itself — passed through verbatim (never simplified).
export type MilestoneTransitionWrite =
  | { update: { id: string; data: Prisma.MilestoneCompletionUncheckedUpdateInput } }
  | { create: { data: Prisma.MilestoneCompletionUncheckedCreateInput } };

export interface MilestoneTransitionOpts {
  // Evaluate decisionsActive ONCE per bulk/cascade and pass it here to avoid a per-row feature check.
  decisionsEnabled?: boolean;
  // The state the row was in BEFORE this write (callers that already fetched the row pass it, so no extra
  // read). Omit/undefined for a create. If an update is passed without priorState, the decision still
  // records (we cannot prove it was a no-op) — callers SHOULD pass it to suppress no-op decisions.
  priorState?: MilestoneAuthorityState | "locked" | null;
}

type CompletionRow = Awaited<ReturnType<PrismaClient["milestoneCompletion"]["update"]>>;

function decidedStateFor(toState: MilestoneAuthorityState): "confirmed" | "reversed" | "not_required" {
  return toState === "complete" ? "confirmed" : toState === "not_required" ? "not_required" : "reversed";
}

// basisKind stays inside the existing CHECK set. 'evidence' ONLY with a validated correspondence key.
function basisKindFor(ctx: MilestoneDecisionContext): "evidence" | "manual" {
  return ctx.mechanism === "evidence" && ctx.evidenceCorrespondenceKey ? "evidence" : "manual";
}

// actorUserId column (NOT NULL): the real user, else a non-human sentinel that preserves the mechanism.
function actorColumnFor(ctx: MilestoneDecisionContext): string {
  if (ctx.actorUserId) return ctx.actorUserId;
  if (ctx.mechanism === "portal") return "portal";
  return ctx.automatedTrigger ? `automated:${ctx.automatedTrigger}` : "automated";
}

// Derive the human-facing four-way mechanism from a persisted decision row (used by read-back).
export function mechanismOf(row: { basisKind: string; actorUserId: string | null }): MilestoneMechanism | "resolution" {
  if (row.basisKind === "evidence") return "evidence";
  if (row.basisKind === "reapplication") return "resolution"; // chain-only; not a milestone mechanism
  const a = row.actorUserId ?? "";
  if (a === "portal") return "portal";
  if (a === "automated" || a.startsWith("automated:")) return "automated";
  return "manual";
}

/**
 * Perform the authoritative milestone write (the caller's exact create/update) AND, atomically in the
 * same transaction, record the decision that explains the transition — unless the authority state did
 * not change (no-op) or decision recording is inactive. Returns the written completion row.
 */
export async function applyMilestoneTransition(
  db: AnyDb,
  write: MilestoneTransitionWrite,
  toState: MilestoneAuthorityState,
  ctx: MilestoneDecisionContext,
  opts: MilestoneTransitionOpts = {},
): Promise<CompletionRow> {
  // 1. The authoritative state write — verbatim from the caller, no behavioural change.
  const completion =
    "update" in write
      ? await db.milestoneCompletion.update({ where: { id: write.update.id }, data: write.update.data })
      : await db.milestoneCompletion.create({ data: write.create.data });

  // 2. Decide whether a decision should be appended.
  const enabled = opts.decisionsEnabled ?? (await decisionsActive(db as Prisma.TransactionClient));
  if (!enabled) return completion;
  const isCreate = "create" in write;
  const authorityChanged = isCreate || opts.priorState === undefined || opts.priorState !== toState;
  if (!authorityChanged) return completion; // reconfirm / no-op → no duplicate decision

  // 3. Append the decision (single INSERT) in the same tx. scopeKey isolates by agency + side.
  await insertDecision(db as Prisma.TransactionClient, {
    scopeKey: `agency:${ctx.agencyId ?? "none"}:${ctx.side}`,
    agencyId: ctx.agencyId,
    sideKey: null, // milestone decisions are not chain-private; sideKey stays null by design
    targetKind: "transaction",
    targetId: ctx.transactionId,
    positionFamily: `milestone:${ctx.code}`,
    decidedState: decidedStateFor(toState),
    basisKind: basisKindFor(ctx),
    basisCorrespondenceKey: ctx.mechanism === "evidence" ? ctx.evidenceCorrespondenceKey ?? null : null,
    actorUserId: actorColumnFor(ctx),
    reason: ctx.reason ?? null,
    approvalRef: ctx.approvalRef ?? null,
    prevDecisionId: null, // milestones order history by seq; no per-row prevDecision read (bulk cost)
    auditCorrelationId: ctx.auditCorrelationId ?? null,
  });

  return completion;
}
