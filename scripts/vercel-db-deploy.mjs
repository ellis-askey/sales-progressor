#!/usr/bin/env node
// Vercel build helper: chooses the right Prisma command based on environment.
// - Production: `prisma migrate deploy` (applies new migrations to live DB)
// - Preview/staging: `prisma db push --skip-generate` (syncs schema, no migration history needed)
// - Local: skip entirely
//
// SAFETY (2026-12-14): the preview/staging push deliberately does NOT pass
// `--accept-data-loss`. db push syncs the staging DB to the DEPLOYED code's schema;
// with that flag a deploy whose schema is a SUBSET of staging (an isolated
// single-feature branch, or drift) silently DROPPED tables/data (2026-12-13 incident:
// an isolated Enquiries candidate dropped 8 staging tables). Without the flag, any
// destructive diff makes db push exit non-zero and FAIL the build — no silent
// deletion. A legitimate destructive staging change must be run manually + reviewed.

import { execSync } from "node:child_process";

const env = process.env.VERCEL_ENV;

if (!env) {
  console.log("[db-deploy] Not on Vercel — skipping DB sync");
  process.exit(0);
}

const run = (cmd, opts = {}) => {
  console.log("[db-deploy]", cmd.replace(/--url "[^"]*"/g, "--url [private]"));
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
    // Reuse transactional SQL after schema push, which only creates the column.
    run(`npx prisma db execute --url "${directUrl}" --file prisma/migrations/20261216120000_client_assignment_terms/migration.sql`);
    run(`npx prisma db execute --url "${directUrl}" --file prisma/sql/verify-client-terms.sql`);
  } else {
    throw new Error("Cannot verify database constraints without a direct connection");
  }
}
