---
name: project_welcome_email_sender_bug
description: Outsourced welcome/intro email ignored agency single-sender address; fix LIVE PROD 2026-10-19
metadata: 
  node_type: memory
  type: project
  originSessionId: 92540608-ee6a-4c53-835d-1bad99613ab6
---

Jo Saunders (Key To Completion progression business) complained 2026-10-19 that a buyer (Sam Fatunmbi, 37 Allen Aldridge Grove, Naked. file) got a welcome email from `updates@thesalesprogressor.co.uk` even though Naked. has a verified sender `salesprogression@nakedagents.co.uk` — white-label breach on the FIRST email.

**Root cause:** the outsourced intro/welcome email ([lib/emails/send-outsource-intro.ts](lib/emails/send-outsource-intro.ts)) had its own sender resolver `resolveAgentSenderAddress` that only recognised full SendGrid **domain authentication** (VerifiedDomain row). It never read `Agency.quoteSenderEmail`/`quoteSenderVerified` (the **single-sender** setup most agencies use), so single-sender agencies fell to the platform fallback. Every LATER milestone email uses the canonical `resolveAgencySenderForTransaction` which DOES honour single-sender, so only the welcome was wrong.

**Fix — LIVE PROD 2026-10-19** (part of a 12-commit staging→master push to c54f1aeb; Vercel prod build ran migrate deploy for 2 additive migrations: shared_ownership_and_housing_association + enquiry_soft_touch; deployment Ready, portal.thesalesprogressor.co.uk aliased). **3 email commits (7b4647e5, 5224a838, c54f1aeb):**
1. `7b4647e5` welcome From: agency verified sender (single-sender OR domain) → verified business → platform fallback.
2. `5224a838` welcome Reply-To: agency single-sender → sp user email → never updates@ (Ellis rule).
3. `c54f1aeb` applied the SAME Reply-To rule to the shared resolver `resolveAgencySenderForTransaction` ([lib/email/agency-sender.ts](lib/email/agency-sender.ts)) so ALL milestone/chase client emails on EXTERNAL files reply to the progressor, not our updates@ inbox. **TSP/legacy files unchanged** (identity.isTsp keeps original `prog` target). Welcome Reply-To also scoped to external only.

Ellis's rule (2026-10-19): client-email Reply-To for EXTERNAL progressors = agency verified single-sender (which on an external file IS the progressor's monitored inbox for that agency) → assigned-progressor email → NEVER updates@thesalesprogressor.co.uk (that's our inbox; they never see it). TSP files keep updates@/ellis@ (correctly ours).

**ESCALATION → per-(company, agency) sender (LIVE PROD 2026-10-19, commit 7d0df716 in push to 61c06c39).** The real root cause: sender was agency-level (Agency.quoteSenderEmail), so on a multi-progressor agency (Knights: Jo/Key To Completion + Annalise/Moves By Wright, both separate ProgressionBusiness rows) BOTH companies' files sent from + replied to the ONE shared address annie@knight-residential.co.uk — "two businesses merged," which Ellis called unacceptable. Fix: added senderEmail/senderVerified/senderVerifiedAt to ProgressionBusinessClient (per company↔agency link). New helper `resolveOutsourcedWhiteLabelSender` (lib/progression/sender.ts): per-link sender(verified) → agency sender ONLY if single progressor → business own verified sender → null. All client paths (agency-sender resolveAgencySenderForTransaction, send-outsource-intro, portal resolveManagingEmail) route through it. None set up → From=updates@ (deliverability), Reply-To/contact=assigned progressor's OWN email. Migration 20261019150000 backfilled single-progressor links from Agency.quoteSender* (3/7 prod links); multi-progressor left null = de-merged. SETUP FLOW (Ellis): the agency gives each company an address on its domain (e.g. annie@knights, jo@knights) OUT OF BAND; the PROGRESSION COMPANY enters it on THEIR TSP Clients-screen for that agency (agency enters nothing). **REMAINING: that Clients-screen input + verification is NOT built** — until then multi-progressor agencies de-merge to updates@/own-email (no merge) but can't set a branded per-agency address.

Tests: [__tests__/emails/outsource-intro-signatory.test.ts](__tests__/emails/outsource-intro-signatory.test.ts) 6/6 pass, tsc clean. NOTE: pre-existing unrelated failure in __tests__/email/send-truthfulness.test.ts (trySendClientEmail, untouched) — not mine.

**Prod blast radius (2026-10-19):** 8 of 9 single-sender agencies affected (~210 welcome emails already sent from platform address): Naked. 66, Akeman 58, Knights 25, Meldone 20, Oplah 15, VIA 15, Fearn Malone 8, Matt Vann 3.

**Separate LATENT issue found, NOT fixed:** on a 2+-progressor agency (e.g. Knights), the portal "Email your progressor" button + saved vCard resolve to the assigned progressor's raw email when their business has no verified white-label sender — `resolveManagingEmail` in [lib/services/portal.ts](lib/services/portal.ts) falls through to `personEmail`. KtC has senderVerified=false so Knights buyers would see `jo@keytocompletion.co.uk`. Set aside pending Jo's call. See [[project_single_sender_mailbox_path]], [[reference_agency_sender_policy]], [[project_multi_progressor]].
