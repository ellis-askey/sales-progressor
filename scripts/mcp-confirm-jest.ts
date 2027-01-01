// scripts/mcp-confirm-jest.ts
//
// I-5b runner: boots the isolated embedded-postgres dev DB (real TSP schema + seed)
// in a tsx process — where ESM `embedded-postgres` loads fine — then launches jest
// against it with DATABASE_URL pointed at the dev DB. The jest integration tests
// (confirm-baseline / confirm-equivalence / confirm-mcp) therefore run the REAL
// services against a REAL isolated database, with nothing business-critical mocked
// (jest only stubs the `server-only` bundler marker, per jest.config.ts). This keeps
// the embedded-postgres ESM lifecycle out of jest's CJS transform.
//
// Run: npm run mcp:confirm-jest   (optionally pass a test path filter as argv[2])
//
// SCRIPTS_REGISTRY: dev tooling for Connected-Intelligence I-5b. Delete when the
// pilot gateway has an equivalent e2e. Author: Connected Intelligence. 2026-11-28.

process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";
process.env.NODE_ENV ??= "development";
process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;

import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
const DIR = join(tmpdir(), "tsp-confirm-jest-" + randomUUID());
const say = (s: string) => process.stdout.write(s + "\n");

async function main(): Promise<void> {
  const { startCanonicalPg, confirmationTestPort } = await import("@/lib/mcp/db/canonical-harness");
  const filter = process.argv[2] ?? "__tests__/mcp/.*\\.int\\.test\\.ts";

  say("Booting the isolated dev DB (real schema + seed) for the I-5b jest integration tests...");
  // Suites independently require a loopback 546x dev cluster before mutating any data.
  const port = await confirmationTestPort();
  const pg = await startCanonicalPg({ port, dir: DIR, log: (s) => say("  " + s) });
  // These integration tests verify the LIVE execution path (effects reach 'done', client
  // notifications dispatch). The fail-closed default is "intercept" (ADR-021), which HOLDS
  // external effects — so enable MCP + set delivery live on this isolated test DB. The
  // intercept default + the HELD gate are verified separately by mcp-controls-verify.
  let status = 1;
  try {
    const { PrismaClient: PC } = await import("@prisma/client");
    const seedDb = new PC({ datasources: { db: { url: pg.appUrl } } });
    try {
      await seedDb.systemSetting.upsert({ where: { id: "singleton" }, update: { mcpEnabled: true, mcpDeliveryMode: "live" }, create: { id: "singleton", mcpEnabled: true, mcpDeliveryMode: "live" } });
    } finally {
      await seedDb.$disconnect();
    }
    // Override testPathIgnorePatterns (which excludes *.int.test.ts for normal runs)
    // so the integration tests are included here, against the booted dev DB.
    // Isolated suites use separate Prisma and pg clients. Release their pools
    // between two sequential Jest processes instead of exhausting PostgreSQL
    // near the end of the full run. Keep a requested subset in one process.
    const shards = process.argv[2] ? [[]] : [["--shard=1/2"], ["--shard=2/2"]];
    status = 0;
    for (const shard of shards) {
      if (shard.length) say("Running integration tests " + shard[0]);
      const run = spawnSync(process.execPath, [
        require.resolve("jest/bin/jest"), filter, ...shard, "--runInBand", "--colors",
        "--testPathIgnorePatterns", "/node_modules/", "/.claude/",
      ], {
        env: {
          ...process.env,
          DATABASE_URL: pg.superuserUrl,
          DIRECT_URL: pg.superuserUrl,
          MCP_DEV_APP_URL: pg.appUrl,
          MCP_DEV_MCP_URL: pg.mcpUrl,
        },
        stdio: "inherit",
      });
      if (run.error) throw run.error;
      if (run.status !== 0) status = run.status ?? 1;
    }
  } finally {
    await pg.stop();
  }
  process.exitCode = status;
}

main().catch((err) => { process.stderr.write(`confirm-jest runner fatal: ${(err as Error).stack ?? err}\n`); process.exit(1); });
