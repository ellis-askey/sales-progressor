---
name: project_outsourced_sunset
description: Big 8-week pivot — TSP stops selling outsourced progression; agents free+£50/exchange; reversible master switch; website by Christmas
metadata: 
  node_type: memory
  type: project
  originSessionId: 5e8fd4dd-6033-4a67-8738-1915762a142b
---

Major business-model pivot (critique 2026-11-12). TSP stops *selling* outsourced progression to new agents and becomes a platform. Living doc + plan: `docs/active/outsourced-sunset/00-decision-and-plan.md` (single source of truth — read it first on any related work).

**New model:** estate agents = free to use + **£50/exchange FLAT** (no tiers, no bands, no automatic free — confirmed 2026-11-12); external sales-prog businesses = £59/user + £39/team-member + £5/added-sale (already LIVE); TSP = platform only (no new outsourced intake). The old £250–£350 outsourced bands are **gated off not deleted**; the EXISTING outsourced tail keeps billing current rates until the book clears (~Feb, the ~£8k). Self-managed is currently hard-coded £0 (`fee.ts`, `billing-trigger.ts:104`) → changes to £50; bump `pricing-version.ts` so in-flight sales keep stamped price.

**THREE gates, not one (don't conflate):**
1. **Intake gate** — new agents can't outsource to TSP; marketplace/intro is the replacement. Flips New Year (~1 Jan 2027).
2. **Marketing/public model** — website + terms + in-app pricing flip. **HARD deadline: Christmas ~25 Dec 2026.** Website is a **separate Vercel deploy** (we have access).
3. **Internal servicing** — the EXISTING outsourced book (Boardwalk + TSP's own, ~£8k fees) is serviced out **privately to ~Feb 2027**, NOT handed back. Internal progression tools stay live for these files.

**The master switch = "gate, don't delete."** One superadmin flag; outsourced code stays, wrapped behind it; revert = flip back on, no rework. Gates agent-facing intake + marketing ONLY — never internal servicing, never UI polish.

**Boardwalk:** same tier as any agent, minus **41** gifted free sales (confirmed 2026-11-12 from the migration CSV — 42 address rows minus the fake `12 Juniper Way` example). Their files are **self_managed** (agent import path) = clean test case of the new model. No card captured yet; needs card capture before the 41 run out.

**Free sales = MANUAL per-sale grant, NOT a numeric allowance (confirmed 2026-11-12).** Ellis: "click which sales are deemed free is probably better." Mechanism = a CC "mark this exchange free" control reusing the existing `PropertyTransaction.freeOnExchange` flag (no new core schema); optional bulk helper for Boardwalk's 41. Still CC-editable / a marketing lever, just expressed per-sale.

**Growth (New-Year push):** automated email campaigns to agents; agent-invite loop via the exponential Boardwalk chains.

**Week 1 audit DONE (2026-11-12):** full classified inventory in `docs/active/outsourced-sunset/01-audit-inventory.md` (6 mappers). Key: the ONE determination chokepoint is `lib/services/transactions.ts:1230-1231` (serviceType born from progressedBy); gate there + the 2 intake toggles + the director "Switch to TSP" pill (`PropertyHero`/`SwitchServiceTypeModal`/`switchServiceTypeAction`) + default (`default-progressed-by.ts`). CC has NO intake surface (read-only). Portal already white-labelled to agency; only client-facing GATE = outsourced intro email (`send-outsource-intro.ts`). Servicing stays live via `access-scope.ts:140-149`. Clone `saveAgencyFeeAction`+`AgencyFeeEditor` for CC controls. **Decisions #2/#3 above out-of-scope/keep; broker rules unchanged (`broker-card.ts:38-59`).**

**Week 2 BUILT — intake gate (staging, NOT pushed, 2026-11-12):** flag `outsourcedIntakeEnabled()` in `lib/progression/flags.ts` reading env `OUTSOURCED_INTAKE_ENABLED` (defaults ON: `!== "false"`, so inert until flipped). Gates the two server paths into new agent→TSP outsourcing — `createTransactionAction` (agent send-to-us, no external progressor = TSP) + `switchServiceTypeAction` (director hand-over to TSP) — throwing/erroring only when the destination is TSP (null progressionBusinessId). External-progressor routing, admin migration, internal servicing, external-business model all UNAFFECTED. UI hide: new-sale "Send to us" toggle (`NewSaleFlow` prop `outsourcingToTspAllowed` + `app/agent/transactions/new/page.tsx` forces default to self-progress) + file-page "Switch to TSP" pill (`[id]/layout.tsx` `canAgentHandOver`). Commits 8a483c21 (server) + aea5bc0b (UI); docs 6b0771de. **Flag ON = byte-identical to today.** To flip at New Year: set `OUTSOURCED_INTAKE_ENABLED=false` in Vercel (see [[reference_flags_live_in_vercel]]). **£50 billing BUILT (staging, NOT pushed, d61db1b0):** pricing version `2027-01_flat_fifty` (consts in `lib/billing/pricing-version.ts`: `PRICING_VERSION_FLAT_FIFTY`, `FLAT_EXCHANGE_FEE_PENCE=5000`, `isFlatFiftyVersion()`). `createTransaction` stamps it ONLY when switch off (`outsourcedIntakeEnabled() ? CURRENT : FLAT_FIFTY`) + drops `permanent_free_self` freeReason then. `computeFee` gained 5th param `pricingVersion` → flat £50 (kind in_house_fee, label "Per exchange"), VAT-split normally, ignores legacy tier; **default undefined = today's behaviour** so untouched callers unchanged. `billing-trigger` bills flat-fifty self-managed files (guarded the self_managed-free early-return + first-free giveaway with `!isFlatFiftyVersion`); still honours `freeOnExchange`. Threaded pricingVersion into: accrual, running-total (2 sites), billing-reversal, lifetime. 15 fee + 25 billing tests green. **Tied to the SAME switch as intake (one New-Year flip). Nothing retroactive (per-file stamp frozen).**

**CC revenue forecasting DONE (61660a16):** pricingVersion threaded through all 7 computeFee sites in `lib/command/revenue.ts` (both functions) so flat-fifty files forecast/bank at £50 not £0.

**Per-sale "mark free" CC control DONE (17d636b5):** superadmin action `setSaleFreeOnExchangeAction` (`app/actions/sale-billing.ts`) toggles `freeOnExchange` on a not-yet-billed file (already-billed refused → reversal path). UI = `components/command/agency-file/MarkFreeToggle.tsx` Free/£50 toggle in the CC agency sales table, shown ONLY on flat-fifty files (`getAgencySales` now returns freeOnExchange+pricingVersion; page gates with `isFlatFiftyVersion`). Boardwalk's existing 41 are pre-flip free_self (already £0) — the grant is for post-flip £50 sales we want to comp.

**In-app copy gating (#1) DONE (staging, not pushed, 2026-11-13):** all behind the switch, byte-identical when on. B onboarding `4a89e07c` (`app/agent/layout.tsx` forces agencyModeProfile=self_progressed to WelcomeModal when off → self-progress framing). A emails `7dbc037e` (`lib/emails/retention/index.ts` buildActivationDay1 + buildSaleConnected feature-strip/body gated via feat1/feat2/intro/pricing vars, on-branch = exact current strings for byte-identity; `lib/services/retention.ts` skips send_to_us_drop_21d dispatch when off). C pricing `3f48f294` (`PlanTermsCollapsed` outsourcedIntakeOn prop → "£50 per exchange" vs £250-350; `MetricsStrip` sub-labels; `billing/page.tsx` passes the flag; `EarningsBuilder` hides "Self-progress/Free" row + "first sale on us" when off, prop threaded from NewSaleFlow). **Carve-out:** billing-page Payment-method block ("send to TSP's own team") LEFT for billing-engine card-requirement work (logic not copy).

**Verification guide = `docs/active/outsourced-sunset/02-verification-guide.md`** — the December walk-through (flip switch, tour every visible change; with switch ON nothing changes). Ellis will spot-check everything in December by flipping the switch and having me guide him surface-by-surface.

NOT YET (both DEFERRED to Christmas shutdown / mid-December per founder 2026-11-13): marketplace/intro (Workstream B, DARK foundation only, must not touch external-SP users); billing-engine card-requirement for £50 (agent needs a saved card to pay £50/exchange — decide when we ask + the billing-page Payment-method copy, the one carve-out left from #1). PAUSED here 2026-11-13 — app-side new model otherwise complete, all on staging NOT pushed.

**`/outsource` = MARKETING bucket, NOT #1 (founder 2026-11-13):** it's a public no-auth COLD-OUTREACH landing (`portal.thesalesprogressor.co.uk/outsource`), not linked anywhere in-app — reached only via outreach-email links. Ships/dies with website+outreach (Christmas/growth). Note: outreach engine (`lib/outreach`) already bans the word "outsource" in generated copy.

**LAST (founder):** website+terms (Christmas, separate Vercel deploy, Ellis does it), growth engine (already ~built). Workstream B must keep NOTHING visibly changed for external-SP users.

**Open:** marketplace depth (full directory vs light "request intro") flexible by how much gets built; terms ownership "at the time".
