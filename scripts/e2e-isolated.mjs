// Isolated ordinary-app browser regression harness (REUSABLE for future phases).
//
// Stands up a FULLY isolated app — disposable embedded Postgres (reused from the acceptance
// harnesses), schema pushed + seeded from the canonical fixtures (prisma/seed.ts + the playwright
// director seed), built to a SEPARATE output dir (.next-e2e, so it never touches a running
// `next dev`'s .next), and started on a SEPARATE port (3100) — then runs the Phase 2/3 Playwright
// specs against it and tears everything down. Physically cannot reach staging / production / the
// dev server: loopback-only embedded DB, and every external-service credential is BLANKED for the
// running app (no SendGrid / Stripe / Supabase / Anthropic / staging DB reachable).
//
//   npm run test:e2e-isolated            (all configured specs)
//   npm run test:e2e-isolated -- smoke-agent.spec.ts   (a subset, passed through to playwright)
//
// SCRIPTS_REGISTRY: reusable e2e harness; lifetime: ongoing (the isolated browser-regression capability).
import EmbeddedPostgres from "embedded-postgres";
import { spawn, execSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { config as loadEnv } from "dotenv";

const APP_PORT = 3100; // distinct from dev (3000/3001); static so the Playwright baseURL is stable
const DB = "sp_e2e";
const DIST = ".next-e2e";
// A FREE, DYNAMIC port for the disposable PG each run — so a leftover instance from an earlier
// (failed) run can never block a re-run (the previous fixed-port 5457 collision). Only the
// orchestrator + its children use the DB URL; Playwright never needs the PG port.
let PG_PORT, DB_URL;
function freePort() {
  return new Promise((res, rej) => {
    const s = createServer();
    s.on("error", rej);
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); });
  });
}

// Kill any leftover listener on the STATIC app port (3100) before starting. A prior run that was
// killed mid-flight (or whose teardown didn't land) can leave a zombie `next start` holding 3100 —
// then THIS run's `next start` fails with EADDRINUSE, the readiness probe passes against the ZOMBIE,
// and Playwright silently runs the whole suite against a stale app (wrong build, wrong fixtures). 3100
// is this harness's dedicated port (nothing else should ever use it — the dev server is 3000/3001),
// so freeing it is safe and intentional, not a blind kill. Win32 (netstat+taskkill) + POSIX (lsof).
function freeStaticAppPort(port) {
  try {
    if (process.platform === "win32") {
      const out = execSync(`netstat -ano -p tcp`, { encoding: "utf8" });
      const pids = new Set();
      for (const line of out.split(/\r?\n/)) {
        const m = line.match(/^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)/);
        if (m && Number(m[1]) === port) pids.add(m[2]);
      }
      for (const pid of pids) {
        console.log(`[e2e] freeing port ${port}: killing leftover PID ${pid} (zombie from a prior run)`);
        try { execSync(`taskkill /PID ${pid} /F /T`, { stdio: "ignore" }); } catch {}
      }
    } else {
      const out = execSync(`lsof -ti tcp:${port} -sTCP:LISTEN || true`, { encoding: "utf8" });
      for (const pid of out.split(/\s+/).filter(Boolean)) {
        console.log(`[e2e] freeing port ${port}: killing leftover PID ${pid} (zombie from a prior run)`);
        try { execSync(`kill -9 ${pid}`, { stdio: "ignore" }); } catch {}
      }
    }
  } catch { /* netstat/lsof hiccup — the explicit bind-check below is the real guard */ }
}

// External-service credentials the RUNNING app must NOT have (isolation guarantee). Blanked in the
// start env so the isolated app cannot reach any external service or the staging/prod DB.
const BLANK_KEYS = [
  "SENDGRID_API_KEY", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_ACCESS_TOKEN",
  "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "REPLICATE_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN",
  "PROD_DATABASE_URL", "MCP_DATABASE_URL", "LAND_REGISTRY_API_KEY", "EPC_API_KEY", "NEXT_PUBLIC_POSTHOG_KEY",
];

const passthru = process.argv.slice(2); // optional spec filter passed to playwright
let pg, dataDir, appProc, exitCode = 1;

function baseEnv() {
  // Load .env then .env.test.local (for TEST_PASSWORD + test account emails), into a fresh copy.
  const env = { ...process.env };
  for (const f of [".env", ".env.test.local"]) if (existsSync(f)) loadEnv({ path: f, processEnv: env, override: true });
  return env;
}

async function main() {
  PG_PORT = await freePort();
  DB_URL = `postgresql://e2e:e2e@127.0.0.1:${PG_PORT}/${DB}?schema=public`;
  console.log(`[e2e] starting disposable Postgres on 127.0.0.1:${PG_PORT} ...`);
  dataDir = mkdtempSync(join(tmpdir(), "sp-e2e-pg-"));
  pg = new EmbeddedPostgres({ databaseDir: dataDir, user: "e2e", password: "e2e", port: PG_PORT, persistent: false });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase(DB);

  const dbEnv = { ...baseEnv(), DATABASE_URL: DB_URL, DIRECT_URL: DB_URL };
  console.log("[e2e] pushing schema + seeding canonical fixtures ...");
  execSync("npx prisma db push --skip-generate --accept-data-loss", { env: dbEnv, stdio: "inherit" });
  execSync("npx prisma db seed", { env: dbEnv, stdio: "inherit" });
  // Test-specific fixtures (active files + chain + to-do + the playwright-baseline director), built
  // through the CANONICAL builders, kept OUT of prisma/seed.ts (normal app seed). Loopback-guarded.
  execSync("node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/e2e-fixtures.ts", { env: dbEnv, stdio: "inherit" });

  // ENQUIRIES signed-in audit: open EnquiryTracker loops on the seeded Hartwell
  // director's self-managed sales (canonical lifecycle) and opt that director into the
  // experimental appearance, so the Future Glass Enquiries page renders POPULATED for
  // them. Capture the director id (emitted on stdout) to pin FUTUREGLASS_AUTHORIZED_USER_ID
  // in the start env below. Additive + conditional — ordinary isolated runs are untouched.
  let enquiriesDirectorId = null;
  if (process.env.ENQUIRIES_CANONICAL_AUDIT === "1") {
    const out = execSync("node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/e2e-enquiries-fixtures.ts", { env: dbEnv, encoding: "utf8" });
    process.stdout.write(out);
    const m = out.match(/\[enquiries-fixtures\] DIRECTOR_ID=(\S+)/);
    enquiriesDirectorId = m ? m[1] : null;
    if (!enquiriesDirectorId) throw new Error("ENQUIRIES audit: could not resolve the seeded director id from the enquiries fixtures output.");
    console.log(`[e2e] ENQUIRIES audit: pinning FUTUREGLASS_AUTHORIZED_USER_ID to the seeded director ${enquiriesDirectorId}`);
  }

  // SHELL signed-in audit: isolates the PURE application-shell cutover. Seeds the Hartwell
  // director with open enquiry loops (so pages have real content/badges) but — unlike the
  // ENQUIRIES block — does NOT opt them into the experimental appearance pref. A SEPARATE
  // helper (scripts/e2e-shell-fixtures.ts) is used rather than editing the Enquiries
  // workstream's uncommitted scripts/e2e-enquiries-fixtures.ts. Capture the director id to
  // pin FUTUREGLASS_AUTHORIZED_USER_ID + activate SHELL_FG_CUTOVER in the start env below.
  // Additive + conditional — ordinary isolated runs are untouched.
  let shellDirectorId = null;
  if (process.env.SHELL_CANONICAL_AUDIT === "1") {
    const out = execSync("node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/e2e-shell-fixtures.ts", { env: dbEnv, encoding: "utf8" });
    process.stdout.write(out);
    const m = out.match(/\[shell-fixtures\] DIRECTOR_ID=(\S+)/);
    shellDirectorId = m ? m[1] : null;
    if (!shellDirectorId) throw new Error("SHELL audit: could not resolve the seeded director id from the shell fixtures output.");
    console.log(`[e2e] SHELL audit: pinning FUTUREGLASS_AUTHORIZED_USER_ID to the seeded director ${shellDirectorId}`);
  }

  // COMPLETIONS signed-in audit: isolates the PURE Completions cutover. Seeds the Hartwell
  // director with >= 1 EXCHANGED self-managed file carrying a completionDate (so the FG
  // Completions workspace renders POPULATED) but — like the SHELL block, and UNLIKE the
  // ENQUIRIES block — does NOT opt them into the experimental appearance pref. A SEPARATE helper
  // (scripts/e2e-completions-fixtures.ts) keeps the shell/enquiries workstreams untouched. Capture
  // the director id to pin FUTUREGLASS_AUTHORIZED_USER_ID + activate COMPLETIONS_FG_CUTOVER (and
  // SHELL_FG_CUTOVER, since the FG completion operational-feedback island lives in the FG shell) in
  // the start env below. Additive + conditional — ordinary isolated runs are untouched.
  let completionsDirectorId = null;
  if (process.env.COMPLETIONS_CANONICAL_AUDIT === "1") {
    const out = execSync("node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/e2e-completions-fixtures.ts", { env: dbEnv, encoding: "utf8" });
    process.stdout.write(out);
    const m = out.match(/\[completions-fixtures\] DIRECTOR_ID=(\S+)/);
    completionsDirectorId = m ? m[1] : null;
    if (!completionsDirectorId) throw new Error("COMPLETIONS audit: could not resolve the seeded director id from the completions fixtures output.");
    console.log(`[e2e] COMPLETIONS audit: pinning FUTUREGLASS_AUTHORIZED_USER_ID to the seeded director ${completionsDirectorId}`);
  }

  // BUILD with full env (so it compiles like staging) but the embedded DB + isolated dist dir.
  const buildEnv = { ...dbEnv, E2E_DIST_DIR: DIST, NEXTAUTH_URL: `http://localhost:${APP_PORT}` };
  // Dummy values for env vars that are present in Vercel but NOT in local .env and are REQUIRED at
  // build-time (lib/command/config.ts throws at module-eval during page-data collection). These are
  // test-only placeholders — the ordinary-app specs don't exercise admin-TOTP encryption or MCP auth.
  // Set only when genuinely absent, so a real local value always wins.
  const DUMMIES = {
    ADMIN_TOTP_ENCRYPTION_KEY: "0".repeat(64),
    ADMIN_AUDIT_HMAC_KEY: "e2e-isolated-audit-hmac-key-placeholder",
    NEXTAUTH_SECRET: "e2e-isolated-nextauth-secret-placeholder-0123456789",
    MCP_TOKEN_SECRET: "e2e-isolated-mcp-token-secret-placeholder-0123456789",
  };
  for (const [k, v] of Object.entries(DUMMIES)) if (!buildEnv[k]) buildEnv[k] = v;
  // E2E_SKIP_BUILD=1 reuses an existing .next-e2e (the app build is independent of the
  // Playwright specs, so iterating on a spec needs no rebuild). Falls back to a real build
  // if the dir is absent. Use ONLY when the app source is unchanged since the last build.
  if (process.env.E2E_SKIP_BUILD === "1" && existsSync(DIST)) {
    console.log(`[e2e] E2E_SKIP_BUILD=1 — reusing existing ${DIST} (no rebuild)`);
  } else {
    console.log(`[e2e] building app to ${DIST} ...`);
    execSync("npx next build", { env: buildEnv, stdio: "inherit" });
  }

  // START with external keys BLANKED (isolation) on the separate port + dist dir.
  const startEnv = { ...buildEnv, NODE_ENV: "production", PORT: String(APP_PORT), EMAIL_SANDBOX_MODE: "true" };
  for (const k of BLANK_KEYS) startEnv[k] = "";
  // Align the Playwright login credentials to what prisma/seed.ts actually creates (it hashes the
  // fixed password "Hartwell2024!" and seeds Hartwell & Partners accounts). playwright.isolated.config.ts
  // does NOT load .env.test.local, so these come from here. The default director taylor@akeman-residential
  // isn't in this seed → point it at a seeded director. admin (ellisaskey@) + progressor
  // (ellis@thesalesprogressor) are seeded by email already.
  startEnv.TEST_PASSWORD = "Hartwell2024!";
  if (process.env.HUB_CANONICAL_AUDIT === "1") {
    delete startEnv.FUTUREGLASS_AUTHORIZED_USER_ID;
    startEnv.HUB_CANONICAL_AUDIT = "1";
  }
  if (process.env.REMINDERS_CANONICAL_AUDIT === "1") {
    // Reminders signed-in audit: resolve the authorised account by email (clear any id pin) and
    // activate the restricted Reminders cutover in THIS isolated env ONLY — production stays OFF.
    delete startEnv.FUTUREGLASS_AUTHORIZED_USER_ID;
    startEnv.REMINDERS_CANONICAL_AUDIT = "1";
    startEnv.REMINDERS_FG_CUTOVER = "true";
  }
  if (process.env.ENQUIRIES_CHASE_AUDIT === "1") startEnv.ENQUIRIES_CHASE_AUDIT = "1";
  if (process.env.ENQUIRIES_CANONICAL_AUDIT === "1") {
    // Enquiries signed-in audit: the OPPOSITE of the Hub block — Enquiries renders off
    // the existing opt-in `enabled` appearance gate (NO Enquiries cutover flag exists,
    // and none is added). PIN FUTUREGLASS_AUTHORIZED_USER_ID to the seeded director so
    // that director resolves authorized=true; the fixtures opted them in, so `enabled`
    // is true and the Future Glass Enquiries page renders for them in THIS isolated env
    // ONLY — production stays on the Ellis-only allowlist, unaffected.
    startEnv.ENQUIRIES_CANONICAL_AUDIT = "1";
    if (enquiriesDirectorId) startEnv.FUTUREGLASS_AUTHORIZED_USER_ID = enquiriesDirectorId;
  }
  if (process.env.SHELL_CANONICAL_AUDIT === "1") {
    // Shell signed-in audit: isolate the PURE application-shell cutover. PIN
    // FUTUREGLASS_AUTHORIZED_USER_ID to the seeded director so they resolve authorized=true,
    // and turn on SHELL_FG_CUTOVER so the Future Glass SHELL (top + left nav) is their sole
    // shell in THIS isolated env ONLY — production stays on the Ellis-only allowlist with the
    // shell cutover OFF. Crucially we do NOT set HUB/REMINDERS/ENQUIRIES_FG_CUTOVER and the
    // fixtures do NOT opt the director in, so pages that gate CONTENT on their own cutover or
    // the opt-in keep rendering Current content inside the Future Glass shell.
    startEnv.SHELL_CANONICAL_AUDIT = "1";
    startEnv.SHELL_FG_CUTOVER = "true";
    if (shellDirectorId) startEnv.FUTUREGLASS_AUTHORIZED_USER_ID = shellDirectorId;
  }
  if (process.env.COMPLETIONS_CANONICAL_AUDIT === "1") {
    // Completions signed-in audit: isolate the PURE Completions cutover. PIN
    // FUTUREGLASS_AUTHORIZED_USER_ID to the seeded director so they resolve authorized=true,
    // turn on COMPLETIONS_FG_CUTOVER so the Future Glass Completions CONTENT is their sole
    // appearance (pref-independent), and ALSO turn on SHELL_FG_CUTOVER so the Future Glass shell
    // (which hosts the completion operational-feedback island) is present — in THIS isolated env
    // ONLY; production stays on the Ellis-only allowlist with both cutovers OFF. The fixtures do
    // NOT opt the director in, so this proves the cutover flag alone triggers Future Glass.
    startEnv.COMPLETIONS_CANONICAL_AUDIT = "1";
    startEnv.COMPLETIONS_FG_CUTOVER = "true";
    startEnv.SHELL_FG_CUTOVER = "true";
    if (completionsDirectorId) startEnv.FUTUREGLASS_AUTHORIZED_USER_ID = completionsDirectorId;
  }
  startEnv.TEST_DIRECTOR_EMAIL = "alex@hartwellpartners.co.uk";
  startEnv.TEST_NEGOTIATOR_EMAIL = "emily@hartwellpartners.co.uk"; // seeded negotiator (prisma/seed.ts)
  // Business OS e2e wiring (Support M3, Batch 7 §2.1): deterministic draft
  // generator + a short debounce so isolated-support-drafts.spec.ts can exercise
  // the FULL AI-draft lifecycle (cron → ready → use/edit/send → stale →
  // regenerate) with NO live model calls (ANTHROPIC_API_KEY is blanked above
  // regardless; the generator seam also hard-ignores the flag on Vercel
  // production — lib/services/support/drafts.ts). The spec drives the
  // support-drafts cron route with CRON_SECRET; guarantee a value when the
  // local .env has none so the route's bearer check is a real comparison.
  startEnv.SUPPORT_DRAFT_TEST_GENERATOR = "true";
  startEnv.SUPPORT_DRAFT_DEBOUNCE_SECONDS = "2";
  if (!startEnv.CRON_SECRET) startEnv.CRON_SECRET = "e2e-isolated-cron-secret";
  // Business OS Batch 8E (isolated-outreach-connect.spec.ts): the outreach
  // connection card derives its status from OUTREACH_MAILBOX_ADDRESS. A fixed
  // test value keeps the card's env-state deterministic; it ENABLES nothing
  // (dispatch + replies have their own switches, both left unset = off) and no
  // Microsoft credential exists in this harness, so no Graph call can succeed.
  startEnv.OUTREACH_MAILBOX_ADDRESS = "hello@salesprogressorapp.co.uk";
  freeStaticAppPort(APP_PORT); // kill any zombie on 3100 so OUR next start binds (not a stale app)
  console.log(`[e2e] starting app on http://localhost:${APP_PORT} (external services blanked) ...`);
  appProc = spawn("npx", ["next", "start", "-p", String(APP_PORT)], { env: startEnv, stdio: "inherit", shell: process.platform === "win32" });
  // If `next start` dies before it answers (e.g. EADDRINUSE — a zombie still held the port), fail
  // LOUD instead of letting the readiness probe pass against the zombie and running the suite against
  // a stale app. This is exactly the contamination mode that produced a misleading pass/fail set.
  let appExited = false;
  appProc.on("exit", (code) => { appExited = true; if (code) console.error(`[e2e] next start exited early with code ${code}`); });

  // Wait for the app to answer.
  const deadline = Date.now() + 120_000;
  for (;;) {
    if (appExited) throw new Error("next start exited before becoming ready on :" + APP_PORT + " (port in use / build-start failure) — refusing to run against a possibly-stale app");
    if (Date.now() > deadline) throw new Error("app did not become ready on :" + APP_PORT + " within 120s");
    try { const r = await fetch(`http://localhost:${APP_PORT}/login`); if (r.status < 500) break; } catch {}
    await new Promise((r) => setTimeout(r, 2000));
  }
  // Pre-seed the cookie-consent choice (cookie + localStorage) so the consent banner never renders.
  // In the isolated prod build it SSRs visible then unmounts on hydration once consent is "decided",
  // and the specs' dismissCookieBanner click raced that unmount ("element detached from DOM") → 30s
  // hangs. Pre-seeding makes getConsent() return decided → banner never shows → dismissCookieBanner
  // no-ops. Pure test setup; no assertion is weakened. (lib/analytics/consent.ts: key "cookie-consent".)
  const consentLs = JSON.stringify({ analytics: false, decidedAt: Date.now() });
  writeFileSync("e2e/.isolated-storage.json", JSON.stringify({
    cookies: [{ name: "cookie-consent", value: "declined", domain: "localhost", path: "/", expires: Math.floor(Date.now() / 1000) + 31536000, httpOnly: false, secure: false, sameSite: "Lax" }],
    origins: [{ origin: `http://localhost:${APP_PORT}`, localStorage: [{ name: "cookie-consent", value: consentLs }] }],
  }));
  console.log("[e2e] app ready — running Playwright isolated regression ...");

  // Playwright inherits TEST_PASSWORD etc. from startEnv; drive the already-running app.
  const pw = spawn("npx", ["playwright", "test", "-c", "playwright.isolated.config.ts", ...passthru], { env: startEnv, stdio: "inherit", shell: process.platform === "win32" });
  exitCode = await new Promise((res) => pw.on("exit", (c) => res(c ?? 1)));
}

async function teardown() {
  console.log("[e2e] tearing down ...");
  // On Windows, `appProc` is an `npx` wrapper that spawns a grandchild `next start` node process;
  // appProc.kill("SIGTERM") only kills the wrapper, orphaning the grandchild that actually holds
  // port 3100 (the zombie that then contaminates the NEXT run). Kill the whole process TREE by PID
  // (taskkill /T) on Windows; plain kill elsewhere. freeStaticAppPort() on the next run is the belt;
  // this is the braces.
  try {
    if (appProc && appProc.pid && !appProc.killed) {
      if (process.platform === "win32") execSync(`taskkill /PID ${appProc.pid} /F /T`, { stdio: "ignore" });
      else appProc.kill("SIGTERM");
    }
  } catch {}
  try { freeStaticAppPort(APP_PORT); } catch {} // sweep any straggler still on 3100
  try { if (pg) await pg.stop(); } catch {}
  try { if (dataDir) rmSync(dataDir, { recursive: true, force: true }); } catch {}
  // `next build` rewrites next-env.d.ts to reference the active distDir (.next-e2e here); restore it
  // so the working tree isn't left pointing at the isolated build output. Build output (.next-e2e) is
  // gitignored; any stray gallery snapshot dirs are left for an explicit --update-snapshots run.
  try { execSync("git checkout -- next-env.d.ts", { stdio: "ignore" }); } catch {}
}

main()
  .catch((e) => { console.error("[e2e] FATAL:", e.message); exitCode = 1; })
  .finally(async () => { await teardown(); process.exit(exitCode); });
