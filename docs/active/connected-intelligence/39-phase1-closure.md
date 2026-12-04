# Phase 1 — closure & acceptance record

**Formally accepted and closed (2026-12-04).** Deployed to staging only (`commitSha 4b1cfdfb`). No
production change. This record is authoritative for what Phase 1 shipped and how it was verified.

## Scope delivered — complete read access (10 tools)

- **Batch 1 (attention):** `get_work_queue`, `get_enquiries`, `get_checkpoints`.
- **Refined:** `get_pipeline_overview` (whole-book counts, per-chunk transactions).
- **Batch 2 (client intelligence):** `get_portal_engagement`, `get_documents` (metadata only), `get_notifications`.
- **Batch 3 (business oversight):** `get_billing` (director-only), `get_reporting`, `get_chain_workspace`.
- `get_evidence_log` (Phase 0) reused for evidence read-back — no duplicate.

**48 MCP tools registered in total** on the in-app server.

## Architecture

- Restricted `tsp_mcp` role (`NOBYPASSRLS`), no privileged fallback except the Option-A `ChainLink`
  freshness bridge (fail-soft: unavailable → `null`/unknown, never misreported as stale).
- Agency-wide operational reads default to the LIVE book (`active`/`on_hold`); per-sale reads keep full
  history. Exact whole-book counts; bounded top-K lists with total-vs-returned stated.
- Whole-book sweeps use per-chunk scoped transactions (`sweepByChunks`) — avoids Prisma's 5 s
  interactive-transaction cap and releases the restricted connection between chunks.
- `get_pipeline_overview` terminal counts from a DB group-by (no full-history scan).

## Native acceptance

Native Claude authenticated as **Emily Chen, director of Hartwell & Partners** against staging, exercised
all ten capabilities, and Phase 1 passed provisionally pending independent verification.

## Independent verification (read-only, staging DB + canonical logic)

Every native total reconciled against actual records + canonical definitions (not response-list lengths):
133 in-scope · 106 live (104 active / 2 on-hold) · 5 completed · 5 withdrawn · 17 draft · pipeline
overdue 83 / stalled 99 / needs-attention 103 · work-queue quiet 82 / no-email 80 · risk 74/13/0/3/16
(sums to 106) · documents 11 · Emily unread 13 · fee pipeline £81,730 / 20 files · open enquiry loops
11 (2 escalated) · open-blocking checkpoints 0 · portal 65 never-visited / 41 quiet-14d / 0 messages ·
chain 10 in-chains / 9 stale check-ins / 0 unknown · billing Feb £309 failed / Mar £709 paid / Apr £350
issued, outstanding £350.

**Key semantic confirmations:** pipeline `stalled` (99) counts exchanged-but-active files; work-queue
`quiet` (82) excludes them (`!hasExchanged`) — hence the 17 gap. Billing invoices are TSP *platform*
charges (`in_house_fee`/`outsourced_fee`), not agency commission; `outstanding` = issued-unpaid only.
The Flat 2, 9 Royal York Crescent findings resolved to legitimate distinctions, retired-enquiry-code
filtering, and synthetic/historical fixture artifacts — no code defects. The additional findings
(Prospect Terrace, absent actor, future-dated emails, shared-vs-private chain counts, missing solicitor
data) are the same previously-recorded Phase 0 synthetic/historical findings (doc 34 §2), not reopened.

Full report: [`38-phase1-consolidated-report.md`](38-phase1-consolidated-report.md); verification detail
captured in the acceptance conversation.

## Scalability

Verified at a synthetic **10,504-live-file** portfolio (exceeds 500 / 1,000 / 10,000): exact whole-book
counts past the itemisation cap, bounded lists, tenant isolation at scale, and no transaction timeout.
Per-agency-scoped (system-wide growth doesn't affect a single call); per-call cost O(live book), chunked;
concurrency bounded by the `tsp_mcp` pool (roadmap Part 7).

## Security coverage

SELECT-only RLS on all nine read tables (verified: permit in-scope, refuse cross-tenant + cross-user +
writes). Tenant isolation (agency/assigned/business), user-owned notifications, director-only billing,
document-metadata minimisation (no bytes/storage paths), untrusted-content discipline. Intercept delivery
mode on staging (`mcpDeliveryMode='intercept'`). **No business-state mutations** from any read tool.

## Post-acceptance follow-ups (approved, local, no standalone deploy)

1. `get_sale_details.mostRecentActivity` now also considers the latest milestone confirmation.
2. `get_work_queue` response trimmed: redundant per-lens lists removed; default prioritised ~30 with an
   optional bounded `limit`; a `lens=<key>` drill-down returns a specific lens's top files on demand;
   exact counts (`counts`/`lensTotals`) preserved.

Professional-Intelligence observations recorded separately in
[`40-professional-intelligence-observations.md`](40-professional-intelligence-observations.md).
