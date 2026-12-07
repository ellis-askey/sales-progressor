---
name: project_first_outsourced_free_email
description: "First-outsourced-free celebration email rebuild + Oplah billing-hazard fix; built on staging 2026-09-30, NOT committed/pushed"
metadata: 
  node_type: memory
  type: project
  originSessionId: 555dde7b-5527-4bdf-8267-d103f217f08a
---

Investigation started because the "Your first sale has exchanged" (£0/free) email fired to ellis@thesalesprogressor.co.uk on 7 East Flint (an outsourced, BILLED, 12th-outsourced sale for legacy agency Akeman). Root cause: `first_exchange` retention email keyed off the confirmer (internal SP staff) with no serviceType/eligibility gate.

**Intended rule (Ellis-confirmed):** the free-first-outsourced celebration should go to an agency's OWN agent on their first OUTSOURCED sale to reach exchange, never to internal staff, deduped per-agency. Excluded forever (predate the giveaway): Oplah Ltd `cmoslmvbz00007qjfi7xl7el6` (feeTier=standard!), Akeman `cmou19l8j0000n4djh2enonr7`, Danny Bailey `cmokcvjz80002g9efnl2ony2n`, Meldone `cmpmillv60001148nami391md`, VIA `cmp6s72xa0001pxaxlbuqhq5k`. Those 5 are the ONLY agencies that have ever outsourced; 0 freebies ever consumed. Self-managed `first_exchange` left as-is (just gated to self_managed + non-internal); the 5 are NOT blocked from the self-managed one.

**Key hazard found + fixed:** Oplah (standard tier) has 12 outsourced files but 0 non-migrated exchanged → `billing-trigger.ts` count (excludes migrated) would MIS-GRANT firstOutsourcedFree (a free file) on its next real outsourced exchange. Fixed via new `Agency.firstOutsourcedFreeEligible` flag.

**Built (staging only, 2026-09-30, on `staging` branch, uncommitted):**
- Migration `prisma/migrations/20260930180000_add_first_outsourced_free_eligible/` — adds `Agency.firstOutsourcedFreeEligible Boolean @default(true)` + backfills false for the 5 prod IDs (no-op on staging). Applied to STAGING via `db push` (staging uses db push, NOT migrate deploy — [[reference_deploy_db_architecture]]). Prod backfill runs when Vercel `migrate deploy` picks up the migration file. Staging direct host was down; used session-pooler URL (6543→5432) to db push.
- `billing-trigger.ts`: ineligible = feeTier legacy OR firstOutsourcedFreeEligible=false → forces "not first".
- `first-exchange.ts`: added `variant: "self"|"outsourced"` — only the two £0/next-sale copy lines differ ("Your first outsourced sale is on us.").
- `retention/index.ts`: new key `first_outsourced_free` (transactional).
- `retention.ts`: `maybeFireFirstExchangeEmail` restricted to self_managed + non-internal; new `maybeFireFirstOutsourcedFreeEmail(txId)` (outsourced + firstOutsourcedFree stamp, agency agent, per-agency dedup).
- Wired in BOTH `milestone-confirm-notify.ts` and the parity block in `app/actions/milestones.ts` (VM19/PM26).
- Tests: `__tests__/services/retention-first-exchange.test.ts` (8) + updated phase1a mock. tsc clean; 38 affected tests green.

**Not done:** commit, push to master, prod deploy/migration. Prisma `generate` hit Windows EPERM (dev server locks engine DLL) but types regenerated fine.
