---
name: project_bulletproof_sender_policy
description: "Bulletproof agency email-sender policy — built on staging 2026-09-07, UNCOMMITTED, prod steps pending"
metadata: 
  node_type: memory
  type: project
  originSessionId: 935e697e-05c4-4398-a237-a2a4a2ab5f64
---

Overhaul so a client/solicitor/agent email NEVER leaves from a SendGrid-unverified address (silent-fail bug hit VIA Properties: sends resolved to john@viavia.co.uk which isn't verified → 500 → silent). Built 2026-09-07, on staging, **UNCOMMITTED** in working tree (16 files + 1 migration). tsc passes.

**Policy** (see [[reference_agency_sender_policy]]):
- Sender usable only if `Agency.quoteSenderVerified` (authed domain OR verified single sender).
- OUTSOURCED files → agency verified sender, else progressor fallback `ellis@thesalesprogressor.co.uk`. Never the individual agent's personal inbox.
- SELF-MANAGED = the agent's OWN identity, NEVER the agency's outsourced sender (quoteSenderEmail = ellis@<agency> is outsourced-only). If their OWN domain is authed: personal (chases, replies, invites, portal invite, ready-to-exchange, visible update, survey-quote link, solicitor/enquiry chases) → login email; automated (milestone/status) → updates@<their domain>. If NOT authed → everything `updates@thesalesprogressor.co.uk`. Reply-to ALWAYS the agent's login. (Only Danny is domain-authed; the 4 single-sender agencies self-progress from updates@thesalesprogressor.co.uk.)
- 5 progressed agencies: VIA/Akeman/Meldone/Oplah = verified single senders (ellis@<agency> / salesprogression@oplah.co.uk); Danny Bailey = domain-authed (danny@ personal, updates@dannybaileyproperty.co.uk automated).

**Pieces:** migration `20260907180000_agency_quote_sender_verified` (adds quoteSenderVerified + quoteSenderVerifiedAt; applied to STAGING via raw ALTER + recorded, NOT prod); resolver `lib/email/agency-sender.ts` (persona param, cascade); `listVerifiedSingleSenders` in `lib/services/sendgrid.ts`; nightly stamping in `app/api/cron/check-domains`; persona wired into 9 personal call sites; CC mirror `lib/command/email-senders.ts` + page + EmailSendersView updated to gate on verified.

**Later refinements (all committed on staging 2026-09-08, 7 commits total, UNPUSHED):**
- Outsourced reply-to = the AGENCY sending address only when it's a real inbox we control (verified single sender, e.g. ellis@viavia.co.uk); a domain-authed send-only address (updates@theirdomain) replies to the assigned progressor (ellis@thesalesprogressor.co.uk). Option "C".
- Self-managed NEVER uses quoteSenderEmail (that's the outsourced sender). If agent's own domain authed: personal=login email, automated=updates@theirdomain; else updates@thesalesprogressor.co.uk. Reply-to always agent's login.
- Survey quote-request to firms (app/quote/[token]/actions.ts): self-managed → quotes@thesalesprogressor.co.uk + CC file's agent; outsourced → progressor SP address; reply-to always the requesting client; display name = agency. quotes@ mailbox = manual TODO.
- Agency-INTERNAL emails (morning digest, weekly brief, team invites+accepted, chain-invite bounce) → updates@thesalesprogressor.co.uk with agency name shown (resolveAgencySender `fromPlatformAddress` opt). Chain invite to external agents stays agency-branded.
- CC email-senders mirror corrected: completion pack = agency (not SP gap); internal agent notifications = SP updates@ (kind sp); new agencyInternal kind; added exchange-day rows; pw/verify reply-to = support@.
- Audit (general-purpose subagent) confirmed all client/solicitor/agent per-file sends; overrides noted: send-quote-link reply-to = the sender; exchange-day falls back to SP on resolver error; followup-state uses agency addr as CC.

**Prod steps pending:** push staging→master; Vercel `migrate deploy` (adds quoteSenderVerified columns) — verify GREEN ([[feedback_prod_migrations_via_migrate_deploy]]); backfill prod quoteSenderVerified (or wait for nightly cron); set up quotes@thesalesprogressor.co.uk mailbox. Local `prisma generate` blocked by running dev server DLL lock — restart dev + generate before staging runtime test.

**Also this session:** ContactsSection portal-invite silent-failure fix (error toast + copy-link always shown right of invite) — COMMITTED by the other tab's activity. Two-tab hazard active ([[feedback_shared_repo_two_tabs]]): HEAD moved to b53a9444 mid-session; my sender-policy files uncommitted and at risk of being swept. Artifact (email sender map): https://claude.ai/code/artifact/2204ed8e-4fa7-4101-bf08-dd89402ad101
