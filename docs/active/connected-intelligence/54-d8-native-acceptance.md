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
