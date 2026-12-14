# 12 — Batch 6: staging release, Support M3, Growth inbox replies, Daily Operations (2026-12-13)

Authorisation: "Batch 5 Acceptance and Batch 6 Authorisation" (founder,
2026-12-13). Batch 5 formally accepted as locally implemented and verified;
external verification and production acceptance remain outstanding. Boundary:
staging only — no production deployment, no master promotion, no production DB
writes, no live Outlook connection, no tenant changes, no real sends, no real
customer notifications, no policy changes.

---

## §1 — Batch 5 acceptance

Recorded in doc 00 decision history and the register change log. Outstanding
from Batch 5 (unchanged): live Sentry/Better Stack production reads observed in
situ; physical-device M2 push; Sent Items reconciliation (doc 11 Phase D);
privacy/transparency items (re-scoped this batch — §7 below); production
release approval.

## §2 — Independent release architecture (the reconciliation)

**Finding: the Business OS releases fully independently. No genuine dependency
on the Enquiries migration exists.**

- Git topology: the BOS working changes sat on `review/future-glass-enquiries-reminders`;
  only two commits distinguish that branch from the staging merge-base, both
  Future-Glass-owned (`bb0ead25` input borders, `f5ea0f4c` reminders cutover).
  `origin/staging` (base `1b8b3d61`) additionally carries ~30 MCP Phase-4
  commits — staging is the shared deploy channel, so the candidate builds ON
  TOP of `origin/staging` (anything else would clobber the MCP arc's staging
  deployment).
- Per-file audit: of all BOS-modified files, **only `prisma/schema.prisma`
  differed** between `origin/staging` and the branch base. Two further files
  carried foreign content in the working tree: `scripts/e2e-isolated.mjs`
  (one enquiries-audit env line — file EXCLUDED from the candidate) and
  `docs/active/ELLIS_MANUAL_TODO.md` (the Enquiries claim-marker section —
  section removed from the candidate copy; untouched in the main tree).
- The enquiry claim-marker migration `20261213141500_enquiry_claim_markers`:
  contents = two nullable columns (`EnquiryTracker.chaseClaimedAt`,
  `EnquiryRaiseChase.nudgeClaimedAt`), purely additive, no backfill, verified
  by its own workstream on a disposable baseline. It has NO operational side
  effects until Enquiries code ships, and production code is compatible either
  way. **But its owner's documented plan ships it "with the Enquiries cutover
  commit… so unrelated workstreams/migrations never ride along"** — including
  it in the BOS release would contradict the owning workstream's own release
  design. It is therefore EXCLUDED, which is also the technically cleanest
  outcome: the candidate schema is `origin/staging`'s schema + the BOS hunks
  only (the claim-marker fields never enter the candidate, so schema and
  migrations are consistent by construction).
- Candidate schema construction evidence: the BOS schema patch (2 hunks —
  OutlookConnection/outreach/research block + Support block) applied onto
  staging's schema cleanly: **+239 insertions, 0 deletions**; grep-verified:
  `BillingAdjustmentRequest` (MCP, staging's) present, all four BOS model
  groups present, `chaseClaimedAt|nudgeClaimedAt` count 0.
- Same-timestamp note: staging already contains the MCP migration
  `20261213170000_billing_adjustment_request`, which shares its timestamp
  prefix with BOS `20261213170000_support_messenger_m1`. Prisma identifies
  migrations by the full directory name, so there is no collision; recorded
  for awareness.
- Excluded entirely: Future Glass changes (committed and uncommitted),
  Enquiries cutover functionality/config, concurrent MCP development (already
  on staging via its own workstream — not re-released by us), Analytics/dev
  prototypes (`app/dev/**`), temp verification artefacts
  (`tsconfig.batch5-verify.json`, `batch5-next-refs.d.ts`, `.next-verify/`),
  env files and secrets (never staged).

## §3 — Batch 6A: candidate, schema application, deployment

### §3.2 Retry-safety hardening (pre-freeze)

The founder challenged Batch 5's claim that "still in Drafts after the
reconciliation window" proves non-sending. Upheld: Microsoft documents message
submission and Sent Items availability as asynchronous (immutable-id and
send-mail guidance), so a delayed send can complete after any fixed window;
separately, a 404 on the immutable id can follow deletion of an already-sent
item. **Correction applied before freezing:** `reconcileUncertainSends` no
longer auto-resolves ANYTHING to a retryable state. The only automatic
resolution is positive evidence of sending (message found and `isDraft:false`
→ accepted). Still-a-draft-past-window, 404-past-window, and no-provider-id
all PARK: `UNRESOLVABLE:` marker (written once), state stays `uncertain`,
reconciliation identity preserved, allowance slot held (conservative
accounting), re-dispatch blocked, surfaced in Growth → Inbox. The only route
to another attempt is `resolveUncertainSend` — a superadmin action requiring a
written note of the mailbox evidence, with "confirmed never sent" spelling out
the duplicate-email consequence in the UI (`UncertainResolutionControls`).
`confirmed_sent` mirrors the engine success path (step sent + sequence
advance); `confirmed_not_sent` releases the slot and re-exposes the step to
the normal, fully-gated claim. Tests: suite updated + extended (29/29 across
the two dispatch suites).

Allowance invariants re-verified (unchanged, evidence Batch 5 int suite +
code): mailbox-confirmed messages are `accepted` rows and keep counting;
counting is per-mailbox-day on `startOfLondonDay`; initial + follow-up steps
share the pool (no step filter); campaigns share the pool (proven across two
experiments); research contacts enter the pipeline only via confirmed outreach
or explicit manual promotion (int + e2e proven).

### Candidate

- Worktree: `c:\Users\ellis\Downloads\Sales Prog App\bos-6a`, branch
  `release/business-os-6a`, base `origin/staging` @ `1b8b3d61`.
- Contents: 81 working-tree entries, every one Business OS (explicit file list
  in `scratchpad copy script` + this doc's §2 rules; 66 files + 13 whole new
  directories + reconstructed schema + reconstructed ELLIS_MANUAL_TODO).
- Verification + exact commit ids: §V below.

### Staging schema application (design)

Staging DB (`etidawkbqctarmsdjoxp`, pooler-verified) state before: none of the
BOS tables/columns exist; `_prisma_migrations` is historical only (239 rows,
newest 2026-11-12) while newer MCP objects (e.g. `BillingAdjustmentRequest`)
exist WITHOUT migration rows — staging recently received schema via `db push`.
Consequence: `prisma migrate deploy` is NOT viable on staging (it would replay
already-applied changes and fail). Controlled application instead: execute the
four reviewed BOS migration SQL files VERBATIM (`prisma db execute --file`,
one by one, in timestamp order), then `prisma migrate resolve --applied` for
each so staging bookkeeping records them truthfully. All four files are
additive-only (CREATE TABLE / ADD COLUMN nullable or defaulted / CREATE INDEX /
ADD CONSTRAINT on new tables) — re-verified line-by-line before execution; no
DROP/ALTER-TYPE/data-touching statements. Unrelated staging data untouched;
recovery = the new objects can be dropped without affecting anything existing
(inverse-DDL rollback recorded in §V).

## §4 / §5 / §6 — local workstreams (M3, inbox replies, Daily Ops)

Implemented locally in the MAIN tree AFTER the candidate freeze (release and
feature development kept distinct per §10 of the authorisation). NOT part of
the staging candidate.

### §4 Support M3 — AI-prepared replies (implemented, LOCAL ONLY)

Code complete; migration `20261213190000_support_messenger_m3` (one additive
`SupportDraft` table, unique per conversation) NOT applied to any shared
database. `lib/services/support/drafts.ts` prepares a suggested reply so it is
already waiting when a conversation opens (the Batch 4 founder clarification):
the superadmin fetch/poll action calls `prepareSupportDraftIfDue`
awaited-with-catch — debounced (`SUPPORT_DRAFT_DEBOUNCE_SECONDS`, default 90s,
configurable; one draft per message burst), re-using a fresh ready draft on
every poll, with an atomic updateMany claim (abandoned-claim recovery after
3 min) so concurrent workers never double-generate, and a Europe/London daily
cap (`SUPPORT_DRAFT_DAILY_CAP`, default 100) reported honestly as a failed
state. Skip-while-viewing was deliberately NOT implemented (founder: never be
left without a draft). Context assembly is structurally tenant-scoped: the org
derives from the conversation row only — no function accepts org ids; the
system prompt declares customer content untrusted data (additionally delimited
as UNTRUSTED in the user content), forbids cross-tenant/system disclosure, and
requires a clarifying question over invented account facts. New customer
messages and TSP replies invalidate the draft (a guarded publish means a
mid-generation invalidation always wins); drafts never auto-send — "Use draft"
only copies into the composer; manual messaging is untouched and independent.
Generator = typed seam over the house anthropic client; absent key → honest
"AI drafting not configured". Verified: 22 new DB-free tests + M1/M2 suites
(63 green), tsc clean, SupportDraft delegate confirmed. Outstanding:
staging-first migration, one live-API conversation, signed-in browser pass.
Noted deviation: the design doc's older "on demand (never automatic)" line is
superseded by the Batch 4 clarification (surfaced, not silently reconciled).

### §5 Growth inbox response workflow (implemented, LOCAL ONLY, mocked Graph)

Growth → Inbox can now answer interested prospects without opening Outlook:
each outstanding reply opens an inline thread (our sent bodies + inbound
subjects — the ledger stores inbound metadata only, and both UI and AI prompt
say so rather than pretending to have read bodies), prospect/campaign context,
and a composer with an optional AI suggestion (injected generator seam; honest
not-configured fallback; inbound content declared untrusted). Sending requires
explicit approval naming the sending identity
(hello@salesprogressorapp.co.uk) and goes draft-first through Graph
`createReply` on the inbound message's immutable id — Graph itself preserves
conversation threading and the shared-mailbox From. Gates fail closed: a NEW
separate switch `OUTREACH_REPLIES_ENABLED` (default off; proven independent of
`OUTREACH_DISPATCH_ENABLED` in BOTH directions by tests + static source
guards — controlled correspondence testing can never activate campaigns),
mailbox + connection health, suppression (opt-out/bounce never bypassed —
blocked before any claim), and an atomic `respondedAt` claim on the ledger row
(no double replies; reverted only when provably nothing was sent). Ambiguous
sends park as `uncertain` with the engine's `UNCERTAIN_SEND:<draftId>`
convention, so the §3.2-hardened reconciliation and Sent-Items
contacted-stamping cover replies unchanged (test-proven). No SendGrid, no
alternative mailbox (static-asserted). Schema adds
`OutreachMailboxMessage.respondedAt/respondedByEmailId` (migration
`20261213200000_growth_inbox_replies`, additive, unapplied). 20 new tests;
4B/5 suites green; tsc clean. Live Graph reply semantics unverified until
activation. Noted: a mailbox-confirmed reply increments the funnel's
mailbox-confirmed/contacted counts (attempts/accepted/uncertain stay
campaign-only) — flagged for founder preference.

### §6 Daily Operations — thin "Today" panel (implemented, LOCAL ONLY)

A "Daily operations" band renders at the top of the existing
`/command/overview` (`components/command/overview/DailyOpsPanel.tsx` +
`lib/command/daily-ops.ts`) — no new page, no new nav, NO schema change.
Calls: authoritative manual 20/day from `call_logged` ProspectActivity rows;
conversations = spoke/interested/call_back/not_interested (no_answer =
attempt; other excluded from conversations but counted as logged). Outreach:
today's allowance via the engine's own `sendingAgeDays → warmupDailyCap` path
(now exported); completion = mailbox-confirmed Sent-Items count with
provider-accepted shown but labelled; three honest states
(campaigns_off / nothing_due / in_progress); a static test asserts no fixed
100 target exists. Correspondence: replies awaiting response (defensive seam
for older clients), interested (excluding archived), follow-ups due. Support:
the workspace's own `unreadCountFor` + waiting_tsp incl.
reopened-with-customer-last. Health: critical exceptions + failing/overdue
jobs via the Monitoring collectors; not-configured sources surfaced as a muted
note, never as health. Working day = Mon–Fri Europe/London minus the existing
`lib/dates/closed-days.ts` bank-holiday/closure calendar (reason surfaced);
non-working days never show a calls failure state. 21 tests green; tsc clean.
Browser verification not yet performed (recorded). Weekly targets/miss
reasons/carry-forward remain deferred to P6 as instructed.

## §7 — Outreach compliance scope (founder clarification, recorded)

The outreach operation is internal TSP business activity, separate from the
customer-facing software. **Not done and not planned in this batch:** changes
to application terms/policies, customer-facing policy acceptance, registration
changes, marketing-consent screens for software users, compliance dashboards,
TPS/CTPS API integration, customer-facing explanations of acquisition
infrastructure. Doc 10 remains an INTERNAL draft pack: its LIA (§B) and manual
TPS/CTPS procedure (§D) stand; its privacy-policy wording (§C) is now
explicitly parked as "prospect-facing transparency to be considered separately
from the application's customer policies" — **outstanding pre-activation
items:** (1) decide the vehicle for prospect-facing privacy information
(separate notice vs policy section) and (2) review the scope of existing
policy statements, both BEFORE any live outreach. All operational safeguards
retained unchanged (eligibility screening, subscriber-type distinctions,
suppression, opt-outs, existing-customer protection, sender identification,
sending restrictions, provider-suitability notes, manual CTPS screening).

## §8 — Founder Outlook activation procedure (simple version)

The engineering runbook stays doc 11; this is the founder-facing sequence.
Nothing below is executed in this batch.

1. **Entra permissions (~15 min, one-off).** Entra admin centre → App
   registrations → the TSP app → API permissions → Add → Microsoft Graph →
   Delegated → add `Mail.ReadWrite.Shared` and `Mail.Send.Shared` → Grant
   admin consent. Don't remove existing permissions; don't add Application
   permissions; MFA/Conditional Access untouched.
2. **Tell me it's done.** I then build the separate outreach connect flow
   (doc 11 Phase B — small, pre-specified) in a normal authorised batch.
3. **Connect the mailbox (2 min).** Growth → Inbox → "Connect outreach
   mailbox" (will exist after step 2) → sign in as YOUR licensed account (the
   one with Full Access + Send As on hello@salesprogressorapp.co.uk) → consent
   shows exactly the two .Shared scopes.
4. **Config:** I set `OUTREACH_MAILBOX_ADDRESS=hello@salesprogressorapp.co.uk`
   in Vercel. The kill-switches stay OFF.
5. **Negative tests (same day, ~10 min, with me):** we confirm the app refuses
   any other mailbox and a foreign-mailbox Graph call is denied by Microsoft;
   cron tick shows `blocked: kill_switch_off`.
6. **Controlled first send (your Gmail only):** one synthetic prospect = your
   Gmail; I enable `OUTREACH_DISPATCH_ENABLED` for one supervised cron tick;
   we check, in order: engine accepted → Gmail received (From = hello@, SPF/
   DKIM/DMARC pass, unsubscribe link) → within a sync cycle the message
   appears as "Mailbox-confirmed" in Growth → Inbox with the SAME id →
   prospect flips to contacted ONLY then. That is the immutable-id
   reconciliation proof.
7. **Reply + opt-out check:** reply "unsubscribe" from Gmail → next cycle the
   prospect is opted out, flows halted, visible in the inbox.
8. **Switch everything back off:** `OUTREACH_DISPATCH_ENABLED` unset
   immediately; evidence recorded in the register. Live campaigns remain
   separately gated (compliance items §7 + pilot approval).

## §9 — Dot handoff

Final CSV header (exact, one line):

```
agency_name,branch,legal_name,entity_type,website,email,contact_name,contact_role,phone,address,town,postcode,source_name,source_url,research_date,eligibility_evidence,verification_status
```

Synthetic example file for Dot:
[`artifacts/research-template-example.csv`](artifacts/research-template-example.csv)
(5 rows covering quoted commas, a sole-trader PECR exclusion, an unverified
row, and a second-branch identity). Dot can also pull the live template from
Command Centre → Prospects → Research → "Download template". Rules for Dot:
`entity_type` one of ltd|llp|sole_trader|partnership|unknown; only verified
ltd/llp ever becomes eligible; `research_date` ISO yyyy-mm-dd;
`verification_status` verified|unverified; files of any size are accepted (the
importer splits client-side); re-uploads are safe (idempotent). The research
DB itself is NOT imported into production; Dot MCP is not built.

## §11 — Founder manual verification instructions

**A. iPhone Support messenger (after staging deploy; needs VAPID env on
staging first — ELLIS_MANUAL_TODO "Batch 5 — Support M2" items 2–3):**
1. iPhone Safari → https://<staging host>/command/support → sign in
   (superadmin + TOTP as usual).
2. Share → **Add to Home Screen** (required for iOS web push; iOS ≥ 16.4) →
   name it "TSP Support" → Add.
3. Open the home-screen app (it launches standalone, scoped to Support) →
   tap **Enable notifications on this device** → Allow. If it says "Push not
   configured on this environment", the VAPID env vars aren't on staging yet.
4. On a desktop browser, sign in as a SYNTHETIC staging agency director →
   /agent/support → send a test message.
5. iPhone: expect a banner/lock-screen notification ("Support · New message
   from <org>") — note it never contains message text. Tap it → the app opens
   on that conversation.
6. Reply from the phone; confirm the desktop synthetic account sees it.
7. Teardown: Support app → Turn off notifications (or just sign out — sign-out
   unsubscribes the device); delete the test conversation is NOT needed
   (synthetic org).
**B. Sent Items via Graph:** covered by §8 step 6 when you authorise it —
   nothing to do before then.
**C. Database-readiness monitor (after staging verification, when you say
   go):** Better Stack → Monitors → Create → URL
   `https://thesalesprogressor.co.uk/api/healthz?depth=db`, expect 200,
   check every 1–3 min, keep your verified notification settings. (The
   endpoint ships in this candidate; approved in principle — configure only
   when you confirm.)
**D. Sentry MCP:** your interactive Claude Code session is already
   authenticated — keep using it there. This autonomous session has no Sentry
   MCP tools (connector auth is interactive-only), recorded as a
   session-specific blocker, NOT a setup task for you.

## §10 — Workstream isolation record

Release candidate frozen in the worktree BEFORE the three local workstreams
started; M3 / inbox-replies / Daily-Ops changes exist only in the main tree
and cannot enter the candidate. Concurrent Future Glass, MCP and Analytics
work untouched; :3001 untouched; no shared generated artefacts disturbed
beyond the documented Prisma regeneration hazard (client regenerated
defensively after each clobber event; schema file never altered by us beyond
BOS additions).

---

## §V — Verification evidence (Batch 6, 2026-12-13)

### Candidate verification (worktree `bos-6a`, branch `release/business-os-6a`)

- Initially frozen at 7 commits on `origin/staging@1b8b3d61`; tip `0df8440c`.
  Staging then advanced by 4 MCP-only commits (5 files, zero overlap) →
  clean rebase; **final candidate tip `906a53de`** (same 7 BOS commits:
  schema e6f4e190 · monitoring 93a82d44 · prospects d59d065f · outreach
  86ae90f3 · research 0296f3bf · support 0b79621b · docs 906a53de).
- **TypeScript:** plain `tsc --noEmit` exit 0 (no bypass config needed — the
  worktree has no corrupt dev artefacts).
- **Production build:** `next build` exit 0, 526 pages. (Two earlier build
  failures were environmental: the local Vercel dev env pull has
  `ADMIN_TOTP_ENCRYPTION_KEY`/`ADMIN_AUDIT_HMAC_KEY` EMPTY, and command config
  fails fast at import — correct behaviour; built with harness-style
  placeholders locally; Vercel staging holds real values.)
- **Jest (full):** 215 suites / 2,405 tests — 24 failed in EXACTLY the 11
  documented baseline suites; zero new failures. One genuine candidate gap was
  caught by this run and fixed before freeze: `lib/integrations/outlook/send.ts`
  (the Batch 2B purpose-isolation filter) was missing from the manifest — the
  mailbox-foundations static guard failed until it was added. A full
  modified-file sweep then confirmed no other missing BOS files.
- **Authenticated browser (exact candidate):** 32/32 — Growth Inbox 2 ·
  Monitoring 3 · Research 3 · Support round-trip 4 · agent smoke 12 · admin
  smoke 8, under the isolated harness (disposable DB, :3100, keys blanked).
- Verified allowance invariants + §3.2 hardening inside the candidate
  (batch5-dispatch-corrections 17/17 incl. the new parked-uncertain and
  controlled-resolution tests).

### Staging schema application (controlled, §3.3)

- Pre-flight: staging ref `etidawkbqctarmsdjoxp` confirmed via guarded pooler
  connection; `_prisma_migrations` historical-only (239 rows, newest
  2026-11-12) while newer MCP objects exist without rows → `migrate deploy`
  ruled out; verbatim per-file SQL execution chosen.
- Executed in per-file transactions with a destructive-verb guard, in order:
  130000 → 150000 → 170000 → 180000; each recorded into `_prisma_migrations`
  (checksum + note). All 7 tables + 5 columns verified present post-apply.
- Rollback artefact: [`artifacts/staging-rollback-batch6a.sql`](artifacts/staging-rollback-batch6a.sql)
  (inverse DDL, BOS objects only).
- **Observation:** `EnquiryTracker.chaseClaimedAt` was ABSENT at the 16:30
  pre-flight and EXISTS on staging at apply time (18:25) — the Enquiries
  workstream applied its own migration to the staging DB in the interim, per
  its documented staging-first flow. Not applied by us (our four files contain
  no such statement; the guard enforces it). Compatible both ways: the BOS
  candidate's Prisma schema omits those fields, and extra DB columns are
  invisible to the client. Recorded so neither workstream is surprised.

### Staging deployment + verification (§3.3/§3.4)

- Push: `b613f8e3..906a53de  release/business-os-6a -> staging` (fast-forward
  after the clean rebase). Vercel build went Ready; branch alias repointed:
  `salesprogressor-git-staging-ellis-askeys-projects.vercel.app` →
  `salesprogressor-7i7xzvviu-ellis-askeys-projects.vercel.app`.
- **Deployed-build identity proven:** `/api/healthz` returns
  `commitSha: 906a53de…` — the exact verified candidate.
- Unauthenticated verification battery — 11/11 PASS:
  healthz 200 · healthz?depth=db 200 (db ready) · support PWA manifest 200
  with /command/support scope · support service worker 200 with
  `Service-Worker-Allowed: /command/support`, push handler present, NO fetch
  handler (zero caching) · /command/support, /command/system, /agent/support
  and the push API all 307 → login (gates intact) · login page 200 ·
  **privacy policy UNCHANGED** (proposed marketing section absent — §7
  honoured) · **dispatch cron responds `blocked: graph_client_not_configured`**
  (no mailbox, kill-switch unset — campaigns cannot send; no live prospects
  exist in staging's prospect pipeline regardless).
- Signed-in staging content checks: NOT performed by this session — the
  staging account passwords live only in the founder's password manager
  (deliberate; the repo is public), and guessing against the rate-limited
  login would repeat the 2026-06-04 incident. Mitigation: every signed-in
  surface was browser-verified (32/32) against the IDENTICAL revision locally;
  the founder's 10-minute signed-in staging spot-check is listed in
  ELLIS_MANUAL_TODO (Monitoring, Research, Growth Inbox, Support both sides,
  Daily-Ops absence — it is NOT in this release). Status for these surfaces:
  **staging-deployed, locally browser-verified, founder staging spot-check
  pending** — not marked "staging verified" beyond what was actually run.
- No real customer notifications were triggered (no writes performed against
  staging; push is inert pending VAPID env); Better Stack's production-only
  token untouched (staging Monitoring will honestly show its source as
  not-configured); no appearance/feature gates changed.

### Record-keeping note

The candidate's docs commit (`906a53de`) carries the project record as of the
freeze; this §V and later staging-verification results live in the MAIN tree's
copy of doc 12 and ship with the next release's docs commit.
