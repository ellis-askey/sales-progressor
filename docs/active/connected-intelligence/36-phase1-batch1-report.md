# Phase 1 — Batch 1 report: the attention read tools

**Status:** implemented, automated-verified, deployed to **staging only**. Ready for native acceptance.
**Commit:** `3d3a83d2` (branch `staging`).
**Scope:** read-only. No writes, no privileged access, no schema change, no production change.

Batch 1 adds three ATTENTION read tools, all through the restricted `tsp_mcp` role (RLS-enforced,
no privileged fallback), reusing the canonical business logic rather than re-deriving it.

---

## 1. What shipped

### `get_work_queue` — agency-wide attention queue (one batched call)
Every live file's:
- **Canonical fall-through risk** — `deriveRiskInput` + `calculateRiskScore` (`lib/services/risk*.ts`),
  the SAME parity-locked engine the product renders (locked by `risk-input-parity.test.ts`).
- **Work-queue alerts** — `computeWorkQueueAlerts`, extracted **verbatim** from `work-queue.ts` so the
  MCP alerts are byte-identical to the agent surface (overdue exchange, no progress 14+ days, solicitor
  unreachable).
- **Cross-feature signals** — open enquiry needing attention / stalled, open & blocking checkpoints,
  active holds, overdue/escalated chases, days since the last client email.

Organised into attention **lenses** (`at_risk`, `quiet`, `no_comms`, `no_solicitor`, `exchanging`) with
book-level counts and a severity-ordered, bounded drill-down list. Complementary to `get_pipeline_overview`
(stage/exchange/chain): this is the "who needs me, and why, by risk" view.

### `get_enquiries` — per sale, or agency-wide triage
- With `saleRef`: that sale's open reply-loop + movement history (raised / chased / replies / court flips),
  with `status` / `needsAttention` / `stalled` / `nextChaseAt` derived from the pure tracker rules
  (`lib/enquiries/tracker.ts`).
- Without `saleRef`: a bounded, worst-first agency-wide triage of every open loop (stalled → needs-you →
  longest-quiet) with counts.

### `get_checkpoints` — per sale, or agency-wide open list
- With `saleRef`: that sale's checkpoints with required parties, who has confirmed (team or client) and
  when, completeness, and whether each blocks exchange (reuses `requiredParties`).
- Without `saleRef`: a bounded agency-wide list of the OPEN (unconfirmed) checkpoints, blocking first.

---

## 2. Files changed

| File | Change |
|---|---|
| `lib/mcp/repo/canonical-attention.ts` | **new** — the three readers + their tool registration |
| `lib/mcp/http/in-app.ts` | wire `registerCanonicalAttentionTools` into the in-app MCP server |
| `lib/services/work-queue-alerts.ts` | add the pure `computeWorkQueueAlerts` (+ input types) |
| `lib/services/work-queue.ts` | refactor `getWorkQueueItems` to call `computeWorkQueueAlerts` (behaviour identical) |
| `lib/mcp/db/canonical-rls.ts` | the Batch-1 SELECT-only parent-visible RLS block (3 tables) |
| `scripts/mcp-canonical-verify.ts` | extend the harness with the Batch-1 checks |
| `docs/active/connected-intelligence/migrations/staging_mcp_consolidated.generated.sql` | regenerated (now includes the Batch-1 block) |

**Canonical parity:** `computeWorkQueueAlerts` is the app's own alert logic lifted into the client-safe
`work-queue-alerts` module; `getWorkQueueItems` now calls it. The agent work queue is unchanged
(`risk-input-parity` + all jest green).

---

## 3. RLS extension (authorised, staging only)

Three parent-visible **SELECT-only** policies + `GRANT SELECT` for the attention child tables:

| Table | Parent-visibility path |
|---|---|
| `Checkpoint` | direct `transactionId` -> `PropertyTransaction` |
| `CheckpointConfirmation` | `checkpointId` -> `Checkpoint` -> `PropertyTransaction` (join written out in full) |
| `EnquiryMovement` | `trackerId` -> `EnquiryTracker` -> `PropertyTransaction` (join written out in full) |

- **No INSERT / UPDATE / DELETE** grant — these stay read tools; a write is DB-refused (verified).
- **Parent transaction visibility mandatory** — an out-of-scope row reads as absent (fail-closed).
- Existing tenant / assignment / role / audience restrictions preserved (inherited from the base
  `PropertyTransaction` RLS the joins require).
- Applied to **staging** (`etidawkbqctarmsdjoxp`) idempotently via the pooler as `postgres`; verified:
  3 policies present (all `SELECT`), `tsp_mcp` has `SELECT` only, RLS enabled on all three. **Prod untouched.**
- Enabling RLS is inert for the app role (`postgres` is `BYPASSRLS`), consistent with the existing
  child-table policies already live on staging.

---

## 4. Automated verification (all pass)

- `npx tsc --noEmit` — clean.
- `mcp:canonical-verify` — extended with, and passing: scoped-read correctness for all three tools;
  **cross-tenant refusal** (agency A never sees agency B's loops / checkpoints / work-queue items, asserted
  on the serialized payload); **raw-table RLS** (B's `EnquiryMovement` / `Checkpoint` /
  `CheckpointConfirmation` read 0 under A); **SELECT-only** (a `Checkpoint` write is DB-refused, row
  unchanged); **director (agency) + assigned (sales-progressor) scope** both narrow correctly; end-to-end
  through the registered tool handler + in-memory audit.
- `mcp:corr-action-verify`, `mcp:persist-verify`, `mcp:confirm-page-verify` — all pass (no Phase-0 regression).
- `jest` — `risk` (incl. `risk-input-parity`), `__tests__/mcp`, `__tests__/milestones` all green.
- Pre-existing unrelated failure (NOT Batch 1): `__tests__/multi-tenant/access-scope-coverage.test.ts`
  flags `app/actions/request-survey-recommendation.ts` — the known non-MCP portal-token boundary, an open
  gate carried from Phase 0.

---

## 5. Cost & scalability (1x / 10x / 100x)

No new polling, workers, or projection stores. Every tool is a few batched, bounded, indexed reads in ONE
scoped transaction; no per-sale / N+1.

**`get_work_queue`** — per call: 1 definition read + 1 in-scope `PropertyTransaction` scan + **8 batched child
reads** `IN (ids)` with `ids` capped at **500** (`MAX_SALES`). Query count is **constant** in book size. Output
is bounded (prioritised <= 60, each lens <= 60, small counts object). The in-scope scan is O(book) for the
counts — identical to the accepted `get_pipeline_overview` — with itemisation capped at 500 and truncation
reported. At 1x (~130 files) sub-second; at 10x bounded by the 500-id child reads; at 100x the scan grows but
itemisation + response stay capped and truncation is surfaced (never silent).

**`get_enquiries`** — per-sale: 3 constant queries. Agency-wide: 1 query over OPEN trackers (a sparse subset),
needs-attention computed in JS (working-day maths can't run in SQL — same as the app's
`countEscalatedEnquiries`), output bounded to `limit` (default/cap 200).

**`get_checkpoints`** — per-sale: 2 queries (checkpoint + nested confirmations). Agency-wide: 1 query over live
checkpoints in scope, "open" filtered in JS (a required-parties computation, not expressible in SQL), output
bounded to `limit`. Checkpoints are sparse per file.

Indexes used: `PropertyTransaction(agencyId / assignedUserId)` (+ RLS), `MilestoneCompletion(transactionId)`,
`ChaseTask(transactionId)`, `TransactionHoldPeriod(transactionId)`, `EnquiryTracker(transactionId)` unique,
`Checkpoint(transactionId)`, `OutboundMessage(transactionId)`, `Contact(id)`.

**Honest caveats:** (a) the agency-wide `get_checkpoints` / `get_enquiries` scans and `get_work_queue`'s count
scan are O(in-scope rows), bounded in OUTPUT but not in the underlying scan — the same shape as the accepted
pipeline tool; (b) **not round-scoped** for relisted files (a documented fidelity gap vs the app board,
surfaced in each tool's `note`, consistent with `canonicalOverview`).

---

## 6. Information accuracy / minimisation

- Recorded facts only; derived signals (risk, needs-attention, stalled) are labelled as derived in each `note`.
- No raw contact details: solicitor-email presence drives the `no_solicitor` lens via a boolean only.
- No private cross-tenant leakage: all reads go through the base `PropertyTransaction` RLS; agency-wide
  payloads are asserted free of out-of-scope ids.
- `note` / `outstandingNote` are recorded internal-staff notes (the agency's own data, in-scope).

---

## 7. Proposed native acceptance scenario (one comprehensive run)

On the staging connector, in a single conversation, exercising all three new tools together:

1. **"Give me my work queue — what needs me across all my sales, and why?"** -> `get_work_queue`. Expect the
   lenses + counts + a prioritised list, each file carrying its risk level and cross-feature signals.
2. **"Which sales are stuck on enquiries right now?"** -> `get_enquiries` (agency-wide). Expect the worst-first
   open loops with needs-you / stalled.
3. **Drill into the worst file by address** -> `get_enquiries { saleRef }` for its loop + history, and
   `get_checkpoints { saleRef }` for anything blocking its exchange.
4. **"What's blocking exchange across the book?"** -> `get_checkpoints` (agency-wide), blocking first.
5. **Cross-check**: confirm the risk level + signals for that file reconcile with `get_sale_milestones` /
   `get_sale_activity` (recorded vs derived kept separate), and that nothing from another agency ever appears.

Independent DB verification: spot-check one surfaced file's enquiry loop / checkpoint directly in the staging
DB and confirm it matches what the tool reported.

---

## 8. Boundaries honoured

No production change. No writes / INSERT / UPDATE / DELETE / privileged access introduced. No schema change.
No material security-model change (the established parent-visible SELECT pattern, extended to three tables).
Unrelated working-tree changes preserved; the commit is file-scoped to the seven Batch-1 files. Batch 2 not
started — it waits on acceptance of Batch 1.
