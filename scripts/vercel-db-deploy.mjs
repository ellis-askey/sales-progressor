#!/usr/bin/env node
// Vercel build helper: chooses the right Prisma command based on environment.
// - Production: `prisma migrate deploy` (applies new migrations, incl. raw-SQL constraints, in order)
// - Preview/staging: NON-DESTRUCTIVE `prisma db push` + raw-SQL constraint re-apply + schema verification
// - Local: skip entirely
//
// 2026-12-13 incident fix: an isolated deploy ran `db push --accept-data-loss` against a SUBSET schema
// and silently DROPPED eight tables belonging to concurrent workstreams. Safeguards now in force:
//   1. `--accept-data-loss` is REMOVED from the staging push — a stale/subset schema that would drop a
//      table now FAILS the build loudly instead of silently destroying data.
//   2. Raw-SQL constraints Prisma can't express (partial-unique indexes) are RE-APPLIED after every push
//      (db push drops them as drift and never recreates them) — preserving the DB-level safeguards.
//   3. An explicit post-sync VERIFICATION fails the build if any required table or raw-SQL constraint is
//      missing, so a broken schema can never reach the live alias.

import { execSync } from "node:child_process";

const env = process.env.VERCEL_ENV;

if (!env) {
  console.log("[db-deploy] Not on Vercel — skipping DB sync");
  process.exit(0);
}

const run = (cmd, opts = {}) => {
  console.log(`[db-deploy] → ${cmd}`);
  execSync(cmd, { stdio: "inherit", ...opts });
};

if (env === "production") {
  // Production applies migrations in order (raw-SQL constraints come from the migration files).
  run("npx prisma migrate deploy");
  run("npx prisma db execute --schema prisma/schema.prisma --file prisma/sql/verify-client-terms.sql");
} else {
  // Preview/staging. NOTE: no `--accept-data-loss` — a schema that would drop a table fails loudly.
  run("npx prisma db push --skip-generate");

  // Raw-SQL constraints db push cannot express — re-applied idempotently on the DIRECT (session)
  // connection, which supports DDL (the transaction pooler may not).
  const directUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (directUrl) {
    run(`npx prisma db execute --url "${directUrl}" --file prisma/sql/staging-raw-constraints.sql`);
    run(`npx prisma db execute --url "${directUrl}" --file prisma/migrations/20261216120000_client_assignment_terms/migration.sql`);
    run(`npx prisma db execute --url "${directUrl}" --file prisma/sql/verify-client-terms.sql`);
    // Explicit verification: required tables + raw-SQL constraints MUST exist post-sync, else fail.
    run(`npx prisma db execute --url "${directUrl}" --file prisma/sql/verify-staging-schema.sql`);
  } else {
    console.warn("[db-deploy] No DIRECT_URL/DATABASE_URL — skipping raw-constraint re-apply + verification");
  }
}
