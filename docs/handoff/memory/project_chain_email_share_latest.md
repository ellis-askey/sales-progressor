---
name: project_chain_email_share_latest
description: "Chain \"Email the chain\" composer — Share our latest + Full chain email (founder-gated); LIVE PROD"
metadata: 
  node_type: memory
  type: project
  originSessionId: 4ee1519d-d6f7-4c61-b0d6-c20ed6d47340
---

The "Email the chain" composer (opened from the chain drawer / check-ins) gained two insert actions on the Message row, both LIVE ON PROD (pushed 2026-11-10):

- **Share our latest** — a factual progress block for OUR sale. `lib/chain/share-summary.ts` `buildSaleShareSummary(txId)`. Rules (founder-agreed): one furthest beat per conveyancing TRACK (supersession — "Search results received" replaces "Searches ordered"), dates where we have them (survey booked, lender valuation, searches due-back via PM13 expectedDate, enquiries raised). Next-up line reads `resolveDisplayStages`. KEEP OUT: exchange/completion as done, money, ID/AML, survey findings, enquiry content, target/forecast dates. Returns INNER html; callers wrap in `<div data-cem-share>`.
- **Full chain email** — FOUNDER-ONLY, gated on `ellis@thesalesprogressor.co.uk` (allowlist `FULL_CHAIN_EMAIL_ALLOWED` in `app/actions/chain-email.ts`, on both the button flag `canComposeFullChain` and the `composeChainQuestionsEmail` action). Composes the whole body: our Share-our-latest + a line per other chain sale. Reads OUR nine check-in ticks (`listCheckInsForScope`) and either asks the holding agent 1-2 questions (if on the email) or reports what we've noted (if not). Question logic `lib/chain/chain-questions.ts`: prerequisite-gated track model (contracts only after searches back + enquiries satisfied; "all set to exchange" only after contracts out), capped at 2 per property. Intent: Ellis tests on prod, feedback until perfect, THEN open to others (one-line allowlist change).

Also shipped same arc: 9-step ticks only on unclaimed placeholders ([[project_chain_completeness]] area), composer layers above the drawer (z-2000 + mobile vertical hand-off), instant open (prefetch draft + initialSaleHint), Subject/Message sentence-case + "Sale" label dropped. Shared composer `components/compose/ComposeEmailModal.tsx`; `elevated` prop scopes chain-only changes so Hub/survey/Focus callers are untouched.
