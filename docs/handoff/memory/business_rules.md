---
name: Business Rules
description: All 49 locked non-negotiable business rules covering milestones, exchange gating, time-sensitive logic, and reminder engine
type: project
originSessionId: eea090dd-3986-4b97-b980-f623a630c3f1
---
These rules are locked in the blueprint (section 6) and must not be contradicted by implementation decisions.

**Milestone rules (6.1–6.12)**
- Vendor/purchaser milestones are always separate definitions, even if names are similar
- Progress is stored as Milestone Completions (instances), not on Milestone Definitions (templates)
- Completions use is_active state — never hard deleted; history preserved as inactive
- Only active completions count for logic, progress display, reminder generation, exchange checks
- Buyer/seller milestone flows enforce hard sequence order
- Agent-side milestones can be completed in flexible order
- If a later agent-side milestone is completed while an earlier related one is missing, the system should prompt to complete the earlier one
- Milestone reversal keeps history as inactive, not deleted
- Milestones can be marked "not required" — this must be explicit and auditable, not a silent bypass

**Exchange gating (6.13–6.20)**
- blocks_exchange flag lives on Milestone Definition
- A file is ready to exchange only when all relevant pre-exchange blocking milestones have an active completion OR are explicitly marked not required
- Exchange and completion milestones themselves are excluded from the readiness gate (no circular logic)
- Exchange readiness is a derived/recalculable state — not a one-time manual checkbox
- Exchange-related reminders only unlock after readiness is satisfied
- Reversing a blocking milestone removes exchange readiness
- Agent-side flexibility does not override exchange gating

**Time-sensitive milestones (6.21–6.27)**
- time_sensitive flag on Milestone Definition
- Time-sensitive completions must store event_date (separate from completed_at)
- Reminder due dates use event_date, not completed_at, for these milestones
- If event_date changes, dependent reminder dates must recalculate and audit log
- Milestone can be complete before the event date (booking confirmed, event in future is valid)
- Key dates may also be surfaced on Property Transaction for visibility, but Milestone Completion is the logic source of truth

**Reminder engine (6.28–6.49)**
- Reminder Rules = reusable templates; Reminder Logs = live transaction-specific instances
- next_due_date stored on Reminder Log
- Reminder generation is idempotent — safe to run repeatedly, no duplicate active logs per transaction+rule
- One active Reminder Log per transaction + rule at a time
- Exchange-gated rules only activate when readiness is satisfied
- "Not required" milestone state must be respected in reminder evaluation
- Time-sensitive anchor → use event_date for due date calculation
- When a rule becomes invalid, live Reminder Log is deactivated (not left active)
- Reminder generation runs from a scheduled backend job (not front-end triggered)
- Sequence: evaluate rules → create/update Reminder Logs → create Chase Tasks from due logs
- One open Chase Task per live reminder state at a time
- Overdue is derived (status + due date vs today), not a stored state
- Rule invalidation also deactivates related open Chase Tasks
- On-hold transactions pause reminder generation
- Meaningful lifecycle changes (log created, due date changed, deactivated, task created) must be auditable
