---
name: project_chase_cadence_rebuild
description: "Redesigned client-chase cadence settings (heartbeat pulse UI) + editable escalate-count & per-step on/off — committed staging c9fb1356, NOT pushed; staging DB columns applied"
metadata:
  node_type: memory
  type: project
  originSessionId: fedfeb6d-aa49-4811-a158-9e970efb2fef
---

Rebuilt the real client-chase cadence settings form (`components/automation/AutomationSettingsForm.tsx`) with the redesigned UI prototyped at `/dev/chase-timing`: animated canvas "heartbeat pulse" per step (beat at each nudge, amber escalation spike → coral-gradient avatar = "You"), rhythm cards (Responsive/Steady/Gentle, SOLID selected state + tick + mini-pulse), sliding Seller/Buyer picker (useTabIndicator), collapsible stages (grid-rows Collapse), search, neutral-rest/gradient-hover steppers. Real milestone names (verbose, from MilestoneDefinition) grouped into stages via a presentational `STAGE_BY_CODE` map in the form (DB only has side+orderIndex). Real chaseable set is 30 milestones (vendor VM1-9,16,17; buyer PM1-13,20-24) — the retired enquiry back-and-forth is already excluded via `isClientChaseable` + inactive ReminderRules.

**NEW CAPABILITY built (Ellis chose "build the backend now too"):** editable "reaches you after N chases" (global per scope + per-milestone override) and per-step on/off. Previously client escalation was HARD-CODED `CLIENT_CHASE_COUNT_CAP = 2` + 14-day silence. Now:
- schema: `AgencyChaseRuleOverride`/`BusinessChaseRuleOverride` gain `escalateAfterChases Int?` (null=inherit) + `enabled Boolean @default(true)`; `Agency`/`ProgressionBusiness` gain `clientChaseEscalateAfter Int @default(2)` (global; 2 = legacy cap). Consts in `lib/chase/chaseable-milestones.ts` (CLIENT_CHASE_ESCALATE_DEFAULT/MIN/MAX = 2/1/6).
- `buildChaseRuleSnapshot` (lib/services/transactions.ts) captures escalateAfterChases + enabled per code (resolves override ?? scope-global ?? 2).
- save actions (`updateAgencyChasePolicy`/`updateBusinessChasePolicy`, app/actions/automation.ts) accept global + per-rule fields, shared `validateChasePolicyInput`, delete-at-default now considers enabled + escalate too.
- engine `lib/services/client-chase-cron.ts`: `snapshotEscalateCap`/`snapshotChaseEnabled` readers; cron skips disabled steps + caps at per-rule count (fallback 2/true for pre-existing snapshots → **behaviour unchanged until edited**). `chaseHandoverDate` (lib/reminders/chase-escalation.ts) gained optional `cap` param (cron authoritative).
- `getEditableChaseRules` (lib/services/chase-cadence.ts) resolves + returns escalate/enabled/escalateOverridden; both real pages ([[reference_live_email_copy]] area) pass `initialEscalateAfter`. Agency page de-duped onto the shared helper.

**Ownership UNCHANGED (as Ellis confirmed):** directors edit agency self-managed timings; business owners edit outsourced timings; resolved forward-only at file creation (in-flight files keep snapshot).

**STATUS 2026-10-16:** committed to `staging` branch `c9fb1356` (12 files), **NOT pushed**. Migration `prisma/migrations/20261016190126_client_chase_escalate_and_enabled`. Staging DB columns already applied by hand via pooler (direct 5432 is IPv6-only/unreachable locally; `db push` can't run here) + verified. tsc clean; chase-escalation + relist suites green (+ new cap test). Deploy: push staging→test (staging deploy's `db push` is a no-op, cols exist) → merge master (prod `migrate deploy` applies the migration; additive/default-2 so no behaviour change for existing files).

**Caveats/loose ends:** (1) read-side `chaseHandoverDate` callers (hub.ts/reminders.ts) still pass the default cap (they use live ReminderRule, not snapshot) — "Needs you" surfacing for customised counts is approximate; cron is correct. (2) wording inconsistency: escalation card says "reminders", per-step controls/pulse say "nudge/chases" — Ellis hasn't picked one vocabulary. (3) `/dev/chase-timing` prototype still exists (superseded; can be deleted). (4) "Approx N weeks to exchange" on the cards is illustrative, not computed. (5) dev settings-consolidation clones (app/dev/_settings-shared/tabs.tsx, app/dev/settings-plan/page.tsx) edited on-disk to compile with the new form props but left UNSTAGED (belong to the other settings-consolidation workstream [[project_settings_email_consolidation]]).
