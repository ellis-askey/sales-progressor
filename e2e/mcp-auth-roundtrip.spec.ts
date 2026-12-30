// e2e/mcp-auth-roundtrip.spec.ts
//
// GENUINE in-app MCP authentication round-trip against a locally-running Next.js app on
// the ISOLATED DB: real /login (password + TOTP via NextAuth) -> OAuth authorize(code)
// -> token -> bearer MCP call -> preview -> human approval on the real session-gated
// confirm page. Run with node --import tsx scripts/mcp-inapp-serve.ts.

import { test, expect } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { generateTotp } from "../lib/security/totp";

test.skip(!process.env.MCP_BROWSER_FIXTURE, "Run the isolated local MCP browser harness");
const env = JSON.parse(process.env.MCP_BROWSER_FIXTURE || "{}") as {
  email: string; password: string; totpSecret: string; baseUrl: string; saleRef: string; replacementRef: string;
};
const BASE = env.baseUrl;
const RES = `${BASE}/api/mcp`;
// A connector callback belongs to the test client, outside the application router.
const callback = createServer((req, res) => {
  res.writeHead(req.url?.startsWith("/local-pilot-callback?") ? 200 : 404,
    { "Content-Type": "text/plain", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  res.end("Local callback");
});
let REDIRECT: string;
test.beforeAll(async () => {
  await new Promise<void>((ok, fail) => callback.once("error", fail).listen(0, "127.0.0.1", ok));
  const address = callback.address();
  if (!address || typeof address === "string") throw new Error("No local client address");
  REDIRECT = "http://127.0.0.1:" + address.port + "/local-pilot-callback";
});
test.afterAll(async () => {
  callback.closeAllConnections();
  await new Promise<void>(ok => callback.close(() => ok()));
});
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
  test.setTimeout(900000);
  expect(BASE).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  page.setDefaultTimeout(180000);
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== BASE && url.origin !== new URL(REDIRECT).origin) return route.abort();
    return route.continue();
  });

  // DCR (public endpoint).
  const reg = await (await page.request.post(`${BASE}/api/mcp/oauth/register`, { timeout: 180000, data: { redirect_uris: [REDIRECT], client_name: "roundtrip" } })).json();
  expect(reg.client_id).toBeTruthy();

  // ── GENUINE login via the real /login UI (password then TOTP) ──
  await page.goto(`${BASE}/login`);
  await page.fill('input[name="email"]', env.email);
  await page.fill('input[name="password"]', env.password);
  await page.getByRole("button", { name: /^Sign in$/ }).click();
  // TOTP stage: the 6-box OtpInput autofocuses + auto-submits on the 6th digit.
  await expect(page.getByText(/Authenticator code/i)).toBeVisible({ timeout: 120000 });
  await page.keyboard.type(generateTotp(env.totpSecret));
  // On success the form does window.location.assign("/") — wait until we leave /login.
  await page.waitForURL((u) => !u.toString().includes("/login"), { timeout: 180000 });

  async function consent(scope: string, allow = true) {
    const verifier = b64url(randomBytes(32));
    const challenge = b64url(createHash("sha256").update(verifier).digest());
    const authUrl = new URL(BASE + "/api/mcp/oauth/authorize");
    authUrl.search = new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT,
      code_challenge: challenge, code_challenge_method: "S256", scope, resource: RES, state: "st-123" }).toString();
    await page.goto(authUrl.toString());
    const heading = scope.includes("sales:write") ? "Allow access to read and change sales?" : "Allow read-only access to sales?";
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    const response = page.waitForResponse(r => r.url() === BASE + "/api/mcp/oauth/authorize" && r.request().method() === "POST");
    await page.getByRole("button", { name: allow ? "Allow access" : "Cancel", exact: true }).click();
    const decision = await response;
    expect(decision.request().headers().origin).toBe(BASE);
    expect(new URL(decision.request().headers().referer).href).toBe(BASE + "/");
    expect(decision.status()).toBe(303);
    expect(new URL(decision.headers().location).origin).toBe(new URL(REDIRECT).origin);
    await page.waitForURL(url => url.pathname === "/local-pilot-callback", { timeout: 15000 });
    const cb = new URL(page.url());
    expect(cb.searchParams.get("state")).toBe("st-123");
    if (!allow) {
      expect(cb.searchParams.get("error")).toBe("access_denied");
      expect(cb.searchParams.has("code")).toBe(false);
      return;
    }
    const code = cb.searchParams.get("code")!;
    expect(code).toBeTruthy();
    const tokRes = await page.request.post(BASE + "/api/mcp/oauth/token", { timeout: 180000, form: {
      grant_type: "authorization_code", code, client_id: reg.client_id, redirect_uri: REDIRECT, code_verifier: verifier, resource: RES,
    } });
    expect(tokRes.status()).toBe(200);
    const tok = await tokRes.json();
    expect(tok.access_token).toBeTruthy();
    expect(tok.refresh_token).toBeTruthy();
    return tok;
  }

  console.log("Authenticated with password and second factor");
  await consent("sales:read sales:write", false);
  console.log("Cancelled consent reached the local callback");
  const read = await consent("sales:read");
  await page.request.post(RES, { headers: { Authorization: `Bearer ${read.access_token}` },
    data: { jsonrpc: "2.0", id: 0, method: "ping" }, failOnStatusCode: false, timeout: 240000 });
  const reader = await mcpClient(read.access_token);
  try {
    const listed = await reader.listTools();
    expect(listed.tools).toHaveLength(39);
    expect(listed.tools.some(tool => tool.name === "preview_email")).toBe(false);
  } finally { await reader.close(); }
  console.log("Read-only client listed 39 tools");
  const tok = await consent("sales:read sales:write");

  // ── Bearer MCP call via the SDK (genuine resource request) ──
  const client = await mcpClient(tok.access_token);
  try {
    expect((await client.listTools()).tools).toHaveLength(119);
    console.log("Write client listed 119 tools");
    const sales = js<{ sales: Array<{ ref: string }> }>(await client.callTool({ name: "list_sales", arguments: {} }));
    expect(Array.isArray(sales.sales)).toBeTruthy();
    const contacts = js<{ contacts: Array<{ ref: string; kind: string }> }>(await client.callTool({ name: "get_sale_contacts", arguments: { saleRef: env.saleRef } }));
    const buyer = contacts.contacts.find((c) => c.kind === "purchaser");
    if (!buyer?.ref) throw new Error("The current test buyer is missing");

    // ── preview_email -> approval link ──
    const prev = js<{ approvalRef: string; approvalUrl: string }>(await client.callTool({ name: "preview_email", arguments: { saleRef: env.saleRef, recipientContactId: buyer.ref, subject: "Round-trip update", body: "A genuine in-app round-trip confirmation email." } }));
    expect(new URL(prev.approvalUrl).origin).toBe(BASE);
    expect(prev.approvalUrl).toContain("/confirm-action");
    expect((js<{ status: string }>(await client.callTool({ name: "check_approval_status", arguments: { approvalRef: prev.approvalRef } }))).status).toBe("pending");

    // send BEFORE approval is refused (no self-approve)
    expect(txt(await client.callTool({ name: "send_email", arguments: { saleRef: env.saleRef, recipientContactId: buyer.ref, subject: "Round-trip update", body: "A genuine in-app round-trip confirmation email.", approvalRef: prev.approvalRef } }))).toMatch(/not sent/i);

    // ── NEGATIVE (browser): an UNAUTHENTICATED context cannot even see the review ──
    const anon = await context.browser()!.newContext();
    const anonResp = await anon.request.get(prev.approvalUrl, { maxRedirects: 0, timeout: 180000 }).catch(() => null);
    expect([302, 307]).toContain(anonResp?.status()); // bounced to /login (no session)
    await anon.close();

    // ── Human approval on the REAL session-gated confirm page ──
    await page.goto(prev.approvalUrl);
    await expect(page.getByText(/review exactly what you are authorising/i)).toBeVisible({ timeout: 30000 });
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible({ timeout: 30000 });

    // ── Execute after approval (enqueue-only; intercepted — no real send) ──
    const sent = js<{ queueId: string | null; delivery: string; delivered: boolean; sentExternally: boolean }>(await client.callTool({ name: "send_email", arguments: { saleRef: env.saleRef, recipientContactId: buyer.ref, subject: "Round-trip update", body: "A genuine in-app round-trip confirmation email.", approvalRef: prev.approvalRef } }));
    expect(sent.queueId).toBeTruthy();
    expect(sent.delivery).toBe("intercepted_held");
    expect(sent.delivered).toBe(false);
    expect(sent.sentExternally).toBe(false);
    expect((js<{ status: string }>(await client.callTool({ name: "check_approval_status", arguments: { approvalRef: prev.approvalRef } }))).status).toBe("executed");
    // Use a separate withdrawn property for a real, independent buyer approval.
    const replacement = { saleRef: env.replacementRef, buyer: { name: "Incoming Example" },
      purchaseType: "mortgage", pricePounds: 312500 };
    const review = js<{ approvalRef: string; approvalUrl: string }>(await client.callTool({
      name: "preview_replace_buyer", arguments: replacement,
    }));
    expect(review.approvalRef).toBeTruthy();
    const replace = async () => js<{ executed: boolean; round: number; notificationsHeld: boolean }>(await client.callTool({
      name: "replace_buyer", arguments: { ...replacement, approvalRef: review.approvalRef },
    }));
    expect((await replace()).executed).toBe(false);
    await page.goto(review.approvalUrl);
    await expect(page.getByText("Incoming Example", { exact: true })).toBeVisible();
    await expect(page.getByText("Former Example", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible({ timeout: 30000 });
    expect(await replace()).toMatchObject({ executed: true, round: 2, notificationsHeld: true });
    expect((await replace()).executed).toBe(false);
    const fresh = txt(await client.callTool({ name: "get_sale_contacts", arguments: { saleRef: env.replacementRef } }));
    expect(fresh).toContain("Incoming Example");
    expect(fresh).not.toContain("Former Example");
    const history = js<{ rounds: { roundRef: string }[] }>(await client.callTool({
      name: "get_buyer_history", arguments: { saleRef: env.replacementRef },
    }));
    expect(history.rounds).toHaveLength(1);
    const archived = txt(await client.callTool({ name: "get_buyer_history",
      arguments: { saleRef: env.replacementRef, roundRef: history.rounds[0].roundRef } }));
    expect(archived).toContain("Former Example");
    expect(archived).not.toContain("Incoming Example");
    console.log("Replacement reviewed and executed once. Previous buyer is separate.");
  } finally {
    await client.close();
  }
});
