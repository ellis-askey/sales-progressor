---
name: ""
metadata: 
  node_type: memory
  originSessionId: c314b154-6145-494e-bf64-bb734bec9098
---

Feature from Ellis's rolling notes: after using the chase drawer, offer to update the OTHER side of the deal, generated from the chase just sent (who/what) so it "matches in and is true". Plan approved 2026-09-18. PROGRESS (local, unpushed, awaiting Ellis test): steps 1, 3, names-enrichment, 2a, 2b ALL DONE. Also added: exchange-language gate [[lib/chase/exchange-stage.ts]] (no "toward exchange" before enquiries-satisfied; applied to generate-chase + chase-followup + draft-update) and "we're the agent not the solicitor / no 'back to us'" prompt rule. 2b voice-learning: SEPARATE update profile (lib/chase/update-voice-profile.ts), migration 20260918170000 (idempotent ADD COLUMN IF NOT EXISTS) APPLIED TO STAGING via pooler ($executeRawUnsafe; direct conn IPv6-unreachable locally) — PROD migration will run on Vercel deploy (migrate deploy, no-op+record). Step 4 install banner DONE (PortalOnboardingToasts variant A_UPD, fires on fresh update this visit, wording A, chains install->push). Plus: merged the two divergent "agent posts a client update" emails into ONE branded template (lib/emails/client-update-email.ts) used by comms.ts + portal-messages.ts + email catalogue; old unbranded blue email GONE.

SHIPPED 2026-09-18: commit c786dcd2 (20 files), pushed to staging AND master (production) as a clean fast-forward (origin/master was fully contained in staging; only 2 commits to prod). Prod migration 20260918170000 applies on the Vercel master deploy via migrate deploy (idempotent) — VERIFY VERCEL GREEN. Staging already had columns (applied via pooler). NOTE: local prisma engine regen still needs dev-server restart (Windows lock).

**SOURCE OF TRUTH = docs/active/keep-other-side-posted/00-spec.md** (read that first; the summary below is a pointer).

**Agreed operating model (all points below confirmed by Ellis 2026-09-18):**
- **TWO follow-ups after a chase, not one** ("who's now in the dark that shouldn't be?"). The chase drawer's "Sent ✓" state shows up to two independent pre-written offers (send/edit/ignore each):
  - **Update A — same-side client**, shown ONLY when the chased recipient wasn't that client AND the same-side client wasn't CC'd on the send (else they already know). "We've chased your solicitor about X for you."
  - **Update B — opposite-side client** (the "other side" reassurance). Opposite side is never on the original chase, so always offered when an opposite-side client exists.
- **Opposite side = opposite the RECIPIENT's side.** Chase anything seller-side → update BUYER; chase anything buyer-side → update SELLER. Same rule for solicitor/client/broker. CONFIRMED correct.
- **What it is:** a reassurance UPDATE, not a chase. Names the step, stays neutral, never airs the other side's business/delays. MUST reuse the drawer's existing per-step/action-holder context (deriveChaseAsk + milestone-glossary) so it's ACCURATE about who does what — e.g. the SELLER completes/returns property forms, NOT their solicitor. (Ellis flagged my first example as wrong on exactly this.)
- **Generation timing:** the follow-up(s) are written AT SEND, from the FINAL SENT message (so agent edits/extra asks are included), NOT alongside the initial chase Generate. Kick off generation the instant Send is hit so drafts are ready by the time the "Sent ✓" step renders.
- **Chase all (IN SCOPE, not deferred):** one follow-up per gap, summarising ALL bundled steps in one note. Waiting side still = opposite the chased recipient.
- **Trigger (agent):** gentle opt-in; ignore = done, never nags.
- **Delivery:** FEED ALWAYS + ONE ALERT. Always posts to portal Updates feed (the record); plus exactly one alert — push if the client has a live push subscription, else email. Never both. (Today [[project_auto_emails_overhaul]]/portal-messages does push AND email; must tighten to one. Route on live PortalPushSubscription, not just pwaInstalledAt.)
- **Install banner (client):** reuse existing PortalOnboardingToasts PromptCard; new trigger = right AFTER a not-yet-installed client reads a fresh update; wording A ("Want a heads-up the moment there's news?" / "Keep me posted"). Approved via artifact.
- **Sister change:** upgrade "Draft for everyone" (DraftForEveryonePanel + /api/ai/draft-update) to generate a BUYER version AND a SELLER version, not one shared message. Same per-side engine as the after-chase draft.

**Build order (each one concern, staging first):** 1) delivery rule "feed always, one alert"; 2) after-chase nudge + auto-draft aimed at waiting side; 3) per-side Draft-for-everyone; 4) install-banner retime+wording A.

**Key existing plumbing (mostly built already):** ChaseDrawer [components/chase/ChaseDrawer.tsx]; generate-chase context [app/api/ai/generate-chase/route.ts]; sides via [lib/services/chase-recipients.ts] (vendor/purchaser; solicitors are side-tagged FKs, not Contacts); the auto passive "other side" note already exists via postChaseEcho [lib/services/chase-echo.ts]; Draft-for-everyone [components/activity/DraftForEveryonePanel.tsx] + [app/actions/draft-update.ts] + [app/api/ai/draft-update/route.ts]; delivery [lib/services/portal-messages.ts] sendProgressorPortalReply (posts + pushToContact + optional email); push [lib/services/push.ts] pushToContact; Contact.portalToken + Contact.pwaInstalledAt + PortalPushSubscription model; PortalOnboardingToasts [components/portal/PortalOnboardingToasts.tsx] (install→push variants A1-A3/B1-B2). Portal tokens in [components/portal/portal-ui.tsx] (coral #FF6B4A).

Artifact (approved polish + wording A): https://claude.ai/code/artifact/56b453ab-47fa-4909-9b70-3d9ece0b4cc4
