---
name: project-perf-audit-programme
description: App-wide speed audit (agent app only) — Track 1 + real-infra rerun DONE 2026-10-11; F2 dub1 region pin SHIPPED staging (awaits master merge for prod); F8 To-Do 30s warm settle = top product finding; Tracks 2+3 next
metadata: 
  node_type: memory
  type: project
  originSessionId: eee49e68-cd5d-4a80-b2b5-0cfe5c0ef35f
---

Agreed 2026-10-10; scope: **agent app only** (Command Centre + portal excluded by Ellis). Three tracks: 1 Measure, 2 Interaction audit (the ~48 `router.refresh()` save paths), 3 Architecture.

**Track 1 DONE 2026-10-11 incl. real-infra rerun.** Baseline + addendum: `docs/audits/PERF_BASELINE_2026-10-11.md`. Harness: `e2e/perf/measure.mjs` (env PERF_BASE_URL/EMAIL/PASSWORD/RUNS/LABEL). Staging test login: `playwright-baseline@thesalesprogressor.test` / `password` (seed `scripts/seed-playwright-director.ts`, Hartwell, 103 files). All perf work PUSHED to staging 2026-10-11 (through 7252688a).

**F2 FIXED:** `vercel.json` now has `"regions": ["dub1"]` (commit 48c054bf) — verified deployed on staging (X-Vercel-Id iad1::dub1, all lambdas [dub1]). **Prod still iad1 until staging→master merge.** Note: vercel.json already existed (crons-only, 44 jobs) — don't clobber.

**Real-infra results (staging dub1, 3 runs):** cold TTFB 266–385ms on ALL 23 pages (local baseline band was 16–20s — that was home-connection round-trip amplification, NOT prod reality). Settled ~0.7–1.1s. **F1 severity revised down** — layout query chain still worth consolidating but not an emergency. **F5 hub 38s did not reproduce** (1.1s). **F8 RESOLVED 2026-10-11 (commit cb5cab7c, staging — needs master merge):** the "30s skeletons" were NOT fetching — the To-Do zero-tasks ghost section preview (AgentTodoList) was built from the Skeleton loading primitive and shimmered forever; harness settle() counts shimmer = never settled (30s = cap). Fix: Skeleton primitive gained `animated` prop (catalog §2.11 updated + gallery static-ghost state); ghost passes animated={false}. Probe-verified 0 shimmer elements across 3 warm circuits (was 9). RULE established: settled content must never shimmer — check any future ghost previews (work-queue ghost also fixed ab1c18ef). **Work queue RESOLVED 2026-10-12 (staging, awaits master merge):** cause 1 = rail on-mount full-prefetch stampede (12 destinations at once; heavy renders 15–21s under contention; early click queued 27.7s) → 4 heaviest (transactions/analytics/chains/automated-emails) moved to unstable_dynamicOnHover (5f9361e8); cause 2 = default-collapsed groups built all cards invisibly (~2.5s) → deferred until first opened (6549136b). Probe: quick-click ack 27.7s → 655ms; warm ack 2.5s → ~1.2s. Remaining known cost: runReminderEngineAction on every work-queue mount (deliberate PERF-03) purges router cache so revisits never ride the 5-min cache — product decision if ~1.2s warm ack matters.

**F3 root-caused + workaround scripted (2026-10-12):** Vercel staging branch alias does NOT repoint when staging builds go Ready (controlled test: Ready build correctly tagged githubCommitRef=staging ignored 20+ min). Cause is dashboard-side (CLI can't see it); checklist for Ellis in ELLIS_MANUAL_TODO (check Git settings, Domains entry, and the old sibling `full` project watching the same repo). Workaround: **`npm run staging:alias`** (scripts/point-staging-alias.mjs, registered Law 15) — waits for newest staging build, repoints. RUN IT AFTER EVERY STAGING PUSH.

**Reminders fast lane SHIPPED 2026-10-12:** runReminderEngineAction now fingerprints viewer-scoped ReminderLog+ChaseTask (count+max updatedAt) before/after the engine run and only revalidates when something changed (a3ca06ef) — work-queue revisits now ride the 5-min router cache: same-session revisit acks 280–368ms (was ~2.5s pre-fixes). Ellis signed off relaxing PERF-03 (it predated the region fix).

**Gotchas for future harness/probe runs:** (1) auth rate limit LIVE on staging/preview — 5 login attempts per 15 min per IP (lib/ratelimit.ts checkAuthLimit; Upstash envs now active) — a 401 "Incorrect email or password" after repeated robot logins is the limiter, not the password; space harness runs 15+ min apart, 1 login each. (2) playwright-baseline password got rotated mid-day 2026-10-12 (other tab?) — reset by re-running scripts/seed-playwright-director.ts (idempotent).

Other env notes: Supabase direct endpoint (db.*.supabase.co:5432) unreachable from Ellis's machine (IPv6-only) — for prisma db push, rewrite DATABASE_URL pooler to :5432 session mode as DIRECT_URL. Curl from Ellis's machine enters Vercel edge at iad1 (odd routing) — function region is what matters.

**Blocked on Ellis:** staging click-through then say merge → master (ships dub1 + Speed Insights to prod); optional Sentry read access. Speed Insights activates on deploy (no dashboard toggle).

**Next:** Track 2 interaction audit starting at F8 (To-Do post-nav fetching) + work queue; Track 3 layout query consolidation (F1, downgraded); F6 prefetch coverage extension = cheap win; fix harness gaps (3 tabs outside scroll viewport, LCP only run #1). Fixes = separate tranches (Law 5).

Related: [[project_file_page_perf_overhaul]], [[feedback_no_progressive_hydration]]; NEVER server-cache transaction/milestone reads.
