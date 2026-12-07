---
name: project_activity_audit_vs_file_notes
description: Activity filter splits notes into File notes (human-written) vs Audit trail (system change-logs) via OutboundMessage.isAuditNote
metadata: 
  node_type: memory
  type: project
  originSessionId: 9b1f81a4-de24-465f-90da-fa8e37b9b82f
---

The file Activity feed filter (multi-select, both Activity tab + Chain tab) has five buckets: **Steps, Comms, Automated, File notes, Audit trail** (+ Portal visits on its own eye-toggle). LIVE PROD 2026-12-02.

**Founder-confirmed rule for the note split:** *a human composed the text → File notes; the system generated it to record an event/change → Audit trail.*

- Driven by `OutboundMessage.isAuditNote Boolean @default(false)` (migration `20261202140000`). Classifier in `components/activity/ActivityTimeline.tsx` `activityCategory()` is **flag-first**, with the old author-signal heuristic (`createdByRole || senderLabel || subject`) kept only as a **fallback for historical/unflagged rows** — no data backfill.
- `isAuditNote: true` is set at the central `lib/services/activity.ts` `logActivity` (all field-change logs) + direct change-log writes: purchase price / sale status / progression service (transactions.ts), milestone date change + mortgage-funded switch (milestones.ts), chain details/updates (chain-intel.ts), and the "we sent X / client did X" workflow records (send-quote-link, request-survey-recommendation, portal-menu chase-on, chase-pause).
- **Confirmed edge calls:** solicitor "update" (senderLabel) = **File notes** (human text); snoozed-reminder reason = **File notes**; "Portal/Quote link sent" + survey recommendation = **Audit trail**. The portal-invite row is `type: outbound` (the actual email) = **Comms**, not a note.
- `comms.ts` exposes `isAuditNote` on the comm ActivityEntry; every comm-entry builder must set it (feed mapper, portal-invite synthetic, optimistic rows in ActivityTab/ActivityNotesCard, the 3 `/dev` catalogues).

Taxonomy reference artifact: https://claude.ai/code/artifact/24742607-0822-4f73-bfdf-6fa554a1bd09
