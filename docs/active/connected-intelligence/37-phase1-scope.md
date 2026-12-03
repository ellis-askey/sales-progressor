# Phase 1 — agreed scope & batch plan (authoritative; survives context compaction)

Agreed with the founder 2026-12-03. This is the binding Phase 1 read-surface scope and batch
grouping. If a future session's context is compacted, THIS doc is the source of truth for what
Phase 1 contains and how it ships.

## Cadence (see memory `phase-deploy-cadence`)

One planned staging deployment **per phase**, not per batch. Each batch: implement + verify
**locally**, run the full per-batch test surface, commit with **explicit file-scoped** commits.
**No push / deploy / staging-DB change / alias repoint between batches.** RLS for new tables is
prepared + verified in the **embedded-postgres canonical harness**, never on staging. The whole
remaining phase consolidates into **one** staging deployment, then one comprehensive native
acceptance + independent staging DB verification across the full surface. Preserve unrelated work
from concurrent sessions.

## Batch 1 — Attention surface (DONE; deployed staging `3d3a83d2`, accepted on that deploy)

- `get_work_queue` — agency-wide attention (canonical risk + work-queue alerts + cross-feature signals; lenses).
- `get_enquiries` — per-sale loop + history, or agency-wide triage.
- `get_checkpoints` — per-sale, or agency-wide open list.

**Consolidation refinements (local, commit `4c4cb47f`):** agency-wide reads default to the LIVE
book; per-sale reads keep full history; exact whole-book counts via keyset-chunked processing;
bounded top-K lists with `totalLive`/`totalOpen` vs `returned`. RLS (SELECT-only, parent-visible):
`Checkpoint`, `CheckpointConfirmation`, `EnquiryMovement` (applied to staging in the Batch-1 deploy).

## Pipeline-overview refinement (approved 2026-12-03; local, ships in the consolidation)

Apply the same whole-book-count + bounded-processing treatment to the EXISTING `get_pipeline_overview`:
- Preserve accurate **lifetime terminal counts** via a SQL aggregate (group-by-status), **without**
  retrieving every historical transaction into memory.
- Chunk-process the live/candidate set for exact `stageCounts` + `flags` past the 500 itemisation cap.
- Preserve canonical calculations (the display-stage resolver), response compatibility (same fields),
  and prioritisation.

## Batch 2 — Client intelligence (remaining Phase 1)

- `get_portal_engagement` — portal visits / messages / engaged-time / expected-date / chase-note.
- `get_documents` — **metadata only** (no file contents/bytes).
- `get_notifications` — the notification-bell feed read.

## Batch 3 — Business oversight (remaining Phase 1)

- `get_billing` — **director-scoped, read-only** billing visibility.
- `get_reporting` — fees, risk and weekly-brief-equivalent read.
- `get_chain_workspace` — chain structural workspace read (my-chains / check-ins / push-to-exchange).

## Evidence read-back — reuse, do NOT duplicate

`get_evidence_log` already exists (Phase 0). Reuse or extend it only where a genuine coverage gap
exists. **Do not introduce a duplicate evidence capability.**

## Standing requirements (every remaining tool)

- Restricted `tsp_mcp` role only; resolved `AccessScope` on every read; no privileged fallback (the
  one accepted exception is the Option-A privileged `ChainLink` freshness bridge already used by
  `get_pipeline_overview`, bounded + own-ids-only).
- Agency-wide operational reads default to the LIVE book; per-sale/historical reads preserve history.
- Exact whole-book counts; bounded top-K lists; `total* vs returned` stated. Bounded memory, bounded
  query size (child reads `IN (<= CHUNK ids)`, no N+1, no unbounded IN, no OFFSET).
- Minimisation (no raw contact details / file bytes / another user's private notifications); recorded
  vs derived kept distinct; untrusted-content discipline on any client/third-party text.
- SELECT-only RLS for any newly-read table, parent-visibility mandatory, verified in the harness
  (permitted access AND cross-tenant refusal).
- Per-batch automated verification; preserve canonical, security, scalability and regression bars.
- No new infra / polling / workers / projection stores / schema changes.
