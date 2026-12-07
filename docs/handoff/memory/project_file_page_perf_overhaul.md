---
name: project_file_page_perf_overhaul
description: Agent file page split into shell layout + per-tab route segments; do NOT server-cache transaction/milestone reads
metadata: 
  node_type: memory
  type: project
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

The agent file page (`app/agent/transactions/[id]`) was re-architected for load speed, SHIPPED prod 2026-09-20 (commit d75a2db9).

**Shape now:** `layout.tsx` is the shell (hero, milestone strip, sidebar, tab bar, banners, providers) and each tab is its own route segment (`page.tsx` = Overview, plus `chain/`, `milestones/`, `reminders/`, `chase/`, `todos/`, `documents/`, `activity/`, `whatsapp/`, `setup/`). Opening a file renders only shell + Overview; other tabs load on click and are cached client-side. The old `PropertyFileTabs` (client show/hide of all panels) caused a ~9-tab DB fan-out on every open — that's the thing this replaced. `PropertyFileTabs` + `RevealCoordinator` are now UNUSED, left in place to retire once confirmed.

- Shared trunk: `lib/services/file-page-context.ts` `loadFilePageContext(id)` (React.cache) — session + access-scoped transaction + role flags + notFound guards.
- `TabContext.setActiveTab` is re-implemented in `FileTabsChrome` as a route navigation, so the ~10 programmatic tab-switch call sites keep working.
- Badges stream in after paint via `TabBadgeCounts` under Suspense.
- Layer 3 = `getPropertyEnrichmentCached` (unstable_cache, 24h, keyed by address) in property-enrichment.ts.

**Hard constraint (do not violate):** do NOT wrap the transaction or milestone reads in `unstable_cache` / server-side cross-request caching. Two reasons: (1) stale legal data (price/status/progress) is worse than slow; (2) they return Prisma `Date`/`Decimal` which don't survive unstable_cache's JSON serialization and would corrupt consumers. "Remember recent files" for those is handled client-side by `unstable_dynamicStaleTime = 300` on each tab page.

Build gotcha learned: `unstable_dynamicStaleTime` is a PAGE-only segment config — Next `next build` rejects it on a layout (tsc does not catch this). Related: [[feedback_sales_prog_commit_sweep]], [[feedback_no_progressive_hydration]].
