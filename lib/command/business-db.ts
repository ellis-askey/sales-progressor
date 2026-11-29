import { PrismaClient } from "@prisma/client";
import { commandDb } from "@/lib/command/prisma";

// ─── Business-ops Prisma client ──────────────────────────────────────────────
// The Command Centre business-operating-system data (Costs & Expenditure,
// Financial Forecasting, Objectives & KPIs, Business Roadmap) lives in the SAME
// database as the rest of the platform — the tables are created by the
// `20261129120000_add_business_ops_workspaces` migration (prod via
// `migrate deploy`, staging/preview via `db push`). So in every deployed
// environment `businessDb` is just `commandDb` (the Command-Centre client on the
// main connection), and reads/writes land on the real prod/staging database.
//
// The one exception is LOCAL development: set `BUSINESS_DATABASE_URL` (e.g. in
// .env.local) to an isolated local Postgres so business-ops dev work never
// touches staging. When that var is unset (every deployed build) it falls
// straight through to `commandDb`.
//
// Import boundary: usable only under lib/command/**, app/command/**,
// app/api/command/** (eslint no-command-import-outside), same as commandDb.

const overrideUrl = process.env.BUSINESS_DATABASE_URL;

const globalForBusiness = globalThis as unknown as { businessPrisma?: PrismaClient };

export const businessDb: PrismaClient = overrideUrl
  ? (globalForBusiness.businessPrisma ??
     new PrismaClient({ datasources: { db: { url: overrideUrl } }, log: ["error"] }))
  : commandDb;

if (overrideUrl && process.env.NODE_ENV !== "production") {
  globalForBusiness.businessPrisma = businessDb;
}
