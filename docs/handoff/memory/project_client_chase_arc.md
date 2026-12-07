---
name: client-chase-arc
description: "Client-chase arc (automated client chasing) — current sub-arc state, open Sub-arc B question carried from A1"
metadata: 
  node_type: memory
  type: project
  originSessionId: a39cc853-c371-48ac-a532-b5fc51552d53
---

Two-half arc per docs/active/client-chase-discovery.md. **Sub-arc A** is invisible plumbing; **Sub-arc B** ships actual chase emails to clients.

## Sub-arc A status (foundation)

- **A1 confirmation-path unification — APPROVED, on staging at commit `1064df1`.** Latent-bug fix included: `confirmedByPortal` now written on every milestone upsert (was only set on portal confirms; agent re-confirms left it stale). Bilateral counterpart writes (VM19↔PM26, VM20↔PM27) now fire on portal-driven exchange/completion confirms — was previously asymmetric.
- A2 (Contact.unsubscribedAt schema + helper) — building next.
- A3 (Contact-aware unsubscribe HMAC + endpoint), A4 (fail-soft helper with the locked fallback-reason strings — see [[client-chase-discovery]]), A5 (extend OutboundEmailQueue for Contact recipients), A6 (chaseable-milestone allowlist) — queued.

**Why:** Each sub-arc-A commit changes infrastructure but not user-visible behaviour (except A1's latent-bug fix, which is verified safe).

**How to apply:** Walk each commit on staging before the next; hard gate before any planning of Sub-arc B.

## Final prod-promote runbook (when both sub-arcs are walked)

**Six+ migrations** apply on the next `vercel --prod` after Sub-arc A and Sub-arc B are walked end-to-end. **Not a casual deploy** — the user wants a staged runbook before we promote, not a one-line `vercel --prod`.

Migration order (lexical, applied by `vercel-db-deploy.mjs` automatically):

1. `20260522120000_add_notification_table` (parallel bell workstream) — pure additive
2. `20260522170000_add_contact_unsubscribed_at` (A2) — pure additive nullable column
3. `20260522190000_add_chase_task_fallback_kind` (A4) — pure additive nullable column
4. `20260522210000_outbound_queue_contact_recipient` (A5) — **NON-additive: drops NOT NULL + adds CHECK + partial unique. THE ONE TO WATCH.**
5. (B2) `add_client_chase_state` — pure additive new table
6. (B2) `add_milestone_completion_expected_date` — pure additive nullable column

**Why:** Each migration was applied to staging incrementally and pre-validated against the data state at the time. Production sees them all at once. A5 is the only one that could fail if pre-conditions changed (e.g. someone wrote a NULL `recipientUserId` row directly).

**How to apply (when we get there, NOT now):**
1. Re-run A5's pre-check query against production via Supabase SQL editor — Q2 (`recipientUserId IS NULL` count) MUST = 0.
2. Re-run B2's pre-check query against production — confirm `ClientChaseState` and `MilestoneCompletion.expectedDate` don't already exist.
3. Confirm bell workstream is prod-ready (parallel conversation's responsibility).
4. Deploy to a Vercel preview first (`vercel --yes`) to dry-run the migration sequence against staging-equivalent infrastructure.
5. Only then `vercel --prod`.
6. After promote, verify `CLIENT_CHASE_ENABLED=false` on prod env (Sub-arc B's cron stays inert until manually flipped).
7. Watch Vercel logs for migration application order. Confirm migration #4 (A5) completes cleanly.

## Sub-arc B post-arc follow-ups

- **RemindersSection.tsx chip text per FallbackKind** — B3 expanded `AgentRemindersList.tsx`'s chip with per-kind text but skipped `RemindersSection.tsx` because the parallel conversation had auto-animate refactor in-flight there. After that lands, copy the chip text mapping over. Until then `RemindersSection.tsx` renders generic "Client opted out — manual" for ALL fallback kinds. Safe because Sub-arc B's cron is flag-gated OFF — no fallback chips render in prod until launch. See [[client-chase-discovery]] post-arc follow-ups section.

## Open Sub-arc B planning agenda

**Question raised at A1 sign-off (do NOT act on in A):** A1 makes a client portal-confirm of exchange or completion fire the FULL cascade (bilateral counterpart + chain-mate notifications + retention etc.). That is the correct cascade for any exchange/completion event regardless of who triggered it. But our "exchange/completion is agent-only" rule today is only an *auto-chase* exclusion — the portal still allows clients to navigate unprompted and confirm VM18/PM25/VM19/PM26/VM20/PM27 themselves. After A1 the blast radius of such a self-confirm is larger than before.

Decide in Sub-arc B planning: add a portal-side guard (in `portalCompleteMilestone` or its action wrapper) that hard-blocks client self-confirmation of the six bilateral milestone codes — so "agent-only" is a real block, not just a chase exclusion. The chase eligibility list from A6 already excludes those codes from being emailed; the question is whether the portal UI/server should ALSO refuse if a client tries anyway.

**Why:** A1 made the consequences of a mistaken client exchange-confirm bigger. Worth a deliberate decision rather than an inherited default.

**How to apply:** Raise this at the start of Sub-arc B planning, document the chosen position in the B plan post.

## Reference

- Discovery doc: [[client-chase-discovery]] — full ground-truth map of confirmation path, reminder/chase machinery, client-facing infrastructure.
- A1 trace harness lives at `scripts/trace-confirm-writes.ts` + `tsconfig.scripts.json`. Re-runnable against any future commit touching the confirmation path.
