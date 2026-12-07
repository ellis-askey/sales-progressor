---
name: agent-advantage-review
description: "One-by-one founder review of the agent-advantage audit's 10 moves; item 1 DECIDED 2026-10-12 (2 of 4 alerts adopted), items 2-10 pending; dev mock at /dev/agent-alerts"
metadata: 
  node_type: memory
  type: project
  originSessionId: c2aecb91-8c8a-4c38-8030-009b1fa5e772
---

Ellis is reviewing the agent-advantage audit (artifact https://claude.ai/code/artifact/e687b63f-c8f6-43c1-b80d-3ae3a8d1e843) **one item at a time**, plain English, agreeing each before moving on. Nothing is built until agreed; decisions may reverse audit assumptions because gates were often deliberate.

**Item 1 — repoint founder-only overnight alerts to agents: DECIDED 2026-10-12 (not yet built).**
- ADOPTED (2): **"Ready but frozen"** (stalled-before-exchange, from revenue_at_risk detector, reworded without billing angle) and **"Worth a call"** (chase-not-landing reframed as "email isn't reaching this solicitor, phone them" — never "our emails are ignored").
- DROPPED: **"Client disengaged" / portal-gone-quiet** — Ellis deliberately gates client-engagement signals from agencies: showing "clients aren't using it" invites "then we'll give up on TSP" (same reasoning as the 2026-10-05 "Worth a nudge" reframe in hub-view.tsx). This gating stays, permanently.
- DROPPED: **"Solicitor silent"** — duplicate; solicitor chase cap already lands in Needs you via `solicitorHandoverDue` ("No reply from the solicitor, chase them directly", lib/services/reminder-autopilot.ts:135) + bell `solicitor_unresponsive` (lib/solicitor-confirm/chase.ts:624). Dormant only because solicitor auto-chasing (DB switch) is off.
- Presentation agreed: one new HubListCard ("Files at risk") on the hub, same anatomy as Gone quiet / Mortgage offers expiring. Subtitle LOCKED by Ellis: "Our overnight checks have flagged sales that may have stalled or need a follow-up." Audience: agencies (director/negotiator), external sales prog businesses, and internal staff alike. Mock at **/dev/agent-alerts** (app/dev/agent-alerts/, disposable, prod-blocked, uncommitted). Item 1 BUILT 2026-10-12, staging commit a6a36b66 NOT pushed: getFilesAtRisk in lib/services/hub.ts (mirrors revenue-at-risk stalled + chase-not-landing detectors, vis-scoped, openedAt-null honesty guard, excludes attention txs), HubListCard + dismissHubCardAction extended with files_at_risk kind, card leads the hub triage group. Staging DB smoke: 3 real frozen rows. Known gaps: no live-hub screenshot yet; "Worth a call" rows empty until solicitor chasing (DB switch) is on; pre-existing dismissHubCardAction has NO tx-ownership check (Law 7 smell, flagged to Ellis, not fixed — separate concern). Dev mock /dev/agent-alerts still uncommitted, delete when review series ends.

**Why (lesson):** gates in this product are often deliberate founder positioning, not oversights — ask before proposing to lift one ([[flags-live-in-vercel]] for the related "flag off in repo ≠ off in prod" trap).

**Item 2 (AI email reading) — DECIDED 2026-10-12: LEAVE AS IS.** Ellis doesn't recognise the feature and chose to keep both layers gated exactly as they are — no promotion, no routing changes, proposals stay founder-only. Do NOT re-propose unless Ellis reopens it (e.g. after reviewing /command/proposals track record). Recognition dev page built at **/dev/email-ai** (app/dev/email-ai/, disposable, prod-blocked, uncommitted): real EmailAiSuggestions chips with mock emails + link to live /command/proposals for the shadow agent's output. Open question: has Ellis ever seen the chips / what does /command/proposals contain. Note tension: EMAIL_AI_READ_ENABLED is SET in prod env (~mid-Sept) yet Ellis doesn't know the feature — value is sensitive/unreadable, so it may be set to "false"/empty; verify behaviourally before claiming it's live.

**Item 3 (chain news push) — DECLINED 2026-10-12, leave as is.** Ellis, after seeing the full digest mock: "we can't be reliable and accurate with the info. They have enough context in app." **Principle to carry forward: chain-derived facts (often reported/stale) must NOT be pushed into emails/digests — in-app only, where freshness and source context sit beside them.** Chains stay pull-only; access unchanged. Dev mock /dev/chain-digest DELETED. Do not re-propose chain digest lines.

**Item 4 (chain trust labels) — DECLINED 2026-10-12.** No trust chips on chain cards; cards stay as they are. Dev mock deleted. Do not re-propose.

**Items 5-10 — ALL DECLINED 2026-10-12 ("Nah leave all"):** tap-to-reply chain links, date-clash warnings, solicitor-intel activation, enquiry counts, learning loop (already self-planned via medians-ready cron — left alone), seller proof-of-work. **REVIEW COMPLETE.** Final score: item 1 partially built (Files at risk card, staging a6a36b66, NOT pushed); items 2-10 left as is. All dev mocks (/dev/agent-alerts, /dev/email-ai, /dev/chain-digest, /dev/chain-trust) DELETED.

**Standing lesson:** most audit "gaps" were Ellis's deliberate design/positioning choices (client-engagement gating, no chain data in emails, shadow-mode AI, enquiry simplicity). **Do not re-propose any of items 2-10** unless Ellis reopens them himself. Artifact (final state): https://claude.ai/code/artifact/e687b63f-c8f6-43c1-b80d-3ae3a8d1e843

**Outstanding threads:** (a) Files-at-risk commit a6a36b66 on staging awaits Ellis's "push"; (b) pre-existing Law-7 smell: dismissHubCardAction has no tx-ownership check (flagged, unfixed); (c) stale docs (chain docs, PRODUCT_INVENTORY) still misdescribe reality — Ellis never decided on marking them superseded.
