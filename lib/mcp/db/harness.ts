// lib/mcp/db/harness.ts
//
// Spins up a DISPOSABLE local Postgres (embedded-postgres — no Docker, no system
// install), applies the P-G schema (two roles, RLS, write-guard triggers) + seed,
// and returns connection strings for the privileged app role and the restricted
// MCP role. Tear down with stop(). Synthetic only; never touches staging/prod.

import EmbeddedPostgres from "embedded-postgres";
import { Client } from "pg";
import { SETUP_SQL, SEED_SQL, MCP_DB_ROLE, APP_DB_ROLE, MCP_DB_PASSWORD, APP_DB_PASSWORD } from "@/lib/mcp/db/schema";

export interface DisposablePg {
  port: number;
  appUrl: string; // tsp_app — ordinary application (BYPASSRLS)
  mcpUrl: string; // tsp_mcp — restricted MCP role (RLS + triggers apply)
  stop: () => Promise<void>;
}

const DEFAULT_DIR = "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/2d38740a-a500-4aaf-aee9-142b2656c1f3/scratchpad/pgdata-pg";

export async function startDisposablePg(opts?: { port?: number; dir?: string }): Promise<DisposablePg> {
  const port = opts?.port ?? 5456;
  const dir = opts?.dir ?? DEFAULT_DIR;
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: "postgres", password: "postgres", port, persistent: false });
  await pg.initialise();
  await pg.start();

  const admin = new Client({ host: "127.0.0.1", port, user: "postgres", password: "postgres", database: "postgres" });
  await admin.connect();
  await admin.query(SETUP_SQL);
  await admin.query(`GRANT CONNECT ON DATABASE postgres TO ${MCP_DB_ROLE}, ${APP_DB_ROLE};`);
  await admin.query(`GRANT USAGE ON SCHEMA public TO ${MCP_DB_ROLE}, ${APP_DB_ROLE};`);
  await admin.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${APP_DB_ROLE};`);
  await admin.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${APP_DB_ROLE};`);
  await admin.query(SEED_SQL);
  await admin.end();

  const url = (user: string, pw: string) => `postgresql://${user}:${pw}@127.0.0.1:${port}/postgres`;
  return {
    port,
    appUrl: url(APP_DB_ROLE, APP_DB_PASSWORD),
    mcpUrl: url(MCP_DB_ROLE, MCP_DB_PASSWORD),
    stop: async () => {
      await pg.stop();
    },
  };
}
