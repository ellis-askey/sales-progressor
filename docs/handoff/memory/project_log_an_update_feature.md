---
name: ""
metadata: 
  node_type: memory
  originSessionId: fedfeb6d-aa49-4811-a158-9e970efb2fef
---

The agent file-page **"Log an update"** modal (`components/activity/LogUpdateModal.tsx` + `VoiceNotePanel.tsx`; spec `docs/active/log-an-update/SPEC.md`). One button → central modal (desktop) / up-sliding drawer (mobile) that does Draft-for-everyone, log-a-comm, paste-WhatsApp, note, and voice-record→extract→review→apply. Phases 1–5 LIVE on **staging** (not pushed to prod/master as of 2026-10-11); Ellis checks on local :3001 (his local + staging share the staging DB `etidawkbqctarmsdjoxp`).

Feedback arc (quickest→longest), all on staging:
- **1–3**: trigger-style fix, "Requires previous step" copy, X-hover, coral-gradient toggles, glossed listen dot, record mic icon, modal exit animation.
- **4**: "Who" participant picker = seller-left / buyer-right, hairline, stacks <800px.
- **5**: record waveform driven by real mic volume (Web Audio AnalyserNode).
- **6**: per-side **"Who sees this"** sharing. Interactive prototype `docs/active/log-an-update/who-sees-this.html`.

**Sharing model (Phase 6c — the non-obvious part).** The old assumption "a shared comm is all-or-nothing to every client" is WRONG. A shared `OutboundMessage` (there is NO `CommsEntry` db model) is scoped in `getPortalTimeline` (`lib/services/portal.ts`) by side + addressed contactIds. 6c added **`OutboundMessage.sharedWithContactIds`** (explicit audience, decoupled from `contactIds` = participants). The log-a-comm "Who sees this" control sets it (seller/buyer side chips + specific-people, real per-side avatars via `ContactAvatar`: seller **blue**, buyer **green** — NOT indigo/pink). Portal read: new rows scope by `sharedWithContactIds`; empty = legacy contactIds+side fallback (existing rows untouched). Push+email fan-out scoped to the audience. Cross-side sharing = **warn, don't block** (red-eye warning). Decision was Option A.

**PENDING manual step:** staging DB needs `npm run db:push` to add the `sharedWithContactIds` column — my sandbox can't reach the staging DB directly (IPv6-only `db.…supabase.co:5432`, like [[reference_elevra_db_ipv6]]). Until pushed, the portal read errors on staging (query references the column). Logged in ELLIS_MANUAL_TODO. Prod gets it via migrate deploy (migration `20261010234900_outbound_message_shared_with_contact_ids`).

Deferred: remove now-unused `CommsEntry` component once the modal is proven in prod. Voice-review sends were NOT changed (they already send per-side via `sendDraftClientUpdateAction`). See [[reference_live_email_copy]], [[feedback_sales_prog_commit_sweep]].
