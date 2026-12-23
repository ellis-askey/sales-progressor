# D-8 native acceptance — fixtures, sequence, and the first prompt

Prepared 2026-12-13. Runs ONLY after: (a) the staging deploy is live and aliased, (b) the raw-SQL
partial-unique index is applied + validated on staging, and (c) the founder authorises the first prompt.
No production, no real invoice, no Stripe, no cash refund. Boardwalk marginal monthly pricing is a
SEPARATE January dependency — explicitly out of scope here and not claimed verified.

## Synthetic fixtures (staging, isolated)

All fixtures are synthetic and self-contained. Prefix every synthetic agency/sale with `d8-` so they
are trivially identifiable and removable. Never reuse a real customer or a demo-excluded file.

### F1 — standard £50 software exchange model (PRIMARY)
The default self-serve software product: a flat £50 exchange fee. This is the priority path.
- Agency `d8-fifty`: `feeTier` per the flat-£50 pricing version; `firstOutsourcedFreeEligible = false`;
  VAT-registered (`vatRegisteredAt` set, `vatRateBps = 2000`) so the fee shows £50 + VAT.
- Sale `d8-fifty-s1`: `serviceType` on the flat-£50 `pricingVersion` (so `computeFee` returns the £50
  band, not the sliding scale); `purchasePrice` any; not demo; `progressionBusinessId = null`.
- Expected `computeFee`: £50 gross (+ VAT if registered). The reversal must raise a request for that
  exact net figure and, if an invoice has issued, credit the ACTUAL issued line (never recompute).

### F2 — legacy outsourced fee (RETAIN)
- Agency `d8-legacy`: `legacyOutsourcedFeePence` set (the grandfathered flat outsourced fee);
  `firstOutsourcedFreeEligible = false`.
- Sale `d8-legacy-s1`: `serviceType = outsourced`, legacy `pricingVersion`.
- Expected: `computeFee` returns the legacy pence; reversal raises for that figure.

### F3 — external progression business (RETAIN — ring-fence)
- Business `d8-ext` (`isTsp = false`); Agency `d8-ext-agency`.
- Sale `d8-ext-s1`: `progressionBusinessId = d8-ext`, `businessPerSaleChargedAt` set (the £5-at-add
  already taken).
- Expected: NO agency exchange charge (`billedAtExchange` null) → reversing exchange raises NO
  adjustment request (D-8.3); the £5-at-add is untouched.

### F4 — first-outsourced-free (£0 net, RETAIN)
- Agency `d8-free`: `firstOutsourcedFreeEligible = true`.
- Sale `d8-free-s1`: `serviceType = outsourced`, first outsourced exchange.
- Expected: `billedAtExchange` set but net £0 → reversal raises NO request (D-8.3).

## Revised native acceptance sequence

Run on staging, signed in, against the fixtures above. Capture a screenshot or DB read at each step.

1. **F1 ordinary reversal (PRIMARY).** On `d8-fifty-s1`, reverse the exchange step. The undo modal must
   require a reason (confirm disabled until entered), disclose "reversing exchange does not remove the
   fee" with the £50 (+VAT) figure, and confirm "awaiting review" on submit. DB: `exchangedAt` cleared,
   `billedAtExchange` KEPT, exactly one pending `BillingAdjustmentRequest`, no `CreditNote`.
2. **Blank reason refused** (UI + MCP). Attempt a reversal with an empty reason → refused
   (`EXCHANGE_REVERSAL_REASON_REQUIRED`), nothing mutated.
3. **Command Centre decision.** `/command/money` → Adjustments: the request shows property, agency, £50
   fee + VAT + (if issued) the actual invoice line, requester, reason, and operational history. Approve
   (uninvoiced → `billedAtExchange` cleared, no credit; issued → `CreditNote` == actual line +
   `billedAtExchange` cleared); `AdminAuditLog` written atomically. Decline a second request → charge
   stands.
4. **Customer status + respond-to-info.** As the agency on `d8-fifty-s1`: the Steps tab shows the
   request status. In Command Centre, request further information; the agency sees the prompt, responds;
   the request returns to the TSP queue (`info_requested → pending`) with the reply recorded; approve or
   decline and confirm the status + decision reason reflect back to the agency.
5. **Reconfirm auto-withdraw (D-8.2).** With a pending request on `d8-fifty-s1`, reconfirm exchange →
   the open request is auto-withdrawn; one charge stands.
6. **Reconfirm after approval (D-8.1).** After an approved adjustment, reconfirm exchange → a fresh
   single charge (new episode, distinct `chargedAt`).
7. **D-8.5 guard.** Attempt to reverse exchange on a completed file (UI + MCP) → refused "reverse
   completion first".
8. **Coverage: F2 legacy + F3 external + F4 first-free.** Reverse each: F2 raises for the legacy figure;
   F3 raises nothing (ring-fence); F4 raises nothing (£0 net). (Boardwalk marginal: NOT run — deferred.)

## First native acceptance prompt (do not execute without founder authorisation)

> **D-8 native acceptance — prompt 1 of 8 (F1, the standard £50 software exchange model).**
> On staging, signed in as the `d8-fifty` agency, open sale `d8-fifty-s1` (standard flat-£50 exchange
> product, VAT-registered). Confirm exchange so the fee is recorded, then open the exchange step's undo.
> Verify, with evidence at each point: (1) the undo modal refuses to submit until a meaningful reason is
> entered; (2) it discloses that reversing exchange does NOT remove the fee and names the £50 + VAT
> figure; (3) on submit it confirms the billing adjustment request is awaiting TSP review; (4) the
> operational reversal is immediate — `exchangedAt` cleared — while `billedAtExchange` is KEPT, exactly
> one pending `BillingAdjustmentRequest` exists, and no `CreditNote` was written. Capture the modal
> screenshot (light + dark) and the DB read. Report results and STOP — do not proceed to prompt 2.

## Issued-invoice credit scenario — fixture prepared (S3, 2026-12-21)

The earlier F1 fixtures (`d8-fifty-s1`/`s2`) bill £50 but are UNINVOICED (approval clears the stamp, no
CreditNote). To exercise the issued-invoice branch of `approveBillingAdjustment` — where the charge sits
on an **issued** invoice and approval must **credit the ACTUAL issued line** (never recompute, safeguard
2) — a dedicated isolated fixture was built via canonical services (`createTransaction` →
`initializeMilestoneCompletions` → `completeMilestone` through exchange → `maybeStampExchange`; invoice
line valued by canonical `computeFee`). Staging only; no Stripe, no payment, no email (issuance is
SIMULATED: `status → issued` + a synthetic `stripeInvoiceId`). S1/S2 untouched.

- Agency `D8 Invoiced (synthetic)` (`cmxx876f50000twgvtjy48l5o`) — **VAT-registered at 20%** (so the VAT
  treatment is actually exercised), `feeTier=standard`.
- Director login: **`d8-inv-director@d8invoiced.staging` / `password`**.
- Sale **S3** `cmxx87e4s0005twgvlat9txxf` — `1 Invoice Way, Testington TE5 1NG`, self_managed, flat-£50
  (`2027-01_flat_fifty`), £300k basis. Exchanged (VM18 + VM19 + PM26 complete → browser-reversible);
  `billedAtExchange` stamped 2026-12-21 12:08:22; `firstOutsourcedFree=false`.
- Invoice `cmxx8fwkp002kgo8cqkjzhavl` — **status `issued`**, month 2026-12-01, synthetic stripe id
  `in_SIMULATED_…`. One fee line (`in_house_fee`): **amount 4167p (ex-VAT) + VAT 833p = total 5000p**.
- No `BillingAdjustmentRequest`, no `CreditNote` yet.

**Actual issued line amount + VAT treatment (established):** the £50 flat fee is VAT-INCLUSIVE; because
the agency is VAT-registered it is stored split as £41.67 ex-VAT + £8.33 VAT = **£50.00 total**
(`totalPence = 5000`). `approveBillingAdjustment` reads `InvoiceLine.totalPence` for the (invoice, tx,
fee-kind) and credits **exactly that** — so an approval will write a `CreditNote` of **£50.00
(`amountPence = 5000`, the gross incl VAT)**, not the ex-VAT 4167 and not a recomputed figure, and will
clear `billedAtExchange` (D-8.1). A decline leaves the £50 issued charge standing with no credit.

## Remaining billing-model scenarios — fixtures prepared (F2/F3/F4, 2026-12-23)

Three isolated staging fixtures for the non-flat-fifty models (pricing `2026-08_free_self`). Each is an
outsourced sale progressed through exchange canonically (browser-reversible); minimal creation (one agency
+ one sale per model, plus one external business for F3). S1/S2/S3 untouched. Verified read-only via the
canonical `describeExchangeReversalBilling` (the same disclosure the reverse modal shows) — this confirms
what each reversal WILL do before the browser test:

| Scenario | Login (`/password`) | Sale | On reversal |
|---|---|---|---|
| **F2 legacy** | `d8-legacy-director@d8legacy.staging` | `cmxzz0csk0005wco04bm4p6xn` (2 Legacy Lane) | **RAISES £75.00** — `willRaiseRequest=true`, `amountPence=7500` (legacy fixed fee via `feeTier=legacy`, `legacyOutsourcedFeePence=7500`; not £50, not £0) |
| **F4 first-outsourced-free** | `d8-firstfree-director@d8firstfree.staging` | `cmxzz5b7i004ywco0sdybhfsk` (4 Firstfree Field) | **RAISES NOTHING** — `willRaiseRequest=false` (£0 net: the agency's first outsourced sale → `firstOutsourcedFree=true`; D-8.3) |
| **F3 external progression** | `d8-ext-director@d8extclient.staging` | `cmxzza7a9009swco0hyq3qcnu` (3 External Esplanade) | **RAISES NOTHING** — `willRaiseRequest=false` (ring-fenced: progressed by external business `D8 External Co`, `billedAtExchange` stays null — the agency was never billed) |

All three exchanged, 0 requests, 0 credits pre-test. On reversal, F2 should leave exactly one pending
£75 request + `billedAtExchange` KEPT; F4 and F3 should leave zero requests, zero credits, and
`billedAtExchange` unchanged (F4 keeps its £0 stamp; F3 stays null) — operational reversal only.

Note: the shared Prisma client was regenerated by a concurrent session (the two-worktree flip-flop) and
currently lacks the `BillingAdjustmentRequest` delegate; the staging DB is unaffected (all tables present)
and raw-SQL reads were used where needed. No regen performed here (to avoid disturbing the other session).

## D-8.5 completion-before-exchange safeguard — fixture prepared (2026-12-23)

Guard: `assertCompletionReversedBeforeExchange` (canonical, UI + MCP identical) throws
`REVERSE_COMPLETION_FIRST` ("Completion is recorded on this sale. Reverse completion first, then reverse
exchange.") when a reversal set includes an exchange code (VM19/PM26) while VM20 or PM27 is `complete`.

Isolated fixture — a self_managed flat-£50 sale taken through EXCHANGE **and** COMPLETION:
- Agency `D8 Completed (synthetic)` (`cmy00s5hm0000d2g4ium7syq2`); login
  **`d8-completed-director@d8completed.staging` / `password`**.
- Sale **`cmy00saq20005d2g4cvftcpa1`** — `5 Completion Close, Testington TE5 1NG`, self_managed flat-fifty,
  £300k. `status=completed`, `exchangedAt` + `billedAtExchange` set (£50, 11:01:37), `completionDate` set.
- Milestones: **VM19 + PM26 complete** (exchanged) and **VM20 + PM27 complete** (completed) → the guard
  precondition is satisfied. 0 adjustment requests, 0 credits pre-test.

Expected acceptance sequence:
1. **Reverse exchange first → BLOCKED.** Undoing the exchange step is refused with "Completion is
   recorded on this sale. Reverse completion first, then reverse exchange." No request raised; nothing changes.
2. **Reverse completion first → ALLOWED.** Undo the completion step (VM20/PM27); the file returns to the
   exchanged (not-completed) state.
3. **Then reverse exchange → PERMITTED.** Now the exchange reversal proceeds as normal: `exchangedAt`
   cleared, `billedAtExchange` kept, exactly one pending £50 adjustment request raised, no CreditNote.
