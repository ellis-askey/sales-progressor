// lib/mcp/db/canonical-harness.ts
//
// Brings up a DISPOSABLE local Postgres (embedded-postgres — no Docker/system
// install), applies the ACTUAL TSP schema via `prisma db push`, installs the I-1
// database-level protections (roles, RLS, write-guard trigger, shared-chain view),
// seeds fictitious transactions, and returns connection strings for the privileged
// app role and the restricted MCP role. Isolated dev DB only — never touches
// staging/prod and never sees real client data.

import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { realpath, rm } from "node:fs/promises";
import { existsSync, realpathSync } from "node:fs";
import { basename, dirname, resolve, sep } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { Client } from "pg";
import { PrismaClient } from "@prisma/client";
import { CANONICAL_RLS_SQL, APP_DB_ROLE, MCP_DB_ROLE, APP_DB_PASSWORD, MCP_DB_PASSWORD } from "@/lib/mcp/db/canonical-rls";
import { MCP_PERSISTENCE_SQL } from "@/lib/mcp/db/mcp-persistence";
import { seedCanonical } from "@/lib/mcp/db/seed-canonical";

export interface CanonicalPg {
  port: number;
  superuserUrl: string; // postgres — used for db push + seed only
  appUrl: string; // tsp_app — ordinary application (BYPASSRLS); the live-app analogue
  prismaAppUrl: string; // bounded fixture pool for concurrent setup on Windows
  mcpUrl: string; // tsp_mcp — restricted MCP role (RLS + write-guard apply)
  stop: () => Promise<void>;
}

async function freeLocalPort(requested: number): Promise<number> {
  if (!Number.isInteger(requested) || requested < 0 || requested > 65535) throw new Error("Invalid test port");
  return new Promise((resolve, reject) => {
    const listener = createServer();
    listener.once("error", reject);
    listener.listen(requested, "127.0.0.1", () => {
      const address = listener.address();
      listener.close(() => {
        if (!address || typeof address === "string") reject(new Error("No test port available"));
        else resolve(address.port);
      });
    });
  });
}

// The approval suites independently refuse databases outside 5460–5469.
// Only the default may move. Never silently change an explicit request.
export async function confirmationTestPort(requested = process.env.MCP_TEST_PORT) {
  if (requested !== undefined) {
    const port = Number(requested);
    if (!Number.isInteger(port) || port < 5460 || port > 5469) throw new Error("Expected a local test port in 5460 to 5469");
    return freeLocalPort(port);
  }
  for (const port of [5462, 5460, 5461, 5463, 5464, 5465, 5466, 5467, 5468, 5469]) {
    try { return await freeLocalPort(port); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error;
    }
  }
  throw new Error("All approved local confirmation test ports are busy.");
}

// The Windows taskkill used by embedded-postgres can orphan PostgreSQL
// children and keep the pilot's output pipes open after the last assertion.
// Use the bundled server controller for this disposable cluster only.
async function startTestServer(pg: EmbeddedPostgres, dir: string, runId: string, port: number) {
  if (process.platform !== "win32" || process.arch !== "x64") {
    await pg.start();
    return () => pg.stop();
  }
  const bundle = "@embedded-postgres/windows-x64";
  const { pg_ctl: controller } = await import(bundle) as { pg_ctl: string };
  const root = await realpath(tmpdir());
  const target = await realpath(dir);
  if (!target.startsWith(root + sep) || dirname(target) !== await realpath(dirname(dir)) ||
      basename(target) !== basename(dir) || !basename(target).endsWith("-" + runId)) {
    throw new Error("Refusing an unrecognised temporary test directory.");
  }
  function control(...args: string[]) {
    // A busy Windows host can take more than 30s to initialise the server.
    // pg_ctl can return a timeout while the server continues to boot.
    const seconds = 240;
    const result = spawnSync(controller, ["-D", target, "-w", "-t", String(seconds), ...args], {
      stdio: "ignore", windowsHide: true, timeout: (seconds + 30) * 1000,
    });
    if (result.error || result.status !== 0) throw new Error("Disposable Postgres could not " + args[0]);
  }
  let stopped = false;
  function stop() {
    if (stopped) return;
    if (realpathSync(dir) !== target) throw new Error("Test directory changed before shutdown.");
    control("stop", "-m", "fast");
    stopped = true;
    process.off("exit", onExit);
  }
  function onExit() {
    try { stop(); } catch { process.exitCode = 1; }
  }
  process.once("exit", onExit);
  try {
    control("start", "-l", resolve(target, "postgres.log"), "-o", "-h 127.0.0.1 -p " + port);
  } catch (error) {
    // Never stop another database on a reused port or remove a directory
    // whose server has not shut down. Use only this validated cluster root.
    if (await realpath(dir) !== target) {
      process.off("exit", onExit);
      throw new Error("Test directory changed during startup.");
    }
    if (existsSync(resolve(target, "postmaster.pid"))) {
      try { stop(); } catch (cleanupError) {
        throw new AggregateError([error, cleanupError], "Check the failed test cluster at " + target);
      }
    } else {
      process.off("exit", onExit);
    }
    throw error;
  }
  let cleanup: Promise<void> | undefined;
  return () => cleanup ??= (async () => {
    if (await realpath(dir) !== target) throw new Error("Test directory changed before shutdown.");
    stop();
    if (await realpath(dir) !== target) throw new Error("Test directory changed during shutdown.");
    await rm(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
  })();
}

export async function startCanonicalPg(opts?: { port?: number; dir?: string; log?: (s: string) => void }): Promise<CanonicalPg> {
  const port = await freeLocalPort(opts?.port ?? 0);
  // A test run never reuses or removes another process's database directory.
  const runId = randomUUID();
  const dir = (opts?.dir ?? resolve(tmpdir(), "tsp-canonical")) + "-" + runId;
  const log = opts?.log ?? (() => {});
  // Combined step emails contain the portal arrow. The Windows default
  // code page cannot store it in a signed review. Keep real message text
  // intact in the disposable database on every platform.
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "postgres", port, persistent: false,
    // Only this empty disposable cluster is created without a disk flush.
    // The running server keeps its normal durability and transaction settings.
    initdbFlags: ["--encoding=UTF8", "--no-sync"] });
  await pg.initialise();
  const stop = await startTestServer(pg, dir, runId, port);

  const superuserUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`;
  try {
    // Apply the ACTUAL TSP schema to the disposable DB (no migration files; dev only).
    log("applying the real TSP schema via `prisma db push`...");
    const push = spawnSync("npx", ["prisma", "db", "push", "--skip-generate", "--accept-data-loss"], {
      env: { ...process.env, DATABASE_URL: superuserUrl, DIRECT_URL: superuserUrl },
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
      shell: true,
    });
    if (push.status !== 0) {
      throw new Error(`prisma db push failed (${push.status}):\n${push.stdout}\n${push.stderr}`);
    }

    // Install the I-1 protections (roles, RLS, trigger, shared-chain view).
    const admin = new Client({ connectionString: superuserUrl });
    await admin.connect();
    await admin.query(CANONICAL_RLS_SQL);
    await admin.query(MCP_PERSISTENCE_SQL); // I-4: additive Mcp* tables (dev DB only)
    await admin.end();

    // Seed fictitious data through a privileged client (defaults for the real schema).
    const seedClient = new PrismaClient({ datasources: { db: { url: superuserUrl } } });
    try {
      await seedCanonical(seedClient);
    } finally {
      await seedClient.$disconnect();
    }
  } catch (err) {
    await stop();
    throw err;
  }

  const url = (user: string, pw: string) => `postgresql://${user}:${pw}@127.0.0.1:${port}/postgres`;
  // On Windows each new connection starts another server process. Bound
  // Prisma's initial burst when building all the milestones for a test sale.
  // Leave raw pg clients, the restricted role and transaction limits alone.
  const appUrl = url(APP_DB_ROLE, APP_DB_PASSWORD);
  const fixture = new URL(appUrl);
  if (process.platform === "win32") {
    fixture.searchParams.set("connection_limit", "5");
    fixture.searchParams.set("connect_timeout", "60");
    fixture.searchParams.set("pool_timeout", "90");
  }
  return {
    port,
    superuserUrl,
    appUrl,
    prismaAppUrl: fixture.href,
    mcpUrl: url(MCP_DB_ROLE, MCP_DB_PASSWORD),
    stop,
  };
}
