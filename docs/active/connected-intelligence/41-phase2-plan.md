# Phase 2 — implementation plan (DRAFT, awaiting approval)

Phase 2 = **Daily operational functionality**: complete the core lifecycles the agent runs every day,
as actions through the MCP connector. Phase 1 made the whole book *readable*; Phase 2 makes the
day-to-day *operable* — the non-email chase ops, checkpoint confirm/nudge, enquiry movements, and the
task-management gaps — so the loop around the already-shipped email-chase + milestone-confirm is closed.
Source: roadmap `29-mcp-capability-roadmap.md` Phase 2 (doc 28 WS-B/WS-C), Part 9 (security/acceptance).

Cadence unchanged: local implementation + per-batch verification + file-scoped commits; **one** planned
staging deployment for the whole phase; RLS prepared/verified in the embedded harness, not staging.

## 1. Proposed scope

Four capability families (write/action tools). Each is an *action on an existing live file*, never
creation of a sale or a schema change.

| Family | Actions | Replaces the error |
|---|---|---|
| `manage_chase` | record a manual (non-email) chase; snooze / hold a lane; wake; pause / resume; escalate to the file owner | the current "can't chase" gap (only email-chase shipped) |
| `manage_enquiry` | log a movement (replies in/out, court flip, partial); mark a soft "touch"; chase; snooze / hold-for-pack; mark enquiries satisfied | no enquiry ops over MCP |
| `manage_checkpoint` | confirm a checkpoint (team or on behalf of a client); nudge a client to confirm | get_checkpoints is read-only |
| `manage_task` (extend) | assign / reassign; remove (soft) | create/amend/complete/reschedule/snooze already shipped |

"Follow-up handling" (roadmap) is folded into `manage_enquiry` (chase/snooze/touch) and `manage_chase`
(wake/escalate) rather than a separate tool — same canonical services, fewer tools (tooling discipline).

**Explicitly NOT in Phase 2** (deferred to Phase 3/4): sale creation / MOS ingestion; contact or
solicitor create/edit; chain structure changes; exchange/completion confirmation; reverse/undo/
not-required; status changes (relist/withdraw/resume). Those are Phase 3–4 with their own safeguards.

## 2. Suggested batches

- **Batch 2A — Chase (the "can't chase" fix, highest value) + task extend.** `manage_chase` +
  `manage_task` assign/remove. Smallest, most-wanted, lowest-consequence; proves the Phase 2 write
  pattern end to end.
- **Batch 2B — Enquiry operations + follow-ups.** `manage_enquiry` (movement / touch / chase / snooze /
  pack-hold / satisfy). Evidence-bindable (a solicitor reply grounds a movement).
- **Batch 2C — Checkpoint operations.** `manage_checkpoint` (confirm + nudge). Highest-consequence
  (confirm can open the exchange gate) + the only external non-email side-effect (push nudge).

## 3. Canonical services to reuse (no new business logic)

All already exist and are the app's own write paths — Phase 2 calls them through the restricted role +
the approval mechanism, never re-implements them:

- **Chase:** `lib/services/reminders.ts` (`evaluateTransactionReminders`), the chase reschedule/hold
  logic (per-lane hold, never `nextDueDate` — memory `chase_reschedule`), `ChaseTask`/`ReminderLog`/
  `ClientChaseState`.
- **Enquiry:** `lib/enquiries/tracker.ts` — `logEnquiryMovement`, `markEnquiryChased`,
  `setEnquirySnooze`/`setEnquirySnoozeUntil`, `setEnquiryPackHold` (+ the "satisfied" path via the
  enquiries-satisfied milestone). These already fire reminder recompute + `lastActivityAt` bumps.
- **Checkpoint:** `lib/services/checkpoints.ts` — `confirmCheckpoint` (incl. `maybeUnlock/maybeLock
  ExchangeGate` + `filePeopleIds` notifications), `nudgeCheckpoint` (push), `requiredParties`.
- **Task:** the existing `updateInternalManualTask` path behind the shipped task tools (assign = set
  assignee; remove = soft status).
- **Write/approval plumbing:** the Phase 0 mechanism — `createPersistentApproval` (+ `grant_id`
  binding), `consumeAndExecute`/`checkGrant`, `McpIntegrationAudit`, the confirm-page, and the
  `preview_* → confirm_*` two-step. `confirm_milestone` is the reference pattern.

## 4. What needs human approval vs not

Classification per roadmap Part 9 (class C = bound, persistent, human-confirmed, server-re-validated
approval; class D = clear user instruction + stated consequence, audited, no approval token; class A
never exposed; class B only once a consequence-preview + approval exists).

**Bound approval (class C) — consequential / hard to reverse / client-visible side-effect:**
- `manage_checkpoint confirm` — can OPEN the exchange gate (joint, both-sides) → preview the consequence
  (which gate it opens) + bound approval, exactly like `confirm_milestone`.
- `manage_checkpoint nudge` — sends a real client push/email → per-send confirmation (like `send_email`).
- `manage_enquiry satisfy` — marks enquiries satisfied (gates exchange progression) → preview + approval.

**Clear-instruction (class D) — reversible internal-state ops, audited, consequence stated, no token:**
- `manage_chase` record / snooze / hold / wake / pause / resume / escalate (internal chase-lane state;
  no client-facing send; reversible).
- `manage_enquiry` log-movement / touch / chase (internal tracker state; "chase" here is the non-email
  "I've chased" record, not a send) / snooze / pack-hold.
- `manage_task` assign / remove (soft) — internal assignment/visibility.

**Open question for you (see §6):** whether `escalate` and `manage_enquiry chase` (which can trigger a
notification to the file owner) should be class D or class C.

## 5. Security, side-effect, audit & evidence requirements

- **Restricted role only.** New SELECT+INSERT/UPDATE grants (no DELETE) on exactly the tables each
  action touches, each parent-transaction-visible `WITH CHECK` (out-of-scope write DB-refused), verified
  in the harness (permit in-scope, refuse cross-tenant, refuse no-context). Tables: `ChaseTask`,
  `ReminderLog`, `ClientChaseState` (already FOR ALL from I-5b — reuse), `EnquiryTracker` (FOR ALL,
  reuse) + `EnquiryMovement` (currently SELECT-only → add INSERT), `CheckpointConfirmation` (SELECT-only
  → add INSERT; `Checkpoint.lastNudgedAt` UPDATE), `ManualTask` (SELECT/INSERT/UPDATE already).
- **Side-effects run in the same scoped transaction** where canonical (gate open/close writes
  `MilestoneCompletion` — already granted; reminder recompute; `lastActivityAt` bump) so an out-of-scope
  write aborts the whole action (fail-closed), mirroring `confirm_milestone`.
- **External sends** (checkpoint nudge push; any client-facing notification) honour the delivery mode —
  **intercept on staging** (held, never actually sent), per the shipped `mcpDeliveryMode`.
- **Audit:** every attempt → `McpIntegrationAudit` with outcome lifecycle (attempted / approved / denied
  / completed / failed), actor + grant bound. Idempotency via `McpIdempotencyKey` so a retried action
  never double-applies (the pattern `add_sale_note`/`create_task` use).
- **Evidence:** where an action is grounded in an inbound item (e.g. logging an enquiry movement from a
  solicitor's reply), bind the `correspondenceRef` into the decision/audit (the `confirm_milestone`
  evidence pattern) — recorded, never inferred.
- **Honesty:** report "recorded"/"accepted" vs "delivered"; a held (intercepted) send is reported as
  held, never as sent.

## 6. Architectural decisions / blockers needing your input

1. **Checkpoint nudge delivery.** Nudge sends a web-push to the client (not email). Intercept mode
   currently governs *email*. Decide: (a) extend intercept to cover MCP-triggered push on staging
   (recommended — nothing actually reaches a client during acceptance), or (b) allow real push on
   staging. **Blocker for Batch 2C only.**
2. **`escalate` / enquiry-`chase` classification.** Do these (which can notify the file owner) count as
   class-D clear-instruction, or should they mint a bound approval? My recommendation: class D (internal,
   reversible, no client-facing content) — confirm.
3. **Task "remove" semantics.** No DELETE grant by design (append-only). Recommend **soft-remove**
   (status → cancelled/removed), surfaced as "removed" (Law 21). Confirm hard-delete is not wanted.
4. **"Mark enquiries satisfied" mechanism.** Confirm whether this should drive the enquiries-satisfied
   milestone (PM20-family) — i.e. route through the existing milestone-confirm path (reuses its approval
   + gate logic) rather than a bespoke tracker write. Recommended: route through milestone-confirm.
5. **Non-enquiry chase send path** (roadmap Part 10 uncertainty): generic client/solicitor chase-send
   resolves through `sendEnquiryChaseAction`; confirm that's the single path before `manage_chase`'s
   (non-email) ops assume it — the non-email ops don't send, so this is a confirm-not-blocker.

No schema changes, no new infra/polling/workers/projection stores are anticipated. If any surfaces
mid-build it stops for separate approval.

## 7. Acceptance strategy (lean but comprehensive — mirrors D1–D4)

Per family, per batch:
1. **Automated** (`mcp:canonical-verify` extended, embedded-postgres): the restricted role PERMITS the
   in-scope write, REFUSES out-of-scope + no-context (DB-level), the approval is required + server-
   re-validated + single-use + connection-bound (class C), idempotency holds (no double-apply), the
   canonical side-effects land (e.g. a confirmed blocking checkpoint opens the gate), and the audit row
   is written. No new write ships without this.
2. **One comprehensive native acceptance** for the whole phase (not per tool): a single conversation
   that records a chase, logs an enquiry movement + chases, confirms a checkpoint (via preview →
   approval), reassigns + removes a task, and marks enquiries satisfied — then reads back (Phase 1 tools)
   to confirm each action landed, with held sends reported as held.
3. **Independent DB verification** of the native run (the method used for Phase 1): confirm each action's
   row(s) + side-effects exist and match, nothing cross-tenant mutated, and the audit trail resolves.
4. **Delivery honesty + no-collateral-mutation** checks.

One staging deployment at phase end, then the acceptance exercise + DB verification, then formal closure.

## 8. Rough sequencing

Batch 2A → verify → commit; Batch 2B → verify → commit; Batch 2C → verify → commit; consolidated report;
one staging deploy; native acceptance + DB verification; closure. No standalone deploys between batches.
