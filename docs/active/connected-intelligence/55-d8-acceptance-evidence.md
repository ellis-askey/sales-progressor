# D-8 acceptance evidence — ordinary UI + native MCP (staging, 2026-12-13)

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

## Next acceptance step — Command Centre decision

Two pending adjustment requests now exist (S1 + S2), each £50, episode-bound, with a real reason.
The next acceptance verifies the superadmin decision path in the Command Centre (`/command/money` →
Adjustments): the queue shows each request with property/agency/fee/VAT/invoice/reason/history; an
**approve** on an uninvoiced charge clears `billedAtExchange` (no credit) and writes an `AdminAuditLog`
atomically; a **decline** leaves the charge; request-info round-trips to the agency. To be run on
explicit approval — not executed here.
