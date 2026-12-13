# Phase 4 — Batch 4A implementation & acceptance report

**Status 2026-12-13: Batch 4A (milestone reversal / undo / not-required) IMPLEMENTED on the isolated
branch `mcp/phase4-batch-4a` (worktree off `staging`), locally verified, NOT deployed, NOT pushed.**
Batches 4B–4E are untouched. Native MCP acceptance (the sequence in §6) and the consolidated staging
deploy need separate authorisation, per the standing cadence. Governance: plan `50-phase4-plan.md`
(approved, decisions D-1/D-3/D-4/D-6 applied); closures 48/49 unchanged; all production-release gates
preserved.

---

## 1. Capabilities implemented (six tools, three capability pairs — all Class C)

| Tool pair | Canonical operation | Semantics |
|---|---|---|
| `preview_reverse_milestone` → `reverse_milestone` | `reverseMilestoneWithCascade` | Un-completes ONE step (+ its NR_CASCADE reinstatements). No bilateral partner, no downstream cascade. |
| `preview_undo_milestone` → `undo_milestone` | `executeUndoMilestone` (+ `getUndoImpact` preview) | Un-completes the step AND its bilateral partner (VM19↔PM26, VM20↔PM27); two canonical modes — `cascade` (downstream completed steps reverse) vs `target_only` (downstream stay complete, flagged out-of-order). |
| `preview_set_not_required` → `set_not_required` | `markNotRequiredWithCascade` | Applicability change (NOT a reversal): marks a step not-required (+ NR_CASCADE dependents), optional purchase-method change. Server allow-list (PM9/PM24 + PM8-on-cash) enforced at preview AND execution. |

The three existing application semantics are kept distinct and stated in every description/preview
(reverse ≠ undo ≠ not-required), per the batch instruction.

**4B bypass check:** none of the six tools can CONFIRM anything. Reverse/undo only un-complete; the NR
allow-list structurally excludes the gate/exchange/completion codes (VM18/PM25/VM19/PM26/VM20/PM27),
so Batch 4A provides no route around the enhanced exchange/completion safeguards planned for 4B. The
Phase-2 `confirm_milestone` cap (D-3) remains a 4B deliverable, unchanged by this batch.

## 2. Canonical services reused / extracted (no parallel logic; UI byte-identical)

- **Reused unchanged:** `applyMilestoneTransition` (append-only decision writer), `getUndoImpact`,
  `BILATERAL_UNDO_PAIRS`, `NR_CASCADE`, `handleExchangeReversal` (CreditNote), `unflipReferralEarnedForMilestone`,
  `cancelQueuedEmailsForReversedMilestones`, `maybeLockExchangeGate`/`maybeUnlockExchangeGate`,
  `maybeReopenCompletedTransaction`, `milestoneConfirmStateVersion` (`status@seq`).
- **Behaviour-preserving extensions in `lib/services/milestones.ts`** (every UI call site positionally
  unchanged; no `mcp`/`opts` passed on the app path → identical execution):
  - `reverseMilestone(…, decisionApprovalRef?)` — threads the approval ref onto the decision row.
  - `reverseMilestoneWithCascade({ …, mcp? })` — optional injected client + `approvalHook` consumed
    INSIDE the single existing `$transaction` BEFORE any mutation; replay = no-op.
  - `executeUndoMilestone({ …, mcp? })` — same contract on its single existing transaction; approval
    ref threaded onto primary AND cascade decisions; reads routed via the injected client.
  - `markNotRequired(…, opts?{tx, deferSideEffects, decisionApprovalRef})` — authority write runs on a
    caller transaction when given; post-write side-effects extracted VERBATIM into exported
    `runNotRequiredSideEffects` (UI runs it inline, same order as before).
  - `bulkMarkNotRequired(…, tx?)` — optional caller transaction.
  - `markNotRequiredWithCascade({ …, mcp? })` — **the multi-transaction fix (founder instruction):**
    the UI path remains its existing sequence of separate transactions (unchanged); the MCP path runs
    the approval consume + cascade NRs + purchase-type change + primary NR decision in **ONE atomic
    transaction**, then runs the identical derived side-effects post-commit. The approval is NEVER
    consumed with the consequential authority writes able to partially execute. The post-commit items
    (dependent unlock, gate re-check, internal note, chase cancel, reminder re-eval, CC event) are each
    derived/self-healing (nightly reconcile, reminders engine, escalation pass) — the same pattern as
    the accepted `confirmMilestoneCore` + system-effects architecture. **No material change to
    canonical application behaviour was required**, so no stop-and-present was triggered.
- **New bridge `lib/services/mcp-milestone-reverse.ts`:** `executeReverseMilestoneWithApproval`,
  `executeUndoMilestoneWithApproval`, `executeMarkNotRequiredWithApproval` — injectable `db = prisma`,
  all three sharing `guardAndConsume` (in-tx, pre-mutation): **D-6 fail-closed** (`decisionsActive`
  refusal when the evidence-decision log is unavailable) → **tenant re-check** (`scopeOwnershipWhere`
  re-applied at execution) → **`consumeApprovalOnTx`** (action/agency/sale/payloadHash/`status@seq`
  ABA + connection grant + idempotency key; single-use; `{replay}` no-op on an executed ref).
- **New tools `lib/mcp/milestone-reverse-tools-canonical.ts`** (registered in `http/in-app.ts` +
  `http/server.ts`): no `@/lib/prisma` import (allow-list clean); server-only graph dynamically
  imported at execute (same discipline as `confirm_milestone`).
- **Pure disclosure helpers `lib/mcp/preview-disclosure.ts`:** `reverseMilestoneDisclosure`,
  `undoMilestoneDisclosure`, `notRequiredDisclosure` — canonical facts phrased once, returned on BOTH
  the MCP response payload AND the approval display (the Phase-3 lesson, enforced by construction).

## 3. Tool contracts, approvals, permissions

- **Every execute requires a bound, single-use, connection-bound, human-confirmed approval**
  (`createPersistentApproval` → human confirm in TSP → consume in-tx). Payload binding: reverse
  `{code, reason}`; undo `{code, mode}`; NR `{code, reason, newPurchaseType}`. State binding:
  `milestoneConfirmStateVersion` = `<status>@<seq>` recomputed from live data at preview AND execute —
  a concurrent ordinary-app confirm/reverse between the two makes the approval stale (ABA closed).
- **Permissions (D-1):** ownership parity — the tools enforce exactly the app's `scopeOwnershipWhere`
  scope (re-applied in-tx), no role elevation, no new role gate. The NR allow-list is the app's own
  product rule, enforced server-side.
- **Evidence history (D-6):** fail-closed pre-mutation `decisionsActive` check in the bridge; every
  decision row appended by `applyMilestoneTransition` carries `mechanism`/`actorUserId`/`reason` and
  (new) the `approvalRef`, preserving who/when/basis. `blocked_manual` protection is untouched — a
  later automated evidence item can never silently override these manual decisions.
- **Database access: NO new grants, NO RLS change, NO schema change.** Writes run on the privileged
  app-client bridge (like `executeChainStructureChange`/`executeCreateSaleWithApproval`), gated by the
  re-applied app-layer checks + the consumed approval. Reads run on the restricted role.

## 4. Verification evidence (passed / not-run / not-claimed)

**PASSED (local, isolated worktree with a SYNTHETIC-ONLY `.env` — no staging/prod URL present):**
- `npx tsc --noEmit` — 0 errors, whole worktree, re-run per slice (logs: tsc-4a/tsc-undo2/tsc-nr).
- `__tests__/mcp/preview-disclosure.test.ts` — **25/25** (4 reverse + 3 undo + 2 NR + 16 Phase-3).
- `__tests__/mcp/no-privileged-fallback.test.ts` — **3/3** (new tool file stays off the app client).
- Pre-commit hook (tsc + checks) green on each commit.

**NOT RUN / NOT CLAIMED (recorded honestly — the acceptance gate for these is §6):**
- The approved EXECUTE end-to-end (reverse/undo/NR with a real approval) — **native-acceptance-only**,
  same structural reason as Phase-2's `confirm_milestone`: the tool handlers + canonical mutation
  graph import `server-only` modules the node harness cannot load. The shared class-C machinery these
  executors call (`consumeApprovalOnTx` unapproved/approved/replay/stale, DB trigger blocking MCP
  self-approval) IS already covered by the existing `mcp:canonical-verify` machinery checks (206+281
  suites, unchanged by this batch).
- Embedded-harness execution of the undo bridge with an injected test DB — `getDownstreamCompleted`
  reads the module client (production-correct: the bridge's `db` IS the module client; test
  injectability for that one read is incomplete). Limitation, not a defect.
- Ordinary-app UI regression for milestone reverse/undo/NR — **not run in this batch**; the UI path is
  argument-identical (no `mcp`/`opts` passed anywhere in app code — verified by grep) and tsc-proven,
  but behaviour-parity by test remains open (§5) and folds into the standing §8.5 debt vehicle.

### 4b. Combined Batch-4A acceptance run (`mcp:canonical-verify`, disposable embedded PG) — 2026-12-13

Result: **270 PASS / 5 FAIL.** Classification, with evidence:
- **4 FAILs — ManualTask cluster ("permission denied for table User" on `manualTask.create`, + its
  three downstream checks): NOT a Batch-4A defect — a pre-existing staging-tree harness regression
  from concurrent work.** Proof: the branch's entire diff vs base `e6256c23` is exactly the ten 4A
  files; `canonical-write.ts`, `canonical-rls.ts`, `prisma/schema.prisma` and `manual-tasks.ts` are
  untouched (empty diff). Since the last recorded green run (281 ALL PASS at the Phase-3 commits), one
  schema-touching commit landed on staging — `6f179d7c` (Future Glass Hub/weather/appearance) — adding
  `User` columns; the harness's **column-scoped** `User` SELECT grant doesn't include them, so any
  task-path `include` of a user row (Prisma selects all scalars) now trips RLS in the harness.
  **Reported for review (owner: the FG/appearance workstream or an RLS regen)** — fixing a grant is
  outside the 4A mandate (no permission changes) and was not silently absorbed.
- **1 FAIL — "3E CONTROL … TOCTOU is real — landed=1": the documented pre-existing timing-flaky
  CONTROL demonstration** (docs 47/48: "timing-flaky and unrelated"). The GUARDED counterpart check
  PASSED (the advisory lock works; no false contention).
- A base-commit A/B run was attempted and crashed environmentally (the known mixed-client read at
  `canonical-detail.ts:793` uses the module prisma, which in the synthetic-env worktree points at a
  dead URL) — classification therefore rests on the diff proof above, which is stronger.
- **No check exercising Batch-4A code failed.** The class-C machinery checks (unapproved/approved/
  replay/stale/self-approve-blocked) all passed in the 270.

## 5. Outstanding limitations / deferred

1. Native MCP preview + execute acceptance (§6) — the batch's real acceptance gate; needs staging
   deploy authorisation.
2. Targeted ordinary-app regression for the three touched flows (reverse modal, undo modal, NR
   button) on the isolated running-app harness — recommended with the 4A native pass; the extraction
   is argument-compatible and type-clean, but parity-by-test is not claimed.
3. `getDownstreamCompleted` module-client read (test-injectability only; prod-correct).
4. NR post-commit side-effects on the MCP path are best-effort after the atomic core (self-healing by
   design; a failure is logged and recovered by the engine passes) — disclosed in the tool description.
5. Phase-3 carried limitations + production-release gates — unchanged (docs 48/49, SECURITY-FINDINGS).

## 6. Native MCP acceptance sequence (for the authorised staging pass)

Fixtures: the existing `acc-p3-*` set (Hartwell / Emily / Oscar; 1 Acceptance Way, 99 Acceptance Rd,
88 External) — no new fixture type needed; one sale should have PM9 complete (book a survey first via
the app if absent) and one a completed non-financial step (e.g. VM7).

1. **Reverse happy path:** `preview_reverse_milestone` on a completed non-financial step (VM7) →
   verify the MCP response payload carries `reverse.*` disclosure (reinstatements, gate re-lock,
   history note) AND the approval page shows the same → approve → `reverse_milestone` → read back
   `get_sale_milestones` (step available again), DB: `EvidencePositionDecision` new seq with
   `approvalRef`, reminders/chases cancelled, internal note present.
2. **ABA/stale:** preview again, then confirm the step via the app UI before executing → execute must
   refuse with the stale-position message; no state change.
3. **Replay:** re-call `reverse_milestone` with the consumed approvalRef → graceful "already applied",
   no second decision row.
4. **Cross-tenant:** preview with Oscar against a Hartwell sale → refused, no approval minted.
5. **Fail-closed (staging-safe variant):** verify by code-inspection + the unit guard that
   `guardAndConsume` precedes every mutation; (full env-level check — setting
   `EVIDENCE_DECISIONS_DISABLED=true` on a disposable env and confirming refusal — is a harness item,
   not to be run on staging).
6. **Undo bilateral + modes:** on a sale with VM19+PM26 complete (use a synthetic acc-p3 sale, NOT a
   real exchange): `preview_undo_milestone mode:cascade` → payload shows partner + canonical cascade
   list + percents → approve → execute → DB: both sides reversed, `handleExchangeReversal` un-stamped
   `exchangedAt`/`billedAtExchange` (or CreditNote if invoiced), £5-at-add untouched, queued exchange
   emails cancelled. Then `target_only` on another step → downstream flagged `outOfOrderCompletion`.
7. **NR allow-list:** `preview_set_not_required` on VM18 → refused, no approval; on PM24 (or PM8 with
   `newPurchaseType:cash_buyer`) → disclosure states gate-may-OPEN + cascade + purchase-method →
   approve → execute → DB: one atomic commit (NR rows + decision + purchaseType), side-effects landed,
   reminders stood down.
8. **Audit:** every attempt above has an `McpIntegrationAudit` attempted→completed/failed pair.

Expected outcome for every executed step: response text + payload describe exactly what the DB shows;
held/suppressed comms reported as such; nothing claims delivery.

## 7. Deployment readiness & blockers

- Branch `mcp/phase4-batch-4a` (isolated worktree; main tree / Future Glass / prod-promote work
  untouched). Commits: `187cd714`+`278d30d3` (plan), `3511ca6c` (D-4 decision), `d8f421ec` (slice 1
  reverse), `95fcddc6` (slice 2 undo), + slice 3 (NR) and this report.
- **Not deployed, not pushed.** Deploy = the standard git-triggered staging procedure after founder
  authorisation, then §6.
- No blockers found during implementation; no new business rules introduced; no billing behaviour
  touched (reuse of `handleExchangeReversal` only); no schema/RLS/permission change.

---

## 8. Staging integration, regression & deployment evidence (2026-12-13)

### Integration
- `origin/staging` had advanced `e6256c23` → `7f392745` (16 intervening commits: Future Glass Hub/Auth
  work + the two Phase-4 doc commits `a07c7403`/`b7a41bc1` pushed there by the concurrent session).
  **No intervening commit touched any Batch-4A file** (verified per-file before integrating).
- Rebased `mcp/phase4-batch-4a` onto `origin/staging` in the isolated worktree (`--empty=drop`
  collapsed the two already-present doc cherry-picks). Result: exactly **5 commits** —
  `0e27ea3d` (D-4 decision) · `f05657a2` (slice 1 reverse) · `bb2f56cf` (slice 2 undo) ·
  `e1e65d2f` (slice 3 NR) · `3d284966` (§4b classification). Rebased-tree verification:
  tsc 0 errors; disclosure+fallback suites 28/28.
- Fast-forward pushed `mcp/phase4-batch-4a:staging` → **origin/staging = `3d284966`**. The local
  `staging` ref and the main working tree (concurrent Future Glass / prod-promote work) were not
  touched; all work ran in the isolated worktree.

### Targeted ordinary-app runtime verification — ALL 15 CHECKS PASSED
`scripts/phase4a-ui-parity-verify.ts` (registered; disposable embedded Postgres + canonical seed; the
module prisma pointed at the embedded DB) drove the three UI-path flows EXACTLY as the application
calls them (no mcp/opts) and asserted canonical runtime behaviour, not just types:
- REVERSE: VM1 confirmed → reversed → state `available`; EvidencePositionDecision appended (0→1);
  internal note written; decision = `reversed`/`manual`/actor-stamped/**approvalRef NULL on the UI path**.
- UNDO (target_only): VM1 reversed; downstream VM3 **stays complete with `outOfOrderCompletion:true`**;
  `getUndoImpact` returns the canonical three-percent projection.
- NOT-REQUIRED: non-allow-listed VM4 **refused** (`NOT_REQUIRED_NOT_ALLOWED`); PM24 → `not_required`;
  decision appended; side-effects ran inline (note present); approvalRef NULL on the UI path.
This verifies the extensions are inert on the ordinary path at runtime. (UI components themselves are
untouched by the batch — zero diff.)

### Deployment (git-triggered + stable alias)
- Deployed commit: **`3d284966`** → deployment **`salesprogressor-nymekkokl`** (status ● Ready,
  created 2026-12-13 06:28 UTC) → stable URL `salesprogressor-git-staging-ellis-askeys-projects.vercel.app`
  re-aliased via `npm run staging:alias`.
- Endpoint: `GET /api/mcp` → 405 (POST-only) · unauth `POST /api/mcp` → 401 (OAuth) · `/api/healthz` → 200.
- Config verified: `EVIDENCE_DECISIONS_DISABLED` NOT set (default active) + **`EvidencePositionDecision`
  present on staging (36 rows)** — evidence infra live; `EMAIL_SANDBOX_MODE` + `VERCEL_ENV=preview`
  structural interception (external comms held); billing dark (DB stamps only, no Stripe call on
  staging); `PROGRESSION_BUSINESSES_ENABLED` present; MCP env vars injected (branch-scoped build).

### Outstanding findings register (updated)
- **F-4A-1 (live MCP regression, NOT Batch 4A — owner: FG to-do workstream / RLS regen).**
  `create_task` (and any task path using `createManualTask`'s includes) is broken on LIVE staging:
  `4e8cb362` added `image` to the `assignedTo`/`createdBy` User selects in `lib/services/manual-tasks.ts`,
  and the staging `tsp_mcp` column-scoped `User` SELECT grant (12 of 61 columns, verified read-only via
  information_schema) does NOT include `image` → `permission denied for table User`. This is the same
  root cause as the four harness FAILs in §4b. The security model worked as designed (undeclared read
  refused); the functional regression needs either the `image` column added to the grant (+ regen SQL)
  or `image` dropped from the service selects. **Not remediated here** (outside the 4A mandate — no
  permission changes); does not touch the 4A acceptance sequence (no task tools in §6).
- The 3E CONTROL timing flake remains as documented (§4b).

### Native acceptance readiness
- Fixtures: ready WITHOUT staging mutation. Step 1 target: **“2 Acceptance Chase, Testfield, AC1 2AA”**
  (Emily's scope) has **VM7 complete** (non-financial, reversible); `1 Acceptance Rise` carries the
  enquiry-loop codes for later steps; `99 Acceptance Rd` / `88 External` / Oscar cover the
  financial/cross-tenant steps. PM24 is NR-eligible on the ZZ3 sales.
- Access: the existing staging accounts (Emily via the MCP OAuth connector; Oscar for step 4).
- Status: **native acceptance NOT yet performed — nothing is claimed.** Steps run one at a time with
  the founder; doc 51 §6 is the sequence of record.
