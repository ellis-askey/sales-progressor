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
import { rmSync } from "node:fs";
import { rmdir } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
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
  mcpUrl: string; // tsp_mcp — restricted MCP role (RLS + write-guard apply)
  stop: () => Promise<void>;
}

const DEFAULT_DIR = "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/2d38740a-a500-4aaf-aee9-142b2656c1f3/scratchpad/pgdata-canonical";

async function freeLocalPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const listener = createServer();
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", () => {
      const address = listener.address();
      listener.close(() => {
        if (!address || typeof address === "string") reject(new Error("No test port available"));
        else resolve(address.port);
      });
    });
  });
}

export async function startCanonicalPg(opts?: { port?: number; dir?: string; log?: (s: string) => void }): Promise<CanonicalPg> {
  const port = opts?.port === 0 ? await freeLocalPort() : opts?.port ?? 5457;
  const dir = opts?.dir ?? DEFAULT_DIR;
  const log = opts?.log ?? (() => {});
  // Disposable: start from a clean cluster dir every run (a prior crash can leave it
  // populated, which embedded-postgres' initialise() refuses).
  rmSync(dir, { recursive: true, force: true });
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "postgres", port, persistent: false });
  await pg.initialise();
  await pg.start();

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
    await pg.stop();
    throw err;
  }

  const url = (user: string, pw: string) => `postgresql://${user}:${pw}@127.0.0.1:${port}/postgres`;
  return {
    port,
    superuserUrl,
    appUrl: url(APP_DB_ROLE, APP_DB_PASSWORD),
    mcpUrl: url(MCP_DB_ROLE, MCP_DB_PASSWORD),
    stop: async () => {
      try {
        await pg.stop();
      } catch (error) {
        // The Windows process tree can hold the empty directory briefly after
        // the parent exits. Only retry the final, non-recursive rmdir.
        const e = error as NodeJS.ErrnoException;
        if (process.platform !== "win32" || e.code !== "EBUSY" || e.syscall !== "rmdir" ||
            !e.path || resolve(e.path) !== resolve(dir)) throw error;
        for (let attempt = 1; attempt <= 10; attempt++) {
          await wait(100 * attempt);
          try {
            await rmdir(dir);
            return;
          } catch (retry) {
            if ((retry as NodeJS.ErrnoException).code === "ENOENT") return;
            if ((retry as NodeJS.ErrnoException).code !== "EBUSY" || attempt === 10) throw retry;
          }
        }
      }
    },
  };
}
