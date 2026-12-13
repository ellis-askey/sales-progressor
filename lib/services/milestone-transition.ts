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
import { decisionsActive, insertDecision, positionKeyOf } from "@/lib/mcp/repo/evidence-decisions";

type AnyDb = Prisma.TransactionClient | PrismaClient;

// ── Authority-version helpers (used by the MCP approval binding, obs: ABA fix) ──────────────
// The positionKey a milestone transition writes to. MUST stay byte-identical to the scopeKey
// applyMilestoneTransitionOnTx uses below (`agency:<id>:<side>` | transaction | <txId> | milestone:<code>),
// so an approval bound to this key versions against the very rows a confirmation appends.
export function milestonePositionKey(agencyId: string | null, side: "vendor" | "purchaser", transactionId: string, code: string): string {
  return positionKeyOf(`agency:${agencyId ?? "none"}:${side}`, "transaction", transactionId, `milestone:${code}`);
}

// The AUTHORITY version of a milestone position = the greatest decision seq for its positionKey.
// Returns 0 when the position has no decision history, when decision recording is disabled, or when the
// table is absent (bare dev). ONE bounded, index-covered read on (positionKey). Legacy-safe: a position
// with no history (or a decisions-off environment) versions at 0 consistently at BOTH preview and execute,
// so the binding degrades to the prior status-only behaviour rather than breaking.
export async function readMilestoneAuthoritySeq(tx: Prisma.TransactionClient, positionKey: string): Promise<number> {
  if (!(await decisionsActive(tx))) return 0;
  const rows = await tx.$queryRaw<Array<{ seq: number }>>`SELECT COALESCE(MAX(seq), 0)::int AS seq FROM "EvidencePositionDecision" WHERE "positionKey" = ${positionKey}`;
  return Number(rows[0]?.seq ?? 0);
}

// The state_version bound into a milestone-confirm approval: the milestone STATUS plus its authoritative
// position version, as `"<status>@<seq>"`. Binding BOTH closes the ABA hole: a milestone that moves
// available → confirmed → reversed → available returns to the SAME status but at a HIGHER authority seq,
// so an approval minted at the earlier seq no longer matches and consumeAndExecute refuses it as stale
// (requiring a fresh preview). Two approvals minted at the same seq can't both apply: the first advances
// the seq and the second is then stale (reinforced by the UNIQUE(positionKey,seq) that already serialises
// the decision write). Computed identically at preview and at execute via this one function.
export async function milestoneConfirmStateVersion(
  tx: Prisma.TransactionClient,
  args: { agencyId: string | null; side: "vendor" | "purchaser"; transactionId: string; code: string; status: string },
): Promise<string> {
  const seq = await readMilestoneAuthoritySeq(tx, milestonePositionKey(args.agencyId, args.side, args.transactionId, args.code));
  return `${args.status}@${seq}`;
}

// The DB state a transition writes. A reversal of a completion lands on either "available" (reverse) or
// "locked" (cascade/undo re-lock) — both are the SAME authority meaning: "reversed". (State-machine
// housekeeping that also writes available/locked — unlock/lock dependents, reconcile — is NOT an authority
// transition and is deliberately NOT routed through this mechanism.)
export type MilestoneAuthorityState = "complete" | "available" | "locked" | "not_required";
// The engine's real confirmation mechanisms. 'manual' = an agency USER; 'portal' = a client CONTACT via
// their token; 'solicitor'/'advisor' = a professional via their /s//a/ token; 'automated' = system-driven
// (counterpart/cascade/auto-complete/reconcile); 'evidence' = MCP correspondence-backed (validated key).
export type MilestoneMechanism = "manual" | "portal" | "solicitor" | "advisor" | "automated" | "evidence";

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

// The write the caller would otherwise have performed itself — passed through VERBATIM (never simplified
// to fit the abstraction). Three shapes cover every existing writer:
//   • update  — a conditional updateMany on the row id with the caller's OWN guard (e.g. the race guard
//               `state != "complete"`); `changed` = count>0 is the exact, race-safe signal of whether THIS
//               call actually transitioned the row (so a lost race / reconfirm records no decision). The
//               completion row is re-fetched by id (preserving completeMilestone's find-then-refetch).
//   • create  — a create; a P2002 (lost create race) propagates to the caller's existing catch unchanged.
//   • updateManyWhere — a set-based conditional update over MANY rows (bulk/cascade undo) that returns the
//               affected count; the caller supplies the ids it then acts on. `changed` = count>0.
export type MilestoneTransitionWrite =
  | { update: { id: string; data: Prisma.MilestoneCompletionUncheckedUpdateInput; guard?: Prisma.MilestoneCompletionWhereInput } }
  | { create: { data: Prisma.MilestoneCompletionUncheckedCreateInput } };

export interface MilestoneTransitionOpts {
  // Evaluate decisionsActive ONCE per bulk/cascade and pass it here to avoid a per-row feature check.
  decisionsEnabled?: boolean;
  // No-op signal for UNCONDITIONAL updates (no race guard): the row's state BEFORE this write. When a
  // guard is supplied the updateMany count is the authoritative changed-signal and this is ignored. When
  // an unconditional update is used (e.g. bulk re-stamp that must always write), pass priorState so a
  // reconfirm (priorState === toState) records NO duplicate decision while the write still lands.
  priorState?: MilestoneAuthorityState | "locked" | null;
}

type CompletionRow = Awaited<ReturnType<PrismaClient["milestoneCompletion"]["update"]>>;

function decidedStateFor(toState: MilestoneAuthorityState): "confirmed" | "reversed" | "not_required" {
  // complete → confirmed; not_required → not_required; available|locked (a reversal) → reversed.
  return toState === "complete" ? "confirmed" : toState === "not_required" ? "not_required" : "reversed";
}

// basisKind stays inside the existing CHECK set. 'evidence' ONLY with a validated correspondence key.
function basisKindFor(ctx: MilestoneDecisionContext): "evidence" | "manual" {
  return ctx.mechanism === "evidence" && ctx.evidenceCorrespondenceKey ? "evidence" : "manual";
}

// actorUserId column (NOT NULL): the REAL user when one initiated (agent, MCP evidence), else a clear
// non-human sentinel that preserves the mechanism without inventing a human.
function actorColumnFor(ctx: MilestoneDecisionContext): string {
  if (ctx.actorUserId) return ctx.actorUserId; // agency user (manual) or MCP evidence actor
  if (ctx.mechanism === "portal") return "portal";
  if (ctx.mechanism === "solicitor") return "solicitor";
  if (ctx.mechanism === "advisor") return "advisor";
  return ctx.automatedTrigger ? `automated:${ctx.automatedTrigger}` : "automated";
}

// Derive the mechanism from a persisted decision row (read-back). evidence via basisKind; the rest via
// the actorUserId sentinel vs a real user id.
export function mechanismOf(row: { basisKind: string; actorUserId: string | null }): MilestoneMechanism | "resolution" {
  if (row.basisKind === "evidence") return "evidence";
  if (row.basisKind === "reapplication") return "resolution"; // chain-only; not a milestone mechanism
  const a = row.actorUserId ?? "";
  if (a === "portal") return "portal";
  if (a === "solicitor") return "solicitor";
  if (a === "advisor") return "advisor";
  if (a === "automated" || a.startsWith("automated:")) return "automated";
  return "manual";
}

/**
 * Perform the authoritative milestone write (the caller's exact create/update, race guards preserved)
 * AND, atomically in the same transaction, record the decision that explains the transition — unless the
 * write changed nothing (lost race / reconfirm / no-op) or decision recording is inactive.
 * Returns { completion, changed }. `changed` is the race-safe did-this-call-transition-it signal.
 */
export async function applyMilestoneTransition(
  db: AnyDb,
  write: MilestoneTransitionWrite,
  toState: MilestoneAuthorityState,
  ctx: MilestoneDecisionContext,
  opts: MilestoneTransitionOpts = {},
): Promise<{ completion: CompletionRow; changed: boolean }> {
  // ATOMICITY: the state write + decision MUST co-commit. If `db` is the base client (has $transaction),
  // wrap them in one transaction; if it is already a TransactionClient (no $transaction), run inline so we
  // join the caller's existing transaction. P2002 on the create path still propagates to the caller.
  if ("$transaction" in db && typeof (db as PrismaClient).$transaction === "function") {
    return (db as PrismaClient).$transaction((t) => applyMilestoneTransitionOnTx(t, write, toState, ctx, opts));
  }
  return applyMilestoneTransitionOnTx(db as Prisma.TransactionClient, write, toState, ctx, opts);
}

async function applyMilestoneTransitionOnTx(
  db: Prisma.TransactionClient,
  write: MilestoneTransitionWrite,
  toState: MilestoneAuthorityState,
  ctx: MilestoneDecisionContext,
  opts: MilestoneTransitionOpts,
): Promise<{ completion: CompletionRow; changed: boolean }> {
  // 1. The authoritative state write — verbatim from the caller, no behavioural change.
  let completion: CompletionRow;
  let changed: boolean;
  if ("update" in write) {
    // The caller's write, verbatim. With a race guard, count>0 is the authoritative "this call
    // transitioned it" signal. Without a guard (unconditional re-stamp), the write always lands and the
    // no-op signal comes from priorState instead — so behaviour is preserved and duplicate decisions are
    // still suppressed on a reconfirm.
    const res = await db.milestoneCompletion.updateMany({ where: { id: write.update.id, ...(write.update.guard ?? {}) }, data: write.update.data });
    // AUTHORITY-FAMILY comparison (Phase 4 Batch 4A correction, 2026-12-13): `available` and `locked`
    // are the SAME authority position ("not confirmed" — decidedStateFor maps both to 'reversed').
    // A derived re-lock (available → locked because a prerequisite was just reversed) is a dependency
    // recalculation, NOT a new authority decision — recording it appended a duplicate 'reversed'
    // decision against an already-reversed position (observed in native acceptance: cascade-undoing
    // PM7 re-logged a reversal of the already-reversed VM7). The ROW write still lands either way;
    // only the duplicate decision is suppressed. ABA safety is unaffected: the stateVersion string
    // is `<status>@<seq>`, and available→locked still changes the status half.
    const authorityFamily = (s: MilestoneAuthorityState | "locked" | null | undefined): string =>
      s === "complete" ? "confirmed" : s === "not_required" ? "not_required" : s == null ? "(none)" : "reversed";
    changed = write.update.guard
      ? res.count > 0
      : opts.priorState === undefined
        ? res.count > 0
        : authorityFamily(opts.priorState) !== authorityFamily(toState);
    completion = await db.milestoneCompletion.findUniqueOrThrow({ where: { id: write.update.id } });
  } else {
    completion = await db.milestoneCompletion.create({ data: write.create.data }); // P2002 propagates to caller's catch
    changed = true; // a new completion row in an authority state is always a transition
  }

  // 2. Decide whether a decision should be appended.
  const enabled = opts.decisionsEnabled ?? (await decisionsActive(db as Prisma.TransactionClient));
  if (!enabled || !changed) return { completion, changed }; // inactive, lost race, or no-op → no decision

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

  return { completion, changed };
}
