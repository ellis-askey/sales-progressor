# Phase 2 — implementation plan (APPROVED — build gated on explicit "begin" instruction)

> **Status 2026-12-04:** reconciled plan **approved for implementation**. Q-A and Q-B resolved (§0a).
> Final safeguards folded in and code-verified (§7a). **Implementation must not begin until the founder
> explicitly instructs it.** No pushes / deployments / staging-DB / production changes before then.


Phase 2 = **Daily operational functionality**: complete the core lifecycles the agent runs every day,
as actions through the MCP connector. Phase 1 made the whole book *readable*; Phase 2 makes the
day-to-day *operable* — the non-email chase ops, checkpoint confirm/nudge, enquiry movements, and the
task-management gaps — so the loop around the already-shipped email-chase + milestone-confirm is closed.
Authoritative source: roadmap [`29-mcp-capability-roadmap.md`](29-mcp-capability-roadmap.md) **Part 8
Phase 2**, backed by Part 4 (lifecycle completeness), Part 5 (action classification), Part 6 (tool
families), Part 9 (security + acceptance). Backing inventory: doc 28 B2/B3.

Cadence unchanged ([[feedback_phase_deploy_cadence]]): local implementation + per-batch verification +
file-scoped commits; **one** planned staging deployment for the whole phase; RLS prepared/verified in the
embedded-postgres harness, not staging. **This is a plan only — no implementation until authorised.**

---

## 0. Founder decisions incorporated (2026-12-04)

1. **Checkpoint nudge delivery** → extend the **staging MCP intercept** to cover checkpoint web-push.
   No real external notification during staging MCP testing; reuse the existing `mcpDeliveryMode`
   delivery controls rather than a new mechanism. *(Resolves old §6 Q1.)*
2. **Escalation / enquiry chase may be class D only when strictly internal + explicitly instructed.**
   Any action that **actually sends an external communication** must use the existing human-approval +
   delivery (intercept) mechanisms (class C). The plan now **splits "record a chase" (internal, class D)
   from "send a chase" (external, class C)** everywhere. *(Resolves old §6 Q2 + Q5.)*
3. **Task removal = soft removal only** (history/attribution/auditability preserved). **Verified against
   the canonical model — NOT natively supported (see §3a). Task removal is therefore DEFERRED out of
   Phase 2.** *(Resolves old §6 Q3 with a code-grounded answer.)*
4. **"Mark enquiries satisfied" reuses the canonical milestone-confirmation + approval path** (PM20→VM21),
   including gate, reminder, evidence and downstream side-effects. No bespoke parallel confirmation.
   The same holds for **"raise enquiries" (PM14)**. *(Resolves old §6 Q4.)*

## 0a. Final decisions (2026-12-04)

- **Q-A — checkpoint lifecycle:** **include `create` + `archive`, both class C** with bound approval and
  full consequence previews (gate re-lock on create; gate-unblock on archive). **Defer `un-confirm`.** The
  `manage_checkpoint` family is therefore `create · confirm · nudge · archive` (all class C).
- **Q-B — chase defers CONFIRMED:** `edit next-send copy / skip / reset` and the `batch chase` variants
  (snooze-all / mark-all / advance-many) are **deferred out of Phase 2** and **recorded in the roadmap**
  (doc 29 Part 8, Phase 2 note) so they are not forgotten.
- **Task removal:** deferral **accepted** — no hard deletion, no parallel lifecycle, no schema change (§3a).
- **Phase 0–6 structure:** preserved exactly; no band resequenced, no scope moved between phases.

---

## 1. Scope reconciliation against the original capability audit (doc 28 / doc 29)

Every ordinary operational action the founder named, plus every Part-4 lifecycle item, with its native
support status and its Phase-2 disposition. "Native" = verified in the canonical service/schema.

| Operational action | Native support | Phase-2 disposition | Why |
|---|---|---|---|
| **Record a manual chase** ("I phoned") | `applyChaseToTask`/`recordManualChaseAction` (`reminders.ts`) — no send | **IN** — class D | internal state, reversible |
| **Chase snooze / wake** | `snoozeReminderLog` / `wakeUpReminderLog` | **IN** — class D | internal, reversible |
| **Escalate a chase** | manual escalate (`reminders.ts`) | **IN** — class D | internal notify-owner, no client send |
| **Per-lane chase hold / reschedule** | `rescheduleChaseThreadAction` (one lane: client / solicitor / enquiry-raise / enquiry-reply) | **IN** — class D (narrow) | one lane on one file; per [[project_chase_reschedule]] never touches `nextDueDate` |
| **File / side / contact chase pause-resume** | `automation.ts` pause/resume/hold | **IN** — class D (wide, consequence stated) | changes whether a client is chased across the file → blast radius disclosed (see §2b) |
| **Chase-now (send)** | `chaseNowFromLogAction` → email send | **IN** — **class C** (external send) | real client/solicitor email → approval + intercept |
| **Edit next-send chase copy / skip / reset** | `chase-timeline.ts` | **DEFER** | edits queued client-facing copy; surface separately, not core loop |
| **Batch chase (snooze-all / mark-all / advance-many)** | UI batch variants | **DEFER** | per-item idempotency + consequence breadth; keep Phase 2 bounded |
| **Task create / complete / amend / reschedule / snooze** | shipped MCP tools | already SHIPPED | — |
| **Task reopen** | single update path `status→open` (clears `completedAt`) | **IN** — class D | roadmap Part 4 assigns reopen to Phase 2; fully supported, no schema change |
| **Task assign / reassign (to a team member)** | `assignedToId` on the single update path | **IN** — class D (intra-agency to-do) | assignment *of a to-do*; NOT file-ownership |
| **Task remove** | **hard delete only; no soft-delete state (see §3a)** | **DEFER** | soft-remove unsupported natively; schema change out of Phase-2 scope |
| **Promote / dismiss WhatsApp possible-promise** | `manual-tasks.ts` (WhatsApp dark) | **DEFER** | WhatsApp pilot dark; niche |
| **Checkpoint confirm (team / on behalf of client)** | `confirmCheckpoint` (+ gate unlock + file notify) | **IN** — **class C** | can OPEN the exchange gate |
| **Checkpoint nudge** | `nudgeCheckpoint` (push-only) | **IN** — **class C** (external) | real client push → approval + intercept (decision 1) |
| **Checkpoint create** | `checkpoints.ts` create → `maybeLockExchangeGate` both sides if blocking (verified `checkpoints.ts:110`) | **IN** — **class C** (Q-A) | re-locks the gate; preview states it |
| **Checkpoint archive (soft)** | `archiveCheckpoint` → sets `archivedAt` + `maybeUnlockExchangeGate` if blocking (verified `checkpoints.ts:184`) | **IN** — **class C** (Q-A) | native soft verb (`archivedAt`); may unblock gate |
| **Checkpoint un-confirm** | `unconfirmCheckpoint` exists, no agent UI | **DEFER** (Q-A) | re-locks gate; low demand, no shipped UI |
| **Checkpoint set-event-date** | at confirm | folded into confirm | not a separate op |
| **Enquiry log movement** (replies in/out, court flip, partial, touch) | `logEnquiryMovement` (`tracker.ts`) — mirrors to portals | **IN** — class D | internal tracker state |
| **Enquiry record manual chase** ("I chased the solicitor") | `markEnquiryChased` — no send | **IN** — class D | internal record, no send |
| **Enquiry chase-now (send to solicitor, CC clients)** | `sendEnquiryChaseAction` → `sendChainEmail` | **IN** — **class C** (external) | real external email → approval + intercept (decision 2) |
| **Enquiry set expected-replies date / clear** | `setEnquirySnoozeUntil` / expected-date | **IN** — class D | pauses the clock; internal |
| **Enquiry pack-hold (clock pause)** | `setEnquiryPackHold` | **IN** — class D | internal |
| **Enquiry raise ("open the loop", PM14)** | `confirmMilestoneAction` PM14 → **client email** | **IN** — **class C** via milestone-confirm (decision 4) | this IS "enquiry creation/opening"; fires client email + no bespoke create primitive exists |
| **Enquiry satisfy (PM20→VM21)** | `confirmMilestoneAction` → client email + exchange gate | **IN** — **class C** via milestone-confirm (decision 4) | gates exchange |
| **Enquiry set outstanding-enquiries note** | note field | **DEFER** | minor; fold into movement later |
| Milestone reverse / undo / not-required / reconcile | `milestones.ts` | **Phase 4** | consequence preview + approval |
| Survey/valuation booking confirm/change/release | `survey-booking.ts` | **Phase 4** | releases held emails |
| Sale creation / MOS ingest / contact + solicitor edits | `transactions.ts`, `contacts.ts` | **Phase 3** | relationship/structure |
| File owner / progressor assignment (`assignUserAction`) | `transactions.ts` (cross-tenant guard) | **Phase 3** | *file* delegation ≠ *task* assign (§1a) |
| Chain structure (create/add/move/stub) + invites | `chains.ts`, `invite.ts` | **Phase 3** | external email / structure |
| File status / relist / withdraw / resume | `transactions.ts` | **Phase 4** | destructive cascade |

### 1a. "Task assignment" vs "file assignment" — the one place the roadmap bands overlap
Doc 29 Part 8 lists **"extend manage_task (assign)"** under Phase 2 **and** **"file/task assignment &
delegation"** under Phase 3. These are two different writes and must not be conflated:
- **Phase 2 — task assignee** (`ManualTask.assignedToId`): hand a *to-do* to a colleague in the same
  agency, via the existing single update path. Low consequence, intra-agency, class D.
- **Phase 3 — file ownership / progressor** (`assignUserAction`): reassign a whole *file's* owner or
  in-house progressor, with the strong existing cross-tenant guard. Class C, Phase 3.
Phase 2 ships only the former; file assignment stays Phase 3. This is the roadmap's intent, stated so the
reader does not read "assign" as pulling Phase 3 forward.

### 1b. "Enquiry creation / opening" — clarification
There is no bespoke "create an enquiry record" primitive. The enquiry tracker is driven by **movements**
plus the **PM14 (raise) / PM20 (satisfy)** milestones. "Opening the enquiry loop" = the **PM14 raise**
milestone (class C, client email, via `confirmMilestoneAction`). The plan does not invent a parallel
enquiry-create path.

---

## 2. Proposed tool families (one per lifecycle, `action` discriminator — doc 29 Part 6)

| Family | Actions | Gate | Canonical reuse |
|---|---|---|---|
| `manage_chase` | `record` · `snooze` · `wake` · `escalate` · `hold_lane` · `pause_file`/`resume_file` · `pause_party`/`resume_party` · `pause_contact`/`resume_contact` · `chase_now`(send) | D for all **except** `chase_now` = **C** | `reminders.ts`, `automation.ts` (symmetric setters, §2c), `chaseNowFromLogAction` |
| `manage_enquiry` | `log_movement` · `touch` · `record_chase` · `set_expected` · `pack_hold` · `chase_now`(send) · `raise` · `satisfy` | D for movement/touch/record_chase/set_expected/pack_hold; **C** for `chase_now`, `raise`, `satisfy` | `tracker.ts`; `sendEnquiryChaseAction` (send); `confirmMilestoneAction` for raise/satisfy |
| `manage_checkpoint` | `create` · `confirm` · `nudge` · `archive` | **C** (all four) | `checkpoints.ts` |
| `manage_task` (extend) | `assign` · `reassign` · `reopen` | D | `manual-tasks.ts` single update path |

Net: **+3 new families + 1 extension** (~4 tools), consistent with doc 29 Part 6's "families, not
one-per-control". `manage_task remove` is **not** in this set (§3a).

### 2a. Record vs send — the explicit split (decision 2)
Every family separates the **internal record** of an action from an **external send**:
- `manage_chase record` and `manage_enquiry record_chase` write "a chase happened" to internal state and
  **send nothing** → class D, consequence stated, no approval token.
- `manage_chase chase_now`, `manage_enquiry chase_now`, `manage_checkpoint nudge`, and the milestone-
  backed `raise` / `satisfy` **send to a client / solicitor** → **class C**: bound approval, server
  re-validated at execute, delivery **intercepted on staging**, reported as *held* not *sent*.

### 2b. Chase-hold scope — individual vs wider (founder reconciliation item)
Two distinct native hold concepts, both class D, distinguished by blast radius and disclosed as such:
- **Narrow — `hold_lane`** (`rescheduleChaseThreadAction`): one chase lane (client / solicitor /
  enquiry-raise / enquiry-reply) on one file. Does not touch `nextDueDate` ([[project_chase_reschedule]]).
  Consequence stated: "this one lane on this file pauses until <date>".
- **Wide — `pause_file` / `pause_party` / `pause_contact`** (`automation.ts`): pauses client chasing for
  the whole file, one side (seller/buyer/firm), or one contact. **Higher blast radius** — the response
  must state exactly whose chasing stops and that it stays off until resumed. Agency-wide and business-
  policy pauses are **out of scope** (director/owner settings surface, not a per-file MCP op).

### 2c. Pause/resume symmetry (final safeguard — code-verified)
Every pause scope has a canonical resume, so the family exposes both directions symmetrically:
- **File:** `pauseClientEmails` / `resumeClientEmails` (explicit pair, `automation.ts:38/65`).
- **Party (audience seller / buyer / seller-firm / buyer-firm):** `setEmailAudiencePaused(..., paused)`
  — one setter, pause=true / resume=false (`automation.ts:150`).
- **Contact:** `setContactEmailsPaused(..., paused)` (`automation.ts:359`); the per-contact
  step-confirm pause `setContactStepConfirmPaused` (`automation.ts:232`) is the same symmetric shape.
The boolean-setter shape makes resume structurally guaranteed — there is no pause without its resume.
The `putFileOnHold` / `extendHoldAction` **return-date hold** is a *separate* lifecycle
(`TransactionHoldPeriod`; resume = reactivate) and is **not** one of the three named pause scopes here;
it is left to a later phase to avoid conflating it with the email-pause scopes.

---

## 3. Suggested batches

- **Batch 2A — Chase + task extension.** `manage_chase` (all class-D ops + `chase_now` class C) +
  `manage_task` assign/reassign/reopen. The "can't chase" fix; lowest consequence; proves the Phase-2
  write pattern (D and C) end to end.
- **Batch 2B — Enquiry operations.** `manage_enquiry` movement/touch/record_chase/set_expected/pack_hold
  (D), chase_now (C), raise + satisfy (C via milestone-confirm). Evidence-bindable (a solicitor reply
  grounds a movement).
- **Batch 2C — Checkpoint operations.** `manage_checkpoint` create + confirm + nudge + archive (all class
  C, Q-A). Highest consequence (create re-locks / confirm opens / archive may unblock the exchange gate)
  + the external push nudge (intercepted).

### 3a. Task removal — deferral (decision 3, code-verified)
**Verified:** `ManualTaskStatus = { open, done }` only; `deleteManualTask` / `deleteInternalManualTask`
are **hard deletes**; no `deletedAt`/`archivedAt`/`cancelledAt` column exists. Therefore soft removal is
**not supported by the canonical model**. Supplying it would require a schema change (a new status value
or a soft-delete column), which (a) is outside the standing "no schema changes in Phase 2" rule, and (b)
would **change ordinary application behaviour** — every `status: open|done` query, the
`@@index([agencyId, status])` reads, the `/agent/to-do` partitions and the open-task counts would need
re-auditing. Per decision 3's own constraint, we do **not** introduce a parallel lifecycle. **Task
removal is deferred** to a separately-approved soft-delete model (candidate: a dedicated schema item, or
Phase 3/4). Phase 2 `manage_task` ships assign/reassign/reopen only. Hard delete is **never** exposed.

---

## 4. Canonical services to reuse (no new business logic)

- **Chase:** `lib/services/reminders.ts` (`applyChaseToTask`, `recordManualChaseAction`,
  `snoozeReminderLog`, `wakeUpReminderLog`, escalate), `rescheduleChaseThreadAction`,
  `chaseNowFromLogAction`; `lib/services/automation.ts` (pause/resume/hold); `ChaseTask` / `ReminderLog`
  / `ClientChaseState`.
- **Enquiry:** `lib/enquiries/tracker.ts` — `logEnquiryMovement`, `markEnquiryChased`,
  `setEnquirySnoozeUntil`, `setEnquiryPackHold`; `sendEnquiryChaseAction` for the external send;
  `confirmMilestoneAction` (PM14 raise, PM20 satisfy).
- **Checkpoint:** `lib/services/checkpoints.ts` — `confirmCheckpoint` (incl. `maybeUnlock/maybeLock
  ExchangeGate` + `filePeopleIds` notifications), `nudgeCheckpoint`, `requiredParties`, create/archive.
- **Task:** `manual-tasks.ts` `updateInternalManualTask` / `updateManualTask` single update path
  (assign = `assignedToId`; reopen = `status→open`).
- **Write/approval plumbing:** Phase 0 mechanism — `createPersistentApproval` (+ `grant_id` binding),
  `consumeAndExecute` / `checkGrant`, `McpIntegrationAudit`, `McpIdempotencyKey`, the confirm-page, and
  the `preview_* → confirm_*` two-step. `confirm_milestone` is the reference pattern for all class-C.

---

## 5. Action classification (doc 29 Part 5)

**Class C — bound approval (external send OR client-relied-upon state change):**
`manage_chase chase_now`; `manage_enquiry chase_now` / `raise` / `satisfy`; `manage_checkpoint create` /
`confirm` / `nudge` / `archive`. Each: preview the consequence (which gate opens / re-locks / unblocks,
**including when other blockers remain so the gate does NOT move**; who receives a send), mint a bound
persistent approval, re-validate server-side at execute, intercept delivery on staging.

**Class D — explicit-instruction internal writes (clear instruction + stated consequence, audited, no
token):** `manage_chase` record / snooze / wake / escalate / hold_lane / pause_* / resume_*;
`manage_enquiry` log_movement / touch / record_chase / set_expected / pack_hold; `manage_task` assign /
reassign / reopen. Each states its consequence (esp. the wide chase-pauses, §2b).

**Deferred / excluded:** task remove (§3a); edit-chase-copy, batch chase, possible-promise, outstanding-
note (§1 DEFER); everything mapped to Phase 3/4.

---

## 6. Decisions — all resolved

- **Q-A — RESOLVED:** checkpoint `create` + `archive` **IN** (class C, bound approval + full gate-
  consequence preview); `un-confirm` **deferred**. Family = create / confirm / nudge / archive.
- **Q-B — RESOLVED:** edit-chase-copy/skip/reset and batch chase variants **deferred**, recorded in
  doc 29 Part 8 (Phase 2 note).
- The four core decisions (§0) and the task-removal deferral (§3a) stand.

No schema changes and no new infra/polling/workers/projection stores are in this plan. If any surfaces
mid-build, it stops for separate approval (this is exactly what §3a enforced for task-remove).

---

## 7. Implementation standards (founder list — binding on every tool)

- **Reuse canonical services; no parallel operational logic.** Every action calls the app's own write
  path on the restricted `tsp_mcp` role (§4). No re-implemented business rules.
- **Isolation + boundaries.** Resolved `AccessScope` on every read/write (`scope*Where`,
  `internalTaskScopeWhere`); honour assignment boundaries and role permissions (director-gated where the
  native action is); never `commandDb`.
- **Durable audit + evidence attribution.** Every attempt → `McpIntegrationAudit` (attempted / approved /
  denied / completed / failed), actor + grant bound; `correspondenceRef` bound where the action is
  grounded in an inbound item (the `confirm_milestone` evidence pattern) — recorded, never inferred.
- **No duplicate actions / side-effects.** `McpIdempotencyKey` on every write so a retry never
  double-applies (the `add_sale_note` / `create_task` pattern).
- **Revalidate at execution.** Class-C approvals are re-validated server-side at consume (stale / expired
  / already-executed refused); the action re-reads current state inside the scoped transaction so a
  concurrent change (e.g. the gate already opened, the chase already advanced, the task already reopened)
  is detected and reported, not blindly re-applied.
- **Exact approval binding** for consequential actions (class C): immutable payload bound to the grant,
  single-use, connection-bound — as `confirm_milestone`.
- **Preserve non-MCP functionality.** Same canonical paths the UI uses; the §3a soft-remove deferral
  exists precisely to avoid changing ordinary task behaviour.
- **Scalability / response-efficiency / infra cost.** Writes are short scoped transactions; no new infra,
  polling, workers, projection stores or schema; reads that back actions reuse the Phase-1 bounded /
  exact-count discipline; delivery honesty ("accepted ≠ delivered"; held reported as held).
- **Side-effects run in the same scoped transaction** where canonical (gate open/close writes
  `MilestoneCompletion`; reminder recompute; `lastActivityAt` bump) so an out-of-scope write aborts the
  whole action (fail-closed), mirroring `confirm_milestone`.
- **Security DB grants.** New SELECT+INSERT/UPDATE (never DELETE) on exactly the tables each action
  touches, parent-transaction-visible `WITH CHECK`, verified in the embedded harness (permit in-scope;
  refuse cross-tenant; refuse no-context). Tables: `ChaseTask`/`ReminderLog`/`ClientChaseState` (already
  FOR ALL, reuse), `EnquiryTracker` (reuse) + `EnquiryMovement` (SELECT→add INSERT), `CheckpointConfirmation`
  (SELECT→add INSERT) + `Checkpoint.lastNudgedAt` UPDATE (+ create/archive columns if Q-A approves),
  `ManualTask` (assign/reopen = UPDATE, already granted).

---

## 7a. Final safeguards — code-verified before classification was finalised (2026-12-04)

Per the founder's "verify actual side effects before finalising classification" instruction, each
action's real downstream effect was read in the canonical code, not assumed from the audit:

- **`logEnquiryMovement` sends nothing to the client.** It writes the `EnquiryMovement` + tracker row,
  recomputes reminders on a court flip, and bumps `lastActivityAt` — **no client email or push**
  (`tracker.ts:269`). The doc-28 phrase "mirrors to client portals" means the portal *view* reflects the
  tracker, not an outbound send. → `log_movement` / `touch` / `record_chase` **confirmed class D**.
- **The only enquiry external send is `sendEnquiryChaseAction` → `sendChainEmail`** (solicitor email, CC
  clients). → `chase_now` **class C**. `markEnquiryChased` (the "I chased" record) sends nothing
  (`tracker.ts:387`) → class D.
- **Checkpoint gate effects verified:** `create` (blocking) → `maybeLockExchangeGate` both sides
  (`checkpoints.ts:110`); `confirm` → `maybeUnlockExchangeGate` **only when all required parties are
  confirmed** (`checkpoints.ts:145`), so confirming one party while others remain does **not** open the
  gate; `archive` (blocking) → `maybeUnlockExchangeGate` (may unblock) (`checkpoints.ts:184`). The gate
  resolver itself accounts for other blockers — so the preview can and must state the true outcome
  (moves / does-not-move). → create / confirm / archive **class C** with accurate gate previews.
- **Pause/resume symmetry confirmed** across file / party / contact (§2c) — boolean-setter shape
  guarantees a resume for every pause.
- **External sends never run inside a DB transaction.** The scoped transaction commits the durable
  record + canonical in-transaction side-effects (gate `MilestoneCompletion`, reminder recompute,
  `lastActivityAt`); the actual email/push is dispatched **after commit** through the existing delivery
  mechanism (`sendEmail` / `nudgeCheckpoint`), honouring `mcpDeliveryMode` (intercept on staging) — the
  shipped `send_email` pattern. No network I/O is held open inside a pinned restricted-role transaction,
  and a held/intercepted send is reported as held. Checkpoint push is covered by the intercept per
  decision 1.
- **Durable auditability, evidence attribution, execution-time revalidation, tenant isolation and
  idempotency** are reaffirmed per-action in §7 — unchanged by these findings.

---

## 8. Acceptance strategy (lean but comprehensive — mirrors D1–D4; doc 29 Part 9)

Per family, per batch:
1. **Automated — every new action variant** (`mcp:canonical-verify` extended, embedded-postgres): for
   each variant the restricted role PERMITS the in-scope write, REFUSES out-of-scope + no-context
   (DB-level); every class-C variant's approval is required + server-re-validated + single-use +
   connection-bound; idempotency holds (no double-apply); canonical side-effects land (a confirmed
   blocking checkpoint opens the gate only when all parties done; create re-locks; archive unblocks; a
   recorded chase advances the lane without sending; a resume reverses its pause); the audit row resolves.
   No action variant ships without its own case.
2. **Representative native end-to-end scenarios — both paths.** (a) **Internal (class D):** record a
   chase, hold a lane, pause then resume a party, log an enquiry movement, record an enquiry chase, set an
   expected date, reassign + reopen a task — asserting no external send occurred. (b) **Approval-bound
   (class C):** chase_now, enquiry chase_now, raise + satisfy (milestone-confirm), and the full checkpoint
   lifecycle create → confirm → archive — each via preview → approval, with every external send reported
   as **held** (intercept). Then read back (Phase 1 tools) to confirm each landed.
3. **Independent DB verification** of the native run (the Phase-1 method): each action's row(s) +
   side-effects exist and match; nothing cross-tenant mutated; the audit trail resolves; held sends left
   no delivered artifact.
4. **Delivery-honesty + no-collateral-mutation** checks.
5. **Running-application regression (MANDATORY — founder directive 2026-12-04).** For every canonical
   service extracted into an injectable shape (Batch 2A: chase record/snooze/wake/escalate, hold_lane,
   pause/resume file·party·contact, task assign/reopen; and the equivalent enquiry extractions in 2B),
   the ORDINARY APPLICATION path must be exercised on a running app + DB and confirmed to behave exactly
   as before the extraction — the server action still authenticates, scope-guards, writes the identical
   columns, revalidates, and fires its post-commit effects. **`tsc` + delegation review do NOT
   independently establish functional parity** and are explicitly insufficient on their own. This runs at
   the single phase-end staging deployment (the only point a running app + DB exists in our cadence),
   alongside the native acceptance, and is a gating item for phase closure. The affected UI surfaces to
   re-exercise are listed per batch in [`42-phase2-batch2a-baseline.md`](42-phase2-batch2a-baseline.md) §D.

One staging deployment at phase end, then the acceptance exercise + DB verification + the mandatory
running-application regression, then formal closure.

---

## 9. Sequencing

Batch 2A → verify → commit; Batch 2B → verify → commit; Batch 2C → verify → commit; consolidated report;
one staging deploy; native acceptance + DB verification; closure. No standalone deploys between batches.
**No implementation begins until this reconciled plan is authorised.**
