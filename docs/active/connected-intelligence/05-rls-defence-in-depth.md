# 05 — Agency isolation & defence-in-depth (RLS) options

**Deliverable 3.** The founder's priority: defence in depth, not app-layer alone — **but RLS activation is not approved**, and we must not uncomment the dormant policies or assume enabling RLS gives isolation. This document presents options proven against the *actual* roles and connection model. Companion: the urgent [`SECURITY-FINDINGS.md`](SECURITY-FINDINGS.md).

> **Why this matters:** today agency isolation is **100% application-layer** (`lib/security/access-scope.ts`). That is correct and well-tested *as code*, but there is no database backstop: one unscoped query in one MCP tool would be a silent cross-tenant leak with nothing beneath it. MCP opens a new programmatic path, which is exactly when a DB-level backstop earns its cost.

---

## 1. Why the dormant RLS was never activated (evidence)

| Date | Commit | Event |
|---|---|---|
| 2026-05-03 | `a088b958` | RLS migration (5 tables, ENABLE+FORCE + PERMISSIVE `USING(true)` bypass; strict RESTRICTIVE policies commented out) + `lib/prisma-rls.ts` + the `rls-test` route. "(staging only)". |
| 2026-05-03 | `a3411ecb` | `access-scope.ts` created same day — single-agency model. |
| 2026-09-30 | `e63234a3` | `progressionBusinessId` + the `business` scope — **~5 months after** the policies. |
| 2026-10-19 | `d4288d1c` | Founder `platform` scope. |

**It was consciously parked, not accidentally stalled.** `docs/MANUAL_TASKS.md:83-86`: *"Bypass policies are permanently active for now… Do not run the strict activation SQL until the Prisma middleware and call-site wiring is complete."* `docs/active/TODO.md:402-424` lists the prerequisites that were never scheduled ("pre-Series-A / pre-first-enterprise-customer. No action until then"): (1) RLS on **18 further tables**, (2) **per-request Prisma middleware** to set `app.current_agency_id` (replacing the opt-in wrapper), (3) a superadmin bypass story, (4) drop the bypass policies, (5) a week of monitoring. Est. 2–3 days dev + 1 testing.

**`withAgencyRls` is dead code** — zero application call-sites; the only importer is the diagnostic `app/api/command/rls-test/route.ts`. Its `withAgencyRlsOrNull` comment claims superadmin "bypasses RLS by connecting as a privileged role" — **that privileged role does not exist**; `prisma` and `commandDb` share the one `DATABASE_URL` role.

---

## 2. The dormant policies are obsolete — do NOT uncomment them

The commented strict policy is `agencyId = current_setting('app.current_agency_id', true)` (single-agency equality, fail-closed when unset). Checked against today's six scopes:

| Scope | Would the dormant policy work? |
|---|---|
| `agency` (single agency) | **Partial** — only if the (non-existent) middleware sets the GUC; can't express the `agencyIds[]` array. |
| `assigned` (internal progressor, `agencyId=null`) | **BREAKS** — keyed only on `agencyId`; internal staff see **0 rows**. |
| `business` (external progression business) | **BREAKS** — no `progressionBusinessId` clause (added 5 months later). |
| `all` (TSP admin, spans agencies) | **BREAKS** unless a privileged bypass role exists (it doesn't). |
| `platform` (founder) | **BREAKS** unless bypass role. |
| `demo` (sandbox) | **Not expressible** (no `isDemo`/id-allowlist concept). |
| Shared chains (cross-agency `ChainLink`) | **BREAKS** — legitimate cross-agency reads fail-closed; `ChainLink` has no policy at all. |

**Activating as-written = broad app breakage with no security gain on the 18 uncovered tables.** The policy set is frozen at the May-2026 world. This is the trap the founder flagged.

---

## 3. The actual role/connection facts (and what must be live-verified)

**Demonstrated from code:**
- One datasource; `prisma` and `commandDb` use the **same `DATABASE_URL` role**. No separate privileged role, no `BYPASSRLS` reference anywhere.
- `set_config('app.current_agency_id', …, TRUE)` is **transaction-local** — safe under pgbouncer transaction-mode pooling (a session `SET` would leak across pooled clients). Any future middleware must keep the transaction-local form.

**Must be verified live (see [`SECURITY-FINDINGS.md`](SECURITY-FINDINGS.md)):** whether the app role has `rolbypassrls`/`rolsuper` (if so, RLS is moot for the app role); whether RLS is even enabled in **production** (migration is staging-only); whether the Supabase Data API + `anon`/`authenticated` grants expose the `USING(true)` tables.

**Any RLS approach must be proven against these actual facts before it is trusted.** In particular, a DB backstop is only real if the role carrying the query is **not** a BYPASSRLS role.

---

## 4. Options (ranked), with guarantees / complexity / regression / cost

Shaping constraints: single shared pooler role; 200-client ceiling with `connection_limit=3` after the 2026-11-10 EMAXCONN outage; ~16–20s/page query tax; six scopes, three not expressible in the dormant policies; 18 uncovered tables.

### Option A — Full strict RLS, rewritten policy set + dual roles
Rewrite policies to encode real scopes (e.g. `app.current_scope_kind` + agency/user/business GUCs), cover all ~23 tables, add per-request Prisma middleware, add a second `BYPASSRLS` role for crons/webhooks/`commandDb`/platform.
- **Guarantee:** strongest (DB-level deny-by-default even if app logic is bypassed).
- **Complexity:** high (middleware on every request, ~23 policies, dual-role plumbing).
- **Regression risk:** **very high** — every fail-closed path (portal token, crons, billing, migrations) needs the bypass role; this is the whole app.
- **Cost:** a new role + connection accounting against the 200 ceiling; the extra per-query round trip worsens the exact resource that caused the Nov-10 outage.
- **Verdict:** not a first move; this is the "pre-enterprise" programme the TODO already scoped, not an MCP enabler.

### Option B — MCP-only restricted role + scoped policies (recommended for MCP)
A **dedicated restricted Postgres role used only by the MCP gateway's own DB client** (its own connection string via the `datasources` override pattern already in `lib/prisma.ts`), with RLS policies (or `security_barrier` views) covering exactly the MCP tool surface. The existing app role is untouched.
- **Guarantee:** strong for the *new* surface — which is the actual exposure being opened. Blast radius contained to MCP.
- **Complexity:** medium (one role, policies for MCP-read tables, a separate pooled connection).
- **Regression risk:** **low** — the running app is not touched; only new MCP queries are gated.
- **Cost:** a second role + a handful of pooled connections (watch the 200 ceiling — small, since MCP is low-volume vs the app).

### Option C — MCP role with no table grants; access only via SECURITY DEFINER functions / scope-filtered views
Like B, but the MCP role has **no direct table grants at all** — it can only call a minimal set of parameterised `SECURITY DEFINER` functions / scope views. MCP physically cannot issue an unscoped `SELECT *`.
- **Guarantee:** good and *simple to reason about* — the attack surface is an allowlist of functions, not a policy set.
- **Complexity:** medium-low. **Regression risk:** low. **Cost:** one role.
- Pairs naturally with the "no generic SQL / canonical operations only" principle.

### Option D — No RLS; hardened app-layer + mandatory real scope tests
MCP gateway calls **only** through `getAccessScope` + `scope*Where` helpers; extend the Law-7 coverage into **real** cross-tenant integration tests for the MCP surface (not the current regex presence-check).
- **Guarantee:** weakest — no DB backstop; a helper-bypass is a full leak.
- **Complexity/risk/cost:** lowest.
- Acceptable only if the gateway is a thin, fully-audited wrapper over existing scoped service functions.

---

## 5. Recommendation

**For the MCP gateway specifically: Option C (preferred) or B, layered on top of D's app-layer discipline.** Rationale:

1. It gives a **real DB-level backstop confined to the new access path** — the first time TSP would have defence-in-depth — **without touching the fragile shared-connection app** that caused the Nov-10 outage.
2. It resolves the "privileged role or explicit bypass" question the old TODO left open, but only for the small, low-volume MCP surface where the extra round-trip cost is negligible.
3. It composes with the "no generic SQL, canonical operations only" principle (C is literally an allowlist of scope-safe functions).
4. It does **not** require the risky app-wide middleware or the obsolete policy rewrite that full RLS (Option A) would.

**Sequencing:** this is a Phase 03 (secure foundation) decision, proven first against **synthetic** data with the real restricted role, then verified with negative cross-tenant tests. It must be preceded by resolving the [`SECURITY-FINDINGS.md`](SECURITY-FINDINGS.md) verifications — if the app role is `BYPASSRLS`, Option B/C must use a genuinely non-bypass role, and if the Data API is exposed that is a separate, higher-priority fix independent of MCP.

**Do not** activate the dormant policies in any option.

---

## 6. Blast-radius note for the full-RLS path (if ever pursued)

For completeness, if Option A is ever scheduled (the pre-enterprise programme, not MCP): the policy set must explicitly handle shared chains (cross-agency `ChainLink` reads), independent progressors (`progressionBusinessId`), internal `assigned` files (`agencyId null` + `assignedUserId`), client-portal token paths, crons/webhooks/background jobs (bypass role), billing, migrations, and founder admin (`commandDb`/platform bypass) — each of which the dormant single-agency policy breaks. That is a standalone project with its own approval, not part of Connected Intelligence.
