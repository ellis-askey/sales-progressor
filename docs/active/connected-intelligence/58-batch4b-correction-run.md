# Phase 4 Batch 4B — bounded correction run (2026-12-23)

Implements the founder-approved bounded corrections from docs 55/56. Code + a focused verification; no
deployment, no production change, no acceptance re-run of already-passed tests. Independent GitHub review
precedes any deploy.

## Corrections implemented

### 1. F-4B-2 — automation-state read crash for non-agency scopes (genuine defect) — FIXED
`lib/mcp/repo/canonical-detail.ts` `canonicalAutomationState`: the nested **required** `agency` relation
in the restricted `findUnique` crashed ("required relation returned null") for business/internal scopes
where the Agency row is RLS-hidden (the same class as the fixed F-4B-1). Now selects the `agencyId`
scalar and reads the agency's `chaseEmailsEnabled`/`name` via a SEPARATE optional lookup on the SAME
restricted client (`tx.agency.findFirst`), folded into the existing `Promise.all` (no added latency).
Distinguishes **unavailable config** (`configVisible:false`, with a note) from a real **disabled**
setting; an unreadable agency flag is treated as NOT disabling (file + global pauses still apply; the
chase cron honours the agency flag on the privileged client). Tenant isolation and restricted-client
reads preserved — no privileged bridge, no agency-config leak.

### 2. completionDate semantics — RESOLVED (no code change; current behaviour is correct)
Confirmed against the canonical model: `completionDate` is the **completion date itself** — set manually
as the agreed date (`saveCompletionDateAction`), reconciled to the actual date at confirmation only when
it differs by >12h (`app/actions/milestones.ts:527`), and cleared only on **relist** (new buyer,
`transactions.ts:4121`). The confirmation STATE lives in the VM20/PM27 milestone + `status`, not in this
field. So reversing completion correctly **preserves** the agreed date (the file returns to
awaiting-completion with the date still agreed) — the founder's "agreed date → preserve" branch. No new
date model introduced.

### 3. Billing presentation — FIXED (`components/command/money/tabs/BillingAdjustmentsTab.tsx`)
- **2dp incl VAT (F-4B-P1):** the amounts used `formatGBP` (rounds to whole pounds → VAT showed as £8).
  Switched to the existing `formatGBPLong` (2dp) for every amount (fee, invoiced total, VAT, credit, feeLabel).
- **Requester name (F-4B-P2):** `requestedByUserId` is a plain String (no relation); added a small
  id→name lookup (`commandDb.user`) rendering the name, falling back to email then a short id.
- **Credited amount (F-4B-P3):** added a `resultCreditNoteId`→`amountPence` lookup; the credit now shows
  `credit £50.00 · ref abc12345` instead of the bare reference.
- **VAT wording:** consistent and model-accurate — the fee is gross VAT-inclusive; an invoiced charge
  shows `invoiced £50.00 incl £8.33 VAT`; otherwise `gross, incl VAT (VAT-registered)` / `no VAT (not registered)`.
- The agency-facing surface (`components/billing/BillingAdjustmentStatus.tsx`) already renders 2dp and
  exposes no DB id / credit reference — left unchanged.

### 4. MCP execution disclosures — FIXED
- **(a) Confirm the billing consequence at execute** (`lib/services/milestones.ts` `executeUndoMilestone`
  now returns a `billingAdjustment` summary; `lib/services/mcp-milestone-reverse.ts` threads it; the
  `undo_milestone` execute response in `lib/mcp/milestone-reverse-tools-canonical.ts` now states whether a
  request was created, its amount, and that it awaits TSP review — or, when no request is raised, why).
- **(b) Preserve the supplied reason in the append-only decision history**
  (`lib/services/milestones.ts`): the primary undo decision recorded a generic `reason: "undo"`; it now
  records the user's supplied reason (cascade rows append it to their provenance). The real reason is now
  on BOTH the `BillingAdjustmentRequest` AND the `EvidencePositionDecision`, alongside existing provenance
  (mechanism, actor, approvalRef).
- **(c) Accurate recipient/delivery/interception** (`lib/mcp/preview-disclosure.ts` +
  `lib/mcp/exchange-tools-canonical.ts`): the preview and the exchange/completion execute response no
  longer assert a definite "clients, agents and solicitors are notified"; they state that whichever
  notifications the file's settings trigger are raised (intercepted in non-production — never delivered),
  that who is notified depends on the file's configuration, and defer to the file's actual correspondence.

## Focused verification — `scripts/phase4-d8-verify.ts` (embedded Postgres, real canonical services)
Extended with §10 + §11 to exercise ACTUAL handlers + approval consumption, not only helpers. **All
sections PASS** ("ALL D-8 CORE CHECKS PASSED"); `tsc --noEmit` clean.
- §10 — `executeUndoMilestone` (the real reversal handler, UI path): refuses an exchange reversal with no
  reason (handler-level, pre-mutation); with a reason returns the billing summary (raised + £ amount +
  note), the raised request carries the reason, and the **VM19 `EvidencePositionDecision` carries the
  reason, not "undo"** (verifies correction 4b).
- §11 — `consumeApprovalOnTx` (the real approval-consumption guard): consumes once and marks executed
  (single-use); a re-consume is a replay no-op; a **payload-hash mismatch is refused** (approval binding);
  a **stateVersion change is refused as stale** (financial-position staleness).
- §9 (retained) — the indirect-cascade reason guard across the full reversed set + the billing fingerprint
  that changes when the financial position moves.

## Non-D-8 Batch 4B obligations — explicit reconciliation
Batch 4B = the four tools (`confirm_exchange`, `confirm_completion`, `reverse_milestone`, `undo_milestone`)
+ the reconciliation sweep that rides on exchange/completion. "Booking changes" and "file
status/relist/withdraw/resume" are LATER batches in the roadmap — **not** 4B obligations.

| Obligation (doc 52 §6 acceptance 1–8) | Status |
|---|---|
| 1 · Exchange + sweep + billing (band fee, non-first) | Executed natively for first-free (step 1) + external (step 4); the **band-fee** exchange + its post-invoice credit are covered economically by S3 (browser) + verify §4. A native-MCP band-fee re-run is optional (same economics). |
| 2 · D-3 approval-bypass cap | Executed natively (doc 52 §9 step 2). ✓ |
| 3 · First-outsourced-free | Executed natively + verify §2. ✓ |
| 4 · External progression ring-fence | Executed natively + F3 browser + verify §2. ✓ |
| 5 · Completion + auto-complete | Executed natively (step 5) + D-8.5 browser. ✓ |
| 6 · Reverse exchanged file post-invoice → CreditNote | **Accepted via S3 (browser)** + verify §4 (credits the actual issued line). ✓ |
| 7 · Stale / replay (ABA) | Verified at the real consumption guard — verify §11 (stale refused, replay no-op) + the compound stateVersion/fingerprint (§9). A native-MCP re-run is optional. |
| 8 · Cross-tenant refusal | Verified by the access-scope coverage tests + the scope-ownership guard in `guardAndConsume`; respond-to-info cross-agency refusal in verify §8. A native-MCP re-run is optional. |

**Chain scenarios:** the onward cascade on exchange + the neighbour-notification-held + the atomic
cancellation of queued chain exchange/completion emails on reverse are implemented
(`cancelQueuedEmailsForReversedMilestones`) and were exercised in step 1; no chain defect found. The
recipient-wording correction (4c) now states chain-neighbour notification honestly.
**Date scenarios:** exchange date set at confirm; `completionDate` semantics resolved above;
`rollToBusinessDay` governs predicted (not confirmed) dates. No outstanding date defect.
**Stale-state scenarios:** ABA stale-approval + evidence-decision fail-closed (D-6) are implemented and
verified (§11 + the `decisionsActive` fail-closed guard).

**D-1 — SETTLED (founder, 2026-12-23, independent review):** retain the existing canonical **file-level
ownership and permissions with mandatory human approval**; **no** blanket director/admin-only restriction
on the consequential MCP actions. The approval requirement (bound, single-use, connection-bound,
human-confirmed) plus `scopeOwnershipWhere` is the control. Not reopened.

## Strictly remaining to CLOSE Batch 4B (no scope expansion)
1. Independent GitHub review of this correction run, then deploy F-4B-2 + the presentation/disclosure
   corrections to staging (separate, explicitly-approved step).
2. On D-8 promotion: ship the `BillingAdjustmentRequest` partial-unique index to PRODUCTION via the
   migration (production uses `migrate deploy`); retain the DB-level constraint + all security/data-protection gates.
3. Optional (not correctness gaps): a native-MCP re-run of acceptance steps 6–8 if a native record is
   wanted beyond the browser + embedded-handler verification already in hand. NOTE the §11 approval tests
   use CONSTRUCTED payload/stateVersion values — they prove the consumption guard (binding + staleness),
   NOT the full live preview→execution binding; that end-to-end path is proven only by native acceptance.

D-1 is **settled** (above): no role gate; ownership + mandatory approval stand. Not a closure blocker.

## Review follow-up corrections (independent review of 13b490d0 → this commit)
1. **Permission-aware execution disclosure (finding 1).** The undo/reverse execute responses now derive the
   billing disclosure on the CALLER's restricted client (`billingDisclosureForScope`): a scope that cannot
   read the agency's fee (external-progression / business) is told a request was raised and awaits TSP
   review but gets **no confidential figure and no request id**; an agency-authorised scope gets both. The
   canonical financial transaction is unchanged (the request + amount are still computed correctly on the
   privileged executor) — only the RESPONSE is scoped, mirroring the preview policy.
2. **Parity on `reverse_milestone` (finding 2).** `reverseMilestoneWithCascade` now returns the same
   billing summary; `executeReverseMilestoneWithApproval` threads it; the `reverse_milestone` execute
   response discloses it permission-aware, identical to `undo_milestone`. The supplied reversal reason was
   already preserved in this path's `EvidencePositionDecision` (`milestones.ts:2401`); confirmed.
3. **Delivery-mode accuracy (finding 3).** The reconciliation/exchange disclosures no longer categorically
   claim "intercepted, never delivered": the preview states delivery follows the platform's delivery mode
   (intercepted outside production), and the exchange/completion execute response reads the ACTUAL
   `getMcpDeliveryMode()` ("delivered per the platform setting" vs "intercepted (held, not sent)"). Neither
   promises the response returns the actual messages/reminders — they point to the file's correspondence.
4. **D-1 settled (finding 4)** — recorded above; docs updated; not reopened.
5. **Test-scope honesty (finding 5)** — §11's constructed-binding caveat added here and in the script.
6. **Focused permission verification (finding 6).** `phase4-d8-verify.ts` §12 proves the exact policy:
   agency-visible scope discloses the £ figure; a scope that cannot read the Agency row gets
   `willRaiseRequest=true` but `amountKnown=false`, a figure-free note, and a `1:0:0` binding fingerprint
   (no figure leaked via the approval binding).

Retained for the record (NOT reopened): the F3 £5-at-add positive-verification fixture gap (structural
ring-fence proven; no rebuild); the Prisma two-worktree flip-flop + gitleaks shared-history false
positives (infra hygiene, owned elsewhere).

## Staging integration + focused native acceptance pass (2026-12-23)

**Integrated + deployed to staging.** `mcp/phase4-batch-4b` (`6d8ba5dd`) merged into `staging` as merge
commit **`41dd5e7d`** (git-triggered; no conflicts, 0 file overlap with the 91 concurrent commits, all TS
deps stable, merged Prisma schema validated). Build went Ready; stable staging URL aliased to it. Verified:
health serves `commitSha 41dd5e7d`; `BillingAdjustmentRequest` table + `BillingAdjustmentStatus` enum +
the `BillingAdjustmentRequest_open_per_charge_uq` partial-unique all present; the 7 existing acceptance
fixtures preserved; concurrent development preserved (merge commit, both parents).

**Focused native acceptance pass — fixtures prepared (do NOT repeat the passed financial lifecycle):**
- **N1 (F-4B-2):** business-scope owner **`d8-ext-owner@d8extco.staging` / `password`** (external
  progression business D8 External Co, `agencyId` null; business + user MCP-enabled). Tool:
  **`get_automation_state`** on `cmxzza7a9009swco0hyq3qcnu` (F3, 3 External Esplanade). Expected: the call
  SUCCEEDS (previously crashed "required relation returned null") and reports the agency chase setting as
  NOT VISIBLE in this scope — no crash, no leaked agency value.
- **N2 (disclosures + approval safeguards):** fresh exchanged flat-£50 sale **`cmy05tb8q0004ovfe7snywlc7`**
  (6 Native Way, D8 Fifty), reversible by **`d8-director@d8fifty.staging` / `password`** (MCP-enabled).
  Verifies: the permission-aware execute billing line (agency scope sees the £50 figure + "awaiting TSP
  review"); the supplied reason in the decision history (not "undo"); accurate delivery-mode wording; and
  the LIVE preview→execute approval binding — stale refusal + single-use replay (the native gap §11's
  constructed-binding tests did not cover).

## D-8.5 preview-guard fix: staging deploy + final native sequence (2026-12-23, founder-authorised)

Supersedes the deploy position above: the merge `41dd5e7d` predated the D-8.5 preview-mint fix. Commit
**`51092ef8`** (completion safeguard enforced in BOTH MCP reversal previews *before* minting) + its doc
`95f5d05c` were integrated onto `staging` as merge **`d14d8ae6`** (plumbing `commit-tree`; parents staging
`59ecef58` + feature `51092ef8`; `merge-tree` 0 conflicts; the 2 new feature commits only; 4-file delta,
byte-identical to the feature for those files; **0 overlap** with the 112 concurrent staging commits).
Pushed fast-forward; git-triggered build `o6crm7f9e` → Ready → stable staging URL aliased.

**Verified on staging:** `/api/healthz` → `commitSha=d14d8ae661f0adff4c2a37a352f4b9da090542a8`;
`BillingAdjustmentRequest` table + both enums + all 7 D-8 columns present; partial-unique
`BillingAdjustmentRequest_open_per_charge_uq` present; 6 Native Way (`cmy05tb8q0004ovfe7snywlc7`) in the
correct starting state (completed; exchanged + billed flat-£50; VM19/PM26/VM20/PM27 complete; 0 adjustment
requests; erroneous approval `2a80c911` proposed + expired, never executed). Concurrent work + all fixtures
preserved. No production promotion (the partial-unique production migration remains the D-8 release gate).

**Final four-check native sequence — one fixture, no repeats** (login `d8-director@d8fifty.staging` /
`password`, the Test-A MCP connection; **supply the SAME reason at preview and execute** — reason ∈ payload
hash). The authoritative step-by-step with exact tool calls + expected results is recorded against the
merge in the correction run; summary:
1. **Exchange-reversal preview REFUSED while completion confirmed** — `preview_undo_milestone`/
   `preview_reverse_milestone` on VM19 in target_only AND cascade → refused, no approval minted (the fix).
2. **Reverse COMPLETION via approved MCP action** — preview+approve+`undo_milestone` VM20 (partner PM27) →
   un-completed; no billing request; `completionDate` preserved (null here — nothing agreed to preserve).
3. **Single-use + superseded-approval** — replay the executed approval → "already used (replay)"; the old
   `2a80c911` cannot execute (expired/superseded; execution guard would throw `REVERSE_COMPLETION_FIRST`).
4. **Reverse EXCHANGE via approved MCP action** — preview+approve+`undo_milestone` VM19 with a reason →
   un-completed; exactly one pending **£50.00** credit request raised (permission-aware disclosure, 2dp,
   VAT-inclusive, requester by name); the **supplied reason** (not "undo") in the append-only history.
