# 14 — Database-enforced protection for MCP writes + Option-C function safety

Addresses the founder's concern (2026-11-28): reads getting DB-level isolation while writes rely solely on app-layer permissions is uneven — an unauthorised milestone confirmation, email, billing event or property update is as damaging as a read leak. **Design only; nothing approved. No business logic is duplicated or refactored in any recommended option.**

---

## Part A — DB-enforced write protection without duplication/refactor/infra

### A.1 Why writes are harder than reads
The canonical write cores (`completeMilestone` and its ~16 side-effects, `sendComposedEmailCanonical`, billing stamp, etc.) are large TypeScript orchestrations that must fire all side effects. **Re-implementing them as SQL functions would be exactly the duplication/refactor you want to avoid** — so "writes via SECURITY DEFINER functions" is rejected for the write path.

### A.2 The key fact that unlocks a clean option
**Triggers and CHECK constraints fire regardless of `BYPASSRLS`.** RLS policies are skipped for a `BYPASSRLS` role (likely our app role — to confirm via P-B check E), but **triggers are not**. So a trigger-based guard gives genuine database-level write protection **even if the app role bypasses RLS**, where an RLS `WITH CHECK` policy would not.

### A.3 Options

| Option | Mechanism | DB-enforced? | Duplication/refactor | Works if app role is BYPASSRLS? | Verdict |
|---|---|---|---|---|---|
| **W-A: RLS `WITH CHECK`** on write tables | restrictive policies gate INSERT/UPDATE to in-scope rows | yes | none (additive policies) | **No** — skipped for BYPASSRLS roles; also needs writes under a scoped role | weak unless the app role is *not* BYPASSRLS |
| **W-B: Trigger guard keyed to a transaction-local MCP context GUC** (recommended) | BEFORE INSERT/UPDATE/DELETE triggers on the critical write tables that `RAISE` unless the target row's tenant ∈ the MCP actor's verified scope — **active only when `app.mcp_ctx` is set** | **yes** | **none** — additive triggers; cores untouched | **Yes** — triggers fire regardless of BYPASSRLS | **recommended** |
| **W-C: Hybrid — authorising mutation under the restricted role + `WITH CHECK`; downstream effects on privileged role** | the *authorising* write (milestone row, send-intent, billing stamp, property core fields) runs as the restricted role with a check policy; derived effects stay privileged | yes (for the authorising write) | more plumbing (split the transaction's role) | partial | stronger isolation, higher complexity — a later increment |

### A.4 Recommended: W-B (trigger-based MCP write guard)
- The MCP write path sets a **transaction-local** context (`SELECT set_config('app.mcp_ctx', '<verified-scope-json>', TRUE)`) inside the canonical core's existing `$transaction`, from the **server-verified** token scope (never from the AI).
- BEFORE triggers on the critical write tables check: *if* `app.mcp_ctx` is set, assert the NEW/OLD row's `agencyId` / `progressionBusinessId` / assignment is within that scope, else `RAISE EXCEPTION`. **When `app.mcp_ctx` is unset (every normal UI/cron write), the trigger is a no-op** — zero effect on existing functionality.
- The write still runs through the **single canonical core** (no duplication, all side effects preserved).
- **Guarded tables (the "authorising" writes):** `MilestoneCompletion`, `PropertyTransaction` (billing-stamp + core editable fields), `OutboundEmailQueue`/`OutboundMessage` (sends), `ManualTask`, `ChainLink` (invites), `TransactionNote`/note rows. The derived-effect tables (reminders, availability events) don't need the guard — they can't be independently targeted by a tool and are downstream of a guarded write.

### A.5 Trade-offs (honest)
- A small per-write trigger cost on the guarded tables (negligible vs the work the cores already do).
- The guard's SQL tenant predicate **mirrors `scope*Where`** — a confined second expression of the rule, kept in sync by a parity test.
- The MCP context GUC must be set reliably and **fail-closed**: if a canonical core performs a guarded write while `app.mcp_ctx` is set but the row is out of scope, it aborts the whole transaction (correct). A core that writes a guarded table *without* the expected scope match under MCP is rejected — which is the point.
- Depends on P-B check E only to choose W-A vs W-B; **W-B works either way**, so it is the safe default.

### A.6 What this gives you
DB-enforced write protection on the MCP path for the high-impact mutations (milestone/email/billing/property/task/invite), additive, no core refactor, no new infrastructure, and effective even against a BYPASSRLS app role — closing the read/write asymmetry you flagged, without touching normal TSP behaviour.

---

## Part B — Option-C read functions: "no table grants" is not enough

You are correct: a `SECURITY DEFINER` function runs with the **definer's** privileges, so it bypasses the restricted caller's lack of grants. Removing table grants stops *ad-hoc* `SELECT`s but does **not** make the functions themselves safe. Each function is a trust boundary and must enforce tenancy internally. Verification requirements:

| Concern | Requirement | Why |
|---|---|---|
| **Ownership** | own the functions with a **least-privilege** role, **not** a superuser/`BYPASSRLS`/table-owner-with-everything role | the definer's privileges are what the function wields; minimise them |
| **Execution permissions** | `REVOKE EXECUTE ON FUNCTION … FROM PUBLIC;` then `GRANT EXECUTE … TO <mcp_restricted_role>;` only | Postgres grants EXECUTE to PUBLIC by default — must revoke, or any role can call it |
| **Trusted search_path** | pin it: `ALTER FUNCTION … SET search_path = pg_catalog, public;` and **schema-qualify every reference** | the classic SECURITY DEFINER escalation: a mutable `search_path` lets a caller shadow a table/function the definer resolves |
| **Identity propagation** | derive tenant scope **only** from a transaction-local GUC (`app.mcp_ctx`) set by TSP from the **verified token** — **never** from a function argument the AI can supply | otherwise the AI picks its own tenant = the whole point defeated |
| **Tenant enforcement** | the function body filters by the GUC-derived scope using the same predicate as `scope*Where`; **fail-closed** — unset/empty GUC returns zero rows / raises | a missing context must deny, not default to "all" |
| **Output minimisation** | return only the columns the tool needs; no `SELECT *`; no sensitive columns | data minimisation at the DB boundary |
| **No dynamic SQL** | avoid `EXECUTE`-built SQL; if unavoidable, fully parameterise | injection surface |
| **Volatility** | mark `STABLE` (reads) | correctness + planner |

**Verification checklist (to run against the live functions once built, read-only):**
```sql
-- ownership + security_definer + search_path config
SELECT p.proname, pg_get_userbyid(p.proowner) AS owner, p.prosecdef,
       p.proconfig  -- should contain search_path=...
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname LIKE 'mcp\_%';
-- EXECUTE grants (should be the restricted role only, not PUBLIC)
SELECT routine_name, grantee, privilege_type
FROM information_schema.role_routine_grants
WHERE routine_schema='public' AND routine_name LIKE 'mcp\_%';
```

**Trade-off:** the SQL tenant predicate is a second implementation of the scope rule — mitigated by keeping the function set small (reads only), schema-qualified, and under a parity test that asserts the SQL functions and the TS `scope*Where` return the same row sets for the same scope. This is the price of a real DB backstop; it is confined and testable.

**Net:** Option C is safe **only** with least-privilege ownership + pinned search_path + `REVOKE … FROM PUBLIC` + GUC-derived fail-closed tenant filtering + minimised output — exactly the properties you listed. "No grants" is necessary but not sufficient, and the above is how we make it sufficient.

---

## Dependency on P-B
The final write-protection choice (W-B vs W-A/W-C) and whether Option-C read functions even need the restricted role to be non-bypass depend on **P-B check E** (does the app role carry `BYPASSRLS`?). W-B (triggers) is the robust default regardless. No option is implemented until P-B results are in and the package is approved.
