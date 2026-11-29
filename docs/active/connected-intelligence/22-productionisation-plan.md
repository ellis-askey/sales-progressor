# 22 — MCP Productionisation Plan (ship MCP as a feature of TSP)

**Status:** PLAN ONLY — awaiting founder review and approval. No implementation,
configuration, migrations, commits, pushes or deployments until each gate below is
approved. Date: 2026-11-28. Baseline: `staging @ 6d77db0d`.

**Objective (founder):** make MCP a genuine feature of the existing TSP application,
served through the existing Vercel deployment + Supabase staging DB, with genuine TSP
authentication, reusing canonical services and the Admin Centre, promoted to production
through the normal reviewed workflow, enabled first for the founder's own account and
then gradually for selected Boardwalk users. **Do not add infrastructure unless there is
a genuine technical requirement.**

This plan supersedes the "temporary demonstration environment" direction. It builds on
the existing corpus: `04` (architecture/trust boundary), `05` (RLS defence-in-depth),
`10` (hosting + cost model), `18` (completion package), `19` (operational visibility),
`21` (Slice-5 migration proposal).

---

## Part 14 — Phase 2 + auth-slice-of-Phase-3 outcome (delivered & verified 2026-11-29)

Genuine NextAuth-federated MCP auth was implemented **in-app** (ADR-025) and verified against a
locally-running Next.js app on an **isolated** embedded DB (positively verified local; no staging/prod
writes). **Implemented + VERIFIED locally:**
- **Schema:** `McpOAuthClient` + `McpOAuthGrant` (additive); `prisma generate`/`validate` clean.
- **Token layer** (`lib/mcp/oauth/mcp-token.ts`) — dedicated `MCP_TOKEN_SECRET` via `next-auth/jwt`,
  `typ`/`iss`/`aud`/`exp`, fail-closed; **11/11** incl. MCP↔NextAuth token non-substitution.
- **DB-backed OAuth store** (`db-store.ts`) — **22/22**: hashed codes/refresh, atomic + concurrent
  single-use consume, refresh rotation + replay→revoke, connection + bulk revocation, retention,
  DCR growth cap, realm-confusion refusal, and tsp_mcp DENIED on the control-plane tables.
- **AS flow** (`flow.ts`) — **16/16**: DCR→authorize-park→bind-real-user→code→token→refresh,
  PKCE, replay/revocation, realm-routed live scope + its negative matrix.
- **Realm seam** (`realm.ts`) — `tsp` adapter + unknown-realm refusal (proportionate; Boardwalk is the
  documented extension point).
- **In-app routes** — `app/.well-known/*`, `app/api/mcp/oauth/{register,authorize,token}`, `app/api/mcp`
  (bearer + audience-bound + connection-revocation check in the app layer), confirm routes rebased on
  `getServerSession`. Middleware matcher updated so these self-handle auth.
- **GENUINE BROWSER ROUND-TRIP (Playwright):** real `/login` + password + **TOTP** → NextAuth session →
  OAuth authorize (binds real user) → code → token → bearer MCP calls → `preview_email` →
  send-before-approval refused → unauthenticated confirm link bounced to `/login` → **human approval on
  the real session-gated confirm page** → `send_email` executes (intercepted, enqueue-only) → status
  `executed`. **PASSED.** Comms fail-closed: dummy SendGrid + `EMAIL_SANDBOX_MODE` + VAPID unset +
  reserved-domain recipients + no drain cron running.
- Regression: tsc clean; MCP unit 99/99 (incl. no-privileged-fallback); int 54/54;
  canonical/persist/e2e verifiers green; full unit = the 6 pre-existing non-MCP failures only.

**Outstanding — requires STAGING (cannot be verified on a single-process local next dev):** Vercel
multi-instance serverless behaviour of the persisted OAuth state; `pgbouncer × transaction-local GUC`
+ `tsp_mcp` connection budget under the real Supabase pooler; OAuth registration against the real
staging HTTPS domain + Claude's native connector; the Slice-5 role/RLS + OAuth-table migration applied
staging-first. These are the remaining Phase-3 items.

## Part 15 — Phase 3A done + 3B/3C package prepared (2026-11-29)

Phase 3A (operational safeguards) is IMPLEMENTED + verified locally (ADR-020/021/022 + the
default-deny enablement + the Command Centre surface) — see the ADR register's "Phase 3A
implemented" block. The staging deployment package (3B) + verification plan (3C) + cost +
working-tree review + rollback are in [`23-staging-deployment-package.md`](23-staging-deployment-package.md);
the consolidated migration SQL is generated from source at
`migrations/staging_mcp_consolidated.generated.sql`. **Nothing is executed — we stop at the
staging deployment gate.**

## Part 1 — Current-state assessment

### 1.1 Already production-ready (the business logic — KEEP AS-IS)

These modules already run correctly against the **real TSP schema** through the restricted
`tsp_mcp` role, proven by `mcp-canonical-verify` (43 checks), the `*.int.test.ts` suite
(38/38), and the live-server `mcp-e2e-verify` (35 checks):

- **Canonical reads** — `lib/mcp/repo/canonical-detail.ts`, `lib/mcp/repo/sale-reader.ts`
  (CanonicalSaleReader) — real `PropertyTransaction`/milestones/activity/tasks/chain/contacts
  via the real `scopeTransactionWhere`/`scopeOwnershipWhere` from `lib/security/access-scope.ts`.
- **Canonical writes** — `lib/mcp/repo/canonical-write.ts` (real `createNote`,
  `createManualTask`), `lib/mcp/write-tools-canonical.ts` (real `confirmMilestoneCore`
  + `createConfirmationEffects`/`processConfirmationEffects`).
- **Canonical comms** — `lib/mcp/comms/canonical-send.ts` (real `OutboundEmailQueue` via
  `enqueueEmail` + `resolveAgencySenderForTransaction`), `canonical-coverage.ts`,
  `canonical-notify.ts` (provider-independent "confirmed-send, not delivery" model).
- **Restricted DB client** — `lib/mcp/db/canonical-client.ts` (`McpPrisma`): transaction-local
  GUCs via `set_config(...,true)`, pool-safe, never imports `@/lib/prisma`.
- **Approval persistence** — `lib/mcp/actions/persistence.ts`: `createPersistentApproval`
  (immutable `display`, 15-min pending window), `consumeAndExecute` (single-use, payload-
  bound, idempotency-keyed), `recordPersistentAudit`. Plus the secure web approval flow
  logic in `lib/mcp/http/confirm-page.ts` (read-only GET, authenticated POST + CSRF,
  bound-actor, Claude-can't-self-approve).
- **Real identity + credential primitives** — `lib/mcp/oauth/identity.ts`
  (`resolveMcpIdentity`: per-request live `User` re-read, `sessionVersion` revocation,
  real `getAccessScope`), `lib/mcp/oauth/credential-auth.ts` (`verifyTspCredentials`:
  bcrypt + mandatory TOTP/backup-code, mirrors `lib/auth.ts`).
- **The RLS/role/grant/trigger design** — `lib/mcp/db/canonical-rls.ts`,
  `lib/mcp/db/mcp-persistence.ts` — correct and verified; it just lives as dev raw-SQL
  instead of a migration (Slice 5 fixes that).

### 1.2 Demonstration-only (to be REPLACED or RETIRED)

- **Host:** the standalone **Express** app in `lib/mcp/http/server.ts` (`buildApp` /
  `startHttpServer`) — hard-refuses `NODE_ENV=production`/`VERCEL`. Not how we ship.
- **Dev DB harness:** `lib/mcp/db/canonical-harness.ts` (embedded-postgres) + all
  `scripts/mcp-*` (disposable tooling) + the cloudflared tunnel scripts.
- **Synthetic OAuth:** `lib/mcp/oauth/provider.ts` in-memory stores (clients/pending/codes),
  `lib/mcp/oauth/tokens.ts` HMAC pseudo-tokens (`MCP_SYNTHETIC_SECRET`),
  `lib/mcp/oauth/login.ts` synthetic identity picker, `lib/mcp/auth.ts` synthetic bearer.
- **Synthetic data/tools:** `lib/mcp/synthetic/*`, `write-tools.ts`, `comms-tools.ts`,
  `actions/{approval,store,execute}.ts`, `comms/{outbox,recipients,notify}.ts`,
  `db/{harness,mcp-client,schema}.ts` — retire once canonical is the only path.
- **Hardcoded dev role passwords** `tsp_app_pw`/`tsp_mcp_pw` (`canonical-rls.ts:21-24`).
- **Bespoke confirm-page cookie** `tsp_confirm_session` (HMAC under `NEXTAUTH_SECRET`) —
  re-based on the real NextAuth session (see 2.x).

### 1.3 Must be built or integrated (net-new)

1. **In-app MCP endpoint** served from the real app (Next.js route handlers on Vercel).
2. **Persistent OAuth state** (DCR clients, pending-auth, codes, optionally refresh-token
   revocation) in Postgres — replaces the in-memory maps that can't survive serverless.
3. **Genuine auth federation** — `/authorize` drives the real NextAuth login and binds the
   issued MCP token to the authenticated real `User`.
4. **Slice 5 migration** — Mcp* tables into `schema.prisma`; `tsp_mcp` role + grants + RLS
   + triggers + view as a hand-authored staging-first migration.
5. **Second Prisma client** bound to the `tsp_mcp` DSN (pooler flags + small connection_limit).
6. **Admin enable/disable/revoke + global kill switch.**
7. **Defect/capability closeouts** folded in (task complete/snooze, delivery-state surfacing,
   sender-RLS grant, queue payload shape).

---

## Part 2 — Answers to the architecture questions

**Q: What is already production-ready?** The entire canonical logic layer (1.1) — reads,
writes, comms, restricted-DB client, approval persistence + audit, real identity/credential
verification, and the RLS/role design. Verified against the real schema.

**Q: What is demonstration-only?** The Express host, embedded-postgres harness, all
`scripts/mcp-*`, the synthetic OAuth provider + HMAC tokens + identity picker, synthetic
fixtures/tools, hardcoded dev role passwords, and the bespoke confirm-page cookie (1.2).

**Q: What needs replacing / integrating / completing?** See 1.3 — host, OAuth-state
persistence, genuine auth, Slice-5 migration, the `tsp_mcp` Prisma client, Admin controls,
and the defect/capability closeouts.

**Q: Can we serve MCP directly through the existing Vercel deployment?** **Yes — this is the
recommended path and needs no new infrastructure.** The Streamable-HTTP transport is already
created **per request and stateless** (`sessionIdGenerator: undefined`, `server.connect` then
`transport.handleRequest`, torn down on `res.close`) with no long-lived SSE
(`lib/mcp/http/server.ts:144,178-191`) — so the `/mcp` call maps cleanly onto a Vercel
Node-runtime route handler. Two things must move off in-memory to make it serverless-safe:
(a) the OAuth provider's client/pending/code maps → a small Postgres-backed store; (b) the
per-IP rate-limit `Map` → either Upstash (already a pending integration) or a DB/stateless
limiter. The MCP SDK's `mcpAuthRouter`/`requireBearerAuth` are Express-shaped; we host them
inside a Node-runtime catch-all route (`app/api/mcp/[...slug]/route.ts`) via a thin
Next-Request→Node-req/res adapter, OR re-express the ~5 OAuth endpoints as native route
handlers against the same `OAuthServerProvider`. **Caveat (from doc 10):** a second Prisma
client competes for Supabase's 200-connection pool (which caused a real EMAXCONN outage on
2026-11-10), so the `tsp_mcp` client must carry `pgbouncer=true` + a tiny `connection_limit`
(1–2). A **separate stateless gateway** (doc 10's earlier recommendation) remains an OPTIONAL
future scale lever at 100×, not required for the pilot — consistent with "no additional
infrastructure unless genuinely required."

**Q: How will genuine TSP auth and OAuth work together?** Claude speaks OAuth 2.1 (DCR +
PKCE). Because the endpoint is same-origin with the app on `portal.thesalesprogressor.co.uk`,
the cleanest federation is: Claude → `/authorize` → if there is no NextAuth session,
redirect to the **real** `/login` (`lib/auth.ts`, incl. TOTP) → on return, read the real
session via `getServerSession(authOptions)` → mint the authorization code bound to that
real `User.id`. The MCP access/refresh tokens stay audience-bound (RFC 8707) and carry the
real `userId` + `sessionVersion`; **every request** re-runs `resolveMcpIdentity` (live
`User` re-read through `tsp_mcp`, `sessionVersion`/`deactivatedAt` re-check, real
`getAccessScope`). `verifyTspCredentials` is retained as the shared verifier so NextAuth and
MCP can't drift (add the missing login rate-limit + auth-event logging to the MCP path).
**CONTRADICTION TO RESOLVE (Law 6):** the privilege floor (`lib/mcp/auth.ts:116-128`,
`identity.ts:53`) bans both `@thesalesprogressor.co.uk` emails **and** `all`/`platform`
scope — which structurally blocks the founder's own `ellis@thesalesprogressor.co.uk`
superadmin account, i.e. the stated "enable for my account first" step. See Part 8, Decision B.

**Q: What migrations, roles, grants, RLS are required?** Exactly Slice 5 (doc 21), reviewed
in Part 7: (A) add the four `Mcp*` models to `schema.prisma` (additive) and reconcile with
the drafted `migrations/20261128120000_mcp_persistence.sql` (which currently has 3 of 4
tables — add `McpConfirmationEffect`); (B) a hand-authored idempotent SQL migration creating
`tsp_mcp`, the per-table GRANTs, the RLS policies, the `mcp_pt_write_guard` +
`mcp_approval_guard` triggers, and the `mcp_chain_shared` view; **plus the sender-RLS grant**
(`preferredSenderEmail` + `mcp_user_sender`, defect #1) folded in so fresh boots include it.
Staging-first (Law 3); RLS is inert for the BYPASSRLS app role, so existing behaviour is
unaffected.

**Q: How will staging comms be safely intercepted?** MCP never sends inline — it only
enqueues an `OutboundEmailQueue` row inside the restricted transaction
(`canonical-send.ts:59-78`); delivery happens later only via the hourly
`/api/cron/drain-outbound-email`. MCP rows drain through `sendChainEmail`, which honours
**`EMAIL_SANDBOX_MODE=true`** (`lib/email.ts:459,510` → SendGrid validates but does not
deliver). So: **set `EMAIL_SANDBOX_MODE=true` on the staging Vercel env** (hard interception),
AND fix the queue payload shape bug (writes `payload.subject/body`, drain reads
`payload.text/html` → empty-bodied sends; defect #8) so staging test sends actually render.
Because interception-by-convention is fragile, add an explicit `VERCEL_ENV !== 'production'`
hard stop on the MCP send path as defence-in-depth.

**Q: How will MCP be enabled / disabled / revoked via the Admin Centre?** Layered, reusing
existing patterns:
- **Global kill switch:** `MCP_ENABLED` env read at request time → instant disable, no deploy
  (toggle in Vercel). The route 404s/503s when off.
- **Per-account (pilot):** an email allowlist exactly like `EXPERIMENTAL_SHELL_EMAILS` /
  `lib/security/founder.ts` — enables the founder first, then named Boardwalk users, with
  zero schema change and instant rollback.
- **Per-agency (scale):** an `Agency.mcpEnabled Boolean @default(false)` column (same grain
  as `inHouseProgressionEnabled`), toggled from the Command Centre (superadmin-gated).
- **Revocation:** bumping `User.sessionVersion` (existing "sign out of all devices" lever)
  **already invalidates any issued MCP token** on the next request (`identity.ts`); add an
  explicit per-connection revoke (delete the DCR client / mark tokens revoked) surfaced in
  the Command Centre.

**Q: Cost at current / 10× / 100×?** The Anthropic model cost is borne by the **user's own
Claude subscription, not TSP** — TSP incurs no per-token AI cost. TSP-side cost is Vercel
function execution + Supabase compute/egress + audit/effect row storage:
- **Current (founder only):** negligible — a handful of short Node function invocations per
  session; within existing Vercel/Supabase plans.
- **10× (a few Boardwalk users):** still negligible; the only growth is `McpIntegrationAudit`
  + `McpConfirmationEffect` rows (~6/confirm) — bounded by a retention/prune job.
- **100× (~100 staff, doc 10 estimate ~1 req/sec steady):** modest. The binding constraint
  is the **Supabase 200-connection pool**, not money — the `tsp_mcp` client needs its own
  small connection budget, and at this point the OPTIONAL separate gateway becomes worth
  revisiting. Retention job becomes essential. No per-seat external cost.

**Q: Remaining security / regression / operational risks?** See Part 5.

**Q: How do we roll back or immediately disable MCP in production?** See Part 6 — primary
lever is `MCP_ENABLED=false` (instant, no deploy); the migration is additive + RLS-inert for
the app role, so it needs no rollback to make MCP safe; DROP/REVOKE scripts exist as a
last resort.

---

## Part 3 — The ordered implementation plan

Each phase is gated. Dependencies and acceptance criteria are explicit. "Essential" =
required for a safe production pilot; "Optional" items are collected in Part 4.

### GATE 0 — Decisions & pre-flight (no code)
**Depends on:** founder answers to Part 8.
**Work:** resolve the privilege-floor/founder-account decision (B); confirm hosting shape
(in-Vercel vs gateway) (A); the founder runs the read-only `SECURITY-FINDINGS.md` checks on
staging/prod (is the app/pooled role actually `BYPASSRLS`? is RLS on? Data-API/anon-key
exposure?) since the whole isolation guarantee rests on the app role being BYPASSRLS;
confirm the Supabase migration runner can `CREATE ROLE`/`CREATE POLICY`/own SECURITY DEFINER
functions in the target project.
**Acceptance:** decisions recorded in `03-adr-register.md`; SECURITY-FINDINGS results known;
Supabase capability confirmed. **No further phase starts until this gate passes.**

### Phase 1 — Finish isolated verification + close pre-integration defects (ESSENTIAL)
**Depends on:** nothing (can run now, dev-only).
**Work:**
- Fold the sender-RLS hotfix (defect #1: `preferredSenderEmail` grant + `mcp_user_sender`)
  permanently into `canonical-rls.ts` (done) **and** ensure it is in the Slice-5 migration.
- Fix the queue payload shape (defect #8) so enqueued MCP emails render text/html on drain.
- Surface per-item `delivery.state` in canonical `get_sale_activity` (defect #4) so it
  matches `server-instructions.ts` guidance.
- Re-confirm the import-ordering fix in the effects runner (defect #2) survives the prod
  runtime.
- Re-run the full dev verification sweep (`tsc`, `mcp-confirm-jest`, `mcp-canonical-verify`,
  `mcp-auth-verify`, `mcp-persist-verify`, `mcp-e2e-verify`, unit jest).
**Acceptance:** all MCP suites green; defects #1/#2/#4/#8 closed with tests; zero new unit
regressions. **Gate:** founder review of the defect closeouts.

### Phase 2 — Genuine TSP authentication (ESSENTIAL)
**Depends on:** GATE 0 (Decision B).
**Work:**
- Replace the synthetic identity picker: `/authorize` federates to the real NextAuth login
  and binds the code to the authenticated `User` via `getServerSession`.
- Promote tokens to a stable, secret-backed signer (reuse `NEXTAUTH_SECRET`/a dedicated
  `MCP_TOKEN_SECRET`); keep audience-binding + `sessionVersion`.
- Make `verifyTspCredentials` the single shared verifier; add the missing login rate-limit
  + auth-event logging to the MCP path.
- Re-base the confirm-page session on the real NextAuth session where same-origin; keep the
  CSRF + bound-actor + Claude-can't-self-approve guarantees.
- Retire `lib/mcp/auth.ts` synthetic bearer + the identity picker.
**Acceptance:** `mcp-auth-verify` passes against the real login (2FA not bypassable,
privilege floor, per-request revocation); no synthetic auth path remains reachable in deps
mode. **Gate:** founder review.

### Phase 3 — In-app serving + OAuth-state persistence + Slice-5 migration (ESSENTIAL)
**Depends on:** Phase 2; GATE 0 (Decision A + Supabase capability).
**Work (code — no deploy yet):**
- Add `app/api/mcp/[...slug]/route.ts` (Node runtime) hosting the MCP + OAuth surface;
  remove the `NODE_ENV/VERCEL` refusal; lift the Express host into the route (adapter) or
  re-express the OAuth endpoints natively.
- Move OAuth client/pending/code state to Postgres (small additive tables) + a serverless-safe
  rate limiter.
- Construct the second Prisma client from a `MCP_DATABASE_URL` (`tsp_mcp` DSN, `pgbouncer=true`,
  `connection_limit=1-2`), mirroring the `lib/command/prisma.ts` second-client precedent.
- Author Slice 5: (A) Mcp* models in `schema.prisma` + reconciled additive migration;
  (B) the hand-authored role/RLS/grant/trigger/view SQL migration (incl. sender-RLS grant).
**Acceptance (staging):** migration applies to **staging** via the existing
`scripts/vercel-db-deploy.mjs` path; **full existing-app regression green on staging**
(ordinary confirms/emails/reads unchanged — proves RLS inert for the app role);
`tsp_mcp` isolation re-verified **on staging** against the real pooler (pgbouncer ×
transaction-local GUCs proven, not just embedded-postgres); rollback scripts proven on
staging. **Gate:** founder review before any prod migration (Law 3).

### Phase 4 — Staging endpoint + native Claude connect + verify on test sales (ESSENTIAL)
**Depends on:** Phase 3 on staging; `EMAIL_SANDBOX_MODE=true` on staging.
**Work:** expose the stable staging HTTPS MCP endpoint; connect Claude natively (custom
connector, real OAuth); exercise reads + the full approval workflow (email + milestone)
against existing **staging test sales** using the real TSP login + real approval pages.
**Acceptance:** the public-endpoint approval matrix (read-only GET, unauth refused,
different-user refused, pre-approval refused, single-use, displayed==executed, both
workflows) passes on staging; all staging emails demonstrably intercepted (sandbox); audit
+ effect ledgers populate correctly. **Gate:** founder hands-on sign-off.

### Phase 5 — Admin enable/disable/revoke + kill switch + rollback drill (ESSENTIAL)
**Depends on:** Phase 4.
**Work:** `MCP_ENABLED` global switch; founder-email allowlist gate; `Agency.mcpEnabled`
column + Command-Centre toggle; per-connection revoke surfaced in the Command Centre;
document + rehearse the kill/rollback on staging.
**Acceptance:** toggling off instantly disables MCP on staging (verified); `sessionVersion`
bump revokes a live connection (verified); rollback drill executed on staging. **Gate:**
founder review.

### Phase 6 — Promote to production, founder-only (ESSENTIAL)
**Depends on:** Phases 3–5 green on staging; the Phase-8 release gates below.
**Work:** promote via the normal reviewed push/merge → `prisma migrate deploy` on prod
(additive + RLS-inert); MCP `MCP_ENABLED=true` but gated to the founder allowlist only;
`EMAIL_SANDBOX_MODE` stays appropriate for prod (real sends to the founder's own real files
only, with explicit confirmation — or kept intercepted until explicitly lifted).
**Acceptance:** founder connects his approved account (per Decision B) against production and
completes a real, human-approved action end-to-end; kill switch verified in prod. **Gate:**
explicit founder go/no-go.

### Phase 7 — Gradual Boardwalk enablement + enhancements (MIXED)
**Depends on:** Phase 6 stable.
**Work (essential for Boardwalk):** the **Boardwalk `FormTenantUser` auth seam** — a parallel
credential path + scope model, since Boardwalk users are not NextAuth `User`s and have no
`getAccessScope` equivalent (this is a distinct sub-project). Enable selected Boardwalk users
via the allowlist/flag.
**Work (optional):** see Part 4.
**Acceptance:** per-user staged enablement with monitoring; retention job live before volume.

### Boardwalk data-plane — effort estimate (grounded in the actual architecture)
From the Gate-0 reading of the real Boardwalk code (`lib/forms/auth.ts`, `lib/todo/service.ts`,
the `FormTenant`/`FormTenantUser`/`Todo*`/`TenantForm` models), not a speculative abstraction. The
MCP **control-plane is already shared** (OAuth, tokens, approvals, idempotency, audit — all keyed on
opaque actor/agency strings). What Boardwalk needs is a **parallel data-plane**, because a
`FormTenantUser` has no `User` row, no `agencyId`, no `UserRole`, and its data lives in tenant-scoped
forms/todo tables with zero MCP grants today:

1. **Realm/issuer seam** (built in Phase 2/3 regardless): a realm discriminant on the token + pluggable
   identity-verifier + scope-resolver + RLS-context-setter. ~1 slice; the thing that prevents a later rewrite.
2. **Boardwalk credential verifier + `forms-tenant` scope + per-request identity re-read** against
   `FormTenantUser` (mirror of `verifyTspCredentials`/`readIdentity`; `validateLogin` + `sessionVersion`
   already exist to reuse). ~1 slice.
3. **Boardwalk RLS/grants + a tenant GUC** (`app.tenant_id`) on the forms/todo tables, plus accepting the
   new scope kind in `withScope`'s set_config whitelist. Net-new SQL, comparable to I-1 for a new domain. ~1 slice.
4. **Boardwalk tools** (list/read forms + responses + todo projects/tasks; create/complete todo) — the
   existing sale/milestone/comms tools don't apply. ~1–2 slices.
5. **Tests + a `forms` verify script** mirroring the MCP isolation/auth/write suites. Woven in.

**Estimate: ~4–5 focused slices after the TSP pilot is live** — roughly I-1 + I-3 + I-5a re-done for the
Boardwalk domain, but **materially smaller** than the original TSP MCP because the surface is narrower
(forms + todos, no milestone state machine / comms / approval-heavy confirmation) and the entire
control-plane is reused. The **seam (item 1) is the only part that must land during the TSP build**; the
rest is a self-contained follow-on sub-project. Risk is low-to-moderate and concentrated in item 3 (new
RLS on a second data model) — the same pattern already proven for the TSP tables.

### Release gates (Phase 8 of doc 01 — fold into Phases 5–6)
Independent security review; data-minimisation/retention/DPIA + lawful basis; full
regression; failure/recovery exercise; **load test with real numbers** (pool behaviour);
kill-switch/backup/rollback verification. These are acceptance conditions for Phase 6.

---

## Part 4 — Essential vs optional

**Essential for a safe production pilot:** Phases 1–6, the Slice-5 migration, genuine auth,
in-Vercel serving, OAuth-state persistence, the `tsp_mcp` client, staging interception,
Admin enable/disable/revoke + kill switch, and the Phase-8 release gates. Defects #1/#2/#4/#8.

**Optional / future enhancements (defer; do not block the pilot):**
- Operational-visibility Admin UI (doc 19 — pending/failed effects, retry counts, worklist).
- Agency-facing integration-activity interface + director scope controls (Phase 07).
- Additional read tools: `get_pipeline_summary`, `get_priority_sales`, `search_sales`,
  `get_overdue_tasks`, `get_exchange_forecast`, document retrieval (sensitive-docs blocked).
- Task **complete/snooze** tool (currently only create) — small, high-value; promote to
  essential if the founder wants it in the pilot.
- `invite_chain_agent` tool; realtime/live UI.
- The separate stateless MCP gateway (only if 100× load or failure-isolation demands it).

---

## Part 5 — Risks & mitigations

- **Privilege-floor contradiction (security/UX):** founder's own account is structurally
  barred. Mitigation: Decision B (narrow allowlist amendment with an explicit single-agency
  scope, OR connect via a real non-privileged director account). Must be deliberate, logged,
  and never widen the `all`/`platform` ban.
- **RLS correctness on the real DB (security):** the entire isolation guarantee depends on
  (a) the app/pooled role being `BYPASSRLS` and (b) RLS actually enabled on the listed
  tables. Mitigation: GATE-0 SECURITY-FINDINGS verification + staging regression proving app
  behaviour is unchanged + `tsp_mcp` isolation re-verified on the real pooler.
- **pgbouncer × transaction-local GUCs (correctness):** only ever proven on embedded
  (direct) Postgres. Mitigation: dedicated staging verification of `set_config(...,true)` +
  scoped queries sharing one pinned connection through Supabase's transaction-mode pooler,
  with the right `pgbouncer=true`/`connection_limit` on the `tsp_mcp` DSN.
- **Connection-pool pressure (operational):** a second client against the 200-cap pool that
  already caused an outage. Mitigation: tiny `connection_limit` for `tsp_mcp`; load test at
  Phase 8; gateway as the 100× escape hatch.
- **Staging interception is convention, not a hard gate (operational/privacy):** relies on
  `EMAIL_SANDBOX_MODE` + routing through `sendChainEmail`. Mitigation: add the explicit
  `VERCEL_ENV`-based hard stop (defect-adjacent) and verify no MCP row reaches `sendEmail`.
- **OAuth-state persistence (regression):** moving in-memory maps to Postgres is new surface.
  Mitigation: additive tables, covered by `mcp-auth-verify`/`mcp-oauth-smoke` adapted to the
  persisted store.
- **Secret management:** `tsp_mcp` password + `MCP_TOKEN_SECRET` in Vercel env, never
  committed; rotation documented in `ELLIS_MANUAL_TODO`.
- **Two credential implementations drifting:** NextAuth vs MCP. Mitigation: single shared
  `verifyTspCredentials` + a test asserting parity.

---

## Part 6 — Rollback / immediate disable

1. **Instant disable (primary):** `MCP_ENABLED=false` in Vercel env — read at request time,
   the route stops serving immediately, no redeploy. Per-account allowlist is the second
   lever; `Agency.mcpEnabled=false` the third.
2. **Revoke a connection:** bump `User.sessionVersion` (existing lever) → next MCP request
   fails identity; plus explicit DCR-client/token revoke in the Command Centre.
3. **Migration rollback:** the Slice-5 migration is **additive** (new tables) + **RLS-inert
   for the BYPASSRLS app role**, so it does not need reverting to make MCP safe — disabling
   the flag is sufficient. If full removal is ever wanted, the proven DROP POLICY / REVOKE /
   DROP ROLE / DROP TABLE scripts (rehearsed on staging in Phase 5) apply, in reverse order.
4. **Comms:** `EMAIL_SANDBOX_MODE=true` halts all drained sends instantly on the target env.

---

## Part 7 — Slice 5 review verdict

Doc 21 is **sound and ready to author** when Gate 0 passes. It is additive (four new tables),
staging-first, idempotent, with RLS inert for the app role, defined acceptance gates, and a
proven-on-staging rollback. Two adjustments before execution:
1. **Add `McpConfirmationEffect`** to the drafted `20261128120000_mcp_persistence.sql` (it
   currently contains only 3 of the 4 tables) and reconcile with a `prisma migrate dev` run so
   the hand-DDL and the generated migration don't drift.
2. **Fold in the sender-RLS grant** (`preferredSenderEmail` + `mcp_user_sender`, defect #1) so
   a fresh staging/prod boot includes it (the dev DB only has it via the one-shot hotfix).
Also confirm (Gate 0) the Supabase migration runner can `CREATE ROLE`/`GRANT`/`CREATE POLICY`
and own the SECURITY DEFINER trigger functions + the superuser-owned view.
**Do not execute Slice 5 migrations yet** — they are gated behind Gate 0 + Phase 3 approval.

---

## Part 8 — Open decisions needing founder input (resolve at Gate 0)

**Decision A — Hosting shape.** Recommend **serve in-Vercel via Next route handlers** (no new
infrastructure; meets your constraint), with OAuth state in Postgres and a tiny `tsp_mcp`
connection budget. The separate stateless gateway stays an optional 100×/failure-isolation
lever. Confirm in-Vercel, or ask for the gateway now.

**Decision B — Founder account vs the privilege floor.** Your own
`ellis@thesalesprogressor.co.uk` superadmin account is currently barred by the MCP privilege
floor (TSP-email ban + `all`/`platform` refusal). Options:
  1. **Narrow allowlist amendment** — permit your specific founder email to connect, bound to
     an explicit **single-agency** scope (not `all`/`platform`), reusing the email-allowlist
     pattern. Keeps "my own account," but is a deliberate security-floor change to log.
  2. **Connect via a real non-privileged director account** in a real/TSP-internal agency —
     no floor change; passes as-is; but not literally your superadmin login.
Recommend 1 if "my own account" is literal, with the scope binding making it safe; otherwise 2.

**Decision C — Task complete/snooze tool in the pilot?** Small, high-value; currently only
`create_task` exists. Include in Phase 1/2 (essential) or defer (optional)?

**Decision D — Production send policy for the founder pilot (Phase 6).** Keep sends
intercepted in prod initially (safest), or allow real sends only on your own real files with
per-send confirmation? Recommend intercepted until you explicitly lift it.

---

## Part 9 — Gate 0 findings & plan amendments (2026-11-28)

Gate-0 read-only investigation (authorised) confirmed the approach and surfaced several
**material corrections**. These update the plan; new decisions are logged as ADR-016…024.

### 9.1 Founder access (Decision B) — RESOLVED in principle
- `ellis+boardwalk@thesalesprogressor.co.uk` is blocked **only** by the blanket domain ban
  (`lib/mcp/auth.ts:125`), **not** by scope. It is **not** in the hybrid admin/superadmin
  allowlists (those are the literal `ellis@…`, no plus-stripping). It **is** in
  `FOUNDER_EMAILS` (`founder.ts:15`) but that list is only a Progressor-Network surface gate —
  it never confers privileged scope.
- Privilege is **role/allowlist-driven, never domain-driven**. So the domain ban is over-broad.
- **Amendment (ADR-019):** replace the domain ban with `isHybridAdminEmail`/`isHybridSuperadminEmail`
  + the unchanged `ALLOWED_ROLES` role floor + the unchanged `all`/`platform`/`demo` scope floor.
  This lets the non-privileged pilot account through while keeping every privileged path barred.
  No separate auth mechanism for the test account (founder requirement honoured).
- **Enablement:** per-agency `Agency.mcpEnabled @default(false)` via the existing
  `updateAgencyChaseStreamAction`/`AgencyAutomationControls` Command-Centre pattern; a per-user
  toggle (net-new, on the agency People listing). Default-deny confirmed.
- **Blocker:** confirm the account's **live DB role** is non-privileged (director/negotiator/
  viewer/sales_progressor) on prod, and create an **equivalent non-privileged staging test
  account** (staging has no such account yet). Live-DB read + a staging write — needs go-ahead.

### 9.2 Kill switch (Decision D.1) — CORRECTED
- **Verified: a Vercel env-var change does NOT affect running deployments without a redeploy.**
  The earlier `MCP_ENABLED` env assumption was wrong (and no such flag exists in code today).
- **Amendment (ADR-020):** the runtime kill switch is a **DB flag read per request** —
  `SystemSetting.mcpEnabled` (mirroring the proven `aiEnabled()` pattern: short TTL + an
  `MCP_GLOBAL_DISABLE` env break-glass), toggled from the Command Centre, **default-deny**.

### 9.3 Staging/production comms safety (Decisions D, D.5) — CORRECTED, now stricter
- **"Enqueue-only" is FALSE for milestone confirmation.** The FULL client-notification effect
  fires **inline**: web-push to client devices (`push.ts`, no staging/env gate — only VAPID
  presence), **inline SendGrid** to agents/progressors (`sendAgentEmail`→`sendEmail`), and a
  legacy inline client fallback for no-`emailCopy` milestones. Client milestone *emails* and
  bespoke MCP emails are enqueue-only; the rest are not.
- **`sendEmail` ignores `EMAIL_SANDBOX_MODE`** — only `sendChainEmail` honours it. There is **no
  `VERCEL_ENV`-based hard send gate** anywhere. `isDemo` won't save us — the rich test seed sets
  `isDemo:false` deliberately.
- **A milestone confirmed via MCP produces the same customer-facing side effects as a human
  confirm.** So "intercept MCP comms but not production comms" (founder D) **cannot** rely on
  `EMAIL_SANDBOX_MODE` alone.
- **Amendment (ADR-021):** add an **MCP-specific** `MCP_DELIVERY_MODE` (intercept|live) honoured
  by the MCP effects runner + MCP email/push paths, independent of normal prod comms, with a
  controlled flip to live. **Staging hard-safety stack:** `EMAIL_SANDBOX_MODE=true` + VAPID keys
  unset on staging + the MCP delivery-mode gate + MCP routes only ever through
  `sendChainEmail`/the generic drain (never `sendEmail`/`AGENT_COMPOSE_TYPE`). Phase 4 must
  **verify every pathway** (email both paths, web-push, inline agent/retention sends, chain) is
  intercepted before the founder connects.

### 9.4 Task management (Decision C) — SCOPED
- `ManualTask`: complete = `status:done` (auto `completedAt`); reschedule/snooze = `dueDate`
  mutation; amend = `title`/`notes`. The logic **already exists** as canonical services
  (`updateManualTask`/`updateManualTaskAsProgressor`/`updateInternalManualTask`).
- **Gap:** those services don't accept an injectable `tx`; add a trailing `db = prisma` param and
  await `touchLastActivity` when injected (mirroring `createManualTask`). MCP mirror =
  `updateInternalManualTask(id, scope, viewerId, data, db)` (MCP tasks are `isInternalSelfAssigned`).
- **RLS:** `ManualTask` grant is SELECT/INSERT only — **add UPDATE grant + an UPDATE policy**
  (USING + WITH CHECK, parent-visible); keep DELETE withheld. New MCP tools reuse the
  audit+idempotency pattern, populating `before`/`after` on the audit row.

### 9.5 Boardwalk (Decision D.2) — SEAM NOW, DATA-PLANE DEFERRED
- Verdict: **NOT accommodatable as a mere new scope without a seam.** MCP hard-assumes a NextAuth
  `User`/`agencyId` end-to-end. The control-plane (tokens/approvals/idempotency/audit) is reusable;
  identity/scope/RLS/data is a parallel build.
- **Amendment (ADR-023):** build the realm/issuer discriminant + pluggable identity-verifier +
  scope-resolver + RLS-context-setter **now** (Phase 2/3); defer the Boardwalk data-plane. This
  avoids a later rewrite without implementing Boardwalk yet.

### 9.6 Emergency stop & revocation (Decision D.4) — DEFINED (ADR-022)
Two tiers, each with defined state semantics:
- **Connection revocation (one user):** `sessionVersion` bump + DCR-client revoke → tokens fail
  next request (stateless tokens, 10-min access / 8-hr refresh, caught by the per-request
  `sessionVersion` re-check; no blacklist needed). Pending approvals age out (15-min propose /
  5-min execute TTL); **already-committed confirms stand** (they were authorised). Unrelated
  workflows untouched.
- **Emergency suspension (global):** the DB flag gates the MCP entry + write/confirm tools **and**
  the MCP effects runner + the drain's MCP email-type handling — so no further MCP side effects
  fire. Queued MCP emails are held (resume/cancel on explicit decision). Canonical consistency
  preserved (effects atomic/idempotent).
- **Note:** disabling the MCP *entry alone* does NOT stop the effects runner or the email drain
  (they live outside `lib/mcp/**`); the flag must gate those too.

### 9.7 Quantified cost model (Decision D.3) — replaces "negligible"
Assumptions: 100 logical tool-calls/user/working-day × 22 days; ×4 HTTP amplification; per-op DB
cost from code — read ≈ 6 statements/1 tx (+3 identity), low-risk write (send_email) ≈ 17
statements/3 tx (+3), **confirm_milestone ≈ 25–40 statements/3–4 tx (+3)** (the heavy op, long
interactive-tx connection hold); Anthropic inference **£0 to TSP** (on the user's Claude plan);
Supabase pooler cap 200, `connection_limit` currently 3 app-wide. **Serverless note (founder):**
total MCP DB connections = **warm-instances × the `tsp_mcp` `connection_limit`** — not a global
cap — so `tsp_mcp` gets `connection_limit=1` and we watch instance fan-out.

| Tier | Users | Logical calls/mo | HTTP req/mo (×4) | Peak concurrent MCP DB conns | Storage growth (audit+effects) | Incremental £/mo (TSP) |
|---|---|---|---|---|---|---|
| **Current (founder pilot)** | 1 | ~2,200 | ~8,800 | 1 (single instance) | ~2.5k rows/mo | **~£0** (within existing Vercel Pro + Supabase) |
| **10× (Boardwalk pilot)** | ~10 | ~22,000 | ~88,000 | a few (≈1 req/s peak) | ~25k rows/mo | **~£0–low single digits** |
| **100×** | ~100 | ~220,000 | ~880,000 | ~1 req/s steady; watch instance × conn_limit vs the 200 pool | ~250k+ rows/mo → **retention job essential** | **low-to-mid tens of £** (Vercel invocations + Supabase compute; still no AI cost) |

The binding constraint is **DB connection-seconds against the 200 pool**, not money. Figures are
planning estimates; **validated during the Phase-8 staging load test** (instance fan-out,
connection hold under concurrent confirms, pooler behaviour) before production sign-off.

**Per-request overhead now counted (founder note).** Every MCP request carries fixed overhead on
top of the tool's own work, which the table above includes: (a) **identity re-verification** —
`resolveMcpIdentity` runs its own restricted transaction = 2 `set_config` + 1 `SELECT "User"` (~3
statements) on EVERY request; (b) **runtime access controls** — the DB-backed kill switch
(`SystemSetting.mcpEnabled`, ~10s-cached like `aiEnabled()`) + the per-agency/per-user enable check
add ~0–2 short reads per request (mostly served from the short cache, so amortised ≪1 uncached read/
request). So a *read* costs ~6 + 3 (identity) ≈ 9 statements / 2 tx; a *confirm* ~25–40 + 3. At the
100× tier (~1 req/sec steady) the identity read alone is ~1 extra `User` SELECT/sec — negligible
against existing cron/app load, but it is a **real, per-request** cost and is what the load test
must measure for connection-hold, not just tool execution.

### 9.8 Outstanding improvements (Decision D.6) — folded into Phase 1
- **Delivery-status visibility:** surface per-item `delivery.state` in canonical
  `get_sale_activity` (defect #4 — today the guidance references a field the canonical read
  doesn't return).
- **Recorded-vs-verified milestone guidance:** tighten the contextual strings so "complete" ≠
  "client emailed" ≠ "delivered" is unambiguous (recorded vs externally-verified).
- **Internal ID presentation:** stop surfacing raw cuids (saleId/approvalRef) to the user; present
  friendly references.
- **Agency-specific drafting context:** email drafting uses the agency's authorised sender/voice/
  context (the sender resolution already exists; extend the drafting context).

### 9.9 Production readiness (Decision D.7) — ADR-024
Canonical impl = **verified-in-isolation only**. Release sign-off requires staging-infra
verification (auth, pooler × GUCs, workflows, regression) **and** an explicit triage of the 6
pre-existing failing non-MCP suites so none masks a regression.

---

## Part 10 — Remaining Gate-0 blockers (need founder go-ahead)

These require either a live DB connection or a decision; I will not proceed without explicit approval.

1. **Live read-only pre-flight (staging, then prod with separate approval):**
   - Is the app/pooled DB role actually `BYPASSRLS`? Is RLS enabled on the target tables? (The
     entire isolation + "RLS inert for the app" guarantee rests on this — ADR-005/024.)
   - Can the Supabase migration runner `CREATE ROLE`/`CREATE POLICY`/own `SECURITY DEFINER`
     functions + a superuser-owned view in the target project?
   - The live DB **role + agency scope** of `ellis+boardwalk@thesalesprogressor.co.uk` on prod.
   - I can run these as read-only SQL on **staging** on your go-ahead; the **prod** account check
     I'll present for you to run or explicitly authorise.
2. **Decision: ADR-019 floor amendment** (role/allowlist-based, preserving superadmin/platform
   exclusion) — approve to implement in Phase 1.
3. **Decision: create an equivalent non-privileged staging test account** (needs a staging write).
4. **Confirm the two-tier stop (ADR-022) + MCP-specific interception (ADR-021) design** is acceptable.

---

## Part 11 — Precise Phase 1 implementation scope (isolated/dev only — for approval)

Phase 1 = founder rollout steps 1–2 ("complete remaining isolated verification" + "address
outstanding capabilities/defects"). **All dev-DB verifiable; no staging, no migration, no deploy,
no commits/pushes.** Precise scope:

**1A — Defect closeouts**
- Fold the sender-RLS grant permanently into `canonical-rls.ts` (done) and ensure it's in the
  Slice-5 migration draft (defect #1).
- Fix the queue payload shape so enqueued MCP emails render text/html on drain (defect #8).
- Re-confirm the effects-runner import-ordering fix survives (defect #2).

**1B — Task management (Decision C)** — create / complete / amend / reschedule / snooze on manual
tasks via canonical services:
- Add injectable `db` param to `updateInternalManualTask` (+ siblings as needed); await
  `touchLastActivity` when injected.
- New `canonical-write.ts` functions + MCP tools (`complete_task`, `amend_task`,
  `reschedule_task`, `snooze_task`) reusing the audit (`before`/`after`) + idempotency pattern.
- Add `ManualTask` UPDATE grant + UPDATE RLS policy (dev `canonical-rls.ts`; mirrored into Slice-5
  later). Permission = `updateInternalManualTask`'s in-scope ownership rule.

**1C — Contextual guidance + delivery visibility (Decision D.6)**
- Surface per-item `delivery.state` in canonical `get_sale_activity` (defect #4).
- Tighten recorded-vs-verified milestone guidance strings.
- Replace raw internal IDs in user-facing tool output with friendly references.
- Extend email drafting with agency-specific context.

**1D — Privilege-floor amendment (Decision B / ADR-019)** — role/allowlist-based exclusion in
`assertNonPrivileged`; preserve `ALLOWED_ROLES` + the scope floor. (Requires ADR-019 sign-off.)

## Part 13 — Revised sequencing (Option B, founder 2026-11-29)

Phase 2 (genuine auth) and the auth-critical slice of Phase 3 (in-app serving) are **merged**:
genuine NextAuth federation is implemented **inside the real Next.js app**, not in the standalone
Express harness (which can't host a NextAuth session). See ADR-025. The rest of Phase 3 (operational
UI, extra tools, agency controls, full staging cutover, the staging/prod role migration) stays gated.

**Prerequisites identified before any in-app code lands (ADR-026):** persistent OAuth state (two
additive Postgres models, applied to the local isolated DB only for now), the restricted `tsp_mcp`
role + RLS on the local isolated DB, a local `MCP_TOKEN_SECRET`, and a local `next dev` + isolated-DB
+ TOTP + Playwright verification environment. Login rate-limit / TOTP / account-status / audit are
all inherited from NextAuth's existing `/login` (we federate to it), so no new credential endpoint or
rate-limit infra is introduced. **Awaiting founder confirmation that the two additive OAuth-state
models + local role/RLS are within the approved minimum before building.**

**Phase 1 acceptance:** `tsc` clean; `mcp-confirm-jest`, `mcp-canonical-verify`, `mcp-auth-verify`,
`mcp-persist-verify`, `mcp-e2e-verify`, unit jest all green with new coverage for the task tools,
delivery-state, and the floor amendment; zero new unit regressions. **Gate:** founder review before
Phase 2 (genuine auth).

**Explicitly NOT in Phase 1:** genuine auth (Phase 2), in-app route + OAuth-state persistence +
Slice-5 migration (Phase 3), staging deploy/connect (Phase 4), Admin controls + kill switch +
emergency-stop (Phase 5), Boardwalk data-plane (deferred). The DB-backed kill switch, MCP delivery
mode, realm seam, and the migration are later phases — Phase 1 changes nothing on staging or prod.

## Part 16 — Staging deployment DONE + verified (2026-11-29)

Phases 3–5 are **live on staging** and fully verified. No production change was made.

**What was deployed/applied (staging only):**
- The consolidated, **staging-clean** role/RLS migration (`migrations/staging_mcp_consolidated.generated.sql`,
  emitted from the authoritative source with assertions that no dev role / dev password can leak):
  restricted `tsp_mcp` role (LOGIN, **NOBYPASSRLS, NOINHERIT**, password set out-of-band), the four
  `Mcp*` persistence tables, RLS + least-privilege grants + the two guard triggers + `mcp_chain_shared`
  view. The app role (`postgres`) keeps BYPASSRLS, so RLS is **inert for the whole existing app**.
- Staging-branch-scoped Vercel env (Preview · `staging` only, not broad Preview, not production):
  `MCP_TOKEN_SECRET`, `MCP_DATABASE_URL` (tsp_mcp via the transaction pooler, `connection_limit=1`),
  and `EMAIL_SANDBOX_MODE=true`.
- Rotated the exposed staging test-account password (`ellis+boardwalk@…`, sessionVersion bumped).

**Verified (16 end-to-end checks on the live deployment + 8 DB-level isolation checks):** existing-app
regression (reads unaffected); `tsp_mcp` authenticates via the Supabase transaction pooler; fail-closed
with no context; agency scope sees **exactly** its non-demo rows; cross-tenant read **and** write refused
(RLS + trigger); transaction-local GUCs do not leak across pooled backends; concurrent scopes isolated;
genuine DCR → NextAuth login → PKCE authorize → token; MCP `initialize`/`tools/list` (19 tools)/`list_sales`
returning scoped data; audience binding (wrong `aud` → 403); per-user disable is instant; connection
revocation (401); global suspension after the 10 s cache (503); refresh rotation + replay → connection
revoked; bounded load (12 req @ ~2/s, max 405 ms, pooled connections stayed at 1). Delivery is forced
`intercept` on staging by code (`VERCEL_ENV !== production`), **non-overridable** by the DB setting, and
`EMAIL_SANDBOX_MODE=true` is the belt-and-braces so no external comms can leave staging on any pathway.

**Final staging state:** MCP enabled globally + **Hartwell & Partners** agency + the founder's
`ellis+boardwalk` account only; everything else default-deny; delivery `intercept`. Awaiting the founder's
native-Claude hands-on acceptance test before any production promotion (Phase 6).

## Part 17 — Customer-facing product polish (RECORDED — NOT STARTED)

Recorded at founder instruction on 2026-11-29; **do not begin until the deployed functionality is
personally tested and the founder gives the go-ahead.** Objective: a polished, finished product
demonstration for **Nick and Jack on 11 December 2026**. This phase is **presentation/UX only** — it
changes no MCP functionality, logic, permissions, workflows or data, and follows the forward TSP Liquid
Glass system + the Apple-grade quality bar (CLAUDE.md). Four workstreams:

1. **Connected Intelligence onboarding** — the first-run explanation + connect journey a customer follows
   to link Claude (what it is, what it can see/do, the `sales:read` scope, how to connect from Claude
   desktop), in-product rather than via a hand-held script.
2. **Canonical authorisation + approval pages** — the OAuth authorize/consent screen and the
   `confirm-action` approval pages promoted from functional to canonical, branded, accessible surfaces
   (currently minimal). These are the moments the customer sees Claude asking for access / confirmation.
3. **Customer connection management** — a customer-facing view of their active Connected Intelligence
   connection(s): what's connected, when last used, and a self-serve disconnect/revoke — mirroring the
   Command-Centre revoke but in the agent app, scoped to the customer's own connection.
4. **Consistent light/dark mode** — both themes as first-class peers across all of the above (per the
   quality bar), not a naive inversion.

**Gate:** founder go-ahead after the hands-on staging test. **Still out of scope:** the Boardwalk
data-plane (Phase 7) and any production promotion (Phase 6).
