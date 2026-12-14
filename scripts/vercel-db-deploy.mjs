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

const cmd =
  env === "production"
    ? "npx prisma migrate deploy"
    : "npx prisma db push --skip-generate";

console.log(`[db-deploy] VERCEL_ENV=${env} → running: ${cmd}`);
execSync(cmd, { stdio: "inherit" });
