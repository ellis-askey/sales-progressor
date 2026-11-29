// scripts/mcp-login-probe.ts
//
// Diagnostic: reproduce the EXACT browser OAuth login against the ALREADY-RUNNING demo
// server (default http://localhost:3404), with a fictitious credential, and print each
// step's real result — so we can see whether a sign-in failure is server-side (auth /
// pending) or client-side (mcp-remote cache). Plain fetch; imports nothing from the app.
//
// Run: npx tsx scripts/mcp-login-probe.ts [email] [password] [baseUrl]
// SCRIPTS_REGISTRY: throwaway diagnostic for the slice-4 demo login issue. Delete after.

import { createHash, randomBytes, randomUUID } from "node:crypto";

const email = process.argv[2] ?? "dana@fic.example";
const password = process.argv[3] ?? "devpassword123";
const BASE = process.argv[4] ?? "http://localhost:3404";
const RESOURCE = `${BASE}/mcp`;
const REDIRECT = "http://127.0.0.1:9696/oauth/callback";
const log = (s: string) => process.stdout.write(s + "\n");

async function main() {
  log(`\nProbing ${BASE} as ${email} ...`);
  const asm = (await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json()) as { authorization_endpoint: string; token_endpoint: string; registration_endpoint: string };
  log(`1. discovery OK (authorize=${asm.authorization_endpoint})`);

  const reg = (await (await fetch(asm.registration_endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], client_name: "login-probe" }) })).json()) as { client_id: string };
  log(`2. DCR OK (client_id=${reg.client_id})`);

  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomUUID();
  const authUrl = new URL(asm.authorization_endpoint);
  authUrl.search = new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", resource: RESOURCE, scope: "sales:read", state }).toString();
  const authRes = await fetch(authUrl, { redirect: "manual" });
  const loc = authRes.headers.get("location");
  const pending = loc ? new URL(loc, BASE).searchParams.get("pending") : null;
  log(`3. /authorize -> ${authRes.status} ${loc ?? "(no redirect)"}  pending=${pending ?? "NONE"}`);
  if (!pending) { log("   !! no pending id — cannot continue"); return; }

  // First submit (the real credential POST).
  const comp = await fetch(`${BASE}/tsp-login/complete`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, redirect: "manual", body: new URLSearchParams({ pending, email, password, totp: "" }).toString() });
  const cloc = comp.headers.get("location");
  const bodyText = comp.status === 302 ? "" : (await comp.text()).replace(/\s+/g, " ").replace(/.*class="err">([^<]*)<.*/s, "$1").slice(0, 160);
  log(`4. /tsp-login/complete (attempt 1) -> ${comp.status}${cloc ? ` redirect code=${new URL(cloc).searchParams.get("code")?.slice(0, 8)}...` : ` ERROR: "${bodyText}"`}`);

  if (comp.status === 302 && cloc) {
    const code = new URL(cloc).searchParams.get("code")!;
    const tok = (await (await fetch(asm.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: verifier, client_id: reg.client_id, redirect_uri: REDIRECT, resource: RESOURCE }).toString() })).json()) as { access_token?: string; error?: string };
    log(`5. token exchange -> ${tok.access_token ? "ACCESS TOKEN ISSUED ✓ (login works end-to-end)" : `FAILED ${JSON.stringify(tok)}`}`);
  } else {
    // Retry on the SAME pending, to check a failed attempt didn't consume it.
    const retry = await fetch(`${BASE}/tsp-login/complete`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, redirect: "manual", body: new URLSearchParams({ pending, email, password, totp: "" }).toString() });
    const rloc = retry.headers.get("location");
    log(`6. retry on SAME pending -> ${retry.status}${rloc ? " redirect (pending NOT consumed by the failure ✓)" : ` still error (${(await retry.text()).includes("unknown or expired") ? "pending GONE" : "auth failed again"})`}`);
  }
}
main().catch((e) => log(`probe fatal: ${(e as Error).stack ?? e}`));
