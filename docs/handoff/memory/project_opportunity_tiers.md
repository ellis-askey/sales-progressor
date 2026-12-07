---
name: project_opportunity_tiers
description: "Working through the automation-audit opportunity tiers with Ellis; Tier 1 + Tier 3 stages 1-2 LIVE on prod, Tier 2 on staging awaiting push, Tier 4 remains"
metadata: 
  node_type: memory
  type: project
  originSessionId: 52bbf775-bc71-4075-b23a-d4bba0ed0a86
---

Arc: working tier-by-tier through the opportunities surfaced by the automation audit ([docs/audits/AUTOMATION_AUDIT_2026-08-17.md](docs/audits/AUTOMATION_AUDIT_2026-08-17.md)). Cadence per item: plain-English plan → build → staging review (Ellis logs in as ellis@thesalesprogressor.co.uk "Ellis (SP)", an admin_all viewer) → prod. Explain before AND after (see [[feedback_explain_first]]).

**Tier 1 — COMPLETE, all on prod (2026-08-27):**
1. Mortgage-offer expiry alerts — stepped 21/7/expired bell + push + hub card; `fireMortgageExpiryAlerts` in the morning-digest cron. For all agencies.
2. Gone-quiet hub queue — `getGoneQuietFiles`, surfaces the nightly silence flags (long_silence / portal_gone_quiet / no_portal_activity). Internal-staff view only.
3. Attention list re-ranked by most-time-critical (exchange proximity) — internal view only; agency viewers keep the old order.
4. Per-agency chase control — Command Centre → Agencies "Chase control"; `Agency.solicitorChaseEnabled/enquiryReplyChaseEnabled/enquiryRaiseChaseEnabled`; the 3 chase engines gate per-file on the owning agency's flag (global `SolicitorChaseSettings.enabledByDefault` kept as the master kill switch, default flipped to false). Existing agencies migrated to on.
- Polish rebuild: the two lightweight hub cards were rebuilt on a shared `components/hub/HubListCard.tsx` primitive (full-width rows, property photos, slide animation, cross-card dedupe Attention>Mortgage>GoneQuiet, per-row Dismiss/snooze via new `HubCardDismissal` table).

**Tier 2 — COMPLETE, LIVE ON PROD (2026-08-28). Cherry-picked onto master isolated from the other tab's solicitor-portal arc; commits 1f62033e / b5160636 / 8bc0088f. No migration (code-only). Weekly narrative still OFF at the CC control.**
- Weekly client update: turned OFF (all agencies), now logs each send, Command Centre control on the Agencies page (master + per-agency).
- Piece 2 "Draft for everyone": file activity composer → type one fact → AI drafts a client-safe message + internal note (`/api/ai/draft-update`, `app/actions/draft-update.ts`, `DraftForEveryonePanel`). Client posts to portal (default) + optional email; note internal-only; agents NOT notified; nothing sends without a click.
- Piece 1 client narrative: `lib/services/client-narrative.ts` drafts the weekly email from real file state (stage + this-week movement + exchange date), generic fallback, STILL OFF until enabled from the CC control.
- No migrations in Tier 2 → clean code-only prod push. Other tab has staging commits too (solicitor-confirm Stage 2) — check divergence before promoting.

**Tier 3 — the keystone: inbound email → milestone update (reply-awareness). Stages 1+2 LIVE ON PROD (2026-08-28); Stage 3 not built.** Confirm cascade was already built; the missing piece was the TRIGGER (the app couldn't hear replies).
- **Stage 1 (auto capture) — prod, commit aa9dd508.** `app/api/cron/outlook-sync/route.ts` loops every `OutlookConnection`, presents the owner as the session, runs the unchanged `syncOutlookMailbox` on a schedule (`vercel.json` cron `0 8-18 * * 1-5`). Files replies as inbound activity; does not read/act. Only works on PROD (the sole Outlook connection + real files live there; staging has 0 connections). Verified live: real solicitor/surveyor/client emails landed on 118 Hadley Grange, 8 Brambling Crescent, 22 Dewsleys Lane.
- **Stage 2 (AI → approval-first proposals) — prod, commit 830d7aac, migration `20260828170000_milestone_proposals` applied clean.** `lib/services/email-interpret.ts` reads inbound outlook emails where `aiInterpretedAt` is null, asks Claude (Haiku) confirm/note/none against the file's open confirmable codes, writes a `MilestoneProposal` (default status pending). Wired into the cron after capture. Command Centre → **Proposed updates** (`/command/proposals`, `ProposalReview.tsx`) is the review inbox: **Approve** runs the real confirm cascade (`app/actions/proposals.ts` → completeMilestone + client emails, scope-guarded) exactly like a solicitor confirm; **Dismiss** closes it. NOTHING acts without a human click. Interpreter verified conservative on 6 real prod emails (0 false confirms; chases→none, status updates→note).
- **Stage 3 — NOT built.** (was: broader/richer interpretation — e.g. non-solicitor senders, multi-step, dates.)
**Tier 4 — NOT started, parked 2026-08-28 in [docs/active/opportunity-sweep-backlog.md](docs/active/opportunity-sweep-backlog.md) under a "🔭 Tier 4 — deferred" section.** T4-1 chain date alignment + conflict detection (deterministic, cleanest, my steer for next); T4-2 phone-call capture → structured actions (needs recording+transcription infra, biggest lift, overlaps open E2 voice-note); T4-3 WhatsApp Business API two-way (overlaps parked Baileys bridge); T4-4 decision-support leftovers (agent to-do classification/linkage §5.12, worklist value/exchange-proximity ranking §5.13).

**Build/deploy gotchas this arc:**
- Staging deploy uses `prisma db push` (no migration history) → migrate deploy fails on drift. Apply NEW migrations to staging with `npx dotenv -e .env -- npx prisma db execute --file <migration.sql> --schema prisma/schema.prisma`; the migration FILE is what prod's `migrate deploy` uses. Prod history was clean this time. See [[prod_migrations_via_migrate_deploy]].
- The `salesprogressor-git-staging` Vercel alias does NOT auto-track the latest staging build — re-point it after every staging push: `vercel alias set <new-deploy-url> salesprogressor-git-staging-ellis-askeys-projects.vercel.app`.
