# 31 — Evidence chronology: schema extension proposal (REVISED v2 — AWAITING APPROVAL)

**Status:** PROPOSAL ONLY. v1 (mutable authority flags + UPDATE grant) was **not approved**; this v2 revises it
per the founder review (2026-11-30). Do NOT apply the migration until v2 is explicitly approved. The interim
strictly-older guard (Release 1) stays the active safeguard meanwhile.

## 0. What changed from v1, and why
The review exposed four fatal problems with v1's "materialised `appliedToPosition` flag on the evidence ledger":
(1) defaulting legacy executed rows to `appliedToPosition=true` would mark the Anchor Mews **contradictory**
history as simultaneously authoritative; (2) flipping a flag **erases** the history of prior decisions; (3) an
`agencyId`-only RLS branch for null-parent rows **widens access** past assigned-file / business / sideKey scope;
(4) it conflated **evidence** with **authority/decisions** and risked the ledger becoming a competing source of
transaction truth. v2 fixes all four by keeping **three concepts strictly separate** and making authority an
**append-only decision log written by the canonical layer** — no mutable authority flag, no UPDATE grant, legacy
left explicitly unclassified.

**The three concepts (the architectural principle):**
1. **Evidence** — `CorrespondenceAction` (append-only facts: an email asserted X, received/stated when). We add
   only two *evidence facts*: `sourceEventAt` and a *claimed* `supersedesKey`. Neither confers authority.
2. **Decisions** — a NEW append-only `EvidencePositionDecision` log: each row is one authority transition for a
   position (what it became, on what basis, by whom, when, why, prev→result). Current = latest; every change is a
   new row; history is never erased.
3. **Canonical business state** — `ChainNodeStepMark` / `MilestoneCompletion`. The single source of transaction
   truth. A decision that changes a position *also* updates canonical state via the **canonical service**. The
   decision log *explains* evidence-driven changes; it never competes with canonical state.

---

## 1. Exact proposed changes

### 1.1 Prisma — evidence facts on `CorrespondenceAction` (additive, nullable)
```prisma
  // The date the underlying EVENT occurred, when the correspondence states it (caller-supplied, validated:
  // rejected if in the future for an "occurred" position — a scheduled date is not proof it happened).
  // A CHRONOLOGY fact for display/ordering only; it NEVER by itself confers authority.
  sourceEventAt DateTime?
  // The correspondenceKey this email CLAIMS to correct. A claim to be VALIDATED when a decision is formed
  // (same tenant+target+positionFamily+plausible source; not self; not circular); never trusted as-is.
  supersedesKey String?
```
(No `appliedToPosition`, `supersededByKey`, `supersededAt`, `correctionKind` — all removed; superseded by the
decision log.)

### 1.2 Prisma — the append-only decision log (NEW model)
```prisma
// Append-only authority-decision log (doc 31 v2). One row per authority TRANSITION of a position. NEVER
// updated or deleted. Current authoritative decision for a position = the row with the greatest seq for its
// positionKey. Written ONLY by canonical services (chain-intel / milestones / portal / reconciliation), which
// also write the canonical business state in the SAME transaction. Evidence lives in CorrespondenceAction; this
// explains WHY the canonical position changed. Not a competing source of truth.
model EvidencePositionDecision {
  id           String   @id @default(cuid())
  // Deterministic grouping key: sha256(scopeKey | targetKind | targetId | positionFamily). Groups opposing
  // actions on the SAME underlying state (searches_ordered:done and :undone share one positionKey) within one
  // private scope. scopeKey = the chain sideKey (agency:<id>/business:<id>/tsp-internal) for chain positions,
  // or agency:<id>:<side> for milestone positions. positionFamily is the state-bearing key WITHOUT the state
  // tail (chain_step:searches_ordered, chain_ready, milestone:PM6). Notes (chain_entry) have NO positionFamily
  // and therefore NEVER produce a decision row.
  positionKey  String
  seq          Int      // monotonic per positionKey; current = MAX(seq). DB-unique with positionKey.
  agencyId     String?  // tenant metadata (denormalised); null for tsp-internal sideKey
  sideKey      String?  // chain private-intel scope; null for milestone decisions
  targetKind   String   // "transaction" | "chain_link"
  targetId     String
  positionFamily String
  decidedState String   // the resulting authoritative state, e.g. "done" | "undone" | "confirmed" | "reversed"
  basisKind    String   // "evidence" | "manual" | "reapplication" | "conflict_unresolved"
  // Evidence basis (null for manual). Soft reference (snapshot), not an FK — the email may be purged.
  basisCorrespondenceKey String?
  actorUserId  String
  reason       String?  // human/why, e.g. "explicit solicitor correction", "manual restoration", "approved reapplication"
  approvalRef  String?  // -> McpApproval for approval-gated transitions (reapplication / consequential)
  prevDecisionId String? // the decision this transition superseded (append-only chain; NOT an update)
  auditCorrelationId String?
  createdAt    DateTime @default(now())

  @@unique([positionKey, seq], map: "evidence_decision_posseq_uq") // DB-enforced: no two decisions share a seq
  @@index([positionKey, seq(sort: Desc)], map: "evidence_decision_current_idx") // current = first row
  @@index([targetKind, targetId], map: "evidence_decision_target_idx")
  @@index([basisCorrespondenceKey], map: "evidence_decision_basis_idx")
  @@map("EvidencePositionDecision")
}
```

### 1.3 SQL (Prisma migration — columns + table + indexes + constraints)
```sql
ALTER TABLE "CorrespondenceAction"
  ADD COLUMN "sourceEventAt" timestamptz,
  ADD COLUMN "supersedesKey" text;

CREATE TABLE "EvidencePositionDecision" (
  "id" text PRIMARY KEY,
  "positionKey" text NOT NULL,
  "seq" integer NOT NULL,
  "agencyId" text,
  "sideKey" text,
  "targetKind" text NOT NULL,
  "targetId" text NOT NULL,
  "positionFamily" text NOT NULL,
  "decidedState" text NOT NULL,
  "basisKind" text NOT NULL,
  "basisCorrespondenceKey" text,
  "actorUserId" text NOT NULL,
  "reason" text,
  "approvalRef" text,
  "prevDecisionId" text,
  "auditCorrelationId" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "evidence_decision_posseq_uq" UNIQUE ("positionKey","seq"),
  CONSTRAINT "evidence_decision_basiskind_ck" CHECK ("basisKind" IN ('evidence','manual','reapplication','conflict_unresolved')),
  CONSTRAINT "evidence_decision_evidence_has_basis_ck" CHECK (("basisKind" <> 'evidence' AND "basisKind" <> 'reapplication') OR "basisCorrespondenceKey" IS NOT NULL),
  CONSTRAINT "evidence_decision_noselfsupersede_ck" CHECK ("prevDecisionId" IS NULL OR "prevDecisionId" <> "id")
);
CREATE INDEX "evidence_decision_current_idx" ON "EvidencePositionDecision" ("positionKey","seq" DESC);
CREATE INDEX "evidence_decision_target_idx"  ON "EvidencePositionDecision" ("targetKind","targetId");
CREATE INDEX "evidence_decision_basis_idx"   ON "EvidencePositionDecision" ("basisCorrespondenceKey");
```

### 1.4 SQL (grant + RLS — in `canonical-rls.ts`, applied via the Supabase SQL editor)
No UPDATE/DELETE anywhere — the whole model is append-only.
```sql
-- INSERT + SELECT only; append-only. Decisions are written by canonical services; the restricted role's RLS is
-- a defence-in-depth backstop that delegates tenancy to the TARGET's visibility (exactly like the existing
-- related-table policies delegate to PropertyTransaction's RLS), NOT agencyId-only.
GRANT SELECT, INSERT ON "EvidencePositionDecision" TO tsp_mcp;
ALTER TABLE "EvidencePositionDecision" ENABLE ROW LEVEL SECURITY;

-- A transaction-target decision is visible/insertable only if the actor can see the PropertyTransaction
-- (its RLS already encodes agency / assigned / business / all / platform). A chain-link-target decision
-- delegates to the shared-chain view AND additionally confines by the caller's own sideKey (private intel).
CREATE POLICY mcp_evidence_decision_sel ON "EvidencePositionDecision" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1' AND (
    ("targetKind" = 'transaction' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "targetId"))
    OR ("targetKind" = 'chain_link'  AND EXISTS (SELECT 1 FROM mcp_chain_shared v WHERE v."linkId" = "targetId")
          AND "sideKey" = current_setting('app.side_key', true))
  )
);
CREATE POLICY mcp_evidence_decision_ins ON "EvidencePositionDecision" FOR INSERT TO tsp_mcp
WITH CHECK ( <identical predicate to the SELECT policy> );
```
- `app.side_key` is the caller's resolved private-intel scope GUC (added alongside the existing `app.*` GUCs in
  `McpPrisma.withScope`, derived from the actor exactly as `noteSideKey` does today). A chain decision is thus
  confined to the **caller's own** sideKey — never another agency's private intel, even within the same chain.
- **No `correspondenceId`-NULL / agencyId-only branch anywhere.** Access is gated by the TARGET's visibility,
  so a null/absent parent correspondence can NEVER widen access (it is simply irrelevant to the decision's
  tenancy — the decision is scoped by its target + sideKey, not by a parent email).
- `CorrespondenceAction` grants/RLS are **unchanged** (still SELECT+INSERT only; the two new columns add no new
  access surface). **No UPDATE grant is introduced** — see §6.

---

## 2. Field semantics, relationships, indexes, constraints
- `sourceEventAt`, `supersedesKey` — evidence facts on `CorrespondenceAction` (scalars/soft-ref snapshots). The
  `supersedesKey` is a *claim*, validated at decision time (§4); invalid claims are ignored + surfaced.
- `positionKey` — the **stable position identity** grouping opposing states of one underlying position within one
  private scope (sideKey / agency+side). Deterministic hash; computed by the canonical service.
- `seq` + `@@unique([positionKey, seq])` — **DB-enforced** single ordering per position; current = `MAX(seq)`.
  Concurrency: the canonical service computes `seq = COALESCE(MAX(seq),0)+1` for the positionKey inside its write
  transaction; two concurrent transitions collide on the unique → the loser's transaction rolls back and retries
  → exactly one wins. No application-only invariant; no mutable "current" flag.
- `basisKind` CHECK restricts to the four kinds; `evidence`/`reapplication` must carry a `basisCorrespondenceKey`
  (CHECK); `conflict_unresolved` and `manual` need none. `prevDecisionId` self-reference blocked by CHECK;
  cross-row circularity is prevented by construction (a transition's `prevDecisionId` must be the *current*
  decision, which has a strictly lower `seq`).
- **Notes are excluded**: `chain_entry` has no `positionFamily`, so it NEVER produces a decision row — notes and
  other non-position evidence can never be caught by the authoritative-position constraint.

## 3. Existing-data compatibility (the Anchor Mews case)
- **No backfill. No decision rows are created at migration.** The decision log is born empty.
- A position with **no** decision row is **explicitly UNCLASSIFIED LEGACY**: the derivation returns "governed by
  the current canonical state as-is; authority not reconstructed." The migration therefore **cannot** mark the
  Anchor Mews contradictory executed evidence as authoritative and **cannot** change any live position — it adds
  two nullable columns (null for every legacy row) and an empty table.
- The Anchor Mews live state (0/9, restored) is untouched; its contradictory CorrespondenceAction history stays
  exactly as recorded; no manual-correction row is invented for the unstructured historical restoration. Going
  forward, *new* transitions create decision rows; legacy positions acquire a decision row only when a new,
  properly-based transition occurs (never retroactively invented).

## 4. Evidence authority — dates order, they do not rank reliability
Authority is NEVER automatic from `sourceEventAt` / `sourceReceivedAt` / `createdAt`. Those establish
**chronology** (and staleness/display order), not reliability. The canonical service forms a decision as follows:
- **Supporting evidence** (agrees with current authoritative/canonical state): record the `CorrespondenceAction`
  (append-only); write **no** decision; the position is unchanged.
- **Contradictory evidence** (would change the current position): does **not** auto-win, regardless of being
  newer. Outcomes:
  - **Explicit, VALIDATED correction** from the same source (`supersedesKey` resolves to a real
    CorrespondenceAction on the same tenant+target+positionFamily that is/was the basis of the current decision;
    not self; not circular; source-context consistent): for an approval-free private-chain position it may form a
    `basisKind='evidence'` decision superseding the prior; for a consequential position (milestone) it still
    requires human approval (§5).
  - **Mere contradiction** (different source, or no validated explicit correction): **do not change the live
    position.** Record the evidence (append-only) and surface the conflict; optionally write a
    `basisKind='conflict_unresolved'` decision that pins "in conflict — awaiting human resolution" WITHOUT moving
    the canonical state. Source role (solicitor vs buyer) is **surfaced to the human**, never an automatic rule —
    a newer buyer email does not override an earlier solicitor confirmation.
- **Future event date** (`sourceEventAt` in the future) is rejected as a basis for an "occurred" position — a
  scheduled valuation date is not proof the valuation happened.
- `supersedesKey` **validation** (all enforced before it can affect a decision): target exists + same tenant +
  same `positionFamily`; references a real prior CorrespondenceAction; `!= self`; the referenced key is (or was)
  a decision basis; no circular supersession. Failing any → the claim is ignored and the conflict surfaced.

## 5. Controlled reapplication — human-approved, canonical, append-only
- Reapplying a correction after an intervening action is **approval-gated**: the canonical service mints a bound
  `McpApproval` binding the **exact evidence (correspondenceKey), target, current position, proposed position and
  the consequences**; the human approves independently; at execution the service **revalidates the current
  position** and **refuses a stale approval** (the position moved since). It reuses the existing
  `consumeAndExecute` + idempotency + confirmation-effects machinery — so it **cannot** bypass milestone
  approval, duplicate client notifications, reopen completed tasks, or repeat downstream effects.
- The transition is a **new append-only `EvidencePositionDecision` row** (`basisKind='reapplication'`,
  `approvalRef`, `prevDecisionId`, `reason`, actor, time, decidedState). **Nothing is flipped; prior decisions
  remain**, so the full authority-transition history (actor / time / reason / previous → resulting) is durable
  and queryable via `get_evidence_log`.

## 6. Why no restricted-role UPDATE grant (v1's mistake)
Because authority is an **append-only INSERT** into the decision log (current = MAX(seq)), there is **no row to
update** — v1's column-level UPDATE grant on `CorrespondenceAction` is unnecessary and is dropped. `tsp_mcp`
keeps SELECT+INSERT only on both tables; the evidence ledger stays strictly append-only. Reapplication is a
narrow **canonical transactional INSERT** (approval-gated), which preserves the trust model far better than a
direct UPDATE grant. Dedup (`CorrespondenceAction` partial-unique WHERE status='executed') is untouched.

## 7. Manual corrections — all canonical mutation paths participate
The decision log is written by the **canonical layer**, so every path that changes a position-bearing state
participates, not just MCP:
- **Chain** (`toggleChainStepSvc` / `setChainExchangeReadySvc`): any toggle that changes a step/readiness writes a
  decision (`basisKind='manual'` for UI/manual, `'evidence'` for evidence-backed).
- **Milestone** (`completeMilestone` / `reverseMilestoneWithCascade`): confirm/reverse/not-required write a
  decision; portal self-confirm (`portalCompleteMilestone`), solicitor/advisor confirms, and the
  reconciliation/automated sweeps all route through `completeMilestone`, so they are covered at that chokepoint.
- A **manual** decision has NO `sourceReceivedAt`/`basisCorrespondenceKey` (no email existed — we never fake an
  email receipt time). It records `createdAt` (when the human changed the record) and, separately, an optional
  human-stated event date — preserving the **event-date vs recorded-change-date** distinction.
- Investigation note: instrumenting `completeMilestone` + the chain services at their single chokepoints covers
  UI/portal/automated/MCP without touching each caller. Ordinary manual updates on **non-position** actions
  (free-text notes) still write no decision.

## 8. Migration, rollback, storage & cost
- **Migration:** a Prisma migration FILE (prod = `migrate deploy`); the grant/RLS re-emitted into
  `staging_mcp_consolidated.generated.sql`; staging first + verified, then prod on approval (Law 3). Adds the new
  `app.side_key` GUC to `McpPrisma.withScope`.
- **Rollback (non-destructive):** the feature can be DISABLED by code flag (stop writing/reading decisions →
  reverts to the interim strictly-older guard) **without dropping anything** — the `EvidencePositionDecision`
  rows and the two evidence columns are PRESERVED so no decision/evidence history is lost. A full schema revert
  (drop table/columns) is reserved for pre-use only; once used, rollback is the flag, per the founder's
  "dropping populated history is not acceptable routine rollback."
- **Storage (reconciled with the actual schema):** `EvidencePositionDecision` ≈ 15 columns, ~250–400 bytes/row
  incl. the three indexes; one row per authority TRANSITION (not per evidence) — a small fraction of all
  actions. `CorrespondenceAction` +~24 bytes/row for the two nullable columns. At 100× agencies this remains a
  small table (transitions are rare relative to reads). **Write amplification:** +1 decision INSERT per
  position-changing action (none for supporting evidence or notes); reads add no decision write. **Query:**
  current-position = one indexed lookup on `evidence_decision_current_idx` (`positionKey, seq DESC` LIMIT 1);
  negligible at 1×/10×/100×. No new polling, no background job, no second source of truth.

---

**Summary for approval:** v2 keeps `tsp_mcp` append-only (no UPDATE grant), never marks legacy evidence
authoritative (unclassified-by-default), never erases decision history (append-only transitions), gates access
by real target + sideKey scope (never agencyId-only, never widened by a null parent), never ranks authority by
date, requires human approval for reapplication with exact binding + stale-refusal, and routes all canonical
mutation paths through the decision log. **Awaiting explicit approval before the migration is applied.**
