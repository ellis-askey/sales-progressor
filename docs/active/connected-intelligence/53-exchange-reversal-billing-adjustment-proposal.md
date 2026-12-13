# Exchange reversal → billing adjustment — founder-level commercial decision D-8 + proposal

**Status 2026-12-13: PROPOSAL for founder review. NOT implemented, NOT deployed.** Batch 4B native
acceptance is PAUSED at step 6A (no synthetic invoice issued; the automatic-credit-note reverse test is
held). This supersedes the previous auto-billing-reversal behaviour for exchange, pending approval.

Preserved unaffected: all completed Batch 4B acceptance evidence (doc 52 §9–13), F-4B-1 (closed),
F-4B-2 (open), and the recorded disclosure/reporting findings.

---

## D-8 (founder, 2026-12-13) — reversing exchange no longer auto-reverses billing

**Confirming exchange creates the billing obligation. Reversing exchange corrects the OPERATIONAL
position only — it must no longer automatically remove a charge, raise a credit note, or refund an
agency.** Operational reversal and financial reversal become SEPARATE actions: the user reverses the
sale position immediately (no wait for financial approval); where a real agency charge exists, a
**billing adjustment request** is submitted to TSP and reviewed by a superadmin in the Command Centre,
who approves (removes the uninvoiced charge, or raises a credit note against an issued invoice, via the
existing canonical financial services) or declines (the charge stands). An agency or external
progression business can never approve its own adjustment. Strategic frame: priority is the 2027
software business; new TSP-managed outsourced progression is being discontinued (existing files
complete), so legacy billing must stay supported with NO unnecessary expansion.

---

## 1. Current behaviour and affected services (audited 2026-12-13)

- **No separate financial ledger.** The exchange liability lives as columns on `PropertyTransaction`:
  `billedAtExchange` + the frozen basis `priceAtExchange`, `serviceTypeAtExchange`, `pricingVersion`,
  `firstOutsourcedFree`/`freeReason`. The monthly accrual cron (`lib/billing/accrual.ts`) materialises
  these into `Invoice`/`InvoiceLine`, keyed entirely on `billedAtExchange` within the London billing
  month. `running-total.ts` shows the live pipeline off the same field. **So the charge "is" the
  `billedAtExchange` stamp until it is invoiced.**
- **Operational vs financial are field-separated** on the row: `exchangedAt` (every exchange, incl.
  trial) is operational; `billedAtExchange` (only when it bills) is financial. A trial/free/external
  file exchanges without billing.
- **`maybeStampExchange`** (`lib/services/billing-trigger.ts`) sets `exchangedAt` always; sets
  `billedAtExchange` only on the first-outsourced-free (£0 net, flagged) + normal-bill branches;
  ring-fences external progression (never sets `billedAtExchange`; stamps the business's own
  `priceAtExchange`/`businessPerSaleChargedAt`).
- **`handleExchangeReversal`** (`lib/services/billing-reversal.ts`) is the ONLY place `exchangedAt` is
  cleared (lines 68–74) AND the ONLY place billing is reversed: branch (a) pre-invoice clears
  `billedAtExchange`/`priceAtExchange`; branch (b) post-invoice writes a `CreditNote` for the gross
  `computeFee`. Never touches `businessPerSaleChargedAt` (the external £5-at-add). Called from exactly
  two sites — `executeUndoMilestone` and `reverseMilestoneWithCascade` (both `lib/services/milestones.ts`,
  inside the reversal `$transaction`) — and BOTH are reached identically by the UI and the MCP 4A
  reverse/undo bridge. **The operational reversal (milestone-state reverts, re-locks, gate re-check)
  already lives OUTSIDE this helper; the helper contributes only the `exchangedAt` un-stamp + the
  billing reversal.** The seam is `billing-reversal.ts:76` (above = operational/keep; below = financial/
  replace).
- **Referral un-earn** (`unflipReferralEarnedForMilestone`) is keyed on PM5/VM20/PM27, never VM19/PM26,
  and only flips `earned→pending` (never a `received` fee) — exchange reversal does not touch referrals.
- **Reversal UX today** (`UndoMilestoneModal`) shows mode + progress %, **no reason field, no billing
  consequence** — the de-bill/credit happens silently server-side. `getUndoImpact` carries no billing
  fields.
- **Command Centre** `/command/money` workspace (superadmin-only, `commandDb` full-access, 2FA/step-up)
  surfaces revenue/invoices (`lib/command/revenue.ts`) and has the **Quote-request inbox** as a working
  review-and-act queue (`QuotesTab` + `app/actions/quote-requests.ts` decision actions +
  `recordAdminAction`→`AdminAuditLog`). No billing-adjustment/reversal concept exists anywhere.
- **No existing request/approval model for billing.** `CreditNote` is a system-written side-effect with
  no status/approver. Lifecycle precedents to mirror: `McpApproval` (proposed→approved/rejected→executed)
  and `QuoteRequest` (status + statusReason + statusChangedAt/ById).

**Affected services:** `billing-reversal.ts` (split), the two reversal call sites in `milestones.ts`,
the MCP 4A reverse/undo tools + disclosures, `UndoMilestoneModal` + undo actions/impact, accrual's
orphan-line sweep (depends on `billedAtExchange` clearing — must stay consistent), and the Command
Centre Money workspace. `maybeStampExchange`, `computeFee`, accrual/issuance, and the external £5-at-add
are REUSED unchanged.

## 2. Proposed canonical architecture

**Principle: split `handleExchangeReversal` at line 76.** Keep the operational un-stamp; remove the
automatic financial reversal from the reversal path; replace it with "raise a billing adjustment
request" when — and only when — a real >£0 agency charge exists.

- **`reverseExchangeOperational(tx, transactionId, code)`** (extracted from `handleExchangeReversal`
  lines 68–74): clears `exchangedAt` only. Always runs in the reversal `$transaction`. No financial
  effect. (Milestone-state reverts stay where they already are.)
- The two reversal call sites stop calling the financial branches. Instead, after the operational
  reversal commits, if `billedAtExchange` is set AND the net agency fee is >£0 (i.e. a chargeable
  agency file — not trial/self/demo/external/first-free-£0), **create a `BillingAdjustmentRequest`
  (status `pending`)** capturing the frozen fee basis. `billedAtExchange`/`priceAtExchange` are **left
  in place** → the charge keeps invoicing normally until TSP decides. (Audit confirms: not clearing
  them simply leaves the charge; accrual re-materialises the line.)
- **TSP approval executor** (Command Centre, superadmin, `commandDb`) REUSES the exact existing branch
  logic, now behind approval: approve → if the charge is still uninvoiced, clear `billedAtExchange` +
  `priceAtExchange` (branch-a logic) so accrual drops the line AND a later genuine reconfirm re-charges;
  if already on an issued invoice, write a `CreditNote` for the gross `computeFee` (branch-b logic) AND
  clear `billedAtExchange` (so the file is off TSP's forward books and a genuine reconfirm re-charges —
  see §7). Decline → leave everything intact. All via the canonical `computeFee`/`CreditNote` — no new
  billing math.
- **MCP + UI parity:** both reverse through the same split helper → both raise the request → neither
  removes billing automatically. The MCP preview/response discloses this (see §5). Approval is Command
  Centre-only; there is NO MCP tool to approve an adjustment.

## 3. Proposed user journey (ordinary TSP UI + MCP)

Reversing an exchanged, chargeable file:
1. Explain the **operational** consequences (as today: steps reverted, gate re-locks, position
   corrected) — unchanged.
2. **Require a reason** for reversing exchange (new; `UndoMilestoneModal` gains a required reason field;
   `executeUndoMilestoneAction` + `getUndoImpact` gain a reason param + a billing-consequence field).
3. **Show the applicable billing consequence subject to permissions** — reuse the F-4B-1 permission-
   aware `describeExchangeBilling` disclosure (agency sees the exact fee; non-agency scopes see the
   permission-appropriate line).
4. State plainly: **"Reversing exchange does not remove the exchange fee. A billing adjustment request
   will be sent to TSP for review."**
5. On confirm: operational reversal proceeds immediately (no wait); a `BillingAdjustmentRequest` is
   submitted automatically where a charge exists; the user sees **"billing adjustment awaiting TSP
   review."** No financial approval blocks the operational correction.

## 4. Command Centre workflow

New **Billing adjustments** tab in `/command/money` (mirrors the Quote-request inbox):
- **Queue** (`commandDb.billingAdjustmentRequest`, status-filtered `pending/info_requested/approved/
  declined/withdrawn`), mirroring `QuotesTab` (ParamTabs + TableShell + StatusBadge + stale-pending
  banner).
- **Each request shows:** agency + property; the original exchange confirmation + fee (frozen basis:
  amount, VAT, serviceType, pricingVersion, fee tier); applicable invoice info (building vs issued +
  invoice id); requesting user; reason + supporting info; exchange/reversal history; current billing +
  adjustment status.
- **Decision actions** (`app/actions/billing-adjustments.ts`, mirroring `quote-requests.ts`:
  `requireSuperadmin` → load before → `commandDb` update → `recordAdminAction` →
  `revalidatePath("/command/money")`): **approve** (apply the canonical financial reversal per §2),
  **decline** (charge stands), **request info** (status only). Every decision writes an `AdminAuditLog`
  row (`targetType: "BillingAdjustmentRequest"`), permanently auditable via System → Monitoring → Audit
  (which already greens the `approved` action badge).

## 5. MCP parity + safeguards

- MCP reverse/undo (4A) raises the request exactly as the UI does; the **preview + execute response
  must state** that reversing corrects the sale position but does NOT auto-reverse billing, and that a
  billing adjustment request has been/will be submitted to TSP — on BOTH carriers.
- Existing 4A safeguards intact: human approval of the REVERSAL, connection-bound single-use approvals,
  compound stateVersion/ABA, tenant isolation, D-6 fail-closed, append-only EvidencePositionDecision.
- **An agency or external progression business can never approve its own financial adjustment** — there
  is no MCP approval tool; approval is Command Centre superadmin-only (`requireSuperadmin` + `commandDb`).
- The billing-adjustment request + decisions have their own append-only `AdminAuditLog` trail, separate
  from the operational EvidencePositionDecision history.

## 6. Financial scenario matrix

| Scenario | Operational | Financial (new behaviour) |
|---|---|---|
| Reverse before invoicing | `exchangedAt` cleared; steps reverted | charge STAYS (`billedAtExchange` kept); `pending` request raised; charge keeps building until TSP decides |
| Reverse after invoicing | as above | issued charge STAYS; `pending` request raised; approve → CreditNote (gross fee) + clear `billedAtExchange` |
| Reconfirm while request pending | re-exchanges (`exchangedAt` set) | `billedAtExchange` still set → NULL-guard blocks a 2nd stamp → ONE charge; pending request auto-withdrawn (decision D-8.2) |
| Reconfirm after decline | re-exchanges | charge never removed → one charge stands |
| Reconfirm after approval | re-exchanges | approval cleared `billedAtExchange` → reconfirm re-stamps → a fresh single charge (no free re-exchange — decision D-8.1) |
| Multiple reversals / repeat requests | each reverts position | one-pending-request-per-tx dedup; no duplicate charge, no duplicate credit |
| First-outsourced-free (£0 net) | reverts | NO request (nothing to adjust); `billedAtExchange` kept, nets £0; reconfirm no-ops |
| Standard £50 flat-fifty / sliding-scale fee | reverts | request for the exact `computeFee`; approve removes/credits it |
| Individual/tiered pricing | reverts | `computeFee` + pricingVersion + agency override honoured via the frozen basis |
| Legacy outsourced fixed fee | reverts | `computeFee` legacy branch honoured; supported, no expansion |
| External progression business | reverts; `exchangedAt` cleared | NO agency charge ever → NO request; **£5-at-add (`businessPerSaleChargedAt`) untouched** |

## 7. Edge cases & abuse prevention

- **Free re-exchange after a post-invoice credit (key risk):** if approval only wrote a CreditNote and
  kept `billedAtExchange`, a reconfirm's NULL-guard would block a new charge → the agency re-exchanges
  having netted to £0. **Mitigation (decision D-8.1):** approving ANY reversal clears `billedAtExchange`
  (the CreditNote handles the already-invoiced money); a genuine reconfirm then re-stamps a fresh charge.
- **Duplicate requests / credits:** one `pending` request per transaction (service-level transactional
  guard; optional DB partial-unique as hardening — raw SQL, needs manual staging apply per Law 3 / the
  db-push caveat). Reuse the existing unapplied-`CreditNote` dedup guard so approval never double-credits.
- **Pending request on reconfirm (decision D-8.2):** auto-withdraw a `pending` exchange-reversal request
  when the file is re-exchanged (the reason to adjust is gone); record the withdrawal in the audit.
- **£0-net files raise no request** (decision D-8.3): trial/self/demo/external/first-free never had a
  real agency charge, so no adjustment is needed; operational reversal only.
- **Only a real >£0 agency charge triggers a request** — external ring-fence confirmed never raises one
  and never touches the £5-at-add.
- **`maybeReopenCompletedTransaction`** (runs post-reversal) reasons today about "don't strand a
  completed file with a billing reversal against it" — review its comment premise under the new design
  (it governs status reopen, not billing); likely unaffected but confirm.
- **Idempotent approval:** the Command Centre approve executor must be idempotent (re-approve = no
  second credit/clear) — guard on request status + the unapplied-credit lookup.

## 8. Required schema / permission / service changes

- **Schema (additive):** new `BillingAdjustmentRequest` model — `id, agencyId→Agency, transactionId→
  PropertyTransaction, kind("exchange_reversal"), milestoneCode, status(pending|approved|declined|
  info_requested|withdrawn), frozen basis {feeAmountPence, vatPence, serviceTypeAtExchange,
  priceAtExchange, pricingVersion, firstOutsourcedFree}, invoiceId? (if already invoiced at request),
  requestedByUserId, reason, supportingInfo?, decisionReason?, statusChangedAt?, statusChangedById?,
  resultCreditNoteId?, createdAt, updatedAt`, indexes on `(agencyId)`, `(transactionId)`, `(status)`.
  Pure additive table + nullable columns + ordinary indexes → reaches staging via `db push`. The
  one-pending-per-tx partial-unique (optional hardening) is raw SQL → manual staging apply.
- **Permissions:** raising a request = the existing reverse permission (agency/assigned/business, own
  files). Approving = **superadmin-only** (`requireSuperadmin` + `commandDb`), never the agency/business,
  never via MCP.
- **Services:** split `handleExchangeReversal` (operational-only + request-raise); new
  `app/actions/billing-adjustments.ts` (superadmin decisions, reuse `computeFee`/`CreditNote`/branch-a
  clear); extend `UndoMilestoneModal` + undo action/impact (reason + billing disclosure + "awaiting
  review" confirmation); MCP reverse/undo disclosures updated; a new `BillingAdjustmentsTab` + queue
  loader. Reuse `recordAdminAction`, the Quote-inbox UI primitives, `describeExchangeBilling`
  (permission-aware disclosure).

## 9. Implementation & focused acceptance plan (on approval)

Incremental slices, isolated worktree, staging-first, focused tests only:
1. Split `handleExchangeReversal` → operational-only; stop auto-reversing billing; raise the request
   (behind a flag if desired). Focused: reversal leaves `billedAtExchange` intact; request created for
   >£0 agency files; none for £0-net/external; `exchangedAt` still cleared; £5-at-add untouched.
2. `BillingAdjustmentRequest` model + migration (staging db-push; manual-apply any raw SQL).
3. Command Centre Billing-adjustments tab + decision actions + audit; approve applies branch-a clear /
   branch-b credit idempotently; decline leaves intact. Focused: the full §6 scenario matrix incl. the
   reconfirm abuse vectors (D-8.1/D-8.2), duplicate-request/credit prevention, legacy/tiered/first-free,
   external ring-fence + £5 preservation.
4. UX reason + billing disclosure + "awaiting review"; MCP disclosure parity.
5. Native acceptance: reverse (request raised, no auto-credit) → Command Centre approve/decline →
   verify the financial outcome + audit; the reconfirm scenarios.

## 10. Founder decisions still required

- **D-8.1** Approving a reversal clears `billedAtExchange` (post-invoice: plus a CreditNote), so a
  genuine reconfirm re-charges and there is no free re-exchange. **(Recommended — prevents the abuse
  vector.)**
- **D-8.2** Reconfirming exchange auto-withdraws a still-`pending` adjustment request. **(Recommended.)**
- **D-8.3** No adjustment request is raised for £0-net files (trial/self/demo/external/first-free) —
  operational reversal only. **(Recommended.)**
- **D-8.4** Scope now = exchange only (VM19/PM26). Completion reversal (VM20/PM27) currently un-earns
  referrals (`earned→pending`, never `received`) — confirm that stays automatic (not a TSP-approved
  adjustment), since it's not an agency software charge. **(Recommended: leave as-is.)**
- **D-8.5** Whether reversing a COMPLETED, exchanged file first requires undoing completion (operational
  prerequisite) — confirm the expected operational flow (not a billing question).

---

## 11. Architecture resolution (pre-coding, 2026-12-13) — charge identity, historical lines, reconfirm

Founder approved D-8.1–8.5 + 10 safeguards. Audited the billing engine to resolve the three named
ambiguities before coding. Facts (anchors in the audit):

### Charge-episode identity (safeguard 3)
There is NO persisted per-charge id. A charge episode is identified by **(transactionId, `billedAtExchange`
value, billingMonthStart(billedAtExchange))**. `billedAtExchange` is a fresh `now()` per stamp, NULL-
guarded, cleared on approval (D-8.1) → a re-exchange mints a new timestamp = a new episode.
**Resolution:** a `BillingAdjustmentRequest` captures `chargedAt` (= the `billedAtExchange` value at
request time) + `billingMonthStart` + `transactionId` as the charge-episode key. At APPROVAL, the tx's
current `billedAtExchange` MUST still equal `chargedAt`; if it is null (already resolved) or a different
timestamp (reversed+reconfirmed into a new episode), the request is STALE → refused/withdrawn. This is
what prevents a credit landing on the wrong/reused episode.

### Historical invoice integrity (safeguards 2 + 6)
A BUILDING invoice line is RE-COMPUTED every accrual run (not frozen); only an ISSUED invoice's line is
frozen. The current branch-(b) credit RECOMPUTES via `computeFee` — **that is the bug safeguard 2
forbids.** **Resolution:** the branch is decided at APPROVAL, not request time (an invoice may have
issued in between — safeguard 6):
- Invoice for (agency, chargedAt-month) is ISSUED → **read the ACTUAL issued InvoiceLine**
  (invoiceId + transactionId + fee-kind) and credit its EXACT stored `totalPence`/`vatPence` — never
  recompute. Then clear `billedAtExchange` (D-8.1).
- Uninvoiced (building/absent) → clear `billedAtExchange` + `priceAtExchange`; accrual drops/re-derives
  the building line. No CreditNote (no frozen original exists to credit).

### Reconfirmation (D-8.1 / D-8.2)
Reversal no longer clears `billedAtExchange`, so a reconfirm-while-open is NULL-guarded → no second
charge; the open request is auto-withdrawn on reconfirm (D-8.2, audited). After an APPROVED adjustment
(billedAtExchange cleared), a reconfirm stamps a NEW episode → a fresh, single charge + new line; the
old charge/credit are historical and untouched (no reuse, no corruption).

### Atomicity + DB dedup (safeguards 1 + 4)
Request creation runs INSIDE the reversal `$transaction` (UI + MCP) → atomic with the operational
reversal. DB-level dedup: a **partial-unique index on (transactionId, chargedAt) WHERE status IN
('pending','info_requested')** — raw SQL, so it is applied + validated MANUALLY on staging (db push
does not run migration SQL). Service-level transactional guard in addition.

### MATERIAL FINDING — Boardwalk marginal monthly pricing does NOT exist (verification priority 10)
The billing engine prices every exchange PER FILE via `computeFee` (sale-price bands / flat-£50 /
legacy / self-£0). There is **no marginal monthly tiered pricing** ("first 30 £50, 31–60 £40, 60+ £30")
and no infrastructure for it (no per-month aggregate/count/sequence input). It is net-new and NOT part
of D-8. **D-8 is designed to be forward-compatible with it** — because the credit reads the ACTUAL
issued line amount (never recomputes) and uninvoiced removal lets accrual re-derive the month — so when
marginal pricing lands, adjustments stay correct with no rework. But **D-8 cannot be VERIFIED against
Boardwalk marginal pricing until that pricing is built**; priority-10 Boardwalk verification is deferred
with that dependency noted. The other priority-10 models (£50 flat, individual/legacy per-file, external
£5-at-add) exist and WILL be verified.

---

## 12. Implementation status — financial core (2026-12-13, commit `71d69f43`, NOT deployed)

Founder answers applied: Boardwalk marginal pricing DEFERRED (build forward-compatible); **financial
core first, surfaces next**. Core implemented + verified locally on `mcp/phase4-batch-4b`; no deploy,
no Stripe, no real invoice. Batch 4B native acceptance remains paused at step 6A.

**DONE + verified (embedded disposable Postgres):**
- Schema: `BillingAdjustmentRequest` model + enums + relations + migration (additive table via db push;
  the partial-unique "one OPEN request per (transactionId, chargedAt)" is raw SQL needing MANUAL
  staging apply + validation — safeguard 4).
- `lib/services/billing-adjustment.ts`: reverseExchangeOperational / raiseExchangeReversalAdjustment /
  approve / decline / requestInfo / withdrawOpenExchangeAdjustments. Branch-at-approval, credit the
  ACTUAL issued line (never recompute — safeguards 2 + 6, forward-compatible with marginal pricing),
  charge-episode stale-guard (3), always-clear-on-approve (D-8.1), transactional + idempotent (5),
  £0-net + external skip + £5-at-add preserved (D-8.3), atomic request-raise in the reversal tx (1).
- Reversal rewire (UI + MCP via the canonical services); D-8.2 reconfirm auto-withdraw (atomic,
  safety-critical); D-8.5 completion-before-exchange guard (canonical → UI + MCP).
- Verification: `phase4-d8-verify` 18/18 (full scenario matrix + safeguards incl. credit=actual-line
  11111 not a recompute); `phase4a-ui-parity` 44/44 (operational reversal unaffected); tsc 0.
- The priority-10 pricing models that EXIST were covered by the service-level fee path (£50 flat /
  sliding band / legacy / self-£0 via `computeFee`; external £5-at-add; first-free £0). Boardwalk
  marginal monthly pricing deferred (does not exist; D-8 designed compatible).

**PENDING (surfaces — next pass, before staging deploy + the report's native re-acceptance):**
- Command Centre **Billing adjustments** tab + approve/decline/request-info actions (superadmin-only,
  `requireSuperadmin` + `commandDb`) + `recordAdminAction` audit — mirroring the Quote-request inbox.
- Ordinary UX: required reason field + permission-aware billing disclosure + "awaiting review" + the
  customer-facing status visibility (safeguard 7).
- MCP reverse/undo disclosure wording: "reversing corrects the sale position but does NOT auto-reverse
  billing; a billing adjustment request is submitted to TSP."
- Focused CONCURRENCY tests (safeguard 5): concurrent approve, reconfirm-vs-approve race, invoice
  issuance between request and approval, duplicate-request DB-constraint (once the raw-SQL index is
  applied on staging), via the embedded harness.
- Update the SUPERSEDED `phase4b-exchange-verify.ts` §3 (asserts the old auto-credit-on-reversal — now
  removed); do NOT run it meanwhile (per founder).
- D-8.5 guard runtime assertion + D-8.2 flow-integration assertion (service-level withdraw already
  tested; the confirm→withdraw hook is wired, needs an integration/native check).

---

## 13. Surfaces slice — pre-deployment report (2026-12-13, NOT deployed)

Branch `mcp/phase4-batch-4b`. Commits: `71d69f43` (core) · `edd09b3a` (A) · `86cbe663` (C) ·
`114649f8` (D) · Slice B (this commit). Nothing pushed/deployed; no Stripe, no real invoice; native
acceptance still paused.

### Implemented + verified
- **B — ordinary exchange-reversal UX + mandatory reason (server) + customer status/respond-to-info**:
  - **Server-side mandatory reason (the founder's hard requirement).** The silent default-reason
    substitution is REMOVED. `assertExchangeReversalReason` throws `EXCHANGE_REVERSAL_REASON_REQUIRED`
    in BOTH canonical reversal entry points (`executeUndoMilestone` + `reverseMilestoneWithCascade`),
    *before any mutation*, whenever an exchange code (VM19/PM26) is reversed without a meaningful reason.
    So the agent action, MCP, and any future caller all obey it — no path defaults the reason.
  - **Permission-aware disclosure** (`describeExchangeReversalBilling`): reads the frozen basis on the
    scoped client, tolerating an unreadable Agency row (`amountKnown:false` → discloses the consequence,
    not the figure). Reuses the F-4B-1 confidentiality posture.
  - **Undo modal** (`UndoMilestoneModal`): mandatory reason textarea + the "reversing exchange does not
    remove the fee" callout + "awaiting review" wording; confirm gated until a reason is present;
    `getUndoImpact` now returns `reversesExchange` + `exchangeBilling`; `executeUndoMilestoneAction`
    forwards the reason (never defaults); the "Exchange reversed — awaiting TSP review" toast on submit.
  - **Customer-facing status + respond-to-info** (`BillingAdjustmentStatus` on the Steps tab,
    `app/actions/billing-adjustments-agency.ts`): agency-scoped read (renders nothing for internal
    staff); shows each request's status, TSP's decision reason, the agency's own reply; and an inline
    respond box when TSP has asked for more information. `respondToInfoRequest` is agency-scoped (a
    different agency → `not_found`) and flips `info_requested → pending`. The agency can ONLY supply
    information — never approve/decline/credit/clear.
  - **Verified** (`phase4-d8-verify.ts §8`, 10/10): both no-reason refusals fire *before* any mutation;
    disclosure states the fee + "does not remove" for a billed sale and raises nothing for a never-billed
    one; respond-to-info transitions correctly incl. tenant isolation (wrong agency = not_found) and the
    pending-not-yet-info guard.
- **A — Command Centre Billing Adjustments** (`/command/money` tab + `app/actions/billing-adjustments.ts`
  + `BillingAdjustmentsTab` + `BillingAdjustmentDecision`): status-filtered queue showing property,
  agency, original charge + VAT + actual invoice line, requester, reason, exchange/reversal history;
  approve (explicit confirm naming the exact credit/clear) / decline / request-info; superadmin-only;
  **decision + `AdminAuditLog` commit atomically in the executor's transaction**.
- **C — MCP parity**: superseded auto-credit-note wording removed from the reverse/undo disclosures,
  tool descriptions and Billing rows; replaced with "reversing corrects the sale position but does NOT
  auto-reverse billing — a TSP billing adjustment request is raised (£5-at-add never affected;
  completion must be reversed before exchange)". Exchange reversal via MCP now REQUIRES a meaningful
  reason (reverse + undo refuse an exchange reversal without one); reason threaded to the request.
  No MCP tool approves an adjustment.
- **D — financial integrity / concurrency** (`phase4-d8-concurrency.ts` 13/13): DB partial-unique
  rejects a duplicate OPEN request per charge episode (raw SQL applied to the embedded DB = logical
  proof of the staging constraint); concurrent approvals → exactly one credit (conditional
  status-flip lock); invoice issued between request and approval → credits the now-issued line;
  reconfirm-withdraw then approve → not_open; repeated lifecycles + multiple distinct-episode credits
  (independent, no reuse); credit == the ACTUAL issued line (never recompute); atomic decision+audit.
  A real multi-episode bug was found + fixed here (the coarse credit-reuse that blocked a second
  episode's legitimate credit → replaced with the status-flip lock).
- **Core** (`71d69f43`, `phase4-d8-verify.ts §1–7` 18/18): see §12.
- **Regression (re-run after Slice B):** `phase4a-ui-parity` 44/44 (operational reversal unaffected —
  one fixture at line 135 updated to supply a reason for its PM26 exchange reversal, since the new
  server guard correctly refuses a blank one); `phase4b-exchange-verify` 14/14; `phase4-d8-concurrency`
  13/13; `preview-disclosure`+`no-privileged-fallback` 31/31; tsc 0.

**Verification level:** service-/DB-/type-level on the disposable embedded Postgres. **NO browser
screenshots** (no app server stood up in this env) — the Command Centre tab + decision control, the undo
modal, and the customer `BillingAdjustmentStatus` panel are structure/convention + tsc verified, NOT
browser-rendered or interaction-tested. Flagged honestly; browser + interaction + a11y verification is
part of the native/staging pass.

**Concurrency honesty (per founder instruction):** only the concurrent-approval scenario in
`phase4-d8-concurrency §2` is a genuine `Promise.all` race (verified: exactly one credit via the
conditional status-flip lock). The DB partial-unique duplicate-request protection is proven *logically*
on the embedded DB (sequential inserts), NOT under true concurrent inserts — that is validated on
staging against the real Postgres partial index. The reconfirm-vs-approve and issuance-vs-approve
scenarios are **sequential** and are NOT claimed as concurrent race verification.

### Permissions
Approve/decline/request-info: superadmin-only (`requireSuperadmin` + `commandDb`); no agency/business
path; no MCP approval tool. Raising a request = the existing reverse permission (own files). Agency
billing confidentiality preserved (F-4B-1 permission-aware disclosure reused).

### Outstanding (before deploy / at the staging pass)
- **Browser + interaction + a11y verification** of all four surfaces (Command Centre queue/decision,
  undo modal reason+disclosure, customer status panel, respond-to-info) — not possible in this
  app-server-less env; part of the native/staging pass.
- **True-concurrent DB partial-unique validation** on the real staging Postgres (two parallel OPEN
  inserts for the same `(transactionId, chargedAt)` → the 2nd rejected). Proven logically here only.
- **F-4B-2** (automation-state read crashes for non-agency scopes — `canonical-detail.ts:522`) + the
  disclosure/reporting findings remain for the consolidated pre-closure correction pass (retained, not
  addressed in this slice to keep one concern per PR).

### Exact staging migration + raw-SQL constraint validation plan
1. Deploy the branch to staging via the standard git-triggered process. `prisma db push` creates the
   `BillingAdjustmentRequest` table + enums + ordinary indexes + FKs (all additive).
2. **The partial-unique index is NOT created by db push** — apply it MANUALLY on staging via the
   session pooler / `DIRECT_URL`:
   `CREATE UNIQUE INDEX "BillingAdjustmentRequest_open_per_charge_uq" ON "BillingAdjustmentRequest"("transactionId","chargedAt") WHERE "status" IN ('pending','info_requested');`
   Then validate: insert two OPEN requests for the same `(transactionId, chargedAt)` → the 2nd must be
   rejected (the embedded-DB proof in `phase4-d8-concurrency.ts §1` mirrors this exactly).
3. Production (later, separate, on approval): the migration SQL runs via `prisma migrate deploy` (the
   migration file already contains the table + the partial-unique). Resolve `_prisma_migrations` per the
   deploy convention.

### Revised native acceptance sequence (D-8, after the UX slice + staging deploy)
1. Reverse an exchanged chargeable file (Emily): operational reversal proceeds immediately; UI shows the
   reason prompt + "does not remove the fee" + "awaiting review"; DB: billedAtExchange KEPT, one pending
   request, no auto-credit.
2. Command Centre: the request appears with property/agency/fee/VAT/invoice/reason/history; approve →
   (uninvoiced) billedAtExchange cleared OR (issued) CreditNote == actual line + billedAtExchange
   cleared; AdminAuditLog written. Decline on another → charge stands.
3. Reconfirm exchange on a file with a pending request → request auto-withdrawn; one charge stands.
4. Reconfirm after an approved adjustment → fresh single charge (D-8.1).
5. D-8.5: attempt to reverse exchange on a completed file (UI + MCP) → refused "reverse completion first".
6. MCP parity: undo/reverse exchange via MCP requires a reason + discloses "no auto billing reversal /
   request to TSP"; agency/business cannot approve.
7. £50-model + legacy + external £5-at-add fixtures (NOT Boardwalk marginal — deferred, not claimed).
