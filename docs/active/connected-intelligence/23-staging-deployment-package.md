# 23 — Staging deployment package (Phase 3B) + verification plan (3C)

**Status: PREPARATION ONLY — awaiting the founder's approval at the staging deployment
gate.** No live migrations, no staging/prod writes, no config changes, no commit/push/
merge/deploy have been or will be executed until the consolidated package is approved.
Date: 2026-11-29.

This is the package to review before we deploy MCP to staging via the NORMAL workflow
(`git push origin staging:master` path + `scripts/vercel-db-deploy.mjs`), reusing the
existing Vercel + Supabase infrastructure — no separate MCP infrastructure.

---

## Part A — Exact migration & deployment sequence

1. **Isolate the MCP commit (file-scoped — NEVER `git add -A`).** The working tree
   contains substantial unrelated WIP + dangerous temp scripts (Part I). Stage ONLY the
   MCP files (Part I list) with explicit paths, `git commit --only`, status pre-flight.
2. **Deploy the branch to staging** (normal workflow). `scripts/vercel-db-deploy.mjs`
   runs `prisma db push --accept-data-loss` on staging preview, applying the **additive**
   Prisma schema (Part B): the two OAuth models + the four default-deny control columns.
   MCP stays OFF (all flags default false; delivery default 'intercept').
3. **Provision the `tsp_mcp` role password out-of-band** (secret store → Supabase):
   `ALTER ROLE tsp_mcp PASSWORD '<MCP_DB_PASSWORD>';` (never in a committed file).
4. **Apply the consolidated SQL migration** (Part C) in the Supabase SQL editor against
   **staging** — `migrations/staging_mcp_consolidated.generated.sql` (idempotent), AFTER
   stripping the two dev-password `CREATE ROLE` lines it inherits from the dev runner
   (flagged in the file). Creates the Mcp* persistence tables, `tsp_mcp` grants + RLS +
   triggers + the `mcp_chain_shared` view + the OAuth-table REVOKE.
5. **Set staging env/secrets** (Part D). Crucially `EMAIL_SANDBOX_MODE=true`, VAPID unset,
   `MCP_TOKEN_SECRET`, `MCP_DATABASE_URL` (tsp_mcp DSN). `VERCEL_ENV=preview` on staging
   forces delivery `intercept` regardless of the DB flag (hard fail-closed).
6. **Run the 3C verification sequence** (Part J) on staging.
7. **Enable for the founder test account only** via the Command Centre (`/command/mcp`):
   global ON + "Hartwell & Partners" agency ON + the `ellis+boardwalk` user ON. Delivery
   stays `intercept`.
8. **Promotion to production remains separately gated** (not in this package).

---

## Part B — Additive schema changes (via prisma db push / migrate deploy)

New **models** (new tables only, zero change to existing tables):
- `McpOAuthClient`, `McpOAuthGrant` (OAuth control plane; codes/refresh hashed).

New **columns** (all default-deny / safe defaults; additive):
- `SystemSetting.mcpEnabled Boolean @default(false)`, `SystemSetting.mcpDeliveryMode String @default("intercept")`
- `Agency.mcpEnabled Boolean @default(false)`
- `User.mcpEnabled Boolean @default(false)`

Already present on staging/prod (verified at Gate 0): `OutboundEmailQueue @@unique([emailType, sourceId, recipientContactId])`.

The Mcp* persistence tables (`McpApproval`, `McpIdempotencyKey`, `McpIntegrationAudit`,
`McpConfirmationEffect`) are NOT Prisma models — created by the Part-C SQL.

## Part C — Restricted role, grants, RLS, triggers, view (consolidated SQL)

`migrations/staging_mcp_consolidated.generated.sql` — generated from the authoritative
dev runners (`lib/mcp/db/mcp-persistence.ts` + `lib/mcp/db/canonical-rls.ts`), the exact
SQL every verify script exercises. Contents: `CREATE ROLE tsp_mcp` (NOBYPASSRLS NOINHERIT
LOGIN); the Mcp* persistence tables + their RLS + the `mcp_approval_guard` trigger + the
OAuth-table `REVOKE`; per-table grants + RLS policies for the canonical tables
(`PropertyTransaction` FOR ALL + `mcp_pt_write_guard`; parent-visible child reads; the
confirmation-write set; comms tables; the `preferredSenderEmail` grant + `mcp_user_sender`;
the `ManualTask` UPDATE policy); the `mcp_chain_shared` view. **Pre-apply review:** strip
the two dev-password `CREATE ROLE tsp_app/tsp_mcp ... PASSWORD '..._pw'` lines (flagged).
Regenerate anytime with `npx tsx scripts/mcp-emit-migration.ts`.

## Part D — Environment variables & secrets (staging)

| Var | Value (staging) | Purpose |
|---|---|---|
| `MCP_TOKEN_SECRET` | new random ≥32 chars, **≠ NEXTAUTH_SECRET** | signs MCP access/refresh JWTs (fail-closed if unset/equal) |
| `MCP_DATABASE_URL` | `postgresql://tsp_mcp:<pw>@<pooler-host>:6543/postgres?pgbouncer=true&connection_limit=1` | restricted-role client |
| `EMAIL_SANDBOX_MODE` | `true` | SendGrid validate-only on `sendChainEmail` (defence-in-depth) |
| VAPID keys | **unset** on staging | web-push no-op (fail-closed) |
| `MCP_PUBLIC_BASE_URL` | staging HTTPS origin | OAuth issuer/audience + approval links |
| `MCP_GLOBAL_DISABLE` | unset (DB flag is default-off) | env break-glass available if needed |

The `tsp_mcp` DB password is a secret (set on the role in step 3 + in `MCP_DATABASE_URL`).

## Part E — Supabase pooled-connection configuration

MCP uses a SECOND Prisma client (`McpPrisma`) on `MCP_DATABASE_URL`. It MUST carry
`pgbouncer=true` (transaction-mode pooler, port 6543) and `connection_limit=1` so MCP adds
at most 1 pooled connection per warm instance (serverless instance multiplication — total =
warm-instances × 1). The restricted-role model depends on `set_config(..., true)` + the
scoped queries sharing ONE pinned connection inside a Prisma interactive transaction, which
the transaction-mode pooler supports; **this is the #1 thing to re-verify on the real pooler
(Part J.1)** — it has only ever run on direct embedded postgres.

## Part F — Existing-application compatibility assessment

- **RLS is inert for the app role:** the app/pooled role is `BYPASSRLS` (confirmed at Gate 0:
  the staging `postgres` role has `rolbypassrls=true`). Enabling RLS + policies only gates
  `tsp_mcp`; ordinary app queries are unaffected. **Must be re-proven by a full staging
  regression (Part J.7).**
- **Additive only:** no existing table/column is altered or dropped; no existing query path
  changes. The control columns default-deny, so MCP is fully OFF until toggled.
- **Comms untouched:** the ADR-021 gates are MCP-specific — the effects runner is only the
  MCP runner; the drain hold only matches `MCP_*` emailTypes; the `isMcpDeliveryLive()` read
  wraps only MCP paths. Non-MCP emails/confirms are unaffected.
- **Middleware:** the matcher now excludes `.well-known`, `api/mcp`, `confirm-action` (they
  self-handle auth). No other route's gating changes.

## Part G — Migration pre-flight + post-migration verification

**Pre-flight (staging, read-only):** confirm the app/pooled role is still `BYPASSRLS` + RLS
is currently OFF on the target tables (re-run the Gate-0 read-only checks); confirm the
Supabase migration role can `CREATE ROLE`/`CREATE POLICY`/own SECURITY DEFINER functions
(Gate-0 confirmed `postgres` has `rolcreaterole` + owns the tables); back up / snapshot.
**Post-migration (staging):** `tsp_mcp` exists (NOBYPASSRLS NOINHERIT); the Mcp* tables +
policies + triggers + view exist; `tsp_mcp` is DENIED on `McpOAuthClient`/`McpOAuthGrant`;
a spot ordinary milestone-confirm + email still behave exactly as before (RLS inert); then
the Part-J sequence.

## Part H — Rollback & emergency suspension

- **Instant disable (no deploy):** Command Centre `/command/mcp` → Emergency suspend (sets
  `mcpEnabled=false` + `mcpDeliveryMode=intercept`, read per-request). Or env break-glass
  `MCP_GLOBAL_DISABLE=true`. Default-deny means MCP is off unless explicitly on.
- **Connection revocation:** revoke one connection (grant) or all for a user from
  `/command/mcp`; plus the per-request `sessionVersion` re-check.
- **Held-state semantics (ADR-022):** on suspension, in-flight confirmations still complete
  their INTERNAL effects (cc_events/status_flip/onward_cascade) so nothing is left
  inconsistent; EXTERNAL effects are HELD (status `held`, terminal, NOT re-claimed) and
  queued MCP emails are held at the drain — so nothing delivers, and nothing auto-fires on
  resume (held effects require an explicit release; pending approvals expire at their TTL).
- **Migration rollback:** the migration is additive + RLS-inert for the app role, so
  disabling the flag is sufficient to make MCP safe. Full removal (last resort, rehearse on
  staging): `DROP POLICY`/`REVOKE`/`DROP TRIGGER`/`DROP VIEW`/`DROP ROLE tsp_mcp`/`DROP TABLE`
  the Mcp* tables, in reverse dependency order; the additive columns can be left (harmless).

## Part I — Working-tree review & deployment risks

The branch `staging` tree mixes the (never-committed) MCP work with unrelated WIP. **The MCP
deploy MUST be a file-scoped commit** of only:
- `lib/mcp/**`, `lib/services/mcp-controls.ts`, `lib/services/mcp-confirm/**`
- `app/api/mcp/**`, `app/.well-known/oauth-*/**`, `app/confirm-action/**`,
  `app/command/(protected)/mcp/**`, `app/actions/mcp-admin.ts`
- `components/command/mcp/**`
- MCP-touched shared files — **diff-review each to confirm the change is MCP-only**:
  `middleware.ts`, `prisma/schema.prisma`, `lib/email/outboundQueue.ts`,
  `lib/security/totp.ts`, `lib/services/manual-tasks.ts`, and the earlier-slice shared
  services (`lib/services/milestones.ts`, `portal.ts`, `milestone-confirm-notify.ts`,
  `summary.ts`, `transaction-notes.ts`, `activity.ts`, `lib/email/agency-sender.ts`,
  `app/api/milestones/route.ts`)
- `docs/active/connected-intelligence/**`, `__tests__/mcp/**`, `e2e/mcp-auth-roundtrip.spec.ts`,
  `scripts/mcp-*`, `scripts/e2e-server-only-*.mjs`
- `docs/SCRIPTS_REGISTRY.md` / `docs/active/ELLIS_MANUAL_TODO.md` entries for the new scripts.

**MUST EXCLUDE (unrelated WIP):** `components/proposal/**` (+ deleted sections),
`app/proposal/**`, `lib/proposal/**`, `app/dev/**`, `docs/design-system/**`,
`components/agent/*WelcomeModal*`, `components/dictation/**`, `components/ui/InfoTip.tsx`,
`components/account/client-portal/AgentDemoLink.tsx`, `tsconfig.json`, `jest.config.ts`
changes NOT required by MCP — unless individually confirmed MCP-necessary.

**DELETE / never commit (DEPLOYMENT HAZARD):** three untracked root scripts that are NOT
git-ignored and would be swept by `git add -A`:
- `_tmp_seed_prod_mbw.cjs` — **seeds PRODUCTION** (one-shot, meant to be deleted).
- `_tmp_read_prod.cjs` — reads production.
- `_mig_dryrun.mjs` — reads production (Boardwalk CSV dry-run).
These must be removed (or git-ignored) before any `git add`; they are unrelated to MCP and
must never reach a commit/deploy.

## Part J — Staging verification sequence (3C)

1. **Pooler × transaction-local GUC** — run `mcp-canonical-verify` semantics against the
   real pooler via `MCP_DATABASE_URL` (pgbouncer=true, connection_limit=1): confirm
   `set_config(...,true)` + scoped reads share one pinned connection and RLS isolates.
2. **Cross-tenant isolation** through the real `tsp_mcp` connection: agency-A token cannot
   read/write agency-B sales; out-of-scope = DB-refused.
3. **Vercel multi-instance OAuth persistence** — DCR on one instance, token exchange on
   another (persisted grant, no in-memory dependency); confirm across cold starts.
4. **Concurrent code redemption + refresh rotation** — the `mcp-oauthstore-verify` scenarios
   against staging (atomic single-use; replay→revoke).
5. **Connection budget + realistic load** — see Part K limits.
6. **Runtime enablement + emergency suspension** — toggle global/agency/user from
   `/command/mcp`; confirm a per-request effect within the cache TTL (no redeploy); emergency
   suspend halts new calls + holds effects/emails.
7. **Existing-app regression** — full regression green on staging (proves RLS inert).
8. **Native Claude connector registration** against the staging HTTPS domain (the public
   endpoint + OAuth discovery/DCR/authorize/token).
9. **Genuine auth** with the existing staging test account (`ellis+boardwalk`, TOTP).
10. **End-to-end operational test** against the 118 Hartwell & Partners test sales: reads,
    task tools, preview→approve→execute (email intercepted), milestone preview; verify the
    Command-Centre visibility (connections, approvals, audit, held effects).

## Part K — Cost projections + explicit load-test limits

TSP-side cost (Anthropic inference is on the user's Claude plan = £0 to TSP). Per-request
overhead measured in code: a read ≈ 9 statements/2 tx (incl. the ~3-statement identity
re-read) + 2 control reads (≤1 uncached, 10s-cached); a confirm ≈ 25–40 statements. Steady
MCP load at 100 staff ≈ ~1 req/sec (doc 10).

| Tier | Users | MCP req/mo | Peak concurrent tsp_mcp conns | Storage growth | Incremental £/mo |
|---|---|---|---|---|---|
| Founder pilot | 1 | ~2k | 1 | ~2.5k rows | ~£0 (within existing Pro/Supabase) |
| 10× (Boardwalk) | ~10 | ~90k | a few | ~25k rows | ~£0–low single digits |
| 100× | ~100 | ~880k | ~1 req/s; watch instances × connection_limit vs 200-pool | ~250k+ rows → retention job essential | low-mid tens of £ |

**Explicit load-test LIMITS (to avoid unnecessary expenditure):** cap the staging load test
at **≤ 5 req/sec sustained for ≤ 10 minutes**, single region (`dub1`), using the isolated
test account on the 118 test sales only, **delivery mode = intercept** (no real sends),
`connection_limit=1` on the MCP client. The goal is to measure connection-hold + pooler
behaviour + instance fan-out — NOT a stress test. Abort if pooled connections approach the
200 cap. No read replicas / no new infra for the pilot (doc 10 §7).

## Part L — Staging test-account password rotation (prepared)

The previously-exposed `ellis+boardwalk@thesalesprogressor.co.uk` (staging) password must be
rotated (procedure in `ELLIS_MANUAL_TODO.md`): set a fresh password from the staging Supabase
SQL editor using `crypt('<new-pw>', gen_salt('bf',10))` (no plaintext through any file) and
bump `sessionVersion` to revoke existing sessions/MCP tokens. Do this before the staging
connector test. (Note: the local-verification TOTP account `pilot.totp@fic.example` lives
only on the disposable embedded DB and never reached staging.)
