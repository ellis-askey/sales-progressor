---
name: feedback_prod_migrations_via_migrate_deploy
description: "Prod builds run `prisma migrate deploy` — NEVER apply prod migrations with db execute/db push alone; you'll cause P3009 and every prod build fails"
metadata:
  node_type: memory
  type: feedback
  originSessionId: e5cb85e0-9804-4f38-bc09-9e2ef16a95a5
---

The Vercel prod build runs `node scripts/vercel-db-deploy.mjs` → `npx prisma migrate deploy` before `next build` (build cmd: `node scripts/vercel-db-deploy.mjs && prisma generate && next build`).

**Why:** If you apply a prod migration by running its SQL directly (`prisma db execute --file …/migration.sql`) WITHOUT recording it in Prisma's migration history, the next prod build's `migrate deploy` re-tries that migration, it fails ("column/table already exists"), Prisma records it as a FAILED migration, and **P3009 then blocks EVERY subsequent prod build** — the code never deploys even though the push "succeeded". Burned by this 2026-08-17: told Ellis "it's on prod" when the builds were failing and prod was still on the old commit; only the DB changes had landed.

**How to apply a prod migration correctly (pick one):**
1. **Preferred — just push the migration file.** Let the Vercel build's `migrate deploy` apply it. `migrate deploy` only runs the specific migration SQL (NOT a schema diff), so it's safe even with the schema drift that makes `db push` dangerous. This is the normal path; don't hand-apply.
2. If you DO hand-apply via `db execute` (e.g. to get staging/prod in sync before the code deploys), you MUST immediately record it: `prisma migrate resolve --applied <migration_name>` against that DB, or the build breaks.

**Recovery from P3009** (a failed/incomplete migration blocking builds): inspect `_prisma_migrations` (rows with `finished_at` null = failed). Since the objects already exist, roll forward with `prisma migrate resolve --applied <name>` for the failed one AND any later pending ones whose objects exist. Then `prisma migrate status` should say "Database schema is up to date!", and re-trigger the build. Use `--applied` (marks done), NOT `--rolled-back` (which makes it retry and fail again). Run migrate commands with `npx dotenv -e .env.production -- npx prisma migrate …` (session pooler 5432 works). See [[project_chase_count_and_agent_email_log]].

**Also:** always check the Vercel deploy actually went GREEN before telling Ellis "it's live". A push succeeding ≠ the build succeeding.
