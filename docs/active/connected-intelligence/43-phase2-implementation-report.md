# Phase 2 — consolidated implementation report (local, pre-deployment)

**Status: Phase 2 implemented + locally verified; NOT deployed.** All work is on `staging` as
file-scoped local commits (unpushed). One consolidated staging deployment remains the agreed cadence,
after which the native acceptance + independent DB verification + the mandatory running-application
regression (doc 41 §8.5) run, then formal closure. No pushes / deployments / staging-DB / production
changes were made.

Phase 2 = **Daily operational functionality**: the write/action layer closing the loop around the
shipped email-chase + milestone-confirm. Built strictly per the approved plan ([doc 41](41-phase2-plan.md))
and the pre-/in-flight founder decisions; baseline + classification detail in [doc 42](42-phase2-batch2a-baseline.md).

## What shipped (new MCP tools)

| Tool | Actions | Class | Canonical reuse |
|---|---|---|---|
| `manage_chase` | record · snooze · wake · escalate · hold_lane · pause/resume file·party·contact | D (internal) | `reminders.ts`, `chase-reschedule.ts`, `chase-automation.ts` |
| `manage_task` | assign · reassign · reopen | D | `manual-tasks.ts` (+ canonical `listAssignableAgentsForAgency` eligibility) |
| `manage_enquiry` | log_movement · touch · record_chase · set_expected · pack_hold | D | `lib/enquiries/tracker.ts` |
| `preview_enquiry_chase` / `send_enquiry_chase` | the solicitor enquiry-chase send | **C** | `manual-chase.ts sendEnquiryChase` |
| `preview_checkpoint` / `manage_checkpoint` | create · confirm · nudge · archive | **C** | `checkpoints.ts` |

**Reused, not rebuilt (per the record-vs-send discipline):** `raise` (PM14) and `satisfy` (PM20) are
milestone confirmations — performed by the shipped `preview_milestone_confirmation` + `confirm_milestone`
(decision 4), no new tool. Client/contact chase-with-send is the shipped `send_email` + bound `chaseTaskId`,
which preserves every canonical chase-now outcome (full `applyChaseToTask` advance + first-chase portal
echo/push + correspondence + idempotency) — doc 42 §F.

## Architecture (consistent across all batches)

- **One implementation per operation.** Every write delegates to the app's own canonical service, made
  injectable with the I-1B `db = prisma` contract (UI path byte-identical — the server actions call with
  the default singleton and were not otherwise changed). No parallel business logic.
- **Class D (internal):** runs on the restricted `tsp_mcp` role inside one scoped transaction,
  idempotent (`McpIdempotencyKey`), audited (`McpIntegrationAudit`), consequence stated in the reply. No
  client send. The one internal external effect (escalate's file-owner push) and any client-facing echo
  (enquiry replies-in) run **post-commit** honouring the staging delivery intercept (held).
- **Class C (consequential / external):** mirror the shipped `send_email` / `confirm_milestone` pattern —
  a preview resolves + previews the consequence and mints a **bound, single-use, human-confirmed,
  server-re-validated** approval; execute re-validates and refuses a **stale** approval (a drift
  `stateVersion` catches a changed enquiry court / recipient / sender, or a changed checkpoint state).
  External sends run **after commit** through the existing delivery mechanism, intercepted on staging
  (held, never sent); checkpoint create/confirm/archive run the row write + the exchange-gate lock/unlock
  atomically in the restricted tx (the gate helpers take the tx); idempotent; no double-send / double-advance.
- **No new infrastructure:** no new queue, worker, poller, projection store, delivery subsystem or schema.

## Founder decisions + resolutions (all incorporated)

- Record-a-chase (internal) is distinct from send-a-chase (external, approval + intercept) — enforced
  across chase and enquiry. The ↻-with-client-push echo path is NOT class D.
- Task assignment matches the ordinary app's canonical eligibility (`listAssignableAgentsForAgency` +
  active-membership), enabled by one minimal `mcp_user_teammate` RLS policy (agency-scope, own agency,
  non-credential columns + `isDemo`). Task removal stayed **deferred** (no native soft-delete; no schema
  change) — `manage_task` ships assign/reassign/reopen only.
- Checkpoint = create + confirm + nudge + archive (all class C; un-confirm deferred).
- Running-application regression is a **mandatory** phase-end acceptance gate (doc 41 §8.5).

## Security + DB privileges added (minimal, all parent-visible `WITH CHECK`, NO DELETE)

`SolicitorChaseState` FOR ALL · `OutboundMessage` INSERT · `Contact` UPDATE (`emailsPausedAt`+`updatedAt`
only) · `EnquiryMovement` INSERT · `Checkpoint` INSERT+UPDATE · `CheckpointConfirmation` INSERT ·
`User` SELECT gains `isDemo` + the `mcp_user_teammate` row policy. Everything else was already granted
(`ChaseTask`/`ReminderLog`/`MilestoneCompletion`/`EnquiryTracker`/`ManualTask`; `PropertyTransaction`
pause-flag columns ride the existing write guard). **Proven by explicit negative tests:** `FOR ALL`
grants no DELETE (`SolicitorChaseState` DELETE refused); `OutboundMessage` INSERT-only (UPDATE refused);
`Contact` UPDATE column-limited (`name` refused); the teammate RLS exposes rows not columns (`password`
SELECT refused on a visible teammate).

## Verification (local)

`npm run mcp:canonical-verify` (embedded-postgres, real schema + RLS): **ALL CANONICAL-INTEGRATION CHECKS
PASS**, `tsc --noEmit` clean, across every batch. Covered: restricted-role PERMIT in-scope / REFUSE
cross-tenant / REFUSE no-context for every new write grant; idempotency; pause/resume symmetry +
blast-radius isolation (file ≠ party ≠ contact); assignee eligibility (same-agency active permitted;
cross-agency + deactivated + not-a-teammate refused); enquiry movement court-flip + echo-held-under-intercept;
class-C preview-mints-approval + unapproved/bogus-ref refused + drift-refused; the exchange-gate write
grants. Scale (10,504-live-file) Phase-1 sweep still passes.

**What is deliberately native-acceptance (not harness-testable), matching how `send_email` /
`confirm_milestone` are verified:** the full class-C *approved execute* (the human approval step can't be
performed in the harness) — i.e. an actually-sent (intercepted) enquiry chase, and a confirmed checkpoint
opening/holding the exchange gate + its bell notification + the nudge push. These run on the privileged
app client post-approval and are exercised in the single native-acceptance pass after the phase-end deploy.

## Commits (file-scoped, on `staging`, unpushed)

`acec2710` chase/task injectable refactor · `f49bf2ac` manage_chase + manage_task · `033e5314` task-assign
eligibility + privilege proofs · `e35964a1` enquiry tracker injectable · `eabd1bde` manage_enquiry ·
`067c1548` sendEnquiryChase extract · `9bb82c4a` enquiry chase send (C) · `176bc10d` checkpoints injectable ·
`3ee5e772` manage_checkpoint (C).

## Remaining (phase-end, per cadence)

1. One consolidated staging deployment (with the approved MCP RLS applied to staging).
2. Comprehensive **native acceptance** (one conversation exercising every new action + the class-C
   approve→execute paths, with held sends reported as held) + **independent DB verification**.
3. The **mandatory running-application regression** of the affected UI surfaces (doc 41 §8.5 / doc 42 §D).
4. Formal Phase 2 closure.
