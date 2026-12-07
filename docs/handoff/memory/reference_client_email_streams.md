---
name: reference_client_email_streams
description: "The TWO separate client-email streams (chasing vs milestone updates) and their DIFFERENT gates — don't conflate"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 4ee1519d-d6f7-4c61-b0d6-c20ed6d47340
---

Client-facing automated emails are TWO separate streams with DIFFERENT gates. Don't conflate them (I did, mid-session 2026-11-10, and told Ellis chasing was on when it wasn't):

1. **Reminder CHASING** (nagging a client about an incomplete step) — `lib/services/client-chase-cron.ts`. Gates: the GLOBAL master `process.env.CLIENT_CHASE_ENABLED === "true"` (controls whether chases AUTO-SEND vs get handed to the agent as "chase manually" — read in reminder-autopilot/next-step) AND per-agency `Agency.chaseEmailsEnabled`. **`chaseEmailsEnabled` DEFAULTS TO `true`** (schema) — so a `true` value is NOT evidence anyone turned chasing on; it's the untouched default. The real master is the global env flag. If no reminder-chase emails are actually being SENT (only `internal_note/chase` scheduling rows exist), chasing is effectively off regardless of the agency flag.

2. **Milestone UPDATE emails** ("Memorandum of sale issued", "Searches ordered" etc. — the CLAUDE.md email matrix) — `lib/services/milestone-confirm-notify.ts`, fired on milestone confirmation. Gate: **`tx.suppressPortalConfirmEmails`** (per-FILE flag) ONLY. Does NOT check chaseEmailsEnabled or CLIENT_CHASE_ENABLED. So milestone updates send even when chasing is fully off.

Consequence: turning "chasing" off does NOT stop the milestone update emails — those are the separate per-file suppress flag. A client on a live file still gets update emails.

Gotcha: Vercel marks these env vars "sensitive" — `vercel env pull` returns them as empty `""` (can't read the real value from CLI). Confirm `CLIENT_CHASE_ENABLED` etc. in the Vercel dashboard. See [[reference_flags_live_in_vercel]].
