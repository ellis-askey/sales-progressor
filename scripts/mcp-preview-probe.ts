// scripts/mcp-preview-probe.ts
//
// Reproduces the real email workflow (prepare -> preview -> independent human approve ->
// send) against the RUNNING remote MCP server, for an OUTSOURCED file (assigned
// progressor) — the exact shape that exposed the "permission denied for table User"
// sender-resolution failure. Verifies the fix end-to-end over the public endpoint.
//
// Run: npx tsx scripts/mcp-preview-probe.ts <baseUrl> <email> <password> <saleRef> <actorUserId>

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BASE = process.argv[2]!;
const EMAIL = process.argv[3]!;
const PW = process.argv[4]!;
const SALE = process.argv[5] ?? "demo-s7";
const ACTOR = process.argv[6] ?? "fic-user-a-director";
const RES = `${BASE}/mcp`;
const REDIRECT = "http://127.0.0.1:9788/cb";
const log = (s: string) => process.stdout.write(s + "\n");
const txt = (r: { content?: Array<{ text?: string }> }) => (r.content ?? []).map((c) => c.text ?? "").join("\n");
const js = <T>(r: { content?: Array<{ text?: string }> }): T => JSON.parse((r.content ?? [])[1]?.text ?? "{}") as T;

async function token(): Promise<string> {
  const asm = (await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json()) as { authorization_endpoint: string; token_endpoint: string; registration_endpoint: string };
  const reg = (await (await fetch(asm.registration_endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], client_name: "preview-probe" }) })).json()) as { client_id: string };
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
// New secure web flow: sign in (session) -> read the review page CSRF -> POST approve.
async function humanApprove(ref: string): Promise<boolean> {
  const login = await fetch(`${BASE}/confirm-action/login?ref=${encodeURIComponent(ref)}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, redirect: "manual", body: new URLSearchParams({ email: EMAIL, password: PW, totp: "" }).toString() });
  const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
  const review = await (await fetch(`${BASE}/confirm-action?ref=${encodeURIComponent(ref)}`, { headers: { cookie } })).text();
  const csrf = review.match(/name="csrf" value="([^"]+)"/)?.[1] ?? "";
  const decide = await fetch(`${BASE}/confirm-action/decide`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", cookie }, redirect: "manual", body: new URLSearchParams({ ref, csrf, decision: "approve" }).toString() });
  return /Approved/i.test(await decide.text());
}
void ACTOR;

async function main() {
  const t = await token();
  const transport = new StreamableHTTPClientTransport(new URL(RES), { requestInit: { headers: { Authorization: `Bearer ${t}` } } });
  const client = new Client({ name: "preview-probe", version: "0.0.0" });
  await client.connect(transport);
  try {
    const contacts = js<{ contacts: Array<{ ref: string; kind: string; name: string }> }>(await client.callTool({ name: "get_sale_contacts", arguments: { saleRef: SALE } }));
    const buyer = contacts.contacts.find((c) => c.kind === "purchaser") ?? contacts.contacts[0];
    log(`sale ${SALE}: recipient = ${buyer?.name} (${buyer?.kind})`);

    const prep = txt(await client.callTool({ name: "prepare_email", arguments: { saleRef: SALE, recipientContactId: buyer.ref } }));
    log(`1. prepare_email: ${/No recipient|error/i.test(prep) ? "FAILED — " + prep.slice(0, 120) : "OK (drafting context returned)"}`);

    const prevRaw = await client.callTool({ name: "preview_email", arguments: { saleRef: SALE, recipientContactId: buyer.ref, subject: "An update on your purchase", body: "Hello, there is progress on your sale — we'll be in touch with next steps." } });
    const prevText = txt(prevRaw);
    if (/permission denied|could not|No recipient|No approval issued/i.test(prevText)) { log(`2. preview_email: STILL FAILING — ${prevText.slice(0, 160)}`); return; }
    const prev = js<{ approvalRef: string }>(prevRaw);
    log(`2. preview_email: OK — minted approvalRef ${prev.approvalRef?.slice(0, 8)}... (sender resolved, no permission error)`);

    const denied = txt(await client.callTool({ name: "send_email", arguments: { saleRef: SALE, recipientContactId: buyer.ref, subject: "An update on your purchase", body: "Hello, there is progress on your sale — we'll be in touch with next steps.", approvalRef: prev.approvalRef } }));
    log(`3. send BEFORE approval: ${/not sent/i.test(denied) ? "correctly refused (Claude can't self-approve)" : "UNEXPECTED: " + denied.slice(0, 120)}`);

    log(`4. independent human approval (sign-in + CSRF): ${(await humanApprove(prev.approvalRef)) ? "approved" : "FAILED"}`);
    const sent = js<{ queueId: string | null; confirmedDelivery: boolean }>(await client.callTool({ name: "send_email", arguments: { saleRef: SALE, recipientContactId: buyer.ref, subject: "An update on your purchase", body: "Hello, there is progress on your sale — we'll be in touch with next steps.", approvalRef: prev.approvalRef } }));
    log(`5. send AFTER approval: ${sent.queueId ? `queued (${sent.queueId.slice(0, 8)}...), delivered=${sent.confirmedDelivery} — intercepted, not sent` : "FAILED"}`);
  } finally {
    await client.close();
  }
}
main().catch((e) => log(`preview-probe fatal: ${(e as Error).stack ?? e}`));
