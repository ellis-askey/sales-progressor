# Phase 4 Batch 4B — consolidated findings & closure plan (2026-12-23)

Report only. No corrections implemented here (per instruction). Compiled from docs 52 (Batch 4B report),
54 (fixtures/sequence), 55 (acceptance evidence), SECURITY-FINDINGS, and the D-8 acceptance runs
(S1/S2 flat-£50 UI+MCP, S3 issued-invoice credit, F2 legacy, F3 external, F4 first-free, D-8.5
completion-before-exchange). Classified by kind so closure scope is unambiguous.

## What is PROVEN (do not re-test)
- **D-8 exchange-reversal lifecycle** end-to-end through UI **and** native MCP: reverse → raise → review →
  info-request → respond → approve/decline, with identical financial semantics (S1 UI, S2 MCP).
- **D-8.1** approve-then-reconfirm re-charges on a fresh episode; **D-8.2** reconfirm auto-withdraws an
  open request (no re-charge); **D-8.3** £0-net raises nothing; **D-8.5** completion-before-exchange guard.
- **Issued-invoice credit (S3):** approval credits the ACTUAL frozen issued line (£50.00 incl £8.33 VAT),
  issued invoice immutable, obligation released, no Stripe/cash/duplicate.
- **Billing models:** F2 legacy raises the legacy fee (£75); F4 first-free and F3 external raise nothing
  (ring-fence / £0 net). All agency-scoped, episode-bound.
- **Batch 4B MCP tools** (exchange, completion, reconciliation sweep, D-3 approval-bypass cap): natively
  executed (doc 52 §9 steps 1–5). **F-4B-1** (billing-preview crash for non-agency scopes) corrected,
  deployed and proven native — **recommend CLOSED**.

---

## A. Genuine implementation defects (code fix required before closure)
- **F-4B-2 — automation-state read crashes for non-agency scopes.** `canonicalAutomationState`
  (`lib/mcp/repo/canonical-detail.ts:522`) selects the nested **required** `agency` relation; under a
  business/internal scope the agency row is RLS-hidden → Prisma "required relation returned null" → the
  automation-state lookup throws. Same root pattern as the (fixed) F-4B-1. Fix shape: read
  `agency.chaseEmailsEnabled`/`name` via a SEPARATE optional scoped lookup (tolerate null; treat the
  agency chase flag as not-visible, file-level + global pause still apply). The result mapping already
  reads it optionally. **The last remaining crash of this class.** **STRICTLY REQUIRED to close 4B.**

## B. Presentation / disclosure corrections (wording/display; no data, billing or safeguard impact)
- **F-4B-P1 — VAT shown as whole pounds** (£8, not £8.33) on the reversal/adjustment surface. Stored
  `vatPence=833` is correct; display rounds. Tie to VAT-disclosure consistency below.
- **F-4B-P2 — Requester shown as a database ID**, not the person's name (Command Centre + agency surfaces).
- **F-4B-P3 — Credit-note reference shown without the credited amount** (£50.00).
- **MCP execution-response disclosure gaps:** (a) `undo_milestone` success response does not confirm that a
  £X `BillingAdjustmentRequest` was created and is awaiting TSP review (the PREVIEW does; execute should
  too); (b) the reversal `EvidencePositionDecision` records a generic `undo`/`manual` basis rather than
  the user's supplied reason (real reason is on the request, not the decision log).
- **Batch-4B reporting wording (doc 52 §9):** recipient over-statement ("clients, agents and solicitors
  are notified" over-states the actual fan-out); "held, never sent" interception wording not mirrored by a
  correspondence row status. Candidate wording pass; no data/safeguard issue.
- **VAT disclosure consistency:** make the reversal disclosure + adjustment/credit surfaces state VAT
  consistently (the fee is VAT-inclusive; show the ex-VAT + VAT split where the agency is VAT-registered;
  credit is the gross total). Supersedes/absorbs P1.

## C. Unverified behaviour (needs confirmation; NOT confirmed defects)
- **`completionDate` not cleared on completion reversal (D-8.5).** Likely correct — the AGREED completion
  date persists when the completion milestone is un-confirmed (file returns to awaiting-completion); not a
  financial field. The acceptance fixture set `completionDate` directly, so this run can't fully isolate
  reversal behaviour from the fixture. Confirm the intended semantics.
- **Dark-mode + blank-reason reversal-modal browser checks** — never performed (light mode + server-side
  blank-reason enforcement verified; the modal's dark rendering and client-side blank-reason UX unseen).
- **Review-gap checks verified at HANDLER/unit level only, not native acceptance:** the indirect-cascade
  reason guard, the approval `stateVersion` billing-position binding, and stale-approval refusal are
  covered by `scripts/phase4-d8-verify.ts` §9 + the preview-disclosure unit tests (36/36) and were
  independently GitHub-reviewed, but have NOT been exercised through a native MCP / browser acceptance on
  staging. Decide whether handler-level verification is sufficient for closure or a native pass is required.

## D. Acceptance-fixture gaps (fixture artifacts, not product defects)
- **F3 external £5-at-add positive verification gap.** `businessPerSaleChargedAt` is null because the
  fixture attached `progressionBusinessId` AFTER `createTransaction` (to avoid the external card-gate), so
  the add-time £5 was never stamped. The agency ring-fence (no agency charge/request/credit on reversal)
  IS proven; and exchange reversal structurally cannot touch `businessPerSaleChargedAt`
  (`reverseExchangeOperational` clears only `exchangedAt`; `maybeStampExchange` writes it only for migrated
  files). A positive "£5 retained" demonstration would need F3 rebuilt with `progressionBusinessId` at
  creation. Optional.

## E. Unrelated technical debt / infra (not Batch-4B-blocking)
- **Shared Prisma-client flip-flop** across the two active worktrees: a concurrent session regenerated the
  shared client without the `BillingAdjustmentRequest` delegate. Staging DB is unaffected (all tables
  present); raw-SQL reads used where needed. Multi-worktree workflow hygiene, not a product issue.
- **Gitleaks shared-history false positives** (localStorage `*DevCtl.pos.v1` keys + `*-dummy-secret-*`
  placeholders from the Enquiries/Clients/verify-harness commits) block all pushes until allowlisted;
  locally allowlisted to unblock. Durable `.gitleaksignore` entries are owned by those workstreams.
- **Temp-worktree purge recovery** (1,441 files + node_modules purged during a pause) — environmental;
  recovered from HEAD + junction. No evidence loss.

## F. Deployment safeguard hardening (status)
- **Shipped + proven** (staging `b6d68c61`): `--accept-data-loss` removed from the staging push; raw-SQL
  constraints re-applied after every push; explicit post-sync schema verification fails the build on a
  missing table/index; `--archive=tgz` on the staging deploy.
- **Outstanding:** confirm the `BillingAdjustmentRequest` partial-unique index ships to PRODUCTION via the
  migration file on D-8 promotion (production uses `migrate deploy`; staging re-applies via raw SQL) — so
  the DB-level one-open-per-episode guard is present in prod, not only staging.

## Original Batch 4B obligations outside D-8 (status)
- Four MCP tools + D-3 cap: natively accepted (doc 52 §9). Reconciliation sweep + completion: accepted.
- The post-invoice CreditNote path is now ALSO accepted via S3 (browser, agency file). The native-MCP
  step-6 band-fee variant on an agency file (doc 52 §13) was staged but not separately re-accepted —
  economically equivalent to S3; decide if a native re-run is needed or S3 suffices.

---

## Proposed closure plan — strictly required to close Batch 4B
1. **Fix F-4B-2** (A) — the one remaining implementation defect; same permission-aware pattern as F-4B-1.
2. **Confirm `completionDate` semantics** (C) — quick decision; correct the clear-on-reversal behaviour
   only if the intended semantics differ from "agreed date persists".
3. **Ship the partial-unique to production** via the migration on D-8 promotion (F).
4. **Decide the presentation scope** (B): these are user-facing on a financial surface but are not data or
   safeguard issues. Minimum-to-close is a judgement call — recommend fixing **P1/VAT-consistency, P2
   (requester name), and the MCP execute-response adjustment confirmation** (they materially affect a
   reviewer's understanding of a charge), and deferring the rest to a polish pass.
5. **Decide native-acceptance scope** (C): accept the handler-level verification of indirect-cascade /
   approval-binding / stale-approval as sufficient, OR schedule one focused native pass. No re-running of
   already-passed acceptance tests either way.

**Explicitly NOT required for closure / out of scope:** rebuilding F3 for the £5 positive check (D);
the Prisma/gitleaks/worktree infra items (E); the reporting-wording polish beyond the above (B); any new
feature work. Do not expand scope or repeat successful acceptance tests.

See `57-chatgpt-mcp-compatibility.md` for the separately-recorded future workstream (not started).
