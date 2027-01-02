// e2e/mcp-auth-roundtrip.spec.ts
//
// GENUINE in-app MCP authentication round-trip against a locally-running Next.js app on
// the ISOLATED DB: real /login (password + TOTP via NextAuth) -> OAuth authorize(code)
// -> token -> bearer MCP call -> preview -> human approval on the real session-gated
// confirm page. Run with node --import tsx scripts/mcp-inapp-serve.ts.

import { test, expect, type Page } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { generateTotp } from "../lib/security/totp";

test.skip(!process.env.MCP_BROWSER_FIXTURE, "Run the isolated local MCP browser harness");
const env = JSON.parse(process.env.MCP_BROWSER_FIXTURE || "{}") as {
  compareNotice?: string;
  quoteRef?: string;
  email: string; ownerEmail: string; password: string; totpSecret: string; baseUrl: string; saleRef: string; hubRef: string; replacementRef: string; claimRef?: string; stepRef?: string;
};
const BASE = env.baseUrl;
const withImport = process.env.MCP_CHECK_IMPORT === "1";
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

// Optional installed Claude Code transport smoke. A disposable project, no
// model prompt or stored authorisation. No CLI output or token in test logs.
function checkClaudeTransport(token: string) {
  const binary = process.env.MCP_TEST_CLAUDE;
  if (!binary) return;
  expect(new URL(RES).hostname).toBe("127.0.0.1");
  const cwd = mkdtempSync(join(tmpdir(), "tsp-claude-health-"));
  try {
    writeFileSync(join(cwd, ".mcp.json"), JSON.stringify({ mcpServers: {
      "tsp-local": { type: "http", url: RES, headers: { Authorization: "Bearer ${LOCAL_PILOT_TOKEN}" } },
    } }));
    const env: NodeJS.ProcessEnv = {
      NODE_ENV: "test", PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: tmpdir(), TMP: tmpdir(), HOME: cwd,
      USERPROFILE: cwd, CLAUDE_CONFIG_DIR: join(cwd, "config"), DISABLE_TELEMETRY: "1",
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", LOCAL_PILOT_TOKEN: token,
    };
    const report = execFileSync(binary, ["mcp", "list"], { cwd, env, encoding: "utf8", timeout: 90000,
      windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    if (!/tsp-local[^\r\n]*\bConnected\b/i.test(report)) throw new Error();
    console.log("Claude Code connected to the local signed-in MCP transport");
  } catch {
    throw new Error("Local Claude Code transport did not confirm a connection");
  } finally {
    const resolved = realpathSync(cwd);
    if (dirname(resolved) === realpathSync(tmpdir()) && basename(resolved).startsWith("tsp-claude-health-")) {
      rmSync(resolved, { recursive: true, force: true });
    }
  }
}

async function mcpClient(accessToken: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(RES), { requestInit: { headers: { Authorization: `Bearer ${accessToken}` } } });
  const c = new Client({ name: "roundtrip", version: "0.0.0" });
  // Match the initial request budget when compiling a fresh local server.
  await c.connect(transport, { timeout: 240000 });
  return c;
}

async function signInForConsent(page: Page, email: string, fixtureSession = false, startAtReview = false) {
  // DCR (public endpoint).
  const registration = await page.request.post(`${BASE}/api/mcp/oauth/register`, {
    timeout: 180000, data: { redirect_uris: [REDIRECT], client_name: "roundtrip" },
  });
  expect(registration.status()).toBe(201);
  expect(registration.headers()["content-type"]).toContain("application/json");
  const reg = await registration.json();
  expect(reg.client_id).toBeTruthy();

  if (fixtureSession) {
    // Isolated address scenarios use the same credentials endpoint as the
    // Canonical acceptance suite. Validate a real second factor and session,
    // without loading the unrelated Hub before the screen under test.
    expect(BASE).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    const { csrfToken }=await (await page.request.get(BASE+"/api/auth/csrf",{timeout:180000})).json();
    await page.request.post(BASE+"/api/auth/callback/credentials",{
      timeout:180000, form:{csrfToken,email,password:env.password,totp:generateTotp(env.totpSecret),
        json:"true",callbackUrl:BASE+"/agent/account/connections"},
    });
    const session=await (await page.request.get(BASE+"/api/auth/session",{timeout:180000})).json();
    expect(session.user?.email===email).toBe(true);
  } else {
    if (!startAtReview) await login(page, BASE + "/login");
  }

  async function login(page: Page, destination: string) {
    await page.goto(destination);
    await page.waitForURL(url => url.pathname === "/login");
    await page.fill('input[name="email"]', email);
    await page.fill('input[name="password"]', env.password);
    await page.getByRole("button", { name: /^Sign in$/ }).click();
    // The heading can appear before the inputs are ready. Target each labelled
    // box instead of assuming which control has focus during the transition.
    const digits = page.getByRole("group", { name: "Authenticator code" }).getByRole("textbox");
    await expect(digits).toHaveCount(6, { timeout: 120000 });
    await expect(digits.first()).toBeEditable();
    const otp = generateTotp(env.totpSecret);
    for (let i = 0; i < 6; i++) await digits.nth(i).fill(otp[i]);
    // After successful sign-in TSP must return to the original review without a second link.
    await page.waitForURL((u) => !u.toString().includes("/login"), { timeout: 180000 });
  }

  async function consent(scope: string, allow = true, choices: string[] = []) {
    const verifier = b64url(randomBytes(32));
    const challenge = b64url(createHash("sha256").update(verifier).digest());
    const authUrl = new URL(BASE + "/api/mcp/oauth/authorize");
    authUrl.search = new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT,
      code_challenge: challenge, code_challenge_method: "S256", scope, resource: RES, state: "st-123" }).toString();
    if (startAtReview) {
      startAtReview = false;
      await login(page, authUrl.toString());
      expect(page.url()).toBe(authUrl.toString());
    } else await page.goto(authUrl.toString());
    const heading = scope.includes("sales:write") ? "Allow access to read and change sales?" : "Allow read-only access to sales?";
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    const boxes = page.getByRole("checkbox");
    if (scope.includes("personal:settings") && scope.includes("business:admin") && !scope.includes("support:messages")) {
      await expect(boxes).toHaveCount(2);
      for(const choice of choices) {
        const box=page.getByRole("checkbox",{name:new RegExp(choice,"i")});
        await expect(box).not.toBeChecked();
        await box.check();
      }
    } else if (scope.includes("personal:settings") && scope.includes("business:admin") && scope.includes("support:messages")) {
      await expect(boxes).toHaveCount(3);
      await expect(page.getByText(/reminders, welcome call script, Hub weather postcode, sending addresses and personal and shared email templates/)).toBeVisible();
      await expect(page.getByText("Share the number of phone alert registrations and when a notification service last accepted an alert.", { exact: false })).toBeVisible();
      await expect(page.getByText(/Your own New sale drafts include property and contact details. Sharing a memorandum needs permission to make changes and your separate approval each time. Your personal to-dos include notes and progress/)).toBeVisible();
      await expect(page.getByText(/Share your email signature text and sign-off/)).toBeVisible();
      await expect(page.getByText(/Test emails go to the owner only/)).toBeVisible();
      await expect(page.getByText(/Also share progressor names and your general task requests, notes and updates/)).toBeVisible();
      await expect(page.getByText(/Share setup progress, inbox addresses, sync status and whether your chase writing style has been learned/)).toBeVisible();
      await expect(page.getByText(/preferred partners, referral fees, private firm notes and incoming business requests/)).toBeVisible();
      await expect(page.getByText(/Owners also share client agencies, contacts, rates, sending addresses, invoice totals, status and schedules/)).toBeVisible();
      await expect(page.getByText(/Owners can check outgoing requests/)).toBeVisible();
      await expect(page.getByText(/Incoming agency introductions/)).toBeVisible();
      await expect(page.getByText(/Owners can also review invoice layout/)).toBeVisible();
      await expect(page.getByText(/Share attachment names and sizes/)).toBeVisible();
      await expect(page.getByText(/approve a guide rating/)).toBeVisible();
      await expect(page.getByText(/Directors can also share billing totals, pending credits and terms status/)).toBeVisible();
      await expect(page.getByText(/Agencies can also share CRM requests/)).toBeVisible();
      await expect(page.getByText("Each change needs your approval in TSP.", { exact: false })).toHaveCount(scope.includes("sales:write") ? 1 : 0);
      await expect(page.getByText("Approve each change in TSP.", { exact: false })).toHaveCount(0);
      for (const box of await boxes.all()) await expect(box).not.toBeChecked();
      for (const choice of choices) {
        const box = page.getByRole("checkbox", { name: new RegExp(choice, "i") });
        await box.focus();
        await page.keyboard.press("Space");
        await expect(box).toBeChecked();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const mode = choices.length === 3 ? "dark" : "light";
      await page.screenshot({ path: "../mcp-consent-" + mode + ".png", fullPage: true });
    } else if (scope.includes("business:admin") || scope.includes("personal:settings")) {
      await expect(boxes).toHaveCount(1);
      const choice = page.getByRole("checkbox", {
        name: scope.includes("personal:settings") ? /Personal settings/i : /Business administration/,
      });
      await expect(choice).not.toBeChecked();
      await choice.focus();
      await page.keyboard.press("Space");
      await expect(choice).toBeChecked();
    } else await expect(boxes).toHaveCount(0);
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
  return consent;
}

async function checkEmailDesign(page: import("@playwright/test").Page,account: Awaited<ReturnType<typeof mcpClient>>,owner:boolean) {
  const read=async()=>js<{emailDesign:{target:{kind:string};version:string;theme:{headerColor?:string}|null}}>(
    await account.callTool({name:"get_business_settings",arguments:{section:"emailDesign"}})).emailDesign;
  const first=await read();
  expect(first.target.kind).toBe(owner?"business":"agency");
  const look={type:"look",key:"electric"};
  const edit=owner?{type:"test",sample:"milestone",draft:look}:look;
  const change={operation:"emailDesign",target:first.target,version:first.version,edit};
  const review=js<{approvalRef:string;approvalUrl:string}>(await account.callTool({
    name:"preview_change_business_settings",arguments:{change},
  }));
  expect(new URL(review.approvalUrl).origin).toBe(BASE);
  const run=async()=>js<{executed:boolean;designDelivery?:string}>(await account.callTool({
    name:"change_business_settings",arguments:{change,approvalRef:review.approvalRef},
  }));
  expect((await run()).executed).toBe(false);
  await page.goto(review.approvalUrl);
  await expect(page.getByText(/Replace the theme with Electric/).first()).toBeVisible();
  if (owner) {
    await expect(page.getByText(env.ownerEmail,{exact:true}).first()).toBeVisible();
    await expect(page.getByText(/Your mortgage valuation is booked/).first()).toBeVisible();
    await expect(page.getByText(/No email will be sent/).first()).toBeVisible();
  } else {
    await expect(page.getByText(/future buyer and seller emails/).first()).toBeVisible();
    await expect(page.getByText(/#2563EB/).first()).toBeVisible();
  }
  await page.getByRole("button",{name:"Approve",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
  const saved=await run();
  expect(saved.executed).toBe(true);
  expect((await run()).executed).toBe(false);
  if (owner) {
    expect(saved.designDelivery).toBe("held");
    expect((await read()).version).toBe(first.version);
    const denied=js<{emailDesign?:unknown}>(await account.callTool({name:"get_business_settings",
      arguments:{section:"emailDesign",clientRef:"fic-agency-a"}}));
    expect(denied.emailDesign).toBeUndefined();
    console.log("Owner sample showed the addressee and wording. Held once and independent agency refused.");
  } else {
    expect((await read()).theme?.headerColor).toBe("#2563EB");
    const response=await page.request.patch(BASE+"/api/agent/agency-logo",{
      headers:{Origin:BASE},data:{theme:first.theme},
    });
    expect(response.status()).toBe(200);
    expect((await read()).theme).toEqual(first.theme);
    console.log("Signed-in agency applied Electric to its theme. TSP changed it back and the assistant saw the reset.");
  }
}

if (process.env.MCP_CHECK_ADDRESS_TEST === "1") {
  const prepare = async (page:Page) => {
    expect(BASE).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    page.setDefaultTimeout(180000);
    await page.context().route("**/*", route => {
      const origin = new URL(route.request().url()).origin;
      return origin === BASE || origin === new URL(REDIRECT).origin ? route.continue() : route.abort();
    });
    return signInForConsent(page,env.email,true);
  };

  test("personal address approvals match the signed-in Connections page", async ({page})=>{
    test.setTimeout(540000);
    const consent=await prepare(page);
    const grant=await consent("sales:read sales:write personal:settings",true,["Personal settings"]);
    const account=await mcpClient(grant.access_token);
    try {
      const address="agent@sample-office.invalid";
      type Row={address:string;addressRef:string;version:string;canTest:boolean};
      const list=async()=>js<{sendingAddresses:{addresses:Row[]}}>(await account.callTool({
        name:"get_personal_settings",arguments:{section:"sendingAddresses"}})).sendingAddresses.addresses;
      const row=(await list()).find(r=>r.address===address)!;
      expect(row.canTest).toBe(true);
      const pending=(await list()).find(r=>r.address==="pending@sample-office.invalid")!;
      expect(pending.canTest).toBe(false);
      const open=async()=>{
        await page.goto(BASE+"/agent/account/connections",{waitUntil:"load",timeout:180000});
        await expect(page.getByText(address,{exact:true}).first()).toBeVisible({timeout:30000});
      };
      await open();
      const test=page.getByRole("button",{name:"Test",exact:true});
      await expect(test).toHaveCount(1);
      const responseFor = (id:string,method:string) => page.waitForResponse(
        r => new URL(r.url()).pathname === "/api/agent/verified-emails/" + id && r.request().method() === method,
        { timeout: 90000 });
      const testResponse = responseFor(row.addressRef,"POST");
      await test.click();
      expect(await (await testResponse).json()).toEqual({ok:false,delivery:"held"});
      await expect(page.getByText("Test held. No email was sent.",{exact:true})).toBeVisible();
      await page.setViewportSize({width:390,height:844});
      const card=page.locator("div").filter({has:test}).filter({hasText:address}).filter({hasText:"Test held. No email was sent."}).last();
      await card.screenshot({path:"../sender-phone.png"});
      await page.setViewportSize({width:1280,height:960});
      await card.screenshot({path:"../sender-desktop.png"});
      const review=async(item:Row,choice:"test"|"remove")=>{
        const change={operation:"personalSender",choice,addressRef:item.addressRef,version:item.version};
        const p=js<{approvalUrl:string;approvalRef:string}>(await account.callTool({
          name:"preview_change_personal_settings",arguments:{change}}));
        const run=async()=>js<{executed:boolean;senderDelivery?:string}>(await account.callTool({
          name:"change_personal_settings",arguments:{change,approvalRef:p.approvalRef}}));
        expect((await run()).executed).not.toBe(true);
        await page.goto(p.approvalUrl);
        await expect(page.getByRole("heading",{name:choice==="test"?"Test your sending address":"Remove a personal sending address"})).toBeVisible();
        await expect(page.getByText(item.address,{exact:true}).first()).toBeVisible();
        await expect(page.getByText(choice==="test"?/No email will be sent/:/cancel any pending verification/).first()).toBeVisible();
        await page.getByRole("button",{name:"Approve",exact:true}).click();
        await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
        const result=await run();
        expect(result.executed).toBe(true);
        if(choice==="test")expect(result.senderDelivery).toBe("held");
        expect((await run()).executed).not.toBe(true);
      };
      await review(row,"test");
      await review(pending,"remove");
      await open();
      await expect(page.getByText(pending.address,{exact:true})).toHaveCount(0);
      const removed = responseFor(row.addressRef,"DELETE");
      await page.getByRole("button",{name:"Remove "+address,exact:true}).click();
      expect(await (await removed).json()).toEqual({ok:true});
      await expect(page.getByText(address,{exact:true})).toHaveCount(0);
      expect(await list()).toHaveLength(0);
      console.log("One personal test held on each surface. Revocation updated both lists. Neither approval was reusable.");
    } finally { await account.close(); }
  });

  if (process.env.MCP_CHECK_CANONICAL === "1") {
    test("personal address specimen stays local in Canonical", async ({page})=>{
      test.setTimeout(540000);
      await prepare(page);
      await page.goto(BASE+"/dev/canonical?view=components#account-sending-address",{timeout:240000});
        const specimen = page.locator("#account-sending-address");
        await expect(specimen.getByText("agent@sample-office.invalid")).toBeVisible({timeout:60000});
        // The local example can be replaced during gallery hydration. Only
        // this non-sending example may retry. The real test clicks once.
        const testRequests:string[]=[];
        page.on("request", r=>{
          if(new URL(r.url()).pathname.startsWith("/api/agent/verified-emails"))testRequests.push(r.method());
        });
        await expect(async()=>{
          await specimen.getByRole("button",{name:"Test",exact:true}).click({timeout:10000});
          await expect(specimen.getByText("Test held. No email was sent.",{exact:true})).toBeVisible({timeout:5000});
        }).toPass({timeout:120000,intervals:[800,2000,5000]});
        await specimen.screenshot({path:"../sender-canonical.png"});
        await specimen.getByRole("button",{name:"Remove agent@sample-office.invalid"}).click();
        await specimen.getByRole("button",{name:"Reset example"}).click();
        await expect(specimen.getByText("agent@sample-office.invalid")).toBeVisible();
        expect(testRequests).toEqual([]);
    });
  }
}

if (process.env.MCP_CHECK_FIRST_SALE === "1") {
  test("read-only first sale guidance matches a new director’s signed-in Hub", async ({page, context}) => {
    test.setTimeout(480000);
    expect(BASE).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    page.setDefaultTimeout(180000);
    await context.route("**/*", route => {
      const origin = new URL(route.request().url()).origin;
      return origin === BASE || origin === new URL(REDIRECT).origin ? route.continue() : route.abort();
    });
    const consent = await signInForConsent(page, "pilot.starter@fic.example");
    const reader = await mcpClient((await consent("sales:read")).access_token);
    try {
      const direction = js<{page:string}>(await reader.callTool({name:"get_connection_info", arguments:{accountStep:"firstSale"}}));
      expect(direction).toMatchObject({page:BASE+"/agent/transactions/new", state:"newSale", canPreviewInChat:false, actionTaken:false});
      await page.goto(BASE+"/agent/hub");
      const empty = page.locator('[data-testid="hub-empty-state"]').first();
      await expect(empty).toBeVisible({timeout:90000});
      await expect(empty.getByRole("link",{name:"Add your first sale"})).toHaveAttribute("href",new URL(direction.page).pathname,{timeout:90000});
      await expect(empty.getByRole("button",{name:/view demo|explore demo/i})).toBeVisible();
      console.log("First-sale destination matched the empty Hub and separate demo. No file created.");
    } finally { await reader.close(); }
  });
}

test("genuine browser round-trip: real login + TOTP -> OAuth -> bearer MCP -> human approval -> execute", async ({ page, context }) => {
  test.skip(process.env.MCP_COMPARE_IMPORT_PRICE==="1");
  test.setTimeout(900000);
  expect(BASE).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  page.setDefaultTimeout(180000);
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== BASE && url.origin !== new URL(REDIRECT).origin) return route.abort();
    return route.continue();
  });
  const consent = await signInForConsent(page, env.email, false, !env.compareNotice);

  if (env.compareNotice) console.log("Authenticated with password and second factor");
  if (env.compareNotice) {
    const post=(id:string,status="WITHDRAW")=>page.request.post(BASE + "/api/chains/notifications/" + encodeURIComponent(id) + "/respond",
      { headers:{ Origin: BASE }, data:{status} });
    expect((await post(env.compareNotice,"WAITING")).status()).toBe(400);
    expect((await post("fic-stale-purchase")).status()).toBe(409);
    const attempts=await Promise.all([post(env.compareNotice),post(env.compareNotice)]);
    expect(attempts.map(r=>r.status()).sort()).toEqual([200,409]);
    expect(await attempts.find(r=>r.ok())!.json()).toMatchObject({ok:true});
    expect((await post(env.compareNotice)).status()).toBe(409);
    console.log("Signed-in TSP refused a stale warning, one simultaneous withdrawal and a later repeat.");
    return;
  }
  await consent("sales:read sales:write", false);
  console.log("Cancelled consent reached the local callback");
  const read = await consent("sales:read");
  await page.request.post(RES, { headers: { Authorization: `Bearer ${read.access_token}` },
    data: { jsonrpc: "2.0", id: 0, method: "ping" }, failOnStatusCode: false, timeout: 240000 });
  const reader = await mcpClient(read.access_token);
  try {
    const listed = await reader.listTools(undefined, { timeout: 240000 });
    expect(listed.tools).toHaveLength(withImport ? 40 : 39);
    expect(listed.tools.some(t => /whatsapp/i.test(t.name))).toBe(false);
    expect(listed.tools.some(tool => tool.name === "get_import_steps")).toBe(withImport);
    expect(listed.tools.some(tool => tool.name === "preview_email")).toBe(false);
    if (process.env.MCP_CHECK_INSIGHTS==="1") {
      const fetchView=async(view:string)=>js<{available:boolean;delivery?:{totalSent:number};items?:unknown[];total?:number}>(
        await reader.callTool({name:"get_email_activity",arguments:{view,periodDays:30}}));
      const files=await fetchView("files");
      const insights=await fetchView("insights");
      expect(files.available && insights.available).toBe(true);
      expect(JSON.stringify(files)).not.toMatch(/photoUrl|signedUrl|recipientEmail|bucketPath/i);
      expect(typeof insights.delivery?.totalSent).toBe("number");
      const res=await page.request.get(BASE+"/api/agent/automated-emails/export?tab=files",{timeout:180000});
      expect(res.status()).toBe(200);
      const rows=(await res.text()).trim().split(/\r?\n/);
      expect(rows[0]).toBe('"File","Coverage","Queued","Next send","Issues"');
      expect(rows.length-1).toBe(files.total);
      console.log("Auto emails compared current active file counts with the signed-in export. No signed image or message content.");
    }
    if (process.env.MCP_CHECK_ANALYTICS==="1") {
      const report=js<{available:boolean;openInTsp:string;current:{submitted:number;exchanged:number;completed:number}}>(
        await reader.callTool({name:"get_reporting",arguments:{view:"analytics",period:"all"}}));
      expect(report.available).toBe(true);
      expect(report.openInTsp).toBe(BASE+"/agent/analytics?period=all");
      const response=await page.request.get(BASE+"/api/agent/analytics-export?period=all",{timeout:180000});
      expect(response.status()).toBe(200);
      const rows=(await response.text()).split(/\r?\n/);
      expect(rows).toContain("Files submitted,"+report.current.submitted);
      expect(rows).toContain("Exchanged,"+report.current.exchanged);
      expect(rows).toContain("Completed,"+report.current.completed);
      // Keep the Analytics bell request separate from the Partners navigation
      // below. Navigating away mid-response discards its body in Chromium.
      const analytics=await page.context().newPage();
      try {
        await analytics.goto(report.openInTsp,{timeout:180000});
        await expect(analytics.getByRole("link",{name:"Export CSV"}).first()).toHaveAttribute("href","/api/agent/analytics-export?period=all",{timeout:60000});
      } finally {
        await analytics.close();
      }
      console.log("Signed-in Analytics and export match submission, exchange and completion results.");
    }
    const notices = async () => js<{ unread: number; notifications: { sentence: string }[] }>(
      await reader.callTool({ name: "get_notifications", arguments: {} }));
    const message = "Synthetic solicitor confirmation for the bell";
    const before = await notices();
    expect(before.notifications[0]?.sentence).toBe(message);
    expect(before.unread).toBe(1);
    await page.setViewportSize({ width: 1280, height: 960 });
    const initialBell = page.waitForResponse(r => r.url().includes("/api/agent/notifications?after=") && r.status() === 200,
      { timeout: 180000 });
    await page.goto(BASE + "/agent/partners", { timeout: 180000 });
    const menu = await (await initialBell).json();
    expect(menu.count).toBe(before.unread);
    expect(menu.items.map((i: { sentence: string }) => i.sentence)).toEqual(before.notifications.map(i => i.sentence));
    const shortcuts = js<{ items: Array<{ label: string }> }>(
      await reader.callTool({ name: "search_help", arguments: { source: "pages" } }));
    expect(shortcuts.items).toHaveLength(7);
    await page.keyboard.press("Control+k");
    const search = page.locator(".agent-search-panel");
    for (const item of shortcuts.items) await expect(search.getByText(item.label, { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(search).toBeHidden();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator(".ams-trigger:visible").first().click();
    const mobile = page.getByRole("listbox", { name: "Search results" });
    for (const item of shortcuts.items) await expect(mobile.getByText(item.label, { exact: true })).toBeVisible();
    await page.locator(".ams-clear").click();
    await expect(mobile).toBeHidden();
    await page.setViewportSize({ width: 1280, height: 960 });
    console.log("All seven MCP page shortcuts matched keyboard and phone-sized TSP search.");
    const trigger = page.locator('button[aria-label="Updates"]:visible').first();
    await expect(trigger).toHaveAttribute("title", "1 update", { timeout: 30000 });
    expect(await notices()).toEqual(before);
    await expect(trigger).toHaveAttribute("title", "1 update");
    await trigger.click();
    await expect(page.getByText(message, { exact: false }).first()).toBeVisible();
    await expect.poll(async () => (await notices()).unread, { timeout: 30000 }).toBe(0);
    expect((await notices()).notifications[0]?.sentence).toBe(message);
    const pageResult = await page.goto(BASE + "/agent/comms", { timeout: 180000 });
    expect(pageResult?.ok()).toBe(true);
    const html = await pageResult!.text();
    expect(html).toContain(message);
    expect(html).not.toContain("Inaccessible sale alert fixture");
    await expect(page.getByText("Inaccessible sale alert fixture", { exact: false })).toHaveCount(0);
    expect(JSON.stringify(menu)).not.toContain("Inaccessible sale alert fixture");
    console.log("TSP bell and Updates omitted a hidden file alert. Chat kept the badge. Opening the bell cleared it.");
  } finally { await reader.close(); }
  console.log("Read-only client listed", withImport ? 40 : 39, "tools");
  const options = " personal:settings business:admin support:messages";
  await page.setViewportSize({ width: 360, height: 780 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  const selected = await consent("sales:read" + options, true, ["Personal settings"]);
  expect(selected.scope).toBe("sales:read personal:settings");
  const partial = await mcpClient(selected.access_token);
  try {
    const names = (await partial.listTools()).tools.map(t => t.name);
    expect(names).toHaveLength(withImport ? 42 : 41);
    expect(names).not.toContain("get_billing");
    expect(names).toContain("get_sale_drafts");
    expect(names).not.toContain("preview_change_sale_draft");
    expect(names).toContain("get_personal_settings");
    expect(names).not.toContain("get_support");
    expect(names).not.toContain("preview_change_personal_settings");
    const senders = js<{ sendingAddresses: { workAddress: string; setupInTsp: boolean } }>(
      await partial.callTool({ name: "get_personal_settings", arguments: { section: "sendingAddresses" } }));
    expect(senders.sendingAddresses.workAddress).toBe(env.email);
    expect(senders.sendingAddresses.setupInTsp).toBe(true);
    await page.goto(BASE + "/agent/account/connections");
    await expect(page.getByText("Sending addresses", { exact: true }).first()).toBeVisible();
  } finally { await partial.close(); }
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.emulateMedia({ colorScheme: "dark" });
  const complete = await consent("sales:read sales:write" + options, true, ["Personal settings", "Business administration", "Support"]);
  expect(complete.scope).toBe("sales:read sales:write" + options);
  const account = await mcpClient(complete.access_token);
  try {
    expect((await account.listTools()).tools).toHaveLength(withImport ? 147 : 144);
    const totals = js<{ agencyBilling: { month: string; current: { beforeCreditPence: number; pendingCreditPence: number; afterCreditPence: number } } }>(
      await account.callTool({ name: "get_business_settings", arguments: { section: "agencyBilling" } }));
    expect(totals.agencyBilling.month).toMatch(/^\d{4}-\d{2}$/);
    const liveMonth = totals.agencyBilling.current;
    expect(liveMonth.afterCreditPence).toBe(liveMonth.beforeCreditPence - liveMonth.pendingCreditPence);
    expect(JSON.stringify(totals)).not.toMatch(/cardNumber|stripe|paymentMethod|invoiceId|password/i);
    console.log("Director read current agency totals after separate consent");
    if (process.env.MCP_CHECK_CLIENT_INBOX==="1") {
      const own=js<{mailboxStatus:{imap:Array<{address:string;syncRef?:string}>}}>(await account.callTool({
        name:"get_personal_settings",arguments:{section:"mailboxStatus"},
      }));
      expect(own.mailboxStatus.imap.some(item=>item.address==="personal-pilot@fic.example")).toBe(true);
      expect(JSON.stringify(own)).not.toMatch(/client-inbox|private-host|credential|password|fixture.invalid/i);
      console.log("Ordinary IMAP connection without a client tag found. No private mailbox configuration.");
      if (process.env.MCP_CHECK_MAILBOX_SYNC==="1") {
        const syncRef=own.mailboxStatus.imap.find(item=>item.address==="personal-pilot@fic.example")?.syncRef;
        expect(syncRef).toBeTruthy();
        const change={operation:"syncInbox",provider:"imap",syncRef};
        const prop=js<{approvalUrl:string;approvalRef:string}>(await account.callTool({
          name:"preview_change_personal_settings",arguments:{change},
        }));
        const run=async()=>js<{executed:boolean;mailboxSync?:{status:string}}>(await account.callTool({
          name:"change_personal_settings",arguments:{change,approvalRef:prop.approvalRef},
        }));
        expect((await run()).executed).toBe(false);
        await page.goto(prop.approvalUrl);
        await expect(page.getByText("Check one connected inbox",{exact:true}).first()).toBeVisible();
        await expect(page.getByText("personal-pilot@fic.example",{exact:true}).first()).toBeVisible();
        await expect(page.getByText(/No mailbox access or filing/).first()).toBeVisible();
        await expect(page.getByText(/Needs filing/).first()).toBeVisible();
        await page.getByRole("button",{name:"Approve",exact:true}).click();
        await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
        expect((await run()).mailboxSync?.status).toBe("held");
        expect((await run()).executed).toBe(false);
        console.log("Review named one inbox. Held once with filing explained and repeat refused.");
      }
      if (process.env.MCP_CHECK_SENDER_CHOICE==="1") {
        const route = async () => js<{ connectionsPage:string; sendingAddresses:{ personalSending:{address:string;via:string} } }>(
          await account.callTool({name:"get_personal_settings",arguments:{section:"sendingAddresses"}}));
        const prior = await route();
        expect(prior.connectionsPage).toBe(BASE+"/agent/account/connections");
        expect(prior.sendingAddresses.personalSending).toMatchObject({via:"mailbox",address:"personal-pilot@fic.example"});
        const inbox = own.mailboxStatus.imap.find(item=>item.address==="personal-pilot@fic.example");
        const change = {operation:"stopSending",syncRef:inbox!.syncRef};
        const review=js<{approvalRef:string;approvalUrl:string}>(await account.callTool({
          name:"preview_change_personal_settings",arguments:{change},
        }));
        const apply = async()=>js<{executed:boolean}>(await account.callTool({
          name:"change_personal_settings",arguments:{change,approvalRef:review.approvalRef},
        }));
        await page.goto(review.approvalUrl);
        await expect(page.getByRole("heading",{name:"Turn off sending from this inbox"})).toBeVisible();
        await expect(page.getByText("personal-pilot@fic.example",{exact:true}).first()).toBeVisible();
        await expect(page.getByText(/stays connected for incoming mail/)).toBeVisible();
        await page.getByRole("button",{name:"Approve",exact:true}).click();
        await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
        expect((await apply()).executed).toBe(true);
        expect((await apply()).executed).not.toBe(true);
        expect((await route()).sendingAddresses.personalSending.via).toBe("platform");
        console.log("Confirmed the selected work inbox, turned off sending once and checked the fallback on the same grant.");
      }
    }
    if (process.env.MCP_CHECK_BILLING_PAGES==="1") {
      const records=js<{openInTsp:string;invoices:{inInvoiceHistory:boolean}[]}>(await account.callTool({
        name:"get_billing",arguments:{limit:1},
      }));
      expect(records.openInTsp).toBe(BASE+"/agent/account/billing");
      expect(records.invoices[0].inInvoiceHistory).toBe(true);
      expect(totals).toHaveProperty("openInTsp",records.openInTsp);
      expect(liveMonth).toMatchObject({previewAvailable:true,pendingCreditPence:1200});
      await page.goto(records.openInTsp);
      for (const path of ["/api/billing/invoice-pdf/preview","/api/billing/invoice-pdf/fic-billing-history"]) {
        await expect(page.locator('a[href="'+path+'"]').first()).toBeVisible();
        const response=await page.request.get(BASE+path);
        expect(response.status()).toBe(200);
        expect(response.headers()["content-type"]).toContain("application/pdf");
      }
      expect((await page.request.get(BASE+"/api/billing/invoice-pdf/fic-other-history")).status()).toBe(404);
      expect((await page.request.get(BASE+"/api/agent/clients/fic-agency-a/invoice")).status()).toBe(403);
      expect((await page.request.get(BASE+"/api/agent/business/invoices/example/pdf")).status()).toBe(403);
      console.log("Director reached the current estimate and recorded PDF in TSP. Other agency and business PDFs refused.");
    }
    const change = { operation: "profile", field: "jobTitle", value: "Local test role" };
    const review = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
      name: "preview_change_personal_settings", arguments: { change },
    }));
    const apply = async () => js<{ executed: boolean }>(await account.callTool({
      name: "change_personal_settings", arguments: { change, approvalRef: review.approvalRef },
    }));
    expect((await apply()).executed).toBe(false);
    await page.goto(review.approvalUrl);
    await expect(page.getByText("Local test role")).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    expect((await apply()).executed).toBe(true);
    expect((await apply()).executed).toBe(false);
    console.log("Separate opt-ins, personal read and complete catalogues, signed-in profile review, single use");
    checkClaudeTransport(complete.access_token);

    const interest = { operation: "requestCrm", crmKey: "reapit" };
    const vote = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
      name: "preview_manage_support", arguments: { change: interest },
    }));
    await page.goto(vote.approvalUrl);
    await expect(page.getByRole("heading", { name: "Register interest in a CRM" })).toBeVisible();
    await expect(page.getByText("Reapit", { exact: true })).toBeVisible();
    await expect(page.getByText(/No sales are shared or imported/)).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    const registerInterest = async () => js<{ executed: boolean }>(await account.callTool({
      name: "manage_support", arguments: { change: interest, approvalRef: vote.approvalRef },
    }));
    expect((await registerInterest()).executed).toBe(true);
    expect((await registerInterest()).executed).toBe(false);
    const support = js<{ crm: { requested: Array<{ crmKey: string }> } }>(await account.callTool({
      name: "get_support", arguments: { section: "crm" },
    }));
    expect(support.crm.requested.map(row => row.crmKey)).toEqual(["reapit"]);
    console.log("Approved one CRM request without starting a connection");

    // Exercise the founder's example through a real TSP save, a fresh MCP
    // read, and the reverse direction using the exact signed-in approval.
    const notifications = BASE + "/agent/account/notifications";
    const readChoices = async () => js<{ alerts: { clientConfirmationEmails: boolean; morningDigest: boolean;
      push: { clientConfirmation: boolean; fileAssigned: boolean } } }>(
      await account.callTool({ name: "get_personal_settings", arguments: {} })).alerts;
    const emailRow = page.getByText("Email me when a buyer or seller confirms a milestone.", { exact: true })
      .locator("xpath=../..").getByRole("switch");
    const phoneRow = page.getByText("When a buyer or seller confirms a milestone.", { exact: true })
      .locator("xpath=../..").getByRole("switch");
    const shared = { morningDigest: false, push: { clientConfirmation: true, fileAssigned: false } };
    expect(await readChoices()).toMatchObject({ ...shared, clientConfirmationEmails: true });
    await page.goto(notifications, { timeout: 180000 });
    await expect(emailRow).toHaveAttribute("aria-checked", "true", { timeout: 60000 });
    await expect(phoneRow).toHaveAttribute("aria-checked", "true");
    if (process.env.MCP_CHECK_ALERT_STATUS === "1") {
      const diagnosis = js<{ notificationsPage: string; alertStatus: { email: { morningDigest: boolean; clientConfirmationEmails: boolean };
        phone: { clientConfirmation: boolean; fileAssigned: boolean }; registrations: number; lastPushAcceptedAt: string | null;
        pausedFiles: Array<{ saleRef: string; address: string }> } }>(await account.callTool({
        name: "get_personal_settings", arguments: { section: "alertStatus" },
      }));
      expect(diagnosis.notificationsPage).toBe(notifications);
      const status = diagnosis.alertStatus;
      expect(status.email).toMatchObject({ morningDigest: false, clientConfirmationEmails: true });
      expect(status.phone).toMatchObject({ clientConfirmation: true, fileAssigned: false });
      expect(status.registrations).toBe(1);
      expect(status.lastPushAcceptedAt).toBeTruthy();
      expect(JSON.stringify(status)).not.toMatch(/example\.invalid|p256dh|endpoint|userAgent|private browser/i);
      const sample = status.pausedFiles.find(t => t.saleRef === env.stepRef);
      expect(sample?.address).toBe("17 Example Survey Lane");
      await expect(page.getByText("Last used just now", { exact: true })).toBeVisible();
      await expect(page.getByText("17 Example Survey Lane", { exact: true }).first()).toBeVisible();
      console.log("Phone registration and paused sale match the director's Notifications screen. No alert sent.");
    }
    await page.waitForLoadState("load");
    const saved = page.waitForResponse(r => r.request().method() === "POST" && r.url() === notifications && !!r.request().headers()["next-action"]);
    await emailRow.click();
    expect((await saved).ok()).toBe(true);
    await expect(emailRow).toHaveAttribute("aria-checked", "false");
    expect(await readChoices()).toMatchObject({ ...shared, clientConfirmationEmails: false });
    await page.reload();
    await expect(phoneRow).toHaveAttribute("aria-checked", "true", { timeout: 60000 });
    await expect(emailRow).toHaveAttribute("aria-checked", "false");

    const phone = { operation: "phoneAlert", key: "clientConfirmation", enabled: false };
    const proposal = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
      name: "preview_change_personal_settings", arguments: { change: phone },
    }));
    await page.goto(proposal.approvalUrl);
    await expect(page.getByRole("heading", { name: "Change your phone alert" })).toBeVisible();
    await expect(page.getByText("Client confirmations", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    const outcome = js<{ executed: boolean }>(await account.callTool({ name: "change_personal_settings",
      arguments: { change: phone, approvalRef: proposal.approvalRef } }));
    expect(outcome.executed).toBe(true);
    await page.goto(notifications);
    await expect(phoneRow).toHaveAttribute("aria-checked", "false", { timeout: 60000 });
    await expect(emailRow).toHaveAttribute("aria-checked", "false");
    expect(await readChoices()).toMatchObject({ morningDigest: false, clientConfirmationEmails: false,
      push: { clientConfirmation: false, fileAssigned: false } });
    console.log("TSP email save preserves both mobile choices. Reviewed phone change preserves email choices.");

    if (process.env.MCP_CHECK_PORTAL_DEFAULTS === "1") {
      const overview = async () => js<{ settings: { showPortalProgressPercent: boolean }; portalSettingsPage: string }>(
        await account.callTool({ name: "get_business_settings", arguments: {} }));
      const initial = await overview();
      expect(initial.portalSettingsPage).toBe(new URL("/agent/account/client-portal", env.baseUrl).href);
      await page.goto(initial.portalSettingsPage);
      const figure = page.getByRole("switch", { name: "Progress figure", exact: true });
      const prior = initial.settings.showPortalProgressPercent;
      await expect(figure).toHaveAttribute("aria-checked", String(prior));
      await expect(page.getByText("Preview the client portal", { exact: true })).toBeVisible();
      const change = { operation: "portal", field: "showPortalProgressPercent", enabled: !prior };
      const proposed = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
        name: "preview_change_business_settings", arguments: { change } }));
      await page.goto(proposed.approvalUrl);
      await expect(page.getByText(/completed steps remain visible/)).toBeVisible();
      await page.getByRole("button", { name: "Approve", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
      const apply = async () => js<{ executed?: boolean }>(await account.callTool({ name: "change_business_settings",
        arguments: { change, approvalRef: proposed.approvalRef } }));
      expect((await apply()).executed).toBe(true);
      expect((await apply()).executed).not.toBe(true);
      await page.goto(initial.portalSettingsPage);
      await expect(figure).toHaveAttribute("aria-checked", String(!prior));
      expect((await overview()).settings.showPortalProgressPercent).toBe(!prior);
      console.log("Portal progress display matched the signed-in settings before and after one director approval.");
    }
    const point = { title: "Check the plan", body: "Ask which day works for the next call.", note: "Leave time for questions." };
    const teamChange = { operation: "welcomeCall", points: [point] };
    const scriptReview = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
      name: "preview_change_business_settings", arguments: { change: teamChange },
    }));
    await page.goto(scriptReview.approvalUrl);
    await expect(page.getByRole("heading", { name: "Save the agency welcome call script" })).toBeVisible();
    for (const value of Object.values(point)) await expect(page.getByText(value, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    const written = js<{ executed: boolean }>(await account.callTool({ name: "change_business_settings",
      arguments: { change: teamChange, approvalRef: scriptReview.approvalRef } }));
    expect(written.executed).toBe(true);
    await page.goto(BASE + "/agent/account/welcome-call", { timeout: 180000 });
    await expect(page.getByText(point.title, { exact: true })).toBeVisible({ timeout: 60000 });
    await expect(page.getByText(point.body, { exact: true })).toBeVisible();
    const script = async () => js<{ welcomeCall: { points: typeof point[]; hasOverride: boolean } }>(
      await account.callTool({ name: "get_business_settings", arguments: { section: "welcomeCall" } })).welcomeCall;
    expect((await script()).points).toEqual([point]);
    await page.getByRole("button", { name: "Edit script" }).click();
    await page.getByRole("button", { name: "Reset to our default" }).click();
    await expect.poll(async () => (await script()).hasOverride, { timeout: 30000 }).toBe(false);
    await expect(page.getByText(point.title, { exact: true })).toHaveCount(0);
    console.log("Signed-in team script approval, TSP settings and reset in the browser.");

    const preference = { operation: "partner", partner: {
      action: "saveBroker", firmName: "Example mortgage office", feePence: 12550, vat: "inc",
      contact: { name: "Example contact", phone: "07700900123", email: "broker@example.invalid" },
    } };
    const partnerReview = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
      name: "preview_change_business_settings", arguments: { change: preference },
    }));
    await page.goto(partnerReview.approvalUrl);
    await expect(page.getByRole("heading", { name: "Add the preferred broker" })).toBeVisible();
    await expect(page.getByText("£125.50 including VAT", { exact: true })).toBeVisible();
    await expect(page.getByText(preference.partner.firmName, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    const changedBroker = js<{ executed: boolean }>(await account.callTool({ name: "change_business_settings",
      arguments: { change: preference, approvalRef: partnerReview.approvalRef } }));
    expect(changedBroker.executed).toBe(true);
    await page.goto(BASE + "/agent/partners", { timeout: 180000 });
    await expect(page.getByText(preference.partner.firmName, { exact: true }).first()).toBeVisible({ timeout: 60000 });
    console.log("Signed-in director checked preferred broker, contact and fees. Partners shows the saved firm.");

    const hubRows = async (saleRef = env.hubRef) => js<{ items: Array<{ card: string; change?: object }> }>(
      await account.callTool({ name: "get_work_queue", arguments: { lens: "hub", saleRef } })).items;
    expect((await hubRows(env.saleRef)).some(row => row.card === "attention")).toBe(true);
    if (process.env.MCP_CHECK_HUB_OPERATIONS === "1") {
      expect(env.stepRef).toBeTruthy();
      const rows = await hubRows(env.stepRef);
      const item = rows.find(row => row.card === "enquiry");
      expect(item).toMatchObject({ label: "Gone quiet", currentlyWith: "buyer_solicitor", quietDays: 45 });
      expect(item?.change).toBeUndefined();
      expect(JSON.stringify(rows)).not.toContain("Private follow up");
      expect(rows.some(row => row.card === "searches")).toBe(false);
      expect((await hubRows(env.stepRef)).find(row => row.card === "enquiry")).toEqual(item);
      console.log("Director read the same outstanding enquiry twice. No private note, progressor searches or dismissal.");
    }
    const offerWarning = (await hubRows()).find(row => row.card === "mortgage_expiry");
    expect(offerWarning?.change).toBeDefined();
    const dismissWarning = { saleRef: env.hubRef, change: offerWarning!.change };
    const snoozePreview = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
      name: "preview_manage_sale_activity", arguments: dismissWarning,
    }));
    expect(new URL(snoozePreview.approvalUrl).origin).toBe(BASE);
    await page.goto(snoozePreview.approvalUrl);
    await expect(page.getByRole("heading", { name: "Snooze this Hub warning for 14 days" })).toBeVisible();
    await expect(page.getByText("Seller’s onward mortgage offer", { exact: true })).toBeVisible();
    await expect(page.getByText(/everyone on the file for 14 days/)).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    expect(js<{ executed: boolean }>(await account.callTool({ name: "manage_sale_activity",
      arguments: { ...dismissWarning, approvalRef: snoozePreview.approvalRef } })).executed).toBe(true);
    expect((await hubRows()).some(row => row.card === "mortgage_expiry")).toBe(false);
    console.log("Signed-in Hub snooze identified the onward mortgage and shared 14-day effect.");

    const neighbour = js<{ available:boolean; chainChase:object; subject:string; nodeRef:string }>(await account.callTool({
      name:"prepare_email",arguments:{saleRef:env.saleRef,chainChase:{kind:"neighbour",direction:"onward"}},
    }));
    expect(neighbour.available).toBe(true);
    expect(JSON.stringify(neighbour)).not.toContain("@");
    const question = { saleRef:env.saleRef,chainChase:{...neighbour.chainChase,copyClients:true},
      subject:neighbour.subject,body:"Please confirm the latest progress on your side." };
    const chainReview = js<{approvalUrl:string;approvalRef:string}>(await account.callTool({name:"preview_email",arguments:question}));
    expect(new URL(chainReview.approvalUrl).origin).toBe(BASE);
    await page.goto(chainReview.approvalUrl);
    await expect(page.getByRole("heading",{name:"Chase the chain agent by email"})).toBeVisible();
    await expect(page.getByText(/neighbour@fic.example/)).toBeVisible();
    await expect(page.getByText(/vendor-x1@fic.example/)).toBeVisible();
    await expect(page.getByText(/buyer-x1@fic.example/)).toHaveCount(0);
    await expect(page.getByText(/Held for testing/)).toBeVisible();
    await expect(page.getByText(/Please confirm the latest progress/)).toBeVisible();
    await page.getByRole("button",{name:"Approve",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
    expect(js(await account.callTool({name:"send_email",arguments:{...question,approvalRef:chainReview.approvalRef}})))
      .toMatchObject({executed:true,sent:false,chaseRecorded:false,delivery:"intercepted_held"});
    console.log("Signed-in chain email named the agent and seller copy and held the message.");
    const chainLabels = async () => js<{tags:string[];version:string}>(await account.callTool({
      name:"get_chain_checkins",arguments:{saleRef:env.saleRef,nodeRef:neighbour.nodeRef},
    }));
    const labelChange = {saleRef:env.saleRef, change:{type:"chainTags",nodeRef:neighbour.nodeRef,
      version:(await chainLabels()).version,tags:["cash buyer","FTB","Cash Buyer"]}};
    const labelReview = js<{approvalUrl:string;approvalRef:string}>(await account.callTool({
      name:"preview_manage_sale_activity",arguments:labelChange,
    }));
    await page.goto(labelReview.approvalUrl);
    await expect(page.getByRole("heading",{name:"Replace private chain labels"})).toBeVisible();
    await expect(page.getByText("Cash Buyer · FTB",{exact:true})).toBeVisible();
    await expect(page.getByText("3 Example Close, Test town",{exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Approve",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
    expect(js(await account.callTool({name:"manage_sale_activity",arguments:{...labelChange,approvalRef:labelReview.approvalRef}})))
      .toMatchObject({updated:true,sent:false});
    expect((await chainLabels()).tags).toEqual(["Cash Buyer","FTB"]);
    console.log("Signed-in chain labels matched the saved list after removing duplicates.");
    const choices = js<{agents:{agentRef:string;name:string}[]}>(await account.callTool({
      name:"get_chain_workspace",arguments:{choices:{kind:"agent",query:"Brow"}},
    }));
    expect(choices.agents[0].name).toBe("Browser Agent");
    expect(JSON.stringify(choices)).not.toContain("@");
    const selectAgent = {saleRef:env.saleRef,change:{type:"savedChainAgent",nodeRef:neighbour.nodeRef,agentRef:choices.agents[0].agentRef}};
    const useReview = js<{approvalUrl:string;approvalRef:string}>(await account.callTool({
      name:"preview_manage_sale_activity",arguments:selectAgent,
    }));
    await page.goto(useReview.approvalUrl);
    await expect(page.getByRole("heading",{name:"Use a saved agent on this chain"})).toBeVisible();
    await expect(page.getByText("neighbour@fic.example → browser-agent@fic.example",{exact:true})).toBeVisible();
    await expect(page.getByText(/No invitation or email will be sent/)).toBeVisible();
    await page.getByRole("button",{name:"Approve",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
    expect(js(await account.callTool({name:"manage_sale_activity",arguments:{...selectAgent,approvalRef:useReview.approvalRef}})))
      .toMatchObject({updated:true,sent:false});
    expect(js(await account.callTool({name:"prepare_email",
      arguments:{saleRef:env.saleRef,chainChase:{kind:"neighbour",direction:"onward"}}})))
      .toMatchObject({agent:"Browser Agent",nodeRef:neighbour.nodeRef});
    console.log("Signed-in agent change used the chosen person on the next chase without sending mail.");
    if (process.env.MCP_CHECK_CHAIN_RECEIPT === "1") {
      const receipt = await account.callTool({
        name:"mark_chain_chased",arguments:{saleRef:env.saleRef,nodeRef:neighbour.nodeRef},
      });
      expect(receipt.content).toEqual(expect.arrayContaining([expect.objectContaining({
        type:"text",text:expect.stringMatching(/Manual chase recorded.*chased today.*No email was sent/),
      })]));
      console.log("Signed-in manual chase recorded separately from an email.");
    }

    const notices=async()=>js<{notices:{notificationRef:string;version:string;type:string}[]}>(
      await account.callTool({name:"get_chain_checkins",arguments:{saleRef:env.saleRef,notices:true}})).notices;
    const [notice]=await notices();
    expect(notice.type).toBe("LOST_PURCHASE");
    const proceed={saleRef:env.saleRef,change:{type:"chainResponse",status:"BREAK_CHAIN",
      notificationRef:notice.notificationRef,version:notice.version}};
    const proceedReview=js<{approvalUrl:string;approvalRef:string}>(await account.callTool({
      name:"preview_manage_sale_activity",arguments:proceed,
    }));
    await page.goto(proceedReview.approvalUrl);
    await expect(page.getByRole("heading",{name:"Proceed without an onward purchase"})).toBeVisible();
    await expect(page.getByText("The onward purchase has fallen through.",{exact:true})).toBeVisible();
    await expect(page.getByText(/No hold or email/)).toBeVisible();
    await page.getByRole("button",{name:"Approve",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
    expect(js(await account.callTool({name:"manage_sale_activity",arguments:{...proceed,approvalRef:proceedReview.approvalRef}})))
      .toMatchObject({executed:true,saleStatus:"active",response:"BREAK_CHAIN",neighbourNotificationsQueued:0});
    expect(await notices()).toEqual([]);
    console.log("Signed-in chain reply left the sale active, cleared the warning and sent no email.");

    const roster=js<{subject:string;chain:object;progress:string;recipients:{ref:string;name:string}[]}>(
      await account.callTool({name:"prepare_email",arguments:{saleRef:env.saleRef,chain:{shareLatest:true}}}));
    expect(JSON.stringify(roster)).not.toMatch(/@|Withdrawn solicitor/);
    const group={saleRef:env.saleRef,subject:roster.subject,body:"Please confirm the latest position.",compose:{
      chain:roster.chain,to:[roster.recipients.find(p=>p.name==="Browser Agent")!.ref],
      cc:[roster.recipients.find(p=>p.name==="Review Solicitor")!.ref]}};
    const groupReview=js<{approvalUrl:string;approvalRef:string}>(
      await account.callTool({name:"preview_email",arguments:group}));
    await page.goto(groupReview.approvalUrl);
    await expect(page.getByText(/browser-agent@fic\.example/)).toBeVisible();
    await expect(page.getByText(/review-firm@fic\.example/)).toBeVisible();
    await expect(page.getByText(/Includes your sale’s progress/)).toBeVisible();
    await expect(page.getByText(/Conveyancing just getting underway/)).toBeVisible();
    await page.getByRole("button",{name:"Approve",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
    expect(js(await account.callTool({name:"send_email",arguments:{...group,approvalRef:groupReview.approvalRef}})))
      .toMatchObject({executed:true,toCount:1,ccCount:1,delivery:"intercepted_held"});
    console.log("Private chain email review named the agent and solicitor, showed the update and held delivery.");

    const paths=js<{lookup:object}>(await account.callTool({name:"get_chain_workspace",arguments:{journeysForSale:env.saleRef}}));
    expect(JSON.stringify(paths)).not.toContain("ZZ4 4DD");
    const journeys={saleRef:env.saleRef,change:paths.lookup};
    const mapReview=js<{approvalUrl:string;approvalRef:string}>(await account.callTool({
      name:"preview_manage_sale_activity",arguments:journeys,
    }));
    await page.goto(mapReview.approvalUrl);
    await expect(page.getByRole("heading",{name:"Look up driving estimates"})).toBeVisible();
    await expect(page.getByText(/ZZ2 2BB, ZZ4 4DD/)).toBeVisible();
    await expect(page.getByText(/No locations will be sent/)).toBeVisible();
    await page.getByRole("button",{name:"Approve",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
    expect(js(await account.callTool({name:"manage_sale_activity",arguments:{...journeys,approvalRef:mapReview.approvalRef}})))
      .toMatchObject({executed:true,lookup:"held"});
    console.log("Signed-in route review showed both postcodes and held the lookup.");

    if (process.env.MCP_CHECK_EMAIL_DESIGN==="1") await checkEmailDesign(page,account,false);
    if (process.env.MCP_CHECK_CHASE_EXAMPLE==="1") {
      const options=js<{automation:{rules:{milestoneCode:string;side:string}[]}}>(
        await account.callTool({name:"get_business_settings",arguments:{}}));
      const chosen=options.automation.rules.find(rule=>rule.side==="purchaser")!;
      expect(chosen).toBeTruthy();
      const code=chosen.milestoneCode;
      const response=await page.request.get(BASE+"/api/agent/chases/preview?code="+encodeURIComponent(code)+"&side=buyer");
      expect(response.status()).toBe(200);
      const expected=await response.json();
      const {chaseExample}=js<{chaseExample:{subject:string;body:string;recipient:string;source:string}}>(
        await account.callTool({name:"get_business_settings",arguments:{section:"chaseExample",milestoneCode:code}}));
      expect(expected.chaseable).toBe(true);
      expect(chaseExample).toMatchObject({subject:expected.subject,source:expected.source,recipient:"buyer"});
      expect(chaseExample.body).toContain("Hi Alex");
      expect(chaseExample.body).toContain("[Response link]");
      expect(JSON.stringify(chaseExample)).not.toMatch(/https?:|<html|portal\/preview|preview-contact/i);
      console.log("Chasing example matched the signed-in buyer preview without client links or markup.");
    }

    const wording = { kind: "step", code: "PM9", side: "purchaser", tenure: "freehold", method: "mortgage" };
    const readUpdate = async () => js<{ automatedWording: { version: string; effective: { subject: string } } }>(
      await account.callTool({ name: "get_business_settings", arguments: { section: "automatedWording", wording } })).automatedWording;
    const originalEmail = await readUpdate();
    const updateTitle = "Survey arrangements for {address}";
    const update = { operation: "automatedWording", wording, version: originalEmail.version,
      edit: { type: "save", fields: [{ field: "subject", value: updateTitle }] } };
    const wordingPreview = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
      name: "preview_change_business_settings", arguments: { change: update },
    }));
    expect(new URL(wordingPreview.approvalUrl).origin).toBe(BASE);
    await page.goto(wordingPreview.approvalUrl);
    await expect(page.getByRole("heading", { name: "Save this step update" })).toBeVisible();
    await expect(page.getByText("Buyers", { exact: true })).toBeVisible();
    await expect(page.getByText(/freehold mortgage.*leasehold cash/)).toBeVisible();
    await expect(page.getByText(updateTitle, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    expect(js<{ executed: boolean }>(await account.callTool({ name: "change_business_settings",
      arguments: { change: update, approvalRef: wordingPreview.approvalRef } })).executed).toBe(true);
    expect((await readUpdate()).effective.subject).toBe(updateTitle);
    const ownCopy = await page.request.get(BASE + "/api/agent/milestone-emails/resolve?code=PM9&side=purchaser&tenure=leasehold&method=cash");
    expect(ownCopy.status()).toBe(200);
    expect((await ownCopy.json()).raw.subject).toBe(updateTitle);
    const revert = await page.request.post(BASE + "/api/agent/milestone-emails/reset", {
      data: { code: "PM9", side: "purchaser", tenure: "any", purchaseType: "any" },
    });
    expect(revert.ok()).toBe(true);
    expect((await readUpdate()).effective.subject).toBe(originalEmail.effective.subject);
    console.log("Approved buyer wording reached the other tenure and funding combination. Native reset restored TSP copy.");

    const signOff = { operation: "signature", option: { type: "signOff", phrase: "Best wishes," } };
    const signaturePreview = js<{ approvalUrl: string; approvalRef: string }>(await account.callTool({
      name: "preview_change_personal_settings", arguments: { change: signOff },
    }));
    expect(new URL(signaturePreview.approvalUrl).origin).toBe(BASE);
    await page.goto(signaturePreview.approvalUrl);
    await expect(page.getByText("Best wishes,", { exact: true })).toBeVisible();
    await expect(page.getByText("No email will be sent now.", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    const saveSignOff = async () => js<{ executed?: boolean }>(await account.callTool({
      name: "change_personal_settings", arguments: { change: signOff, approvalRef: signaturePreview.approvalRef },
    }));
    expect((await saveSignOff()).executed).toBe(true);
    const footer = js<{ signature: { templateFooter: { signOff: string } } }>(await account.callTool({
      name: "get_personal_settings", arguments: { section: "signature" },
    }));
    expect(footer.signature.templateFooter.signOff).toBe("Best wishes,");
    console.log("Signed-in review saved the selected sign-off and updated the template footer.");
    const template = { operation: "saveTemplate", name: "Local welcome", subject: "Next steps",
      message: "Hello {{buyer_name}},\n\nPlease call when you have a moment." };
    const templateReview = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
      name: "preview_change_personal_settings", arguments: { change: template },
    }));
    await page.goto(templateReview.approvalUrl);
    await expect(page.getByRole("heading", { name: "Save an email template" })).toBeVisible();
    await expect(page.getByText("Only you", { exact: true })).toBeVisible();
    await expect(page.getByText(/Hello \{\{buyer_name\}\}/)).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    const created = js<{ executed: boolean; templateRef: string }>(await account.callTool({
      name: "change_personal_settings", arguments: { change: template, approvalRef: templateReview.approvalRef },
    }));
    expect(created.executed).toBe(true);
    await page.goto(BASE + "/agent/account/email-templates", { timeout: 180000 });
    await expect(page.getByRole("button", { name: /Local welcome.*Personal/ })).toBeVisible({ timeout: 60000 });
    const stored = js<{ template: { scope: string; message: string } }>(await account.callTool({
      name: "get_personal_settings", arguments: { section: "emailTemplates", templateRef: created.templateRef },
    }));
    expect(stored.template).toMatchObject({ scope: "personal", message: template.message });
    console.log("Approved personal template visible in TSP and the connector with variable preserved.");
    if (process.env.MCP_CHECK_TEAM_NOTE==="1") {
      const requests=async()=>js<{teamNote:{recipient:string;version:string};handovers:Array<{title:string;recipient:{name:string}}>}>(
        await account.callTool({name:"get_personal_settings",arguments:{section:"taskRequests"}}));
      const {teamNote}=await requests();
      expect(teamNote.recipient).toBe("Pilot Owner");
      const message="Please check the general diary";
      const change={operation:"taskRequest",handover:{type:"teamNote",message,version:teamNote.version}};
      const proposal=js<{approvalUrl:string;approvalRef:string}>(await account.callTool({
        name:"preview_change_personal_settings",arguments:{change},
      }));
      await page.goto(proposal.approvalUrl);
      await expect(page.getByRole("heading",{name:"Send a general note to Pilot Owner"})).toBeVisible();
      await expect(page.getByText(message,{exact:true})).toBeVisible();
      await expect(page.getByText(/No linked sale, email or in-app alert/)).toBeVisible();
      await page.getByRole("button",{name:"Approve",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
      const saved=js<{executed:boolean}>(await account.callTool({
        name:"change_personal_settings",arguments:{change,approvalRef:proposal.approvalRef},
      }));
      expect(saved.executed).toBe(true);
      const lines=(await requests()).handovers.filter(t=>t.title===message);
      expect(lines).toHaveLength(1);
      expect(lines[0]?.recipient.name).toBe(teamNote.recipient);
      console.log("Signed-in director approved a general note to the named team member without an alert.");
    }

    {
      const dueDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/London",
        year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      const task = { type: "create", title: "Check the example diary", dueDate, notes: "No sale linked" };
      const change = { operation: "personalTask", task };
      const proposal = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
        name: "preview_change_personal_settings", arguments: { change },
      }));
      await page.goto(proposal.approvalUrl);
      await expect(page.getByRole("heading", { name: "Create a personal to-do" })).toBeVisible();
      await expect(page.getByText(task.title, { exact: true })).toBeVisible();
      await expect(page.getByText(task.notes, { exact: true })).toBeVisible();
      await page.screenshot({ path: "../personal-task-review.png", fullPage: true, animations: "disabled" });
      await page.getByRole("button", { name: "Approve", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
      const saved = js<{ executed: boolean; personalTask: { taskRef: string } }>(await account.callTool({
        name: "change_personal_settings", arguments: { change, approvalRef: proposal.approvalRef },
      }));
      expect(saved.executed).toBe(true);
      await page.goto(BASE + "/agent/to-do", { timeout: 180000 });
      await expect(page.getByText(task.title, { exact: true }).first()).toBeVisible({ timeout: 60000 });
      const current = js<{ personalTask: { title: string; dueDate: string; notes: string; version: string } }>(await account.callTool({
        name: "get_personal_settings", arguments: { section: "personalTasks", taskRef: saved.personalTask.taskRef },
      }));
      expect(current.personalTask).toMatchObject({ title: task.title, notes: task.notes, dueDate });
      console.log("One reviewed personal to-do appeared in TSP Today with no linked sale.");

      const edit = { operation: "personalTask", task: { type: "update", taskRef: saved.personalTask.taskRef,
        version: current.personalTask.version, title: "Check the diary with the team", dueDate: null } };
      const next = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
        name: "preview_change_personal_settings", arguments: { change: edit },
      }));
      await page.goto(next.approvalUrl);
      await expect(page.getByRole("heading", { name: "Change your personal to-do" })).toBeVisible();
      for (const row of ["Current title", "New title", edit.task.title, "Current due date", dueDate, "New due date", "Clear this field"]) {
        await expect(page.getByText(row, { exact: true })).toBeVisible();
      }
      await page.screenshot({ path: "../personal-task-edit.png", fullPage: true, animations: "disabled" });
      await page.getByRole("button", { name: "Approve", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
      expect(js<{executed: boolean}>(await account.callTool({
        name: "change_personal_settings", arguments: { change: edit, approvalRef: next.approvalRef },
      })).executed).toBe(true);
      const edited = js<{ personalTask: { title: string; dueDate: null; notes: string } }>(await account.callTool({
        name: "get_personal_settings", arguments: { section: "personalTasks", taskRef: saved.personalTask.taskRef },
      }));
      expect(edited.personalTask).toMatchObject({ title: edit.task.title, notes: task.notes, dueDate: null });
      console.log("Separate approval showed both titles and moved the personal task back to Inbox.");
    }
    if (process.env.MCP_CHECK_FILE_MESSAGES==="1") {
      const saleRef="fic-browser-file-messages";
      const messages = async(messageSide:string)=>js<{version:string;messages:Array<{text:string;mine:boolean}>}>(
        await account.callTool({name:"get_sale_details",arguments:{saleRef,view:"fileMessages",messageSide}}));
      const side="seller";
      const before=await messages(side);
      expect(before.messages).toEqual([]);
      const text="Please check the appointment time with the office.";
      const draft={saleRef,change:{type:"fileMessage",content:text,side,version:before.version}};
      const review=js<{approvalUrl:string;approvalRef:string}>(await account.callTool({name:"preview_manage_sale_activity",arguments:draft}));
      await page.goto(review.approvalUrl);
      await expect(page.getByRole("heading",{name:"Save a message in the staff pilot"})).toBeVisible();
      await expect(page.getByText("8 Practice Passage",{exact:true})).toBeVisible();
      await expect(page.getByText("Seller",{exact:true})).toBeVisible();
      await expect(page.getByText(/No client notification, email or chase/)).toBeVisible();
      await expect(page.getByText(text,{exact:true})).toBeVisible();
      await page.getByRole("button",{name:"Approve",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
      const save = async()=>js<{executed?:boolean}>(await account.callTool({name:"manage_sale_activity",
        arguments:{...draft,approvalRef:review.approvalRef}}));
      expect(await save()).toMatchObject({executed:true,side,saved:true,markedRead:true,notified:false,sent:false});
      expect((await save()).executed).not.toBe(true);
      expect((await messages("buyer")).messages).toEqual([]);
      expect((await messages(side)).messages).toEqual([expect.objectContaining({mine:true,text})]);
      console.log("Signed-in director approved one seller-side staff pilot message separately. No client delivery.");
    }
    if (process.env.MCP_CHECK_SECTIONS === "1") {
      const saleRef = env.stepRef;
      expect(saleRef).toBeTruthy();
      const { sections } = js<{ sections: Array<{ label: string; url: string; key: string; count?: number }> }>(
        await account.callTool({ name: "get_sale_details", arguments: { saleRef, view: "sections" } }));
      expect(sections.map(t => t.key)).toEqual([
        "overview", "setup", "milestones", "chain", "reminders", "chase", "todos", "documents", "client-portal",
      ]);
      const file = "/agent/transactions/" + saleRef;
      for (const tab of sections) {
        expect(tab.url).toBe(new URL(tab.key === "overview" ? file : file + "/" + tab.key, BASE).href);
      }
      await page.goto(sections[0].url, { waitUntil: "domcontentloaded" });
      const bar = page.locator(".agent-tab-bar a.agent-tab");
      await expect(bar.first()).toBeAttached();
      const actual = await bar.evaluateAll(links => links.map(link => (link as HTMLAnchorElement).href));
      expect(actual.filter(href => sections.some(t => t.url === href))).toEqual(sections.map(t => t.url));
      for (const tab of sections) {
        const link = page.locator('.agent-tab-bar a[href="' + new URL(tab.url).pathname + '"]');
        await expect(link).toContainText(tab.label);
      }
      const details = js<{ done: number; total: number; remaining: number }>(
        await account.callTool({ name: "get_sale_details", arguments: { saleRef, view: "setup" } }));
      expect(sections[1].count).toBeGreaterThan(0);
      expect(sections[1].count).toBe(details.total - details.done);
      expect(sections[1].count).toBe(details.remaining);
      // The first route is Overview. No panel has reported a count yet.
      for (const key of ["setup","reminders","todos"]) {
        const section = sections.find(t=>t.key===key)!;
        const count = section.count ?? 0;
        if (process.env.MCP_CHECK_INITIAL_BADGE === "1" && key !== "setup") {
          expect(count).toBe(key==="todos" ? 2 : 1);
        }
        if (count) {
          const link=page.locator('.agent-tab-bar a[href="'+file+'/'+key+'"]');
          await expect(link).toHaveText(new RegExp("(?:^|\\D)"+count+"\\s*$"),{ timeout: 45000 });
        }
      }
      if (process.env.MCP_CHECK_INITIAL_BADGE === "1") {
        await page.locator(".agent-tab-bar").first().screenshot({path:"../mcp-initial-file-counts.png",animations:"disabled"});
        console.log("Overview shows setup, Reminders and To-Do before opening any panel.",details.remaining,1,2);
      }
      await page.goto(sections[1].url, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "File setup", exact: true }).first()).toBeVisible();
      await expect(page.getByText(details.done + " of " + details.total, { exact: true }).first()).toBeVisible();
      await expect(page.getByText("est. " + details.remaining + " mins left", { exact: true })).toBeVisible();
      console.log("Director matched all nine links. The File setup panel confirms", details.remaining, "items remaining.");
      if (process.env.MCP_CHECK_DOCUMENTS === "1") {
        const docUrl = sections.find(t=>t.key==="documents")!.url;
        const reply=js<{uploadCheck:{url:string;options:{label:string;types:{label:string}[]}[];fitsSizeAndType:boolean}}>(
          await account.callTool({name:"get_documents",arguments:{saleRef,uploadCheck:{
            category:"sale-legal",docType:"mos",file:{filename:"Example.pdf",fileSize:25*1024*1024,mimeType:"application/pdf"}
          }}}));
        expect(reply.uploadCheck.url).toBe(docUrl);
        expect(reply.uploadCheck.fitsSizeAndType).toBe(true);
        await page.goto(docUrl,{waitUntil:"load"});
        // A cold local route can display the button before its click handler
        // is available. Retry opening only. Never submit a file in this test.
        const heading=page.getByText("Add a document",{exact:true}).first();
        await expect(async()=>{
          if (!await heading.isVisible()) {
            await page.getByRole("button",{name:/Add document/i}).first().click({timeout:5000});
          }
          await expect(heading).toBeVisible({timeout:3000});
        }).toPass({timeout:45000,intervals:[500,1500,3000]});
        const choices=reply.uploadCheck.options[0];
        await expect(page.locator('select:visible option[value="sale-legal"]').first()).toHaveText(choices.label);
        await expect(page.locator('select:visible option[value="mos"]').first()).toHaveText(choices.types[0].label);
        await expect(page.getByText(/PDF, image or Word document, up to 25 MB/).first()).toBeVisible();
        console.log("Signed-in document destination, category, type and size agree with the assistant. Nothing uploaded.");
      }
    }
    if (process.env.MCP_CHECK_CORRECTION==="1") {
      const saleRef=env.stepRef;
      expect(saleRef).toBeTruthy();
      const review=async (name:string,reason:string)=>{
        const args={saleRef,milestoneCode:"PM9",reason};
        const proposal=js<{approvalRef:string;approvalUrl:string}>(await account.callTool({
          name:"preview_"+name,arguments:args,
        }));
        await page.goto(proposal.approvalUrl);
        await expect(page.getByText("17 Example Survey Lane",{exact:true})).toBeVisible();
        await expect(page.getByText("Avery Example",{exact:true})).toBeVisible();
        await expect(page.getByText(reason,{exact:true}).first()).toBeVisible();
        await expect(page.getByText(name==="set_not_required"?"Also not required":"Reinstates",{exact:true})).toBeVisible();
        await page.getByRole("button",{name:"Approve",exact:true}).click();
        await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
        const apply=async()=>js<{executed:boolean}>(await account.callTool({
          name,arguments:{...args,approvalRef:proposal.approvalRef},
        }));
        expect((await apply()).executed).toBe(true);
        expect((await apply()).executed).not.toBe(true);
      };
      const pair=async()=>js<{purchaser:Array<{code:string;status:string}>}>(await account.callTool({
        name:"get_sale_milestones",arguments:{saleRef},
      })).purchaser.filter(row=>["PM9","PM10"].includes(row.code));
      await review("set_not_required","The buyer has declined the survey");
      const skipped=await pair();
      expect(skipped).toHaveLength(2);
      expect(skipped.every(row=>row.status==="not_required")).toBe(true);
      await review("reverse_milestone","The buyer has requested a survey after all");
      const restored=await pair();
      expect(restored).toHaveLength(2);
      expect(restored.every(row=>row.status!=="not_required")).toBe(true);
      console.log("Director reviewed the property and survey consequences, then restored both steps with a fresh approval.");
    }
    if (process.env.MCP_CHECK_TASK_UNDO==="1") {
      const title="Overdue diary example";
      type Version={taskRef:string;version:string;dueDate:string|null;restoreDateRef?:string;previousDueDate?:string};
      const retrieve=async()=>js<{personalTasks:Version[]}>(await account.callTool({
        name:"get_personal_settings",arguments:{section:"personalTasks",query:title},
      })).personalTasks[0];
      const run=async(item:Version,restore:boolean)=>{
        const change={operation:"personalTask",task:{
          type:"update",taskRef:item.taskRef,version:item.version,dueDate:restore?item.previousDueDate:null,
          ...(restore?{restoreDateRef:item.restoreDateRef}:{}),
        }};
        const pending=js<{approvalRef:string;approvalUrl:string}>(await account.callTool({
          name:"preview_change_personal_settings",arguments:{change},
        }));
        await page.goto(pending.approvalUrl);
        await expect(page.getByRole("heading",{name:restore?"Restore the previous overdue date":"Change your personal to-do"})).toBeVisible();
        await expect(page.getByText(title,{exact:true}).first()).toBeVisible();
        await expect(page.getByText("2020-01-06",{exact:true}).first()).toBeVisible();
        const save=async()=>js<{executed:boolean;personalTask:Version}>(await account.callTool({
          name:"change_personal_settings",arguments:{change,approvalRef:pending.approvalRef},
        }));
        expect((await save()).executed).not.toBe(true);
        await page.getByRole("button",{name:"Approve",exact:true}).click();
        await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
        const confirmed=await save();
        expect(confirmed.executed).toBe(true);
        expect((await save()).executed).not.toBe(true);
        return confirmed.personalTask;
      };
      const original=await retrieve();
      expect(original.dueDate).toBe("2020-01-06");
      const cleared=await run(original,false);
      expect(cleared.restoreDateRef).toBeTruthy();
      expect(cleared.previousDueDate).toBe(original.dueDate);
      expect((await retrieve()).dueDate).toBeNull();
      await run(cleared,true);
      expect((await retrieve()).dueDate).toBe(original.dueDate);
      console.log("Signed-in director cleared a personal date, then restored the same overdue date with separate approval.");
      if (process.env.MCP_CHECK_TODOS==="1") {
        const focused=js<{history:{events:Array<{text:string}>}}>(await account.callTool({
          name:"get_personal_settings",arguments:{section:"personalTasks",taskRef:original.taskRef},
        }));
        expect(focused.history.events.some(row=>row.text.includes("created"))).toBe(true);
        type Item={title:string;taskRef:string;saleRef:string;group:string};
        const tasks=async(section:string)=>js<{items:Item[]}>(await account.callTool({
          name:"get_work_queue",arguments:{lens:"todos",section,saleRef:env.saleRef},
        })).items;
        const open=await tasks("open"), done=await tasks("done"), checks=await tasks("reviews");
        const mine=open.find(t=>t.title==="Check file title");
        expect(mine).toMatchObject({saleRef:env.saleRef,group:"Overdue"});
        expect(checks.some(t=>t.title==="Review file progress")).toBe(true);
        expect(done.some(t=>t.title==="Concluded example")).toBe(true);
        expect(open.some(t=>t.title==="Review file progress" || t.title==="Concluded example")).toBe(false);
        expect(JSON.stringify([open,done,checks])).not.toContain(title);
        const single=js<{history:{events:Array<{text:string}>}}>(await account.callTool({
          name:"get_sale_tasks",arguments:{saleRef:env.saleRef,view:"handovers",taskRef:mine!.taskRef},
        }));
        expect(single.history.events.some(row=>row.text.includes("created"))).toBe(true);
        await page.goto(BASE + "/agent/to-do", { timeout: 180000 });
        await expect(page.getByText("Check file title",{exact:true}).first()).toBeVisible({timeout:60000});
        console.log("Signed-in director matched an overdue file task in To Do and kept personal, completed and review items separate.");
        if (process.env.MCP_CHECK_REVIEW_STATUS==="1") {
          const taskId=checks.find(t=>t.title==="Review file progress")!.taskRef;
          const finish=()=>account.callTool({name:"complete_task",arguments:{taskId,idempotencyKey:"browser-review-finish"}});
          const reopen=()=>account.callTool({name:"manage_task",
            arguments:{taskId,action:"reopen",idempotencyKey:"browser-review-reopen"}});
          expect(js(await finish())).toMatchObject({taskId,status:"done",duplicate:false});
          expect((await tasks("reviews")).some(t=>t.taskRef===taskId)).toBe(false);
          expect((await tasks("completedReviews")).some(t=>t.taskRef===taskId)).toBe(true);
          expect(js(await reopen())).toMatchObject({taskId,status:"open",duplicate:false});
          const oldFinish=await finish();
          expect(js(oldFinish)).toMatchObject({duplicate:true});
          expect(js(oldFinish)).not.toHaveProperty("status");
          expect(oldFinish.content).toEqual(expect.arrayContaining([expect.objectContaining({
            type:"text",text:expect.stringContaining("Check the current task"),
          })]));
          expect((await tasks("reviews")).some(t=>t.taskRef===taskId)).toBe(true);
          expect((await tasks("completedReviews")).some(t=>t.taskRef===taskId)).toBe(false);
          console.log("Signed-in director finished and reopened one shared review. An older completion did not claim it was done.");
        }
      }
    }

    const older=js<{drafts:{draftRef:string;address:string}[]}>(await account.callTool({
      name:"get_sale_drafts",arguments:{earlier:true},
    })).drafts.find(f=>f.address==="4 Earlier Lane")!;
    const before=js<{draft:{version:string}}>(await account.callTool({
      name:"get_sale_drafts",arguments:{earlier:true,draftRef:older.draftRef},
    })).draft;
    const earlierEdit={operation:"earlierProperty",draftRef:older.draftRef,version:before.version,address:"8 Earlier Lane"};
    const changeOld=js<{approvalRef:string;approvalUrl:string}>(await account.callTool({
      name:"preview_change_sale_draft",arguments:{change:earlierEdit},
    }));
    await page.goto(changeOld.approvalUrl);
    await expect(page.getByRole("heading",{name:"Update an earlier sale draft"})).toBeVisible();
    await expect(page.getByText("4 Earlier Lane → 8 Earlier Lane",{exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Approve",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
    expect(js(await account.callTool({name:"change_sale_draft",arguments:{
      change:earlierEdit,approvalRef:changeOld.approvalRef,
    }}))).toMatchObject({executed:true});
    const draftInput = { operation: "start", street: "17 Example Grove", town: "Exampletown",
      postcode: "AB1 2CD", pricePounds: "254000", tenure: "Freehold", funding: "Cash" };
    const newDraft = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
      name: "preview_change_sale_draft", arguments: { change: draftInput },
    }));
    await page.goto(newDraft.approvalUrl);
    await expect(page.getByRole("heading", { name: "Start a private sale draft" })).toBeVisible();
    await expect(page.getByText(draftInput.street, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    const savedDraft = js<{ executed: boolean; draft: { draftRef: string; revision: number } }>(await account.callTool({
      name: "change_sale_draft", arguments: { change: draftInput, approvalRef: newDraft.approvalRef },
    }));
    expect(savedDraft.executed).toBe(true);
    expect(savedDraft.draft.revision).toBe(1);
    await page.goto(BASE + "/agent/transactions/new", { timeout: 180000 });
    const resume = page.getByRole("button", { name: /17 Example Grove/ });
    await expect(resume).toBeVisible({ timeout: 90000 });
    await page.getByRole("button",{name:process.env.MCP_CHECK_MEMO_FIELDS==="1"?/Drafts · 3/:/Drafts · 2/}).click();
    const draftPicker=page.getByRole("dialog",{name:"Your drafts"});
    const resumeRows=draftPicker.locator("button.p4-row");
    await expect(resumeRows.filter({hasText:"8 Earlier Lane"})).toBeVisible();
    await expect(draftPicker.getByRole("button",{name:/4 Earlier Lane/})).toHaveCount(0);
    console.log("Earlier address correction appeared in the signed-in New sale list alongside a new draft.");
    await resumeRows.filter({hasText:"17 Example Grove"}).click();
    await expect(page.locator("#propertyTitle")).toContainText(draftInput.street, { timeout: 30000 });
    await expect(page.getByText("£254,000", { exact: true }).first()).toBeVisible({ timeout: 15000 });
    const listedDraft = js<{ draft: { street: string; pricePounds: string } }>(await account.callTool({
      name: "get_sale_drafts", arguments: { draftRef: savedDraft.draft.draftRef },
    }));
    expect(listedDraft.draft).toMatchObject({ street: draftInput.street, pricePounds: draftInput.pricePounds });
    if (process.env.MCP_CHECK_MEMO_FIELDS==="1") {
      const draftRef="b8bdaf8f-03d8-45a1-b80b-471a4b28dd81";
      const detail=async()=>js<{draft:{revision:number;postcode:string;memoChecks:{field:string}[]}}>(
        await account.callTool({name:"get_sale_drafts",arguments:{draftRef}})).draft;
      const first=await detail();
      expect(first.memoChecks.map(m=>m.field)).toEqual(["pc","price"]);
      const change={operation:"confirmMemoDetail",draftRef,revision:first.revision,field:"pc",value:"ab1 2ab"};
      const review=js<{approvalRef:string;approvalUrl:string}>(
        await account.callTool({name:"preview_change_sale_draft",arguments:{change}}));
      await page.goto(review.approvalUrl);
      await expect(page.getByRole("heading",{name:"Check one memorandum detail"})).toBeVisible();
      await expect(page.getByText("AB1 2AB",{exact:true})).toBeVisible();
      await expect(page.getByText("AB1 9CD",{exact:true})).toBeVisible();
      await expect(page.getByText(/Clear this check only/)).toBeVisible();
      await page.getByRole("button",{name:"Approve",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
      expect(js(await account.callTool({name:"change_sale_draft",arguments:{change,approvalRef:review.approvalRef}})))
        .toMatchObject({executed:true});
      const revised=await detail();
      expect(revised.postcode).toBe("AB1 2AB");
      expect(revised.memoChecks.map(m=>m.field)).toEqual(["price"]);
      console.log("Signed-in director confirmed one draft postcode and left a separate price check. No file sharing.");
    }
    console.log("A separately approved private draft reopened in New sale with the same property and price.");

    const draftSearch = {change:{ operation:"propertyInformation",...savedDraft.draft }};
    const draftCheck = js<{approvalRef:string;approvalUrl:string}>(await account.callTool({
      name:"preview_change_sale_draft",arguments:draftSearch,
    }));
    await page.goto(draftCheck.approvalUrl);
    await expect(page.getByRole("heading",{name:"Check public records for this draft"})).toBeVisible();
    await expect(page.getByText("17, AB1 2CD",{exact:true})).toBeVisible();
    await expect(page.locator("body")).not.toContainText("postcodes.io");
    await page.getByRole("button",{name:"Approve",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
    expect(js(await account.callTool({name:"change_sale_draft",arguments:{...draftSearch,approvalRef:draftCheck.approvalRef}})))
      .toMatchObject({executed:true,lookup:"held"});
    for (const [view,heading,detail] of [["propertyInformation","Look up property information","2, ZZ2 2BB"],
      ["areaSales","Check sales in this district","ZZ2 · 12 months"]]) {
      const saleRef=env.hubRef;
      const query=js<{lookup:object}>(await account.callTool({name:"get_sale_details",arguments:{saleRef,view}}));
      const proposed={saleRef,change:query.lookup};
      const lookup=js<{approvalRef:string;approvalUrl:string}>(await account.callTool({
        name:"preview_manage_sale_activity",arguments:proposed,
      }));
      await page.goto(lookup.approvalUrl);
      await expect(page.getByRole("heading",{name:heading})).toBeVisible();
      await expect(page.getByText(detail,{exact:true})).toBeVisible();
      await page.getByRole("button",{name:"Approve",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
      expect(js(await account.callTool({name:"manage_sale_activity",arguments:{...proposed,approvalRef:lookup.approvalRef}})))
        .toMatchObject({executed:true,lookup:"held"});
    }
    console.log("Signed-in draft, file and district lookups each listed their own location and stayed held.");

    const partyRead=async(saleRef:string,section:string)=>js<{reviewRef:string;firstTimeBuyer?:boolean;contactName?:string}>(
      await account.callTool({name:"get_handover",arguments:{saleRef,section}}));
    const partySave=async(selection:Record<string,unknown>,heading:string,expected:string)=>{
      const proposal=js<{approvalUrl:string;approvalRef:string}>(await account.callTool({name:"preview_record_handover",arguments:selection}));
      await page.goto(proposal.approvalUrl);
      await expect(page.getByRole("heading",{name:heading})).toBeVisible();
      await expect(page.getByText(expected,{exact:false}).first()).toBeVisible();
      await page.getByRole("button",{name:"Approve",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
      expect(js(await account.callTool({name:"record_handover",arguments:{...selection,approvalRef:proposal.approvalRef}})))
        .toMatchObject({executed:true});
    };
    const circumstances=await partyRead(env.saleRef,"buyer_position");
    await partySave({saleRef:env.saleRef,section:"buyer_position",operation:"update_position",reviewRef:circumstances.reviewRef,
      position:{firstTimeBuyer:true}},"Update the buyer’s circumstances","First-time buyer");
    expect((await partyRead(env.saleRef,"buyer_position")).firstTimeBuyer).toBe(true);
    const housing=await partyRead(env.hubRef,"housing_association");
    await partySave({saleRef:env.hubRef,section:"housing_association",operation:"update_association",reviewRef:housing.reviewRef,
      association:{contactName:"Ash Example"}},"Update the housing association","Ash Example");
    expect((await partyRead(env.hubRef,"housing_association")).contactName).toBe("Ash Example");
    const clientList=async()=>js<{contacts:{name:string;ref:string}[]}>(await account.callTool({
      name:"get_sale_contacts",arguments:{saleRef:env.hubRef},
    })).contacts;
    const helper=(await clientList()).find(row=>row.name==="Unneeded helper")!;
    const removal={transactionId:env.hubRef,action:"remove",contactId:helper.ref};
    const removeReview=js<{approvalUrl:string;approvalRef:string}>(await account.callTool({
      name:"preview_contact_change",arguments:removal,
    }));
    await page.goto(removeReview.approvalUrl);
    await expect(page.getByRole("heading",{name:"Permanently remove this contact"})).toBeVisible();
    await expect(page.getByText("Unneeded helper",{exact:true})).toBeVisible();
    await expect(page.getByText(/cannot be undone/)).toBeVisible();
    await page.getByRole("button",{name:"Approve",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
    expect(js(await account.callTool({name:"manage_contact",arguments:{...removal,approvalRef:removeReview.approvalRef}})))
      .toMatchObject({executed:true,removed:true});
    expect((await clientList()).some(row=>row.ref===helper.ref)).toBe(false);
    console.log("Buyer answer, association contact and unused helper removal separately approved and re-read.");
    if (process.env.MCP_CHECK_PROFESSIONAL_DIRECTORY === "1") {
      const add = { action: "directory", transactionId: env.hubRef, directory: {
        operation: "new_firm", kind: "solicitor", firmName: "Fictional Walk Law",
        person: { name: "Test Conveyancer", phone: "020 7946 0371", email: "professional@fic.example", secondaryEmail: "local@fic.example" },
      } };
      const preview = js<{ approvalUrl: string; approvalRef: string }>(await account.callTool({
        name: "preview_contact_change", arguments: add,
      }));
      await page.goto(preview.approvalUrl);
      await expect(page.getByRole("heading", { name: "Add a firm to the shared directory" })).toBeVisible();
      await expect(page.getByText("Fictional Walk Law", { exact: true })).toBeVisible();
      await expect(page.getByText(/Other businesses using TSP can find this entry/)).toBeVisible();
      await expect(page.getByText(/Private CC for/)).toBeVisible();
      await page.getByRole("button", { name: "Approve", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
      const apply = async () => js<{ executed?: boolean; firmId: string; handlerId: string }>(await account.callTool({
        name: "manage_contact", arguments: { ...add, approvalRef: preview.approvalRef },
      }));
      const saved = await apply();
      expect(saved.executed).toBe(true);
      expect((await apply()).executed).not.toBe(true);
      const found = txt(await account.callTool({ name: "find_solicitor", arguments: { firmId: saved.firmId } }));
      expect(found).toContain(saved.handlerId);
      expect(found).not.toContain("@fic.example");
      console.log("TSP identified the shared firm and agency-only CC. Added once. Search withheld private details.");
    }

    const pendingTeam = js<{pendingInvitations: {email:string;role:string;expired:boolean}[]}>(await account.callTool({
      name:"get_business_settings",arguments:{section:"pendingInvitations"},
    }));
    const teamSource = await page.request.get(BASE+"/api/agent/team/pending");
    expect(teamSource.status()).toBe(200);
    const pendingRoster = (await teamSource.json()) as {email:string;role:string}[];
    expect(pendingTeam.pendingInvitations.map(i=>[i.email,i.role])).toEqual(pendingRoster.map(i=>[i.email,i.role]));
    expect(pendingTeam.pendingInvitations[0]).toMatchObject({email:"pending-team@fic.example",expired:false});
    const assignmentChoices = async () => js<{owners:{name:string;userRef:string}[];owner:{name:string}}>(
      await account.callTool({name:"get_sale_tasks",arguments:{saleRef:env.hubRef,view:"fileAssignment"}}));
    const nextOwner = (await assignmentChoices()).owners.find(p=>p.name==="Tara Twofactor")!;
    const fileOwner = {saleRef:env.hubRef,action:"owner",userRef:nextOwner.userRef};
    const ownerApproval = js<{approvalUrl:string;approvalRef:string}>(await account.callTool({
      name:"preview_assign_file",arguments:fileOwner,
    }));
    await page.goto(ownerApproval.approvalUrl);
    await expect(page.getByRole("heading",{name:"Change the file owner"})).toBeVisible();
    await expect(page.getByText(/Tara Twofactor · /)).toBeVisible();
    await page.getByRole("button",{name:"Approve",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
    expect(js(await account.callTool({name:"assign_file",arguments:{...fileOwner,approvalRef:ownerApproval.approvalRef}})))
      .toMatchObject({executed:true,pushDelivery:"none"});
    expect((await assignmentChoices()).owner.name).toBe("Tara Twofactor");
    console.log("Team invitations matched TSP. File transfer privately showed the colleague and changed only the owner.");
    // Use the same SDK connection, including Personal settings, for the
    // reviewed draft and its separate buyer-change approval.
    type DraftRevision = { draftRef: string; revision: number };
    const draftStep = async (change: object) => {
      const proposed = js<{approvalRef:string;approvalUrl:string}>(await account.callTool({
        name:"preview_change_sale_draft", arguments:{change},
      }));
      expect(proposed.approvalRef).toBeTruthy();
      await page.goto(proposed.approvalUrl);
      await page.getByRole("button",{name:"Approve",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
      const saved=js<{executed:boolean;draft:DraftRevision}>(await account.callTool({
        name:"change_sale_draft",arguments:{change,approvalRef:proposed.approvalRef},
      }));
      expect(saved.executed).toBe(true);
      return saved.draft;
    };
    const property = await draftStep({operation:"start",street:"5 Maple Close",town:"Alderford",pricePounds:"312500",
      tenure:"Leasehold",funding:"Mortgage"});
    const lead = await draftStep({operation:"person",...property,person:{side:"buyer",position:1,name:"Incoming Example"}});
    const fromDraft = await draftStep({operation:"person",...lead,person:{side:"buyer",position:2,name:"Joint Example"}});
    // Use a separate withdrawn property for a real, independent buyer approval.
    const replacement = { fromDraft, saleRef: env.replacementRef, buyer: { name: "Incoming Example" },
      purchaseType: "mortgage", pricePounds: 312500 };
    const replacementReview = js<{ approvalRef: string; approvalUrl: string }>(await account.callTool({
      name: "preview_replace_buyer", arguments: replacement,
    }));
    expect(replacementReview.approvalRef).toBeTruthy();
    const replace = async () => js<{ executed: boolean; round: number; notificationsHeld: boolean }>(await account.callTool({
      name: "replace_buyer", arguments: { ...replacement, approvalRef: replacementReview.approvalRef },
    }));
    expect((await replace()).executed).toBe(false);
    await page.goto(replacementReview.approvalUrl);
    await expect(page.getByText("Incoming Example", { exact: true })).toBeVisible();
    await expect(page.getByText("Joint Example", { exact: true })).toBeVisible();
    await expect(page.getByText(/uses up your saved draft/)).toBeVisible();
    await expect(page.getByText("Former Example", { exact: true })).toBeVisible();
    await expect(page.getByText("Earned · £167.25 plus VAT · stays on their record",{exact:true})).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible({ timeout: 30000 });
    expect(await replace()).toMatchObject({ executed: true, round: 2, notificationsHeld: true, draftTransferred: true, jointBuyers: 1 });
    expect((await replace()).executed).toBe(false);
    const remaining=js<{drafts:DraftRevision[]}>(await account.callTool({name:"get_sale_drafts",arguments:{}}));
    expect(remaining.drafts.some(d=>d.draftRef===fromDraft.draftRef)).toBe(false);
    console.log("Signed-in replacement used the reviewed joint draft once.");
  } finally { await account.close(); }
  await page.emulateMedia({ colorScheme: "light" });
  const tok = await consent("sales:read sales:write");

  // ── Bearer MCP call via the SDK (genuine resource request) ──
  const client = await mcpClient(tok.access_token);
  try {
    expect((await client.listTools()).tools).toHaveLength(withImport ? 130 : 127);
    console.log("Write client listed", withImport ? 130 : 127, "tools");
    type FilePage = { sales: Array<{ saleRef: string; address: string; status: string }>; nextCursor: string | null };
    const sales = js<FilePage>(await client.callTool({ name: "list_sales", arguments: {} }));
    const baseline = sales.sales.find(file => file.saleRef === env.saleRef);
    expect(baseline).toBeDefined();
    const firstPage = js<FilePage>(await client.callTool({ name: "list_sales", arguments: { limit: 1 } }));
    expect(firstPage.nextCursor).toBeTruthy();
    const nextPage = js<FilePage>(await client.callTool({ name: "list_sales", arguments: { limit: 1, cursor: firstPage.nextCursor } }));
    expect(nextPage.sales[0].saleRef).toBe(sales.sales[1].saleRef);
    const byStatus = js<FilePage>(await client.callTool({ name: "search_sales", arguments: { query: baseline!.address, status: baseline!.status } }));
    expect(byStatus.sales.some(file => file.saleRef === env.saleRef)).toBe(true);
    const queue = js<{ available: boolean; totalOpen?: number }>(await client.callTool({ name: "get_enquiries", arguments: { view: "queue" } }));
    expect(typeof queue.available).toBe("boolean");
    if (queue.available) expect(queue.totalOpen).toBeGreaterThanOrEqual(0);
    for (const view of ["completionDiary", "completedSales"]) {
      const report = js<{ view: string; total: number }>(await client.callTool({ name: "get_reporting", arguments: { view } }));
      expect(report.view).toBe(view);
      expect(report.total).toBeGreaterThanOrEqual(0);
    }
    for (const view of ["history", "problems"]) {
      const activity = js<{ view: string; items: unknown[] }>(await client.callTool({ name: "get_email_activity", arguments: { view } }));
      expect(activity.view).toBe(view);
      expect(Array.isArray(activity.items)).toBeTruthy();
    }
    console.log("Signed-in SDK checked paged search, Enquiries, Completions, Auto emails History and Problems.");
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
    const redirected = new URL(anonResp!.headers().location, BASE);
    expect(redirected.pathname).toBe("/login");
    expect(redirected.searchParams.get("callbackUrl")).toBe(prev.approvalUrl.slice(BASE.length));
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
    const inbox = js<{ items: { subject: string; correspondenceRef: string }[] }>(await client.callTool({
      name: "search_inbound_correspondence", arguments: { saleRef: env.saleRef },
    }));
    const correspondenceRef = inbox.items.find(m => m.subject === "Local appointment question")?.correspondenceRef;
    expect(correspondenceRef).toBeTruthy();
    const pending = async () => js<{ suggestions: { suggestionRef: string }[] }>(await client.callTool({
      name: "get_correspondence", arguments: { correspondenceRef, includeSuggestions: true },
    })).suggestions;
    const suggestion = { saleRef: env.saleRef, correspondenceRef, suggestionRef: (await pending())[0].suggestionRef,
      decision: "apply" };
    const proposedTask = js<{ approvalUrl: string; approvalRef: string }>(await client.callTool({
      name: "preview_resolve_email_suggestion", arguments: suggestion,
    }));
    expect(new URL(proposedTask.approvalUrl).origin).toBe(BASE);
    const recordTask = async () => js<{ executed: boolean; taskRef?: string }>(await client.callTool({
      name: "resolve_email_suggestion", arguments: { ...suggestion, approvalRef: proposedTask.approvalRef },
    }));
    expect((await recordTask()).executed).toBe(false);
    await page.goto(proposedTask.approvalUrl);
    await expect(page.getByText("Check the collection time", { exact: true })).toBeVisible();
    await expect(page.getByText(/without a due date or a handover/)).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    expect((await recordTask()).taskRef).toBeTruthy();
    expect(await pending()).toHaveLength(0);
    expect((await recordTask()).executed).toBe(false);
    console.log("One stored email suggestion approved in the signed-in browser, saved and cleared once.");
    const addActivity = { saleRef: env.saleRef, change: { type: "note", audience: "file",
      content: "Confirm the collection time with the office." } };
    const noteReview = js<{ approvalUrl: string; approvalRef: string }>(await client.callTool({
      name: "preview_manage_sale_activity", arguments: addActivity,
    }));
    expect(new URL(noteReview.approvalUrl).origin).toBe(BASE);
    const addEntry = async () => js<{ executed: boolean; activityRef: string; duplicate?: boolean }>(await client.callTool({
      name: "manage_sale_activity", arguments: { ...addActivity, approvalRef: noteReview.approvalRef },
    }));
    expect((await addEntry()).executed).toBe(false);
    await page.goto(noteReview.approvalUrl);
    await expect(page.getByText(addActivity.change.content, { exact: true })).toBeVisible();
    await expect(page.getByText(/Professionals with file access/)).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    const newEntry = await addEntry();
    expect(newEntry.executed).toBe(true);
    const thread = js<{ entry: { content: string; mine: boolean; visibleToClient: boolean; version: string } }>(await client.callTool({
      name: "get_sale_activity", arguments: { saleRef: env.saleRef, view: "thread", activityRef: newEntry.activityRef },
    }));
    expect(thread.entry).toMatchObject({ content: addActivity.change.content, mine: true, visibleToClient: false });
    expect((await addEntry()).duplicate).toBe(true);
    console.log("Signed-in approval created one internal file Activity entry.");
    const recipients = js<{ mentionable: { personRef: string; name: string }[] }>(await client.callTool({
      name: "get_sale_activity", arguments: { saleRef: env.saleRef, view: "replyOptions", activityRef: newEntry.activityRef },
    }));
    const colleague = recipients.mentionable[0];
    expect(colleague).toBeTruthy();
    const alertRequest = { saleRef: env.saleRef, change: { type: "reply", activityRef: newEntry.activityRef,
      version: thread.entry.version, content: "@" + colleague.name + ", could you check the time?", mentionRefs: [colleague.personRef] } };
    const alertPreview = js<{ approvalUrl: string; approvalRef: string }>(await client.callTool({
      name: "preview_manage_sale_activity", arguments: alertRequest,
    }));
    expect(new URL(alertPreview.approvalUrl).origin).toBe(BASE);
    await page.goto(alertPreview.approvalUrl);
    await expect(page.getByText(alertRequest.change.content, { exact: true })).toBeVisible();
    await expect(page.getByText("Mention", { exact: true })).toBeVisible();
    await expect(page.getByText(/Device alerts are held/)).toBeVisible();
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    const alertReply = async () => js<{ executed: boolean; bellAlerts?: number; deviceAlerts?: string; duplicate?: boolean }>(
      await client.callTool({ name: "manage_sale_activity", arguments: { ...alertRequest, approvalRef: alertPreview.approvalRef } }));
    expect(await alertReply()).toMatchObject({ executed: true, bellAlerts: 1, deviceAlerts: "held" });
    expect((await alertReply()).duplicate).toBe(true);
    console.log("Signed-in reply approved one named colleague. Device alert held and replay stopped.");
    if (process.env.MCP_CHECK_ENQUIRY_PROGRESS === "1") {
      const progress = { action: "log_movement", transactionId: env.saleRef, kind: "partial_replies" };
      const plan = js<{ approvalRef: string; approvalUrl: string }>(await client.callTool({ name: "manage_enquiry", arguments: progress }));
      await page.goto(plan.approvalUrl);
      await expect(page.getByRole("heading", { name: "Record partial replies" })).toBeVisible();
      await expect(page.getByText(/Portal updates and device alerts are held/)).toBeVisible();
      await expect(page.getByText(/with more to follow/).first()).toBeVisible();
      await expect(page.getByText("Seller’s solicitor", { exact: true })).toHaveCount(2);
      await page.getByRole("button", { name: "Approve", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
      const apply = async () => js<{ saved?: boolean }>(await client.callTool({ name: "manage_enquiry",
        arguments: { ...progress, approvalRef: plan.approvalRef } }));
      expect(await apply()).toMatchObject({ saved: true, delivery: "intercepted_held", currentlyWith: "seller_solicitor", portalUpdates: 0 });
      expect((await apply()).saved).not.toBe(true);
      console.log("Reviewed both enquiry updates. One partial reply recorded. Client updates held and side unchanged.");
    }
    if (process.env.MCP_CHECK_REFERRALS === "1") {
      const fee = { saleRef: env.saleRef, kind: "onward_broker", feeInPounds: 245.12 };
      const plan = js<{ approvalUrl: string; approvalRef: string }>(
        await client.callTool({ name: "preview_amend_referral_fee", arguments: fee }));
      await page.goto(plan.approvalUrl);
      await expect(page.getByRole("heading", { name: "Review referral fee" })).toBeVisible();
      await expect(page.getByText("Seller’s onward broker", { exact: true })).toBeVisible();
      await expect(page.getByText("Synthetic Onward Advice · Test Adviser")).toBeVisible();
      await expect(page.getByText("not set → £245.12")).toBeVisible();
      await expect(page.getByText("including VAT (unchanged)")).toBeVisible();
      await page.getByRole("button", { name: "Approve", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
      const save = async () => js<{ executed?: boolean }>(await client.callTool({ name: "amend_referral_fee",
        arguments: { ...fee, approvalRef: plan.approvalRef } }));
      expect((await save()).executed).toBe(true);
      expect((await save()).executed).not.toBe(true);
      const check = js<{ referral: { ledger: object[] } }>(await client.callTool({ name: "get_referral",
        arguments: { saleRef: env.saleRef, kind: fee.kind } }));
      expect(check.referral.ledger).toEqual([{ kind: fee.kind, firm: "Synthetic Onward Advice",
        fee: "£245.12", vat: "inc", received: false, status: "pending" }]);
      console.log("Signed-in director confirmed one seller onward fee including VAT. No duplicate or payment.");
    }
    if (process.env.MCP_CHECK_CLIENT_PORTAL === "1") {
      const invitation = { saleRef: env.saleRef, contactRef: buyer.ref, action: "resend" };
      const preview = js<{ approvalUrl: string; approvalRef: string; emailPreview: { body: string } }>(
        await client.callTool({ name: "preview_invite_to_portal", arguments: invitation }));
      expect(JSON.stringify(preview)).not.toMatch(/\/portal\/[\w-]{8}/i);
      await page.goto(preview.approvalUrl);
      await expect(page.getByRole("heading", { name: /Re-send the portal link/ })).toBeVisible();
      await expect(page.getByText("Uses the current secure link. No reset.")).toBeVisible();
      await expect(page.getByText("Held here. No external delivery.")).toBeVisible();
      await expect(page.locator("body")).not.toContainText(/\/portal\/[\w-]{8}/i);
      await page.getByRole("button", { name: "Approve", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
      const again = async () => js<{ recorded?: boolean; duplicate?: boolean; delivered?: boolean }>(
        await client.callTool({ name: "invite_to_portal", arguments: { ...invitation, approvalRef: preview.approvalRef } }));
      expect(await again()).toMatchObject({ recorded: true, delivered: false, credentialReused: true, delivery: "intercepted_held" });
      expect((await again()).duplicate).toBe(true);
      console.log("Signed-in portal resend explained link reuse and held the invitation once. No portal credentials shown.");
    }
    const portalUpdate = { saleRef: env.saleRef, change: { type: "shareLog", direction: "outbound", method: "phone",
      contactRefs: [buyer.ref], shareWithRefs: [buyer.ref], content: "The office confirmed the time." } };
    const portalPreview = js<{ approvalUrl: string; approvalRef: string }>(await client.callTool({
      name: "preview_manage_sale_activity", arguments: portalUpdate,
    }));
    expect(new URL(portalPreview.approvalUrl).origin).toBe(BASE);
    await page.goto(portalPreview.approvalUrl);
    await expect(page.getByText("Conversation with", { exact: true })).toBeVisible();
    await expect(page.getByText("Portal audience", { exact: true })).toBeVisible();
    await expect(page.getByText(portalUpdate.change.content, { exact: true })).toBeVisible();
    await expect(page.getByText(/Emails and device alerts are held/)).toBeVisible();
    await expect(page.getByText(/\[private portal link\]/)).toBeVisible();
    await expect(page.locator("body")).not.toContainText("/portal/");
    await page.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
    const postUpdate = async () => js<{ executed: boolean; delivery?: string; duplicate?: boolean }>(await client.callTool({
      name: "manage_sale_activity", arguments: { ...portalUpdate, approvalRef: portalPreview.approvalRef },
    }));
    expect(await postUpdate()).toMatchObject({ executed: true, delivery: "intercepted_held" });
    expect((await postUpdate()).duplicate).toBe(true);
    console.log("Signed-in approval posted one portal update. Private link withheld and both external routes held.");
    const summaryRequest = { saleRef: env.saleRef, change: { type: "refreshSummary" } };
    const summaryPreview = js<{ approvalUrl: string; approvalRef: string }>(await client.callTool({
      name: "preview_manage_sale_activity", arguments: summaryRequest,
    }));
    expect(new URL(summaryPreview.approvalUrl).origin).toBe(BASE);
    await page.goto(summaryPreview.approvalUrl);
    await expect(page.getByText("Street lines for the AI service", { exact: true })).toBeVisible();
    await expect(page.getByText("Everyone with access to this file", { exact: true })).toBeVisible();
    await expect(page.getByText(/A successful refresh replaces the shared summary/)).toBeVisible();
    await page.getByRole("button", { name: "Reject", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Action rejected" })).toBeVisible();
    const rejectedRefresh = js<{ executed: boolean }>(await client.callTool({
      name: "manage_sale_activity", arguments: { ...summaryRequest, approvalRef: summaryPreview.approvalRef },
    }));
    expect(rejectedRefresh.executed).toBe(false);
    expect(js<{ state: string }>(await client.callTool({ name: "get_sale_details",
      arguments: { saleRef: env.saleRef, view: "fileSummary" } })).state).toBe("missing");
    console.log("Signed-in rejection kept File Summary empty. Refresh refused.");
    const fresh = txt(await client.callTool({ name: "get_sale_contacts", arguments: { saleRef: env.replacementRef } }));
    expect(fresh).toContain("Incoming Example");
    expect(fresh).toContain("Joint Example");
    expect(fresh).not.toContain("Former Example");
    const history = js<{ rounds: { roundRef: string }[] }>(await client.callTool({
      name: "get_buyer_history", arguments: { saleRef: env.replacementRef },
    }));
    expect(history.rounds).toHaveLength(1);
    const archived = txt(await client.callTool({ name: "get_buyer_history",
      arguments: { saleRef: env.replacementRef, roundRef: history.rounds[0].roundRef } }));
    expect(archived).toContain("Former Example");
    expect(archived).not.toContain("Incoming Example");
    const priorRecord=js<{brokerReferrals:{feePence:number;status:string}[]}>(await client.callTool({
      name:"get_buyer_history",arguments:{saleRef:env.replacementRef,roundRef:history.rounds[0].roundRef},
    }));
    expect(priorRecord.brokerReferrals).toHaveLength(1);
    expect(priorRecord.brokerReferrals[0]).toMatchObject({feePence:16725,status:"earned"});
    console.log("Replacement approved once. Earned fee remains against the previous buyer.");
    if (env.quoteRef) {
      const saleRef=env.quoteRef;
      const people=js<{contacts:{ref:string;kind:string}[]}>(await client.callTool({name:"get_sale_contacts",arguments:{saleRef}}));
      const change={type:"surveyQuote",contactRef:people.contacts.find(c=>c.kind==="purchaser")?.ref};
      const proposed=await client.callTool({name:"preview_manage_sale_activity",arguments:{saleRef,change}});
      expect(JSON.stringify(proposed)).not.toMatch(/browser-quote@|\/quote\//);
      const {approvalRef,approvalUrl}=js<{approvalRef:string;approvalUrl:string}>(proposed);
      await page.goto(approvalUrl);
      await expect(page.getByRole("heading",{name:"Send the survey quote link to the buyer"})).toBeVisible();
      await expect(page.getByText("browser-quote@fic.example",{exact:true})).toBeVisible();
      await expect(page.getByText(/Private quote link added by TSP/)).toBeVisible();
      await expect(page.getByText(/Testing only/)).toBeVisible();
      expect(await page.locator("body").innerText()).not.toContain("/quote/");
      await page.getByRole("button",{name:"Approve",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
      const result=js<{executed:boolean;delivery:string}>(await client.callTool({
        name:"manage_sale_activity",arguments:{saleRef,change,approvalRef},
      }));
      expect(result).toMatchObject({executed:true,delivery:"intercepted_held"});
      console.log("Survey quote recipient and content reviewed. Private link hidden, test email held.");
    }
    if (env.claimRef) {
      const saleRef=env.claimRef;
      const setup=async()=>js<{claimHistory?:{version:string;reported:unknown[]}}>(
        await client.callTool({name:"get_sale_details",arguments:{saleRef,view:"setup"}})).claimHistory;
      const start=await setup();
      expect(start?.reported).toEqual([]);
      const change={type:"claimHistory",version:start?.version,history:[{code:"VM1",date:null},{code:"PM1",date:"2026-06-03"}]};
      const proposal=js<{approvalUrl:string;approvalRef:string}>(await client.callTool({
        name:"preview_manage_sale_activity",arguments:{saleRef,change},
      }));
      await page.goto(proposal.approvalUrl);
      await expect(page.getByRole("heading",{name:"Record progress before the claim"})).toBeVisible();
      for (const value of ["42 History Lane, Alderford","Date unknown","2026-06-03"])
        await expect(page.getByText(value,{exact:true})).toBeVisible();
      await page.getByRole("button",{name:"Approve",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
      const saved=js<{executed:boolean;applied:number;remindersChecked:boolean}>(await client.callTool({
        name:"manage_sale_activity",arguments:{saleRef,change,approvalRef:proposal.approvalRef},
      }));
      expect(saved).toMatchObject({executed:true,applied:2,remindersChecked:true});
      expect(await setup()).toBeUndefined();
      console.log("Confirmed two past steps on a claimed file. History prompt closed.");
    }
    {
      const saleRef=env.replacementRef;
      const setup=async()=>js<{relistSetup:{buyers:string[];version:string;checkChain:boolean}}>(
        await client.callTool({name:"get_sale_details",arguments:{saleRef,view:"setup"}})).relistSetup;
      const view=await setup();
      expect(view.buyers.sort()).toEqual(["Incoming Example","Joint Example"]);
      expect(view.checkChain).toBe(false);
      const change={type:"relistSetup",version:view.version,checkSellerOnward:true,content:"Check the seller’s onward purchase."};
      const proposal=js<{approvalUrl:string;approvalRef:string}>(await client.callTool({
        name:"preview_manage_sale_activity",arguments:{saleRef,change},
      }));
      await page.goto(proposal.approvalUrl);
      await expect(page.getByRole("heading",{name:"Check setup after a buyer change"})).toBeVisible();
      await expect(page.getByText(change.content,{exact:true})).toBeVisible();
      await expect(page.getByText(/Existing links stay in place/)).toBeVisible();
      await page.getByRole("button",{name:"Approve",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
      const saved=js<{executed:boolean;activityRef:string}>(await client.callTool({
        name:"manage_sale_activity",arguments:{saleRef,change,approvalRef:proposal.approvalRef},
      }));
      expect(saved.executed).toBe(true);
      expect((await setup()).checkChain).toBe(true);
      const thread=txt(await client.callTool({name:"get_sale_activity",arguments:{
        saleRef,view:"thread",activityRef:saved.activityRef,
      }}));
      expect(thread).toContain(change.content);
      console.log("Restart note and manual chain setup reminder reviewed and saved separately from the buyer.");
    }
    {
      // Compare a real signed-in tool call with the file itself. A recorded
      // phone call must not have an email receipt or an email viewer.
      const taskList = async () => js<{ tasks: Array<{ kind: string; id: string; status: string; milestoneCode: string }> }>(
        await client.callTool({ name: "get_sale_tasks", arguments: { saleRef: env.saleRef } }));
      const task = (await taskList()).tasks.find(t => t.kind === "chase" && t.status === "pending" && t.milestoneCode === "PM5");
      expect(task).toBeDefined();
      const beforeChase = js<{ total: number }>(await client.callTool({
        name: "get_automation_state", arguments: { saleRef: env.saleRef, view: "timeline" },
      }));
      expect(beforeChase.total).toBeGreaterThan(0);
      const manual = { action: "record", taskId: task!.id, idempotencyKey: "browser-manual-" + task!.id };
      expect(txt(await client.callTool({ name: "manage_chase", arguments: manual }))).toContain("Recorded that you chased");
      expect(txt(await client.callTool({ name: "manage_chase", arguments: manual }))).toContain("already recorded");
      const timeline = js<{ threads: Array<{ events: Array<{ title: string; delivery: string | null }> }> }>(
        await client.callTool({ name: "get_automation_state", arguments: { saleRef: env.saleRef, view: "timeline" } }));
      const logged = timeline.threads.flatMap(t => t.events).filter(e => e.title === "Manual chase recorded");
      expect(logged).toHaveLength(1);
      expect(logged[0].delivery).toBeNull();
      await page.goto(BASE + "/agent/transactions/" + env.saleRef + "/chase", { timeout: 180000 });
      const chase = page.locator(".ct-row").filter({ has: page.getByRole("heading", { name: "Manual chase recorded", exact: true }) });
      await expect(chase).toHaveCount(1, { timeout: 60000 });
      await expect(chase).toBeVisible();
      await expect(chase.locator(".ct-status, .ct-view")).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Chase emailed", exact: true })).toHaveCount(0);
      await page.waitForLoadState("networkidle", { timeout: 30000 });
      const chaseSummary = page.getByText(/1 team chase · 0 automatic chases since/);
      await expect(chaseSummary).toBeVisible();
      await expect(page.getByText(/0 chases sent \(1 by you\)/)).toHaveCount(0);
      const historyBlock = page.locator(".ct-stack").filter({ has: chase }).locator("..");
      await historyBlock.evaluate(el => el.scrollIntoView({ block: "center" }));
      await historyBlock.screenshot({ path: "../mcp-manual-chase.png", animations: "disabled" });
      console.log("Manual chase appears once in the file and SDK with no delivery badge or email action.");

      type CareClient = { contactRef: string; name: string; hasEmail: boolean; hasPhone: boolean };
      const currentBuyer = async () => {
        const sides = js<{ items: Array<{ side: string; reviewRef: string; people: CareClient[]; contactTiming: { basis: string; recent: unknown[] } }> }>(
          await client.callTool({ name: "get_client_care", arguments: { saleRef: env.saleRef } }));
        expect(sides.items).toHaveLength(2);
        for (const row of sides.items) {
          expect(row.contactTiming.basis).toMatch(/^(personal|first_contact|deferred|paused)$/);
          expect(row.contactTiming.recent.length).toBeLessThanOrEqual(20);
          expect(JSON.stringify(row.contactTiming)).not.toMatch(/"subject"|"content"|"contactRef"|"actor"|"emailId"/);
        }
        return sides.items.find(s => s.side === "Buyer")!;
      };
      const current = await currentBuyer();
      const person = current.people.find(p => p.contactRef === buyer!.ref)!;
      expect(person).toMatchObject({ hasEmail: true, hasPhone: false });
      const phone = "07700 900289";
      const update = { saleRef: env.saleRef, side: "Buyer", reviewRef: current.reviewRef, operation: "update_contacts",
        people: [{ contactRef: person.contactRef, name: person.name, phone }] };
      const phoneReview = js<{ approvalRef: string; approvalUrl: string }>(
        await client.callTool({ name: "preview_manage_client_care", arguments: update }));
      expect(JSON.stringify(phoneReview)).not.toContain(phone);
      await page.goto(phoneReview.approvalUrl);
      await expect(page.getByText(person.name, { exact: true }).first()).toBeVisible();
      await expect(page.getByText("Keep unchanged", { exact: true })).toBeVisible();
      await expect(page.getByText(phone, { exact: true })).toBeVisible();
      await expect(page.getByText(/new address/i)).toHaveCount(0);
      await page.screenshot({ path: "../mcp-care-review.png", fullPage: true, animations: "disabled" });
      await page.getByRole("button", { name: "Approve", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
      const applyPhone = async () => js<{ executed: boolean }>(await client.callTool({ name: "manage_client_care",
        arguments: { ...update, approvalRef: phoneReview.approvalRef } }));
      expect((await applyPhone()).executed).toBe(true);
      expect((await applyPhone()).executed).toBe(false);
      const afterCare = await currentBuyer();
      expect(afterCare.people.find(p => p.contactRef === person.contactRef)).toMatchObject({ hasEmail: true, hasPhone: true });
      expect(JSON.stringify(afterCare)).not.toContain(phone);
      console.log("TSP reviewed the actual new phone, kept the email and applied the change just once.");
    }
    if (withImport) {
      const sale = { propertyAddress: "15 Historical Walk", originalCreatedAt: "2026-02-03", purchasePricePence: 18900000,
        tenure: "freehold", purchaseType: "cash_buyer", sellers: [{ name: "Previous Owner" }], buyers: [{ name: "Proposed Owner" }],
        history: [{ code: "VM1", date: "2026-02-04" }] };
      const proposal = js<{ approvalRef: string; approvalUrl: string }>(await client.callTool({
        name: "preview_import_existing_sale", arguments: { sale },
      }));
      expect(new URL(proposal.approvalUrl).origin).toBe(BASE);
      await page.goto(proposal.approvalUrl);
      for (const text of ["15 Historical Walk", "Previous Owner", "Proposed Owner", "2026-02-04", "Client emails stay paused"]) {
        await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
      }
      await page.getByRole("button", { name: "Approve", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible({ timeout: 30000 });
      const execute = async () => js<{ created: boolean; saleRef?: string; setupComplete?: boolean; clientEmailsPaused?: boolean }>(
        await client.callTool({ name: "import_existing_sale", arguments: { sale, approvalRef: proposal.approvalRef } }));
      const imported = await execute();
      expect(imported).toMatchObject({ created: true, setupComplete: true, clientEmailsPaused: true });
      expect((await execute()).created).toBe(false);
      const contacts = txt(await client.callTool({ name: "get_sale_contacts", arguments: { saleRef: imported.saleRef } }));
      expect(contacts).toContain("Previous Owner");
      expect(contacts).toContain("Proposed Owner");
      console.log("Signed-in approval created an existing sale with the reviewed parties and no replay.");
    }
    if (process.env.MCP_CHECK_CANONICAL === "1") {
      const noteHydration = (err: Error) => {
        if (/hydration failed/i.test(err.message)) {
          console.log("Canonical hydration component names", (err.message.match(/<[A-Z][a-zA-Z0-9]*/g) ?? []).slice(-12).join(" "));
        }
      };
      page.on("pageerror", noteHydration);
      await page.goto(BASE + "/dev/canonical?view=components#mcp-connection-review", { timeout: 240000 });
      await page.setViewportSize({ width: 1920, height: 1100 });
      // Development hydration can replace the iframe between an assertion and a
      // screenshot. Reacquire it and recheck the same controls before and after
      // capture. No application action or submission is repeated here.
      const frame = page.locator('iframe[title="Read and change sales"]').first();
      const verifySpecimen = async () => {
        const specimen = frame.contentFrame();
        await expect(specimen.getByRole("checkbox")).toHaveCount(3, { timeout: 10000 });
        await expect(specimen.locator("form")).toHaveCount(0);
        await expect(specimen.getByText("Share the number of phone alert registrations and when a notification service last accepted an alert.", { exact: false })).toBeVisible();
        await expect(specimen.getByRole("checkbox").first()).not.toBeChecked();
      };
      await expect(async () => {
        await verifySpecimen();
        await frame.evaluate(el => el.scrollIntoView({ block: "center" }), undefined, { timeout: 10000 });
        await frame.screenshot({ path: "../mcp-canonical.png", timeout: 15000 });
        await verifySpecimen();
      }).toPass({ timeout: 75000, intervals: [500, 1500, 3000] });
      console.log("Canonical consent specimen uses the same choices without a live submission");
      if (process.env.MCP_CHECK_INVOICES === "1") {

        await page.goto(BASE + "/dev/canonical?view=clients#client-invoices-ledger", { timeout: 240000 });
        const ledger = page.locator("#client-invoices-ledger");
        const open = (number: string) => ledger.getByRole("button", { name: new RegExp("Actions for .* " + number) });
        await expect(open("INV-001")).toBeVisible({ timeout: 120000 });
        await open("INV-001").evaluate(el => el.scrollIntoView({ block: "center" }));
        const calls: string[] = [];
        page.on("request", request => {
          if (request.headers()["next-action"] || /\/business\/invoices\//.test(request.url())) calls.push(request.method());
        });
        // Hydration may replace the example ledger after the button becomes
        // visible. Only retry opening its menu, never an invoice action.
        const download = page.getByRole("menuitem", { name: "Download PDF", exact: true });
        await expect(async () => {
          if (!await download.isVisible()) await open("INV-001").click({ timeout: 5000 });
          await expect(download).toBeVisible({ timeout: 5000 });
        }).toPass({ timeout: 45000, intervals: [500, 1500, 3000] });
        await expect(page.getByText(/^Mark as (un)?paid$/).filter({ visible: true })).toHaveCount(0);
        await download.click();
        await expect(ledger.getByText("Example PDF for INV-001")).toBeVisible();
        await open("INV-002").click();
        await page.getByText("Mark as paid", { exact: true }).last().click();
        await open("INV-002").click();
        await expect(page.getByText("Mark as unpaid", { exact: true }).last()).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(ledger.locator(".bil-row").nth(1).getByText("Paid", { exact: true })).toBeVisible();
        await ledger.screenshot({ path: "../invoice-canonical.png" });
        expect(calls).toEqual([]);
        console.log("Canonical invoice controls use simulated payments and PDF actions.");
      }
    }
  } finally {
    await client.close();
  }
});

test("owner ledger keeps cancelled invoices for history and restricts payment changes", async ({ page, context }) => {
  test.skip(process.env.MCP_CHECK_INVOICES !== "1");
  test.setTimeout(600000);
  expect(BASE).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  page.setDefaultTimeout(180000);
  await context.route("**/*", route => {
    const origin = new URL(route.request().url()).origin;
    return origin === BASE || origin === new URL(REDIRECT).origin ? route.continue() : route.abort();
  });
  const consent = await signInForConsent(page, env.ownerEmail);
  if (process.env.MCP_COMPARE_IMPORT_PRICE==="1") {
    await page.goto(BASE+"/agent/clients/fic-agency-a?tab=sales",{timeout:180000});
    const essential=page.getByRole("button",{name:"Essential only",exact:true});
    if (await essential.waitFor({state:"visible",timeout:5000}).then(()=>true,()=>false)) await essential.click();
    await page.getByRole("button",{name:"Bring in a sale",exact:true}).click({timeout:30000});
    const drawer=page.getByRole("dialog",{name:"Bring in an existing sale"});
    await drawer.locator("#bis-address").fill("18 Comparison Place, Alderford");
    const price=drawer.getByPlaceholder("425,000");
    await price.fill("21474836.48");
    await drawer.getByRole("button",{name:"Bring in sale",exact:true}).click();
    await expect(drawer.getByText(/Enter a price between/)).toBeVisible();
    await price.fill("");
    await price.pressSequentially("425000");
    await expect(price).toHaveValue("425,000");
    await drawer.getByRole("button",{name:"Bring in sale",exact:true}).click();
    await expect(drawer).not.toBeVisible({timeout:50000});
    console.log("Signed-in business owner entered £425,000 in the Clients import form.");
    return;
  }
  await page.goto(BASE + "/agent/settings/invoices", { timeout: 240000 });
  const essential = page.getByRole("button", { name: "Essential only", exact: true });
  if (await essential.isVisible() || await essential.waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)) {
    await essential.click();
    await expect(essential).not.toBeVisible();
  }
  const ledger = page.locator(".bil");
  await expect(ledger.getByText("Void", { exact: true })).toBeVisible({ timeout: 120000 });
  const open = (number: string) => ledger.getByRole("button", { name: new RegExp("Actions for .* " + number) });
  const row = ledger.locator(".bil-row").filter({ hasText: "OPEN-2" });
  for (const [mode, width] of [["light", 390], ["dark", 1280]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: mode, reducedMotion: "reduce" });
    // Keep the actual owner layout. Its theme is independent of the approval page.
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await open("VOID-1").evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await open("VOID-1").focus();
    await page.keyboard.press("Enter");
    const download = page.getByText("Download PDF", { exact: true });
    await expect(download).toBeVisible();
    await expect(page.getByText(/^Mark as (un)?paid$/)).toHaveCount(0);
    await expect(download).toBeInViewport({ ratio: 1 });
    await expect(ledger.getByText("Void", { exact: true })).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: "../invoice-" + (width === 390 ? "phone" : "desktop") + ".png", animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(page.getByText("Download PDF", { exact: true })).not.toBeVisible();
  }
  await open("OPEN-2").click();
  await page.getByText("Mark as paid", { exact: true }).click();
  await expect(row.getByText("Paid", { exact: true })).toBeVisible({ timeout: 60000 });
  await expect(ledger.locator(".bil-stats")).toContainText("£200.00");
  await open("OPEN-2").click();
  await page.getByText("Mark as unpaid", { exact: true }).click();
  await expect(row.getByText("Awaiting payment", { exact: true })).toBeVisible({ timeout: 60000 });
  await expect(ledger.locator(".bil-stats")).not.toContainText("£200.00");
  await expect(ledger.getByText("Void", { exact: true })).toBeVisible();
  console.log("Owner can record and undo a payment. Void offers PDF only on desktop and phone.");
  const grant = await consent("sales:read sales:write business:admin");
  const account = await mcpClient(grant.access_token);
  try {
    if (process.env.MCP_CHECK_EMAIL_DESIGN==="1") await checkEmailDesign(page,account,true);
    if (process.env.MCP_CHECK_ANALYTICS==="1") {
      const report=js<{available:boolean;current:{submitted:number};exportInstructions?:unknown}>(
        await account.callTool({name:"get_reporting",arguments:{view:"analytics",period:"all"}}));
      expect(report.available).toBe(true);
      expect(report.exportInstructions).toBeUndefined();
      expect(report.current).not.toHaveProperty("feesIncludingVat");
      const denied=js<{available:boolean}>(await account.callTool({name:"get_reporting",arguments:{view:"brokerReferrals"}}));
      expect(denied.available).toBe(false);
      const blocked=await page.request.get(BASE+"/api/agent/analytics-export?period=all",{timeout:180000});
      expect(blocked.status()).toBe(403);
      console.log("Business owner saw performance, without agency referral reports or director CSV.");
    }
    const readLedger = async () => js<{ ledger: { invoices: Array<{ invoiceRef: string; number: string; status: string }> } }>(
      await account.callTool({ name: "get_business_settings", arguments: { section: "invoices" } })).ledger;
    const restricted = js<{ agencyBilling?: unknown }>(
      await account.callTool({ name: "get_business_settings", arguments: { section: "agencyBilling" } }));
    expect(restricted.agencyBilling).toBeUndefined();
    const list = await readLedger();
    const invoice = list.invoices.find(i => i.number === "OPEN-2")!;
    const cancelled = list.invoices.find(i => i.number === "VOID-1")!;
    const propose = async (invoiceRef: string, paid: boolean) => js<{ approvalRef?: string; approvalUrl: string }>(
      await account.callTool({ name: "preview_change_business_settings",
        arguments: { change: { operation: "invoicePayment", invoiceRef, paid } } }));
    expect((await propose(cancelled.invoiceRef, true)).approvalRef).toBeUndefined();
    for (const paid of [true, false]) {
      const proposal = await propose(invoice.invoiceRef, paid);
      expect(proposal.approvalRef).toBeTruthy();
      expect(new URL(proposal.approvalUrl).origin).toBe(BASE);
      const execute = async () => js<{ executed?: boolean }>(await account.callTool({
        name: "change_business_settings", arguments: {
          change: { operation: "invoicePayment", invoiceRef: invoice.invoiceRef, paid }, approvalRef: proposal.approvalRef,
        },
      }));
      expect((await execute()).executed).not.toBe(true);
      await page.goto(proposal.approvalUrl);
      for (const label of ["OPEN-2", "2026-10", "£100.00", paid ? "Outstanding to paid" : "Paid to outstanding", "No money moves"]) {
        await expect(page.getByText(label, { exact: false }).first()).toBeVisible();
      }
      if (paid) await page.screenshot({ path: "../invoice-review.png", fullPage: true });
      await page.getByRole("button", { name: "Approve", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Action approved" })).toBeVisible();
      expect((await execute()).executed).toBe(true);
      expect((await execute()).executed).not.toBe(true);
      const fresh = await readLedger();
      expect(fresh.invoices.find(i => i.invoiceRef === invoice.invoiceRef)?.status).toBe(paid ? "paid" : "sent");
      expect(fresh.invoices.find(i => i.invoiceRef === cancelled.invoiceRef)?.status).toBe("void");
      await page.goto(BASE + "/agent/settings/invoices");
      await expect(row.getByText(paid ? "Paid" : "Awaiting payment", { exact: true })).toBeVisible();
    }
    console.log("Owner granted Business administration. Separate payment and correction approvals matched TSP.");
    if (process.env.MCP_CHECK_BILLING_PAGES==="1") {
      const destination = async (section:string,clientRef?:string)=>js<{openInTsp:string;vatInTsp?:string}>(
        await account.callTool({name:"get_business_settings",arguments:{section,clientRef}}));
      expect((await destination("invoices")).openInTsp).toBe(BASE+"/agent/settings/invoices");
      const settings = await destination("invoiceSettings");
      expect(settings.openInTsp).toBe(BASE+"/agent/settings/business?area=invoices");
      expect(settings.vatInTsp).toBe(BASE+"/agent/settings/business?area=vat");
      const platform=js<{openInTsp:string}>(await account.callTool({name:"get_billing",arguments:{}}));
      expect(platform.openInTsp).toBe(BASE+"/agent/settings/billing");
      for (const url of [settings.openInTsp,settings.vatInTsp!,platform.openInTsp]) {
        const response=await page.request.get(url);
        expect(response.status()).toBe(200);
        expect(response.url()).toBe(url);
      }
      const current = await destination("invoices","fic-agency-a");
      expect(current.openInTsp).toBe(BASE+"/agent/clients/fic-agency-a?tab=sales");
      await page.goto(current.openInTsp);
      await expect(page.getByRole("button",{name:"Download invoice"})).toBeVisible();
      for (const path of ["/api/agent/clients/fic-agency-a/invoice","/api/agent/business/invoices/"+invoice.invoiceRef+"/pdf"]) {
        const response=await page.request.get(BASE+path);
        expect(response.status()).toBe(200);
        expect(response.headers()["content-type"]).toContain("application/pdf");
      }
      expect((await page.request.get(BASE+"/api/agent/clients/fic-agency-b/invoice")).status()).toBe(403);
      expect((await page.request.get(BASE+"/api/billing/invoice-pdf/preview")).status()).toBe(403);
      expect((await page.request.get(BASE+"/api/billing/invoice-pdf/fic-billing-history")).status()).toBe(403);
      console.log("Owner reached business settings, plan, client bill and ledger PDF. Unlinked client and director documents refused.");
    }
    if (process.env.MCP_CHECK_INVOICE_ISSUE==="1") {
      const clientAgencyId = "fic-agency-a";
      const bill = js<{invoice:{delivery:string;totalPence:number;version:string}}>(await account.callTool({
        name:"get_business_settings", arguments:{section:"invoices",clientRef:clientAgencyId},
      })).invoice;
      expect(bill).toMatchObject({delivery:"issue",totalPence:30000});
      const change = {operation:"sendClientInvoice",clientAgencyId,delivery:bill.delivery,version:bill.version};
      const proposal = js<{approvalUrl:string;approvalRef:string;details?:unknown}>(await account.callTool({
        name:"preview_change_business_settings",arguments:{change},
      }));
      expect(proposal.details).toBeUndefined();
      const send = async () => js<{executed?:boolean;invoiceDelivery?:string}>(await account.callTool({
        name:"change_business_settings",arguments:{change,approvalRef:proposal.approvalRef},
      }));
      expect((await send()).executed).not.toBe(true);
      await page.goto(proposal.approvalUrl);
      for (const label of ["Issue and email this invoice","TOTP Pilot","£300.00","Testing only","One invoice PDF","Invoice email"]) {
        await expect(page.getByText(label,{exact:false}).first()).toBeVisible();
      }
      await page.getByRole("button",{name:"Approve",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
      expect(await send()).toMatchObject({executed:true,invoiceDelivery:"held"});
      expect((await send()).executed).not.toBe(true);
      expect((await readLedger()).invoices).toHaveLength(list.invoices.length);
      console.log("Owner reviewed director, frozen fee, PDF and message. Email held once. Ledger unchanged.");
    }
    if (process.env.MCP_CHECK_CLIENT_IMPORT==="1") {
      const type={clientAgencyId:"fic-agency-a",tenure:"freehold",purchaseType:"cash_buyer"};
      const checkWindow=async()=>js<{startsOnFirstImport:boolean;closesAt:string|null}>(await account.callTool({
        name:"get_import_steps",arguments:type,
      }));
      expect((await checkWindow()).startsOnFirstImport).toBe(true);
      const sale={...type,propertyAddress:"34 Existing Approach, Alderford",purchasePricePence:42500000,
        history:[{code:"VM1",date:null},{code:"VM3",date:"2026-12-02"}]};
      const proposed=js<{approvalRef:string;approvalUrl:string}>(await account.callTool({
        name:"preview_import_existing_sale",arguments:{sale},
      }));
      expect(proposed.approvalRef).toBeTruthy();
      const save=async()=>js<{created:boolean;recorded:number;saleRef:string}>(await account.callTool({
        name:"import_existing_sale",arguments:{sale,approvalRef:proposed.approvalRef},
      }));
      await page.goto(proposed.approvalUrl);
      await expect(page.getByRole("heading",{name:"Bring in an existing client sale"})).toBeVisible();
      await expect(page.getByText(/48-hour window/)).toBeVisible();
      await expect(page.getByText("£425,000.00",{exact:true})).toBeVisible();
      await expect(page.getByText("Date unknown",{exact:true})).toBeVisible();
      await expect(page.getByText(/£5 sale fee applies if this sale exchanges/)).toBeVisible();
      await page.getByRole("button",{name:"Approve",exact:true}).click();
      await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
      const saved=await save();
      expect(saved).toMatchObject({created:true,recorded:2,chargedOnImport:false});
      expect((await save()).created).not.toBe(true);
      expect((await checkWindow()).closesAt).toBeTruthy();
      expect(txt(await account.callTool({name:"get_sale_details",arguments:{saleRef:saved.saleRef}}))).toContain("34 Existing Approach");
      console.log("Owner approved two historical steps once. First import opened the 48-hour window.");
    }

    const returning = {saleRef:"fic-browser-return",view:"serviceOptions"};
    const options = js<{destinations:{selection:Record<string,string>}[]}>(await account.callTool({name:"get_sale_tasks",arguments:returning}));
    const choice = options.destinations[0].selection;
    const handback = js<{approvalUrl:string;approvalRef:string}>(await account.callTool({
      name:"preview_assign_file",arguments:choice,
    }));
    await page.goto(handback.approvalUrl);
    await expect(page.getByRole("heading",{name:"Hand the sale back to the agency"})).toBeVisible();
    await expect(page.getByText("14 Handback Grove",{exact:true})).toBeVisible();
    await expect(page.getByText("Brightwater Estates (fictitious)",{exact:true})).toBeVisible();
    await expect(page.getByText(/Your company loses access/)).toBeVisible();
    await page.getByRole("button",{name:"Approve",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Action approved"})).toBeVisible();
    expect(js(await account.callTool({name:"assign_file",arguments:{...choice,approvalRef:handback.approvalRef}})))
      .toMatchObject({executed:true,service:"self_managed",clientEmail:false});
    const lost = await account.callTool({name:"get_sale_details",arguments:{saleRef:returning.saleRef}});
    expect(JSON.stringify(lost)).not.toContain("Handback Grove");
    console.log("Signed-in owner reviewed the agency, confirmed the handback and lost file access.");
    if (process.env.MCP_CHECK_CLIENT_INBOX==="1") {
      const args = { name:"get_business_settings",arguments:{section:"clientInbox",clientRef:"fic-agency-a"} };
      expect(js(await account.callTool(args))).not.toHaveProperty("clientInbox");
      const linked = await consent("sales:read personal:settings business:admin",true,["Personal settings","Business administration"]);
      const reader = await mcpClient(linked.access_token);
      try {
        const result=js<{clientInbox:{address:string;manageInTsp:string;needsReconnect:boolean}}>(await reader.callTool(args));
        expect(result.clientInbox).toMatchObject({address:"client-inbox@fic.example",needsReconnect:true,provider:"outlook"});
        expect(JSON.stringify(result)).not.toMatch(/lastError|Private service detail|token|credential|smtp|password/i);
        const res = await page.request.get(BASE+"/api/agent/clients/fic-agency-a/inbound");
        expect(res.status()).toBe(200);
        const native = await res.json();
        expect(native.connection.email).toBe(result.clientInbox.address);
        expect(native.connection.needsReconnect).toBe(result.clientInbox.needsReconnect);
        await page.goto(BASE+result.clientInbox.manageInTsp);
        await expect(page.getByText("client-inbox@fic.example",{exact:false}).first()).toBeVisible({timeout:40000});
        console.log("Owner checked the same reply address in Clients after both opt-ins. No private error in chat.");
      } finally { await reader.close(); }
    }
  } finally {
    await account.close();
  }
});
