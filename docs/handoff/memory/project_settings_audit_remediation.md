---
name: project_settings_audit_remediation
description: Settings & automation audit (both EA and external SPB sides) + model-A remediation; 6 fix commits on staging UNPUSHED 2026-10-15
metadata: 
  node_type: memory
  type: project
  originSessionId: babe97e3-8a34-4e57-95cb-9c4c60b8e20f
---

Full read-only audit of every settings page across Estate-Agency (`app/(account)/agent/account/*`) and external SPB (`app/(business-settings)/agent/settings/*`) sides, 2026-10-15. No Critical issues (no tenant data-read holes, no wrong-org billing, no unscoped client-supplied-id writes).

**Ellis chose model A:** the responsible party owns per-sale settings — a sale run by an external progression business uses THAT business's settings; self-progressed/TSP uses the agency's. Business-level, NOT per-client-agency. No two-prog "agent takes over" rule (unnecessary once each party owns its own, keyed by `progressionBusinessId`). This is how client/solicitor chases, email wording, sender and (already) weekly updates + handback resolve.

**6 fix commits on `staging`, tsc-clean, NOT pushed, NOT runtime-tested** (f8dc8e00..85659b45):
1. director role guard on 3 `verified-emails` domain/inbox routes (was session-only)
2. portal display reads responsible party (`lib/services/portal.ts`) + removed `setBusinessPortalDefaultAction` write-through into client Agency rows (the multi-progressor bleed)
3. enquiry reply+raise chases gate external files on the business switch not the agency's (`lib/enquiries/chase.ts`, `raise-chase.ts`)
4. weekly update respects `clientEmailsPaused` + contact `emailsPausedAt`/`chasesPausedUntil`
5. outbound drain re-checks file+contact pause for CLIENT_CHASE at send time (`lib/email/outboundQueue.ts`)
6. cron schedule comment fixes

**Must verify on staging before any prod push** (portal render + chase gating are behavioural; no migration — per-business `showPortal*` fields already existed).

**ClientOverview per-client toggles: REMOVED** (commit b4b99b02). The "Service & chasing" + "Portal defaults" cards in `components/progression/ClientOverview.tsx` were dead under model A (business-wide settings own those), so both cards + the flag state/CSS were removed and the overview reflowed (Performance full width; Recent sales + Finish setup 50/50, stacking on mobile). Ellis chose remove over building per-client overrides. Visual change NOT screenshot-verified (no running app in the audit session) — eyeball on staging. The `setClientAgencyFlagAction` server action + `FLAG_FIELDS` in `app/actions/progression-clients.ts` and `ClientAgencyFlags`/`detail.flags` in the loader are now ORPHANED (no caller) — safe to remove in a separate cleanup.

**Data note:** client Agency `showPortal*` rows may hold stale values from past write-through; an agency's self-progressed files use those until re-set via its own settings page.

**Already fixed before this work (audit read a stale snapshot):** handback (`switchServiceType` clears `progressionBusinessId` + rebuilds `chaseRuleSnapshot`), weekly-update party logic.

**Copy critique — to be FILED in the Command Centre critique log (CritiqueNote), still pending:** client-portal page subtitle "These settings apply to every sale unless you change them on an individual file" over-promises — only key dates is per-file (costs/progress/welcome are all-or-nothing). Not auto-filed: the critique log is DB-backed + normally fired from the CC UI with a screenshot, and I would not blind-write to prod. Ellis to drop it in from the CC (or confirm a DB target). See [[project_settings_email_consolidation]].
