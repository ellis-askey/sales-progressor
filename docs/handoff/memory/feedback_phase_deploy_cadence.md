---
name: phase-deploy-cadence
description: "Deploy once per PHASE not per batch/feature; batches are local-only (verify+commit, no push/deploy/alias/staging-DB)"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 16aecd79-5b88-423d-b910-8a8e52295781
---

Default deployment cadence (set 2026-12-03) is **one planned staging deployment per PHASE**, not per batch or per feature — to cut unnecessary Vercel builds, infra cost and dev overhead.

Within a phase, for each batch:
- Implement + verify **locally** only.
- Run the full per-batch test surface: automated + security + canonical-parity + regression.
- Commit **locally** with **explicit file-scoped** commits ([[feedback_sales_prog_commit_sweep]]).
- Do **NOT** push, deploy, or repoint the staging alias between batches.
- Do **NOT** apply staging DB changes between batches. Prepare + verify SELECT-only RLS in an **isolated test environment** (the embedded-postgres canonical harness), not staging.
- Consolidate the phase's remaining batches into **ONE** staging deployment once all are complete + locally verified, then run one comprehensive native acceptance + independent staging DB verification across the whole surface.

If something genuinely requires a staging deployment to verify, explain WHY and obtain approval first. Never change Vercel configuration or infrastructure settings without approval.

This does NOT lower quality, security or acceptance standards — it changes only WHEN we deploy.

**Why:** reduce unnecessary Vercel builds / infra cost / development overhead (builds also OOM-flake — [[reference_vercel_master_webhook_flake]]).

**How to apply:** aligns with [[feedback_no_auto_push]] and [[feedback_simple_git_flow]]. Already-deployed work (e.g. MCP Phase 1 Batch 1, staging `3d3a83d2`) is accepted on its existing deployment; only the remaining batches consolidate into the single end-of-phase deploy.
