// scripts/mcp-e2e-serve-remote.ts
//
// Slice 4 — TEMPORARY remote demonstration endpoint that replicates the eventual
// customer onboarding experience: a public HTTPS URL you add in Claude's NATIVE
// Connectors UI and sign into with a TSP account. It is an ephemeral Cloudflare quick
// tunnel in front of the LOCAL isolated demo server (disposable embedded-postgres,
// fictitious data, intercepted comms). No permanent infra, no paid services, no
// staging/production anything. Random URL, strong rotated demo passwords, public
// hardening (rate limits + time-limited single-use auth), a hard max lifetime, and
// immediate teardown (tunnel URL dies the instant this process stops).
//
// Run: npm run mcp:e2e-serve-remote     (Ctrl-C to tear down; auto-stops after the cap)
// SCRIPTS_REGISTRY: dev tooling for the slice-4 remote demo. Delete with the e2e scripts.

process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";
process.env.NODE_ENV ??= "development";
process.env.SENDGRID_API_KEY = "SG.dummy-dev-only"; // force: never a real sender key
process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;

import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes, createHash, randomUUID } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const PORT = Number(process.env.MCP_E2E_PORT ?? 3405);
const LOCAL = `http://localhost:${PORT}`;
const DIR = "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/2d38740a-a500-4aaf-aee9-142b2656c1f3/scratchpad/pgdata-e2e-remote";
const CF = "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/2d38740a-a500-4aaf-aee9-142b2656c1f3/scratchpad/cloudflared.exe";
const MAX_MINUTES = Number(process.env.MCP_E2E_MAX_MINUTES ?? 120); // hard lifetime cap
const say = (s: string) => process.stdout.write(s + "\n");
const strongPw = () => randomBytes(15).toString("base64url"); // ~20 chars, paste-friendly

let cfProc: ChildProcess | null = null;
let server: HttpServer | null = null;
let pgRef: { stop: () => Promise<void> } | null = null;
let killTimer: NodeJS.Timeout | null = null;
let shuttingDown = false;

async function shutdown(reason: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  say(`\nShutting down the remote demo (${reason})...`);
  if (killTimer) clearTimeout(killTimer);
  try { cfProc?.kill("SIGKILL"); } catch { /* ignore */ }
  try { await new Promise<void>((r) => (server ? server.close(() => r()) : r())); } catch { /* ignore */ }
  try { await pgRef?.stop(); } catch { /* ignore */ }
  say("Tunnel URL is now dead; isolated DB torn down. Nothing persists.");
  process.exit(0);
}

// Start the cloudflared quick tunnel and resolve its public https URL — but ONLY after
// the edge connection is actually REGISTERED (not merely when the URL is first printed),
// so the hostname is routable before we try to use it. cloudflared's full log is kept on
// `cfLog` for diagnosis.
export const cfLog: string[] = [];
function startTunnel(): Promise<string> {
  return new Promise((resolve, reject) => {
    cfProc = spawn(CF, ["tunnel", "--no-autoupdate", "--url", LOCAL], { stdio: ["ignore", "pipe", "pipe"] });
    let url: string | null = null;
    let settled = false;
    const onData = (buf: Buffer) => {
      const s = buf.toString();
      cfLog.push(s);
      const m = s.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (m && !url) url = m[0];
      // Resolve only once the tunnel is registered with the edge AND we have the URL.
      if (url && !settled && /Registered tunnel connection/.test(s)) { settled = true; resolve(url); }
    };
    cfProc.stdout?.on("data", onData);
    cfProc.stderr?.on("data", onData);
    cfProc.on("exit", (c) => { if (!settled) { settled = true; reject(new Error(`cloudflared exited (${c}) before registering`)); } });
    // Fallback: if we somehow saw a URL but not the registration line, resolve on the URL
    // after a grace period rather than hang forever.
    setTimeout(() => { if (!settled && url) { settled = true; resolve(url); } }, 20_000);
    setTimeout(() => { if (!settled) { settled = true; reject(new Error("timed out waiting for the tunnel to register")); } }, 45_000);
  });
}

// Reproduce the real OAuth login against the PUBLIC url (discovery -> DCR -> authorize
// -> credential login -> token) and make one MCP call. Returns true if all steps pass.
async function verifyPublic(base: string, email: string, password: string): Promise<boolean> {
  const RES = `${base}/mcp`;
  const asm = (await (await fetch(`${base}/.well-known/oauth-authorization-server`)).json()) as { authorization_endpoint: string; token_endpoint: string; registration_endpoint: string };
  say(`  discovery OK (${base})`);
  const reg = (await (await fetch(asm.registration_endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: ["http://127.0.0.1:9777/cb"], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], client_name: "remote-verify" }) })).json()) as { client_id: string };
  say("  dynamic client registration OK");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const authUrl = new URL(asm.authorization_endpoint);
  authUrl.search = new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: "http://127.0.0.1:9777/cb", code_challenge: challenge, code_challenge_method: "S256", resource: RES, scope: "sales:read", state: randomUUID() }).toString();
  const pending = new URL((await fetch(authUrl, { redirect: "manual" })).headers.get("location")!, base).searchParams.get("pending");
  say("  /authorize parked a login request OK");
  const comp = await fetch(`${base}/tsp-login/complete`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, redirect: "manual", body: new URLSearchParams({ pending: pending!, email, password, totp: "" }).toString() });
  const code = comp.headers.get("location") ? new URL(comp.headers.get("location")!).searchParams.get("code") : null;
  if (!code) { say(`  !! credential login FAILED (status ${comp.status})`); return false; }
  say("  credential login OK");
  const tok = (await (await fetch(asm.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: verifier, client_id: reg.client_id, redirect_uri: "http://127.0.0.1:9777/cb", resource: RES }).toString() })).json()) as { access_token?: string };
  if (!tok.access_token) { say("  !! token exchange FAILED"); return false; }
  say("  token exchange OK");
  const transport = new StreamableHTTPClientTransport(new URL(RES), { requestInit: { headers: { Authorization: `Bearer ${tok.access_token}` } } });
  const client = new Client({ name: "remote-verify", version: "0.0.0" });
  await client.connect(transport);
  const r = await client.callTool({ name: "list_sales", arguments: {} });
  await client.close();
  const n = ((r as { content?: Array<{ text?: string }> }).content ?? []).map((c) => c.text ?? "").join("\n");
  const ok = /demo-s|fic-sale/.test(n);
  say(`  MCP call over the public endpoint OK (${ok ? "returned the fictitious pipeline" : "NO sales?!"})`);
  return ok;
}

async function main(): Promise<void> {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
  const { PrismaClient } = await import("@prisma/client");

  say("\nBringing up the isolated demo DB (real schema + fictitious seed)...");
  const pg = await startCanonicalPg({ port: 5461, dir: DIR, log: () => {} });
  pgRef = pg;
  process.env.DATABASE_URL = pg.superuserUrl;
  process.env.DIRECT_URL = pg.superuserUrl;

  // ── Isolation guard: refuse to expose anything unless the process is pointed at the
  //    local disposable dev DB with a dummy mailer — never staging/production. ──
  const dbOk = /127\.0\.0\.1:5461/.test(process.env.DATABASE_URL ?? "");
  const mailOk = (process.env.SENDGRID_API_KEY ?? "").startsWith("SG.dummy");
  if (!dbOk || !mailOk) { say(`ABORT: isolation check failed (db=${dbOk} mail=${mailOk}).`); await shutdown("isolation check failed"); return; }
  say(`  isolation: DB=disposable dev cluster (127.0.0.1:5461), mailer=dummy, comms intercepted ✓`);

  const { buildApp } = await import("@/lib/mcp/http/server");
  const { FIC } = await import("@/lib/mcp/db/seed-canonical");
  const { seedDemoRich } = await import("@/lib/mcp/db/seed-demo-rich");
  const { hash } = await import("bcryptjs");

  const authDb = new PrismaClient({ datasources: { db: { url: pg.appUrl } } });
  const mcpDb = new McpPrisma(pg.mcpUrl);

  say("  seeding the rich demo pipeline...");
  await seedDemoRich(authDb);

  // Rotate ALL login passwords to strong random values (so the public window never
  // accepts the dev default). Print only the usable-for-sign-in accounts.
  const creds: Array<{ label: string; id: string; email: string; pw: string }> = [
    { label: "Agency A director (estate agent)", id: FIC.userADirector, email: FIC.emailADirector, pw: strongPw() },
    { label: "Agency A negotiator", id: "fic-user-a-neg", email: "nadia@fic.example", pw: strongPw() },
    { label: "TSP sales progressor", id: FIC.userTspProgressor, email: FIC.emailTspProgressor, pw: strongPw() },
    { label: "Agency B director", id: FIC.userBDirector, email: FIC.emailBDirector, pw: strongPw() },
  ];
  for (const c of creds) await authDb.user.update({ where: { id: c.id }, data: { password: await hash(c.pw, 10) } });
  // Scramble the remaining (non-interactive) accounts too, so the dev default is dead everywhere.
  for (const id of [FIC.user2fa, FIC.userAdmin]) await authDb.user.update({ where: { id }, data: { password: await hash(strongPw(), 10) } }).catch(() => {});
  const activeCount = await authDb.propertyTransaction.count({ where: { status: { in: ["active", "on_hold"] }, isDemo: false } });

  say("Starting the Cloudflare quick tunnel...");
  const publicUrl = await startTunnel();
  say(`  tunnel URL: ${publicUrl}`);

  // The OAuth issuer/redirect/audience MUST be the public URL, so build the app with it.
  server = buildApp(publicUrl, { authDb, mcpDb }, { publicHardening: true }).listen(PORT);
  say("  origin server listening; waiting for the tunnel hostname to propagate...");
  await new Promise((r) => setTimeout(r, 8000)); // propagation grace before first verify

  say("\nVerifying the full OAuth + MCP flow against the PUBLIC HTTPS address...");
  let ok = false;
  for (let i = 0; i < 8 && !ok; i++) { try { ok = await verifyPublic(publicUrl, creds[0].email, creds[0].pw); } catch (e) { say(`  (attempt ${i + 1} not ready: ${(e as Error).message})`); await new Promise((r) => setTimeout(r, 5000)); } }
  if (!ok) {
    say("ABORT: public verification did not pass — NOT handing over an unverified endpoint.");
    say("  last cloudflared lines:\n" + cfLog.slice(-6).join(""));
    await shutdown("verification failed");
    return;
  }

  killTimer = setTimeout(() => void shutdown(`max lifetime ${MAX_MINUTES}m reached`), MAX_MINUTES * 60_000);
  process.on("SIGINT", () => void shutdown("Ctrl-C"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  say("\n══════════════════════════════════════════════════════════════════");
  say("  TEMPORARY REMOTE DEMO IS LIVE + VERIFIED.");
  say(`  Connector URL (add in Claude → Connectors):  ${publicUrl}/mcp`);
  say(`  Active fictitious sales: ${activeCount}.  Auto-stops in ${MAX_MINUTES} min.`);
  say("  Sign in with one of these fictitious accounts (passwords are single-session):");
  for (const c of creds) say(`    • ${c.label}:\n        ${c.email}   /   ${c.pw}`);
  say("  Agency A and Agency B are fully isolated. Comms intercepted (nothing sent).");
  say("  Stop: Ctrl-C here (the tunnel URL dies instantly + the DB is torn down).");
  say("══════════════════════════════════════════════════════════════════\n");

  await new Promise<never>(() => {}); // stay up until a signal / the lifetime cap
}

main().catch((err) => { process.stderr.write(`e2e-serve-remote fatal: ${(err as Error).stack ?? err}\n`); void shutdown("fatal error"); });
