# Phase 4 — discovery & implementation plan: complex & consequential actions

**Status 2026-12-06: discovery + planning only; direction APPROVED with decisions D-1/D-3/D-4/D-6 and the three clarifications resolved (see §9 — the authoritative decision record). Implementation is still NOT authorised** — nothing ships until the founder approves the batch plan and the one remaining founder question (the four relist columns, §9 D-4). No application code, schema, permission/RLS, test execution, deployment or production change was made producing this document — it is a read-only code investigation. Phases 0–3 are functionally closed subject to their documented limitations (docs 34/39/48/49); those limitations and all production-release gates are preserved, not reopened.

> **Read §9 first** — it records the founder's approved architectural decisions and the clarification outcomes (billing is defect-free; no booking vulnerability; evidence infra present but fail-open today; a genuine latent relist leak found). Where §9 differs from the original §8 "decisions needed", §9 governs.

> Numbering: doc-29 Part 8 (Phase 4 = *Complex & consequential actions*). Mirrors the governance of the Phase 2/3 plans (docs 41/45).

Class key (doc 29 Part 5): **A** human-only, never exposed · **B** deferred (safeguards absent) · **C** approval-gated (bound, single-use, connection-bound, server-revalidated) · **D** explicit-instruction internal (audited, no token). **Every Phase-4 write is Class C** — none is safe as class D.

---

## 0. Dominant reality (what Phase 4 actually is)

Phase 4 does **not** introduce new business logic. Every capability already exists and runs daily through the ordinary app; Phase 4 exposes the *same canonical services* behind a consequence preview + bound approval, exactly as Phase 3 did. Three structural facts shape the whole plan:

1. **One confirm/mutation spine.** Milestone confirm/reverse/undo/NR/exchange/completion/reconciliation all funnel through `completeMilestone`/`confirmMilestoneCore` (`lib/services/milestones.ts:1311`/`:1271`) and the authority writer `applyMilestoneTransition` (`lib/services/milestone-transition.ts:165`). `completeMilestone` **already has `skipSystemSideEffects` built for the MCP restricted-transaction path** and is already driven by Phase-2/3 MCP tools — it is the extraction template, not new ground.
2. **History is append-only.** Every authority change appends one `EvidencePositionDecision` row (`lib/mcp/repo/evidence-decisions.ts:171`); there is **no mutable "current" flag and history is never erased**. A reversal is a *new* decision at a higher seq on the same `positionKey`, carrying `prevDecisionId` + reason. This is the single strongest safeguard in the system and the reason Phase 4 reversals can be exposed at all.
3. **Extract-service-from-action, never re-implement.** The consequential logic lives partly in services (already injectable) and partly in `requireSession`-bound server actions. Where it is action-bound, Phase 4 does a behaviour-preserving extraction to a `(actor, input, { tx, approval, skipSystemSideEffects })` shape — the exact pattern Phase 3 used for `createSaleFlow` — and both the UI action and the MCP bridge call the one service. No parallel MCP logic (Law 7).

---

## 1. Authoritative scope + reconciliation

Roadmap Phase-4 scope, verbatim (`29-mcp-capability-roadmap.md:367`): *"Milestone reverse/undo/not-required; exchange-reconciliation sweep; booking changes; exchange + completion confirmation beyond the plain milestone path; file status / relist / withdraw / resume — each behind a consequence preview (reuse `getAddressConsequencesAction`/`getUndoImpact`/`getExchangeReconciliationList` patterns) and a bound approval. (doc 28 WS-E; Part-5 class B promoted here with safeguards)."*

The founder's list reconciles 1:1 with the roadmap. Mapping + the capabilities confirmed in code:

| # | Capability (founder list) | Roadmap term | Verified entry points |
|---|---|---|---|
| 1 | Milestone reversal / undo / not-required | milestone reverse/undo/not-required | `reverseMilestoneWithCascade`, `executeUndoMilestone` (+ `getUndoImpact`), `markNotRequiredWithCascade` |
| 2 | Exchange reconciliation | exchange-reconciliation sweep | `getExchangeReconciliationList` / `confirmExchangeReconciliationAction` |
| 3 | Booking changes | booking changes | PM6 (valuation) / PM9 (survey) confirm + reschedule + provisional-release |
| 4 | Exchange & completion confirm beyond ordinary | exchange + completion confirmation | VM18/PM25 gate, VM19/PM26 exchange event (+ billing), VM20/PM27 completion (+ auto-complete) |
| 5 | File status / withdrawal / resumption | file status / withdraw / resume | `changeStatusAction` (hold/withdraw/completed/resume) |
| 6 | Relisting / buyer-round transitions | relist | `relistTransactionImpl` (relist execution was explicitly deferred from Phase-3 Batch 3E) |

### Omissions, overlaps and ambiguities to resolve before building

- **O1 — "Booking" is PM6/PM9 appointments, not a separate entity.** There is **no generic `bookingDate`/`rescheduleBooking`**. A booking is the survey (PM9) / lender-valuation (PM6) `MilestoneCompletion` + `eventDate` + `awaitingBookingConfirmation`/`keyCollectionRequired` flags + surveyor/valuer fields. "Booking changes" = confirm a booking, reschedule its date (`app/actions/milestones.ts:700`, PM6/PM9 only, the only `rescheduled:true` call site), and confirm/release a buyer-logged *provisional* booking (`confirmProvisionalBookingAction`). The **exchange-day overlay** (`lib/services/exchange-day.ts`) is a separate timestamp-derived client-authority construct, **not** a milestone — see D-EXCLUDE.
- **O2 — "Exchange reconciliation" has two meanings; Phase 4 is only one.** (a) the **exchange/completion sweep** (`getExchangeReconciliationList` → bulk-complete outstanding steps `reconciledAtExchange:true` when confirming VM19/PM26) — this is the Phase-4 capability; (b) the **nightly self-heal** (`reconcileMilestoneStates`, a `CRON_SECRET` cron that flips `locked→available`) — this is infrastructure, **not** an MCP action, and is out of scope.
- **O3 — Overlap with Phase 2's `confirm_milestone`.** Plain milestone confirmation already ships (Phase 2). The "beyond ordinary" Phase-4 surface is specifically: the exchange **gate chokepoint** (`EXCHANGE_GATE_LOCKED`), the **reconciliation sweep**, the **billing stamp** (§2.4) and **chain/onward cascade** that ride on VM19/PM26 + VM20/PM27, and the **reversal** path. **Decision D-3:** confirm whether Phase-2 `confirm_milestone` is (or should be) capped to exclude VM18/VM19/VM20/PM25/PM26/PM27 so that exchange/completion confirmation is reached *only* through the Phase-4 preview (which discloses billing + cascade). If Phase-2 already lets these through without the Phase-4 disclosures, that is a gap to close in 4B.
- **O4 — Service-type switch** (class B, billing-relevant, in Part-5 class B but *not* in the Phase-4 Part-8 line) is **explicitly excluded** from Phase 4 (§8).
- **O5 — No role gate exists today.** All six capabilities gate on ownership only (`scopeOwnershipWhere`), **not** on director/admin. **Decision D-1** (§8): whether the most consequential MCP actions (withdraw, relist, exchange/completion confirm, milestone reversal) should additionally require director/admin given MCP is a remote agent.

---

## 2. Current application behaviour (code-verified)

For each capability: who / preconditions / records / milestone & dependency / reminder-task-chase-checkpoint / chain / comms / portal / billing-referral-reporting / history & audit / existing reversal-recovery. Verified = read in code; assumptions are flagged.

### 2.1 Milestone reversal / undo / not-required
- **Who.** Ownership only (`scopeOwnershipWhere`), **no role gate** — any agency role incl. `viewer`, assigned SP, admin/superadmin. UI undo/NR buttons render unconditionally (`MilestoneRow.tsx:807`, `:636`). *(Flag → D-1.)*
- **Preconditions.** Reverse/undo: row must exist. **NR is server-allow-listed** — `markNotRequiredWithCascade` (`milestones.ts:2736`) hard-codes `NR_MANUAL_ALLOWED_BASE = {PM9, PM24}` + `{PM8}` on cash only, throwing `NOT_REQUIRED_NOT_ALLOWED` otherwise (explicitly to stop NR-ing an exchange blocker). The UI mirrors it; the service is the real gate. (Seed enum vs spec disagree on PM8/PM24 — deliberately unreconciled.)
- **Records.** No rows deleted. Reverse/undo UPDATE the `MilestoneCompletion` (clear `completedAt/By/summaryText/reconciled*/notRequired*` etc.); NR sets `state:"not_required"` + `notRequiredReason/By/At`. The MilestoneCompletion row's own completion metadata (who/when/summary) is lost on reverse (not restored by re-confirm) — but the **decision log keeps the full history**.
- **Milestone & dependency.** Bilateral pairs (VM19↔PM26, VM20↔PM27) reverse both sides; downstream completed set re-locks (cascade) or is flagged `outOfOrderCompletion` (target-only); `maybeLockExchangeGate` re-locks VM18/PM25 if a blocker was undone; NR calls `maybeUnlockExchangeGate` + unlocks direct dependents.
- **Reminder/task/chase/checkpoint.** Reverse/undo cancel active `ReminderLog` (targeting/anchoring reversed codes), pending `ChaseTask`→cancelled, `ClientChaseState`→cancelled; enquiry trackers reopen/close with history preserved; action layer re-runs a FULL `evaluateTransactionReminders` (deliberately un-narrowed for reversals) + `refreshExpectedExchangeDate`.
- **Chain.** No direct neighbour writes; `cancelQueuedEmailsForReversedMilestones` tears up queued chain exchange/completion emails before they send.
- **Comms.** **No client/solicitor email fires on reverse/NR/undo** — the opposite: queued-but-unsent portal confirms, completion packs, chain exchange/completion and celebration emails are atomically cancelled. Internal audit note written each time. PM9 undo reopens `QuoteRequest` rows.
- **Portal.** NR'd steps vanish from the bar + portal; reversed steps revert to pending. No portal email either way.
- **Billing/referral.** `handleExchangeReversal` (`lib/services/billing-reversal.ts`) un-stamps exchange / issues a `CreditNote` when VM19/PM26 is reversed (bilateral-safe no-op on the second call); `unflipReferralEarnedForMilestone` un-earns PM5 broker / VM20·PM27 solicitor commission but **never touches a `received` fee**. *(Agent-2 flagged "no auto un-stamp"; Agent-1 verified `handleExchangeReversal` does it — 4B acceptance must verify this explicitly.)*
- **History & audit — KEY.** Every reverse/NR/undo appends one `EvidencePositionDecision` (manual → `mechanism:"manual", actorUserId=user, reason:"undo"`; cascade → `automated`, `actorUserId:null`, carrying the triggering user). `milestoneConfirmStateVersion = status@seq` → a stale MCP approval minted before a reverse is refused at execute (ABA). `decideEvidenceTransition` returns `blocked_manual` — a later email can **never** silently override a human reversal. **Blind spot:** if `EVIDENCE_DECISIONS_DISABLED` or the `EvidencePositionDecision` table is absent, reversals still mutate canonical state but append **no** history (loses audit + ABA). *(→ D-6.)*
- **Existing recovery.** `maybeReopenCompletedTransaction` re-opens a completed file when a completion milestone is reversed; all writes are atomic `$transaction`; action-layer side-effects are `.catch`-isolated.

### 2.2 Exchange reconciliation sweep
- **Who / gates.** `requireSession` + `scopeOwnershipWhere`; no role gate. **Preconditions:** triggered when confirming VM19/PM26 (or VM20/PM27); `getExchangeReconciliationList` returns every not-done, non-retired, non-counterpart, non-completion step.
- **Records / cascade.** `confirmExchangeReconciliationAction` in ONE 30s `$transaction`: sweeps each outstanding step → `complete, reconciledAtExchange:true` (+ optional dates); cancels their ChaseTasks + completes their ReminderLogs; then confirms primary + bilateral counterpart. `completeFileAction` (`/agent/completions`) reuses the same mechanism with null dates.
- **HIGH RISK.** A single reconciliation can mark *many* steps complete at once, which satisfies prereqs and immediately **opens exchange billing (§2.4) and the chain/onward cascade (§2.5)** — one approval, large blast radius. The preview MUST enumerate the full outstanding set + the billing + cascade consequences.

### 2.3 Exchange & completion confirmation (beyond ordinary)
- **Exchange gate.** VM18/PM25 carry no `DIRECT_PREREQUISITES`; the only protection is the `locked/available` gate maintained by `maybeUnlockExchangeGate` (opens only when every same-side `blocksExchange` step is complete/NR AND no open blocking checkpoint). `completeMilestone` throws `EXCHANGE_GATE_LOCKED` — the single chokepoint.
- **Exchange event (VM19/PM26).** Sets `expectedExchangeDate = eventDate`; `maybeStampExchange` stamps `exchangedAt` + billing; bilateral partner auto-confirmed; fires auto-counterpart emails, schedules completion pack (−3d), push. CC event `contracts_exchanged` once.
- **Completion (VM20/PM27).** `maybeAutoCompleteTransaction` flips `status active→completed` only when BOTH complete on the active round (never throws; also the `completion-safety-net` cron backstop). Reverse → `maybeReopenCompletedTransaction`.
- **Exchange-day overlay.** Timestamp-derived (`isExchangeDayActive`), NOT a milestone, NOT in the %, self-clears at midnight; drives solicitor emails (3 daily slots, claim-before-send) + client authority. **Recommend EXCLUDE from MCP** (ephemeral, client-authority, low agent value — D-EXCLUDE).
- **`rollToBusinessDay`** rolls predicted dates off weekends/bank-holidays; does not mutate a confirmed eventDate.

### 2.4 Billing / referral / reporting (financial — HIGH RISK, mostly one-way) — CORRECTED per §9 clarification 1
The founder's intended model is upheld by the code — **no billing defect** (the earlier "£5 external at exchange" phrasing was imprecise; see §9). Verified facts:
- **Figures:** agency £50/exchange = `FLAT_EXCHANGE_FEE_PENCE = 5000` (`lib/billing/pricing-version.ts:20`); external £5/sale = `BUSINESS_PER_SALE_PENCE = 500` (`lib/progression/business-billing.ts:20`). `businessPerSaleChargedAt`/`billedAtExchange`/`priceAtExchange`/`exchangedAt` are timestamp *triggers/snapshots*, not amounts.
- **External £5 — once, at ADD** (`transactions.ts:1294`, stamped iff external AND not demo AND **not migrated**). The exchange-time stamp (`billing-trigger.ts:89`) fires **only for `isMigrated` sales** (created with it null) — their single, deferred £5, **not** a second charge. The at-add and at-exchange paths are **mutually exclusive on `isMigrated`** and **both NULL-guarded**; invoice push is idempotent (`businessPerSaleInvoicedAt` + Stripe idempotency key). Double-charge is impossible. For a normal external sale there is **no £5 at exchange at all** — only a `priceAtExchange` snapshot for the business's own client rate-card invoice.
- **Agency £50 at exchange** via `billedAtExchange` (`maybeStampExchange`, NULL-guarded): `isDemo`/`self_managed`-non-flat-fifty/`freeOnExchange` trial → free; `firstOutsourcedFree` → £0 for the agency's first outsourced exchange; else £50/legacy-band resolved by `computeFee`. **External businesses are ring-fenced** (`billing-trigger.ts:73-95` returns before `billedAtExchange` is set) → the client agency is never charged the £50 for an externally-progressed file.
- **Three billing flows** (memory `three_billing_flows`, verified): (a) agency→TSP £50 at exchange via `billedAtExchange`; (b) prog-biz→TSP **£5 at ADD** (deferred to exchange only for migrated); (c) prog-biz→client own rate card off `exchangedAt`.
- **Lifecycle financial effects (all verified correct):** exchange reversal `handleExchangeReversal` clears `billedAtExchange`/`priceAtExchange` if un-invoiced, else writes an agency **CreditNote** (bilateral-guarded) — and **never references `businessPerSaleChargedAt`, so the £5-at-add is never clawed back** (correct: a legitimate at-add charge is not reversed by an exchange reversal). Repeated/bilateral/concurrent exchange confirm → one stamp (NULL guard + `wonRace`). Withdrawal/resume touch **no** billing field. Relist re-charges **neither** £5 nor £50 (reuses the same `PropertyTransaction`; `businessPerSaleChargedAt` persists; a later real exchange of the new round bills £50 once). `applyRelistReferralRules` only keeps-earned / voids-unearned referral rows.

### 2.5 Chain / neighbouring-transaction cascade (cross-file — HIGH RISK)
- VM19/PM26: `enqueueChainMilestoneNotifications(…,"EXCHANGE")` emails every *other* claimed chain-mate agent (dedup via `OutboundEmailQueue`, respects unsubscribe) + `cascadeOnwardExchange` marks the onward/related-sale tracker exchanged. VM20/PM27: `…"COMPLETION"` + `maybeEnqueueCelebration` (celebration currently HALTED). On staging all held.

### 2.6 File status: hold / withdraw / resume (`changeStatusAction:944`)
- **Who.** Ownership only, no director gate. **Preconditions:** `completed` requires VM19/PM26 **and** VM20/PM27 complete (round-scoped); `withdrawn` with a chain link needs a `withdrawalReason`.
- **Records.** Sets `status` + `withdrawnAt`/`fallThroughReason`/`withdrawalReason`; opens/closes `TransactionHoldPeriod`; persists `BuyerRound.chainSnapshot` on withdraw. **Milestone completions are fully retained** (the "how far it got" history).
- **Withdraw cascade.** Cancels active PM reminders + ChaseTasks + ClientChaseState ("sale fell through"); chain cascade per `CHAIN_CASCADE_RULES[reason]` (cascade/detach up/down) + `splitChainAtBoundary`; neighbour emails via `drain-withdrawal-notifications` cron. Writes archive audit note.
- **Resume (withdrawn→active) — full resurrection.** Resurrects cancelled reminders/chases/CCS, **clock-shifts them forward by the withdrawn gap** (raw SQL) so nothing reads overdue, reopens enquiry trackers, sets `chainReconnectPending` (one-tap reconnect, not auto). **Does not create a new round** — same buyer resurrected.
- **Hold→active.** Closes hold, resets enquiry anchors; a `ResumeFileModal` separately offers to resume client-email automation.
- **Billing.** Withdraw/hold always pre-exchange → no agency fee fired → nothing to reverse; the external £5 is at-add, not status-change.

### 2.7 Relist / buyer-round transition (`relistTransactionImpl:3767`) — HIGHEST RISK
- **Who.** Ownership only, no director gate. **Preconditions:** `status ∈ {withdrawn, on_hold}`, `exchangedAt === null`, `activeBuyerRoundId` set, tenure + purchaseType present.
- **13-step single `$transaction`:** snapshot outgoing vendor milestones → archive outgoing round (`status:withdrawn, archivedAt`) → **reset `RELIST_RESET_VM_CODES` (VM2,7,10,16–21) in place** → create new `BuyerRound` (n+1) → new purchaser `Contact` with fresh `portalToken` + `buyerRoundId` → create the new round's PM rows (inline, auto-NR from the new buyer's purchaseType) → mirror buyer fields onto the file, `status:active`, **clear `assignedUserId`** (re-enters "needs assigning") → reminder/chase/checkpoint reset sweeps → chain handling (`splitChainAtBoundary` for on_hold-origin; onward-sale stub/invite for the new buyer) → PriceHistory → internal note.
- **Billing.** Reuses the SAME `PropertyTransaction` → **no new £5-at-add, no new agency fee** (still pre-exchange). `applyRelistReferralRules` keeps earned buyer-broker fees on the archived round, voids unearned buyer referrals.
- **Comms/portal.** Seller gets one portal-only reset update; new buyer gets the outsourced intro (outsourced only); file owner gets a bell/push. New buyer gets a fresh portal token; **old buyer's token is deliberately left live and dead-routed** (not nulled).
- **History.** Outgoing round retained with `vendorMilestoneSnapshot` + `chainSnapshot`; its PM completions remain (round-scoped). `acknowledgeRelistAction` stamps the hub "new buyer" card.
- **Buyer-round isolation — see §5 (the highest-risk safeguard).**

---

## 3. Canonical architecture (how MCP exposes this)

MCP and the ordinary app share the same services and business rules; MCP adds only the preview + bound approval + atomic consume. The reusable backbone (Phase 0–3, verified):

- **Approval machinery** (`lib/mcp/actions/persistence.ts`): `createPersistentApproval(mcp, actorUserId, binding{action,agencyId,saleId,payloadHash,stateVersion}, display, ttl, grantId)` → human confirms via a NON-`tsp_mcp` connection (DB trigger blocks MCP self-approval) → `consumeAndExecute` (restricted role, tables granted) or `consumeApprovalOnTx(tx, …)` inside an app-client `$transaction` (bridge). Single-use, FOR-UPDATE, idempotency-keyed (23505 → whole-tx rollback), 15m review / 5m execute TTLs, `payloadHash` + `stateVersion` revalidated at execute (stale → re-preview).
- **Privileged app-client bridge** (`lib/services/mcp-*.ts`, outside `lib/mcp/`): the `executeXWithApproval(params, db = prisma)` shape — injectable `db`, actor-built gate re-applied **in-tx** (`scopeOwnershipWhere`/`requireActorStubManage`/`canActorManageChain`), approval co-committed via `consumeApprovalOnTx`, external sends dispatched **post-commit, live-only, held on staging**. `createSaleFlow`'s `coreTxHook` is the template for wrapping an existing `app/actions` flow. Allow-list `__tests__/mcp/no-privileged-fallback.test.ts` governs `lib/mcp/**` app-client imports.
- **RLS** (`lib/mcp/db/canonical-rls.ts`): `tsp_mcp` is `SELECT/INSERT/UPDATE`, **never DELETE**, parent-tx-visible `WITH CHECK`. Most Phase-4 milestone tables (`MilestoneCompletion`, `ReminderLog`, `ChaseTask`, `ClientChaseState`, `EnquiryTracker`, `EnquiryRaiseChase`, `Referral`, `ClientMoveInfo`) are **already granted FOR ALL**.

### Per-capability architecture

| Capability | Reuse unchanged | Needs behaviour-preserving extraction | Bridge? | New RLS grant? |
|---|---|---|---|---|
| Milestone reverse / undo / NR (4A) | `applyMilestoneTransition`, `getUndoImpact` (read), evidence-decision writers; `confirmMilestoneCore` is the template | `reverseMilestoneWithCascade`, `executeUndoMilestone`, `markNotRequiredWithCascade` → `*Core(tx, scope, {skipSystemSideEffects, decisionApprovalRef})` | **Yes** (app-client bridge, like `executeChainStructureChange`) | No — target tables granted, except **`QuoteRequest`** (PM9 undo) → covered by the bridge (no grant needed) |
| Exchange / completion confirm + reconciliation (4B) | `completeMilestone` (`skipSystemSideEffects` ready), `maybeStampExchange`, gate lock/unlock, `getExchangeReconciliationList` (read) | `confirmExchangeReconciliationAction`, `maybeAutoCompleteTransaction`/`maybeReopenCompletedTransaction`, `cascadeOnwardExchange`, `enqueueChainMilestoneNotifications` → injected-db variants | **Yes** | No — core is `MilestoneCompletion`; billing/cascade run post-commit on the bridge client |
| Booking confirm / reschedule / release (4C) | `confirmMilestoneCore` (confirm), reschedule service, `releaseProvisionalBooking` | reschedule path (`milestones.ts:700`) + `confirmProvisionalBookingAction` → actor/db shape | **Yes** | No — but **D-5 blocker: verify `applySurveyBooking` tenancy guard first** |
| File status hold/withdraw/resume (4D) | `changeStatusAction` internals (cascade, resurrection, chain split) | `changeStatusAction` → `changeStatusFlow(actor, input, {tx, approval})` | **Yes** (like `executeCreateSaleWithApproval`) | No — status columns covered by `mcp_pt_all` + write-guard; cascade via bridge |
| Relist / buyer-round (4E) | `relistTransactionImpl` already takes a `RelistSessionLike` actor object (closest to MCP-ready) | thin — add an MCP bridge calling `relistTransactionImpl(input, actor)` | **Yes** | No — reuses the same canonical flow |

**Operations that cannot be safely exposed as-is (→ §4 / §8):** exchange-day overlay (ephemeral client-authority); any action when the evidence-decision log is inactive (reversal loses audit/ABA); round deletion (would breach buyer-round isolation — never expose); service-type switch (billing-relevant, class B). The reconciliation sweep is exposable but is the single largest blast radius and demands the fullest preview.

---

## 4. Consequence previews & approval architecture

**The Phase-3 lesson is binding:** every material disclosure must ride on BOTH the MCP tool-response payload (`out(note, payload)`) AND the approval `display` (the TSP-side render). Phase 3 placed disclosures only in `display` and the model never saw them — Phase 4 must not repeat this. Reuse the pure helpers in `lib/mcp/response-accuracy.ts` + `lib/mcp/preview-disclosure.ts` (add analogous Phase-4 helpers there) so the wording is unit-testable and cannot drift from the canonical outcome.

Preview seeds to reuse (all already compute canonical facts): `getUndoImpact` (reversal downstream + three % outcomes), `getExchangeReconciliationList` (exact steps a confirm will sweep), `getAddressConsequencesAction` (`{commCount, milestoneCount}` blast-radius), `getSaleDetailsDelta` (NR/required cascade). None invents consequences.

**Minimum preview content per action (what the user must see before approving):**

- **Reverse / undo milestone:** the milestone + its bilateral partner; the downstream steps that re-lock vs stay-complete-but-out-of-order (from `getUndoImpact`); the before→after % (target-only and cascade); reminders/chases that cancel; **queued emails that will be cancelled**; **whether exchange billing will be reversed (CreditNote) + referral un-earned** (never a received fee); that history is preserved (new decision row, prior position kept).
- **Not-required:** that the step is in the server allow-list (else refuse with the reason); dependents that unlock; reminders/chases stood down; that it disappears from the client portal.
- **Exchange reconciliation / confirm exchange:** the **full outstanding-steps list** that will be bulk-completed (`reconciledAtExchange`); the exchange date; **billing consequence** (which flow: agency `billedAtExchange` / first-outsourced-free consumed / external `priceAtExchange` + £5; "no real charge on staging"); **chain/onward cascade** (which neighbour agents get emailed); completion-pack scheduling; irreversibility note (reversible only via the 4A reversal, which issues a CreditNote).
- **Confirm completion:** that both VM20/PM27 complete → file flips to `completed`; survey emails; that reversal re-opens the file.
- **Booking confirm / reschedule:** the date change; the diary email that fires (outsourced key-holder only); provisional→confirmed/desktop/not-required outcome; reopened quote requests on PM9 release.
- **Change status (hold/withdraw/resume):** `{commCount, milestoneCount}` affected; **chain cascade** (which neighbours detach/get notified, per reason); reminders cancelled (withdraw) or resurrected + clock-shifted (resume); `chainReconnectPending` on resume; that completions are retained.
- **Relist:** the outgoing round archived + its snapshot kept; the VM codes reset; the **new buyer round + fresh portal token**; **the old purchaser's data cleared / dead-routed (buyer-round isolation, §5)**; `assignedUserId` cleared (re-assign needed); referral void/keep; no new charge; seller's portal reset notice + new-buyer intro.

**Binding & safety (reuse the Phase-3 machinery verbatim):**
- **Material change preview→execute:** bind `payloadHash` (the action's inputs) + `stateVersion`. For milestone actions use `milestoneConfirmStateVersion = status@seq` so a concurrent reverse/confirm invalidates the approval (ABA). For status/relist bind the round id + status + `exchangedAt`-null + chain fingerprint.
- **Concurrent ordinary-app users:** the in-tx re-applied gate + the `seq`/stateVersion check mean a change by a UI user between preview and execute refuses the stale approval → re-preview. No lock held across the human review window.
- **Duplicate execution / retry:** single-use approval + `McpIdempotencyKey`; `consumeApprovalOnTx` returns `{replay:true}` on an already-executed ref (graceful no-op).
- **Partial failure:** core write + approval consume co-commit in one `$transaction` (atomic rollback); post-commit sends are `.catch`-isolated and reported held; relist/withdraw partial-setup follows the existing MANUAL-recovery honesty (`recoverSaleSetupAction`, `chainReconnectPending`) — never claimed automatic.
- **Cross-tenant / shared-chain:** the bridge re-applies `scopeOwnershipWhere` in-tx; chain cascades only touch the actor's own link + enqueue neighbour notifications through the existing dedup/unsubscribe path (same as the UI).

**Actions to keep UNAVAILABLE through MCP (D-EXCLUDE):** exchange-day overlay start/cancel; the nightly reconcile self-heal (cron, not a user action); chain claim (Class A); service-type switch (class B, billing); buyer-round deletion (isolation breach); document upload/delete/share (Phase-3 carry); **any reversal when the evidence-decision log is inactive** (refuse — preserve audit/ABA).

---

## 5. Evidence & historical integrity

- **Reversal preserves history.** A reverse/undo/NR is a NEW `EvidencePositionDecision` at `seq = MAX+1` on the same `positionKey`, carrying `prevDecisionId` + `reason` + `mechanism`/`actorUserId`, co-committed with the canonical write (`insertDecision`, `evidence-decisions.ts:171`). The prior position stays in the log at its lower seq. **No "current" flag, nothing erased.** The reversal must cross-check `canonicalCurrentState` vs `readCurrentDecision` (divergence = unclassified) and must **not** clobber a `manual` decision (`decideEvidenceTransition` → `blocked_manual`); authority is never ranked by date. Read `31-evidence-chronology-schema-proposal.md` before building the reversal decision path.
- **EVIDENCE / DECISION / CANONICAL stay distinct** — a reversal appends a DECISION; it does not rewrite the `CorrespondenceAction` evidence ledger (append-only, `REVOKE UPDATE, DELETE`). Correspondence that previously established a position remains.
- **Blind-spot guard (→ D-6):** reversal tools must refuse (or clearly degrade) when `EVIDENCE_DECISIONS_DISABLED` or the decision table is absent, since the canonical mutation would otherwise proceed with no audit/ABA record.

**Buyer-round isolation (the highest-risk safeguard — relist, 4E).** Two layers, both must be honoured by any MCP relist/buyer-round tool:
1. **`buyerRoundId` partitioning** — purchaser-side rows (`Contact`, `MilestoneCompletion`, `OutboundMessage`, `PortalMessage`, `Conversation`, `ReminderLog`, `ChaseTask`, `PriceHistory`, `ClientChaseState`, `Referral`, `TransactionDocument`) carry `buyerRoundId`; vendor/shared rows keep it NULL.
2. **The enforced read scope** `lib/services/milestone-scope.ts` — documented **"PRIVACY-LOAD-BEARING — DO NOT BYPASS"**: `forRound(roundId, txId)` (vendor-null + that round), `vendorOnly()`, `allRoundsForAudit()` (the dangerous one, loud name), **no default** (forces a choice at every call site; grep-auditable). The portal `deadRound` guard dead-routes an old buyer's still-live token (`portal.ts:116`).
- **The gap, flagged as the top Phase-4 isolation risk:** some buyer data lives in **file-level `PropertyTransaction` columns with no round stamp** (client financials, surveyor/valuer, intro-call, WhatsApp URLs, buyer-broker fee, **`replyToken`**). Relist STEP-9 clears each **by a hand-maintained enumeration** (`transactions.ts:4109-4211`), plus `clientMoveInfo.deleteMany side:purchaser` (`:4361`). There is **no structural/lint guarantee** — each prior leak was caught reactively (audit clears dated across 2026). Because MCP relist reuses the exact `relistTransactionImpl`, it **inherits** these clears (no *new* risk by reuse), but the enumeration is fragile.
- **GENUINE LATENT LEAK FOUND (report for action — benefits the ordinary app, not just MCP).** Four buyer-specific `PropertyTransaction` columns are **NOT** cleared on relist and would carry the OLD buyer's stance into the NEW buyer's sale: `purchaserEmailsPaused` (`schema:1124`), `purchaserSolicitorEmailsPaused`/`…PausedUntil` (`:1126/:1130`), `buyerBrokerEmailsPaused`/`…PausedUntil` (`:1133-1134`), `portalKeyDatesOverridePurchaser` (`:1160`). The code resets the *legacy* `clientEmailsPaused`/`enquiryChasePaused` but not these successor flags. This is a pre-existing ordinary-app relist bug (not MCP-specific); it must be fixed in the canonical relist flow (D-4 structural safeguard, below) before 4E. Also: two models carry `buyerRoundId` but are **not** in the `BuyerRound` reverse-relation list and not in the round-keyed sweep — `MilestoneAvailabilityEvent` (`:2537`) and `ExchangePredictionHistory` (`:2560`) — field-only stamps to confirm are covered.
- **D-4 structural safeguard (approved — §9).** A Prisma-DMMF-driven CI test: (a) a typed registry classifying **every** `PropertyTransaction` scalar column as `SELLER_OR_PROPERTY_LEVEL` / `BUYER_ROUND_CLEARED{via}` / `BUYER_ROUND_AMBIGUOUS`, with a Jest test that diffs the registry against `Prisma.dmmf` and **fails when a new column is unclassified** (forcing an explicit buyer-vs-seller decision per schema PR); (b) a companion test enumerating every `buyerRoundId`-bearing model and failing when a new one isn't covered by the relist sweep / `milestone-scope`. Detection-only — **no schema redesign, no destructive cleanup, no migration** — reads the schema as its own source of truth, preserves all history (archived-not-deleted rounds, dead-routed old token, untouched vendor rows), and protects every agency relist. Run today it flags exactly the four columns above. `onDelete: SetNull` on `buyerRoundId` means a round deletion would silently turn round-children into shared data → **never expose round deletion**.

---

## 6. Testing & acceptance strategy

Reuse the Phase-3 isolated harness infrastructure (`scripts/e2e-isolated.mjs`, `scripts/local-acceptance-serve.ts`, `playwright.isolated.config.ts`, `e2e-fixtures.ts`) and the canonical harness (`mcp:canonical-verify`, embedded Postgres + real RLS + restricted role). **Do not re-run broad historical browser suites unrelated to the changed functionality.** Do not weaken or silently waive any mandatory requirement — each is named below with how it will be met.

Per-capability acceptance (the Part-9 five-gate bar; nothing ships without all five):
1. **Canonical integration** (`mcp:canonical-verify`, embedded DB): every action variant — restricted-role permit-in-scope / refuse cross-tenant / refuse no-context; class-C approval required + server-revalidated + single-use + connection-bound; idempotency (no double reverse / double billing stamp / double round); the NR allow-list enforced; the exchange-gate chokepoint (`EXCHANGE_GATE_LOCKED`) holds; reconciliation sweep completes exactly the `getExchangeReconciliationList` set; reversal appends a decision row + refuses on stale `status@seq`.
2. **Permission / tenant-isolation**: cross-tenant + cross-business + no-context refusals via the bridge; **buyer-round isolation** proven (a relist in the harness → assert the new round reads none of the old purchaser's rows via `forRound`, the old portal token dead-routes, and every file-level PII column is cleared).
3. **Approval binding / stale-state**: payloadHash + stateVersion drift refuses (ABA via `seq`); replay no-ops; expired approval refused.
4. **Downstream consequence verification** (independent DB read-back): billing stamp / CreditNote on reversal; chain neighbour notifications enqueued-not-delivered on staging; completions retained on withdraw; round partitioning after relist; auto-complete flip + reopen.
5. **Native MCP preview + execution acceptance**: preview returns the full consequence on the `out(...)` payload (not only `display`); execute via a real approval; DB read-back; delivery honesty (held reported as held). Cover the four highest-risk flows natively (reverse, confirm-exchange-with-sweep, withdraw-with-chain-cascade, relist-with-isolation).

**Ordinary-app regression (carry-forward, not expansion):** the Phase-2 §8.5 UI running-application regression debt and the Phase-3 browser gaps are **inherited open gates** — Phase 4 does not re-own them, but any Phase-4 extraction that changes a shared service's call path (e.g. `changeStatusAction`, `relistTransactionImpl`) **must** include the targeted ordinary-UI regression for that flow (reusing the now-coexisting `local-acceptance-serve` harness), because `tsc` + delegation review are explicitly insufficient for behaviour parity.

---

## 7. Implementation batches (dependency- & risk-ordered)

Sequenced lowest-blast-radius → highest, so the reversal safety net (4A) exists before the irreversible/cross-file actions. Each batch is a separate preview→approve→execute surface; build in order, review gate between.

### Batch 4A — Milestone reversal / undo / not-required  *(build first — it is the safety net)*

> **CLOSED — functionally accepted by the founder 2026-12-13** (see `51-phase4-batch4a-report.md`
> §13–16 for the native + automated evidence, the D-7 deposit decision, and the accepted limitations).
> Deployed to staging `37a97bd7` / `salesprogressor-eaqh7c1k2`. Two carried requirements transfer into
> Batch 4B's acceptance criteria: explicit exchange-gate state assertions and financial-reversal
> (CreditNote / billing-stamp) assertions. Batch 4A closure is not Phase-4 closure.
- **Tools:** `preview_reverse_milestone` → `reverse_milestone`; `preview_undo_milestone` → `undo_milestone` (reuse `getUndoImpact`, offer target-only vs cascade); not-required via `preview_set_not_required` → `set_not_required` (allow-list enforced). All Class C.
- **Canonical services:** extract `reverseMilestoneWithCascade`/`executeUndoMilestone`/`markNotRequiredWithCascade` → `*Core(tx, scope, {skipSystemSideEffects, decisionApprovalRef})`; reuse `applyMilestoneTransition`, `handleExchangeReversal`, `unflipReferralEarnedForMilestone`, `getUndoImpact`.
- **Approval/permission:** Class C, bound on `status@seq`; **ownership parity (no director-only — D-1)**; always human-approved. **D-6 fail-closed (approved):** the bridge MUST call `decisionsActive(tx)` and **abort the whole `$transaction` before any canonical mutation** if it returns false (`EVIDENCE_DECISIONS_DISABLED` or table absent) — today's gate is fail-OPEN (mutation lands first, append skipped), so this pre-mutation guard is a hard 4A requirement.
- **Dependencies/downstream:** billing reversal (CreditNote, agency-only — **never** reverses the £5-at-add, §2.4), referral un-earn, queued-email cancellation, gate re-lock, file reopen.
- **Risks:** reversing an exchanged file (CreditNote correctness); the decision-log blind spot; NR allow-list parity.
- **Acceptance:** §6 1–5; explicit CreditNote + append-only-decision verification.
- **Exclusions:** no NR outside the server allow-list; no "restore original completion metadata" (not possible — history is in the decision log, not the row).

### Batch 4B — Exchange & completion confirmation + reconciliation sweep  *(HIGH RISK: billing + chain)*
> **CLOSED 2026-12-23 (incl. D-8) — see doc 59.** Accepted after full browser + native MCP acceptance; staged on `staging` (`d14d8ae6`). D-8 production migration + inherited gates remain open. 4C next.
- **Tools:** `preview_confirm_exchange` → `confirm_exchange` (VM19/PM26, with the reconciliation sweep surfaced); `preview_confirm_completion` → `confirm_completion` (VM20/PM27 + auto-complete). Class C.
- **Canonical services:** `completeMilestone` (`skipSystemSideEffects`), `maybeStampExchange`, gate lock/unlock, `confirmExchangeReconciliationAction` (extract), `maybeAutoCompleteTransaction` (inject-db), `getExchangeReconciliationList` (preview).
- **Approval/permission:** Class C; ownership parity (no director-only — D-1); always human-approved. **D-3 (approved) — cap `confirm_milestone`:** Phase-2 `confirm_milestone` today has **no code cap** and can confirm VM18/VM19/VM20/PM25/PM26/PM27 directly (billing-triggering, gated only by its bound approval + a fee-mentioning preview). 4B must **exclude the gate/exchange/completion codes from `confirm_milestone`** and route them exclusively through these dedicated tools so the enhanced preview (billing flow + chain cascade + full sweep list) cannot be bypassed. All routes converge on `completeMilestone`/`maybeStampExchange` — no duplicated rules; ordinary-app behaviour unchanged.
- **Dependencies/downstream:** agency £50 billing stamp (external ring-fenced — **no** £5 at exchange for normal external; migrated £5 is the single deferred charge, §2.4); first-outsourced-free consumption; chain/onward neighbour emails; completion-pack scheduling; status flip.
- **Risks:** one approval → large blast radius (sweep); financial stamp (remediable only via the 4A reversal/CreditNote); cross-file emails. **Depends on 4A.**
- **Acceptance:** §6 1–5 + native confirm-exchange-with-sweep + DB billing read-back (one stamp, correct flow, external ring-fence) + neighbour-notification-held proof + **the `confirm_milestone` cap proven** (it refuses the exchange/completion codes).
- **Exclusions:** exchange-day overlay (D-EXCLUDE); the nightly self-heal cron.

### Batch 4C — Booking (survey PM9 / valuation PM6) confirm / reschedule / release  *(B-1 RESOLVED — no app vulnerability)*
- **Tools:** `preview_manage_booking` → `manage_booking` (confirm / reschedule / release-provisional). Class C.
- **Canonical services:** `confirmMilestoneCore`, the reschedule path (`milestones.ts:690-768`, PM6/PM9 only, double-bound tx+completion), `releaseProvisionalBooking`; diary email `maybeSendBookingDiaryEmail`.
- **B-1 RESOLVED (§9 clarification 2):** the shipped app is **safe** — all five booking entry points guard via `scopeOwnershipWhere` (session) or token-derived `transactionId` (portal) before writing. The shared services (`applySurveyBooking`/`releaseProvisionalBooking`) are intentionally unscoped at the boundary (the portal path has no session), so the **MCP bridge MUST carry its own `scopeOwnershipWhere` pre-check** (standard Phase-3 bridge requirement) — no longer a blocker, a bridge-build requirement. Optional defence-in-depth: add an actor-scope arg to the services so neither interface can bypass isolation.
- **Approval/permission:** Class C; ownership parity (no director-only — D-1); always human-approved.
- **Risks:** outsourced-only diary-email recipient logic; bridge author must not omit the scope re-check.
- **Acceptance:** §6 1–5 + the bridge `scopeOwnershipWhere` re-check proven (foreign id refused).

### Batch 4D — File status: hold / withdraw / resume  *(HIGH RISK: multi-party cascade)*
- **Tools:** `preview_change_status` → `change_status` (hold / withdraw / resume). Class C.
- **Canonical services:** extract `changeStatusAction` → `changeStatusFlow(actor, input, {tx, approval})`; reuse `CHAIN_CASCADE_RULES`, `splitChainAtBoundary`, the resurrection + clock-shift logic; `getAddressConsequencesAction` (preview).
- **Approval/permission:** Class C; **ownership parity (no director-only — D-1)** — a progressor/negotiator withdrawing/resuming their own file is a legitimate operational act; always human-approved; bind round + status + `exchangedAt`-null + chain fingerprint.
- **Dependencies/downstream:** chain detach + neighbour notifications; reminder cancel/resurrect; `chainReconnectPending`; hold periods. No billing effect (§2.4).
- **Risks:** chain cascade reaches neighbours; resume clock-shift correctness.
- **Acceptance:** §6 1–5 + **targeted ordinary-UI regression for `changeStatusFlow`** (shared path) + chain-cascade-held proof.

### Batch 4E — Relist / buyer-round transition  *(HIGHEST RISK: buyer-round isolation)*
- **Tools:** `preview_relist` → `relist`. Class C.
- **Canonical services:** `relistTransactionImpl(input, actor: RelistSessionLike)` (already actor-shaped — thin MCP bridge only); `applyRelistReferralRules`; `milestone-scope` for every read.
- **Approval/permission:** Class C; ownership parity (no director-only — D-1); always human-approved. **D-4 structural safeguard (approved) is a hard 4E PREREQUISITE** — the Prisma-DMMF registry test (§5) must exist and pass, AND the four uncleared buyer columns must first be fixed in the canonical relist flow (an ordinary-app bug fix, separately approved — not MCP scope).
- **Dependencies/downstream:** new round + fresh portal token + old-token dead-route; STEP-9 file-level PII clears; VM reset; referral void/keep; assignment clear; onward-sale chain stub. No new £5/£50 charge (§2.4).
- **Risks:** **buyer-round isolation leakage** (the file-level PII enumeration + the four found-uncleared columns) — the single highest-risk item in Phase 4; round deletion must never be exposed.
- **Acceptance:** §6 1–5 + **buyer-round isolation proof** (new round reads none of the old purchaser's rows via `forRound`; old token dead-routes; every classified buyer column cleared; the DMMF registry test green) + **targeted ordinary-UI relist regression**.
- **Exclusions:** no round deletion; no cross-round data carry.

---

## 8. Exclusions · blockers (superseded decision list → see §9)

> The original "decisions needed" list is resolved in **§9**. This section retains the exclusions + the blocker ledger (now updated with outcomes).

### Explicit exclusions / deferrals (Phase 4) — confirmed
- Exchange-day overlay start/cancel (ephemeral, client-authority).
- The nightly reconcile self-heal (infrastructure cron, not an MCP action).
- Service-type switch (billing-relevant, class B — separate future workflow).
- Buyer-round / round deletion (would breach isolation — never expose).
- Document upload / agent delete / share (Phase-3 carry; product gap).
- Chain claim (Class A, permanently human-only).
- "Restore original completion metadata" on re-confirm (not possible by design; history lives in the decision log).

### Blocker ledger (updated)
- **B-1 (4C) — RESOLVED:** no app vulnerability; the MCP bridge carries its own `scopeOwnershipWhere` re-check (§9 clar. 2). Downgraded from blocker to bridge-build requirement.
- **B-2 (4A/4B) — RESOLVED for in-scope environments:** evidence infra committed + verified live on staging; current runtime is fail-OPEN, so the **D-6 pre-mutation fail-closed guard** is the 4A/4B build requirement (§9 D-6). Production table-presence verification folds into the existing prod-promotion gate (MCP reaches only staging + the embedded harness today).
- **B-4 (new, 4E) — relist leak fix + structural safeguard:** the four uncleared buyer columns are an ordinary-app relist bug; fixing them + landing the D-4 DMMF registry test is a 4E prerequisite (§9 D-4). Not an MCP defect; a canonical fix benefiting the whole app.
- **B-3 (carried, not a Phase-4 blocker):** the Phase-2 §8.5 ordinary-app UI regression debt + Phase-3 limitations remain open production-release gates; any 4D/4E extraction must add its own targeted UI regression.
- **Inherited production-release gates** (unchanged, preserved): access-scope finding (`request-survey-recommendation.ts`), GDPR/DP, connection-bound-approval production migration + token-refresh hardening, non-prod email-interception backlog (`SECURITY-FINDINGS.md`).

### Recommended implementation order (unchanged)
4A (safety net, incl. D-6 fail-closed guard) → 4B (exchange/completion + the `confirm_milestone` cap, remediable by 4A) → 4C (booking, bridge scope re-check) → 4D (status/withdraw/resume) → 4E (relist, after the D-4 safeguard + leak fix). Review gate between each batch; nothing built before the one open founder question (§9 D-4) is answered.

---

## 9. Decisions applied & clarification outcomes (2026-12-06) — AUTHORITATIVE

### Approved architectural decisions
- **D-1 — Permissions: NO blanket director/admin-only.** Keep the ordinary application's intentional permissions — sales progressors, negotiators and authorised external-business team members perform their legitimate operational responsibilities (reverse, exchange/completion confirm, booking, status, relist) on files they already access. MCP enforces **the same ownership/tenant scope** (`scopeOwnershipWhere` re-applied in the bridge) and **never elevates** a user's ordinary authority. **Every Phase-4 action additionally requires explicit human approval**, independent of the permission check. **Commercial/administrative carve-outs presented individually:** the only genuinely commercial write adjacent to Phase 4 is the referral fee, already **director-only** (`amend_referral_fee`, Phase 3) and **not** a Phase-4 action; exchange confirm *triggers* billing but is an operational event (the fee is automatic, not a user-set figure) — so it keeps ownership parity. **No additional role restriction is proposed for any Phase-4 action.**
- **D-3 — Exchange/completion: approved + convergence.** All exchange/completion routes funnel through `completeMilestone` → `maybeStampExchange` (no duplicated rules; ordinary-app behaviour intact). Entry points enumerated: `confirmMilestoneAction`, `confirmDiaryEventAction`, `confirmExchangeReconciliationAction`, `completeFileAction`, `confirmMilestoneCore`, the reversal actions, and the **Phase-2 MCP `confirm_milestone`** — which today has **no code cap** and can confirm VM18/VM19/VM20/PM25/PM26/PM27 directly. **Required fix (4B):** cap `confirm_milestone` to exclude the gate/exchange/completion codes and route them only through the dedicated 4B tools whose enhanced preview discloses the billing flow + chain cascade + full reconciliation sweep.
- **D-4 — Buyer-round isolation: APPROVED + FINAL DECISION (2026-12-06).** Adopt the Prisma-DMMF registry test (§5): classify every `PropertyTransaction` scalar column (seller/property vs buyer-round) + a companion test for every `buyerRoundId`-bearing model; CI fails on any unclassified new column/model. Detection-only, no schema redesign, no destructive cleanup, preserves history. **FOUNDER DECISION:** the identified buyer-specific fields **must RESET to their appropriate defaults when relisting into a new buyer round** — the incoming buyer must **not** inherit the previous buyer's email-pause settings, solicitor/broker communication restrictions, portal key-date overrides, or any other buyer-specific operational preference. The four found-uncleared columns — `purchaserEmailsPaused`, `purchaserSolicitorEmailsPaused`(+`Until`), `buyerBrokerEmailsPaused`(+`Until`), `portalKeyDatesOverridePurchaser` — **join the relist reset/clear** (to their defaults). Legitimate **seller-level and property-level information + historical buyer-round records are preserved** (not cleared). The canonical relist correction (adding these to the reset) **and** the DMMF classification safeguard are **mandatory prerequisites for exposing 4E** — neither is implemented now (4E is not authorised; only 4A is).
- **D-8 — Exchange reversal no longer auto-reverses billing (founder, 2026-12-13, PROPOSAL pending
  approval).** Confirming exchange creates the billing obligation; reversing exchange corrects the
  OPERATIONAL position only (immediate, no financial wait) and must NOT auto-remove a charge, raise a
  credit note or refund. Where a real >£0 agency charge exists, a TSP-reviewed **billing adjustment
  request** is raised; a Command Centre superadmin approves (clear the uninvoiced charge, or credit an
  issued invoice, via the canonical financial services + always clearing billedAtExchange so a genuine
  reconfirm re-charges — D-8.1) or declines (charge stands). Agency/external-business can never approve
  their own adjustment; no MCP approval tool. £0-net files (trial/self/demo/external/first-free) raise
  no request; the external £5-at-add is never touched. UI + MCP share the canonical rule and must
  disclose "reversing does not auto-reverse billing." Full proposal + scenario matrix + open sub-
  decisions (D-8.1–8.5): `53-exchange-reversal-billing-adjustment-proposal.md`. NOT implemented; Batch
  4B native acceptance PAUSED at step 6A pending founder approval of the proposal.
- **D-7 — Deposit milestone (PM24) FINAL PRODUCT DECISION (founder, 2026-12-13).** PM24 ("Buyer has
  transferred the deposit") is ALWAYS eligible to be marked not required — regardless of purchase
  method, chain position or funding configuration — because the platform may not hold the information
  needed to know whether a separate deposit transfer is required; it is deliberately the sales
  progressor's professional judgment. A MEANINGFUL reason is MANDATORY, enforced SERVER-SIDE in the
  shared canonical service (`markNotRequiredWithCascade` refuses missing/empty/whitespace-only
  reasons), covering the ordinary application, the API route and MCP identically. MCP must obtain the
  reason from the user (never invent one), includes it in the preview + approval display, binds it in
  the approval payload, and it is preserved on the milestone row, the evidence-position decision and
  the audit note. PM24 remains reinstatable through the canonical reversal. The eligibility,
  dependencies and behaviour of every other milestone are unchanged and confirmed correct.
- **D-6 — Evidence history: approved, fail-closed.** Reversal tools must **pre-check `decisionsActive(tx)` and abort before any canonical mutation** when `EVIDENCE_DECISIONS_DISABLED` or the `EvidencePositionDecision` table is absent (today's gate is fail-OPEN — it mutates then skips the append). Append-only history, `positionKey`+`seq` authority sequencing, `status@seq` stale-state (ABA) protection, and `blocked_manual` (automated evidence can never silently override an explicit human reversal) are all preserved. Reversal changes the *current* position while keeping the historical truth of what was previously confirmed, by whom, when and on what basis.

### Clarification outcomes
- **Clar. 1 — Exchange billing: NO defect.** The intended model is upheld (§2.4). The discovery's "£5 external at exchange" was **imprecise report wording**, not a defect: external £5 is charged **once at ADD**, deferred to exchange **only for migrated** sales (their single first £5); normal external sales incur **no £5 at exchange**; agency £50 at exchange is ring-fenced from external files; double-charge is structurally impossible (mutually-exclusive `isMigrated` paths + NULL guards + idempotent invoice push); exchange reversal issues an agency-only CreditNote and **never** reverses the £5-at-add. No billing behaviour will be changed by Phase 4.
- **Clar. 2 — Booking tenant isolation (B-1): NO vulnerability** in the shipped app; all five entry points guard before writing. The MCP bridge must carry its own `scopeOwnershipWhere` re-check (standard). Optional defence-in-depth: an actor-scope arg on the shared services.
- **Clar. 3 — Evidence infra (B-2): present + staging-live**, committed migration + append-only `tsp_mcp` grant; current behaviour fail-OPEN → the D-6 pre-mutation guard is the fix; production presence folds into the prod-promotion gate (MCP is prod-guarded).
- **Genuine finding (report):** the four uncleared relist columns above — a pre-existing **ordinary-app** relist leak, to be fixed in the canonical flow (B-4), caught permanently by the D-4 registry test.

### Branch coordination (no surgery performed)
The Phase-4 planning commit is preserved locally as **`a07c7403` on `review/future-glass-enquiries-reminders`**; this update commits on the same branch. **Safe integration proposal (for a quiet moment, not now):** cherry-pick the single Phase-4 doc commit(s) onto `staging` (`git checkout staging && git cherry-pick <commits> && git switch -`) **only when the working tree is free** (a concurrent tab currently holds uncommitted Future Glass files). This lands doc 50 beside docs 48/49 **without** merging the ~13 unrelated Future Glass commits into `staging`. Do **not** merge Future Glass to staging to transfer the docs; do not switch/stash/reset while the concurrent work is live.

---

*Backing: `29-mcp-capability-roadmap.md` Part 8 (scope) + Part 5 (class B) + Part 10 (uncertainties); `28-mcp-capability-audit.md` WS-E; closures `48-phase3-closure.md` / `49-phase2-closure.md`; evidence `31-evidence-chronology-schema-proposal.md`; security `SECURITY-FINDINGS.md`. This plan is read-only discovery; implementation of batches 4A–4E awaits founder approval + the §9 D-4 answer.*
