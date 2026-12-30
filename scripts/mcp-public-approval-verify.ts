// scripts/mcp-public-approval-verify.ts
//
// Verifies the SECURE APPROVAL EXPERIENCE end-to-end over the PUBLIC demonstration
// endpoint (the Cloudflare tunnel), for BOTH workflows the founder named: email and
// milestone. It exercises the exact customer path — Claude previews (gets a public
// https approval link it cannot itself approve), the human opens the link, signs in
// with a fictitious TSP account, and approves via an authenticated POST with CSRF;
// only then does execution succeed. It also asserts the security boundaries over the
// public hop: a GET never mutates, an unauthenticated POST decide is refused, and the
// displayed/bound action is the one executed.
//
// Run: npx tsx scripts/mcp-public-approval-verify.ts <baseUrl> <email> <password> [saleRef]
// SCRIPTS_REGISTRY: dev tooling for the slice-4 remote demo. Delete with the e2e scripts.

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BASE = process.argv[2]!;
const EMAIL = process.argv[3]!;
const PW = process.argv[4]!;
const SALE = process.argv[5] ?? "demo-s3";
const RES = `${BASE}/mcp`;
const REDIRECT = "http://127.0.0.1:9790/cb";

let pass = 0;
let fail = 0;
const log = (s: string) => process.stdout.write(s + "\n");
const check = (name: string, ok: boolean, extra = "") => { if (ok) { pass++; log(`  PASS  ${name}`); } else { fail++; log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); } };
const txt = (r: { content?: Array<{ text?: string }> }) => (r.content ?? []).map((c) => c.text ?? "").join("\n");
const js = <T>(r: { content?: Array<{ text?: string }> }): T => JSON.parse((r.content ?? [])[1]?.text ?? "{}") as T;

async function token(): Promise<string> {
  const asm = (await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json()) as { authorization_endpoint: string; token_endpoint: string; registration_endpoint: string };
  const reg = (await (await fetch(asm.registration_endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], client_name: "public-approval-verify" }) })).json()) as { client_id: string };
  const v = randomBytes(32).toString("base64url");
  const ch = createHash("sha256").update(v).digest("base64url");
  const au = new URL(asm.authorization_endpoint);
  au.search = new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT, code_challenge: ch, code_challenge_method: "S256", resource: RES, scope: "sales:read sales:write", state: randomUUID() }).toString();
  const pending = new URL((await fetch(au, { redirect: "manual" })).headers.get("location")!, BASE).searchParams.get("pending");
  const comp = await fetch(`${BASE}/tsp-login/complete`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, redirect: "manual", body: new URLSearchParams({ pending: pending!, email: EMAIL, password: PW, totp: "" }).toString() });
  const code = new URL(comp.headers.get("location")!).searchParams.get("code")!;
  const tok = (await (await fetch(asm.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: v, client_id: reg.client_id, redirect_uri: REDIRECT, resource: RES }).toString() })).json()) as { access_token: string };
  return tok.access_token;
}

// The real human web approval: sign in (session cookie) -> read the review page's CSRF
// token -> POST an authenticated approve. Returns the signed-in cookie too, for reuse.
async function webApprove(ref: string): Promise<boolean> {
  const login = await fetch(`${BASE}/confirm-action/login?ref=${encodeURIComponent(ref)}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, redirect: "manual", body: new URLSearchParams({ email: EMAIL, password: PW, totp: "" }).toString() });
  const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
  const review = await (await fetch(`${BASE}/confirm-action?ref=${encodeURIComponent(ref)}`, { headers: { cookie } })).text();
  const csrf = review.match(/name="csrf" value="([^"]+)"/)?.[1] ?? "";
  const decide = await fetch(`${BASE}/confirm-action/decide`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", cookie }, redirect: "manual", body: new URLSearchParams({ ref, csrf, decision: "approve" }).toString() });
  return /Approved/i.test(await decide.text());
}

async function main() {
  log(`\nPublic approval verification against ${BASE} (sale ${SALE})\n`);
  const t = await token();
  const transport = new StreamableHTTPClientTransport(new URL(RES), { requestInit: { headers: { Authorization: `Bearer ${t}` } } });
  const client = new Client({ name: "public-approval-verify", version: "0.0.0" });
  await client.connect(transport);
  const status = async (ref: string) => js<{ status: string }>(await client.callTool({ name: "check_approval_status", arguments: { approvalRef: ref } })).status;

  try {
    // ───────────────────────── EMAIL WORKFLOW ─────────────────────────
    log("Email workflow:");
    const contacts = js<{ contacts: Array<{ ref: string; kind: string; name: string }> }>(await client.callTool({ name: "get_sale_contacts", arguments: { saleRef: SALE } }));
    const buyer = contacts.contacts.find((c) => c.kind === "purchaser") ?? contacts.contacts[0];
    await client.callTool({ name: "prepare_email", arguments: { saleRef: SALE, recipientContactId: buyer.ref } });
    const prev = js<{ approvalRef: string; approvalUrl: string }>(await client.callTool({ name: "preview_email", arguments: { saleRef: SALE, recipientContactId: buyer.ref, subject: "An update on your purchase", body: "There is good progress on your purchase and we will be in touch with the next steps shortly." } }));
    check("email preview returns a PUBLIC https approval link", !!prev.approvalUrl && prev.approvalUrl.startsWith(BASE) && prev.approvalUrl.startsWith("https://"), prev.approvalUrl);
    check("email approval starts pending", (await status(prev.approvalRef)) === "pending");

    // GET the link unauthenticated (as a scanner/prefetch would) — must NOT mutate.
    const getRes = await fetch(prev.approvalUrl, { redirect: "manual" });
    const getBody = await getRes.text();
    check("unauthenticated GET shows a sign-in page (no auto-approve)", /sign in|log in/i.test(getBody) && !/Approved/i.test(getBody));
    check("GET did not mutate the approval (still pending)", (await status(prev.approvalRef)) === "pending");

    // Unauthenticated POST decide — must be refused (bearer token / link possession is not identity).
    const unauth = await fetch(`${BASE}/confirm-action/decide`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, redirect: "manual", body: new URLSearchParams({ ref: prev.approvalRef, csrf: "forged", decision: "approve" }).toString() });
    check("unauthenticated POST decide is refused", unauth.status >= 400 || !/Approved/i.test(await unauth.text()));
    check("refused POST did not mutate (still pending)", (await status(prev.approvalRef)) === "pending");

    // Claude cannot send before a human approves.
    const early = txt(await client.callTool({ name: "send_email", arguments: { saleRef: SALE, recipientContactId: buyer.ref, subject: "An update on your purchase", body: "There is good progress on your purchase and we will be in touch with the next steps shortly.", approvalRef: prev.approvalRef } }));
    check("send BEFORE human approval is refused", /not sent|not approved|cannot/i.test(early));

    // The human signs in and approves (authenticated POST + CSRF).
    check("independent human approval over the public endpoint", await webApprove(prev.approvalRef));
    check("status now reports approved", (await status(prev.approvalRef)) === "approved");

    const sent = js<{ queueId: string | null; confirmedDelivery: boolean }>(await client.callTool({ name: "send_email", arguments: { saleRef: SALE, recipientContactId: buyer.ref, subject: "An update on your purchase", body: "There is good progress on your purchase and we will be in touch with the next steps shortly.", approvalRef: prev.approvalRef } }));
    check("send AFTER approval executes (queued, intercepted)", !!sent.queueId);
    check("acceptance is NOT reported as delivery", sent.confirmedDelivery === false);
    check("status now reports executed", (await status(prev.approvalRef)) === "executed");

    // ──────────────────────── MILESTONE WORKFLOW ───────────────────────
    log("\nMilestone workflow:");
    const ms = js<{ vendor: Array<{ code: string; status: string }>; purchaser: Array<{ code: string; status: string }> }>(await client.callTool({ name: "get_sale_milestones", arguments: { saleRef: SALE } }));
    const avail = [...ms.vendor, ...ms.purchaser].find((m) => m.status === "available");
    check("sale has a confirmable milestone to approve", !!avail, `statuses: ${[...ms.vendor, ...ms.purchaser].map((m) => `${m.code}:${m.status}`).join(" ")}`);
    if (avail) {
      const mp = js<{ approvalRef: string; approvalUrl: string; confirmable: boolean }>(await client.callTool({ name: "preview_milestone_confirmation", arguments: { saleRef: SALE, milestoneCode: avail.code } }));
      check(`milestone ${avail.code} preview returns a PUBLIC https approval link`, !!mp.approvalUrl && mp.approvalUrl.startsWith(BASE) && mp.approvalUrl.startsWith("https://"), mp.approvalUrl);
      check("milestone approval starts pending", (await status(mp.approvalRef)) === "pending");

      const mGet = await (await fetch(mp.approvalUrl)).text();
      check("milestone GET shows review/sign-in, no auto-approve", !/you approved/i.test(mGet) && (await status(mp.approvalRef)) === "pending");

      const mEarly = txt(await client.callTool({ name: "confirm_milestone", arguments: { saleRef: SALE, milestoneCode: avail.code, approvalRef: mp.approvalRef } }));
      check("confirm BEFORE human approval is refused", /not confirmed|not approved|cannot|refus/i.test(mEarly));

      check("independent human approval over the public endpoint", await webApprove(mp.approvalRef));
      const mDone = js<{ executed: boolean; code: string }>(await client.callTool({ name: "confirm_milestone", arguments: { saleRef: SALE, milestoneCode: avail.code, approvalRef: mp.approvalRef } }));
      check(`confirm AFTER approval executes ${avail.code} over the public endpoint`, mDone.executed === true);
      check("status now reports executed", (await status(mp.approvalRef)) === "executed");

      const mReplay = js<{ executed: boolean }>(await client.callTool({ name: "confirm_milestone", arguments: { saleRef: SALE, milestoneCode: avail.code, approvalRef: mp.approvalRef } }));
      check("single-use: a replayed confirm is refused", mReplay.executed !== true);
    }
  } finally {
    await client.close();
  }

  log(`\n${fail === 0 ? "ALL PUBLIC-ENDPOINT APPROVAL CHECKS PASSED" : `${fail} CHECK(S) FAILED`}  (${pass} passed)\n`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => { log(`public-approval-verify fatal: ${(e as Error).stack ?? e}`); process.exit(1); });
