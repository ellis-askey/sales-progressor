---
name: project_vercel_build_oom_typecheck
description: "Vercel build OOM root cause — tsc type-check phase, not bundler; fixed by 16GB Enhanced machine (verification pending)"
metadata: 
  node_type: memory
  type: project
  originSessionId: bc540137-d551-4496-912a-161485cf71de
---

Vercel production build OOM failures (investigated 2026-12-03). Builds intermittently failed: normal 4–6 min, but failing ones thrashed 20–44 min then SIGKILL-OOM. "Identical commit sometimes passes/fails" = sitting right at the RAM ceiling, GC timing decides.

**Root cause (from real build log, deploy `salesprogressor-mbewwpht2`):** the OOM is in the **post-compile TypeScript type-check phase** (`Running TypeScript ...` → ~36 min thrash → `worker exited ... signal: SIGKILL` → Vercel OOM report). NOT the bundler, NOT Sentry.
- Bundler is **Turbopack** (Next 16 default; confirmed by chunk naming `..._route_actions_0….js`, `lib_0-….._.js`). App builds with `next build` (no `--turbopack` flag needed; it's the default).
- Sentry source-map upload finished fine in **42s** (`✓ Completed runAfterProductionCompile in 42s`) — a red herring, not the bottleneck. next.config.ts wraps `withSentryConfig` for prod only, `widenClientFileUpload: true`.
- Scale: 758 routes (431 pages + 327 API), 3,654 TS/TSX files. Mostly dynamic (131 force-dynamic, ~0 generateStaticParams) → compile/typecheck-bound, not SSG-bound.

**Fix applied:** founder upgraded Vercel build machine to **Enhanced (16 GB RAM)** from the 8 GB default (was OOMing ~7.6 GB). Doubling RAM targets exactly the failing phase; Next sizes the tsc worker heap from system RAM.

**Status 2026-12-03: verification PENDING.** Failures pre-dated the upgrade; no build has run since. Founder will use the next natural deployment (not a no-op commit) to verify. On that build, confirm: duration back to ~4–6 min, `Running TypeScript` completes (no SIGKILL), peak memory well under 16 GB. If healthy → matter closed, NO further optimisation wanted.

**Founder directives (do NOT violate without new approval):** keep this proportionate; do NOT change NODE_OPTIONS, tsconfig, dependencies, [[feedback_no_em_dashes_cadence]]-style config, or relocate/trim [[project_tsp_design_system_programme]] `/dev`. Contingency ONLY if 16 GB still OOMs: Vercel env var `NODE_OPTIONS=--max-old-space-size=12288` (dashboard setting, not code) — first lever, reversible. Never disable build type-checking (Law 2).

How to read a build log: `vercel inspect --logs <deploy-url>` (CLI v52, project linked). Note it emits a huge output-file manifest; grep for the real phase/error lines, e.g. `Running TypeScript`, `SIGKILL`, `runAfterProductionCompile`, `Out of Memory`.
