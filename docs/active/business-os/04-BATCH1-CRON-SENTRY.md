# Batch 1 — "Cron truth + Sentry eyes" — implementation and verification record

> Business OS implementation batch 1, authorised 2026-12-13 (doc 00 decision
> history). Scope: Phase 1 technical operations — exact scheduled-job identity,
> instrumentation of the previously unlogged jobs, overdue/silent-failure
> detection, read-only Sentry issue retrieval, and the operational exceptions
> feed v1 inside System → Monitoring. **No cron's business behaviour, retries
> or side effects changed; no navigation changed; no migration; nothing
> committed, pushed or deployed.** Requirements served: T01, T03, T04, T05
> (read-side), T08. Register: [`02-TRACEABILITY-REGISTER.md`](02-TRACEABILITY-REGISTER.md).

## 1. What was built

### Exact scheduled-job identity (replaces fuzzy matching)
- **NEW [`lib/cron/registry.ts`](../../../lib/cron/registry.ts)** — the authoritative registry: every cron route with its path, schedule (from `vercel.json`, the deployment source of truth) and the EXACT `JobRun.jobName` its handler writes. One override encodes the one historical mismatch (`rollup-metrics` logs as `rollup-metrics-nightly` — route untouched, mapped instead). The four on-demand content routes are registered with `schedule: null` so they are represented as **not scheduled** rather than vanishing or reading as failures.
- StatusView's substring `findStat` matching is **gone** — lookups are exact `Map` hits on `jobName`.

### Instrumentation — the previously unlogged jobs
Audit said 8 jobs lacked run records; the precise truth found during implementation: **7 had no instrumentation; 1 (`rollup-metrics`) was instrumented under a mismatched name** (hence the old fuzzy matcher). Seven routes now wrap their work in the existing `runJob()` (always AFTER the auth check, so unauthorized 401s are never logged as runs):
- `app/api/cron/todo-reminders/route.ts`
- `app/api/cron/whatsapp-cloud-health/route.ts` (the watchdog is now itself watched)
- `app/api/cron/platform-update-drafts/route.ts`
- `app/api/cron/content-batch/route.ts` · `content-inbox` · `content-schedule-reminder` · `content-topics` (on-demand)

`runJob` was verified monitoring-safe before reuse: `ensureDbConnection` failure is swallowed, the `JobRun` create/update are each individually `catch`-wrapped, and the job's own result/throw always propagates — **a monitoring failure cannot block or alter a job** (`lib/cron/run-job.ts:19-27,36-39,50-54`).

### Overdue / silent-failure detection
- **NEW [`lib/cron/health.ts`](../../../lib/cron/health.ts)** — pure derivation: `prevRun()` (most recent scheduled fire, mirrors `nextRun`'s cron-field semantics), `currentPeriodMs()` (the gap between the two most recent fires — so a weekday-only job's weekend gap is its own tolerance), `graceMsFor()` (¼ of cadence, clamped 15 min–24 h), and `deriveJobStatus()` → `ok | failed | overdue | never_ran | running | interrupted | not_scheduled | not_logged`. Disabled (unscheduled) jobs can never be classified overdue/failed-for-not-running. An unfinished run ≤15 min old is `running`; older is `interrupted`.
- Latest-run lookup window widened from 7 to **60 days** (a healthy monthly job previously read as unlogged most of the month — pre-existing accuracy bug, fixed).
- Environment honesty: when `VERCEL_ENV !== "production"` the view carries a banner stating run records reflect that environment's database, since schedules fire on production.

### Sentry read (T01 + T05 read-side)
- **NEW [`lib/command/sentry-read.ts`](../../../lib/command/sentry-read.ts)** — least-privilege issue-list retrieval (`SENTRY_AUTH_TOKEN` + `SENTRY_ORG` + `SENTRY_PROJECT`; read scopes only), 6 s timeout, **strict field whitelist** (shortId, title, level, status, count, userCount, firstSeen, lastSeen, culprit, permalink — event payloads/user data/tokens can never pass through), honest tri-state result: `ok | error (with reason) | not_configured`. The permalink + shortId are the diagnostic references Claude Code uses to investigate without copy-paste.

### Operational exceptions feed v1 (T03/T04/T08)
- **NEW [`lib/command/exceptions.ts`](../../../lib/command/exceptions.ts)** — the reusable foundation: `OperationalException` (stable id, source, severity, title/detail/affected, first/last seen, count, status, diagnostic refs) + `SourceHealth` (`healthy | degraded | failed | stale | unknown | not_configured`, with checkedAt freshness). Pure collectors (fully unit-tested): scheduled jobs (failed / overdue / never-ran / interrupted / recovered-this-week), Sentry issues, client-email send failures (24 h, existing service), WhatsApp watchdog states (freshness = the watchdog's own last run; a silent watchdog reports **stale**, never healthy). Stable ids mean a recurring failure updates one entry's count/lastSeen (no duplicates) and a recovered id naturally **reopens** on the next failure. Later integrations (Vercel usage, Supabase health, uptime, Stripe webhooks, Graph sync, MCP) are additional collectors, not new dashboards.
- **UPDATED [`components/command/system/monitoring/StatusView.tsx`](../../../components/command/system/monitoring/StatusView.tsx)** — System → Monitoring → Status now opens with the exceptions feed: a source-health chip strip (every source states its own health and check-time; "No open exceptions" is explicitly qualified — unmonitored sources are labelled not-configured/unknown/stale, never green) followed by the grouped exception list with severity dots, counts, first/last seen and diagnostic links (Sentry permalinks open in a new tab; WhatsApp links to its Operations card; cron refs name the exact `JobRun.jobName` + route for Claude Code). Jobs tables now show the full honest state set with explanatory tooltips. No new navigation (System → Monitoring already existed).
- **UPDATED [`lib/command/cron-info.ts`](../../../lib/command/cron-info.ts)** — founder-English labels/descriptions for the ~17 jobs that previously fell back to raw names, plus two new groups (Growth & prospects, Content & marketing). Metadata only.

## 2. Files changed (complete list)
New: `lib/cron/registry.ts` · `lib/cron/health.ts` · `lib/command/sentry-read.ts` · `lib/command/exceptions.ts` · `__tests__/command/batch1-cron-monitoring.test.ts` · `__tests__/command/sentry-read.test.ts` · this document.
Modified: `lib/command/cron-info.ts` · `components/command/system/monitoring/StatusView.tsx` · 7 cron routes listed above (wrap-only).
Untouched: `vercel.json`, every cron's business logic, `workspace-nav.ts`, all concurrent Future Glass / MCP / reminders working-tree files, `lib/cron/run-job.ts`, `lib/cron/next-run.ts`.

## 3. Verification evidence (granular)

**Unit/static tests — 83/83 passing** (`npx jest __tests__/command/batch1-cron-monitoring.test.ts __tests__/command/sentry-read.test.ts`):
| Founder verification item | Evidence |
|---|---|
| All scheduled jobs accounted for against authoritative schedules | Registry ⇄ vercel.json exact-set equality test; no duplicate names/jobNames |
| All previously uninstrumented jobs produce run records | Per-route static sweep over **all 52 cron routes**: each contains `runJob("<exact jobName>")` (or rollup-metrics' manual equivalent) |
| 401s are not logged as runs | Same sweep asserts the `CRON_SECRET` check precedes the run record in every route |
| Controlled failing job correctly identified | `deriveJobStatus` unit: success=false → `failed` |
| Deliberately missed execution → overdue | Unit: last ran yesterday, today's fire past grace → `overdue` with the missed fire time; within grace → still `ok` |
| Disabled jobs not classified as failures | Unit: `schedule:null` → `not_scheduled`, `isExceptionState` false; registry marks exactly the 4 content routes unscheduled and their route files exist |
| Jobs that have never run | Unit: no record → `never_ran`, flagged once past grace |
| Long-running/interrupted executions | Unit: unfinished ≤15 min → `running`; older → `interrupted` |
| Grace periods scale to cadence | Units: daily→6 h, 5-min→15 min floor, monthly→24 h cap; weekday-only job's weekend gap (72 h) is its own period |
| Sentry configuration failures accurately represented | Units: env absent → `not_configured` (and UI chip states it); 401 response → `error` state carrying the status — never healthy/empty-green |
| Stale Sentry cannot produce false healthy | Collector unit: fetch error → source health `unknown` with reason; not-configured → `not_configured` with "OFF, not clean" wording |
| Repeated occurrences don't duplicate exceptions | Collector unit: 4 failures → ONE exception, count=4, stable id `cron:signals:failed`; recovery flips the same id to `recovered`; next failure reopens it |
| Diagnostic links valid | Sentry client test asserts permalink passes through; UI renders permalink as the ref; cron refs carry exact jobName+route (field-level tests) |
| No sensitive payloads/credentials exposed | Whitelist test: injected event payloads/user email/DSN/token do NOT survive mapping; output JSON proven token-free |
| Monitoring cannot block jobs | `runJob` source (pre-existing, unchanged): every log write individually caught; result/throw always propagates |

**Regression:** full jest suite 196 suites / 2252 tests passing; 11 suites (24 tests) failing — **proven pre-existing**: with all Batch 1 edits stashed, the same suites fail with identical counts (6/44 on the 5-suite spot-check, matching post-change run exactly); none of the 11 imports any Batch 1 module; causes are stale nav-list assertions (Money/System gained entries when the business-ops slice shipped) and a next-auth/openid-client jest import chain in service tests — both from concurrent/earlier work, logged for their owners, not touched (Law 5).
**eslint:** 0 errors; 10 warnings, all the accepted warn-only `no-command-import-outside` class (Law 8; several pre-exist on the content routes which already imported `commandDb`).
**tsc:** full `npx tsc --noEmit` run recorded in `tsc-batch1.log` (repo-wide check; see §5 for the result at report time).
**Admin permissions intact:** no auth/layout/nav file touched; the view renders inside the existing superadmin-gated Monitoring tab.
**States:** empty (no exceptions — with the honest qualifier), first-use (no run records → `never ran`), error (Sentry error/not-configured chips; send-failure list), loading (server-rendered within the existing workspace shell/suspense). Dark-theme CC utilitarian styling consistent with the existing view (no Future Glass tokens — correct surface per Law 9).

## 4. Implementation vs live-integration verification (kept separate)

| Verified in this batch (synthetic/local) | Outstanding — needs live environment or manual setup |
|---|---|
| All logic above (83 tests), regression-neutrality, lint | **Sentry live read** — blocked on `SENTRY_AUTH_TOKEN`/`SENTRY_ORG`/`SENTRY_PROJECT` (founder manual task). UI correctly shows "not configured" until then; NOT presented as connected. |
| | **Authenticated browser pass** of the Monitoring view — no CC credentials available to this session (long-standing constraint); not represented as visually verified. |
| | **Production observation** of the 7 newly instrumented jobs writing JobRuns on their real schedules (requires a deploy, which is not authorised in this batch). |
| | Staged Sentry test error end-to-end via `app/admin/sentry-test` (needs the token + a deployed env). |

## 5. Limitations and deviations (honest)
1. `platform-update-drafts` deliberately never throws and returns 200 even on internally-handled errors (deploy isolation, by its own design) — its JobRun records that it RAN; genuine internal failures still reach Sentry, not the JobRun flag. Accepted as-is (behaviour preservation); noted for a future refinement.
2. Acknowledgement/resolution **history** is deferred: persisting ack state needs a table (migration — not authorised in this batch). The feed's statuses are computed (open / recovered / reopen-on-recurrence works by construction); the `status` field is already in the shape so the later persistence lands without reshaping. An acknowledged-but-unresolved distinction therefore doesn't exist yet.
3. Sentry "affected accounts" is limited to Sentry's own `userCount` (safely identifiable); per-account attribution needs event-level data we deliberately do not fetch.
4. The 4 orphaned content crons remain unscheduled by design (their headers say on-demand; `vercel.json` untouched per authorisation); they're now honestly represented and instrumented if ever invoked.
5. tsc runtime on this machine is long (>7 min); the full result is captured to `tsc-batch1.log` — final status reported in the completion report. The two new test suites compile under ts-jest strict transform (passing), and all new modules are imported by the compiled StatusView path.

## 6. Acceptance status
**Accepted as LOCALLY implemented and verified (founder, 2026-12-13).** Full formal acceptance explicitly withheld pending: live Sentry retrieval · authenticated-UI verification (addressed in Batch 2 — see doc 05 §1.5) · end-to-end Sentry test error · Claude Code Sentry MCP auth · production observation of the newly instrumented jobs · persistent acknowledgement/resolution history (proposed "Exceptions persistence" batch, doc 05 §1.3) · remaining responsive/accessibility verification. Affected register rows stay below *Verified/Accepted* until these close.

## 7. Post-acceptance reconciliation (2026-12-13, Batch 2)
- **Job-count discrepancy resolved:** authoritative numbers are **51 scheduled** vercel.json entries + **4 intentionally unscheduled** routes = **55 registered** (hence the 55 per-route tests). This report's §1/§4 "48 scheduled" was a prose arithmetic error; the original audit's "55" counted route files. Code/registry/tests were always consistent; set-equality test guarantees nothing is excluded. Documentation-only correction.
- **Regression baseline completed:** all **24 failures across all 11 suites directly reproduced on the unchanged baseline** (5 suites in Batch 1 + the remaining 6 re-run during Batch 2: 18 failures, identical). Zero inferred, zero unverified. Causes + owning records: doc 05 §1.2.
- **§1.4 free-text treatment added:** `scrubSensitiveText` now redacts emails/tokens/JWTs/keys/hex in Sentry titles+culprits before truncation (unit-proven); rendering is escaped React text; surface superadmin-gated. Best-effort regex defence recorded as such.
