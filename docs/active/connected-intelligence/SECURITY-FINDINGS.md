# ⚠️ Suspected pre-existing security findings — verify before anything else

**Raised:** 2026-11-27, during Phase 02 (read-only) investigation.
**Status:** **SUSPECTED — not demonstrated.** These are live-database facts that, depending on their values, *could* already be exposures independent of the MCP project. They are reported separately and immediately per founder instruction. **Do not remediate blindly, do not test against live client data by probing endpoints.** Verify read-only in the Supabase dashboard / SQL editor on **both** projects (prod `gmkfustgwipgihpmpjpr`, staging `etidawkbqctarmsdjoxp`).

These predate and are independent of MCP. They matter to MCP because MCP opens a new programmatic access path, so the database's true isolation posture must be known first.

---

## Finding 1 — Supabase Data API + `USING(true)` policies (HIGH if confirmed)

**The concern.** The 5 RLS-enabled tables (`PropertyTransaction`, `User`, `Contact`, `ManualTask`, `SolicitorFirm`) carry a **PERMISSIVE `USING(true)`** policy (`prisma/migrations/20260503000014_rls_agency_isolation/migration.sql:35-82`). Supabase projects expose an **auto-generated REST/GraphQL Data API** on the `public` schema by default, reachable by anyone holding the project's **anon** JWT — which is public by design and printed in the project dashboard, **independent of this repo** (the repo correctly does not ship an anon key). If the Data API is enabled **and** the `anon`/`authenticated` Postgres roles hold `SELECT` grants on these tables, then `USING(true)` makes **every row readable with the public anon key**. The other ~18 agency-bearing tables (`OutboundMessage`, `ChaseTask`, `ReminderLog`, `TransactionDocument`, `TransactionNote`, `MilestoneCompletion`, `ChainLink`, …) have **no RLS at all**, so if grants + Data API are on they are equally exposed with not even a policy in front.

**What is NOT the case (good):** the app uses `@supabase/supabase-js` **only for Storage**, with the server-only `SUPABASE_SERVICE_ROLE_KEY` (no `NEXT_PUBLIC_` prefix — `lib/supabase-storage.ts:17-24`). There is **no `NEXT_PUBLIC_SUPABASE_ANON_KEY` anywhere** in the repo. So this is not a code leak — it is a question about the Supabase **project** configuration.

**Verify (read-only):**
1. Supabase dashboard → Project Settings → Data API: is the Data API **enabled** for the `public` schema? Is it network/JWT-restricted?
2. In the SQL editor:
   ```sql
   SELECT grantee, table_name, privilege_type
   FROM information_schema.role_table_grants
   WHERE grantee IN ('anon','authenticated')
     AND table_name IN ('PropertyTransaction','User','Contact','ManualTask','SolicitorFirm',
                        'OutboundMessage','ChaseTask','ReminderLog','TransactionDocument',
                        'TransactionNote','MilestoneCompletion','ChainLink');
   ```
   If this returns rows (and the Data API is enabled), treat as a live exposure and escalate.

---

## Finding 2 — Does the app's Postgres role bypass RLS? (determines whether any RLS matters)

**The concern.** The app client and `commandDb` both connect as the **single** role in `DATABASE_URL` (`lib/prisma.ts`, `lib/command/prisma.ts:11-15` — no `datasources` override, no separate privileged role). If that role carries `rolbypassrls` or is a superuser, **RLS is ignored entirely regardless of the `FORCE` flags**, and the only isolation control is the application layer.

**Verify (read-only), via the `DATABASE_URL` connection:**
```sql
SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;
```

---

## Finding 3 — Is RLS actually ON in production? (the migration is "staging only")

**The concern.** The RLS migration is tagged *"Staging deploy only"* (migration header line 3; commit `a088b958` subject). Under Law 3 (staging-first) it may never have reached production. So prod may have **no RLS on these tables at all**.

**Verify (read-only), on BOTH projects:**
```sql
SELECT relname, relrowsecurity, relforcerowsecurity
FROM pg_class
WHERE relname IN ('PropertyTransaction','User','Contact','ManualTask','SolicitorFirm');
```

---

## Finding 4 — `SUPABASE_SERVICE_ROLE_KEY` blast radius (completeness only)

The service-role key is a full RLS-bypassing key. In this repo it is correctly **server-only** (`lib/supabase-storage.ts:19`, no `NEXT_PUBLIC_`). No repo evidence of leakage — flagged only to confirm it is absent from any client bundle, preview env, or log sink.

---

## Why this is reported now, not fixed

Per the Phase 02 approval boundary, I am not authorised to change code, config, infrastructure or the database, and must not test against live client data. These are **verification tasks for the founder** (dashboard + read-only SQL). The outcome directly informs the RLS / defence-in-depth decision in [`05-rls-defence-in-depth.md`](05-rls-defence-in-depth.md): if Finding 1 is confirmed, it is an existing isolation gap that strict RLS or revoking Data-API grants would close; if Finding 2 shows `BYPASSRLS`, then RLS provides no backstop for the app role and the MCP gateway must use a *different*, restricted role (Option B/C in the RLS doc).

---

## Finding (added 2026-11-29) — access-scope coverage flags `app/actions/request-survey-recommendation.ts`

**Source:** the Law-7 multi-tenant safety test `__tests__/multi-tenant/access-scope-coverage.test.ts`
fails with: `app/actions/request-survey-recommendation.ts uses access-scope helper for
propertyTransaction,contact`. Surfaced during the MCP Phase-1 verification sweep as a
**pre-existing** failure (it is NOT caused by, and is unrelated to, any MCP change — the MCP work
does not touch this action).

**What it means:** the coverage test asserts every endpoint/action that reads `propertyTransaction`
or `contact` routes through the access-scope helper (`scopeTransactionWhere` /
`scopeOwnershipWhere`). This action is flagged as either (a) a genuine pre-existing tenant-scoping
gap, or (b) a correctly-scoped action the test needs updating to recognise.

**Status:** OPEN — recorded as a **separate security investigation**, explicitly OUT OF SCOPE for
the MCP work (the founder directed: do not expand Phase 2 to fix unrelated application
functionality). **Must be resolved or documented-as-assessed BEFORE production promotion of MCP**
(it is a general multi-tenant-safety item, independent of MCP, but a release gate per ADR-024's
"account for all pre-existing test failures before sign-off").

**Action required (founder / a separate task, not MCP):** read `app/actions/request-survey-recommendation.ts`,
determine whether its `propertyTransaction`/`contact` reads are scoped by the authenticated session;
if not, scope them via the access-scope helper (Law 7); if they are already scoped, update the
coverage test's allowlist/recognition. Do not bundle this into the MCP phases.
