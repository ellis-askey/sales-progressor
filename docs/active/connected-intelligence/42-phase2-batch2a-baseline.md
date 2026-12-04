# Batch 2A — behaviour baseline + extraction design (pre-refactor)

Per the Batch-2A authorisation (requirement 5: "establish the existing behaviour and regression
expectations for each affected canonical entry point before extraction"). This is the regression
contract: after the refactor, the ordinary application path must behave **identically** to this baseline,
and the MCP path must produce the **same business outcomes + side-effects** on the restricted role.

Scope: `manage_chase` (internal, all class D) + `manage_task` extend (assign/reassign/reopen, class D).
**No class-C action is in Batch 2A** (see §C — `chase_now` reuses the shipped `send_email`). All external
deliveries (the only one is `escalate`'s internal staff push) run **after commit** and honour the staging
intercept; nothing in 2A sends to a client.

## A. Verified side-effect inventory (code-read 2026-12-04)

| Op | Canonical source | Writes | External delivery | Class |
|---|---|---|---|---|
| **record** | `recordManualChaseAction` ([tasks.ts:427](../../../app/actions/tasks.ts#L427)) | `ChaseTask`: `chaseCount+1`, `manualChaseCount+1`, `lastChasedAt=now`, `priority=normal`; one `OutboundMessage` (type `outbound`, `contactIds:[]`, content "Manual chase recorded.", **not** `visibleToClient`) | **none** | D |
| **snooze** | `snoozeReminderLog` ([reminders.ts:1693](../../../lib/services/reminders.ts#L1693)) | `ChaseTask.status=cancelled`; `ReminderLog.snoozedUntil=nextDueDate=wake`, `statusReason=reason` | none | D |
| **wake** | `wakeUpReminderLog` ([reminders.ts:1744](../../../lib/services/reminders.ts#L1744)) | `ReminderLog.snoozedUntil=null`, `nextDueDate=now(06:00 UK)`, `statusReason=null` | none | D |
| **escalate** | `escalateTaskAction` core ([tasks.ts:461](../../../app/actions/tasks.ts#L461)) | `ChaseTask.priority=escalated`, `escalationReason/escalatedAt/escalatedById`; on transition only: internal `OutboundMessage` note + `pushChaseEscalation(file owner)` | **internal-staff push** (post-commit; honour intercept) | D |
| **hold_lane** | `rescheduleChaseThreadAction` ([chase-timeline.ts:105](../../../app/actions/chase-timeline.ts#L105)) | per-lane hold ONLY: client→`ReminderLog.snoozedUntil`; solicitor→`SolicitorChaseState.snoozeUntil` (upsert); raise→`MilestoneCompletion(PM14).expectedDate`; reply→`EnquiryTracker.snoozedUntil` | none | D |
| **pause_file / resume_file** | `pauseClientEmails`/`resumeClientEmails` ([automation.ts:38/65](../../../app/actions/automation.ts#L38)) | `PropertyTransaction.clientEmailsPaused`=true/false; pause also stamps `pausedAt`,`pausedById` (resume leaves them) | none | D |
| **pause_party / resume_party** | `setEmailAudiencePaused` ([automation.ts:150](../../../app/actions/automation.ts#L150)) | one of `vendor/purchaser/vendorSolicitor/purchaserSolicitor EmailsPaused` | none | D |
| **pause_contact / resume_contact** | `setContactEmailsPaused` ([automation.ts:359](../../../app/actions/automation.ts#L359)) | per-contact pause field | none | D |
| **task assign / reassign** | `updateInternalManualTask` (+ new `assignedToId`) ([manual-tasks.ts:187](../../../lib/services/manual-tasks.ts#L187)) | `ManualTask.assignedToId` + `lastActivityAt` touch | none | D |
| **task reopen** | `updateInternalManualTask` `status→open` | `ManualTask.status=open`, `completedAt=null` + touch | none | D |

Common UI-path behaviour to PRESERVE exactly: `requireSession` + `getAccessScope` + `scopeOwnershipWhere`/
`scopeChaseTaskWhere`/`scopeReminderLogWhere` ownership guards; `revalidatePath` on the agent + legacy
transaction routes; `after()` `touchLastActivity`; working-day/UK-time cadence maths
(`addWorkingDays`/`rollToWorkingDay`/`setUkChaseTime`); the exact return contracts.

## B. Two verified classification refinements (requirement 2 — classify from real side effects)

1. **`record` is the `recordManualChaseAction` semantics, NOT the ↻ advance-with-echo path.**
   The ↻ path (`advanceChaseTask`→`applyChaseToTask`) fires `postChaseEcho` on the FIRST chase, and
   `postChaseEcho`→`postSignedSideUpdate` writes a `visibleToClient` portal post **and** a `pushToContact`
   **client web-push** ([chase-echo.ts:72-98](../../../lib/services/chase-echo.ts#L72)). A client push is an
   external client-facing delivery → that variant is **class C**, not D. So the class-D "record a chase"
   maps to `recordManualChaseAction` (internal counts + an internal, non-client record; no echo, no push).
   The echo/advance variant is **out of Batch 2A** (it belongs with the class-C send surface).

2. **`chase_now` (external send) is already shipped — do NOT build a second send path.** The existing
   `send_email` ([comms-tools-canonical.ts:333](../../../lib/mcp/comms-tools-canonical.ts#L333)) binds a
   `chaseTaskId` into the approval payload, re-validates at execute, sends under the staging intercept,
   records canonical correspondence, and **advances the chase via `applyChaseToTask` inside the claim
   transaction, idempotently**. That IS chase-now-with-send, already class-C and duplicate-safe. Adding a
   parallel chase-send tool would risk the double-send / double-advance requirement 3 forbids. So
   `manage_chase` ships the **internal class-D lifecycle only**, and its description points to the
   `preview_email → send_email` (with `chaseTaskId`) flow for an actual chase send. (`chaseNowFromLogAction`
   merely CREATES a pending `ChaseTask` + wakes the log so the agent can then send — it does not itself send;
   not needed as a distinct MCP tool for 2A.)

Net Batch-2A surface: `manage_chase` = record · snooze · wake · escalate · hold_lane · pause_file ·
resume_file · pause_party · resume_party · pause_contact · resume_contact (all **class D**); `manage_task`
extend = assign · reassign · reopen (**class D**). No class-C tool added in 2A.

## C. Extraction design (canonical refactor — commit 1)

Principle: **one implementation per operation**, shared by the server action (UI) and MCP. Extract each
write body into an injectable lib service taking `db: Prisma.TransactionClient | PrismaClient = prisma`
(the established I-1B contract — `createNote`/`updateInternalManualTask`). The server action keeps its
`requireSession`/scope-guard/`revalidatePath`/`after()` wrapper and now DELEGATES the write to the lib
service (default `db=prisma`, so UI behaviour is byte-identical). MCP calls the SAME lib service with the
restricted `tx`.

- **`lib/services/reminders.ts`** — add `db` param to `snoozeReminderLog`, `wakeUpReminderLog`; add a new
  injectable `recordManualChase(taskId, actorUserId, db)` holding `recordManualChaseAction`'s write body
  (counts + internal `OutboundMessage`); add an injectable `escalateChaseTask(taskId, reason, actorUserId,
  db)` holding the `escalateTaskAction` DB write (NOT the push — see below). The scope guard stays in the
  caller; under MCP, RLS is the DB-level guard and the scoped `tx` already carries scope.
  - **Transaction integrity:** `snoozeReminderLog` currently does two sequential `prisma` updates (no outer
    tx); on the injected path both run on the caller's `tx` (atomic). `recordManualChase` / `escalate` two
    writes each → run on `tx`. No nested `$transaction` on the injected path (Prisma forbids it); when
    `db===prisma` the UI path keeps today's exact statements.
  - **External delivery out of the tx:** `pushChaseEscalation` + the `after()` `touchLastActivity` are
    **post-commit**, never inside the injected transaction (requirement: no external sends in a DB tx). The
    lib service writes only; the caller (action OR MCP wrapper) fires the push after commit, honouring the
    staging intercept on the MCP path.
- **`app/actions/chase-timeline.ts`** — extract `rescheduleChaseThreadAction`'s per-lane write body into
  `lib/services/chase-reschedule.ts` `rescheduleChaseThread({transactionId,target,milestoneCode,dateISO},
  movedByName, db)`. Preserves the 4-lane routing + the "already finished" guards + `rollToWorkingDay`.
  The action keeps validation (`requireSession`, date checks, `revalidate`).
- **`app/actions/automation.ts`** — extract the pause/resume write bodies into
  `lib/services/chase-automation.ts`: `setFileClientEmailsPaused(txId, paused, actorUserId, db)`,
  `setAudienceEmailsPaused(txId, audience, paused, db)`, `setContactEmailsPaused(contactId, paused, db)`.
  Each preserves the EXACT fields + blast radius (file master ≠ per-party ≠ per-contact) and the
  pause-stamps-audit / resume-leaves-audit asymmetry. The actions keep session + revalidate.
- **`lib/services/manual-tasks.ts`** — extend `updateInternalManualTask`'s patch to accept `assignedToId`,
  with **assignee eligibility validation** inside the same scoped read: the assignee must be an ACTIVE
  (`deactivatedAt null`) user in the SAME agency/scope as the task (and an eligible internal/team member),
  else throw — not merely "the id exists" (requirement 4). `reopen` already works via `status:"open"`.

## D. Regression + verification expectations (requirement 5)

After extraction, for EACH op verify (harness + reasoning):
- **UI path unchanged:** the server action still compiles, still guards + revalidates, and the lib call
  with `db=prisma` writes the identical columns (byte-diff the write set vs this baseline).
- **MCP path:** restricted role PERMITS in-scope, REFUSES cross-tenant + no-context (RLS); same columns
  written; `lastActivityAt` touched inside the scoped tx; audit row resolves; idempotent on retry.
- **Pause/resume symmetry + isolation:** resume reverses exactly its pause's field(s); no other
  lane/party/contact/scheduling field changes.
- **Assignment eligibility:** refuses an inactive / cross-agency / ineligible assignee at the DB+app layer.
- **Transaction integrity:** a mid-op failure rolls back all writes on the injected path (no half-write);
  concurrent record/escalate collides safely (idempotency key); no external send inside any DB tx.
- **Cost:** per-op query count + single short transaction recorded; no N+1, no unbounded scan.

Commits: **(1)** canonical refactor (lib extraction + action delegation + manual-tasks assignee) —
independently reviewable, UI-only behaviour unchanged; **(2)** MCP integration (manage_chase + manage_task
tools, RLS grants, harness). File-scoped.
