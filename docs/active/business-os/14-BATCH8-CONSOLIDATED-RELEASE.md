# 14 — Batch 8: lifecycle features + consolidated production release (2026-12-14)

Authorisation: "Batch 7 Acceptance, Batch 8 Implementation and Consolidated
Production Release" (founder, 2026-12-14). Operating-model change: no routine
founder staging reviews; production release authorised end-to-end subject to
§12 safeguards; the founder's first comprehensive review happens in production.
Deferred by instruction: full weekly accountability (A), financial
intelligence (B), final whole-system acceptance (C) — preserved as explicit
follow-on projects; the Business OS project is NOT complete at this release.

## §4 — Remaining support verification

- **§4.3 Feedback coherence:** the floating feedback widget's "Ask a question"
  now routes to the Support messenger ("Message us" — the conversation path);
  the issue/suggestion forms stay (their value is the attached screenshot of
  the current screen). The widget, its records and its route are otherwise
  untouched; everyone who sees the widget has Support access (gating verified).
- **§4.4 Push:** `vercel env ls` confirms ALL FOUR VAPID variables
  (VAPID_PUBLIC_KEY/PRIVATE_KEY/SUBJECT + NEXT_PUBLIC_VAPID_PUBLIC_KEY) exist
  in BOTH production and preview — no key generation, no copying, no founder
  configuration needed; production support push is live-capable at deploy.
  Physical iPhone verification happens during the founder's production review.
- **§4.1 live AI / §4.2 attachments:** performed against the deployed staging
  candidate — results in §V.

## §5 (8B) — Administrative customer account creation (implemented)

Superadmin creates an agency or progression-business account from the prospect
drawer (prefilled, attributed) or the Agencies header. Reuses the SHIPPED
creators (`createDirectorWithAgency` / `createProgressionBusinessWithOwner` —
holder created with `password = null`, never plaintext) and the SHIPPED
`VerificationToken` + `/reset-password` set-own-password machinery
(`mintClientSetupLink`, 7-day expiry; reissue mints a new token and kills the
old link), carried by the existing `buildAgencyInvitation` email (new redacted
`customer_account_setup` log kind). Material Law-6 finding: DirectorInvitation
is NOT a pre-provisioning mechanism (its acceptance path creates the user and
short-circuits when agencyId is already set — it would brick activation); the
VerificationToken flow is the codebase's real provisioned-account path and is
what the documented bulk onboarding used. Lifecycle derives from real rows:
provisioned → invitation pending → invitation expired → activated → operational
(first transaction); creation writes NOTHING to billing and never implies
activation or revenue. Duplicate org names: identical = hard refusal (shipped
guard); similar = explicit confirm. Every action audited
(`command.customer_account.*`). ZERO schema change. 24 unit tests + a full-
journey e2e incl. real activation through `/reset-password` and the new
director landing in their workspace.

## §6 (8C) — Customer onboarding, health and retention (implemented)

Both customer workspaces (agency + business, Overview tab) carry a "Customer
health" card derived entirely from authoritative existing records — no new
tables, NO numeric score. Onboarding matrix encodes mandatory vs optional per
account type (optional never counts against an account; the sign-in proxy is
labelled: DirectorInvitation.acceptedAt where real, else latest-login with an
explicit proxy note). Seven explainable states with precedence
(commercial_attention → technical_attention → retention_risk →
needs_onboarding → reduced_engagement → insufficient_data → healthy), each
backed by evidenced reason sentences. Founder rules honoured structurally: a
quiet agency with zero live sales needs a prior-activity baseline before
"reduced engagement" (else honest insufficient_data); fresh accounts (<14d)
can never read as retention risk. Daily Operations gained one bounded
"Customers needing attention" count. `prepareRetentionDraftAction` prepares a
VOICE-compliant check-in draft via the injected-generator seam for the founder
to review and copy — never sent automatically (cap
`CUSTOMER_DRAFT_DAILY_CAP`, default 20; in-memory per instance — zero-schema
trade-off, documented). 31 unit tests + e2e (healthy vs needs-onboarding
derivations, businesses page included).

## §7 (8D) — Persistent operational exception management (implemented)

The exceptions feed is now a persistent ledger: every stable collector id
upserts into `OperationalExceptionRecord` with append-only
`OperationalExceptionEvent` history, reconciled every 5 minutes by
`/api/cron/exceptions-reconcile` (CRON_SECRET + runJob; page renders never
write — statically enforced). Lifecycle open → acknowledged → investigating →
recovered → resolved → reopened: source-derived recovery is never resolution;
resolving requires an operator note; acknowledging never resolves; a resolved
problem that RECURS reopens a new cycle (reopenCount++) with the prior cycle
preserved — resolution never suppresses recurrence; unreadable sources never
recover records by silence. Internal actions never mutate Sentry/Better Stack
(statics); support-conversation resolution never touches these tables.
Monitoring renders from the records (ack/investigate/note/resolve controls,
required-note resolve dialog, collapsed recovered/resolved history, per-record
copy-diagnostics JSON with Sentry shortId/permalink/culprit + cron jobName/
error + uptime monitor/incident refs) — Claude Code can investigate from DB
rows without copy-paste. Migration `20261214110000_operational_exceptions`
(additive). Migration-resilient until applied. 21 unit tests + e2e incl. the
resolution-then-recurrence reopen.

## §8 (8E) — Outreach Outlook connection workflow (implemented)

Growth → Inbox now carries a connection card with Connect/Reconnect/Disconnect
and a manual read-only "Run first sync" (sync ingests folders only — proven to
send nothing). The flow: superadmin-gated `connect-outreach` route → Microsoft
consent with the dedicated scope set (offline_access, User.Read,
Mail.ReadWrite.Shared, Mail.Send.Shared) → `purpose:"outreach"` signed into
the OAuth state (one redirect URI; the existing callback branches) → the
callback VALIDATES GRANTED SCOPES: missing `.Shared` consent stores the row
unusable with the honest Entra next-action; sufficient → healthy. Single
outreach row upserted in place (ledger FKs preserved; cursors reset on
credential change); filing connections untouched both ways; token refresh uses
the outreach scope set; no fallback to /me, another mailbox, or SendGrid
(statics). Seven honest statuses each with the exact next action. Both sending
switches restated on the card and default OFF. **Entra recommendation: Option
A — extend the existing app registration** (one credential at this scale; the
real boundary is the member's mailbox rights via Graph, not the registration
split; Option B = separate registration stays a pure config switch via
`OUTREACH_MS_CLIENT_ID/SECRET` if outreach ever runs under a non-founder
credential). Same-tenant ≠ provider-level isolation — stays recorded. Known
edge surfaced: a member account already connected for FILING cannot also hold
the outreach row (schema unique) — refused honestly; needs a founder decision
only if the same account must serve both. 28 unit tests + e2e (status card
states via seeded rows). Live Microsoft behaviour verifies at activation
(runbook Phases A–D, Option-A steps in ELLIS_MANUAL_TODO).

## §12 — Consolidated release engineering

Decision (§3 latitude): the 7C staging release was NOT deployed separately —
the verified 7C content is incorporated into one consolidated Batch 8
candidate (single staging deploy, single verification pass; fewer duplicate
deployments). Candidate worktree: `bos-7c` fast-forwarded to
`origin/staging@b6d68c61` (incoming commits were MCP-only and disjoint —
notably the MCP arc renamed its colliding migration to
`20261213160000_billing_adjustment_request`, resolving the Batch-6-noted
same-timestamp coexistence on their side). Candidate schema = staging schema +
BOS hunks (+138/−0): MCP billing block intact, zero enquiry claim-markers, all
BOS models present (verified by grep). Mixed files reconstructed as before
(harness script = staging + the two BOS env blocks; founder TODO minus the
Enquiries arc's section). New migrations in this candidate:
`20261213190000_support_messenger_m3`, `20261213200000_growth_inbox_replies`,
`20261213230000_support_messenger_m4`, `20261214110000_operational_exceptions`
— all additive, audited line-by-line at staging application time.

Release sequence (as executed; evidence in §V): consolidated candidate
verification (tsc/build/full jest/full browser suite) → scoped commits → push
staging → controlled verbatim-SQL staging migrations + bookkeeping → alias →
staging verification (deployed SHA, unauthenticated battery, SYNTHETIC
authenticated verification via a dedicated staging test account created for
this purpose, §4.1 live AI, §4.2 attachments) → fresh production migration
inspection → production worktree from master (cherry-pick per the repo's
master conventions; MCP + Enquiries excluded) → full re-verification on the
production candidate → `prisma migrate deploy` (guarded) → promotion → post-
deploy verification incl. live Sentry/Better Stack reads where credentials
permit.

## §V — Verification + release evidence (appended at close)
