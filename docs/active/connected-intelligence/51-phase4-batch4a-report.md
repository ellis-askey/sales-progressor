# Phase 4 — Batch 4A implementation & acceptance report

**Status 2026-12-13 (final): Batch 4A (milestone reversal / undo / not-required) FUNCTIONALLY
ACCEPTED AND CLOSED by the founder, subject to the documented limitations (sections 13–16), following
targeted native re-acceptance against staging deployment `salesprogressor-eaqh7c1k2` (commit
`37a97bd7`). Batch 4A closure is NOT Phase 4 closure, NOT production-release authorisation, and waives
no inherited gate. Batches 4B–4E remain not started.** (The original status line below is preserved as
the historical record of the implementation stage.)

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


---

## 9. Native acceptance evidence — eight-step sequence (2026-12-13, as reported from the native session)

Verification levels: **EXECUTED** (approved + run + read back) | **PREVIEW** (approval minted, not run) |
**PARTIAL** (behaviour observed but not independently distinguishing) | **DEFECT/FINDING** (raised).

| # | Step | Outcome |
|---|---|---|
| 1 | Reverse VM7 (2 Acceptance Chase) | **EXECUTED** — preview disclosed consequences on both carriers; approved; reversed; read-back confirmed. |
| 2 | Replay of the executed VM7 reversal | **PARTIAL** — no additional mutation (correct), but the refusal surfaced as "already incomplete" (tool-layer) rather than "approval consumed"; approval-reuse/ABA now independently established by the section-10 automated machinery tests. |
| 3 | PM7 undo: target-only PREVIEWED + approved (never executed); cascade undo **EXECUTED** | Cascade semantics correct; the unused target-only approval remained visible as `approved` after its later no-mutation refusal (presentation-only — see section 10, F2); **FINDING F3**: the already-reversed partner VM7 received a duplicate `reversed` decision + a second "confirmation undone" note (the original reversal and its reason remained intact). |
| 4 | Cross-tenant refusals | **EXECUTED** (refused as designed; no approval minted). |
| 5 | Fail-closed inspection | **PARTIAL** — code-level verification per the sequence note; the env-level kill-switch check remains a harness item; the in-tx guard path is additionally covered by the section-10 machinery tests. |
| 6 | Not-required PM24 | **PREVIEW x2 accepted, no execution** — raised as F1. Investigation outcome: the canonical rule ALLOWS PM24 NR on any purchase method (deposit funded from a related sale's equity/proceeds — a progressor judgment; UI `NR_ALLOWED_BASE`), so the acceptance was CORRECT; the defect was the tool WORDING omitting PM24's semantics (fixed — F1/F7). |
| 7 | Not-required PM9 | **EXECUTED** — PM9 + PM10 both marked not required (canonical cascade, founder-confirmed correct). **DEFECT F4**: the cascaded PM10 decision lacked the approvalRef. **FINDING F5**: the post-commit whole-file reminder recalculation created 5 new chases + 5 reminders (VM1, VM2, PM1, PM2, PM5) the preview had not disclosed. **FINDING F6**: no MCP route existed to reinstate the NR step despite the preview calling it reversible. |
| 8 | Audit trail | **EXECUTED** — attempted/completed/failed pairs present. |

**Core functionality accepted by the founder; formal sign-off withheld pending the section-10 corrections.**

## 10. Correction batch (2026-12-13) — finding → root cause → correction → verification

| F | Root cause | Correction | Verification |
|---|---|---|---|
| **F1 PM24** | NOT a logic defect. The canonical rule (UI `NR_ALLOWED_BASE` in MilestoneRow.tsx = service `NR_MANUAL_ALLOWED_BASE` = {PM9, PM24} on ANY purchase method, + PM8 on cash; PM24's eligibility is a progressor judgment — "a buyer whose funds are locked in the equity of a related sale transfers no separate deposit" — with NO machine-checkable chain/funding condition in the application; the `cash_from_proceeds` AUTO-skip of PM24 is separate, in milestone-auto-nr.ts) was already SHARED by UI, service and MCP. The MCP wording misdescribed the rule | Tool description, preview and refusal wording now state the ACTUAL rule including PM24's deposit rationale, the PM9→PM10 / PM8→PM13 cascades and the auto-skip note. No new business rule invented; the service allow-list is unchanged and still re-enforced at execution against live configuration (a purchase-method change after approval re-derives eligibility at execute) | Rule-parity verified by inspection (UI and service sets identical); eligible/ineligible paths in the parity suite (PM24 NR executes on a mortgage-method synthetic file; VM4 refused; PM8-on-mortgage refused by the same live check) |
| **F2 approvals** | Native evidence showed no-mutation protection but could not independently distinguish consumed/stale refusals; status wording listed only send_email/confirm_milestone | (a) Automated machinery tests against REAL milestone positions on the embedded DB: consumed-approval reuse after a re-confirm → replay no-op, milestone untouched; complete→incomplete→complete ABA → stale refusal (seq is monotonic), milestone untouched; cross-connection grant mismatch refused; unknown ref refused. (b) `approved`-after-refusal: investigated — **presentation-only**, not a safety issue: a tool-layer refusal never touches the approval row; the row can never consume against a changed position (stateVersion/status@seq) and hard-expires via the 5-minute execution TTL. No lifecycle change made, per instruction. (c) check_approval_status wording now names the execute-tool family generically. (d) ADDITIVE hardening: all three 4A pairs now bind a **compound stateVersion** — target status@seq + (undo) the bilateral partner's status@seq + the canonical cascade/reinstate-set fingerprint — so material partner/downstream drift after approval refuses as stale | Parity suite section 6 (F2a–F2e) PASS; tsc clean |
| **F3 duplicate reversal** | **Inherited canonical behaviour** (pre-dates 4A; the UI undo does the same): applyMilestoneTransition compared raw states (available ≠ locked), so the derived RE-LOCK of an already-reversed bilateral partner appended a duplicate `reversed` decision; the undo note loop wrote "confirmation undone" unconditionally for both primary ids | Authority-FAMILY comparison in applyMilestoneTransition (available↔locked are the same authority position — decidedStateFor maps both to `reversed`; the ROW write still lands; ABA unaffected because the status half of status@seq still changes). Undo notes now written only for steps that were actually complete/not-required before. The undo preview explicitly distinguishes an already-incomplete partner ("not reversed again") from a genuine bilateral reversal | Parity suite section 4 replicates the native case (VM19 already reversed, PM26 cascade-undone): NO new decision for the partner, exactly ONE new note; disclosure unit test |
| **F4 cascade approvalRef** | The bulk cascade writers (bulkMarkNotRequired / bulkReverseMilestones) did not receive the approval ref — only the primary decisions were threaded | Optional decisionApprovalRef threaded through both bulk writers from the `mcp` opt (8 call sites); the manual-primary vs automated-cascade mechanism distinction is preserved; the ordinary UI path passes nothing (ref stays null) | Parity suite section 6 (F4): PM9 primary AND PM10 cascaded decisions both carry the originating approvalRef; UI-path checks still assert approvalRef NULL |
| **F5 recalc disclosure** | Expected canonical behaviour, undisclosed: the NR side-effects run evaluateTransactionReminders — a WHOLE-FILE re-evaluation that also materialises missing reminders/chases for other outstanding steps (the five created items were legitimate first-run materialisation on that sale). Nothing is suppressed | All three disclosures now carry the honest recalculation line (items may be created or reactivated; exact items determined at execution and reported back). The set_not_required execute response reports the OBSERVED before→after active-reminder and pending-chase counts, distinguishing actual changes from possibilities. Both carriers updated | Disclosure unit tests (recalc line present in all three); observed-delta payload in the execute response |
| **F6 reinstatement** | The canonical reinstate path EXISTS — reverseMilestone(WithCascade) on a not_required row clears the NR marking (its own comments document this) and reinstates the NR_CASCADE dependants — but the MCP reverse tool only accepted `complete` | preview_reverse_milestone / reverse_milestone now also accept `not_required` → REINSTATE semantics (the SAME canonical operation; no parallel implementation). Dedicated REQUIRED-AGAIN disclosure (dependants reinstated with it, returns to checklist/portal, recalc line); Class C bound approval, tenant re-check, compound stateVersion, fail-closed and append-only history all apply unchanged. Refusals from other tools now point to this route | Parity suite section 5: PM9+PM10 NR → canonical reinstate → both required again, NR attribution cleared, decisions appended; disclosure unit test |
| **F7 wording** | Descriptions/refusals omitted PM24, implied the partner is always reversed, and described only generic effects | All reconciled through the F1/F3/F5/F6 wording changes; check_approval_status lists the execute-tool family | Unit tests + review of every changed string |

No blanket approval invalidation was introduced; the approval lifecycle and binding are unchanged
except the ADDITIVE consequence-set fingerprint. The only canonical behaviour change is the F3
decision-noise suppression (explicitly invited by the finding); milestone ROW behaviour is identical.

## 11. Minimal native re-acceptance sequence (corrected / previously-unverified behaviour only)

1. **PM24 NR end-to-end (closes native step 6):** as Emily on 2 Acceptance Chase, preview marking
   PM24 not required ("deposit funded from the equity in the buyer's related sale") → wording must
   state the deposit rationale + gate-may-OPEN + recalc line → approve → execute → the response
   reports the observed reminder/chase delta; read back PM24 not_required with the reason; the
   decision carries the approvalRef.
2. **Reinstate (closes F6):** preview reversing the not-required PM9 on 2 Acceptance Chase → preview
   must read as REQUIRED AGAIN naming PM10 → approve → execute → read back PM9+PM10 outstanding
   again, NR attribution cleared, prior decisions preserved in the append-only history (PM9 AND PM10
   reinstatement decisions both carrying the approvalRef — F4 closure in the same step).
3. **Approval-status wording (closes the F2 presentation item):** check_approval_status on the step-1
   consumed approval → `executed`; on a fresh unexecuted preview → the wording names the generic
   execute-tool family.

The already-incomplete-partner undo (F3) and the approval reuse/ABA/cross-grant matrix (F2) are
machine-verified in the harness replicating the native case exactly; native repetition is optional.


---

## 12. Final deposit decision (founder, 2026-12-13) — implementation + verification

**Decision (recorded in doc 50 D-7):** PM24 is ALWAYS NR-eligible (professional judgment; no
hard-coded purchase-method/chain/funding restriction); a MEANINGFUL reason is MANDATORY server-side.

**Implementation:**
- `markNotRequiredWithCascade` (shared canonical service) now refuses missing/empty/whitespace-only
  reasons (`NOT_REQUIRED_REASON_REQUIRED`) BEFORE any read or write — one enforcement point covering
  the ordinary application, the API route and MCP. The ordinary UI already required a trimmed reason
  client-side for PM24 (inline "Reason *" input, confirm disabled until non-empty; PM9 uses its canned
  confirmation; the API route already validated) — so NO UI change was needed; the correction closes
  the server-side gap with the existing reason-entry interface reused as-is.
- MCP `preview_set_not_required` + `set_not_required`: whitespace-only reasons refused before any
  approval is minted/consumed, with ask-the-user wording ("never invent a reason"); the schema
  instructs the model that the reason must be the USER'S. The reason was already bound in the approval
  payloadHash, shown in the preview + approval display rows, threaded onto the decision (approvalRef +
  reason) and written to the audit note — unchanged.
- No other milestone's eligibility, dependencies or cascade behaviour touched (founder-confirmed
  correct as-is).

**Focused verification (parity suite section 7, disposable embedded DB) — ALL PASS:**
empty + whitespace reasons refused server-side; PM24 NR executes on a MORTGAGE purchase with a valid
user reason (no method restriction); the reason preserved on the milestone row, the evidence-position
decision AND the audit note; PM24 subsequently REINSTATED via the canonical reversal with the original
NR decision + reason remaining in the append-only history; VM4 still refused with a valid reason
(allow-list untouched). Plus the full sections 1–6 re-run green (UI parity, F2a–e machinery, F3
no-duplicate, F4 both-decisions-carry-ref, F6 reinstate).


---

## 13. Final native re-acceptance evidence (2026-12-13, staging `salesprogressor-eaqh7c1k2` / `37a97bd7`)

All three §11 steps EXECUTED natively with human approval and read-back, on 2 Acceptance Chase.

### 13.1 Deposit — PM24 (approval `d3c0d850-4037-4639-ac3e-2697db740780`)
- PM24 marked not required after explicit human approval. Exact user reason — *"The buyer is selling
  their current home and their deposit is funded entirely through equity from that related sale, so no
  separate deposit transfer is required."* — preserved verbatim in the EvidencePositionDecision AND
  the activity log; the decision linked to the approval; approval status became `executed`.
- Observed recalculation: active reminders 5 → 5; pending chases 5 → 5. All other milestones and the
  observed billing records unchanged.
- **D-7 remains authoritative:** PM24 always eligible (existing permissions + applicable milestone
  state only; NO purchase-method or chain conditions), mandatory meaningful user reason.
- Mandatory-reason REJECTION and PM24 REINSTATEMENT were verified through the automated suite only —
  not independently through native execution.

### 13.2 Survey reinstatement — PM9/PM10 (approval `3964c35c-915c-48b8-901b-256346c57d02`)
- PM9 reinstated `not_required` → `available`; PM10 automatically reinstated `not_required` →
  `locked`, correctly respecting its dependency on PM9. Both ORIGINAL not-required decisions preserved;
  both NEW reversal decisions carry the originating approvalRef; manual-primary vs automated-cascade
  attribution preserved. PM24 + unrelated milestones unchanged. Approval became `executed`.

### 13.3 Fresh survey not-required cascade (approval `510cb928-2f5c-4896-90d9-aaeea85d7c6d`)
- PM9 marked not required (attributed manually to Emily Chen); PM10 automatically cascaded (attributed
  to the automated cascade); BOTH new decisions carry the same originating approvalRef; the exact user
  reason preserved in the decision history; all previous decisions retained. PM24 + unrelated
  milestones unchanged; active reminders 5 → 5, pending chases 5 → 5.
- The corrected generic `check_approval_status` wording verified BEFORE execution; the `executed`
  status correctly reported afterwards.
- **Founder confirmation:** PM9 and PM10 must continue to cascade together per the existing canonical
  application logic (unchanged).

## 14. Full Batch 4A requirement reconciliation (plan → implementation → acceptance)

Levels: **N-EXEC** native execution + read-back · **N-PREV** native preview-only · **AUTO** automated
database-backed (embedded disposable DB) · **PARITY** runtime ordinary-app service parity ·
**BROWSER** browser-level · **OUTSTANDING/DEFERRED**. Automated verification is never described as
native; native no-mutation results are distinguished from the automated consumed/stale/ABA proofs.

| Requirement | Verification level(s) |
|---|---|
| reverse_milestone — un-complete a completed step | **N-EXEC** (VM7, original step 1) + AUTO + PARITY |
| reverse_milestone — reinstate a not-required step (F6) | **N-EXEC** (PM9→available + PM10→locked, §13.2) + AUTO (§5 incl. attribution clearing); PM24 reinstatement AUTO only |
| undo_milestone — cascade mode | **N-EXEC** (PM7 cascade, original step 3) + AUTO |
| undo_milestone — target_only mode | **N-PREV** (approved, never executed natively) + **AUTO execution-verified** (downstream stays complete, flagged out-of-order). NOT native-execution-verified |
| set_not_required — PM9 (+PM10 cascade) | **N-EXEC ×2** (original step 7; fresh §13.3 with both decisions carrying the approvalRef) + AUTO |
| set_not_required — PM24 (D-7) | **N-EXEC** (§13.1) + AUTO (mortgage-method eligibility; reason preservation on row/decision/note) |
| Mandatory meaningful reason (D-7, server-side shared service) | **AUTO** (empty + whitespace refused; valid passes). Native: the valid-reason path executed; the REJECTION path not natively exercised |
| Bound, single-use, connection-bound approvals | **N-EXEC** (three approvals consumed exactly once, `executed` read back) + AUTO machinery (unapproved/replay/stale/cross-grant/unknown-ref) |
| Replay / consumed-approval reuse | Native showed **no-mutation** (tool-layer "already incomplete" refusals — step 2/3); the CONSUMED-approval distinction (replay no-op after re-confirm) is **AUTO** (F2b) |
| ABA / stale-state (complete→incomplete→complete) | **AUTO** (F2c — refused stale, milestone untouched; approved-row-remains proven presentation-only). Native evidence was no-mutation only |
| Cross-connection grant binding | **AUTO** (F2d). Cross-TENANT refusal: **N-EXEC** (original step 4) |
| Compound stateVersion (partner + cascade-set drift) | **AUTO** (bound in all three pairs; drift refusal via the same consumeApprovalOnTx path proven in F2c) |
| D-6 evidence-infrastructure fail-closed | Code-level + **AUTO** guard path (pre-mutation `decisionsActive` in guardAndConsume); env-level kill-switch flip not exercised natively (staging infra verified PRESENT — 36+ rows) |
| Append-only history + attribution (manual vs automated, approvalRef on primary AND cascade) | **N-EXEC** (§13.2/§13.3) + AUTO (F4; F3 no-duplicate replication) |
| Duplicate-reversal suppression (F3) | **AUTO** (exact native-case replication: no new decision for the already-incomplete partner, one note). The native occurrence predated the fix; not re-run natively (accepted) |
| Reminder/chase recalculation disclosure + observed delta (F5) | **N-EXEC** (5→5 deltas reported in §13.1/§13.3) + unit tests for the disclosure line |
| Exchange-gate OPEN/re-lock consequences | **Partially AUTO**: gate lock/unlock helpers execute inside every reversal/NR in the parity suite WITHOUT explicit gate-state assertions; disclosure wording unit-tested. Not exercised natively (non-financial fixtures). **DEFERRED: explicit gate-state assertions → fold into 4B** (whose core subject is the exchange gate) |
| Financial reversal (exchange un-stamp / CreditNote / £5-at-add untouched) | **Partially AUTO**: `handleExchangeReversal` executed during the embedded VM19 reversal (F3 fixture) without error, but WITHOUT explicit billing-state/CreditNote assertions; disclosure wording unit-tested. Not exercised natively. **DEFERRED → 4B native + automated billing assertions** (4B is the financial batch) |
| Tenant isolation / existing permissions (no elevation) | **N-EXEC** (step 4) + AUTO (bridge scopeOwnershipWhere re-check) + design (ownership parity, D-1) |
| Atomic approval consume + core mutation | **AUTO** (co-commit in one tx; NR multi-tx fix) + N-EXEC outcomes consistent |
| Both-carrier consequence disclosure | **N-EXEC** for the consequence text + approval display; **LIMITATION** — the raw MCP preview payload's reason field was not independently verified (see §15) |
| Ordinary-app regression for the three flows | **PARITY** (44/44 runtime service-parity checks, UI path argument-identical). **NOT browser-level** — browser coverage remains outstanding (inherited debt vehicle) |
| Communication safeguards | AUTO/ENV (staging interception structural; no external sends in 4A tools beyond cancellations) |

**No original Batch 4A acceptance requirement is unaccounted for.** The two deferred items (explicit
exchange-gate state assertions; financial-reversal billing assertions) transfer to Batch 4B, whose
scope is exactly those subsystems — recorded as carried requirements, not waived.

## 15. Accepted non-blocking limitations (Batch 4A closure)

1. **Milestone read-back shows a generic "Marked not required"** rather than the exact reason, although
   the exact reason IS preserved in the decision history and activity log. Presentation-level; address
   in a reads pass.
2. **The raw MCP preview payload does not explicitly include the submitted reason** (it appears in the
   consequence text + approval display rows). Both carriers were NOT independently verified for this
   specific field; do not claim otherwise. Additive payload field recommended in a later pass.
3. **Native Claude referenced outdated PM24 eligibility guidance** during re-acceptance. The DEPLOYED
   server behaviour and tool descriptions are confirmed corrected (`37a97bd7` served by `eaqh7c1k2`);
   the stale guidance is attributed to client-side caching of tool descriptions/conversation context —
   distinguish cached-client wording from deployed server behaviour. Reconnect/refresh clears it.
4. **Reinstatement execution does not report observed reminder/chase counts** (only the NR execute
   does). Additive parity improvement for a later pass.
5. **The NR cascade records PM10's decision correctly but writes no separate PM10 activity note** —
   inherited canonical behaviour (one user action, one note); decisions carry the full trail.
6. **Reminder/chase execution reporting is aggregate counts, not item-level changes.** Honest but
   coarse; item-level reporting is a later enhancement.
7. **Exchange-gate + financial-reversal consequences: automated coverage is indirect** (helpers execute
   without explicit state assertions); not exercised natively on the non-financial fixtures. Carried
   into 4B as explicit requirements (§14).
8. **Browser-level regression coverage remains incomplete**; the 44/44 runtime service-parity evidence
   is NOT browser verification. Inherited debt vehicle (Phase-2 §8.5) unchanged.
9. Mandatory-reason rejection + PM24 reinstatement: automated-only verification (accepted).
10. Historical records preserved as-is: pre-correction decisions (e.g. the duplicate VM7 reversal from
    the original run, decisions without approvalRefs) are NOT retrospectively rewritten or populated.

## 16. Formal sign-off — Batch 4A

**Decision (founder, 2026-12-13): Batch 4A is functionally ACCEPTED and CLOSED, subject to the
limitations in §15.**

- **Implementation:** complete (slices 1–3 + F1–F7 correction batch + D-7 deposit decision).
- **Functional acceptance:** granted on the native evidence in §9 + §13 and the automated evidence in
  §4b/§10/§12 (44/44), with the verification-level distinctions in §14.
- **Batch 4A closure ≠ Phase 4 closure:** Batches 4B–4E are not started; the Phase-4 plan (doc 50)
  governs them unchanged.
- **Not a production-release authorisation:** all inherited Phase-2/3 limitations, security findings
  (SECURITY-FINDINGS.md), GDPR requirements, production-release gates and operational safeguards are
  preserved. **F-4A-1** (ManualTask/User.image grant regression) remains a SEPARATE finding owned by
  the FG to-do workstream.
- **Outstanding operational cleanup (recorded, NOT performed):** acc-p3 staging fixtures (now incl.
  the 2 Acceptance Chase PM9/PM10/PM24 acceptance states + their decisions — legitimate history, keep);
  Oscar Owner staging password (`password`, weak — rotate); executed approvals `d3c0d850…`,
  `3964c35c…`, `510cb928…` (terminal, no action) and the never-executed PM7 target-only approval
  (expired via TTL); `PROGRESSION_BUSINESSES_ENABLED` staging-scope flag (intentional);
  `scripts/phase4a-ui-parity-verify.ts` now meets its registered deletion criteria (delete after the
  closure push, or retain until Phase-4 end — founder's call); the isolated worktree
  `mcp/phase4-batch-4a` + scratchpad build dirs (remove after the final consolidation push).
- **Blockers to Batch 4B: none identified.** 4B's prerequisites per doc 50 — Batch 4A delivered (the
  reversal safety net now exists and is natively proven), the D-3 confirm_milestone cap specified, and
  the two §14 carried requirements (explicit gate-state + billing assertions) folded into 4B's
  acceptance criteria. 4B remains NOT authorised until the founder approves its start.
