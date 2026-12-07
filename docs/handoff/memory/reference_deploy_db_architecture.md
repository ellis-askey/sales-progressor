---
name: reference_deploy_db_architecture
description: "Staging deploys use `prisma db push` (schema-only); only prod runs `migrate deploy` — staging can't validate raw-SQL migrations"
metadata: 
  node_type: memory
  type: reference
  originSessionId: fedfeb6d-aa49-4811-a158-9e970efb2fef
---

`scripts/vercel-db-deploy.mjs` (run in the Vercel build) branches on `VERCEL_ENV`:
- **production** → `npx prisma migrate deploy` (applies migration SQL files, records `_prisma_migrations`).
- **preview/staging** → `npx prisma db push --accept-data-loss --skip-generate` (syncs schema.prisma to the DB; does NOT run migration files, does NOT record migration history).

**Consequence:** anything expressible in schema.prisma (new tables/columns) reaches staging via db push, but a **raw-SQL migration** (e.g. partial unique indexes, data dedupe, backfills, `WHERE`-clause indexes Prisma can't represent) is **skipped on staging entirely** and only ever runs on prod. So "verify on staging" does NOT test raw migrations or the constraints they add.

To validate a raw migration before prod: apply its SQL manually against staging via the pooler (session pooler / DIRECT_URL, since the direct 5432 host is IPv6-only from Ellis's machine — see [[reference_elevra_db_ipv6]] pattern), test behaviour, then let prod's migrate deploy apply it for real. Staging's `_prisma_migrations` ledger is stale by design (last real entry ~2026-09-15) — don't trust it to reflect current staging schema.
