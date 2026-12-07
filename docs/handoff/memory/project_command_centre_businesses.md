---
name: project_command_centre_businesses
description: "Command Centre adaptation for external Sales Progression businesses — Phases 1+2+3 ALL LIVE on prod (pushed 2026-10-09, master @ 84c20b3c)"
metadata: 
  node_type: memory
  type: project
  originSessionId: a313e174-14e4-4746-8ea0-5807bf8f16e8
---

Making the Command Centre (superadmin) aware of external ProgressionBusiness customers. Plan doc: `docs/active/command-centre-businesses/00-plan.md`. Audit origin: three-agent map of CC pages + revenue surfacing + business income model.

**Built on staging, NOT pushed (2026-10-09):**
- **Phase 1** — `lib/command/businesses.ts` (getBusinessesOverview / getBusinessDetail), `/command/businesses` list + `/command/businesses/[id]` drill, `components/command/businesses/StatusPill.tsx`, nav item under Day-to-day. Commits f00107f6, 30356d3c, c76384b0.
- **Phase 2** — Revenue integration: `/command/revenue` gains a "Total income this month · due on the 1st" hero + Recurring-MRR / Business-income / Provider-10%s tiles + a businesses strip + business payment risks; breakdown gains a `business` metric statement. `revenue.ts` referralIncome gained `wonThisMonthPence`; `businesses.ts` gained getBusinessesRevenue + getBusinessesStatement. Commits 86ff576e, 1ea3046e.

**Key decisions (locked with founder):**
- Income model = three streams, ONE basis: *earned this month → billed on the 1st of next month*. Agency = sales exchanged this month; provider 10%s = quotes WON this month (`QuoteRequest.status='won'`, statusChangedAt in month — "won" is a manual CC action, not survey-date); business = this month's MRR + £5s.
- Business income is PLATFORM-wide (not attributable to a client agency), so the new Revenue section shows ONLY on the unscoped view (`mode==='combined' && no agency filter`). Scoped views unchanged.
- Data already existed — `getBusinessBillingSummary` / `getBusinessPaymentState` (lib/progression) do the maths; CC just reads via commandDb. Status pill: live / no_card / payment_failed / blocked.

**Phase 3 — BUILT on staging (unpushed), 4 pieces:** PR6 (84442e73) Overview "Today" businesses tile (active/MRR/sales-today/quiet/payment-issues, unscoped view) + "quiet"=paying-but-0-sales-this-month churn flag (badge on Businesses list; `quiet` on BusinessOverviewRow, `quietCount` on BusinessesRevenue). PR7 (3399b84c) business-billing cron label in lib/command/cron-info.ts (job already scheduled + writes JobRun via runJob — just needed the label). PR8 (b28d6291) "Managed by {business}" blue tags on Agencies agent-table + Files browser (getAgencyBusinessMap / getBusinessNameMap in businesses.ts; ManagedByTag component; FileListRow gained progressionBusinessId). Phase 2 commits were 86ff576e + 1ea3046e; Phase 1 f00107f6/30356d3c/c76384b0.

**Open founder Qs (defaults in plan):** promote provider referrals fully into headline vs keep as summed sub-line (default: keep block, sum into total); MRR run-rate vs collected-this-month (default: run-rate as KPI, this-month in total).

Verified: tsc clean + routes build (307). NOT verified: rendered output with live data (superadmin-gated; staging may have no businesses). See [[feedback_sales_prog_commit_sweep]] [[feedback_no_auto_push]].
