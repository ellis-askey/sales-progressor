// scripts/mcp-e2e-serve.ts
//
// Slice 4 — a PERSISTENT isolated test environment you can connect your Claude app to
// and drive in natural language. Boots the disposable dev DB (real schema + fictitious
// seed) + the LIVE canonical (deps-mode) MCP server, seeds a demo sale with portal
// contacts + initialised milestones, prints the connection details, and stays up until
// Ctrl-C. Intercepted communications only (nothing leaves); restricted role for all
// data; no production anything.
//
// Run: npm run mcp:e2e-serve     (stop with Ctrl-C)
// SCRIPTS_REGISTRY: dev tooling for Connected-Intelligence slice 4 (live test env).
// Delete when the production gateway exists. Author: Connected Intelligence. 2026-11-28.

process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";
process.env.NODE_ENV ??= "development";
process.env.SENDGRID_API_KEY ??= "SG.dummy-dev-only";
process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;

import type { Server as HttpServer } from "node:http";

const PORT = Number(process.env.MCP_E2E_PORT ?? 3404);
const BASE = `http://localhost:${PORT}`;
const DIR = "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/2d38740a-a500-4aaf-aee9-142b2656c1f3/scratchpad/pgdata-e2e-serve";
const say = (s: string) => process.stdout.write(s + "\n");

async function main(): Promise<void> {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
  const { PrismaClient } = await import("@prisma/client");

  say("\nBringing up the isolated test environment (real schema + fictitious seed)...");
  const pg = await startCanonicalPg({ port: 5460, dir: DIR, log: (s) => say("  " + s) });
  process.env.DATABASE_URL = pg.superuserUrl;
  process.env.DIRECT_URL = pg.superuserUrl;

  const { buildApp } = await import("@/lib/mcp/http/server");
  const { FIC, DEV_PASSWORD } = await import("@/lib/mcp/db/seed-canonical");
  const { seedDemoRich } = await import("@/lib/mcp/db/seed-demo-rich");

  const authDb = new PrismaClient({ datasources: { db: { url: pg.appUrl } } });
  const mcpDb = new McpPrisma(pg.mcpUrl);

  // Rich fictitious pipeline (~14 active sales across stages, chains, enquiries, tasks,
  // correspondence, chases, holds, comm prefs) layered on the seedCanonical base.
  say("  seeding the rich demo pipeline...");
  await seedDemoRich(authDb);
  const activeCount = await authDb.propertyTransaction.count({ where: { status: { in: ["active", "on_hold"] }, isDemo: false } });

  const server: HttpServer = await new Promise((resolve) => { const s = buildApp(BASE, { authDb, mcpDb }).listen(PORT, () => resolve(s)); });

  say("\n──────────────────────────────────────────────────────────────────");
  say("  LIVE isolated MCP demonstration environment is UP.");
  say(`  Local MCP endpoint:  ${BASE}/mcp   (${activeCount} active fictitious sales)`);
  say("  Connect a Claude app via the mcp-remote bridge — see");
  say("    docs/active/connected-intelligence/20-connect-your-claude-app.md");
  say("  Sign in at the OAuth prompt with a fictitious account:");
  say(`    • Agency A director (estate agent):  ${FIC.emailADirector}  / ${DEV_PASSWORD}`);
  say(`    • Agency A negotiator:               nadia@fic.example / ${DEV_PASSWORD}`);
  say(`    • TSP sales progressor:              ${FIC.emailTspProgressor}  / ${DEV_PASSWORD}`);
  say(`    • Agency B director:                 ${FIC.emailBDirector} / ${DEV_PASSWORD}`);
  say("  Agency A and Agency B are fully isolated from each other.");
  say("  Communications are intercepted (nothing is sent). Ctrl-C to stop + tear down.");
  say("  Reset to original: Ctrl-C, then re-run `npm run mcp:e2e-serve` (fresh DB each time).");
  say("──────────────────────────────────────────────────────────────────\n");

  const shutdown = async () => {
    say("\nShutting down the test environment...");
    await new Promise<void>((r) => server.close(() => r()));
    await authDb.$disconnect().catch(() => {});
    await mcpDb.end().catch(() => {});
    await pg.stop().catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  await new Promise<never>(() => {}); // stay up until a signal
}

main().catch((err) => { process.stderr.write(`e2e-serve fatal: ${(err as Error).stack ?? err}\n`); process.exit(1); });
