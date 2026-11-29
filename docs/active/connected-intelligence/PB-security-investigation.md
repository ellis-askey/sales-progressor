# P-B — Supabase security investigation (read-only)

**Authorised scope:** read-only security investigation only. No code, config, infra, policy, migration, commit, push or deploy. **No live client records retrieved** — configuration + database metadata only.
**Status:** repo-side facts established below; **live-database facts require the founder to run the read-only checks in §3** (I have no live DB access, and that is your call). This finding is **separate from and predates the MCP project**.
**Baseline:** `staging` @ `6d77db0d`.

---

## 1. What this is about (one paragraph)

Supabase projects can expose an **auto-generated Data API (PostgREST)** on the `public` schema, callable by anyone holding the project's **anon** API key — which is **public by design** (printed in the dashboard), independent of our repo. If (a) the Data API is enabled, (b) the `anon`/`authenticated` Postgres roles hold table privileges, and (c) RLS is absent or permissive (`USING(true)`), then table rows are readable with that public key, **bypassing the application entirely**. Our 5 RLS-enabled tables carry `USING(true)`; ~18 other agency tables have no RLS at all. This is a **project-configuration** question, not a code bug — hence it must be read from the live project, not the repo.

---

## 2. Established from the repository (facts, not assumptions)

| # | Finding | Evidence | Meaning |
|---|---|---|---|
| R1 | **No application code uses the Data API.** Every `createClient(...)` call is **Storage only** (`.storage.from(bucket)`), never `.from(table).select()`/`.rpc()`. | `lib/supabase-storage.ts` (all helpers use `.storage`), `app/api/feedback/route.ts:94-108` (`.storage.from("feedback-screenshots")`), `lib/command/critique-storage.ts`, `lib/platform-updates/storage.ts`, the 3 Boardwalk scripts | **Disabling the Data API, or revoking table grants, would not break any TSP functionality.** The safest containment lever exists. (Answers requirement #7.) |
| R2 | **All Supabase clients use the server-only service-role key**; **no anon key anywhere** in the repo. | `SUPABASE_SERVICE_ROLE_KEY` (no `NEXT_PUBLIC_`) at `lib/supabase-storage.ts:19`, `app/api/feedback/route.ts:96`; grep for `NEXT_PUBLIC_SUPABASE_ANON_KEY` → none | The exposure, if any, is **not** a leaked key in our code — it is whether the public anon key (which exists regardless) can read tables. |
| R3 | **Migrations create no views, functions, or custom GRANT/REVOKE** — only the one RLS migration. | grep of `prisma/migrations/**` for `GRANT/REVOKE/CREATE FUNCTION/CREATE VIEW/SECURITY DEFINER` → only incidental comment/column matches | Any table grants to `anon`/`authenticated` are **Supabase defaults**, not ours → must be read from live metadata. No app-authored SECURITY DEFINER function to audit. |
| R4 | **No `supabase/config.toml`** (project is dashboard-managed, not CLI config-as-code). | `supabase/config.toml` glob → none | Data-API enablement + exposed schemas are **dashboard settings** → check the dashboard (§3-A/B). |
| R5 | **One shared DB role** for both `prisma` and `commandDb` (same `DATABASE_URL`); **no separate privileged/restricted role**. | `lib/prisma.ts`, `lib/command/prisma.ts:11-15` (no `datasources` override) | Whether that role bypasses RLS is the pivotal live fact (§3-E). |
| R6 | **Storage buckets:** `provider-logos`, `agency-logos`, `avatars`, `signatures` are **public-read by design** (low-sensitivity, rendered in emails); `transaction-documents`, `whatsapp-media`, `form-uploads` are **private** (signed URLs). | `lib/supabase-storage.ts:5-9,150-377` | Storage is a separate surface from the Data API; the sensitive buckets are private + signed. Note separately but not the focus of this finding. |

**Net from the repo:** the code is clean; the question is purely the **live Supabase project configuration** for the Data API + role grants + RLS. And crucially (R1), **the app does not depend on the Data API**, so containment is low-risk if needed.

---

## 3. The read-only checks to run (where, and what each result means)

Run on **both** projects — production `gmkfustgwipgihpmpjpr` and staging `etidawkbqctarmsdjoxp`. Dashboard checks are clicks; SQL goes in **Dashboard → SQL Editor** (read-only `SELECT`s — they read catalog metadata, **not** client rows). Nothing here modifies anything.

### A — Is the Data API enabled? Which schemas? (requirements #1, #2)
**Where:** Dashboard → **Project Settings → API → Data API** (and → **API → Exposed schemas**).
- **Result "Data API disabled"** → no PostgREST exposure; Finding 1 does not bite. Record and move on.
- **Result "enabled, exposed schemas = `public`"** (Supabase default) → the tables below are reachable *if* grants exist (check C). Proceed.
- **Result "enabled, additional schemas exposed"** → widen the grant check to those schemas.

### B — Confirm reachability without reading client data
**Where:** a terminal, using the **anon** key (public) against the REST root only:
```
curl -s -o /dev/null -w "%{http_code}\n" \
  "https://<ref>.supabase.co/rest/v1/" -H "apikey: <ANON_KEY>"
```
- **404 / connection refused** → Data API not serving. **200 / 400** → it is serving (this hits the root, not a table — no client data). *Do not* query a table endpoint to "prove" exposure (that would read client rows — prohibited).

### C — Effective grants of public-facing roles (requirements #3, #4)
**Where:** SQL Editor.
```sql
-- Direct table grants to the public-facing roles
SELECT grantee, table_schema, table_name, privilege_type
FROM information_schema.role_table_grants
WHERE grantee IN ('anon','authenticated')
  AND table_schema = 'public'
ORDER BY table_name, grantee, privilege_type;
```
- **Zero rows** → `anon`/`authenticated` have **no** table privileges → even with the Data API on and `USING(true)`, nothing is readable. **Not exposed.** (Strong outcome.)
- **Rows for `SELECT`** on `PropertyTransaction`/`User`/`Contact`/`OutboundMessage`/etc. → **combined with Data API on + `USING(true)`/no-RLS, those tables are readable with the public anon key → confirmed exposure.** Escalate (see §4).
- **Rows for `INSERT/UPDATE/DELETE`** → worse (write exposure) — escalate with higher priority.

```sql
-- Default privileges that would auto-grant future tables
SELECT defaclrole::regrole AS granter, defaclobjtype, defaclacl
FROM pg_default_acl;
-- Role memberships / inheritance (does a public role inherit broader grants?)
SELECT r.rolname AS role, m.rolname AS member_of
FROM pg_auth_members am
JOIN pg_roles r ON r.oid = am.member
JOIN pg_roles m ON m.oid = am.roleid
WHERE r.rolname IN ('anon','authenticated');
```
- Interpreting: Supabase's standard default privileges often grant `anon`/`authenticated` broad `SELECT` on `public` **unless explicitly revoked**. If `pg_default_acl` shows grants to these roles, new tables are exposed too (relevant to the 18 un-RLS'd tables and any future table).

### D — Is RLS actually enabled/forced in production? (requirement #5)
```sql
SELECT n.nspname AS schema, c.relname AS table,
       c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname;
```
- **`PropertyTransaction` etc. show `rls_enabled = false`** in **production** → the "staging-only" migration never reached prod; prod tables have **no RLS at all** → with Data API + grants, fully exposed. (Expected per the migration's "staging only" tag — verify.)
- **`rls_enabled = true` but a `USING(true)` policy exists** → RLS is on but permissive → still fully readable. (Check policies: `SELECT * FROM pg_policies WHERE schemaname='public';`.)
- The ~18 agency tables (`OutboundMessage`, `ChaseTask`, `ReminderLog`, `TransactionDocument`, `TransactionNote`, `MilestoneCompletion`, `ChainLink`, …) showing `rls_enabled=false` → no policy in front at all.

### E — Does the app's DB role bypass RLS? (requirement #6)
Run **through the `DATABASE_URL` connection** (e.g. a one-off `psql` with that URL, or a read-only query via the app's existing DB tooling — **no client rows read**):
```sql
SELECT current_user, rolsuper, rolbypassrls
FROM pg_roles WHERE rolname = current_user;
-- also the pooler/authenticator identity if different:
SELECT rolname, rolsuper, rolbypassrls, rolcanlogin
FROM pg_roles WHERE rolname IN ('postgres','authenticator','anon','authenticated','service_role');
```
- **App role `rolbypassrls = true` (or `rolsuper = true`)** → **all RLS is moot for the app role**; isolation is 100% app-layer today, and any future MCP RLS must use a *different, non-bypass* role (doc 05 Option B/C). This is the single most important value for the MCP design.
- **`rolbypassrls = false`** → RLS (when strict) would actually constrain the app role (table owner is still subject because `FORCE` is set).

### F — Views / SECURITY DEFINER functions that could expose data (requirement #4)
```sql
SELECT schemaname, viewname, viewowner FROM pg_views WHERE schemaname = 'public';
SELECT n.nspname, p.proname, p.prosecdef AS security_definer
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prosecdef = true;
```
- We author none (R3); any rows here are Supabase-created. A `public` view owned by a privileged role + Data API + grants could expose underlying data even with table RLS — flag any that return.

---

## 4. If exposure is confirmed — containment options (to present, not execute)

**Do not change anything without explicit approval.** Ordered by safety/reversibility, exploiting R1 (the app doesn't use the Data API):

1. **Disable the Data API** (Dashboard → API → Data API) or **remove `public` from exposed schemas.** *Lowest regression* — R1 proves no app code depends on it. Fully reversible. **Recommended first containment** if exposure is confirmed.
2. **Revoke the grants:** `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;` + `ALTER DEFAULT PRIVILEGES … REVOKE …` for future tables. More surgical; keeps the Data API available for any future deliberate use. (Verify no Supabase-internal dependency first.)
3. **Replace `USING(true)` with deny-by-default** on the affected tables (drop the permissive policy; with RLS enabled and no permissive policy, default is deny). Larger change; interacts with the obsolete-policy analysis (doc 05) — not a quick fix.
4. **Network restriction** (Supabase network restrictions / allowed origins, paid tiers) as defence-in-depth.

**Note:** rotating the anon key is **not** the fix — it is public by design; the fix is grants/RLS/Data-API enablement.

---

## 5. Historical exposure, audit evidence, operational implications

- **Historical exposure window:** if confirmed, the anon key is **static and public**, so exposure would have existed for as long as the configuration has (likely since project creation, unless changed). There is no "it just started" — assume the full lifetime of the current config until evidence narrows it.
- **Audit evidence available:** Postgres does **not** log `SELECT`s by default, so there is no in-database read trail. The usable evidence is **Supabase's API gateway / Edge logs** (Dashboard → Logs → API / Postgres logs, retention-limited — typically days on lower tiers). Check for `/rest/v1/<table>` requests bearing the anon key from unexpected origins. Absence of logs ≠ absence of access (retention limits); presence is a strong signal.
- **Operational implications of containing:** by R1, disabling the Data API / revoking anon grants has **no impact on TSP users** (app uses Storage + Prisma only). Storage (incl. the public logo/avatar buckets) is a **separate** service and is unaffected by Data-API changes. So containment is genuinely low-risk operationally — the main caution is verifying no Supabase-managed feature you use (e.g. a dashboard tool) relies on it.

---

## 6. The 7 required establishments — status

| # | Requirement | Status |
|---|---|---|
| 1 | Data API enabled prod/staging? | **Live check A** (dashboard) |
| 2 | Which schemas exposed? | **Live check A/B** |
| 3 | Effective read/write/delete/execute perms of public roles (incl. inherited + default) | **Live check C** (grants + `pg_default_acl` + memberships) |
| 4 | Could tables/views/functions expose confidential info? | Repo: **no app-authored views/functions** (R3). Live: **checks C + F** for the table/grant exposure + any Supabase views/SECURITY-DEFINER |
| 5 | RLS actually enabled/enforced in prod? | **Live check D** |
| 6 | Which DB roles the app uses + BYPASSRLS? | Repo: **one shared role** (R5). Live: **check E** for `rolbypassrls` |
| 7 | Does existing TSP functionality rely on the Data API? | **Established: NO** (R1) — app uses Storage + Prisma only |

---

## 8. Live-check results log (updated as the founder runs them)

### Production (`gmkfustgwipgihpmpjpr`)
- **Check A (Data API) — 2026-11-28:** Data API **ON**; **2 of 2 schemas exposed**; **Exposed tables = 0 of 198**; **Exposed functions = 0 of 31**; "Automatically expose new tables" **OFF**. **Interpretation:** the API is enabled but **no table or function is actually exposed** ("exposed" = the grant to `anon`/`authenticated`), and new tables are not auto-exposed. Primary Finding-1 exposure **substantially de-risked for production**, pending the catalog-level grant confirmation (Check C). Evidence: founder dashboard screenshot.
- **Check C (grants) — 2026-11-28, COMPLETE:** **2b:** no `pg_default_acl` for `public` (future tables not auto-granted); broad anon/authenticated defaults only on Supabase-internal schemas (`storage`/`graphql_public`/`graphql`). **2a: 0 rows** — `anon`/`authenticated` hold **no grants on any `public` table**. **2c: 0 rows** — no inherited grants via role membership.
- **➡️ FINDING 1 — VERIFIED NOT-EXPOSED (production, via the Data API).** Data API is ON + `public` exposed at schema level, but **zero table grants to the public roles** → the public anon key cannot read application tables (PostgREST or GraphQL). The `USING(true)` policies are moot for this vector. Scope: closes the public-anon-key Data-API vector only; app-layer model + Storage are separate surfaces. No remediation required for this vector in production. _(Staging still to be checked — the "staging-only" RLS migration means staging may differ.)_
- **Check D (RLS state) — 2026-11-28:** 5 tables RLS **enabled+forced** (`Contact`, `ManualTask`, `PropertyTransaction`, `SolicitorFirm`, `User`) — the migration **did reach prod** (runs via `migrate deploy` regardless of the "staging only" comment) — but with the **permissive `USING(true)`** policy (no restriction). 7 tables **no RLS** (`ChainLink`, `ChaseTask`, `MilestoneCompletion`, `OutboundMessage`, `ReminderLog`, `TransactionDocument`, `TransactionNote`). Informational (Data API closed); confirms the obsolete-policy baseline.
- **Check E (app role BYPASSRLS) — 2026-11-28, PIVOTAL:** app connects as **`postgres`** (E2: `postgres.gmkfustgwipgihpmpjpr`), and **`postgres` has `rolbypassrls = TRUE`** (E1). `service_role` + `supabase_admin` also bypass (expected); `anon`/`authenticated`/`authenticator`/`dashboard_user` do **not**. **⇒ App isolation is 100% application-layer** (RLS cannot constrain the app role). **⇒ Decides ADR-005/014:** the MCP restricted role must be a **new non-`postgres`, non-BYPASSRLS role**; and **write protection must use TRIGGERS (ADR-014), not RLS `WITH CHECK`** — because the write cores run on the BYPASSRLS `postgres` connection where RLS policies are skipped but triggers still fire.
- **Check F (views/definer functions):** _pending (production)._

### Staging (`etidawkbqctarmsdjoxp`)
- _pending — run after production._

---

## 7. What I need from you (read-only, your dashboard)

Run **A → F on both projects** and paste back the results (or just the shapes — "C returned rows for SELECT on PropertyTransaction", "E shows rolbypassrls=true"). I'll interpret them, confirm whether exposure is real, and if so write up the containment recommendation **for your approval** (I will not execute any change). If everything comes back clean (Data API off, or zero anon/authenticated grants, or RLS deny-by-default), I'll record it as verified-not-exposed and we proceed to the MCP architecture decisions with a known baseline.
