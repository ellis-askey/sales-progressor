---
name: project_enquiries_escalation_fixes
description: "Three enquiries 'get raised' chase fixes + work-queue reminder; 3 commits staging-unpushed 2026-10-16; Emily demo seeded on staging"
metadata: 
  node_type: memory
  type: project
  originSessionId: 9354e7ab-9271-4c10-89ae-6d09eb3800a2
---

Fixed the "get enquiries raised" chase after Ellis spotted the chase-timeline reading oddly. Three fixes, each committed to staging (UNPUSHED, 2026-10-16), tsc clean:

1. `4c71cf58` **Stop auto-nudging at escalation** — `raiseChaseDecision` (lib/enquiries/raise-chase-decision.ts) computed `nudgeDue` independently of `escalatedAt`, so the cron kept nudging after the 2-week ceiling. Now once escalated (or escalating this run) it returns nudgeDue:false — it's the team's to chase personally. New test `__tests__/enquiries/raise-chase-decision.test.ts`.
2. `9f83b857` **One timeline row per nudge** — the raise + reply-loop threads in `lib/services/chase-timeline.ts` synthesised a single "N nudges so far" row from the tracker counter. Now reads the per-send `ChaseSend` records (kind raise/reply_loop) that already exist and renders one dated row each; legacy fallback to the single row when no ChaseSend rows.
3. `9497e9bc` + **`843cc6aa` (restyle)** **Escalated raise chase → work-queue reminder** — was only a bell notification. New `lib/services/enquiry-escalations.ts` (`getEscalatedEnquiryReminders`, scoped via txWhereWorkQueue). Rendered INSIDE AgentRemindersList's Needs-you group as a proper file card (internal `EnquiryEscalationCard` reusing FileCardShell + the needs-you row — first attempt was a detached standalone card above the list, Ellis rejected "embarrassingly bad"; now styled identically to sibling reminders). Pages pass `enquiryEscalations` prop to AgentRemindersList. Actions in app/actions/enquiries.ts: `markEnquiriesRaisedAction` (confirms PM14, closes chase) + `snoozeEnquiryRaiseAction` (sets PM14 expectedDate +3 working days — reuses the engine's own "raised by" hold, NO migration; card hides until it passes). Buyer-side only (one raise chase per file).

Design decisions (Ellis, 2026-10-16): re-surface/snooze cadence = 3 working days; buyer-side only; mockup approved as an artifact before build.

**Demo seeded on STAGING DB** (`scripts/seed-emily-enquiry-escalation.ts`, untracked, idempotent): escalated raise chase on Emily Chen's (emily@hartwellpartners.co.uk, director @ Hartwell & Partners) file **21 Redland Road** (tx cmpxscqad00dnxcezviln6et1) — opened 15 Sep, 3 nudges (24/29 Sep, 6 Oct), escalated 9 Oct, PM14 open. Visible on: the file's Chase timeline (3 rows + escalated + "with your team"), /agent/work-queue, and the file Reminders tab. Needs the NEW code to render — view via the dev server (full on :3001) as Emily, or push staging to see on the staging deploy. See [[feedback_no_auto_push]] [[feedback_simple_git_flow]].
