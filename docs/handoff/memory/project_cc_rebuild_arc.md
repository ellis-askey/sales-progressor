---
name: project_cc_rebuild_arc
description: "Command Centre rebuild arc: Agencies + Today/Overview LIVE PROD (pushed 2026-10-21, merge 3dc0bc7a reunified staging/master); next page = Ellis's choice"
metadata: 
  node_type: memory
  type: project
  originSessionId: 5e957e6c-ee9e-460c-bb76-3f0a10406d48
---

Page-by-page Command Centre rebuild with Ellis, started 2026-10-21. Governing rule: [[feedback_cc_rebuild_conservation_rule]] (relocate don't delete, zero capability loss). Prior review arc context: [[project_command_centre_review]].

**Agencies page (/command/agencies) DONE — 3 commits on staging, NOT pushed (2026-10-21):**
- `6fc21179` PR1: Agency File (`/command/agency/[agencyId]`) = editable per-agency cockpit. Automation switches editable (reuses updateAgencyChaseStream/WeeklyUpdate/WhatsAppStream actions via new `components/command/agency-file/AgencyAutomationControls.tsx`; agency-owned toggles shown read-only "agency-set"), fee editor (`AgencyFeeEditor.tsx`), per-agency Setup section (shared `ReadinessDetail.tsx` extracted from the board; `getAgencySetupReadiness({agencyId})` single-agency mode skips isInternal filter), managed-by businesses in header (new `getManagingBusinesses` in businesses.ts, returns ALL live links because multi-business is possible), all dead-end rows now link (sales/emails/reachability → /command/files?tx=, team → agent page, agent page → Agency File). Email header now shows clicked count.
- `c335cc99` PR2: list page = 3 tabs. **Agencies** roster: EVERY non-internal agency (not just usage cohort), Progression column (Self/TSP/Mixed from modeProfile, or ManagedByTag), team, use·7d, device, setup pill n/6, fee chip, auto count x/6, status; rows → Agency File; "Show N not set up" filter (?setup=gaps); fee tier counts in footer. **Agents**: old agent table + agency cell links to Agency File. **Controls**: ONE matrix (`AgencyControlsMatrix.tsx`) = 3 chase + weekly + 2 WhatsApp columns, per-column all-on/off (new `setAllAgencyChaseStreamAction`, `setAllWhatsAppStreamAction`), masters strip (chase master badge links to /command/solicitor-chase; weekly eligible count). Page now honours sidebar scope filter (mode+agency; tiles recompute from scoped agents; "Following the sidebar scope filter" note). Legacy ?view= URLs map to tabs; ?since=7d forces roster. DELETED: AgencyFeeManager, AgencyChaseControl, WeeklyUpdateControl, WhatsAppControl, AgencySetupReadiness (board).
- `38fb5042` PR3: readiness inbound N+1 → single groupBy; shared `lib/command/format.ts` (fmtDuration/fmtHoursShort/fmtRelative/initials/avColor — agent-detail "0m" vs list "—" drift resolved to "—"); Files tooltip discloses open-session files-before-hours asymmetry.

**Verified:** tsc exit 0 after each PR (run via `node node_modules\typescript\bin\tsc --noEmit` — see hazard below). NOT visually verified on staging yet.

**Environment hazard found 2026-10-21:** another tab's npm install wiped `node_modules\.bin` and `.prisma/client` mid-session → `npx tsc` resolves the FAKE "not the tsc command" package and pre-commit hook's tsc phase false-fails (warn-only). Fixed types via `node node_modules\prisma\build\index.js generate` (engine-dll EPERM rename is harmless, types regenerate). Ellis may need `npm install` once dev servers are stopped to restore .bin.

**Tie-ins carried to later pages (do when we reach them):**
- Businesses page: TSP has no visible existence anywhere (every query filters isTsp:false; TSP files = progressionBusinessId null). Proposed: pinned TSP row or TSP ops view.
- Solicitor chasing page: decide whether the global chase master becomes a real switch on Controls or stays only there (Controls links to it today).
- Scope filter: only ~11 of ~60 CC pages honour mode/agency; agencies now does; Businesses/Files/detail pages still don't.
- Agency File: expectedExchangeDate still fetched-but-unrendered; reachability "some parties" scope never produced; Agency.isInternal surfaced nowhere (set only by archived scripts).
- getAgencyBusinessMap returns ONE name per agency — silently drops extras if an agency has 2+ managing businesses (Agency File handles multi correctly via getManagingBusinesses).

**Today page (/command/overview) DONE — 4 commits on staging, NOT pushed (2026-10-21):**
- `4b2b760e` PR1 scope honesty: pulse strip + today-vs-avg read scope-matched DailyMetric rows (txScope + userScope merged by date, 7-day zero-filled series so avg divides by 7); zero-baseline deltas render "new · nothing prev week" instead of grey "no change"; signups tile carries scopeQs into Agencies roster (dropped dead view=agency param). scopeQs helper only appended to scope-AWARE targets (agencies/outbound/revenue/activity) — files/insights links stay plain deliberately.
- `3e8665c3` PR2 populations: "Who's doing the work — last 7 days" (Self / TSP — our team / Progression businesses; sales started, milestones, chases; live counts via serviceType + progressionBusinessId over last7Start window; combined-mode only, agency filter applies) REPLACES SP-vs-PM. Businesses strip slimmed to flow: sales today (now isTsp:false — was inconsistently including TSP), actions yesterday (getBusinessesPulse), payment issues (direct column count), "N active →"; getBusinessesRevenue + getBusinessesFriction fan-outs REMOVED from the 60s AutoRefresh loop. Stuck rows wear ManagedByTag (getBusinessNameMap).
- `636200e4` PR3 signals+tiles: signal rows use displayFor() plain titles + per-signal hrefs (were raw slugs in dead divs); badge groupBy adds acknowledged:false (now matches Briefing tally); SEVERITY_MEANING exported from lib/command/signal-display.ts (insights imports it); badges get title= meanings. Exchanges tile replaces AI-drafts (transactionsExchanged added to aggregates + TodayLive in lib/command/today-live.ts) → links /command/revenue; Milestones → /command/activity; Chases → /command/outbound?from=; stuck headline → /command/files?att=idle. Experiments block → one-line "Growth tests: N running · M proposed", hidden at zero.
- `2e213d42` PR4 relocation: portal opt-out widget moved to /command/adoption (gains isInternal:false exclusion + all-time disclosure, renders only when >0); pipeline hides at 0 drafts + both scans add isMigrated:false.

**Verified:** tsc exit 0 after each PR (node node_modules\typescript\bin\tsc). NOT visually verified. Mid-session the OTHER tab had transient tsc errors in automated-emails files (noted in PR1 commit body); cleared by their later commit.

**Today-page items deliberately NOT done (note for later pages):** Files/insights deep links don't carry scope until those pages honour it; outbound lacks a purpose=chase filter (chases tile links window-only — add filter when Messages page is reviewed); pipeline's two unbounded scans remain (small at current scale; bound when Files/pipeline gets a real home); WhatChanged context is still global in scoped views.

**SHIPPED TO PROD 2026-10-21 ~18:05:** all 7 CC commits + auto-emails visual pass (6ffcaf7c) live on portal.thesalesprogressor.co.uk (deployment c3yxdrfy3, Ready, domain verified). Promotion note: the other session had been promoting to master via cherry-picks (diverged SHAs); I reunified with merge commit 3dc0bc7a (tree = staging, content-verified master+3 commits exactly), so staging→master is fast-forward from now on. No migrations were in the gap.

**Next:** Ellis picks the next page (Businesses and Files both have queued tie-ins; Briefing severity vocab "leak" still raw jargon in badges there too).
