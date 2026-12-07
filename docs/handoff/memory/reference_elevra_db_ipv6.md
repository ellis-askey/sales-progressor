---
name: reference-elevra-db-ipv6
description: "Elevra live DB direct host is IPv6-only; when local network lacks IPv6, apply migrations via Supabase dashboard SQL editor (shared pooler doesn't serve this project)"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 5479a8e5-1d1e-4389-9670-d90126b53736
---

Elevra/Cadence live Supabase (project ref `tggirkpgbihcckbzgcgb`) migration connectivity:

- The direct DB host `db.tggirkpgbihcckbzgcgb.supabase.co` resolves **AAAA (IPv6) only** — no A record. `scripts/db/apply-migration.cjs` with `SUPABASE_DB_URL` works ONLY on days/networks with IPv6 egress. When the network has no IPv6, it fails `getaddrinfo ENOTFOUND` (or `EADDRNOTAVAIL` on the IPv6 literal). This is the network, not the app — it worked fine on IPv6-capable days (applied 0241-0244 that way).
- The shared Supavisor pooler (`aws-0-<region>.pooler.supabase.com`, user `postgres.tggirkpgbihcckbzgcgb`) returns "tenant/user not found" in EVERY region — this project is NOT served by the shared pooler. Don't waste time sweeping regions.
- **PRIMARY METHOD (2026-12-03): apply migrations MYSELF via the Supabase Management API over HTTPS — no more pasting SQL.** Ellis added a Personal Access Token to `.env` as `SUPABASE_ACCESS_TOKEN` (account-wide; revocable). `POST https://api.supabase.com/v1/projects/tggirkpgbihcckbzgcgb/database/query` with `{"query": "<full migration SQL>"}` and `Authorization: Bearer <token>` runs arbitrary **DDL** (create table/function/trigger, alter) and returns the result rows; HTTP 201 = success. Helper script pattern: read token in-process from `.env` (never print/commit it), POST each migration file. Project is **PostgreSQL 17** (so PG16-only builtins like `jsonb_object_agg_strict` are fine). This applies to the LIVE Elevra DB (one project, no separate staging) — treat as production, apply on Ellis's "push Alex's work" go-ahead, report results. Ellis's standing instruction: "I never want to be doing these SQL's myself again." So: merge → verify → push code → apply migrations via Management API → probe. Don't hand him SQL to paste unless the token is missing/revoked.
- Older fallback (pre-token, or if token revoked): hand Ellis the SQL to paste into the Supabase Dashboard → SQL Editor. Append `notify pgrst, 'reload schema';` so the app picks up new tables/columns.
- **Verification** works over IPv4 via REST (`SUPABASE_URL` + service key, GET the new table/column) OR via the same Management API (`select ... from information_schema` / `pg_proc`). The REST service key does CRUD/RPC only, NOT DDL — that was the whole reason for pasting before the Management API token.

Migrations applied to live Elevra DB so far: 0241-0244 (marketplace, 2026-09-05) direct; 0245_onboarding_progress (2026-09-14) via dashboard SQL editor. See [[project_elevra_marketplace_merge]].
