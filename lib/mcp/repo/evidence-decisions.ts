// lib/mcp/repo/evidence-decisions.ts
//
// Doc 31 v2 — the append-only authority-DECISION mechanism. Keeps the THREE concepts distinct:
//   • EVIDENCE   — CorrespondenceAction (what an email asserted).
//   • DECISION   — EvidencePositionDecision (what WE decided about a position, and why). Append-only;
//                  current authority = MAX(seq) per positionKey. This module.
//   • CANONICAL  — ChainNodeStepMark / MilestoneCompletion (the single source of transaction truth).
//
// Written ONLY by canonical services, atomically with the canonical state change. Raw SQL throughout so
// there is no generated-client dependency (matching CorrespondenceAction). Authority is NEVER ranked by
// date — dates order chronology, not reliability; contradictions that aren't explicit, validated,
// same-source corrections are SURFACED for a human, never auto-applied.

import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

// The decision log is staging-first: it must never break a canonical write on an environment where the
// table does not yet exist (dev / pre-migration). Checked once per process. This IS the disable/enable
// mechanism — when the table is absent the canonical paths run exactly as before (no decisions). Re-enable
// is made safe by the canonical cross-check in decideEvidenceTransition (a decision that diverges from the
// live state is treated as unclassified, never trusted).
// Activation = the table being present. The slice ships WITH the migration, so staging activates the
// decision logic the moment the table exists (no protection gap). Environments without the table (bare
// dev) run exactly as before (inert). An optional EVIDENCE_DECISIONS_DISABLED=true kill-switch forces it
// off without a code change; re-enabling is made safe by the canonical cross-check in
// decideEvidenceTransition (a decision diverging from the live state is treated as unclassified, never
// trusted). The table check is cached once per process.
let _tablePresent: boolean | null = null;
export async function decisionsActive(tx: Tx): Promise<boolean> {
  if (process.env.EVIDENCE_DECISIONS_DISABLED === "true") return false;
  if (_tablePresent !== null) return _tablePresent;
  try {
    const rows = await tx.$queryRaw<Array<{ ok: boolean }>>`SELECT to_regclass('public."EvidencePositionDecision"') IS NOT NULL AS ok`;
    _tablePresent = !!rows[0]?.ok;
  } catch { _tablePresent = false; }
  return _tablePresent;
}
/** Test-only: reset the cached presence check. */
export function _resetDecisionsActiveCache(): void { _tablePresent = null; }

export interface DecisionRow {
  id: string;
  positionKey: string;
  seq: number;
  decidedState: string;
  basisKind: string; // evidence | manual | reapplication | conflict_unresolved
  basisCorrespondenceKey: string | null;
  actorUserId: string;
  createdAt: Date;
}

// The state-bearing key WITHOUT its state tail, e.g. "chain_step:searches_ordered:done" ->
// "chain_step:searches_ordered"; "chain_ready:on" -> "chain_ready"; "milestone:PM6:confirmed" ->
// "milestone:PM6". A note (chain_entry) has NO position and returns null — it never produces a decision.
export function positionFamilyOf(actionKey: string): string | null {
  if (actionKey === "chain_entry") return null;
  if (actionKey.startsWith("chain_step:")) { const [, step] = actionKey.split(":"); return `chain_step:${step}`; }
  if (actionKey.startsWith("chain_ready:")) return "chain_ready";
  if (actionKey.startsWith("milestone:")) { const [, code] = actionKey.split(":"); return `milestone:${code}`; }
  return null;
}

// The state tail that a transition would set the position TO, e.g. "done" | "undone" | "on" | "off" |
// "confirmed" | "reversed". Normalised to a stable vocabulary for comparison.
export function stateTailOf(actionKey: string): string {
  const tail = actionKey.split(":").pop() ?? "";
  if (tail === "on") return "done";
  if (tail === "off") return "undone";
  return tail;
}

// Deterministic position identity, grouping opposing states of ONE underlying position within ONE
// private scope. scopeKey = the chain sideKey ("agency:<id>" / "business:<id>" / "tsp-internal") for chain
// positions, or "agency:<agencyId>:<side>" for milestone positions.
export function positionKeyOf(scopeKey: string, targetKind: string, targetId: string, positionFamily: string): string {
  return createHash("sha256").update(`${scopeKey}|${targetKind}|${targetId}|${positionFamily}`).digest("hex");
}

// The current AUTHORITATIVE decision for a position = the greatest-seq row that actually APPLIED a
// position (evidence | manual | reapplication). conflict_unresolved rows are append-only ANNOTATIONS of
// a held contradiction / blocked attempt — they are recorded for read-back but must NEVER become the
// authoritative decision, or they would clobber the manual-protection + cross-check signals.
export async function readCurrentDecision(tx: Tx, positionKey: string): Promise<DecisionRow | null> {
  const rows = await tx.$queryRaw<DecisionRow[]>`
    SELECT id, "positionKey", seq, "decidedState", "basisKind", "basisCorrespondenceKey", "actorUserId", "createdAt"
    FROM "EvidencePositionDecision" WHERE "positionKey" = ${positionKey} AND "basisKind" <> 'conflict_unresolved'
    ORDER BY seq DESC LIMIT 1`;
  return rows[0] ?? null;
}

// A read-back row: the full append-only history INCLUDING conflict_unresolved annotations (unlike
// readCurrentDecision, which returns only the authoritative applied decision). Carries the fields a
// fresh conversation needs to reconstruct the position and, for a held conflict, to drive resolution.
export interface DecisionHistoryRow {
  id: string;
  positionKey: string;
  positionFamily: string;
  targetId: string;
  seq: number;
  decidedState: string;
  basisKind: string; // evidence | manual | reapplication | conflict_unresolved
  basisCorrespondenceKey: string | null; // == the correspondenceRef the AI passes back into tools
  actorUserId: string;
  reason: string | null;
  approvalRef: string | null;
  prevDecisionId: string | null;
  createdAt: Date;          // DECISION time (when WE recorded the decision) — never ranks authority
  sourceReceivedAt: Date | null; // when the grounding email was RECEIVED (distinct from decision time)
  sourceEventAt: Date | null;    // the business EVENT date the email asserts, if captured (distinct again)
}

// Read the full decision history for a set of chain-link targets within ONE private scope. Runs on the
// APP client (the restricted tsp_mcp role is fail-closed on EvidencePositionDecision for chain targets),
// and is ALWAYS filtered to the caller's own sideKey so another agency's private decisions are never
// surfaced. Inert (returns []) until the decision table exists. Ordered oldest-first per position so the
// caller can present the chronology and derive the current authoritative position + any held conflict.
export async function readChainDecisionHistory(tx: Tx, sideKey: string, targetIds: string[]): Promise<DecisionHistoryRow[]> {
  if (!targetIds.length) return [];
  if (!(await decisionsActive(tx))) return [];
  // LEFT JOIN the grounding evidence snapshot (same for every row of a correspondenceKey) so the
  // read-back can present RECEIVED time + EVENT date distinctly from the DECISION (recorded) time —
  // none of which ranks authority (EC-03/12/13, obs #6).
  return tx.$queryRaw<DecisionHistoryRow[]>`
    SELECT epd.id, epd."positionKey", epd."positionFamily", epd."targetId", epd.seq, epd."decidedState",
           epd."basisKind", epd."basisCorrespondenceKey", epd."actorUserId", epd.reason, epd."approvalRef",
           epd."prevDecisionId", epd."createdAt",
           ev."sourceReceivedAt", ev."sourceEventAt"
    FROM "EvidencePositionDecision" epd
    LEFT JOIN LATERAL (
      SELECT ca."sourceReceivedAt", ca."sourceEventAt" FROM "CorrespondenceAction" ca
      WHERE ca."correspondenceKey" = epd."basisCorrespondenceKey" LIMIT 1
    ) ev ON epd."basisCorrespondenceKey" IS NOT NULL
    WHERE epd."targetKind" = 'chain_link' AND epd."sideKey" = ${sideKey} AND epd."targetId" = ANY(${targetIds})
    ORDER BY epd."targetId", epd."positionFamily", epd.seq ASC`;
}

// The latest decision by seq INCLUDING conflict_unresolved annotations (unlike readCurrentDecision,
// which skips them to find the authoritative APPLIED position). Used to detect a HELD conflict: a
// position is holding a contradiction iff its greatest-seq row is a conflict_unresolved annotation.
export async function readLatestDecisionAny(tx: Tx, positionKey: string): Promise<DecisionRow | null> {
  const rows = await tx.$queryRaw<DecisionRow[]>`
    SELECT id, "positionKey", seq, "decidedState", "basisKind", "basisCorrespondenceKey", "actorUserId", "createdAt"
    FROM "EvidencePositionDecision" WHERE "positionKey" = ${positionKey}
    ORDER BY seq DESC LIMIT 1`;
  return rows[0] ?? null;
}

export interface DecisionInput {
  scopeKey: string;
  agencyId: string | null;
  sideKey: string | null;
  targetKind: string;
  targetId: string;
  positionFamily: string;
  decidedState: string;
  basisKind: "evidence" | "manual" | "reapplication" | "conflict_unresolved";
  basisCorrespondenceKey?: string | null;
  actorUserId: string;
  reason?: string | null;
  approvalRef?: string | null;
  prevDecisionId?: string | null;
  auditCorrelationId?: string | null;
}

// Append one decision. seq = MAX(seq)+1 for the positionKey, computed in-transaction; the
// UNIQUE(positionKey, seq) serialises concurrent transitions — a racing insert collides and that
// transaction rolls back + retries (the canonical write it co-commits with rolls back too). No mutable
// "current" flag; history is never erased.
export async function insertDecision(tx: Tx, input: DecisionInput): Promise<DecisionRow> {
  const positionKey = positionKeyOf(input.scopeKey, input.targetKind, input.targetId, input.positionFamily);
  const id = randomUUID();
  // Single statement: seq is computed in-row via a subquery, so a transition is ONE INSERT (no separate
  // SELECT MAX(seq)) — this matters for bulk/cascade, where it keeps the per-row cost to a single write.
  // Concurrency semantics are IDENTICAL to the prior two-step form: the UNIQUE(positionKey, seq) still
  // serialises a racing insert (the loser collides + its co-committed canonical write rolls back + retries).
  const rows = await tx.$queryRaw<Array<{ seq: number }>>`
    INSERT INTO "EvidencePositionDecision"
      (id, "positionKey", seq, "agencyId", "sideKey", "targetKind", "targetId", "positionFamily",
       "decidedState", "basisKind", "basisCorrespondenceKey", "actorUserId", reason, "approvalRef",
       "prevDecisionId", "auditCorrelationId", "createdAt")
    VALUES (${id}, ${positionKey},
       (SELECT COALESCE(MAX(seq), 0) + 1 FROM "EvidencePositionDecision" WHERE "positionKey" = ${positionKey}),
       ${input.agencyId}, ${input.sideKey}, ${input.targetKind}, ${input.targetId},
       ${input.positionFamily}, ${input.decidedState}, ${input.basisKind}, ${input.basisCorrespondenceKey ?? null},
       ${input.actorUserId}, ${input.reason ?? null}, ${input.approvalRef ?? null}, ${input.prevDecisionId ?? null},
       ${input.auditCorrelationId ?? null}, now())
    RETURNING seq`;
  const seq = Number(rows[0]?.seq ?? 1);
  return { id, positionKey, seq, decidedState: input.decidedState, basisKind: input.basisKind, basisCorrespondenceKey: input.basisCorrespondenceKey ?? null, actorUserId: input.actorUserId, createdAt: new Date() };
}

export type EvidenceTransition =
  | { outcome: "apply" }                                   // change canonical + append an 'evidence' decision
  | { outcome: "noop_supporting" }                         // position already in target state; record evidence only, no decision
  | { outcome: "conflict"; message: string }               // do NOT change; append a conflict_unresolved decision (state held)
  | { outcome: "blocked_manual"; message: string };        // explicit correction must not override a subsequent manual decision

// The chronology decision for an EVIDENCE action that would set `positionFamily` to `targetState`.
// `canonicalCurrentState` is what the live canonical state is RIGHT NOW (e.g. the chain step's present
// mark). We cross-check it against the latest decision so a divergence (logging was off, or a
// non-participating path changed it) is treated as UNCLASSIFIED rather than trusting a stale decision.
export async function decideEvidenceTransition(
  tx: Tx,
  args: {
    positionKey: string;
    targetState: string;              // the state this evidence would set (done/undone/confirmed/...)
    canonicalCurrentState: string;    // the live canonical state now
    incomingSource: string | null;    // the evidence sender (for same-source comparison)
    incomingReceivedAt: Date | null;
    incomingKey: string;              // the correspondenceKey
    isExplicitCorrection: boolean;    // a VALIDATED explicit correction (supersedesKey resolved + same source)
  },
): Promise<EvidenceTransition> {
  // Already in the target state -> normal forward progression / supporting evidence, NOT a conflict.
  if (args.canonicalCurrentState === args.targetState) return { outcome: "noop_supporting" };

  const current = await readCurrentDecision(tx, args.positionKey);

  // No authoritative decision, OR the decision log DIVERGED from canonical (cross-check): treat as
  // unclassified and let normal FORWARD progression apply. Setting an outstanding step to done when
  // nothing contradicts it is not a conflict.
  if (!current || current.decidedState !== args.canonicalCurrentState) return { outcome: "apply" };

  // There IS an authoritative decision reflecting the current state, and this evidence would change it.
  // A human's MANUAL decision is never silently overridden — not even by an explicit correction.
  if (current.basisKind === "manual") {
    return { outcome: "blocked_manual", message: `A person set this position to "${label(current.decidedState)}" after the evidence; an email cannot silently override that. Surface it for the person to decide.` };
  }
  // An explicit, validated (same-source, validated upstream) correction supersedes a prior evidence
  // decision or an unresolved conflict. Everything else is a contradiction decided by a human.
  if (args.isExplicitCorrection) return { outcome: "apply" };
  // A contradiction without an explicit, validated same-source correction does NOT change the position.
  // Authority is never decided by timing: a later OR earlier email does not override an existing
  // position on its date alone (received time, event time and recorded time are distinct, and none of
  // them ranks reliability). It is surfaced as an unresolved contradiction for a person to decide — and
  // it is NOT labelled a "correction" unless it has been validated as one. (EC-03/12/13, obs #5/#6.)
  return { outcome: "conflict", message: `This contradicts the current recorded position "${label(current.decidedState)}", set by earlier correspondence. It has NOT been applied: a contradicting email does not override an existing position on its date alone. Left unchanged as an unresolved contradiction for you to resolve if it should take precedence.` };
}

function label(state: string): string { return state === "done" || state === "confirmed" ? "confirmed" : state === "undone" || state === "reversed" ? "not confirmed" : state; }
