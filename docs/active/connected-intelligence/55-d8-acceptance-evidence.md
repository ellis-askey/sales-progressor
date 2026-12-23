# D-8 acceptance evidence — ordinary UI + native MCP (staging, 2026-12-13)

> **CLOSED 2026-12-23 — see doc 59 for the formal Batch 4B + D-8 closure** (accepted outcomes, retained
> verification limitations, production release gates). This doc is the dated acceptance evidence trail.

Staging commit `b4135a13` (D-8 review-gap fixes). Fixtures: D8 Fifty agency, flat-£50 model.
Read-only DB verification; no mutations performed to record this.

## Test 1 — ordinary browser reversal (S1 `cmxm2c1mg000212a36kn8x9dw`) — PASS

Agency director undid the exchange step in the agent app. Modal showed the £50 fee + "does not remove
the fee" warning + awaiting-review confirmation. DB after:
- `exchangedAt` cleared; `billedAtExchange` retained (£300k basis, self_managed/flat_fifty → £50).
- exactly **1 pending** `BillingAdjustmentRequest`, requester `d8-fifty-director`, reason as entered, no CreditNote.
- VM19 + PM26 reversed; file returned to ready-to-exchange.

## Test 1 (native) — MCP reversal (S2 `cmxm2u2hg005f12a3rhdgxnlr`) — PASS

Executed via the connector, approval `77e43694-6d51-4a4f-9b84-701277fe4687`, executed 19:07:47 UTC.
Read-only DB verification:

| Check | Result |
|---|---|
| `exchangedAt` cleared | `null` ✓ |
| `billedAtExchange` + £50 obligation retained | set 17:01:12; £300k basis `self_managed/2027-01_flat_fifty` ✓ |
| Exactly one pending adjustment, episode-bound | 1 pending; `chargedAt` 17:01:12.084 **== `billedAtExchange`** ✓ |
| Exact supplied reason + requester | *"Exchange was recorded in error. The solicitors have confirmed that contracts have not yet exchanged."*; `requestedByUserId = d8-fifty-director` ✓ |
| No CreditNote / additional charge | CreditNote count **0** ✓ |
| Both reversal decisions linked to the approval | `EvidencePositionDecision` for `milestone:VM19` + `milestone:PM26`, `decidedState=reversed`, `approvalRef = 77e43694-…` ✓ |
| Approval consumed | `McpApproval.status = executed`, `executedAt = 19:07:47 UTC` ✓ |

## S1 (UI) vs S2 (MCP) parity — IDENTICAL financial outcome

| | exchanged cleared | billed retained | basis | open requests | fee | credits |
|---|---|---|---|---|---|---|
| **S1 (UI)** | yes | yes | £300k | 1 | £50 | 0 |
| **S2 (MCP)** | yes | yes | £300k | 1 | £50 | 0 |

Operational reversal immediate; £50 charge retained; exactly one episode-bound review request raised;
no credit/no re-charge — the same result through both surfaces. The only difference is provenance: the
MCP decisions carry `approvalRef` + a consumed `McpApproval`; the UI decisions are direct.

## Execution disclosure gap (recorded — NOT fixed here)

Two gaps in the MCP **execution** response (the preview is correct; these are at execute time):
1. **No adjustment-creation confirmation.** `undo_milestone`'s success response reports the milestone
   undo ("Undone …") but does **not** confirm that a £50 `BillingAdjustmentRequest` was created and is
   awaiting TSP review. The user/agent sees the operational result, not the financial consequence that
   actually occurred. (The preview disclosed it; the execution response should too.)
2. **Generic milestone decision reason.** The `EvidencePositionDecision` rows for the reversal record a
   generic `undo`/`manual` basis rather than the user's supplied reversal reason. The real reason IS
   captured on the `BillingAdjustmentRequest`, but the append-only milestone decision history does not
   carry it — a reader of the decision log sees "undo", not why.

Both are retained for the consolidated Batch 4B correction pass, alongside F-4B-2, the VAT-disclosure
question, and the unverified dark-mode / blank-reason browser checks.

## Command Centre + agency decision acceptance — PASS (2026-12-14)

Prerequisite: a 2026-12-13 deploy incident dropped the `BillingAdjustmentRequest` table (an isolated
`db push --accept-data-loss` against a subset schema); the table + enum + partial-unique were restored
and the two £50 requests recreated through canonical services (bound to the original charge episodes,
surviving reversal-decision evidence preserved). Durable safeguards shipped (no `--accept-data-loss`,
raw-constraint re-apply, post-sync verification) and proven on staging `b6d68c61` (deploy `559bdqd4k`):
the table + partial-unique survived the deploy's db push.

Decisions taken in the Command Centre + agency portal; read-only DB verification afterwards:

**S1 — APPROVED (uninvoiced charge cleared)**
- request `status=approved`, `clearedBilling=true`, `resultCreditNoteId=none`; decision reason recorded;
  `AdminAuditLog`: 1 row `billing_adjustment.approved` (pending→approved) with the reason.
- `billedAtExchange` **CLEARED (null)** + `priceAtExchange` released (D-8.1) → the £50 obligation is removed.
- **No CreditNote** (uninvoiced → cleared, not credited). Sale operationally unexchanged (`exchangedAt` null).

**S2 — DECLINED after info request (charge stands)**
- info-request round-trip: `AdminAuditLog` `billing_adjustment.info_requested` (admin asked for written
  solicitor confirmation) → agency responded (`requesterResponse` recorded, 09:44:20) → `billing_adjustment.declined`.
- request `status=declined`, `clearedBilling=false`, `resultCreditNoteId=none`; both admin reasons + the
  agency response retained.
- `billedAtExchange` **RETAINED** (17:01:12.084) + `priceAtExchange` £300k → the **£50 obligation stands**.
- **No CreditNote**; no financial mutation. Sale operationally unexchanged (`exchangedAt` null).

**Integrity:** exactly one request per sale (no duplicates); zero CreditNotes; the only financial change
was S1's authorised clear; S2's charge untouched. Agency sees "Approved. The charge was cleared." (S1)
and "Declined. The charge stands." (S2). The full D-8 lifecycle — reverse → raise → review → info-request
→ respond → decide — is verified through both the ordinary UI and native MCP, with identical financial
semantics. Billing/payment remain production-only; staging simulated the lifecycle with no real invoices,
payments or customer communications.

## D-8.1 reconfirm after approval — PASS (S1, 2026-12-14)

Exchange reconfirmed on S1 through the ordinary browser UI after the approved adjustment. Read-only DB:
- Both exchange milestones **complete** (VM19 + PM26); `exchangedAt` populated (2026-12-14 10:09:13.346).
- **Fresh `billedAtExchange`** (2026-12-14 10:09:13.346) — **distinct** from the original cleared episode
  (2026-12-13 16:47:19.411); basis `self_managed / flat_fifty`, £300k → a **new £50 obligation**.
- The previous **approved adjustment is intact** and still bound to the **original** charge episode
  (`chargedAt` 16:47:19.411, `clearedBilling=true`, no credit) — the reconfirm did not alter it.
- **Exactly one** adjustment request (no new/duplicate request raised by the reconfirm), **no CreditNote**,
  **no duplicate charge** (the old episode was cleared at approval; this is a fresh distinct charge — D-8.1).
- **S2 unchanged**: still declined, `billedAtExchange` 17:01:12.084 retained, unexchanged, 0 credits.

D-8.1 confirmed end-to-end: approving released the obligation so a genuine reconfirm re-charges on a new
episode, with the historical approved adjustment preserved against the original episode.

## D-8.2 reconfirm auto-withdraws the OPEN request — PASS (S1, browser 2026-12-14; verified read-only 2026-12-21)

Founder ran the ordinary browser test on S1: reverse exchange, then reconfirm **while the new pending
request still stood**. The timeline shows the cycle was run **twice** (benign — it strengthens the
result; the invariants held both times and the DB partial-unique guaranteed never two OPEN at once):

| Request | episode | created | status → | by |
|---|---|---|---|---|
| `cmxn2gc2f` | **E1** 16:47:19.411 | 14 Dec 09:24 | **approved** 09:47 | superadmin (D-8.1, preserved) |
| `cmxn6lxzb` | **E2** 10:09:13.346 | 14 Dec 11:20:50 | **withdrawn** 11:21:01 | `null` (system, on reconfirm) |
| `cmxn9ztc6` | **E2** 10:09:13.346 | 14 Dec 12:55:36 | **withdrawn** 12:56:05 | `null` (system, on reconfirm) |

Both withdrawals carry `statusChangedById = null` and `decisionReason = "Exchange re-confirmed —
adjustment no longer applicable"` (the `withdrawOpenExchangeAdjustments` path, not a human decision).

Read-only DB after (2026-12-21):
- Both exchange milestones **complete** (VM19 + PM26; VM18 gate complete); `exchangedAt` **populated**
  (2026-12-14 12:56:05.362 — the last reconfirm).
- **`billedAtExchange` = E2 (2026-12-14 10:09:13.346) RETAINED UNCHANGED.** The obligation was never
  released (the requests were *withdrawn*, not *approved*), so reconfirm did **not** mint a new episode
  and did **not** re-charge — the exact contrast with D-8.1, where approval had cleared E1 so the
  reconfirm created a fresh E2. `exchangedAt` (12:56:05) ≠ `billedAtExchange` (10:09:13): operational
  re-stamp without a new charge.
- **OPEN (pending/info_requested) requests = 0** — the new request auto-withdrew on reconfirm.
- **Exactly one current £50 billing obligation** (E2; £300k basis `self_managed / flat_fifty`).
- **Historical E1 approved adjustment preserved** (status approved, `clearedBilling=true`, bound to the
  original episode, no credit) — untouched by either cycle.
- **No duplicate charge** (a single E2 `billedAtExchange` value across two reconfirms) and **no CreditNote** (0).
- **Partial-unique `BillingAdjustmentRequest_open_per_charge_uq` present on staging** with the correct
  definition — survived every intervening deploy (14 → 21 Dec). Cycle-1's request was withdrawn (11:21)
  before cycle-2's was created (12:55), so the one-OPEN-per-episode invariant was never breached.
- **S2 unchanged**: still declined, `billedAtExchange` 17:01:12.084 retained, operationally unexchanged, 0 credits.

D-8.2 confirmed: reconfirming while a reversal request is still open auto-withdraws it and leaves the
existing charge episode standing — no re-charge, no duplicate, no credit — with the historical approved
adjustment intact.

## D-8 issued-invoice credit — PASS (S3, browser 2026-12-23; verified read-only)

S3 (`cmxx87e4s0005twgvlat9txxf`, D8 Invoiced synthetic agency, VAT-registered @20%) was exchanged with
its £50 charge on an **issued** invoice (`cmxx8fwkp…`, Dec 2026, line `in_house_fee` 4167 + VAT 833 =
5000). The agency director reversed exchange in the browser, then a Command Centre superadmin APPROVED.
Read-only DB:

| Check | Result |
|---|---|
| Exactly one CreditNote, 5000p (£50.00) | ✓ 1 credit, `amountPence=5000` |
| Credit == issued `InvoiceLine.totalPence` incl the 833p VAT | ✓ line total 5000 (4167 + 833); credit = 5000, read from the line, **not recomputed** |
| Credit linked to transaction + adjustment request | ✓ `CreditNote.transactionId=S3`; `request.resultCreditNoteId=CreditNote.id` |
| Credit→invoice linkage | `appliedToInvoiceId=null` by design — approval creates the credit; accrual applies it to a **building** invoice later (the Dec invoice is issued/immutable). The issued invoice is recorded on `request.snapshotInvoiceId`. Not a defect. |
| Original issued invoice + line unchanged | ✓ status `issued`, line 4167/833/5000, only an `in_house_fee` line (no `credit_applied` added to the immutable issued invoice) |
| `billedAtExchange` cleared | ✓ null (also `priceAtExchange` released — D-8.1) |
| `exchangedAt` remains null | ✓ |
| Approved with exact admin reason | ✓ "Exchange was confirmed in error. A full credit of the original £50 invoiced exchange fee is authorised." |
| AdminAuditLog | ✓ `billing_adjustment.approved`, `after={status:approved, outcome:credited, amountPence:5000, creditNoteId:…}`, reason recorded |
| No cash refund / Stripe op / duplicate credit | ✓ `stripeInvoiceId` unchanged (synthetic); agency total CreditNotes = 1; no Stripe mutation |
| S1 / S2 unchanged | ✓ S1 (approved:1 + withdrawn:2, billed E2, 0 credits); S2 (declined:1, billed, unexchanged, 0 credits) |

The issued-invoice branch of `approveBillingAdjustment` is confirmed end-to-end: it credits the ACTUAL
frozen issued line (gross, incl VAT), never recomputes, leaves the issued invoice immutable, and releases
the obligation.

### Presentation findings (retained for the consolidated Batch 4B correction pass — NOT fixed here)
- **F-4B-P1 — VAT rounding in the UI.** The disclosed VAT shows as **£8** rather than **£8.33** (the
  stored `vatPence=833` is correct; the display rounds to whole pounds).
- **F-4B-P2 — Requester identity.** The adjustment requester is shown as a **database ID**, not the
  person's name (name resolution missing on the Command Centre / agency surface).
- **F-4B-P3 — Credit reference without amount.** The credit note reference is displayed **without the
  actual credited amount** (£50.00), so a reviewer can't see the value inline.

## Remaining billing-model reversals — PASS (F2/F4/F3, browser 2026-12-23; verified read-only)

Agency directors reversed exchange on each model fixture. Read-only DB after:

**F2 legacy (`cmxzz0csk…`, 2 Legacy Lane)** — PASS
- `exchangedAt` cleared; VM19 + PM26 `EvidencePositionDecision` `decidedState=reversed`.
- `billedAtExchange` **retained** (10:11:38.050) → the **£75** obligation stands.
- **Exactly one pending** `BillingAdjustmentRequest`, `chargedAt == billedAtExchange` (episode-bound),
  `snapshotFeeAmountPence=7500` (£75, the legacy fixed fee — not £50), reason + requester retained.
- **No CreditNote.** (Requester on this one is the superadmin account — the reversal was done from the
  admin login, which can reach any sale; the reason is captured regardless.)

**F4 first-outsourced-free (`cmxzz5b7i…`, 4 Firstfree Field)** — PASS
- `exchangedAt` cleared; VM19 + PM26 reversed.
- **First-outsourced-free entitlement preserved**: `firstOutsourcedFree=true`, `freeReason=first_outsourced_free`.
- **Zero** adjustment requests, **no** additional charge, **no** CreditNote (£0 net → D-8.3 raises nothing).

**F3 external progression (`cmxzza7a9…`, 3 External Esplanade)** — ring-fence PASS; one fixture gap noted
- `exchangedAt` cleared; VM19 + PM26 reversed. `progressionBusinessId` set (`D8 External Co`).
- **No agency exchange charge** (`billedAtExchange` null), **no** adjustment request, **no** CreditNote —
  the agency ring-fence holds exactly as designed.
- **Fixture gap (NOT a reversal defect):** `businessPerSaleChargedAt` is null, so the "external £5-at-add
  retained" check could not be positively demonstrated. The fixture attached `progressionBusinessId`
  *after* `createTransaction` (to avoid the external card-gate), so the add-time £5 stamp was never
  written. Exchange reversal provably **cannot** alter `businessPerSaleChargedAt`
  (`reverseExchangeOperational` touches only `exchangedAt`; `maybeStampExchange` writes that field only
  for migrated files) — so the external £5 is structurally untouched by reversal. A positive
  demonstration would need F3 rebuilt with `progressionBusinessId` supplied at creation.

**Reversal decision reason** on all three reads generic `undo` (basis `manual`) on the
`EvidencePositionDecision` rows — the real reason lives on the `BillingAdjustmentRequest` (F2) — the same
execution-disclosure finding already retained for the correction pass; no new issue.

**S1 / S2 / S3 unchanged:** S1 (approved:1 + withdrawn:2, billed E2); S2 (declined:1, billed, unexchanged);
S3 (approved:1, 1 credit, billed null, unexchanged — its post-approval state).

## D-8.5 completion-before-exchange safeguard — PASS (5 Completion Close, browser 2026-12-23)

Sale `cmy00saq20005d2g4cvftcpa1` (self_managed flat-£50), exchanged + completed. Founder confirmed the
browser flow: exchange reversal was BLOCKED while completion stood; completion was reversed; then exchange
was reversed. Read-only DB after:
- **All four milestones reversed**: VM19/PM26 (exchange) + VM20/PM27 (completion) no longer complete
  (VM19/PM26 available, VM20/PM27 locked); `EvidencePositionDecision` `decidedState=reversed`, seq=2 on all four — history preserved.
- **Status back to `active`** (ready-to-exchange); `exchangedAt` cleared.
- **£50 obligation retained on the original charge episode** (`billedAtExchange` 11:01:37.306 unchanged).
- **Exactly one pending £50 adjustment request**, `chargedAt == billedAtExchange` (episode-bound),
  `snapshotFeeAmountPence=5000`, reason retained ("Completion and exchange were recorded in error…"),
  requester = the completed-sale director. **No CreditNote**, no duplicate charge.
- **All other fixtures unchanged**: S1 (approved:1+withdrawn:2), S2 (declined:1), S3 (approved:1 + 1 credit),
  F2 (pending:1 £75), F4 (0 reqs), F3 (0 reqs).

The D-8.5 safeguard is confirmed: exchange cannot be reversed while completion is confirmed, and reversing
completion first permits the exchange reversal (which then raises the £50 request as normal).

**Deviation noted — `completionDate` NOT cleared** (retained 2026-12-20). This is most likely correct —
the *agreed* completion date persists when the completion milestone is un-confirmed (the file returns to
awaiting-completion with the date still agreed), and it is not a financial-safeguard field. Attribute with
care: the fixture set `completionDate` directly as a precondition for completing VM20/PM27, so this run
cannot fully isolate reversal-flow behaviour from the fixture value. Flagged for the correction-pass review
as an UNVERIFIED presentation/semantic point, not a confirmed defect.
