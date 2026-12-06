// scripts/local-acceptance-serve.ts
//
// BROWSER running-app regression base (Phase 3 §9.7). Stands up the FULL Next.js app against the
// SAME isolated, external-side-effects-off embedded postgres that scripts/local-acceptance.ts uses,
// so the ordinary new-sale WIZARD can be driven in a real browser (Playwright) — the founder
// clarification that driving createSaleFlow directly is integration coverage but does NOT replace
// browser-level verification. Reuses the embedded-postgres tooling + fictitious seeds; no new infra.
//
//   Run:  npm run local:acceptance:serve     (stop with Ctrl-C)
//   Then: npx playwright test e2e/surface-new-sale-wizard-isolated.spec.ts
//
// Isolation is identical to local-acceptance.ts: loopback-only DB, no SendGrid/Stripe/push/WhatsApp
// creds, MCP globally disabled + delivery intercept forced. The app inherits that env, so completing
// the wizard in the browser creates a REAL file in the isolated DB and fires NO external side effect.
// Verified fail-closed before the app starts.
//
// RUNS ALONGSIDE A RUNNING `next dev` (2026-12-06): this used to `next dev --turbopack`, which in
// Next 16 takes an exclusive lock on the shared `.next` dir — so it could not run while the founder's
// dev server was up. It now mirrors scripts/e2e-isolated.mjs: an isolated `next build` to a SEPARATE
// dist dir (.next-acceptance-serve, via E2E_DIST_DIR) followed by a production `next start`. A prod
// build/start never touches a dev server's `.next`, so the two coexist. Costs a one-off ~100s build
// at startup (unavoidable for dev-server coexistence).
//
// SCRIPTS_REGISTRY: dev tooling for Connected-Intelligence Phase 3 browser running-app regression.
// Reusable (not one-shot). Delete when a shared CI e2e harness supersedes it. Author: Connected
// Intelligence. Date: 2026-12-05.

process.env.NODE_ENV = "development";
process.env.NEXTAUTH_SECRET ??= "local-acceptance-serve-only";
// External side effects OFF (same as local-acceptance.ts).
process.env.SENDGRID_API_KEY = "";
process.env.DEV_EMAIL_REDIRECT = "local-acceptance-sink@example.invalid";
process.env.STRIPE_SECRET_KEY = "";
process.env.STRIPE_WEBHOOK_SECRET = "";
process.env.VAPID_PRIVATE_KEY = "";
process.env.VAPID_PUBLIC_KEY = "";
process.env.WHATSAPP_ACCESS_TOKEN = "";
process.env.MCP_GLOBAL_DISABLE = "true";
process.env.MCP_DELIVERY_MODE = "intercept";
process.env.PROGRESSION_BUSINESSES_ENABLED = "true";
process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@127.0.0.1:5999/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;

import type { ChildProcess } from "node:child_process";

const say = (s: string) => process.stdout.write(s + "\n");
const DB_PORT = Number(process.env.LOCAL_ACCEPTANCE_SERVE_DB_PORT ?? 5473);
const APP_PORT = Number(process.env.LOCAL_ACCEPTANCE_SERVE_APP_PORT ?? 3457);
const DIR = "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/4356dda8-ceb1-4b04-b87a-6ca07614307e/scratchpad/pgdata-acceptance-serve";
// Isolated build output dir — a prod build/start here never clobbers a running `next dev`'s `.next`.
const DIST = ".next-acceptance-serve";
// Build-time-required env vars present in Vercel but not local .env (lib/command/config.ts throws at
// module-eval during page-data collection). Test-only placeholders; set only when genuinely absent so
// a real local value always wins. Mirrors scripts/e2e-isolated.mjs.
const BUILD_DUMMIES: Record<string, string> = {
  ADMIN_TOTP_ENCRYPTION_KEY: "0".repeat(64),
  ADMIN_AUDIT_HMAC_KEY: "acceptance-serve-audit-hmac-key-placeholder",
  NEXTAUTH_SECRET: "acceptance-serve-nextauth-secret-placeholder-0123456789",
  MCP_TOKEN_SECRET: "acceptance-serve-mcp-token-secret-placeholder-0123456789",
};

async function waitForHttp(url: string, timeoutMs: number): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { redirect: "manual" });
      if (res.status > 0) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}

async function main(): Promise<void> {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const { PrismaClient } = await import("@prisma/client");

  say("\nlocal:acceptance:serve -- bringing up the isolated embedded postgres...");
  const pg = await startCanonicalPg({ port: DB_PORT, dir: DIR, log: (s) => say("  " + s) });
  // Point THIS process's module singletons (@/lib/prisma, @/lib/command/prisma) at the embedded DB
  // BEFORE the dynamic imports below, so the parent's seed (completeMilestone -> recordEvent ->
  // commandDb) writes to the embedded DB rather than the placeholder url (same as local-acceptance.ts).
  process.env.DATABASE_URL = pg.appUrl;
  process.env.DIRECT_URL = pg.superuserUrl;

  // ── Isolation verification (fail-closed before the app starts) ──
  const urls = [pg.superuserUrl, pg.appUrl, pg.mcpUrl];
  const loopbackOnly = urls.every((u) => /@(127\.0\.0\.1|localhost):/.test(u));
  const FORBIDDEN = ["gmkfustgwipgihpmpjpr", "etidawkbqctarmsdjoxp", "supabase.co", "pooler.supabase.com"];
  const noForbidden = urls.every((u) => FORBIDDEN.every((h) => !u.includes(h)));
  if (!loopbackOnly || !noForbidden) {
    say("ISOLATION CHECK FAILED -- aborting (not safely isolated).");
    await pg.stop();
    process.exit(1);
  }

  const { FIC, DEV_PASSWORD } = await import("@/lib/mcp/db/seed-canonical");
  const { seedDemoRich } = await import("@/lib/mcp/db/seed-demo-rich");
  const app = new PrismaClient({ datasources: { db: { url: pg.appUrl } } });
  say("  seeding the fictitious pipeline (director + agency + milestone definitions)...");
  await seedDemoRich(app).catch((e) => say("  (seedDemoRich note: " + (e as Error).message + ")"));
  if ((await app.progressionBusiness.count({ where: { isTsp: true } })) === 0) {
    await app.progressionBusiness.create({ data: { id: "acc-tsp-biz", name: "The Sales Progressor", isTsp: true } }).catch(() => {});
  }
  await app.$disconnect();

  // ── Isolated production BUILD (separate dist dir) then START — coexists with a running `next dev` ──
  const { spawn, execSync } = await import("node:child_process");
  const buildEnv: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "production",
    E2E_DIST_DIR: DIST,
    DATABASE_URL: pg.appUrl,
    DIRECT_URL: pg.superuserUrl,
    NEXTAUTH_URL: `http://localhost:${APP_PORT}`,
  };
  for (const [k, v] of Object.entries(BUILD_DUMMIES)) if (!buildEnv[k]) buildEnv[k] = v;
  say(`  building the app to ${DIST} (isolated dist — one-off ~100s; never touches a dev server's .next)...`);
  execSync("npx next build", { env: buildEnv, stdio: "inherit", shell: process.platform === "win32" ? true : undefined });

  say(`  starting next start on :${APP_PORT} against the embedded DB...`);
  const child: ChildProcess = spawn(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["next", "start", "-p", String(APP_PORT)],
    {
      env: { ...buildEnv, PORT: String(APP_PORT) },
      stdio: "inherit",
      shell: process.platform === "win32",
    },
  );

  // On Windows, `child` is an npx wrapper that spawns a grandchild `next start` node process; a bare
  // child.kill() leaves the grandchild holding the port. Kill the whole tree by PID (taskkill /T).
  const killAppTree = () => {
    try {
      if (child.pid && process.platform === "win32") execSync(`taskkill /PID ${child.pid} /F /T`, { stdio: "ignore" });
      else child.kill();
    } catch { /* */ }
  };

  const ready = await waitForHttp(`http://localhost:${APP_PORT}/login`, 180_000);
  if (!ready) {
    say("next start did not become ready within 180s -- tearing down.");
    killAppTree();
    await pg.stop();
    process.exit(1);
  }

  say("\n──────────────────────────────────────────────────────────────────");
  say("  ISOLATED BROWSER REGRESSION ENVIRONMENT IS UP (external side-effects OFF).");
  say(`  App:            http://localhost:${APP_PORT}`);
  say(`  Sign in:        ${FIC.emailADirector}  /  ${DEV_PASSWORD}   (agency-A director, self-managed)`);
  say(`  New-sale wizard: http://localhost:${APP_PORT}/agent/transactions/new`);
  say("  Completing the wizard creates a REAL file in the isolated DB; nothing leaves. Ctrl-C to stop.");
  say("──────────────────────────────────────────────────────────────────\n");

  const shutdown = async () => {
    say("\nShutting down...");
    killAppTree();
    await pg.stop().catch(() => {});
    // `next build` rewrites next-env.d.ts to reference the active distDir (.next-acceptance-serve);
    // restore it so the working tree isn't left pointing at the isolated build output (.next-* is
    // gitignored). Same cleanup as scripts/e2e-isolated.mjs.
    try { execSync("git checkout -- next-env.d.ts", { stdio: "ignore" }); } catch { /* */ }
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  await new Promise<never>(() => {});
}

main().catch((err) => { process.stderr.write(`local-acceptance-serve fatal: ${(err as Error).stack ?? err}\n`); process.exit(1); });
