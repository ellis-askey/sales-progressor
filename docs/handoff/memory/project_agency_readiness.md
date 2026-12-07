---
name: project_agency_readiness
description: "CC per-agency readiness on /command/agencies; Phases 1-3 (email sender/DNS/inbound) + agent nudge shipped staging; Phase 4 broadened to full setup-completeness board (signature/photo/logo/branding/team) committed unpushed a637b47c 2026-09-14"
metadata: 
  node_type: memory
  type: project
  originSessionId: 36bf9f80-0321-4cce-83e4-cf9c1fcfe9bc
---

Agency Email Readiness feature. Spec at `docs/active/agency-readiness/SPEC.md`, written 2026-08-31.

**Phase 4 SHIPPED to staging (committed unpushed, `a637b47c`, 2026-09-14):** broadened the email-only view into a full **setup-completeness** board. Spec `docs/active/agency-readiness/PHASE4-setup-completeness.md`. Renamed `getAgencyEmailReadiness`→`getAgencySetupReadiness` and `AgencyEmailReadiness.tsx`→`AgencySetupReadiness.tsx` (old file deleted; single caller = the agencies page). Section heading "Email readiness"→"Setup readiness". New signals (all existing fields, no schema change): Experience = per-user signature (`User.emailSignatureMode`/image/html, "done" only when personalised i.e. IMAGE/CUSTOM/image/html — BASIC=not done), per-user photo (`User.image`), agency logo (`Agency.logoPath`), branding (`Agency.emailTheme != null`); Team = >1 user OR open Director/NegotiatorInvitation. **Decisions locked:** (1) per-user signals director-anchored (anchor=directors if any else all members; drill-down lists every member + who's missing what, links to `/command/agencies/[userId]`); (2) signature=personalised; (3) team shown but NOT scored. **Rollup:** pill scored on 6 signals only (sender/DNS/signature/photo/logo/branding); inbound + team informational. "Ready" now means fully set up (higher bar than before — green count drops, intended). tsc exit 0. Pre-commit warned an em-dash at page.tsx:12 but that's pre-existing `fmtDuration` code, not mine.

**Phase 1 SHIPPED to staging (committed unpushed, `8ad6107a`, 2026-08-31):** Email readiness section on `/command/agencies` — new `lib/command/agency-readiness.ts` (`getAgencyEmailReadiness`) + `components/command/agencies/AgencyEmailReadiness.tsx` (expandable per-agency 2-item checklist: sender + domain, reuses `AgencyDomainAuth`; aggregate N/M ready; gaps-first sort + show-gaps filter).

**Phase 2 SHIPPED to staging (committed unpushed, `4e2b03ac`, 2026-08-31):** agent-side nudge. New onboarding checklist step "Send mail from your agency's domain" (Finish setup group, DIRECTORS ONLY via new `role` prop on `OnboardingChecklist`; counts/completion now key off visible steps). New `components/agent/EmailSetupPrompt.tsx` = dismissible director hub card, rendered in `hub-view.tsx` for directors. `/api/agent/onboarding-progress` returns `hasVerifiedSender` (verified VerifiedDomain = same "ready" signal as Phase 1). Both surfaces can co-appear on the hub for a director with an unverified domain (approved). NOTE: existing directors who already dismissed/finished the checklist only get the hub prompt, not the new step.

**Phase 3 SHIPPED to staging + PUSHED (`8d3373bb`, 2026-08-31):** self-serve inbound email ingestion (Outlook). New agent page `app/(account)/agent/account/connections/page.tsx` + `components/account/AccountConnectionsCard.tsx` (light chrome, consent tick gating connect, reuses status/connect/sync/disconnect APIs). Connect+callback routes now return agency users (director/negotiator) to `/agent/account/connections` instead of the hardcoded superadmin `/command/settings/connections` (was the dead-end). New "Connections" tab in AccountLeftNav. CC readiness gained an Inbound item (derived from OutlookConnection via User.agencyId + recent inbound msg counts). Agent checklist gained "Connect your email inbox" step (hasInboundConnected, dir+neg). Legal: Privacy/Terms v1.1 disclose mailbox reading (`2f5a77c2` + `1e0f4160`).

**DEFERRED by design:** the OutlookConnection sync-state columns migration (lastSyncedAt/status/error) — kept the deploy migration-free for staging testing; readiness works without it. Fast-follow when Ellis is ready.

**GOING LIVE STILL NEEDS (Ellis, external):** Microsoft OAuth env vars on STAGING + a staging redirect URI matching Entra (`.env.example` shows apex `thesalesprogressor.co.uk/...` but app serves at `portal.` — likely needs fixing). Until set, the Connect button shows "not switched on yet". DPA: Ellis says all DPAs done.

**Walkthrough:** log in as `emily@hartwellpartners.co.uk` (Director, pwd in Ellis's manager) on staging → Account > Connections. No seeding needed. tsc clean throughout.

Prior phases (1+2) also pushed to staging in the same arc.

Scope locked with Ellis: track **email sender set + sending domain authenticated (DNS/DKIM/SPF)** only — outbound. Home = the existing `/command/agencies` hub. Goal = **both** a CC visibility view AND an agent-facing self-serve driver.

Key facts found in discovery:
- All signals already exist, no schema change needed: `Agency.quoteSenderEmail`, `VerifiedDomain` (status/dkimValid/spfValid/lastCheckedAt, refreshed nightly by `app/api/cron/check-domains`).
- Reuse `components/command/email-senders/AgencyDomainAuth.tsx` for the domain row (working pill + setup modal). Reuse `components/command/ui/primitives.tsx` and the agent `OnboardingChecklistView` pattern.
- Agent self-serve for sender/domain ALREADY exists at `account/profile` → `SendingAddressesSection`; Phase 2 just nudges agencies there via a new step in the existing `OnboardingChecklist` (progressKey `hasVerifiedSender`).
- **Email INGESTION is out of scope** and is the real blocker if raised later: it's per-USER Outlook/WhatsApp (`OutlookConnection`/`WhatsAppConnection`), NOT per-agency, and has NO agent-facing connect UI — only `/command/settings/connections` (superadmin). Ellis's "so emails ingest" motive is inbound, but he ticked send+DNS only. Open question in the spec asks if he wants inbound as a Phase 3.

Related: [[project_prospects_feature]] (SendGrid Inbound Parse, Prospects-only), [[reference_agency_sender_policy]], [[project_free_agency_launch]].
