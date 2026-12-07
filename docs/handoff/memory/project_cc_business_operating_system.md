---
name: project_cc_business_operating_system
description: "Command Centre business OS — Costs, Forecasting, Objectives, Roadmap; committed staging 271000f7, NOT pushed by me"
metadata: 
  node_type: memory
  type: project
  originSessionId: b121fc55-ac6f-4a42-8d63-c5170485f2d7
---

Four interconnected founder-only Command Centre workspaces turning the CC into a business operating system. Built 2026-11-29. Committed to **staging as `271000f7`** (46 files, ~11.5k lines); I did NOT push — founder said "I'll push it elsewhere."

**Workspaces** (routes + nav): `/command/costs` + `/command/forecasting` under the **Money** nav section; `/command/roadmap` + `/command/objectives` under a NEW **Strategy** section (`components/command/workspace-nav.ts`). Pages auto-gated by the `(protected)` layout; actions re-gate `hasSuperAdminPowers` + audit via `recordAdminActionSafe`.

**Shared foundation = what makes them a connected system (reuse, don't duplicate):**
- **Metric registry** `lib/command/metrics/registry.ts` — SINGLE SOURCE OF TRUTH, ~19 metrics. `resolveMetric(key, monthPeriod())`, `listMetrics()`, `formatMetricValue`. Reuses canonical calcs: banked revenue = InvoiceLine.totalPence where invoice.monthStart=month & status in issued/paid/failed; MRR via `getBusinessesRevenue`; scoped exchange/agency/property counts. Built the gaps: `fall_through_rate`, `customer_concentration`, cost/profit crossovers. Objectives + Roadmap (data-driven) + Forecasting baseline all read it.
- **Cost engine** `lib/command/costs/monthly-spend.ts` — effective-dated prices (historical accuracy), actual-vs-estimated, recurring projection; feeds metrics + forecasting.
- **Forecasting engine** `lib/command/forecasting/engine.ts` — pure, reusable; uses real `BUSINESS_*_PENCE` constants; committed costs (from Costs) vs scenario additions kept separate (no double-count). NOTE it transitively imports prisma → compute in server actions, pass a serialised view to client (don't import engine into client components).

**DB architecture (important):** 15 additive tables + 15 enums, **no FK into existing tables** (link to platform data is code-level via `metricKey`). `lib/command/business-db.ts` `businessDb`: in deployed envs it **IS `commandDb`** (main DB); `BUSINESS_DATABASE_URL` (in `.env.local`) overrides to an **isolated local Postgres** (`scripts/dev-db.mjs` = embedded-postgres on 127.0.0.1:5433, persistent) so local dev never hits staging. Migration `20261129120000_add_business_ops_workspaces` is purely additive (generated via `migrate diff --from-url <staging> --to-schema-datamodel` — read-only); **prod gets tables via migrate deploy on deploy**. I was NOT allowed to `db push` to staging (classifier blocked) — staging will get tables on its next build's db push; nothing reads business-ops from staging anyway (local uses dev DB, prod uses prod DB).

**Build method:** recon via 4 parallel agents (architecture/metrics/components/dev-DB), then I built the shared foundation, then 4 parallel agents built each workspace over disjoint dirs (lib/command/<x>, app/command/(protected)/<x>, components/command/<x>). Charts hand-rolled SVG (`components/command/charts/Charts.tsx`) — CC has no chart lib, dark-only.

**Verified:** tsc 0 errors; dev-DB persistence + runtime smoke test (`scripts/smoke-business-ops.ts`) against seeded data + LIVE staging metrics (55 agencies, 224 active properties resolved). All 4 routes return 307 on :3001 (compile + auth-gate OK). NOT visually reviewed.

**Dev-only, uncommitted (gitignored or untracked):** `.env.dev`, `.env.local` BUSINESS_DATABASE_URL line, `scripts/dev-db.mjs` (dev DB launcher — keep running), `scripts/dev-seed-business-ops.mjs` (seed), `scripts/dev-business-check.mjs`, `scripts/smoke-business-ops.ts`.

**Outstanding integrations (manual built first):** provider billing auto-population (Vercel/Supabase/Stripe/SendGrid/Anthropic — `Expense.autoKey`+source=auto scaffolded, no API calls); document upload to storage (ExpenseDocument stores path only); MetricSnapshot history backfill (compute-on-demand, no cron per constraint). Related: [[three_billing_flows]], [[reference_client_email_streams]].
