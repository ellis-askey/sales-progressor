// e2e/mcp-auth-roundtrip.spec.ts
//
// GENUINE in-app MCP authentication round-trip against a locally-running Next.js app on
// the ISOLATED DB: real /login (password + TOTP via NextAuth) -> OAuth authorize(code)
// -> token -> bearer MCP call -> preview -> human approval on the real session-gated
// confirm page -> execute. Plus browser-level negatives. Requires the isolated serve
// harness (scripts/mcp-inapp-serve.ts) + `next dev` on :3002 (see the coord file).
//   npx playwright test e2e/mcp-auth-roundtrip.spec.ts --project=chromium

import { test, expect } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { generateTotp } from "../lib/security/totp";

const COORD = "C:/Users/ellis/AppData/Local/Temp/claude/c--Users-ellis-Downloads-Sales-Prog-App-full/2d38740a-a500-4aaf-aee9-142b2656c1f3/scratchpad/inapp-env.json";
const env = JSON.parse(readFileSync(COORD, "utf8")) as { email: string; password: string; totpSecret: string; baseUrl: string; saleRef: string };
const BASE = env.baseUrl;
const RES = `${BASE}/api/mcp`;
const REDIRECT = "https://claude.ai/oauth/callback";
const b64url = (b: Buffer) => b.toString("base64url");
const txt = (r: unknown) => (((r as { content?: Array<{ text?: string }> }).content) ?? []).map((c) => c.text ?? "").join("\n");
const js = <T>(r: unknown): T => JSON.parse((((r as { content?: Array<{ text?: string }> }).content) ?? [])[1]?.text ?? "{}") as T;

async function mcpClient(accessToken: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(RES), { requestInit: { headers: { Authorization: `Bearer ${accessToken}` } } });
  const c = new Client({ name: "roundtrip", version: "0.0.0" });
  await c.connect(transport);
  return c;
}

test("genuine browser round-trip: real login + TOTP -> OAuth -> bearer MCP -> human approval -> execute", async ({ page, context }) => {
  test.setTimeout(240000);

  // DCR (public endpoint).
  const reg = await (await page.request.post(`${BASE}/api/mcp/oauth/register`, { data: { redirect_uris: [REDIRECT], client_name: "roundtrip" } })).json();
  expect(reg.client_id).toBeTruthy();

  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const authUrl = new URL(`${BASE}/api/mcp/oauth/authorize`);
  authUrl.search = new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", scope: "sales:read", resource: RES, state: "st-123" }).toString();

  // ── GENUINE login via the real /login UI (password then TOTP) ──
  await page.goto(`${BASE}/login`);
  await page.fill('input[name="email"]', env.email);
  await page.fill('input[name="password"]', env.password);
  await page.getByRole("button", { name: /^Sign in$/ }).click();
  // TOTP stage: the 6-box OtpInput autofocuses + auto-submits on the 6th digit.
  await expect(page.getByText(/Authenticator code/i)).toBeVisible({ timeout: 30000 });
  await page.keyboard.type(generateTotp(env.totpSecret));
  // On success the form does window.location.assign("/") — wait until we leave /login.
  await page.waitForURL((u) => !u.toString().includes("/login"), { timeout: 60000 });

  // ── Now authenticated: hit authorize. page.request shares the browser's session cookie,
  // so this is a genuine authenticated request; maxRedirects:0 lets us read the 302 Location
  // (the client callback with the code) directly — no SPA-nav race, no real claude.ai hit.
  const authResp = await page.request.get(authUrl.toString(), { maxRedirects: 0 });
  expect([302, 307]).toContain(authResp.status());
  const cb = new URL(authResp.headers()["location"]!);
  const code = cb.searchParams.get("code")!;
  expect(cb.searchParams.get("state")).toBe("st-123");
  expect(code).toBeTruthy();

  // ── Token exchange (atomic consume + PKCE) ──
  const tokRes = await page.request.post(`${BASE}/api/mcp/oauth/token`, { form: { grant_type: "authorization_code", code, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: verifier, resource: RES } });
  const tok = await tokRes.json();
  expect(tok.access_token).toBeTruthy();
  expect(tok.refresh_token).toBeTruthy();

  // Warm the /api/mcp route: Turbopack's FIRST compile of this heavy route (~70s in dev)
  // otherwise blows the MCP client's initialize timeout. App code itself runs in ~50ms.
  await page.request.post(RES, { headers: { Authorization: `Bearer ${tok.access_token}` }, data: { jsonrpc: "2.0", id: 0, method: "ping" }, failOnStatusCode: false, timeout: 120000 });

  // ── Bearer MCP call via the SDK (genuine resource request) ──
  const client = await mcpClient(tok.access_token);
  try {
    const sales = js<{ sales: Array<{ ref: string }> }>(await client.callTool({ name: "list_sales", arguments: {} }));
    expect(Array.isArray(sales.sales)).toBeTruthy();
    const contacts = js<{ contacts: Array<{ ref: string; kind: string }> }>(await client.callTool({ name: "get_sale_contacts", arguments: { saleRef: env.saleRef } }));
    const buyer = contacts.contacts.find((c) => c.kind === "purchaser") ?? contacts.contacts[0];
    expect(buyer?.ref).toBeTruthy();

    // ── preview_email -> approval link ──
    const prev = js<{ approvalRef: string; approvalUrl: string }>(await client.callTool({ name: "preview_email", arguments: { saleRef: env.saleRef, recipientContactId: buyer.ref, subject: "Round-trip update", body: "A genuine in-app round-trip confirmation email." } }));
    expect(prev.approvalUrl).toContain("/confirm-action");
    expect((js<{ status: string }>(await client.callTool({ name: "check_approval_status", arguments: { approvalRef: prev.approvalRef } }))).status).toBe("pending");

    // send BEFORE approval is refused (no self-approve)
    expect(txt(await client.callTool({ name: "send_email", arguments: { saleRef: env.saleRef, recipientContactId: buyer.ref, subject: "Round-trip update", body: "A genuine in-app round-trip confirmation email.", approvalRef: prev.approvalRef } }))).toMatch(/not sent|not approved/i);

    // ── NEGATIVE (browser): an UNAUTHENTICATED context cannot even see the review ──
    const anon = await context.browser()!.newContext();
    const anonResp = await anon.request.get(prev.approvalUrl, { maxRedirects: 0 }).catch(() => null);
    expect([302, 307]).toContain(anonResp?.status()); // bounced to /login (no session)
    await anon.close();

    // ── Human approval on the REAL session-gated confirm page ──
    await page.goto(prev.approvalUrl);
    await expect(page.getByText(/review exactly what you are authorising/i)).toBeVisible({ timeout: 30000 });
    await page.getByRole("button", { name: /Approve this action/i }).click();
    await expect(page.getByText(/Approved\. Claude can now carry out this action\./i)).toBeVisible({ timeout: 30000 });

    // ── Execute after approval (enqueue-only; intercepted — no real send) ──
    const sent = js<{ queueId: string | null; confirmedDelivery: boolean }>(await client.callTool({ name: "send_email", arguments: { saleRef: env.saleRef, recipientContactId: buyer.ref, subject: "Round-trip update", body: "A genuine in-app round-trip confirmation email.", approvalRef: prev.approvalRef } }));
    expect(sent.queueId).toBeTruthy();
    expect(sent.confirmedDelivery).toBe(false);
    expect((js<{ status: string }>(await client.callTool({ name: "check_approval_status", arguments: { approvalRef: prev.approvalRef } }))).status).toBe("executed");
  } finally {
    await client.close();
  }
});
