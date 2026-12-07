---
name: project_activity_string_voice_pass
description: Activity-feed audit strings rewritten (voice pass) c5371e66; byte-faithful review modal 9d16ed5a; BOTH now on origin/master (prod) as of 2026-11-12
metadata: 
  node_type: memory
  type: project
  originSessionId: c5a5c3b0-cc0e-473f-ae77-514ae360b8bd
---

Rewrote ~64 of the our-side **activity-feed audit strings** (the lines that land on a file's "Activity & notes" feed when an agent/TSP skips a step, snoozes a reminder, changes price/status, etc.) to founder-approved copy. Core change: **drop the leading actor name** (the feed already shows the avatar + name), kill em-dashes (Law 21), tidy phrasing. The 8-10 automatic-chase hand-back lines moved to we-voice and dropped "automated".

**UPDATE 2026-11-12:** both `c5371e66` and `9d16ed5a` are now ancestors of `origin/master` — the voice pass + review modal are **live on prod** for NEW entries. (Activity notes are stored snapshots: `logActivity` writes the finished string into the DB row, so existing pre-rewrite entries keep their OLD wording regardless — this is why a Nov-11 critique still showed the old "Ellis Askey logged the lender valuation… arrive out of order" line. That critique (`cmwcrfqyi0002wh9rlzbw7oro`) was resolved as expected-behaviour, not a bug.)

**Committed `c5371e66` (originally staging, since pushed to master).** 17 files (actions: tasks, enquiries, no-comms, chains, chain-intel, contacts, professionals, intro-call, send-quote-link, milestones, transactions; services: milestones, portal, portal-invite, exchange-day, reminders; lib/command/feature-usage).

The voice pass EXCLUDED `app/actions/confirm-review-queue.ts` (2 strings: "Client updates for X not sent. Milestones remain confirmed." / "Client update emails sent immediately, without the usual 5-minute delay.") because that file was tangled with the then-uncommitted **byte-faithful "Review before send" modal** rebuild — `git commit --only <file>` can't split a file.

**Now BOTH committed to staging (neither pushed):**
- Voice pass: `c5371e66` (17 files).
- Review modal: `9d16ed5a` (5 files — `ConfirmReviewModal.tsx` full rewrite to a sandboxed iframe of the REAL send HTML, `ConfirmReviewTray` fromEmail, confirm-review-queue surfacing `payload.html` + digest html via drain's `decideSendForGroup` + `fromEmail`, OverlaysGallery/modals dev mocks gaining `html`). Carries the 2 held-back strings. Ellis thought the modal was already committed (it wasn't until now) — commit it so work isn't at risk.

**Gotchas:** modal edit fields must use **border-only focus** (no box-shadow glow) — a pre-commit hard-block (`focus-ring` guard) caught the prototype's glow. The feature-usage quote-link matcher (`startsWith: "Survey quote link sent"`) is kept in lockstep with the renamed content. New strings keep milestone/step names in quotes (e.g. `"Searches ordered" marked as not required`). `/dev/activity-log-strings` (uncommitted dev page) renders the full new set through the real `ActivityTimeline`. See [[feedback_sales_prog_commit_sweep]], [[feedback_no_auto_push]].
