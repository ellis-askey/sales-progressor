---
name: project_solicitor_confirm_feature
description: "Automated solicitor confirmation emails feature — demo slice validated 2026-08-09, full build pending; locked decisions"
metadata: 
  node_type: memory
  type: project
  originSessionId: a87aaecd-8433-4e6f-8414-51d77fb2741f
---

New feature: automated emails to solicitors so they confirm the milestones THEY perform (mirrors the client portal-confirm flow; clients keep getting their emails too — additive, never removes). Professional/trustworthy design because "solicitors won't trust it" — matter block proves legitimacy (client names, address, price).

**Status (2026-08-09): SHIPPED to production**, dormant behind a flag. Merged `feat/solicitor-confirm` → master (merge 3552a2b); Vercel prod build runs `prisma migrate deploy` so the Stage 1 migration applied to prod on deploy. Cron self-skips until `SOLICITOR_CHASE_ENABLED=true` is set on Vercel prod (see docs/active/ELLIS_MANUAL_TODO.md). Whole feature lives on branch `feat/solicitor-confirm` (6 commits: solicitor-confirm(1)–(4) + docs), pushed to origin. Built in an isolated worktree at `C:\Users\ellis\Downloads\Sales Prog App\sc-worktree` (off master).

**Go-live control (changed 2026-08-09):** the on/off is now an IN-APP switch, NOT the `SOLICITOR_CHASE_ENABLED` env var (that gate was removed). The cron reads `SolicitorChaseSettings.enabledByDefault`, which defaults to FALSE (no row = off, safe). A director/internal-admin flips it on at **Settings → Automation** ("Solicitor confirmation emails" panel — on/off switch + editable cadence: first-nudge / repeat / stop-after). `getSolicitorCadence()` CADENCE_DEFAULTS.enabledByDefault=false; `runSolicitorChaseCron` early-returns `{enabled:false}` when off. Actions `loadSolicitorCadence`/`updateSolicitorCadence` in app/actions/automation.ts; form `components/automation/SolicitorAutomationForm.tsx`.

**IMPORTANT — real blast radius:** on PROD ~48 file-sides are currently "due" pointing at REAL UK conveyancing firms (taylor-rose, curwens, goughthorne, juno.legal, etc.). Ellis was on annual leave; he's reviewing every file first, THEN will flip the switch. When he does, first weekday 09:00 = ~48 real emails. Offer a dry-run (EMAIL_SANDBOX_MODE) or watch closely.

**Follow-ups status (2026-08-09):** (1) cadence editor — BUILT + deployed (commit solicitor-confirm(5)). (2) screenshots of menu/badge — still DEFERRED (Ellis will polish later). (3) firm-name badge — DONE: reads "Confirmed by {firm}" (getMilestonesForTransaction looks up the firm name into DefinitionWithCompletion.confirmedBySolicitorFirmName).

**Prod migration-timeout incident RESOLVED:** first master deploy (3552a2b) failed — a stuck idle-in-transaction session held locks on PropertyTransaction/MilestoneCompletion, pooler's 120s statement_timeout killed the ALTER. Rolled back clean (no partial schema). Recovered: cleared the blocker (pg_terminate_backend), applied migration with statement_timeout=0, `prisma migrate resolve --applied`, empty commit to re-trigger deploy (b58f3d9 green). Conclusion: ONE-OFF fluke, NOT systemic. Do NOT change DIRECT_URL (Supabase direct endpoint often IPv6-only / unreachable from Vercel). Corrected the earlier scary ELLIS_MANUAL_TODO note.

**Deploy pipeline facts (learned 2026-08-09):** Vercel PROD build = `prisma migrate deploy` (needs clean migration history). Vercel STAGING/preview build = `prisma db push --accept-data-loss` (schema sync, ignores history) — so deploying the `staging` branch without the solicitor schema would DROP the solicitor tables on staging. provider_quotes migration lives only on feat/provider-quotes (NOT master); I applied it to staging as a side effect (staging-only). The Stage 1 migration was manually applied+recorded on staging (checksum f4d4e6fc…) for testing. Send engine verified end-to-end on staging in sandbox (digest grouping, SolicitorChaseState, OutboundMessage mirrors all correct).

**Key impl files:** `lib/solicitor-confirm/{codes,token,digest-email,chase}.ts`, `app/s/[token]/{page,SolicitorRespond,actions,stop/*}.tsx`, `app/api/cron/solicitor-chase/route.ts`, `components/transaction/EmailAudienceMenu.tsx`, per-side pause in `lib/services/client-chase-cron.ts`, Confirmer `kind:"solicitor"` in `lib/services/milestones.ts`.

**Stage 1 schema (validated, in stash):** PropertyTransaction +4 pause flags (vendor/purchaser/vendorSolicitor/purchaserSolicitor EmailsPaused, backfill vendor=purchaser=clientEmailsPaused); MilestoneCompletion +confirmedBySolicitorFirmId/ContactId (FKs); new SolicitorChaseState (per tx+side+milestoneCode, mirrors ClientChaseState) + SolicitorChaseSettings singleton (grace 5wd / repeat 7d / cap 2). Confirmer union in milestones.ts extended with `{kind:"solicitor";firmId;contactId;firmName}`. clientEmailsPaused has 8 consumers to migrate in Stage 4 before dropping.

**Locked decisions:**
- 3 actions per step: confirm (flips milestone INSTANTLY, attributed to firm, confirmedByPortal, agent can override), give expected date, provide written update.
- **All three are instant-through — no agent-review gate, including "ready to exchange" (VM18/PM25). A solicitor confirming IS a confirmation.** (confirmed 2026-08-09)
- **Written update goes ONLY to us (agents + sales progressors), never buyers/sellers.** Real build = first-class "solicitor update" entry that pings assigned agent (bell), not a generic internal note attributed to the agent (demo shortcut).
- ONE digest email per file: multiple due steps → one email + single "Confirm or update these" button → page with per-step controls. Single step → 3 buttons.
- Softer cadence than clients: first nudge 5 working days after due, repeat every 7, cap 2, then escalate to team. Adjustable on Settings → Automation.
- VM* → seller's solicitor, PM* → buyer's solicitor. Shared-with-client codes (VM5, VM16, PM22) go to BOTH solicitor and client. Welcome pack/ID/mortgage/survey/deposit/MOS = client only. Exchange+completion (VM19/PM26, VM20/PM27) = nobody asked.
- Sender = assigned agent's verified email (UserVerifiedEmail/verifiedDomain, as Compose Email); fallback ellis@thesalesprogressor.co.uk (EXP). From "Ellis Askey (Agency)", reply-to same.
- Subject: "{full address} - Client: {name}" / "Clients: A & B", no em dash. Subject "Client" = recipient solicitor's OWN client (buyer's sol sees buyer). BODY names the SELLER (agent's instructing client). Voice: first-person in-house staff (NOT outsourced) — "our file", "I'm looking after…".
- Per-file pause: turn single clientEmailsPaused pill into 4 independent toggles — Seller / Buyer / [Seller's firm] / [Buyer's firm] emails.
- ON by default (no self-managed files exist; new files get it from start). Per-matter unsubscribe. No solicitor on file → nothing sends.

**Open build note:** demo reuses contact-kind confirmer (sets confirmedByPortal). Real build should add a proper solicitor-confirmer kind so timeline reads "confirmed by [firm]" via a distinct path.
