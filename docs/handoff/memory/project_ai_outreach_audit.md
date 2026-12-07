---
name: project_ai_outreach_audit
description: "Full AI Outreach audit 2026-09-27 — UX + deliverability + compliance gaps, phased fix plan; Phase 1 in progress"
metadata: 
  node_type: memory
  type: project
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

Full end-to-end audit of the Command Centre **AI Outreach** cold-email engine, done 2026-09-27, grounded in code. Founder wants it turned from an analyst A/B-experiment console into a linear "generate → review emails → find a small list → preview the list → publish" campaign flow, AND made safe/lawful for cold sending from a fresh throwaway domain (`salesprogressorapp.co.uk`).

**Core diagnosis:** engine built as pool-wide A/B experiment console; founder wants a simple campaign tool. Also: cannot legally/safely send a single live cold email today.

**Key code facts (verify before trusting — may drift):**
- Launch audience = `all_eligible`; `resolveEligibility` in [lib/outreach/launch.ts](lib/outreach/launch.ts) scans EVERY prospect. Find-agents just tops up the pool; Launch is NOT scoped to the found batch → the "actual 322" bug.
- No opt-out of ANY kind: no unsubscribe link, no List-Unsubscribe header, no `prospect:` branch in [app/api/unsubscribe/route.ts](app/api/unsubscribe/route.ts), no reply-based opt-out. `Prospect.optedOutAt` guarded everywhere but NEVER written by live code — only bounces suppress. UK PECR/GDPR needs identity + opt-out. This is a hard blocker.
- Spam-complaint (`spamreport`) events ignored + not enabled in SendGrid; [lib/email/sendgrid-webhook.ts](lib/email/sendgrid-webhook.ts) returns null.
- No email verification anywhere — AI-GUESSED `firstname@domain` emails ([lib/prospects/research.ts](lib/prospects/research.ts) allows inferred, self-labelled needs_check) go straight out → bounce risk. No verified/guessed boolean in schema (only soft JSON `research.state`).
- Flat 50/day cap ([lib/outreach/send-limits.ts](lib/outreach/send-limits.ts)), no warming ramp, no jitter (tight send loop). Shared SendGrid tracking domain, no branded link domain, no DMARC documented. From/signature domain mismatch (@salesprogressorapp.co.uk vs @thesalesprogressor.co.uk).
- GOOD parts: bounces suppress+halt flows; send-time suppression re-check per step ([lib/outreach/experiment-send.ts](lib/outreach/experiment-send.ts)); idempotent unique dedupe key, never-retry-uncertain → no double-send; business-hours gating.
- Outreach transport = `sendProspectOutreach` in [lib/prospects/send.ts](lib/prospects/send.ts) (used by both experiment + manual send paths).

**Phased fix plan (founder approved):**
- **Phase 1 (blockers)** — SHIPPED staging (commit 8225cbd7), NOT pushed to prod, 2026-09-27: (1) opt-out footer + List-Unsubscribe/one-click header + `/api/unsubscribe` prospect branch (GET+POST) + reply-based opt-out; (2) spamreport handling → suppress+halt (needs SendGrid dashboard event enabled — see ELLIS_MANUAL_TODO); (3) email verification `lib/prospects/email-verify.ts` (syntax + DNS MX/A) gating both experiment + manual send. Paid mailbox verifier is a seam for later.
- **Phase 2 (flow)** — SHIPPED staging (commits 51375352 + 5a752f19), NOT pushed, 2026-09-27. Decisions: **always A/B split** + **cautious ramp 8→15→22→30/day**. Built: `launchExperimentToProspects` (publish to explicit reviewed batch, not all-eligible — fixes 322 bug; launch refactored into launchGate + commitLaunchAndSend + resolveEligibilityForIds); FindAgentsPanel now reveals rows (agency·person·position·email·verified/guessed/bad-domain) with keep-drop + Publish; whole-list Launch demoted to Advanced; **NEW recurring cron `/api/cron/outreach-send`** (every 20m business hours) — processExperimentSends previously only ran at launch so follow-ups/over-cap never sent; warmupDailyCap ramp by domain sending age + CRON_PER_RUN_CAP=5 jitter.
- **Phase 3 (hardening, NOT started)** — branded tracking domain, fix from/signature domain mismatch (@salesprogressorapp vs @thesalesprogressor), soft-bounce type check, DMARC, email-based dedup incl. archived, paid mailbox verifier.
- Phases 1+2 + inline-edit (updateFoundProspectAction — edit contact name/email on review rows, human-entered email badged verified) PUSHED TO PROD 2026-09-27 (staging+master @ 72b4c660). Test cold email sent real to ellisaskey@googlemail.com from ellis@salesprogressorapp.co.uk (SendGrid 202), identical render.
- **PROD GAP:** `AI_OUTREACH_FROM_EMAIL`/`AI_OUTREACH_FROM_NAME` NOT in local .env — the AI campaign engine (aiOutreachSender) HARD-blocks publish if AI_OUTREACH_FROM_EMAIL unset. Must be set in Vercel prod or Publish fails. Manual (Part B done by Ellis): SendGrid spamreport event enabled. Still confirm AI_OUTREACH_FROM_EMAIL in Vercel; SendGrid domain auth + Inbound Parse are dashboard-only (can't verify from code). EMAIL_SANDBOX_MODE=true locally (prod likely false).
- Later ships, ALL PUSHED TO PROD by 2026-09-27 (staging+master @ 40dc9fc0): founder-introduction opener BANNED in cold emails (voice-guide §2+§11, VOICE_RULES, reviewer check, cold_intro template all reversed — never open "I'm Ellis, I started/founded/run TSP"); EmailSequence projected send dates roll off weekends; **Sends results-lab tab** ([lib/outreach/sends.ts], [components/command/ai-outreach/SendsList.tsx]) — every queued+sent outreach email with status/timing/deliverability, scope switch (all vs campaigns) + status + campaign FilterSelect dropdowns, click row → animate-up popup rendering the email exactly as sent (faithful HTML via previewProspectOutreachHtml in a scriptless iframe); **found-agents persistence** — batch ids in localStorage keyed by experiment (getBatchesProspectsAction) so leaving/returning rebuilds the review list.
- Critiques (3, from prod CritiqueNote 2026-09-27, all re AI outreach): warm-up is a GLOBAL shared daily cap not per-campaign; first-name greeting uses extractFirstName (middle names ignored — no need to remove); removing an email keeps the prospect (no email); "when do they send" = weekdays 8-19 London only. 3 critiques NOT yet marked resolved in DB.

Related: [[project_prospect_flow_and_domain]], [[project_prospects_feature]], [[reference_agency_sender_policy]], [[reference_live_email_copy]]. Founder will cross-check report with ChatGPT.
