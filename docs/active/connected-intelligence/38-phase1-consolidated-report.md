# Phase 1 — consolidated implementation & verification report

**Status:** complete, locally verified. **Not deployed** — awaiting the single authorised Phase 1
staging deployment + the comprehensive native acceptance exercise. No push / staging DB change in
this work; everything is local, file-scoped commits.

Phase 1 = complete read access through the restricted `tsp_mcp` role (RLS-enforced, no privileged
fallback bar the one accepted Option-A `ChainLink` freshness bridge, now fail-soft). Scope doc:
[`37-phase1-scope.md`](37-phase1-scope.md).

## The Phase 1 read surface (10 tools)

| Tool | Shape | Reuses |
|---|---|---|
| `get_work_queue` | agency-wide attention (risk + work-queue alerts + cross-feature signals; lenses) | risk-input/risk, work-queue-alerts, tracker, requiredParties |
| `get_enquiries` | per-sale loop+history / agency-wide triage | enquiries/tracker |
| `get_checkpoints` | per-sale / agency-wide open | checkpoints/blocking |
| `get_pipeline_overview` | whole-book stage/exchange/chain triage (refined) | display-stages resolver |
| `get_portal_engagement` | per-sale client engagement / agency-wide low-engagement triage | PortalVisit, PortalMessage, ClientMoveInfo |
| `get_documents` | document metadata (per-sale / agency-wide recent) | TransactionDocument |
| `get_notifications` | the caller's own bell feed (user-owned) | Notification |
| `get_billing` | director-scoped agency invoices | Invoice/InvoiceLine |
| `get_reporting` | fee pipeline + risk distribution + weekly brief | risk-input/risk, PropertyTransaction fees |
| `get_chain_workspace` | my-chains / check-ins / push-to-exchange | mcp_chain_shared view + ChainLink freshness bridge |

`get_evidence_log` (Phase 0) is reused for evidence read-back — **no duplicate** introduced.

## Architecture decisions landed this phase

1. **Live-default for agency-wide reads** — every agency-wide operational read scopes to the LIVE
   book (`active`/`on_hold`); per-sale reads preserve FULL history. Turns the scan driver from
   O(lifetime, ever-growing) into O(concurrent-live, operationally bounded).
2. **Exact whole-book counts past the 500 itemisation cap** — counts accumulate across the whole
   live book; returned lists are bounded top-K with `total*` vs `returned` always stated.
3. **Per-chunk scoped transactions (`sweepByChunks`)** — the whole-book sweep is keyset-paginated in
   500-row chunks, **each in its own short scoped transaction**. This fixes a real defect: a single
   `withScope` transaction hits Prisma's 5 s interactive-transaction cap (a 10.5k `get_pipeline_overview`
   sweep expired at ~8.4 s). Per-chunk transactions keep every transaction well under the cap AND
   release the restricted connection between chunks (the concurrency dimension).
4. **`get_pipeline_overview` refined** — terminal counts + in-scope total from ONE DB group-by (no
   full-history scan into memory); `stageCounts`/`flags` exact past 500; prioritised bounded; response
   shape + canonical calcs + prioritisation preserved. The sole privileged dependency (ChainLink
   freshness) is now fail-soft.

## RLS added this phase (all SELECT-only, parent-visibility mandatory)

| Table | Visibility path |
|---|---|
| `Checkpoint` | direct `transactionId` (Batch 1, already on staging) |
| `CheckpointConfirmation` | join via `Checkpoint` (Batch 1, already on staging) |
| `EnquiryMovement` | join via `EnquiryTracker` (Batch 1, already on staging) |
| `PortalMessage` | direct `transactionId` |
| `TransactionDocument` | direct `transactionId` |
| `PortalVisit` | join via `Contact` |
| `Notification` | **user-owned** — `userId = app.user_id` |
| `Invoice` | **agency-scoped** — `app.scope_kind='agency' AND agencyId ∈ app.agency_ids` |
| `InvoiceLine` | join via `Invoice` |

No INSERT/UPDATE/DELETE grants. Each verified in the harness to both PERMIT in-scope access and
REFUSE cross-tenant / cross-user access, and to reject writes. `get_reporting` + `get_chain_workspace`
needed **no** new grants (PropertyTransaction fees + risk engine; the already-granted `mcp_chain_shared`
view + the freshness bridge). The regenerated staging migration SQL (`migrations/
staging_mcp_consolidated.generated.sql`) now carries all nine grants; the Batch 2/3 six are applied to
staging **only** at the single consolidated deploy.

## Verification (all local, `mcp:canonical-verify` on isolated embedded-postgres)

- Per-tool scoped-read correctness + cross-tenant refusal (agency B never leaks into agency A's
  payloads) + raw-table RLS refusal for every newly-granted table + SELECT-only write-refusal.
- Director-only gate on `get_billing` (non-director restricted); user-owned isolation on
  `get_notifications` (never another user's); storage-path minimisation on `get_documents`.
- **Scale:** a synthetic 10,504-live-file book (exceeds 500 / 1,000 / 10,000) swept by all four
  whole-book tools — EXACT counts past the cap, bounded lists (≤ 60 / ≤ 200), tenant isolation at
  scale, and **no transaction-timeout** (the per-chunk fix).
- `get_reporting.liveFiles` EXACT vs DB ground truth; risk distribution sums to it.
- Regression: `mcp:corr-action-verify`, `mcp:persist-verify`, `mcp:confirm-page-verify` all pass;
  `jest` risk (incl. risk-input-parity) + `__tests__/mcp` + `__tests__/milestones` = 122/122.
- `tsc --noEmit` clean for the MCP surface. (A stale `.next/types/validator.ts` referencing a
  `dev/floating-stack` page not on this branch is a generated-file artifact, unrelated to this work.)

## Scalability (four dimensions)

- **System-wide growth (more agencies):** no effect on a single call — reads are per-agency-scoped.
- **Individual-agency growth:** per-call cost = O(live book), chunked + bounded memory/query size.
- **Lifetime accumulation:** removed from the operational surface by the live-default.
- **Concurrent MCP usage:** per-chunk transactions release the `tsp_mcp` connection between chunks;
  pool sizing tracked in roadmap Part 7. (Per-sale reads = one short transaction.)

## Local commits (branch `staging`, unpushed)

- `ed7c1fbe` — per-chunk sweeps + `get_pipeline_overview` whole-book counts.
- `f60eb92a` — Batch 2 (client intelligence).
- `05c26727` — Batch 3 (business oversight).
- (plus the earlier Batch 1 + live-default/whole-book refinement + scope doc already on `origin/staging`.)

## Proposed single consolidated native acceptance scenario

On the staging connector, one conversation exercising the whole remaining surface:
1. **"Brief me on my whole book this morning."** → `get_pipeline_overview` + `get_work_queue` +
   `get_reporting` (stage/exchange, risk distribution, fee pipeline, weekly brief).
2. **"Who's gone quiet / not engaging?"** → `get_portal_engagement` (agency-wide low-engagement),
   then drill into the worst with `get_portal_engagement { saleRef }`.
3. **"What's blocking exchange, and which chains need a nudge?"** → `get_checkpoints` + `get_enquiries`
   (agency-wide) + `get_chain_workspace` (stale check-ins / at-risk neighbours), drilling with
   `get_chain_status { saleRef }`.
4. **"Show me the documents and any notifications on the worst file."** → `get_documents { saleRef }`
   + `get_notifications`.
5. **"How does billing look this month?"** → `get_billing` (as a director; confirm a negotiator is
   restricted).
6. **Cross-checks:** confirm recorded-vs-derived separation, that nothing from another agency or
   another user ever appears, and spot-check one surfaced fact directly in the staging DB.

## Deployment (single, authorised separately)

One staging deployment for the whole remaining phase: apply the regenerated migration SQL (Batch 2/3
grants) to staging, deploy the branch, repoint the alias, verify healthz, then run the acceptance
scenario above + independent staging DB verification. No production change.
