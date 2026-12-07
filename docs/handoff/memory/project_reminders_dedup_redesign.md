---
name: project_reminders_dedup_redesign
description: "Reminders page (/agent/work-queue) dedup + \"last chased by\" redesign; queued next after referral-VAT partners work 2026-09-20"
metadata: 
  node_type: memory
  type: project
  originSessionId: fedfeb6d-aa49-4811-a158-9e970efb2fef
---

Next task after the referral-VAT Partners work (queued 2026-09-20, NOT started).

The Reminders page (`/agent/work-queue`, nav label "Reminders") has status duplication on each card. Ellis supplied a before/after mock.

**Before (current, bad):** repeats the chase count in two places — e.g. "We've chased this twice" AND "Autopilot chased twice, no reply"; buttons feel detached from content; unbalanced layout; too much empty space.

**After (target):** one clear status line — `Chased 2 times · No reply yet` with a second muted line `Last chased 3 days ago by Autopilot`. Actions aligned with content (clock + Chase split-button right, vertically centred against the body). Next-chase info under the actions: `Next chase due in 4 days` + a dated calendar row `22 Sept 2026`. Cleaner, balanced, uses space effectively. No duplication.

Requirements:
- Once a reminder is in Needs-you / Coming-up and has been chased, the "Last chased … by X" must name the actor: **"you"** if it was the current viewing user, else the person's **full name** (not "Autopilot" unless it genuinely was autopilot). See [[reference_name_rendering]] for name handling.
- Audit for un-accounted states Ellis flagged: e.g. solicitor email missing (a click-to-add-email state), and any other card states not yet handled. Report what's missing before/while building.
- Every phrase must read correctly across all states/counts: singular vs plural ("Chased 1 time" / "2 times"), "No reply yet" vs replied, "first nudge due" vs chased-N, due-today vs Nd overdue vs "Was due <date>", autopilot on/off per file.

Applies across Needs-you, Coming-up, and On-autopilot columns. Do it cleanly, no half-measures ([[feedback_build_ahead_never_half]]).
