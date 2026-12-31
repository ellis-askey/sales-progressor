#!/usr/bin/env node
// Vercel build helper: chooses the right Prisma command based on environment.
// - Production: `prisma migrate deploy` (applies new migrations, incl. raw-SQL constraints, in order)
// - Staging with the pre-applied appointment schema: verification only (see below).
// - Other previews: `prisma db push` + raw-SQL object re-apply + schema verification
// - Local: skip entirely
//
// 2026-12-13 incident fix: an isolated deploy ran `db push --accept-data-loss` against a SUBSET schema
// and silently DROPPED eight tables belonging to concurrent workstreams. Safeguards now in force:
//   1. `--accept-data-loss` is REMOVED from the staging push — a stale/subset schema that would drop a
//      table now FAILS the build loudly instead of silently destroying data.
//   2. Raw-SQL objects Prisma can't express (partial-unique indexes, the client-fee-terms capture
//      trigger) are RE-APPLIED idempotently after every push (db push drops them as drift and never
//      recreates them) — preserving the DB-level safeguards.
//   3. An explicit post-sync VERIFICATION fails the build if any required table, raw-SQL constraint or
//      the client-pricing-capture trigger is missing, so a broken schema can never reach the live alias.

import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const env = process.env.VERCEL_ENV;

if (!env) {
  console.log("[db-deploy] Not on Vercel — skipping DB sync");
  process.exit(0);
}

const run = (cmd, opts = {}) => {
  // Redact the connection string (it carries credentials) from the build log.
  console.log("[db-deploy]", cmd.replace(/--url "[^"]*"/g, "--url [private]"));
  execSync(cmd, { stdio: "inherit", ...opts });
};

// The staging database contains extra tables/columns from other workstreams.
// This release was applied transactionally, including protections db push cannot
// express. Pin the exception to this schema so future migrations cannot be skipped.
const appointmentSchema = "a306cdb9f47aae5066dcaab8b0131bac8555c2e4f63552f92497cdeb4e37ae8c";
const stagingRelease = env === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "staging"
  && createHash("sha256").update(readFileSync("prisma/schema.prisma", "utf8").replaceAll("\r\n", "\n"))
    .digest("hex") === appointmentSchema;

if (stagingRelease) {
  console.log("[db-deploy] Checking the pre-applied staging schema (read only)");
  for (const file of ["verify-staging-schema", "verify-client-terms", "verify-staging-appointments"]) {
    run(`npx prisma db execute --schema prisma/schema.prisma --file prisma/sql/${file}.sql`, {
      env: { ...process.env, DIRECT_URL: process.env.DIRECT_URL || process.env.DATABASE_URL },
    });
  }
} else if (env === "production") {
  // Production applies migrations in order (raw-SQL constraints come from the migration files).
  run("npx prisma migrate deploy");
  run("npx prisma db execute --schema prisma/schema.prisma --file prisma/sql/verify-client-terms.sql");
} else {
  // Preview/staging. NOTE: no `--accept-data-loss` — a schema that would drop a table fails loudly.
  run("npx prisma db push --skip-generate");

  // Raw-SQL objects db push cannot express — re-applied idempotently on the DIRECT (session)
  // connection, which supports DDL (the transaction pooler may not).
  const directUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (directUrl) {
    // Partial-unique indexes (billing safeguards) — db push drops these as drift.
    run(`npx prisma db execute --url "${directUrl}" --file prisma/sql/staging-raw-constraints.sql`);
    // Client-assignment fee-terms column + capture trigger. Idempotent: ADD COLUMN IF NOT EXISTS,
    // CREATE OR REPLACE FUNCTION, DROP TRIGGER IF EXISTS + CREATE TRIGGER — safe to re-run every deploy.
    run(`npx prisma db execute --url "${directUrl}" --file prisma/migrations/20261216120000_client_assignment_terms/migration.sql`);
    // Explicit verification: required tables + raw-SQL constraints + client-pricing trigger MUST exist
    // post-sync, else fail the build before the live alias moves.
    run(`npx prisma db execute --url "${directUrl}" --file prisma/sql/verify-staging-schema.sql`);
    run(`npx prisma db execute --url "${directUrl}" --file prisma/sql/verify-client-terms.sql`);
  } else {
    console.warn("[db-deploy] No DIRECT_URL/DATABASE_URL — skipping raw-constraint re-apply + verification");
  }
}
