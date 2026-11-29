# 03 — Architecture Decision Register

Significant decisions for Connected Intelligence. **Status: `PROPOSED`** unless marked otherwise — Phase 02 presents these for review; none is approved for build. Each records: context, the decision, why it's necessary, what already exists, what changes, and the consequence of *not* making it (per founder instruction).

Legend: `PROPOSED` (awaiting founder decision) · `DIRECTION` (agreed in the playbook/approval) · `OPEN` (needs a founder choice or a live verification).

---

### ADR-001 — Thin, stateless, provider-independent gateway with no direct DB connections · `DIRECTION`
**Context:** 200-client pooler ceiling (2026-11-10 outage); must not add DB pressure; must be disableable without affecting TSP.
**Decision:** a separate stateless MCP gateway (OAuth RS + transport + rate-limit + audit) that calls back into TSP's scoped service layer; zero direct DB connections.
**Necessary because:** a high-RPS gateway on the shared Prisma pool re-opens the outage; a separate surface gives failure isolation + a clean kill switch.
**Exists:** the scoped service layer; nothing MCP. **Changes:** new gateway surface. **If not:** connection-exhaustion risk + MCP coupled to app availability. (doc 04, 10)

### ADR-002 — OAuth via a maintained AS that federates to our NextAuth login · `PROVISIONAL-AGREED`
**Decision:** use a **maintained** OAuth 2.1 AS (lead candidate `workers-oauth-provider` if the gateway is a Cloudflare Worker; Ory Hydra self-hosted; or a managed MCP-OAuth vendor — Stytch Connected Apps / Scalekit / Auth0). The AS **federates user authentication to the existing NextAuth login** (the user logs into TSP as normal). Tokens short-lived, audience-bound; resource-server validation via the MCP SDK helpers. **Do not hand-roll an AS.**
**Necessary because:** the founder's correction — NextAuth login ≠ a full AS; we must use established libraries/standards, not bespoke security. Reusing the login keeps identity authoritative without reimplementing OAuth crypto/JWKS/registration.
**Updated (2026-11-28):** the Phase-01 "TSP-hosted bespoke AS on NextAuth" wording is superseded by this. Also: the MCP auth spec advanced to **2026-07-28**, which **deprecates DCR in favour of CIMD** (order: pre-registered → CIMD → DCR). See doc 13 §3.
**Exists:** NextAuth login. **Changes:** integrate a maintained AS + federation glue + resource-server validation. **If not:** hand-rolled security (rejected). (doc 04 §3, doc 13 §3)
**Open:** final AS choice (self-hosted vs managed) + DPA if managed — verify against then-current spec before build approval.

### ADR-003 — Identity & scope derived server-side on every call; never from the client · `DIRECTION`
**Decision:** the gateway/TSP re-derive `role/agency/business/permissions` from the live `User` row per call; the token conveys authentication + tool scope only, never tenant authority.
**Necessary because:** satisfies "TSP decides scope" + makes role/agency/deactivation changes effective immediately; closes the fail-open JWT-revocation gap.
**Exists:** `getAccessScope` + helpers. **Changes:** `AccessContext` seam + fail-closed revocation check. **If not:** stale authority + trusting client ids (forbidden). (doc 04 §4–6)

### ADR-004 — Privileged scope (all/platform/superadmin/hybrid) structurally unreachable via MCP · `DIRECTION`
**Decision:** the AS has no privileged scope; the gateway rejects any user resolving to privileged scope; TSP re-checks.
**Necessary because:** a hard requirement — an AI mistake must never reach founder/cross-tenant data.
**Exists:** the scopes + `hasSuperAdminPowers`. **Changes:** explicit gateway floor. **If not:** god-mode reachable via MCP. (doc 04 §1 [D])

### ADR-005 — Defence-in-depth via an MCP-only restricted DB role (Option B/C), not activating dormant RLS · `PROPOSED`
**Decision:** give the MCP path its own restricted Postgres role with scoped policies / `SECURITY DEFINER` functions; leave the app untouched; do **not** uncomment the dormant policies.
**Necessary because:** app-layer-only isolation has no DB backstop; the dormant single-agency policies are obsolete (predate `business`/`platform`/`demo`) and would break the live app; full app-wide RLS worsens the connection problem.
**Exists:** dormant (obsolete) policies; one shared DB role. **Changes:** a new restricted role for MCP only. **If not:** one unscoped tool query = silent cross-tenant leak. (doc 05)
**Open:** depends on the live findings in SECURITY-FINDINGS (BYPASSRLS? Data API?).

### ADR-006 — One canonical operation per action, called by UI + MCP (small extractions, no rewrite) · `PROPOSED`
**Decision:** extract `*Canonical(input, actor, scope)` cores (4 writes + 2 reads; `add_sale_note` reuses `createCommunicationRecord` directly); `revalidatePath` stays in the UI wrapper.
**Necessary because:** guarantees "AI == button" with all side effects; the thin `/api/milestones` route proved that calling inner services skips client emails.
**Exists:** scope-first services. **Changes:** small, mostly-mechanical extractions; the actions become thin wrappers. **If not:** divergent implementations + lost notifications. (doc 06)

### ADR-007 — Unify milestone notifications onto `sendMilestoneConfirmationNotifications` · `OPEN`
**Decision:** replace the inline `after()` fan-out with the existing canonical helper (one behaviour delta: a backfill push-guard).
**Necessary because:** one notification path for UI + MCP; retires tracked parity debt.
**If not:** two divergent copies drift. **Open:** needs founder sign-off on the behaviour delta. (doc 06 §3)

### ADR-008 — Durable send-intent via a transactional outbox (enqueue inside the commit) · `PROPOSED`
**Decision:** write milestone client-email queue rows inside the committed `$transaction`; migrate remaining synchronous sends onto `OutboundEmailQueue`.
**Necessary because:** today a crash between commit and `after()` silently loses the client email with no retry.
**Exists:** `OutboundEmailQueue` (durable, idempotent, reconciled). **Changes:** *when* the row is written + all lanes use the queue. **If not:** milestones confirmed with clients never told. (doc 08 §3)

### ADR-009 — Per-recipient-per-milestone coverage ledger drives short-vs-full · `PROPOSED`
**Decision:** `MilestoneCommCoverage` (keyed like `ClientChaseState`), written at the existing send-time hook, reconciled by the existing SendGrid webhook + stable Message-ID; short only on positive delivery evidence of a bespoke MCP send.
**Necessary because:** the playbook's "never send the same update twice" rule, without regressing the full matrix.
**Exists:** no per-recipient-per-milestone ledger. **Changes:** one thin additive table + webhook mirror extension. **If not:** can't implement short-notifications safely. (doc 08 §4–5)

### ADR-010 — TSP-verifiable approval tokens (bound, one-time, expiring) for sensitive actions · `PROPOSED`
**Decision:** propose→execute with a signed token binding actor/tenant/payload-hash/recipients/version/expiry/nonce; re-validated at execute; AI assertion never authorises.
**Necessary because:** "the user approved this" from an AI is not proof; exchange/sends/invites need independent verification.
**Exists:** step-up HMAC + demo/launch-token precedents. **Changes:** the per-action approval token. **If not:** unverifiable sends/exchanges. (doc 09 §3)

### ADR-011 — Separate append-only `McpAuditLog` with applied DB REVOKE · `PROPOSED`
**Decision:** a dedicated integration audit (actor/agency/integration/tool/authz-outcome/correlation-id/before-after/recipients/result), append-only with a real DB `REVOKE`, separate from tenant-visible activity.
**Necessary because:** tamper-evident record of every tool call + denial; property activity is mutable/visible and unsuitable.
**Exists:** `AdminAuditLog` + ESLint rule (DB REVOKE only specified). **Changes:** new model + integration fields + correlation-id infra. **If not:** no trustworthy audit trail. (doc 09 §4)

### ADR-012 — Rate-limit at the gateway edge; don't pre-provision Upstash · `PROPOSED`
**Decision:** per-user/agency/global limits via the gateway's edge limiter; enable the existing Upstash code only if a load test shows need.
**Necessary because:** abuse/cost/DoS control without new spend.
**Exists:** Upstash code (off, unprovisioned). **Changes:** gateway limiter. **If not:** runaway cost/DoS on the shared DB. (doc 10 §5)

### ADR-013 — Synthetic-only until the release gates; real cross-tenant tests, not presence-checks · `DIRECTION`
**Decision:** two fictitious agencies + roles + shared chain + blocked transport; behavioural permit/deny tests per tool×scope; no real client data to an external AI pre-gate.
**Necessary because:** the existing coverage test is a regex presence-check (not isolation proof); the playbook forbids real data pre-gate.
**Exists:** jest + fixtures patterns. **Changes:** MCP synthetic env + behavioural isolation tests. **If not:** false confidence + privacy breach risk. (doc 11)

### ADR-014 — DB-enforced write protection via trigger guards keyed to a transaction-local MCP context · `PROPOSED`
**Decision:** add BEFORE INSERT/UPDATE/DELETE triggers on the high-impact write tables that reject an MCP-originated write whose target row is out of the verified actor's scope — active only when `app.mcp_ctx` is set (unset for all normal UI/cron writes → no-op). Writes still run through the single canonical core (no duplication).
**Necessary because:** reads getting a DB backstop while writes rely solely on app-layer permission is uneven; an unauthorised milestone/email/billing/property write is equally damaging. **Triggers fire regardless of `BYPASSRLS`**, unlike RLS `WITH CHECK`.
**Exists:** the canonical cores + the `set_config(...,TRUE)` pattern. **Changes:** additive triggers on ~7 tables + the SQL tenant predicate (parity-tested vs `scope*Where`). **If not:** writes have no DB-level protection. (doc 14 Part A)

### ADR-015 — Provider-independent communication-coverage keyed on confirmed **sending**, not delivery · `PROPOSED`
**Decision:** the short-notification rule triggers on **confirmed sending** (Graph/SMTP: observed in Sent-Items via the existing ingestion; SendGrid: `processed`/`delivered` webhook), not on SendGrid delivery. A Graph 202 alone = "accepted", never "sent-confirmed".
**Necessary because:** the founder's correction — Boardwalk sends via Graph and is the first pilot; a SendGrid-only delivery bar would make every Graph send fall back to full, reintroducing the duplication. **Supersedes** the delivery-evidence wording in docs 08/13.
**Exists:** Outlook Sent-Items ingestion, SendGrid webhook, stable Message-ID, durable send-intent — all reused; **no new sync, no new polling**. **Changes:** the coverage ledger records sent-confirmed (+ source) and keys the short rule on it. **If not:** either duplication (full-after-every-Graph-send) or wrongful suppression. (doc 15)

---

## Provisional decisions (founder, 2026-11-28)

- **ADR-002** AGREED IN PRINCIPLE — maintained AS federating to NextAuth (not bespoke). **Specific library + hosting provider undecided.**
- **ADR-005** PROVISIONAL-AGREED — MCP-only restricted role over full-RLS; isolation proven by the DB-refusal integration test (doc 13 §2.2); Option C favoured for reads, **with the function-safety hardening in doc 14 Part B** (ownership, search_path, REVOKE PUBLIC, GUC-derived fail-closed tenancy).
- **ADR-007** AGREED IN PRINCIPLE — backfill push-guard, **subject to regression testing and explicit implementation approval**.
- **ADR-014** PROPOSED — DB-enforced write protection (trigger guard). Addresses the founder's read/write-asymmetry concern; closes the gap that writes had only app-layer protection.
- **ADR-015** PROPOSED — provider-independent coverage (confirmed-sending, Graph via Sent-Items). Supersedes the SendGrid-delivery rule.
- **Tool scope** AGREED — `create_task`=ManualTask; `prepare_email`=context-load.
- **P-B** AUTHORISED as read-only security investigation; **walkthrough in progress**, awaiting live-check results ([`PB-security-investigation.md`](PB-security-investigation.md)).

## Still open / to decide after P-B

1. **P-B results** → confirm whether the Supabase Data API exposure is real; approve any containment.
2. **ADR-005 final** — Option C vs B for the restricted role, once the live DB-role facts (BYPASSRLS?) are known.
3. **ADR-014 final** — trigger-guard vs RLS `WITH CHECK` (W-B works regardless of BYPASSRLS; confirm after check E).
4. **ADR-007** — approve implementation after regression testing.
5. **Hosting vendor** (ADR-001) + **AS library/host** (ADR-002) — superseded by ADR-016/017 below (productionisation: in-Vercel, no gateway).

---

## Productionisation decisions (founder-directed 2026-11-28, pending Gate-0 sign-off) — ADR-016…024

These arise from the shift to "ship MCP as a feature of TSP on the existing Vercel + Supabase
stack" (see [`22-productionisation-plan.md`](22-productionisation-plan.md)). Several **supersede**
earlier direction; flagged inline.

### ADR-016 — Serve MCP in-app via Next.js route handlers on the existing Vercel deployment · `DIRECTION` (supersedes ADR-001)
**Decision:** host the MCP + OAuth surface as Node-runtime Next route handlers (`app/api/mcp/[...]`)
inside the existing app; **no separate gateway, no new infrastructure** (founder decision A).
**Necessary because:** founder constraint "no additional infrastructure unless demonstrated
necessary." The Streamable-HTTP transport is already per-request/stateless (no SSE), so it fits
serverless. **Supersedes ADR-001** (separate stateless gateway was the prior DIRECTION).
**Consequence / watch-items:** cross-request in-memory state (OAuth clients/codes, rate-limit map)
**must** move to Postgres/a stateless limiter (ADR-018); the `tsp_mcp` Prisma client competes for
the 200-connection pool and **must** carry `pgbouncer=true` + `connection_limit=1`; **serverless
instance multiplication means total MCP connections = warm-instances × connection_limit, not a
global cap** (founder note). A separate gateway remains the documented 100×/failure-isolation
escape hatch only if the Phase-8 load test demands it.

### ADR-017 — OAuth AS hosted in-app via the MCP SDK's maintained auth router, federating to NextAuth; standard JWT, not bespoke crypto · `PROPOSED` (reconciles ADR-002 with in-Vercel)
**Decision:** satisfy "don't hand-roll an AS" (ADR-002) **without** a managed vendor (which would be
new infra/cost, against decision A) by hosting the **SDK-maintained** `mcpAuthRouter` +
`requireBearerAuth` in-app, with a provider that **federates authentication to the real NextAuth
login** (`/authorize` → NextAuth `/login` → `getServerSession` → bind code to the real `User`).
Replace the hand-rolled HMAC pseudo-tokens (`lib/mcp/oauth/tokens.ts`) with a vetted JWT library +
rotation; retire `MCP_SYNTHETIC_SECRET`.
**Necessary because:** reconciles ADR-002's "no bespoke AS" with decision A's "no new infra." The
custom crypto in `tokens.ts` is the hand-rolled part to remove; the SDK router is the maintained
standards surface.
**Open:** confirm the SDK-router-in-Next approach vs a managed AS at Gate 0 (recommend SDK-in-Next).

### ADR-018 — OAuth state persisted in Postgres (serverless-safe), not in-process · `DIRECTION`
**Decision:** DCR client registrations, pending-authorisations, and authorization codes move from the
in-memory maps (`SyntheticOAuthProvider`) to small additive Postgres tables; rate-limiting uses a
stateless/Upstash limiter. **Necessary because:** Vercel runs multiple stateless instances — in-memory
OAuth state would break login across instances/cold starts. Refresh-token validity already survives
restarts via a stable signing secret + the per-request `sessionVersion` re-check.

### ADR-019 — Privilege floor is role/allowlist-based, not domain-based · `PROPOSED` (amends the MCP auth floor; preserves ADR-004)
**Decision:** replace the blanket `@thesalesprogressor.co.uk` email ban in
`assertNonPrivileged` (`lib/mcp/auth.ts:125`) with the **same privilege signal the app uses** —
reject `admin`/`superadmin` roles (already via `ALLOWED_ROLES`) + `isHybridAdminEmail`/
`isHybridSuperadminEmail`, and keep the per-request scope floor refusing `all`/`platform`/`demo`
(`identity.ts:53`, unchanged). **Do NOT gate on `isFounderEmail`** — it includes the pilot account
and is only a surface gate, not a privilege signal.
**Necessary because:** the domain ban is over-broad — the app itself treats a plain
director/negotiator on the TSP domain as non-privileged (privilege is role+hybrid-allowlist driven,
never domain). It blocks the founder's legitimate non-privileged pilot account
`ellis+boardwalk@thesalesprogressor.co.uk` for no security benefit.
**Preserves ADR-004:** every privileged path stays barred (role floor + scope floor + per-request
re-derivation). **Open:** confirm the pilot account's live DB role is non-privileged (Gate-0 live check).

### ADR-020 — Runtime kill switch is DB-backed (per-request), not a Vercel env var · `DIRECTION` (corrects doc 22 §Part 6)
**Decision:** the MCP on/off switch is a **DB flag read per request** — add `mcpEnabled` to the
existing `SystemSetting` singleton (mirroring `aiEnabled()` with its short TTL + an
`MCP_GLOBAL_DISABLE` env break-glass). Default-deny (per-account allowlist + per-agency
`Agency.mcpEnabled @default(false)` must both be on). Enabled/disabled/revoked through the Command
Centre, reusing the `updateAgencyChaseStreamAction`/`AgencyAutomationControls` pattern.
**Necessary because:** **verified — a Vercel environment variable change does NOT affect running
deployments without a redeploy**; the earlier `MCP_ENABLED` env assumption was wrong. DB-backed
per-request config is already proven (`SystemSetting.aiEnabled`, `EmailBucketToggle`).

### ADR-021 — MCP-specific outbound-comms interception, independent of production comms · `PROPOSED`
**Decision:** add an `MCP_DELIVERY_MODE` (intercept | live) control, honoured **only** by the MCP
confirmation-effects runner (`lib/services/mcp-confirm/**`) and the MCP email enqueue/push paths, so
MCP-originated sends/pushes are held/sandboxed while **normal agent-confirm comms are untouched**.
**Necessary because:** a milestone confirmed via MCP fires the *same* customer-facing side effects as
a human confirm — and critically, **the confirm path fires inline web-push to clients and inline
SendGrid emails to agents/progressors** (NOT enqueue-only, and `sendEmail` ignores
`EMAIL_SANDBOX_MODE`). So "intercept MCP comms but not production comms" (founder D) cannot rely on
`EMAIL_SANDBOX_MODE` alone; it needs an MCP-scoped gate at the MCP effects runner. The controlled
transition to real delivery flips this flag.

### ADR-022 — Two-tier stop model: connection revocation vs emergency suspension · `PROPOSED`
**Decision:** (a) **Ordinary connection revocation** — bump the user's `sessionVersion` (existing
lever) + revoke the DCR client; the user's tokens fail on next request (immediate), pending approvals
age out at their TTL, already-committed confirms stand. (b) **Emergency MCP suspension (global)** —
the DB flag (ADR-020) gates the MCP entry, the write/confirm tools, **and** the MCP effects runner +
the drain's handling of MCP email types, so no further MCP-originated side effects fire; queued MCP
sends are held (resume/cancel on explicit decision). Both preserve canonical transaction consistency
(effects are idempotent/atomic) and never touch unrelated TSP workflows.
**Necessary because:** disabling the MCP *entry* alone does NOT stop the effects runner or the email
drain (they live outside `lib/mcp/**` and run off the ledger/queue) — a true emergency stop must gate
those too.

### ADR-023 — Boardwalk accommodated via a realm/issuer seam now; data-plane deferred · `PROPOSED`
**Decision:** introduce a **realm discriminant + pluggable identity-verifier + scope-resolver +
RLS-context-setter** as seams in Phase 2/3 (so the token/approval/idempotency/audit control-plane is
realm-agnostic), but **defer** the Boardwalk `FormTenantUser` data-plane (parallel credential path, a
new `forms-tenant` AccessScope variant, new RLS/grants on `FormTenant*`/`Todo*`, and forms/todo tools).
**Necessary because:** investigation verdict — Boardwalk is **NOT** accommodatable as a mere new scope
without the seam: MCP currently hard-assumes a NextAuth `User`/`agencyId` end-to-end
(`verifyTspCredentials`, `readIdentity`, `getAccessScope`, `withScope`, RLS). The control-plane is
reusable; the identity/scope/RLS/data plane is a parallel build (~the size of the original MCP data
layer). Building the seam now avoids a later rewrite (founder requirement D.2).

### ADR-025 — Bring the in-app MCP/OAuth route forward to implement genuine NextAuth federation (revised sequencing) · `DIRECTION` (founder 2026-11-29)
**Decision:** rather than build a standalone-Express auth layer in Phase 2 and replace it in Phase 3,
bring forward the **minimum in-app Next.js MCP + OAuth route integration** needed to implement and
verify genuine NextAuth federation **inside the real TSP application**, verified locally against the
actual Next app with isolated test data. The standalone Express harness is RETAINED for isolated
regression (unit/int) but is NOT expanded into another auth environment.
**Necessary because:** genuine federation (reading the authenticated NextAuth session via the
canonical `getServerSession`) only works same-origin in the Next runtime; a standalone-Express
version would be a temporary, production-incompatible implementation we'd throw away. The founder
chose to reorder rather than build-to-throw-away.
**Scope:** this is NOT blanket Phase-3 approval. Only the auth-critical slice is authorised; broad
Phase-3 (operational UI, extra tools, agency controls, the full staging cutover) stays gated.
**Identified dependencies that implementing the flow CORRECTLY requires (ADR-026) must be resolved
before any code lands — not worked around with a temporary in-memory version.**

### ADR-026 — Persistent OAuth state is a prerequisite for the in-app flow (identified dependency) · `PROPOSED — needs founder confirm`
**Decision (proposed):** the in-app OAuth provider must keep its DCR client registrations + pending
authorisations + authorization codes in **Postgres** (small additive tables), not the current
in-memory `Map`s. Minimal shape: `McpOAuthClient` (DCR registrations) + `McpOAuthGrant` (pending-auth
→ issued authorization-code lifecycle, single-use, short TTL). Applied to the **local isolated DB only**
for this work (via the existing harness SQL / `prisma db push`); migrated staging-first later as an
extension of the drafted Slice-5 persistence migration. Rate-limiting for the login is inherited from
NextAuth's existing `checkAuthLimit` (we federate to the real `/login`), so no new rate-limit infra is
needed for the minimum.
**Necessary because:** Next route handlers on Vercel are stateless across invocations/instances — an
in-memory OAuth store breaks DCR→authorize→token across requests in production. Building it in-memory
"just for local" is exactly the temporary production-incompatible implementation the founder forbade.
**Other prerequisites identified:** (a) the restricted `tsp_mcp` role + RLS applied to the **local
isolated DB** so the in-app route's `McpPrisma` works (local only; the staging/prod role migration
stays Slice-5-gated); (b) a local `MCP_TOKEN_SECRET`; (c) a local `next dev` + isolated-DB + TOTP
test fixture + Playwright for the genuine browser round-trip verification.
**Open:** founder confirmation that adding the two additive OAuth-state models to `schema.prisma`
(applied locally only now) and applying the restricted role/RLS to the local isolated DB are within
the approved "minimum in-app integration" — since both touch the Slice-5 schema boundary.

### ADR-024 — Production readiness = verified on real staging infra; account for pre-existing test failures · `DIRECTION`
**Decision:** treat the canonical implementation as **verified-in-isolation only**. Release sign-off
requires: staging migration applied; full existing-app regression green on staging; `tsp_mcp`
isolation + pgbouncer × transaction-local-GUC behaviour re-verified against the **real Supabase
pooler**; genuine-auth + approval pages exercised on staging; the Phase-8 gates; and an explicit
triage of the **6 pre-existing failing (non-MCP) test suites** so none masks a regression.
**Necessary because:** founder D.7 — embedded-postgres proof is not production sign-off.

---

## Phase 3A implemented + 3B/3C prepared (2026-11-29)

- **ADR-020 (DB-backed kill switch)** — IMPLEMENTED (local, verified). `SystemSetting.mcpEnabled`
  (default-deny) + `MCP_GLOBAL_DISABLE` env break-glass; per-request read (`lib/services/mcp-controls.ts`)
  enforced at `/api/mcp` + `/authorize`; Command Centre `/command/mcp` toggle.
- **ADR-021 (MCP-specific delivery interception)** — IMPLEMENTED (local, verified). `SystemSetting.mcpDeliveryMode`
  (default `intercept`, fail-closed; non-prod `VERCEL_ENV` forces intercept). Held at TWO delivery
  boundaries: the MCP effects runner holds external-sending effect kinds (internal-consistency kinds still
  run); the outbound drain holds `MCP_*` rows. Non-MCP comms untouched.
- **ADR-022 (two-tier revocation + emergency suspension)** — IMPLEMENTED (local). Connection revoke
  (grant.revokedAt + per-request sessionVersion) vs global suspension (kill switch gates the entry + the
  effects runner's external dispatch + the drain). In-flight confirmations stay internally consistent;
  held effects + pending approvals do NOT auto-fire on resume (explicit release / TTL expiry).
- **Enablement (default-deny)** — `Agency.mcpEnabled` + `User.mcpEnabled` (both default false); a user may
  connect only when global AND agency AND user are enabled and active. Server-enforced.
- **Command Centre** — `app/command/(protected)/mcp/page.tsx` + `components/command/mcp/McpControlPanel.tsx`
  + `app/actions/mcp-admin.ts` (superadmin-gated, audited, cache-invalidating). Reuses existing patterns;
  no separate admin workspace. Visibility: global/delivery, enabled agencies/users, active connections,
  approvals, audit, failed/held effects; controls: enable/disable, delivery mode, revoke, suspend/resume.
- **Verification (local, isolated):** `mcp-controls-verify` 17/17; token 11/11; store 22/22; flow 16/16;
  int 54/54; canonical/persist/e2e green; browser round-trip PASSED; unit = 6 pre-existing non-MCP only.
- **ADR-026 (persistent OAuth state)** — IMPLEMENTED + verified (store 22/22, flow 16/16).
- **Slice 5 / deployment** — the consolidated migration is GENERATED from source
  (`scripts/mcp-emit-migration.ts` → `migrations/staging_mcp_consolidated.generated.sql`); the full staging
  package + verification plan + cost + working-tree review is `23-staging-deployment-package.md`.
  **NOT executed — stops at the staging deployment gate pending founder approval.**
