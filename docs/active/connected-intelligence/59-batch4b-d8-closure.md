# Phase 4 — Batch 4B + D-8 closure (2026-12-23)

**Status: Batch 4B and the D-8 exchange-reversal billing-adjustment feature are CLOSED.** All implementation,
correction and acceptance work is complete and accepted by the founder. Staged on `staging` via merge
`d14d8ae6` (feature tip `mcp/phase4-batch-4b` → closure doc commit below). **No production promotion** — the
D-8 production migration and the inherited gates remain open release gates (below). Batches 4C–4E not started.

Full history: implementation 52; D-8 proposal 53; native acceptance 54; acceptance evidence 55; consolidated
findings 56; ChatGPT-compat future workstream 57; correction run + staging integration + native sequence 58.

---

## What closed

- **Batch 4B** — exchange/completion confirmation beyond the plain milestone path, the reconciliation sweep,
  the `confirm_milestone` cap (D-3), milestone reverse/undo/not-required exposure, and the permission-aware
  MCP disclosures.
- **D-8** — confirming exchange creates the billing obligation; reversing exchange corrects only the
  OPERATIONAL position and raises a TSP-reviewed **billing adjustment request** (never an auto credit/refund).
  Sub-rules D-8.1 (approve releases the obligation; genuine reconfirm re-charges a new episode), D-8.2
  (reconfirm auto-withdraws open requests), D-8.3 (£0-net raises no request), **D-8.5 (completion must be
  reversed before exchange — now enforced at BOTH preview-mint and execution in every mode)**.

## Acceptance — accepted outcomes

**Browser (ordinary UI) — doc 55:** S1 reverse/reconfirm-while-pending (D-8.2); S3 issued-invoice credit
(credits the actual issued `InvoiceLine`, not a recompute); F2 legacy, F4 first-outsourced-free, F3 external
ring-fence; D-8.5 completed-sale safeguard.

**Native MCP — 6 Native Way (`cmy05tb8q0004ovfe7snywlc7`) + F3 external business (F-4B-2):**
- **F-4B-2:** external business scope retrieved automation state without crashing and without exposing agency
  configuration (the fixed required-relation crash; agency config reported NOT VISIBLE in scope).
- **1.** All three exchange-reversal previews (target_only, cascade, `preview_reverse_milestone`) refused
  while completion remained confirmed — **no approval minted** (the D-8.5 preview-mint fix, commit `51092ef8`).
- **2.** Completion reversed via approved MCP action (approval `f7eaae15-…`).
- **3.** Replay refused with no further mutation; that approval is `executed` (single-use). The erroneous
  pre-fix approval `2a80c911` remains `proposed` — never executed.
- **4.** Exchange reversed via approved MCP action (approval `bf406420-…`); execute response confirmed the
  **£50 adjustment awaiting TSP review**; VM19 + PM26 decision histories retain the exact supplied reason,
  actor, approval reference and the original confirmations.

**Final read-only DB verification (staging, 2026-12-23) — all confirmed:**
| Outcome | Result |
|---|---|
| £50 charge retained | `billedAtExchange` still set (2026-12-23T13:22:02); charge stands until the adjustment is approved |
| Milestones reversed | VM19/PM26 `available`, VM20/PM27 `locked`; file reopened to `active` |
| Exactly one pending adjustment | `BillingAdjustmentRequest cmy0k7hit002dht8dozgvs6yl` — `pending`, `exchange_reversal`, £50 (5000p), **one distinct `chargedAt`** (no duplicate charge episode) |
| Supplied reason retained | on the request AND both VM19/PM26 `reversed` decisions ("Exchange was recorded in error. Contracts have not yet exchanged.") |
| Approvals consumed once | `f7eaae15` executed, `bf406420` executed; erroneous `2a80c911` proposed (never executed) |
| No duplicate/premature credit | 0 `CreditNote` rows (a credit only issues when the pending request is approved) |
| Append-only history | VM19/PM26 `seq=1 confirmed` preserved; `seq=2 reversed` appended with reason + actor + approvalRef |

**Schema + safeguard on staging:** `BillingAdjustmentRequest` table + enums + 7 D-8 columns present; the
DB-level partial-unique `BillingAdjustmentRequest_open_per_charge_uq` (one open request per charge episode)
present. Staging serves `commitSha d14d8ae6` (`/api/healthz`).

## Verification limitations — RETAINED (accepted, not reopened)

1. **Constructed-binding stale-state tests.** The pure `state_version`/ABA "approval is stale" guard is proven
   by `phase4-d8-verify.ts` §11 against a CONSTRUCTED binding, not the full native preview→execute path. On a
   single fixture the native superseded-approval refusal surfaces via the reversal-applicability guard (a
   reversed step is no longer reversible) rather than the `state_version` message. Accepted with this limit.
2. **Native replay refusal** accepted as the native single-use evidence (replay refused, approval `executed`).
3. **External £5-at-add** positive verification remains STRUCTURAL (the ring-fence is proven; the positive
   £5-charge fixture was not rebuilt). Accepted with its existing limitation.

No additional acceptance scenarios are required.

## Outstanding production release gates — RETAINED (mandatory, not closed by this)

- **D-8 production migration:** ship `BillingAdjustmentRequest` + the partial-unique index to PRODUCTION via
  `migrate deploy` (staging-first already satisfied). The DB-level partial-unique remains mandatory — never
  substitute a service-layer dedup.
- Inherited Phase-4 gates (doc 50 §8): access-scope finding (`request-survey-recommendation.ts`), GDPR/DP,
  connection-bound-approval production migration + token-refresh hardening, non-prod email-interception
  backlog (`SECURITY-FINDINGS.md`), the Phase-2 §8.5 ordinary-UI regression debt + Phase-3 limitations.
- **No production promotion is authorised by this closure.** Promotion is a separate, explicitly-approved step.

## Next

Batch 4C (Booking — survey PM9 / valuation PM6 confirm / reschedule / release) is the next batch in the
plan's order (4A → 4B → **4C** → 4D → 4E), **not started** and not authorised here. ChatGPT-MCP compatibility
(doc 57) remains a recorded future workstream, not started.
