# Phase 2 — consolidated implementation report (local, pre-deployment)

> **Closed 2026-12-06 by [`49-phase2-closure.md`](49-phase2-closure.md)** (the Phase-2 status-of-record).
> Phase 2 is functionally accepted and closed, deployed to staging (now served by `cc7ad7f7`), subject to the
> documented limitations — chiefly the still-unmet §8.5 ordinary-app running-application regression. This
> report is preserved as the implementation predecessor record; the authoritative closure position lives in
> doc 49. (The "NOT deployed" status line below reflects the state at the time of writing.)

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

## Pre-deployment hardening (findings resolved locally, 2026-12-04)

1. **Enquiry chase durability (lifecycle trace).** approval-consume (restricted tx, single-use +
   `McpIdempotencyKey`) → post-commit `sendEnquiryChase` (app client): `sendChainEmail` → then, ONLY on a
   successful or deliberately-held send, the downstream (quiet-clock `markEnquiryChased` + `logChaseSend` +
   `logEnquiryChaseComm`). Crash recovery: (a) after consume, before delivery → approval burned, nothing
   sent, chase NOT advanced → recover by re-preview (no double-send, no false advance); (b) after provider
   acceptance, before recording → same exposure as the **canonical UI manual chase** (both use the direct
   `sendChainEmail` path, which has no durable queue for a SOLICITOR recipient — the client-contact queue
   can't hold it); (c) after recording, before the fire-and-forget `logChaseSend`/comm → canonical parity
   (those are `.catch` best-effort). **Conclusion:** durability == the canonical UI chase; a durable
   solicitor-send queue would be NEW INFRASTRUCTURE (forbidden) and would diverge from canonical, so it is
   NOT added. Double-send is prevented by the single-use approval; a failed send never advances the chase.
   **Checkpoint:** the consequential effect (the exchange-gate lock/unlock) commits ATOMICALLY in the
   restricted tx (better than the chase); only the courtesy file-people bell + the client push are
   post-commit (lossy best-effort, canonical parity; the push honours the intercept).
2. **Exact approval binding (fix applied).** The enquiry chase approval now binds the EFFECTIVE recipient
   (`toEmail`, agency-override-aware via `resolveSolicitorContactForAgency`) + solicitor CC + resolved
   client-CC emails + court + sender in the drift `stateVersion`, and subject/body/cc-selection/evidence in
   the payload hash. A change to recipient / CC / comms-pref / sender / court / subject / body between
   preview and execute REFUSES the stale approval. The tokenised `/s/` link is stateless HMAC, appended at
   send, bound by transaction+side (its destination/scope/purpose cannot differ from the approved preview),
   and is deliberately NOT in the hash (its per-call timestamp would otherwise false-drift).
3. **Held represented accurately (fix applied).** A staging-held enquiry chase records the correspondence
   with status `queued` (held in the pipeline), never `sent`; `internetMessageId` null; no SendGrid send →
   no delivery webhook → delivery records never claim delivery. The MCP reply says HELD.
4. **Concurrent-commit reconciliation (`ddbd2f1c`, solicitor CC variation).** It made the manual enquiry
   chase resolve the agency-overridden solicitor recipient (`toEmail`) + CC; my MCP send DELEGATES to that
   same `sendEnquiryChase`, so it inherits the behaviour (not merely compiles) — and item 2 updates my
   binding to match. Their change is preserved; nothing reverted.

## Consolidated verification (final combined committed state)

- **Automated suites ALL PASS:** `mcp:canonical-verify` (restricted role + RLS, every Phase-2 action
  variant: permit in-scope / refuse cross-tenant / refuse no-context; idempotency; pause/resume symmetry +
  isolation; assignee eligibility; enquiry court-flip + echo-held; the class-C approval machinery
  —unapproved/approved/replay/stale— via `consumeAndExecute`; the new write grants), `mcp:corr-action-verify`
  (D3+D4 evidence + chronology + ABA/stale), `mcp:persist-verify` (approval revocation/refresh/grant). `tsc`
  clean. Negative privilege proofs: `FOR ALL` grants no DELETE; `OutboundMessage` INSERT-only;
  `Contact` UPDATE column-limited; teammate RLS exposes rows not columns.
- **Effective restricted-role privileges:** exactly the intended ops/columns (proven above); no DELETE
  anywhere added; `commandDb`/privileged clients never reachable from the MCP layer.
- **Schema + env compatibility:** NO schema change (all grants are on existing tables/columns); NO new env
  var. The additive MCP tables/flags from Phase 0/1 already exist; MCP stays dark-by-default.
- **Response size / query efficiency / tx duration:** each write is one short scoped transaction (a handful
  of indexed `find`/`update`s + the gate helper); class-C adds a preview + a consume (two short txns, the
  shipped 3-call pattern). Responses are proportionate summaries (no file dumps). No N+1, no unbounded scan,
  no oversized IN.
- **Infra cost at 1× / 10× / 100×:** writes are user-driven + rare, linear with active connections, each a
  single short tx; no new polling/worker/queue/projection. The dominant scale risk is unchanged from Phase 1
  — the restricted-role connection-pool ceiling (sized in Phase 6), NOT tool count or token cost.
- **No unintended ordinary-application behaviour change:** every canonical service kept its signature with
  `db = prisma` defaulting, so the UI server actions (which call without `db`) write byte-identically;
  return types only widened (ignored by existing callers). Confirmed by `tsc` + delegation review + the
  harness proving the shared services on the restricted role. The running-application regression (below) is
  the final confirmation and is a phase-end gate.

## Staging deployment package (PREPARED — not executed)

- **RLS SQL:** regenerated from the authoritative source into
  [`migrations/staging_mcp_consolidated.generated.sql`](migrations/staging_mcp_consolidated.generated.sql)
  (emitter verified: no `tsp_app` role, no dev passwords, `tsp_mcp` created password-less). It is idempotent
  and includes all Phase-2 grants: `SolicitorChaseState` FOR ALL; `OutboundMessage` INSERT;
  `Contact` UPDATE(`emailsPausedAt`,`updatedAt`); `EnquiryMovement` INSERT; `Checkpoint` INSERT+UPDATE;
  `CheckpointConfirmation` INSERT; `User` SELECT(+`isDemo`) + `mcp_user_teammate`.
- **Apply order (Law 3 — staging first):** (1) push the branch so `prisma db push` creates any additive
  Prisma-modelled objects (none new in Phase 2); (2) ensure `tsp_mcp` password is set out-of-band;
  (3) run the generated SQL (idempotent) in the Supabase SQL editor against **staging**. Enabling RLS is
  inert for the BYPASSRLS app role; the policies only gate `tsp_mcp`.
- **Push contents:** all committed `staging` work (Phase 2 commits below + every other session's committed
  work, e.g. `ddbd2f1c` solicitors). Build from the committed state; one build, repoint the stable staging
  alias only after candidate verification; leave unrelated staged/unstaged/untracked work untouched.

## Deployment-day checklists (PREPARED)

- **Candidate verify:** `/api/healthz` commitSha matches the pushed HEAD; MCP tool list includes the new
  `manage_chase`, `manage_task`, `manage_enquiry`, `preview_enquiry_chase`, `send_enquiry_chase`,
  `preview_checkpoint`, `manage_checkpoint` (and the Phase-1 reads); OAuth handshake works; restricted role
  = `tsp_mcp` (NOBYPASSRLS); `mcpDeliveryMode` forced **intercept** on non-prod.
- **Native acceptance (one conversation):** record/snooze/wake/escalate/hold_lane + pause/resume
  file·party·contact; task assign/reassign/reopen; enquiry movement/touch/record_chase/set_expected/pack_hold;
  raise (PM14) + satisfy (PM20) via confirm_milestone; an enquiry chase send (preview → approve → send,
  **held** reported as held); checkpoint create/confirm/nudge/archive (preview → approve → execute, gate
  consequence correct, nudge held). Every external send reported HELD.
- **Independent DB verification:** each action's row(s) + side-effects exist and match; the exchange gate
  moved exactly when it should (and NOT when another blocker remained); nothing cross-tenant mutated; the
  `McpIntegrationAudit` trail resolves; held sends left no delivered artifact (status `queued`, no webhook).
- **Mandatory running-application regression (doc 41 §8.5 / doc 42 §D):** the affected UI surfaces — chase
  record/snooze/wake/escalate/reschedule; automation pause/resume (file/party/contact); to-do reopen/assign;
  enquiry movement/pack-hold; the manual enquiry chase send; checkpoint create/confirm/nudge/archive — behave
  exactly as before the extractions. (Cannot be run locally without a running app + DB; the local `.env`
  points at the staging pooler, so a local run is deferred to the staging candidate to avoid touching staging
  data pre-authorisation.)

## Commits (file-scoped, on `staging`, unpushed)

`acec2710` chase/task injectable refactor · `f49bf2ac` manage_chase + manage_task · `033e5314` task-assign
eligibility + privilege proofs · `e35964a1` enquiry tracker injectable · `eabd1bde` manage_enquiry ·
`067c1548` sendEnquiryChase extract · `9bb82c4a` enquiry chase send (C) · `176bc10d` checkpoints injectable ·
`3ee5e772` manage_checkpoint (C) · `f2184b51` report (doc 43) · `3f6cd8f6` pre-deployment hardening ·
`<this>` deployment package (regenerated RLS + doc 43 update).

## Remaining AFTER the founder authorises the push

1. Push all committed `staging` work (ours + other sessions'); one build; repoint the stable staging alias
   after candidate verification.
2. Apply the regenerated MCP RLS to the **staging** DB (per the apply order above).
3. Run the native acceptance + independent DB verification + the mandatory running-application regression.
4. Then — and only then — formal Phase 2 closure. **Phase 2 is NOT closed until those three pass.**

## Genuine limitations (none blocking)

- The enquiry chase send has no durable-queue recovery for a crash mid-send — this is **canonical parity**
  with the UI manual chase (solicitor recipients don't fit the client-contact queue); adding one is new
  infra (out of scope). Double-send + false-advance are prevented.
- The tool-specific class-C *approved execute* (gate open/close; actual sends; nudge push) is verified by
  **native acceptance**, not the node harness (those paths import `server-only` / app-client modules that
  only load in a server runtime) — the shared approval machinery + write grants ARE automated.

---

## Acceptance A — read / discovery completeness (local, unpushed)

Native Acceptance A found that Phase 2 shipped the **write** side but left **discovery + read-back**
gaps: a connected assistant must be able to discover valid targets, read current state, act, and
verify the result. The writes worked; the reads could not establish targets or confirm outcomes for
all of them. Resolved locally by **extending the existing reads** (one new read tool), reusing canonical
logic, no new DB permissions.

### What changed

- **GAP 1 — teammate discovery.** `get_sale_tasks` now returns `assignableTeammates` — the file's
  agency reassign pool via the canonical `listAssignableAgentsForAgency`, under the existing
  `mcp_user_teammate` RLS. Minimised to `{ ref, name, role }` (no email, no credentials, no
  out-of-agency users). The MCP could already *validate* an assignee; now it can *discover* one.
- **GAP 2 — automation-state visibility.** New read **`get_automation_state`** exposes the canonical
  pause/hold state so a pause/resume can be discovered before and verified after: the file pause
  (+ who/when), `enquiryChasePaused`, each party audience, each contact, and the client / solicitor /
  enquiry lane holds. It distinguishes **CONFIGURED** state (the raw flags a user set) from
  **EFFECTIVE** state (what actually fires) — a party or contact not individually paused is still
  effectively silenced by a file-wide / agency-wide / global pause, and `effectiveReason` says which.
  The precedence **mirrors** the canonical chase gate (global > agency > file) used by
  `automated-emails-preview.ts` / `chase-timeline.ts` / the client-chase cron — it re-reads the same
  flags, it does not re-decide chasing. The one global env gate (`CLIENT_CHASE_ENABLED !== "true"`) is
  mirrored inline (one read) rather than static-importing the cron+prisma graph into the MCP read path.
- **GAP 3 — chase + checkpoint read-back.** `get_sale_tasks` chase rows now carry
  `priority`/`escalated` (+ `escalatedAt`/`escalationReason`), `manualChaseCount` vs `chaseCount`,
  `snoozedUntil` and the `logId` — enough to verify `record` / `escalate` / `snooze` / `wake` /
  `hold_lane`. Manual-task rows carry `assignedTo` + `completedAt` (verify `assign` / `reassign` /
  `reopen`). `get_checkpoints` now returns the checkpoint **`ref`** (previously omitted — the
  confirm/nudge/archive target could not be discovered) and `lastNudgedAt` (verify a nudge).

### Full Phase-2 write → read matrix (audited)

| Write | Discover target | Verify result |
|---|---|---|
| `manage_chase` record/escalate/snooze/wake | `get_sale_tasks` (task + `logId`) | `get_sale_tasks` chaseCount / priority / snoozedUntil |
| `manage_chase` hold_lane (solicitor/enquiry) | `get_sale_tasks` milestoneCode | `get_automation_state` laneHolds |
| `manage_chase` pause/resume (file/party/contact) | `get_automation_state` + `get_sale_contacts` | `get_automation_state` configured + effective |
| `manage_task` assign/reassign | `get_sale_tasks.assignableTeammates` | `get_sale_tasks.tasks[].assignedTo` |
| `manage_task` reopen | `get_sale_tasks` | `get_sale_tasks` status / completedAt |
| `manage_enquiry` (all 5 ops) | `get_enquiries` | `get_enquiries` currentlyWith / counts / snoozedUntil / awaitingPackAt / history |
| `send_enquiry_chase`, `send_email` | `preview_*` + `get_enquiries` | `get_sale_activity` (comm + delivery.state) + `get_enquiries` counts |
| `manage_checkpoint` create/confirm/nudge/archive | `get_checkpoints.ref` | `get_checkpoints` confirmations / lastNudgedAt / (archive = removed) |

### Verification

- **Canonical parity** — reuses `listAssignableAgentsForAgency` + the same pause/hold flags + the
  canonical global>agency>file precedence; no parallel business logic, no behavioural change to the
  shipped reads (all additions are new fields).
- **Tenant isolation** — `get_automation_state(B1)` returns null under agency-A scope (RLS); the
  teammate pool exposes only the caller's agency (agency-B users invisible).
- **Data minimisation** — teammate pool is `ref`+`name`+`role` only; no new column/table grants
  (all reads use existing SELECT grants: PropertyTransaction, Agency, Contact, ReminderLog,
  SolicitorChaseState, EnquiryTracker, User teammate columns, Checkpoint).
- **Bounded + cost** — all reads are single-file (`WHERE transactionId = ref`) or the already-bounded
  agency pool; no N+1, no new infra, no polling.
- **Role** — teammate pool follows the canonical director/negotiator eligibility (demo + TSP-oversight
  accounts excluded) exactly as the UI assign dropdown.

`npm run mcp:canonical-verify` — ALL PASS (12 new Acceptance-A checks: GAP1 ×2, GAP2 ×5, GAP3 ×5).
`mcp:corr-action-verify` + `mcp:persist-verify` — ALL PASS. `tsc` clean.

### Files

`lib/mcp/repo/canonical-detail.ts` (canonicalTasks extended + new canonicalAutomationState) ·
`lib/mcp/repo/sale-reader.ts` (interface + both impls) · `lib/mcp/tools.ts` (get_automation_state
registered; get_sale_tasks description) · `lib/mcp/repo/canonical-attention.ts` (checkpoint ref +
lastNudgedAt) · `scripts/mcp-canonical-verify.ts` (Acceptance-A coverage).

No new RLS. No pushes / deployments / staging-DB / production changes.

---

## Acceptance A — partial-run findings (classification + resolution, local, unpushed)

A partial native Acceptance A run (before the read/discovery corrections above) surfaced four
findings plus three review items. Each was investigated against the canonical code and verified
read-only against the staging fixture (14 Vendor Lane, saleRef cmsz055e7007y3gwu6in3paz3, actor
Emily Chen, window 2026-12-04 14:13:43–14:14:29 UTC). **No staging data was mutated.**

### Finding A — snooze/wake lifecycle → INTENDED CANONICAL + MCP presentation gap (resolved)

`snoozeReminderLog` / `wakeUpReminderLog` (lib/services/reminders.ts) are the SAME functions the UI
calls (app/actions/tasks.ts). Snooze cancels the ChaseTask and pushes the reminder; **wake makes the
reminder due immediately but does NOT re-create the task** — a fresh pending chase is re-materialised
by the reminder engine on its next run (createPendingChaseTaskSafe). So "cancelled chase + due active
reminder" is the correct woken interim state; the reminder is the source of truth, the ChaseTask its
materialised instance. The MCP merely did not EXPLAIN this. **Resolution (presentation only):**
get_sale_tasks now exposes `dueNow` on chase + reminder rows and an `awaitingChaseRegeneration` list
(due active reminders with no open chase task), and the tool description spells out the
snooze→wake→regenerate lifecycle. DB-verified: PM2 chase `cancelled`; reminder `snoozedUntil` null,
`statusReason` null, `nextDueDate` 2026-12-04T06:00Z, status `active`.

### Finding B — manual chase record + correspondence/freshness → INTENDED CANONICAL (record) + MCP presentation gap (labelling)

`recordManualChase` (shared by the UI "↻ Chased" button and the MCP `record`) writes an
`OutboundMessage{ type:"outbound", content:"Manual chase recorded." }` with no delivery stamps. This is
canonical and byte-identical on both paths. DB-verified: PM1 chaseCount + manualChaseCount incremented,
priority de-escalated to normal, lastChasedAt 14:13:43.155Z; the record row has `type outbound`,
`sentAt`/`deliveredAt`/`openedAt`/`failedAt` all null → delivery "unknown". The supplied free-text was
**not persisted** (record captures none — content is the fixed string). The MCP issues were naming:
`lastClientEmailDays` / `no_comms`="no client email recorded" over-claimed "email" + implied delivery
for what is actually "last recorded outbound touch" (which includes a logged email or a manually-recorded
chase). **Resolutions (MCP presentation only — canonical WQ behaviour unchanged):** `lastClientEmailDays`
→ `lastClientContactDays`; the lens + note now read "last RECORDED outbound client contact (email send,
logged email, or recorded chase) — NOT proof of delivery; use get_sale_activity delivery.state"; the
`manage_chase` `record` description states it captures no free-text (use add_sale_note). The clock
legitimately reflects a recorded chase as client contact, but no longer implies a sent/delivered email.

### Finding C — escalation → verified correct; MCP read-back gap (attribution) resolved

DB-verified: PM5 priority `escalated`, escalationReason persisted, escalatedAt 14:14:07.316Z,
escalatedById = Emily, and the escalation note is an `internal_note` with `sentAt` null (push HELD on
staging). The extended read already exposed state/reason/timestamp; **resolution:** added `escalatedBy`
(ref + name) attribution to the get_sale_tasks chase row. No duplication of the earlier read work.

### Manual-task lifecycle — verified, no issues

DB-verified: cmx92ekfv0017dkvxw4vrd4vs final status `open`, `completedAt` null (create → complete →
reopen). Audit trail shows the matching create_task / complete_task / manage_task(reopen) pairs.

### Run-wide independent DB verification (read-only, 19/19 checks passed)

Correct chase counts + timestamps; escalation state + attribution correct; 14 McpIntegrationAudit rows
(attempted+completed per op, incl. the escalate "push HELD"); **no external delivery** (every
OutboundMessage Emily created in the window has sentAt null); **no cross-tenant writes** (every such row
is on the fixture sale); **no milestone completed** in the window (chase ops do not advance milestones);
tenant match confirmed. The verification script was a throwaway (not committed); no fixture
reset/cleanup was performed.

### Review items

1. **Shared gate evaluator** — extracted `lib/services/chase-gate.ts` (`getChaseGlobalDisabled` +
   `resolveChasePauseReason`, pure, no queries). Both the UI reminders preview
   (automated-emails-preview.ts, behaviour-preserving refactor) and the MCP `get_automation_state`
   now consume it — the global > agency > file precedence lives in ONE place and cannot drift.
   **Effective-state** now also mirrors the narrower canonical lane rules: a party is effective-paused
   when its flag is set OR its `pausedUntil` is still in the future (solicitor/broker auto-resume, per
   lib/solicitor-confirm/chase.ts); a contact when `emailsPausedAt` is set OR `chasesPausedUntil` is in
   the future (per lib/services/client-chase-cron.ts) — not just the global/agency/file master pause.
2. **Tool inventory** — the "48→49" in the earlier section was wrong on both counts. Authoritative
   registered-tool count is **56**: 48 at Phase 1 closure + 7 Phase 2 writes (manage_chase, manage_task,
   manage_enquiry, preview_enquiry_chase, send_enquiry_chase, preview_checkpoint, manage_checkpoint) = 55,
   + the Acceptance-A read `get_automation_state` = 56. (Count = unique `server.registerTool("…")` names
   across lib/mcp.)
3. **Concurrent Git safety** — continued explicit file-scoped `git commit --only <paths>`; other
   sessions' staged/unstaged/untracked work preserved; the shared index is not manipulated beyond the
   named paths.

### Classification summary

| Finding | Classification | Action |
|---|---|---|
| A — snooze/wake | Intended canonical + MCP presentation gap | dueNow + awaitingChaseRegeneration + lifecycle explanation |
| B — manual record row | Intended canonical (UI identical) | none to app |
| B — freshness labelling | MCP presentation gap | rename lastClientContactDays + honest lens/note |
| B — supplied free-text | MCP presentation gap | record says "no note; use add_sale_note" |
| C — escalation persistence | Intended canonical (verified correct) | none |
| C — attribution read-back | MCP read-back gap | added escalatedBy |
| Manual-task lifecycle | Verified correct | none |

No application functionality was changed. The one edit to existing app code (automated-emails-preview.ts)
is a behaviour-preserving extraction of its own private gate into the shared evaluator.

### Added to the mandatory running-application acceptance checklist (doc 41 §8.5)

- [ ] **Snooze→wake (UI):** snooze a chase, confirm the task shows cancelled + the reminder pushes; wake,
  confirm the reminder is due again and a fresh pending chase appears after the reminder engine runs
  (not instantly) — matching get_sale_tasks `dueNow` / `awaitingChaseRegeneration`.
- [ ] **Manual chase record (UI ↻ Chased):** confirm chaseCount++ and a non-client-visible record with
  NO email sent; confirm the file comms-freshness updates but no delivery is implied.
- [ ] **Escalation (UI):** confirm priority→escalated, reason, who/when, the internal note, and that the
  file-owner push fired (prod) / was held (staging) — matching get_sale_tasks escalatedBy/escalatedAt.
- [ ] **Automation pauses (UI):** set a solicitor pause-until and a contact chases-paused-until in the
  future; confirm get_automation_state reports them effective-paused while chasing is otherwise active.

---

## Acceptance A — continuation findings (classification + resolution, local, unpushed)

The native Acceptance A continuation (against staging `4f0c7ef1`) confirmed the discovery/read-back
remediation works. It raised further findings, investigated below and verified read-only against the
staging fixtures. **No staging data was mutated; no fixture reset.**

### F1 — independent DB verification (read-only, 11/11 passed)

14 Vendor Lane (`cmsz055e7007y3gwu6in3paz3`), actor Emily Chen, window ~16:16–16:20 UTC:
manual task `cmx92ekfv0017dkvxw4vrd4vs` assigned → Playwright Baseline then reassigned → Emily (audit
shows both legs); file + vendor + purchaser + contact pauses all resumed (flags false), with
`pausedAt`/`pausedById` **retained** as the historical trail (intended); **VM7 client lane held to
2026-12-07** (reason "Next chase moved by Emily Chen"); no external delivery (0 sent), no cross-tenant
writes, no milestone completed in the window.

### F2 — pause attribution + file-master scope → INTENDED CANONICAL + presentation gap (resolved)

`pausedAt`/`pausedById` are stamped by the SAME canonical setters on BOTH a **file** pause and a
**party** pause (`chase-automation.ts`), and are deliberately left in place on resume — so they are
"the last automation pause operation of any kind (file or party)", a historical trail, **not** a
file-wide-only field. This is canonical (the UI uses the same setters). **Resolution (MCP presentation
only):** `get_automation_state` moves them out of `file:` into a top-level `lastAutomationPause { at,
by, note }` that states exactly this; `file:` now carries just `clientEmailsPaused` + `enquiryChasePaused`.

**File-master scope, verified against the crons (not assumed):** `clientEmailsPaused` gates **client**
chasing (`client-chase-cron.ts`), **solicitor** chasing (`solicitor-confirm/chase.ts` — "off = no
chasing at all, clients OR solicitors") and the **enquiry raise** loop (`raise-chase.ts`). **Broker**
pause flags are read by **no** chase cron, so the master does not gate them. **Resolution:**
`get_automation_state.parties` now lists only the four master-gated, MCP-pausable audiences (vendor,
purchaser, vendor/purchaser solicitor); the broker audiences were removed rather than assert an
unverified effective state, and `coverage` documents the exact scope.

### F3 — enquiry lane hold refusal → INTENDED CANONICAL + presentation/discovery gap (resolved)

9 Enquiry Court (`cmsz053vw006c3gwudijyxk86`): `hold_lane` enquiry/raise/PM20 → "This chase has already
finished." **Verified correct:** the raise lane is anchored to **PM14** (`rescheduleChaseThread` ignores
the passed `milestoneCode` for the enquiry lane), and PM14 is **complete** on that sale (completedAt
2026-07-29) — enquiries have been raised, so the raise chase genuinely finished. The tracker is still
open (`currentlyWith: buyer_solicitor`), so a **reply**-scope hold would have been valid. Validation is
correct and unchanged. **Resolutions (MCP presentation/discovery only):** `milestoneCode` is now required
only for the client/solicitor lanes and is documented as **not used** by the enquiry lane (raise is
PM14-anchored; reply targets the reply-loop); the terse refusal is mapped to a lane-aware, actionable
message (e.g. for raise: "anchored to PM14 … PM14 is complete, enquiries raised, no raise lane to hold").

### F4 — manual-chase activity presentation → presentation gap (resolved)

A manually-recorded chase (`recordManualChase`, shared with the UI) writes an outbound row bound to a
chaseTask with the fixed marker and no delivery stamps. `get_sale_activity` now detects that exact shape
and emits `provenance:"manual_chase_record"` with **no `delivery` object** and a summary that says no
email was sent and the channel is not recorded — so it never reads as a sent/delivered email, and no
channel is inferred without evidence. The previously-accepted canonical recording and work-queue
calculation are unchanged; `get_work_queue` exposes `lastClientContactDays` as deployed.

### F5 — task-management

- **Assign wording** (defect, fixed): `manage_task assign` returned "Reassigned the task."; it now
  returns "Assigned the task." for `assign` and "Reassigned the task." for `reassign`.
- **Unassign** (product limitation, documented): there is **no** canonical UI capability to unassign a
  single ManualTask back to nobody — `assignedToId` is cleared only by agency user-removal cleanup
  (`progression-clients.ts`) and defaults to unassigned on create. MCP therefore has no unassign op by
  design; not a parity gap. Could be added later if the founder wants explicit per-task unassign.
- **Release-lane-hold** (partial parity, documented): the **client** lane already has an explicit release
  — `wake` (clears the reminder snooze), matching the UI's `wakeUpReminderLog`. Solicitor and enquiry
  lane holds **auto-resume** canonically (solicitor gives a date / enquiry flips / pack arrives); neither
  the UI nor MCP has a dedicated manual "release" for them beyond rescheduling. Proposed (not built, out
  of scope): an optional `release_lane` action reusing `rescheduleChaseThread` with a clear, if explicit
  cross-lane release is wanted.

### F6 — existing staging fixtures (read-only discovery)

- **Solicitor lane holds:** 18 Oakfield Road, Surbiton (`cmpehuzpa005t2ebfz4hexr6b`) — active
  SolicitorChaseState rows (vendor VM9/VM10/VM12/VM13/VM15/VM16/VM17, purchaser PM7).
- **Open enquiry (reply lane):** 9 Enquiry Court (`cmsz053vw006c3gwudijyxk86`, with=buyer_solicitor),
  plus Flat 2 Royal York Crescent, 3 Cutover Lane, 40 Maple Mews, and others.
- **Open (blocking) checkpoint:** 63 Coldharbour Road (`cmpxsczkh00tzxcezz4gelb1r`, "Probate granted").

### Classification summary

| Finding | Classification | Action |
|---|---|---|
| F1 | Verification | 11/11 read-only checks passed |
| F2 pause attribution | Intended canonical + presentation gap | `lastAutomationPause` trail; `file:` trimmed |
| F2 file-master scope | Intended canonical | parties = 4 gated audiences; broker removed; scope documented |
| F3 enquiry hold refusal | Intended canonical + presentation/discovery gap | milestoneCode optional for enquiry; lane-aware refusals; schema clarified |
| F4 manual-chase presentation | Presentation gap | `provenance:"manual_chase_record"`, no delivery |
| F5 assign wording | MCP defect | "Assigned"/"Reassigned" by action |
| F5 unassign | Product limitation (no UI either) | documented |
| F5 release-lane-hold | Partial parity (client=wake; others auto-resume) | documented + optional proposal |
| F6 fixtures | Discovery | fixtures identified (read-only) |

Canonical validation, tenant security and business logic are unchanged. All fixes are contained MCP
presentation/discovery changes plus one wording defect. Regression added to `mcp:canonical-verify`
(F2 ×2, F3 ×2, F4 ×2, F5 ×1); `tsc` clean; corr-action + persist suites pass.

---

## Acceptance B — findings (classification + resolution, local, unpushed)

Native Acceptance B (against staging `17bc26c6`) exercised the internal enquiry operations and created
two approvals (neither approved/executed). Findings investigated below, verified read-only against the
staging Enquiry Court fixtures. **No staging data was mutated; no fixture reset; neither approval was
approved or executed.**

### Item 1 (priority) — enquiry chase approval completeness → COMBINATION (response + page disclosure gap), binding was already complete

The effective recipient, CC, sender and reply-to **were already bound** to the approval for drift
protection — the persisted `stateVersion` on approval `169f71f7…` reads
`to:ellisaskey+solicitor@…|from:Emily at Hartwell & Partners <updates@…>|rt:emily@hartwellpartners.co.uk`.
The gap was **disclosure**: neither the MCP preview response nor the human approval-page `display`
surfaced the recipient **email**, the **sender**, the **CC emails**, or the complete message incl. the
appended signature/update-link — only the firm name + subject. Classified as **missing MCP response
information + missing human approval-page information** (not incomplete binding). **Resolution
(presentation only; exact binding + execution-time drift protection preserved):** `preview_enquiry_chase`
now discloses, in BOTH the `display.rows` (human page) and the response payload, the effective
`recipient {name,email}`, `from`, `replyTo`, `cc` (client + solicitor emails), `subject` and `body`, plus
an explicit note that the signature and a tokenised "Provide an update" button are appended at send —
the **token is generated at send and is NOT shown** (no secret leaks). Verified the recipient is a
controlled synthetic test recipient: "Marsh & Whitfield (demo)" → `ellisaskey+solicitor@googlemail.com`
(the founder's own +alias), not a real third party.

### Item 2 — PM20 preview + counterpart → INTENDED CANONICAL (mirror) + preview-completeness gap (resolved)

The PM20→VM21 completion is a documented **mirror pair** (`milestones.ts` AUTO_COUNTERPART / the
PM20↔VM21 map): confirming the buyer's "all enquiries satisfied" reflects the same real-world event onto
the seller side, so VM21 completes **regardless of VM10** — the mirror is a reflection, not an independent
progression through VM21's prereq chain. This is canonical (the UI confirm path uses the same service);
eligibility rules are unchanged. The genuine gap: PM20/VM21 are **ENQUIRY_CLOSE_CODES** — confirming
them **closes the enquiry reply-loop** — and the preview reported "no explicit enquiry tracker
consequence." **Resolution:** `preview_milestone_confirmation` now computes an `enquiryLoop` consequence
(mirroring the executor's `syncEnquiryTracker` close): when an open loop exists it reports that confirming
closes it (no further enquiry chases; reply clock / pack hold stop applying; history kept), and the
human-facing prose lists it.

### Item 3 — PM20 locked despite PM14 → FIXTURE INCONSISTENCY + presentation/discovery gap (resolved)

PM20's only direct prerequisite is PM14. DB-verified: PM20 is a **persisted `locked` row** on 9 Enquiry
Court and 8 Enquiry Court TF2 4AA (even though PM14 is complete), but **`available`** on 8 Enquiry Court
TF1 2AB. So the lock is a **stale persisted state** that was never recomputed after PM14 completed — a
fixture inconsistency, not an eligibility rule. The MCP intentionally shows the recorded persisted state;
the gap was that it listed the full prereq list without saying which were outstanding. **Resolution (no
eligibility change):** `get_sale_milestones` now exposes `outstandingPrerequisites` (the unmet direct
prereqs — the actual blockers) on every row, and a `lockedReason` on a step that is locked despite all its
direct prereqs being satisfied (flagging a deeper/recorded gate so the partial prereq list is never
mistaken for the whole condition). The stale PM20 rows are reported for fixture reconciliation.

### Item 4 — enquiry touch timing → INTENDED CANONICAL (clarified)

`record_chase` sets `lastChasedAt` (the full chase leash); `touch` sets `lastTouchAt` and clears
`lastChasedAt`, anchoring the next chase on the **shorter** `TOUCH_FOLLOWUP_DAYS` breather
(`enquiries/tracker.ts`). So a touch legitimately moves the next-chase date **earlier** than a formal
chase — by design, same functions as the UI. Not a defect. **Resolution:** the `touch` response now
states it schedules a sooner follow-up than a chase, so the shortening isn't surprising.

### Item 5 — pack-hold lift → INTENDED CANONICAL (clarified)

Lifting the pack hold records a "Management pack received" movement — a genuine event that resets the
quiet clock to 0 and restarts the chase cadence from now. This is canonical. **Resolution:** the
`pack_hold` lift response + the action description now state these consequences explicitly.

### Item 6 — enquiry read-back completeness

- **Activity pagination (MCP defect, fixed):** `get_sale_activity` sorted by timestamp only (unstable for
  ties) with a timestamp-only cursor and `createdAt < cursor` (which skips rows sharing the boundary
  second). Now ordered by **(timestamp desc, id desc)** with a composite **`<iso>__<id>` keyset cursor**
  and `lte` + in-memory tuple filter, so ordering is deterministic across page sizes and the cursor
  neither duplicates nor skips at a timestamp tie. Legacy bare-ISO cursors still parse.
- **Effective hold / expected-replies date (presentation gap, fixed):** the per-sale `get_enquiries` row
  now exposes `snoozedUntil` + `expectedRepliesBy` (the dated hold / set_expected date) and
  `awaitingPackSince` (the open-ended pack hold), so when `nextChaseAt` is null during a hold the
  effective resume is visible; the note explains it.
- **Solicitor firms in get_sale_contacts (presentation gap, bounded fix):** solicitor firms live on
  `PropertyTransaction` FKs, not `Contact`, and `tsp_mcp` has no `SolicitorFirm`/`SolicitorContact` grant.
  Rather than broaden permissions, `get_sale_contacts` now reports solicitor **presence**
  (`solicitorsOnFile.{vendor,purchaser}.{onRecord,contactLinked}`) from the FK ids it can already read —
  enough to know a chase recipient exists — and documents that the firm name/email need a separate
  SolicitorFirm grant (proposed, not taken).
- **chaseCount vs history (presentation clarified):** the note now states `chaseCount` is the live
  reply-loop counter (can differ from the number of historical chase movements after a court-flip reset)
  and the `history` list is the authoritative record.

### Item 7 — independent DB verification (read-only, 8/8 passed)

Both approvals (`169f71f7…` send_enquiry_chase, `88ba5968…` confirm_milestone) are `proposed`, **not
executed**. Acceptance B enquiry ops on 8 Enquiry Court TF2 4AA (`cmsz052d80…`) are all audited —
record_chase, touch, set_expected + clear, pack_hold on + lift, log_movement (replies_sent, portal mirror
**HELD**); **no externally-sent** enquiry correspondence; no cross-tenant effects. The Acceptance A **PM2
reminder** (`cmtaq08h9…`) is active + due with **no pending chase task** — still awaiting the reminder
engine's regeneration, exactly as `get_sale_tasks.awaitingChaseRegeneration` reports.

### Item 8 — fixture readiness (read-only)

- Solicitor lane hold: **18 Oakfield Road, Surbiton** (`cmpehuzpa…`, ~20 active SolicitorChaseState rows).
- Enquiry chase (controlled recipient): **8 Enquiry Court TF2 4AA** (`cmsz052d80…` → Marsh & Whitfield
  demo → `ellisaskey+solicitor@…`).
- PM20 confirmation: **8 Enquiry Court TF1 2AB** (`cmsydwk5f…`, PM20 available).
- Blocking checkpoint (confirm/nudge/archive): **63 Coldharbour Road** (`cmpxsczkh…`, "Probate granted").
- **PM14 confirmation: NO suitable fixture** — PM14 is already complete on every Enquiry Court sale, and a
  PM14-confirmation test needs PM14 *available*. **Proposed (separate authorisation):** a minimal synthetic
  sale with milestones up to PM14 *available* (PM13 complete, PM14 not yet), or reset PM14 on a spare
  Enquiry Court sale. Not created here.

### Classification summary

| Item | Classification | Action |
|---|---|---|
| 1 approval disclosure | MCP presentation gap (response + page); binding already complete | disclose effective recipient/CC/sender/subject/body + append note (no secrets) |
| 2 PM20 counterpart mirror | Intended canonical | none (verified; UI identical) |
| 2 enquiry-loop consequence | Preview-completeness gap | `enquiryLoop` added to preview |
| 3 PM20 locked | Fixture inconsistency + presentation gap | `outstandingPrerequisites` + `lockedReason`; stale rows reported |
| 4 touch timing | Intended canonical | response clarified |
| 5 pack-hold lift | Intended canonical | response + description clarified |
| 6 activity pagination | MCP defect | deterministic (at,id) keyset cursor |
| 6 effective hold / expected date | Presentation gap | snoozedUntil / expectedRepliesBy / awaitingPackSince exposed |
| 6 solicitor firms in contacts | Presentation gap (grant-bounded) | presence exposed; name/email = separate grant (proposed) |
| 6 chaseCount vs history | Presentation (data nuance) | note clarified |
| 7 DB verification | Verification | 8/8 passed; approvals unexecuted; PM2 awaiting regen |
| 8 fixtures | Discovery | identified; PM14-confirmation fixture proposed |

Canonical business logic, tenant isolation, approval security and existing application behaviour are
unchanged. All code changes are contained MCP presentation/discovery improvements plus one activity-
pagination defect fix. No new DB grants. Regression added to `mcp:canonical-verify` (Item 3 ×2, Item 6a
×2, Item 6b ×1); `tsc` clean; corr-action + persist suites pass.

---

## Phase 2 pre-deployment work package (Acceptance B follow-up) — local, unpushed

### Part 1 — solicitor discovery (IMPLEMENTED + verified; grants NOT applied to staging)

New **transaction-derived, read-only** access so `get_sale_contacts` exposes the sale's actual
solicitors. `SolicitorFirm` + `SolicitorContact` are visible ONLY when an in-scope, non-demo
PropertyTransaction references them (the RLS `EXISTS` inlines the SAME agency/assigned/business scope
predicate as the base policy) — no directory browsing, no cross-tenant leakage, no writes.
Column-minimised grants (firm: id/name/isDemo; contact: name/phone/email/secondaryEmail/role — no image).
`SolicitorContactAgencyOverride` is readable only for the caller's own agency. `get_sale_contacts` now
returns, per side, the firm + handler (name, EFFECTIVE business email/phone, role, assistant CC) +
represented party, applying the canonical agency-override precedence so the disclosed handler matches
the recipient the communication services actually use. Harness-verified: positive access, override
precedence, out-of-scope isolation, cross-tenant/unrelated denial, minimisation (no image), SELECT-only
(write refused). Consolidated staging RLS SQL regenerated (6 solicitor policy/grant statements) for the
next authorised deployment — **not applied to staging**. Commits: `35322158` (RLS + reader + SQL),
`06af3a1d` (regression).

### Part 3 — retired enquiry milestones: audit + one active fix

Retired codes: **PM15, PM16, PM17, PM18, PM19, VM11, VM12, VM13, VM14, VM15** (the intermediate
initial/additional reply steps). Current architecture = raised/received (PM14/VM10) -> the **enquiries
tracker** -> satisfied (PM20/VM21), with the automatic PM↔VM counterpart on both the raised/received and
satisfied pairs. Audit result (operational references):

| Area | Status |
|---|---|
| DIRECT_PREREQUISITES (dependency map) | CLEAN — no retired code is a key or a prereq value |
| AUTO_COUNTERPART / CONFIRM_PAIRS | CLEAN — no retired code |
| Canonical new-sale init (`initializeMilestoneCompletions`) | Filters `RETIRED_ENQUIRY_CODES` — never created |
| Availability calc | Filters retired (weight 0 anyway) |
| Weights / blocksExchange (DB) | All 10 retired defs: weight 0, blocksExchange false |
| Progress %, stage, exchange readiness | Unaffected (weight 0 + filtered) |
| Reminder/chase GENERATION | 0 active reminder logs on retired-anchored rules |
| MCP reads / work-queue / attention | Filter `RETIRED_ENQUIRY_CODES` |
| **Relist / reset path** (`app/actions/transactions.ts`) | **DEFECT (fixed)** — recreated retired PM15-19 on the new buyer round; now filtered (commit `d7f56672`) |

**Active obsolete reference found + fixed:** the relist/reset path recreated the retired purchaser
milestones because its `createMany` didn't exclude `RETIRED_ENQUIRY_CODES` (unlike the canonical init).
Fixed to match the canonical init; vendor-side historical rows untouched. Regression added to the harness
(Item 3 blocker exposure already proves retired codes don't block PM20).

**Latent remnants (inert, not operational — proposed for the reconciliation, not fixed here):**
- **10 `ReminderRule` rows anchored on retired codes** exist but have **0 active reminder logs** — dormant
  (new sales don't create retired milestone rows, so no logs form). Recommend disabling/archiving them in
  the reconciliation so they can never be re-activated.
- **1,180 historical persisted retired `MilestoneCompletion` rows** on old-architecture sales — all
  `complete`/`not_required` (none `locked`, so none block anything). Inert; preserved as history.

### Part 3.4 — stale PM20 root cause: HISTORICAL FIXTURE SEEDING (not a defect)

9 Enquiry Court + 8 Enquiry Court TF2 4AA have PM14 `complete` but PM20 persisted `locked`; 8 Enquiry
Court TF1 2AB has PM20 `available`. DB evidence: the two locked ones were seeded `2026-08-18T18:34`, the
available one `2026-08-18T08:11` — different seeding batches; the 18:34 batch persisted PM20 as `locked`
despite PM14 being complete. Retired codes are NOT the cause (weight 0, not prereqs; PM20's only prereq is
PM14, which is complete). The availability engine computes `available` for this state (8EC TF1 2AB proves
it). **Conclusion: stale historical synthetic data**, not retired-milestone dependency and not a current
application defect. Confirmed the current rule holds: PM14 complete + no stale persisted row ⇒ PM20
available, with the PM20↔VM21 counterpart + enquiry-loop close on confirm.

### Part 5 — PM2 reminder regeneration: STAGING SCHEDULING (not a defect)

14 Vendor Lane PM2 reminder (`cmtaq08h9…`) is active + due (nextDueDate 06:00, snoozedUntil null) and the
file is not paused — so it IS eligible for regeneration. But **0 ChaseTasks have been created anywhere on
staging since the wake** (most recent staging-wide: 2026-12-01). The reminder engine is the Vercel cron
`/api/reminders/run` (4am weekdays), and **Vercel crons execute against the PRODUCTION deployment only,
not the staging preview alias** — so the engine never runs on staging automatically. The woken, eligible
reminder therefore stays un-regenerated on staging indefinitely; on production (or a manual
`/api/reminders/run`) it would re-materialise. `get_sale_tasks` describes this accurately
(`dueNow` + `awaitingChaseRegeneration`). No defect; no new scheduler; no mutation made.

### Historical data reconciliation — PROPOSAL (NOT executed)

A single idempotent, transactional, staging-first reconciliation (prepared for separate authorisation):

1. **Stale PM20 locks** — for sales where PM20 is persisted `locked` but PM14 is `complete` and no other
   legitimate blocker applies, recompute PM20 via the canonical availability path to `available`.
   Affected (staging, observed): 9 Enquiry Court, 8 Enquiry Court TF2 4AA. Count to be re-confirmed
   immediately before running. Dependent records: none (PM20 has no persisted dependents in this state).
2. **Retired-anchored ReminderRules** — mark the 10 retired-code `ReminderRule` rows inactive/archived so
   they can never spawn logs. 0 active logs today, so no chase behaviour changes.
3. **Historical retired MilestoneCompletion rows (1,180)** — **PRESERVE** (do not delete). They are inert
   (weight 0, not prereqs) and are completion history. No action beyond leaving them.

Safety: staging-first, one transaction per concern, exact before/after counts captured, rollback = the
pre-image snapshot; NO historical activity/correspondence/evidence/audit deleted. Verification: re-read
PM20 availability + reminder-rule active counts before and after. **Not executed against staging or
production; awaiting authorisation.**

### Part 4 — approval + pagination regression

- **Activity pagination determinism** (equal timestamps across page boundaries, no dup/skip): covered by
  the Acceptance-B harness (`Item6a`, committed earlier).
- **Enquiry-chase preview + approval-page completeness** (effective recipient/CC/sender/reply-to/subject/
  message + signature/update-link disclosure + MCP↔page parity + drift rejection + no secrets + intercept
  wording) and the **PM20/VM21 enquiry-loop** preview consequence: implemented (prior Acceptance-B
  commits) and code-verified; full automated coverage needs a complete enquiry-chase fixture (open
  tracker + solicitor), which the acceptance fixture suite (doc 44) provides — so this is scheduled as a
  **native-acceptance step once the fixtures are approved + created**. Flagged as outstanding, not
  silently skipped.

### Current enquiry milestone architecture (reference — so this is not reintroduced)

- **Entry:** PM14 "enquiries raised" (buyer) / VM10 "enquiries received" (seller) — automatic counterpart.
- **Middle:** the **enquiries tracker** is the SOLE mechanism for all movement, replies, further
  enquiries, chasing, holds and activity between entry and satisfied. There are NO intermediate milestones.
- **Exit:** PM20 "all enquiries satisfied" (buyer) / VM21 (seller) — automatic counterpart whichever side
  confirms; confirming EITHER closes the enquiry tracker.
- **Retired + inert (never recreate):** PM15, PM16, PM17, PM18, PM19, VM11, VM12, VM13, VM14, VM15. Their
  `MilestoneDefinition` rows are left inert (weight 0, not prereqs, filtered everywhere, never created on
  new/relisted sales). Do not resurrect them or add them to DIRECT_PREREQUISITES / counterpart maps.

---

## Phase 2 CLOSURE (staging build `abe75d77`; `EnquiryRaiseChase` grant applied; local, unpushed)

Native functional acceptance PASSED against staging `abe75d77` on every outstanding operation (persisted
business outcome); no approvals remain pending. This closure exercise = final response-accuracy
corrections + independent DB verification + targeted + ordinary-application regression. NOT a new audit or
phase. **Corrections are local file-scoped commits; NOT yet pushed/deployed — Phase 2 is NOT formally
closed until they are deployed + re-verified.**

### 1. Response accuracy corrections (code)

- **Milestone execution response (`confirm_milestone`).** `confirmMilestoneCore.counterpartCompleted` is
  set ONLY for the exchange/completion bilateral pairs; PM14->VM10 and PM20->VM21 complete via
  `completeMilestone`'s reflection, so the response read `counterpartCompleted: null`. Now derived from
  CANONICAL before/after state via `AUTO_COUNTERPART_OF` (the map the preview uses): reports the actual
  counterpart, **distinguishing newly-completed from already-complete**, and reports the enquiry tracker
  **opening** (PM14/VM10) / **closing** (PM20/VM21) from the re-read tracker state. Milestone business
  logic unchanged.
- **Checkpoint execution responses (`manage_checkpoint` create/confirm/archive).** Now read a canonical
  gate context (`VM18`/`PM25` states + `hasOpenBlockingCheckpoints`) before/after and report precisely:
  whether the checkpoint-specific restriction was introduced/retained/removed, whether OVERALL exchange
  readiness actually changed, and when still locked WHY (another blocking checkpoint vs milestone
  prerequisites). Fixes: C2-confirm (last checkpoint cleared but gate held by prereqs), C3-create (no false
  "re-locked" when already locked), C3-archive (no speculative "may have unblocked"). Reads canonical
  state only; no parallel MCP gate rule. UI consumers ignore these fields, so no UI behaviour change.
- Both derivations extracted to the pure, unit-tested `lib/mcp/response-accuracy.ts` so response wording
  can never drift from the canonical outcome.

### 2. Independent DB verification (read-only, staging `etidawkbqctarmsdjoxp`)

- **Rise** (`cmx9kf72i0002u4pege08px69`): PM14+VM10 complete (07:09:20, same instant = counterpart),
  PM20+VM21 complete (07:10:50), **PM21 available**; enquiry tracker opened 07:09:20 then closed 07:10:50;
  **0 movements** (no enquiry activity on Rise); **NO `EnquiryRaiseChase` ever existed** (PM8 not completed
  here) so nothing was closed (the PM14 close is a 0-row no-op) — reported accurately; decision history
  present; **no external delivery** (0 `OutboundMessage`). Confirmed with/without-solicitor is not
  applicable on Rise (no solicitor chase).
- **Chase** (`cmx9khdxc002ou4peucfnkdlm`): `chaseCount` 2; two `isEnquiryChase` OutboundMessages — the
  earlier one carries the **historical pre-fix `sentAt`** (left as-is, no migration), the NEW one is
  `status:queued`, **`sentAt` NULL, `internetMessageId` NULL** (correctly held, no provider acceptance —
  validates the defect-3 fix end to end); 2 `ChaseSend`; `SolicitorChaseState` hold to 2026-12-11; no
  duplicates.
- **Court** (`cmx9klcgp005pu4penhimsuqs`): C1 confirmed; C2 confirmed + nudged (`lastNudgedAt` 23:20:32);
  C3 created then **archived** (07:12:34); **0 outstanding blocking checkpoints**; `VM18`/`PM25` **locked**
  (milestone prerequisites outstanding); all 7 checkpoint approvals `executed`; no external delivery.
- **Attribution observation (reported, not redesigned):** `PM14`/`PM20` decision rows carry the
  `approvalRef`; their counterparts `VM10`/`VM21` do NOT — the counterpart completes via
  `completeMilestone`'s reflection, which does not thread `decisionApprovalRef`. This is the existing audit
  model: the counterpart is reliably attributable by same-actor + same-transaction + same-instant + the
  `AUTO_COUNTERPART_OF` mapping to the primary that carries the approvalRef, but there is **no direct
  approvalRef FK on the counterpart decision**. Minor attribution gap; no redesign.
- **One lingering approval:** `9eaa7922-93b9-461d-aa61-3b56830fe0b9` (the ORIGINAL pre-fix PM14 approval
  that 25P02'd) is `status:approved` but `executed_at` null, **expired** (`expires_at` 2026-12-04 23:24,
  long past) and **stale** (`state_version available@0`; PM14 now complete) — inert, `consumeAndExecute`
  would refuse it. The successful PM14/PM20 used fresh approvals (`6703ce98`, `4f203dea`). Nothing
  executable is pending. Not executed.

### 3. Targeted + ordinary-application regression

- **Tracker-close preserves history** (closure item 3; Rise had none before closure): new harness check
  seeds 2 movements + 2 chase sends, runs the exact canonical close (`updateMany closedAt`), and the
  per-sale read STILL returns all 4 (open:false) — history preserved. PASS.
- **Corrected responses vs canonical outcomes:** `__tests__/mcp/response-accuracy.test.ts` (18 tests)
  covers milestone counterpart (newly/already/none), enquiry-loop (open/close/none), and the checkpoint
  create/confirm/archive gate wording for BOTH gate-changes and gate-unchanged (held by another checkpoint
  vs by milestone prerequisites). PASS.
- **Ordinary (non-MCP) canonical behaviour:** `npm run mcp:confirm-jest` exercises the REAL canonical
  services against a real DB on the ORDINARY baseline path (+ portal confirm, system-effects,
  failure-handling, notify, task-mgmt) as well as the MCP path: **51/54 pass**. The 3 failures
  (`comms-tools` prepare_email/send_email, `approval-web` confirm-page copy) are **PRE-EXISTING** —
  reproduced identically with the closure changes reverted, in code paths this work never touched.
- The shared-service changes are inert on the ordinary path by construction and this is now exercised, not
  merely inspected: `completeMilestone`'s MCP error-surfacing is guarded by `skipSystemSideEffects` (false
  on the app path); `maybeUnlockExchangeGate`'s new boolean return is ignored by every app caller;
  `logEnquiryChaseComm`'s `sentAt`-null applies only to a held (`queued`) chase (the app always sends).

### 4. Final verification

`tsc` clean · `mcp:canonical-verify` 206 PASS / 0 FAIL (the two `FindingA` reminder checks are a
time-of-day artifact and pass outside the small hours) · `mcp:corr-action-verify` + `mcp:persist-verify`
ALL PASS · `mcp:confirm-jest` 51/54 (3 pre-existing) · full `jest` 1981 pass / 15 pre-existing failures
(8 unchanged suites: title-case, handover-readiness, exchange-day, command consolidation x2, note-privacy,
access-scope-coverage, create-for-client — all reproduce at baseline) + 18 new response-accuracy tests
pass. No new regressions introduced by Phase 2 / closure.

### 5. Accepted limitations / deferred observations

- **HTTP + UI running-application regression (doc 41 §8.5) could NOT be safely exercised in this session**
  and remains the native/manual phase-end gate: there is no safe local app+DB (local `.env` points at the
  staging pooler), deployment is not authorised here, and the ordinary application's email/push is NOT
  behind the MCP staging intercept, so driving UI write-flows against staging risks real sends + data
  mutation. The integration suite above exercises the SAME canonical server logic the UI drives (minus the
  HTTP/React layer) on a disposable DB; the UI-surface pass is deferred to a running candidate.
- VM10/VM21 counterpart decisions have no direct `approvalRef` FK (see §2) — reported, not redesigned.
- The first Chase enquiry-chase OutboundMessage keeps its historical pre-fix `sentAt` — deliberately NOT
  migrated.
- Approval `9eaa7922` is an inert expired/stale leftover (see §2) — left in place, not executed.

**Remaining to formally close Phase 2:** deploy the closure corrections (one further consolidated staging
deploy), re-run the native acceptance spot-checks on the corrected responses, and complete the UI-surface
running-application regression on the running candidate.
