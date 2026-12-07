---
name: project_chain_exchange_date_sync
description: Exchange-date changes propagate across all managed files in one chain (same day or not at all); SHIPPED prod 2026-09-17
metadata: 
  node_type: memory
  type: project
  originSessionId: fedfeb6d-aa49-4811-a158-9e970efb2fef
---

A chain exchanges on one day for everyone ("same day or not at all"), so when the same agency manages 2+ files in one chain (via self-link), their exchange dates now move together. SHIPPED staging+master 2026-09-17 (commit 2b61577e, app-code only, no migration).

- New `getManagedChainSiblingIds(txId, scope)` in [lib/services/chains.ts] — returns other real managed files in the same chain (same `chainId` via `chainLink`). Hard-scoped to the acting file's OWN `agencyId` AND caller access scope, so a neighbouring agency's sale is NEVER touched even for admin/superadmin (scope "all"). Skips stubs (null transactionId) + already-exchanged (`exchangedAt`).
- Wired into `saveOverrideDateAction`, `reviseOverdueExchangeDateAction`, `recalibrateExchangeDateAction` in [app/actions/transactions.ts] via new private `applyExchangeDateOverride` helper (writes override, history, change-only portal note, activity line "(synced across the chain)").

**Locked decisions:** (1) Recalibrate = LATEST of our files wins (recompute each from progress, pin whole chain to the max/bottleneck; stored as override so it holds). (2) Manual-trigger only — NO auto-sync on milestone confirms (that's the deferred fuller follow-up). (3) Never write another agency's file — "their date to set, not ours". (4) Clearing a date stays local (only real date-sets propagate).

Linkage model: no direct tx→tx FK; two managed files are "same chain" only when both `ChainLink.transactionId` set on same `chainId` (via `selfLinkOwnSale`). See [[project_chain_far_side]], [[project_chain_overhaul]], [[project_self_link_backlog]]. Weekend/bank-holiday roll on all these dates: [[reference_exchange_date_business_day]].
