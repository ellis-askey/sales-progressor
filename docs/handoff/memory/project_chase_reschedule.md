---
name: chase-reschedule-control
description: Chase page Up-next date is a reschedule control (clock hover + date popover); writes per-lane hold fields; staging 278ff2c6 NOT pushed
metadata: 
  node_type: memory
  type: project
  originSessionId: 23ed23cb-4d61-4a13-871f-f5ddf8a34356
---

Built 2026-10-20 (commit 278ff2c6, staging, NOT pushed). The Up-next date on
/agent/transactions/[id]/chase is a button: hover ticks in the SnoozeMenu clock
(reused rem-tick animation), click opens a date popover (SnoozeMenu shell +
DateField), save calls rescheduleChaseThreadAction which writes the lane's own
hold field — the one each sender already respects, so the chase really moves:

- client → ReminderLog.snoozedUntil
- solicitor → SolicitorChaseState.snoozeUntil (was a dead column; now wired
  into findDueSolicitorChases + escalation pass)
- enquiry reply → EnquiryTracker.snoozedUntil
- enquiry raise → PM14 MilestoneCompletion.expectedDate, active round only
  (added b6ac3a0a after Ellis spotted the gap; raiseChaseDecision already held
  on it — nudges AND escalation; same field as the enquiries page's "Add
  expected date", so the two controls are one mechanism)

Design decisions locked with Ellis: date-only (sends in the ~9-9:30am cron run;
no time picker), can only push LATER than the shown date (a hold can't conjure
an earlier send), and the chase page no longer shows a separate "Paused to X"
concept — a future hold displays as the next chase date everywhere (list row,
Up next card, sort, auto-emails upcoming preview). Recipient pill on the Up
next card removed (duplicated the preview's To line).

Key trap (why holds, not date edits): the reminder engine snaps a never-chased
ReminderLog.nextDueDate back to anchor+grace whenever it differs by >1h, so
writing the date directly gets silently reverted. [[live-email-copy]]
