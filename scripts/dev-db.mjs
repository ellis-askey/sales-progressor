// Disposable, PERSISTENT local Postgres for Command Centre business-ops dev work
// (Costs, Forecasting, Objectives, Roadmap). Uses embedded-postgres — no Docker,
// no system install — on 127.0.0.1:5433 (distinct from the MCP test harness on
// 5456). Loopback only: it is physically incapable of reaching staging/prod.
// Pair with .env.dev and ALWAYS run Prisma via `dotenv -e .env.dev --override`.
//
// Run (leave open in its own terminal):  node scripts/dev-db.mjs
// Stop: Ctrl-C.  Data persists in DATA_DIR across restarts.
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";

const DATA_DIR = "C:/Users/ellis/dev-pg-data";
const PORT = 5433;

const pg = new EmbeddedPostgres({
  databaseDir: DATA_DIR,
  user: "postgres",
  password: "postgres",
  port: PORT,
  persistent: true,
});

// initialise() creates the cluster; only do it once (PG_VERSION marks an
// already-initialised data dir).
if (!existsSync(`${DATA_DIR}/PG_VERSION`)) {
  console.log(`[dev-db] initialising cluster in ${DATA_DIR} ...`);
  await pg.initialise();
}
await pg.start();
console.log(`[dev-db] Postgres up on 127.0.0.1:${PORT} (db "postgres"). Leave this running.`);

const stop = async () => {
  console.log("\n[dev-db] stopping ...");
  try { await pg.stop(); } catch {}
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
// Keep the process alive.
setInterval(() => {}, 1 << 30);
