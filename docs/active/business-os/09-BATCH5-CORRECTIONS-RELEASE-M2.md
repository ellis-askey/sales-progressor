# 09 — Batch 5: dispatch corrections, release preparation, Support M2 (2026-12-13)

Authorisation: "Batch 4 Review and Batch 5 Authorisation" (founder,
2026-12-13). Boundary honoured: no commits, no pushes, no shared-environment
migrations, no deployments, no production writes, no live Graph/Outlook
activity, no sends, no published policy changes. Verification evidence is in
§V at the end.

---

## §1 — G01 production reset: FORMALLY ACCEPTED

The founder reviewed the Batch 4 evidence (doc 08 §1 +
`artifacts/reset-execution-2026-12-13.json`: 363 archived / 0 skips / 1 flow
halted / 2 steps skipped; pipeline 363→0; chain rows 98→98 untouched; rollback
stamp recorded) and **accepted G01**. Register updated: G01 → **Accepted**.
The rollback path remains available, stamp-matched to this execution only.

## §2 — Founder-completed manual configuration (recorded as stated, no inference)

| Item | Recorded state |
|---|---|
| DKIM for salesprogressorapp.co.uk | **Valid** (founder-verified in M365 admin). |
| Shared mailbox hello@salesprogressorapp.co.uk | Manually verified end-to-end: test message delivered to the founder's Gmail with **SPF PASS, DKIM PASS, DMARC PASS**. |
| Controlled test recipient | The founder's Gmail account is the approved test recipient for any future controlled send (runbook doc 11 Phase D). |
| Better Stack notification | Delivery of a real notification verified by the founder. |
| healthz `?depth=db` external monitor | **Approved in principle; NOT configured** — explicitly deferred; do not configure without a further instruction. |
| TPS/CTPS | **Descoped to a manual founder procedure** (doc 10 §D). No API integration will be built. |
| Sent Items reconciliation | **NOT VERIFIED.** Manual mailbox delivery proves DNS/mailbox, not the engine's draft-id survival, delta ingestion, or ledger matching. Treated as unverified until runbook doc 11 Phase D is executed under separate authorisation. This is stated directly because the authorisation forbids inferring it from delivery. |

## §3 — Dispatch correctness corrections (implemented + tested)

### §3.1 Atomic daily allowance (was: not atomic)

**Defect confirmed:** `processExperimentSends` computed `dailyRemaining` once,
pre-loop — two overlapping workers (or two campaigns) could each read a stale
remaining and collectively exceed the warm-up cap. The per-step dedupe key
never protected the AGGREGATE.

**Correction (narrow):**
- Conservative counting (`lib/outreach/launch.ts` `dailyAcceptedCount`): the
  day's usage now counts `accepted` + in-flight `sending` + ambiguous
  `uncertain` rows (an uncertain email may have gone out; its slot stays held).
- Post-claim atomic check (`lib/outreach/experiment-send.ts`
  `enforceAllowanceAfterClaim`): after a worker wins the DB-unique claim, it
  recounts the day's usage INCLUDING its own claim; if over cap it self-reverts
  to `pending` (slot released, step sends in a later cycle) and returns
  `deferred_allowance`. Because every competitor counts after its own claim,
  the cap can never be collectively exceeded — losers only ever under-admit,
  never over-admit.
- The cap is passed from the planner into every step
  (`sendExperimentStep({ …, dailyCap })`); follow-ups and initial sends share
  the same authority because the count is per-mailbox-day, not per-campaign.

**Proof (isolated-DB, real concurrency):**
`__tests__/mcp/outreach-allowance.int.test.ts` — 12 genuinely concurrent
workers across TWO campaigns against cap 5 on a real embedded Postgres: never
more than 5 admitted, losers revert to `pending` with `dispatchStartedAt`
cleared, transport invoked exactly `accepted` times, a deferred step sends on a
later cycle, and pre-seeded `uncertain`/`sending` rows provably hold slots.
4/4 passed.

### §3.2 "Contacted" = mailbox-confirmed, never Graph 202

- The Graph engine's success path records ONLY provider acceptance
  (`sendState:"accepted"`, `acceptedAt`). It never touches prospect status.
- Prospect `lastContactedAt` + status `new→contacted` are now stamped in
  exactly one place for Graph outreach: `processOutreachInbox`'s Sent Items
  match (`lib/outreach/graph-dispatch.ts`) — i.e. when the message is OBSERVED
  in the mailbox's Sent Items and matched to its ProspectEmail. Mirrors the
  manual path's semantics (`lib/prospects/perform-send.ts`).
- Reporting now distinguishes four facts via `getOutreachFunnel` (rendered as
  the funnel row in Growth → Inbox): **dispatch attempts** (claims), **provider
  accepted** (202 — "NOT delivery, NOT contact"), **mailbox-confirmed** (Sent
  Items matched), **unique prospects contacted** (distinct prospects with ≥1
  confirmed send), plus the open **uncertain** count.

### §3.3 Reconciliation is evidence-based; a timeout alone proves nothing

> **Superseded in part by Batch 6 §3.2 (2026-12-13):** the two automatic
> paths to `failed_before_acceptance` described below (still-a-draft past the
> window; 404 past the window) were REMOVED after founder review — Microsoft
> documents send processing/Sent Items availability as asynchronous, and a 404
> also follows deletion of an already-sent item. Both cases now PARK for
> explicit controlled resolution (`resolveUncertainSend`, note required, Growth
> → Inbox controls). The only automatic resolution is positive evidence of
> sending (found and not a draft). See doc 12.

`reconcileUncertainSends` corrected:
- **No provider id captured → stays `uncertain` indefinitely.** The old
  behaviour (flip to retryable `failed_before_acceptance` after 30 min) was the
  double-send path and is gone. Such rows are marked
  `UNRESOLVABLE: … requires manual mailbox check` (once, not re-stamped),
  surfaced in Growth → Inbox ("Uncertain sends — awaiting evidence or manual
  resolution"), keep holding their allowance slot, and their step can never
  re-dispatch (terminal dedupe state).
- **Message found but `isDraft:true`** — new evidence class: existence alone
  never proved sending (a failed send leaves the draft in Drafts where the
  immutable id still resolves). Still-a-draft past the window = positive
  evidence of NON-sending → retryable, with the stale draft flagged for manual
  removal. Within the window → still uncertain (the send may be in flight).
- **Message found, not a draft** → accepted (it left Drafts).
- **404 past the window** → positive evidence the draft never persisted →
  retryable.
- **Graph lookup failure** → not evidence; stays uncertain, retried next cycle.
- Additionally, the engine now parks a transport `UncertainSendError` as
  `uncertain` WITH its captured draft id (previously it fell into the generic
  retryable branch — the same double-send hazard at the engine layer).

### §3.4 Sync-before-batch is a real, mandatory production path

- `GraphMailClient` gained `listDelta(mailbox, folder, cursor)`; the live
  client implements it (bounded 5 pages/run, `$top=50`, persists mid-stream
  nextLink as the cursor, re-baselines once on HTTP 410, immutable-id Prefer).
- New `syncOutreachMailbox(db, client)`: Sent Items delta → inbox delta →
  idempotent ledger ingest → race-guarded cursor advance + freshness stamp.
  Cursors only advance when BOTH folders ingested; any failure records
  `lastError` on the connection (health goes degraded) and returns failure.
- `runGraphDispatchCycle` now: pre-gate (kill-switch/mailbox/health, freshness
  deferred) → **unconditional** `syncOutreachMailbox` (failure or partial →
  blocked `sync_failed`, batch never runs) → `processOutreachInbox` (fresh
  replies/opt-outs halt flows BEFORE send decisions) → full re-gate including
  freshness and a kill-switch re-check → batch. The optional `syncInbox` hook
  is deleted; a static test asserts it cannot return.
- SendGrid operational email (milestones, portal, chase) is untouched — the
  changes live entirely in the outreach modules.

### §3.5 Kill-switch and default-off verified across entry points

- `OUTREACH_DISPATCH_ENABLED !== "true"` blocks at the pre-gate AND the final
  re-gate of every cycle; the cron is additionally blocked by a null live
  client when credentials/mailbox are unconfigured.
- The only other `processExperimentSends` callers (launch/resume actions)
  default to the SendGrid chokepoint, which throws unconditionally (Batch 4B
  lockout) — no path can send outside the gated Graph cycle.

### §3.6 Growth inbox browser verification + missing workflow

See §V (performed in the isolated environment). **Confirmed missing for the
pilot:** an interested-reply RESPONSE workflow — the inbox surfaces replies
with prospect context, but there is no in-app way to reply/compose. Until the
separately-authorised inbox-reply feature, the founder replies directly from
the shared mailbox (recorded as runbook Phase E precondition 3).

## §4 — Release preparation

### §4.1 Isolated verification environment

`c:\Users\ellis\Downloads\Sales Prog App\full-batch5-verify` — a full copy of
the working tree (robocopy, 138k files, build caches excluded, .git included)
with its OWN `node_modules` and an INDEPENDENTLY GENERATED Prisma client
(delegate-verified). Motivation: the shared tree's generated client was
overwritten by concurrent development 4× during Batches 4–5, and the shared
`.next/dev` generated types are corrupt mid-file (stable at 15:31; a stray
`r` + orphan fragment in `routes.d.ts:996` — left untouched because the
concurrent dev server owns `.next`). Nothing in the main tree was stashed,
reverted or interfered with; localhost:3001 untouched. The copy is disposable;
nothing is released FROM it — it exists to produce trustworthy evidence.
Type-checking in the MAIN tree uses `tsconfig.batch5-verify.json` +
`batch5-next-refs.d.ts` (temporary root files that bypass the corrupt
generated types; delete with the batch).

### §4.2 Support M1 browser verification — see §V.

### §4.3 Release-candidate manifest

**Business OS files (the candidate):**

*New modules:* `lib/command/{sentry-read,betterstack-read,exceptions,prospect-pipeline-reset,research-intake}.ts` · `lib/cron/{health,registry}.ts` · `lib/outreach/{mailbox-ingest,graph-dispatch}.ts` · `lib/integrations/outlook/graph-mail-client.ts` · `lib/services/support/` (service + push) · `app/actions/support.ts`, `app/actions/support-admin.ts` · `app/agent/support/` · `app/command/(protected)/support/` · `app/api/command/research-import/` · `app/api/command/support/push/` (M2) · `app/command/support/manifest` + SW route (M2) · `components/command/growth/tabs/InboxTab.tsx` · `components/command/prospects/ResearchIntake.tsx` · `components/command/support/` · `components/support/` · e2e specs `isolated-cc-monitoring/-research/-support` · unit suites `__tests__/command/batch1…batch5*, sentry-read` · int suites `__tests__/mcp/{prospect-pipeline-reset,research-intake,support-m1,outreach-allowance}.int.test.ts`.

*Modified (Business OS changes only):* cron registry wiring across
`app/api/cron/*` (content-batch, content-inbox, content-schedule-reminder,
content-topics, platform-update-drafts, todo-reminders, whatsapp-cloud-health,
outlook-sync, outreach-send) · `app/api/healthz/route.ts` ·
`app/api/integrations/outlook/sync/route.ts` (purpose isolation) ·
`app/command/(protected)/{growth,prospects}/page.tsx` ·
`components/command/system/monitoring/StatusView.tsx` ·
`components/command/workspace-nav.ts` · `components/layout/AgentShell.tsx`
(Support nav) · `components/command/CommandSidebar.tsx` (M2 logout
unsubscribe) · `middleware.ts` (exact-path exemptions for the support
manifest + service worker — constant, non-sensitive responses) ·
`lib/command/{cron-info,prospects}.ts` ·
`lib/outreach/{launch,experiment-send,send-limits,metrics,sends}.ts` ·
`lib/prospects/{send,flow-ops,import-core,signup-convert}.ts` ·
`app/actions/prospects.ts` · `playwright.isolated.config.ts` ·
`scripts/e2e-isolated.mjs` · docs under `docs/active/business-os/` +
`docs/active/ELLIS_MANUAL_TODO.md`.

*Migrations (prepared, staging-first, timestamp order):*
1. `20261213130000_outreach_mailbox_foundations`
2. `20261213150000_research_intake`
3. `20261213170000_support_messenger_m1`
4. `20261213180000_support_messenger_m2`

**Shared-file entanglement (MUST READ before committing):**
`prisma/schema.prisma` currently carries THREE arcs: Business OS models, the
M2 column, AND the concurrent enquiries arc's claim markers
(`EnquiryTracker.chaseClaimedAt`, `nudgeClaimedAt`) belonging to its migration
`20261213141500_enquiry_claim_markers` (not Business OS). Rule: **schema and
migrations ship as a consistent pair.** Committing today's schema.prisma whole
therefore REQUIRES including `20261213141500` in the deploy set (safe: two
nullable, unused columns; Prisma's default select would otherwise crash
enquiry queries at runtime if the schema shipped without the columns
existing). The clean alternative is a coordinated release with the enquiries
arc. Recommended: coordinated release; if Business OS must ship alone, include
their migration and record it in the release notes. `docs/active/ELLIS_MANUAL_TODO.md`
and `app/dev/canonical/*` are co-modified by the other arc — commit
Business OS hunks/files only (`git commit --only <paths>` per the repo's
commit-sweep rule; never `git add -A`).

**Excluded (concurrent development — NOT Business OS):** all `lib/enquiries/*`,
`components/enquiries/*`, `lib/services/{enquiries,comms,hub}.ts`,
`lib/email.ts`, `components/reminders/ChaseSplitButton.tsx`,
`components/ui/{SplitButton,RatioMeter}.*`, `app/dev/**`,
`e2e/surface-enquiries-chase-safeguards.spec.ts`,
`scripts/verify-claim-marker-migration.mjs`,
`prisma/migrations/20261213141500_enquiry_claim_markers/` (ships with schema
per the rule above, but belongs to the other arc),
`__tests__/multi-tenant/access-scope-coverage.test.ts`, `app/actions/tasks.ts`,
`app/agent/work-queue/page.tsx`, reminders/solicitors components.

**Temporary files to delete before any commit:** `batch5-next-refs.d.ts`,
`tsconfig.batch5-verify.json`, `.next-verify/`, and the `full-batch5-verify`
sibling directory.

**Config/flags (production):** `SENTRY_READ_TOKEN` (set), `BETTERSTACK_API_TOKEN`
(set, production-only), `OUTREACH_MAILBOX_ADDRESS` (NOT set — activation),
`OUTREACH_DISPATCH_ENABLED` (NOT set — kill-switch default off),
`AI_OUTREACH_FROM_EMAIL/NAME` (outreach identity), VAPID keys + `web-push`
dependency (NOT set/installed — M2 activation, see ELLIS_MANUAL_TODO).
**Feature defaults at release: dispatch cannot send (kill-switch), research
import is superadmin-only, Support is live for agency users + superadmins,
push is dormant until VAPID/web-push exist.**

**Rollback:** code — revert the release commit(s). Data — the four migrations
are additive (new tables/columns only; no destructive DDL): rollback = revert
code; tables may remain empty harmlessly, or be dropped with a follow-up
migration if required. The G01 reset rollback remains separately available
(stamp-matched).

### §4.5 Staging-first release procedure (PROPOSED — requires separate approval)

1. Pre-flight (main tree): delete the temp files above; `git status` sweep;
   stage Business OS paths explicitly (`git commit --only …`, multiple logical
   commits: corrections/engine, support M1+M2, monitoring+research, docs).
2. Push to `staging` (`git push origin staging`) — Vercel builds from the
   branch; `npm run staging:alias`. (Per repo memory: `vercel deploy` CLI is
   branchless and must not be used.)
3. Staging DB: `npx prisma migrate deploy` against staging (or the repo's
   staging `db push` convention — doc owner note: deploy-db-architecture memory
   says staging=db push; use `db push` for staging, `migrate deploy` ONLY for
   production). Verify: support send/receive round-trip, research template
   download + a tiny synthetic import preview, Growth Inbox + Monitoring render
   with not_configured/empty states, healthz?depth=db 200, cron tick returns
   `blocked: kill_switch_off`.
4. Production (after founder sign-off of staging evidence): promote via
   `git push origin staging:master`; `npx prisma migrate deploy` with
   `PROD_DATABASE_URL` (guarded, connection_limit=1); verify the same list
   read-only; confirm dispatch still blocked.
5. Record evidence in doc 02; only then mark rows Verified in production.

## §5 — Support M2 + M3 proposal

M2 (installable Command-Centre support PWA + push) implemented this batch —
see doc 07's "M2 implemented" section for the delivered surface, privacy
decisions (zero SW caching; logout unsubscription), activation prerequisites
(web-push + VAPID, listed in ELLIS_MANUAL_TODO) and the exact physical-iPhone
acceptance script. Evidence in §V.

**M3 proposal (NOT implemented — for a future authorisation):** automatic
draft preparation on new customer messages. On each inbound customer message,
a debounced job (90s after the LAST message in the conversation — a burst of
three messages produces one draft, not three) prepares a suggested TSP reply
with Claude, stored as `SupportDraft` (conversationId unique, content, basedOnMessageId,
preparedAt, staleAt). Invalidation: any newer customer message or any TSP
reply marks the draft stale (regenerate on next debounce tick; never shown
stale). Cost controls: drafts only for conversations in `open`/`waiting_tsp`;
skip when the founder is actively viewing (read-state heartbeat < 60s); hard
daily cap (e.g. 100 drafts/day) with an honest "draft not prepared (cap)"
state; model = the standard drafting tier, temperature low; prompt includes
the last N=12 messages + org context, never other tenants' data. Surface: the
prepared draft appears pre-filled above the reply box with "Prepared draft —
review before sending"; one tap to discard. Acceptance: drafts are never
auto-sent; a draft is visibly WAITING when the conversation opens (founder
§6.5 clarification, Batch 4).

## §9 — January readiness + thin Daily Operations proposal

**Readiness movement this batch:** dispatch engine correctness-complete and
provably cap-safe; release candidate inventoried with an exact procedure;
Support M1 browser-verified + M2 (push/PWA) built pending device activation;
activation runbook ready; compliance pack drafted (the privacy-policy gap is
the single item with a legal clock — doc 10 §A).

**Still between here and a live January pilot:** release approval + staging →
production; Entra scopes + outreach OAuth connect flow (runbook Phases A–B);
negative tests + controlled first send (C–D); privacy publication + LIA
sign-off; interested-reply workflow decision; campaign content approval (Q04);
web-push/VAPID activation for M2.

**Thin Daily Operations proposal (PREPARE-ONLY, builds on O01–O07):** a single
"Today" panel in the Command Centre composed from VERIFIED event sources
already in the system — no new tracking: (1) **Calls**: 20/day accountability
stays AUTHORITATIVE and manual — a counter fed by `call_logged` prospect
activities (the existing logging path), never auto-inferred; (2) **Sends**:
today's mailbox-confirmed count vs the day's permitted allowance (warm-up
tier), read from the funnel — never a fixed target; (3) **Replies awaiting
action**: open items from Growth Inbox + Support conversations in
`waiting_tsp`; (4) **Exceptions**: the Batch 1 feed's critical count. Weekly
layer (roadmap, NOT in the thin slice): weekly targets with miss reasons and
catch-up redistribution per O04/O05 — deferred to P6 as approved. Build size:
one server component + one query module; no schema change. Proposed as the
first post-release batch alongside M3.

## §10 — Explicitly outstanding (unchanged unless listed elsewhere)

External Better Stack healthz monitor (approved in principle, not configured);
Sentry MCP read verification (no Sentry MCP tools exposed in this session —
the connector requires interactive auth; recorded, not attempted); live Graph
connection + Phases A–E of doc 11; privacy publication; LIA sign-off; pilot
authorisation; M3/M4; Daily Operations implementation; Dot MCP; exceptions
ack/resolve workflow; staging/production release of this candidate.

---

## §V — Verification evidence (Batch 5, all 2026-12-13)

**TypeScript:** final full-project `tsc --noEmit` (via `tsconfig.batch5-verify.json`,
which bypasses the corrupt `.next/dev` generated types): **exit 0, zero errors**
— including every Batch 1–5 file and Support M2. (Mid-batch runs showed the 5
known concurrent-arc `attentionBucket` errors; that arc fixed them during the
session. The shared generated Prisma client was clobbered by concurrent
regeneration a FIFTH time during final verification — missing my models AND the
concurrent arc's own new fields; `schema.prisma` itself was intact; regenerated
and re-verified. This recurring hazard is exactly why §4.1's isolated copy and
the release-time `prisma generate` step exist.)

**Jest (full suite, main tree):** 215 suites / 2,390 tests — **2,366 passed,
24 failed in 11 suites**, and the failing-suite set is IDENTITY-matched (not
just count-matched) to the pre-existing baseline documented in doc 05
(system-consolidation, money-consolidation, onward-far-side, note-privacy,
create-for-client, experimental-appearance, exchange-day-claim-before-send,
handover-readiness, tsp-isolation, canonical-governance, title-case — stale
nav assertions + the next-auth/openid-client jest import chain, owned by other
arcs). Baseline preserved. New suites added this batch: 
`batch5-dispatch-corrections` **14/14**, `batch5-support-m2` **14/14**;
`batch4b-graph-dispatch` updated for the mandatory-sync client **12/12**;
`batch4c-support-static` **20/20** (no M1 regression).

**Isolated-DB integration (embedded Postgres, real schema):**
`outreach-allowance.int.test.ts` **4/4** — the §3.1 concurrency proof (12
genuinely concurrent workers, 2 campaigns, cap 5: never over-admitted; losers
revert to pending and send later; uncertain/sending rows hold slots; the §3.3
terminal semantics proven on real rows). `support-m1.int.test.ts` **20/20**
re-run after the M2 push wiring.

**Authenticated browser (isolated environment `full-batch5-verify`, its own
node_modules + independently generated Prisma client, production `next build`,
disposable seeded Postgres, :3100): 12/12 e2e tests.**
- Support M1 (§4.2) **4/4** — the full round trip: customer (director) starts a
  conversation + sends; founder sees it in /command/support, replies, resolves;
  customer sees the reply; mobile single-pane without horizontal scroll. The
  Batch 4 blocker is CLEARED. (One real fixture defect found + fixed: the
  seeded director's first-run welcome modal overlay intercepted all clicks —
  the spec now dismisses it; recorded for future agent-surface specs.)
- Growth Inbox (§3.6) **2/2** desktop + mobile — honest mailbox/dispatch
  (kill-switch) state, the four-way funnel with seeded counts, the uncertain-
  send section with its UNRESOLVABLE marker and allowance note, replies with
  prospect links, unmatched triage, opt-outs, NDRs, mailbox-confirmed sent
  list, no horizontal overflow at 390px; full-page screenshots in the copy's
  `e2e/.artifacts/`.
- Monitoring **3/3** and Research **3/3** regression re-runs.

**Production build (§4.4):** `next build` succeeded in the isolated copy with
the complete candidate (all Batch 1–5 code incl. M2's manifest + sw.js routes
visible in the route manifest) — the candidate is demonstrably buildable.

**Prisma clients:** main tree and the isolated copy both delegate-verified
(outreachMailboxMessage / supportConversation / researchContact /
supportPushSubscription all present).
