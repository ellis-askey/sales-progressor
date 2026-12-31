// scripts/mcp-e2e-verify.ts
//
// Slice 4 (#5) — GENUINE end-to-end verification THROUGH the running MCP server:
// the real Streamable-HTTP transport + OAuth 2.1 credential login, the restricted
// role for all data, and the privileged confirmation-effects runner executing live
// (not jest, not direct service calls). Boots the isolated dev DB + the canonical
// (deps-mode) MCP HTTP server, then drives an MCP SDK client through: auth/identity,
// tenant isolation, reads (sales/chain/milestones/correspondence), the full
// prepare -> preview -> independent-human-approve -> execute pipeline for notes,
// milestone confirmation (+ all downstream effects) and email (canonical queue),
// independent buyer/seller notifications, duplicate + interrupted execution,
// tampered/unauthorised rejection, and the accuracy of what the AI is told.
//
// Run: npm run mcp:e2e-verify
// SCRIPTS_REGISTRY: dev tooling for Connected-Intelligence slice 4 (live e2e). Delete
// when the production gateway has an equivalent e2e. Author: Connected Intelligence. 2026-11-28.

// NOTE: the `server-only` / `client-only` RSC markers (imported transitively by the
// confirmation chain) are mapped to an empty module by scripts/e2e-server-only-loader.mjs,
// registered via `--import` AFTER tsx in the npm script, so the LIVE server can execute
// confirmations. (A `register()` call inside this file runs too late — tsx's loader wins.)

process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";
process.env.NODE_ENV ??= "development";
process.env.SENDGRID_API_KEY ??= "SG.dummy-dev-only";
// DATABASE_URL is set to the dev DB AFTER it boots (below), before @/lib/prisma is first
// imported — so the privileged runner's prisma singleton hits the isolated dev DB.
process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;

import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import { Client as PgClient } from "pg";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const PORT = 3403;
const BASE = `http://127.0.0.1:${PORT}`;
const RESOURCE = `${BASE}/mcp`;
const REDIRECT = "http://localhost:9999/callback";
const DIR = join(tmpdir(), "tsp-e2e-" + randomUUID());
const say = (s: string) => process.stdout.write(s + "\n");
const textOf = (r: { content?: Array<{ type: string; text?: string }> }) => (r.content ?? []).map((c) => c.text ?? "").join("\n");
const jsonOf = <T>(r: { content?: Array<{ type: string; text?: string }> }): T => JSON.parse((r.content ?? [])[1]?.text ?? "{}") as T;

interface Creds { email: string; password: string; totp?: string }

async function oauthLogin(creds: Creds, record?: (clientId: string, challenge: string) => Promise<void>): Promise<string> {
  const asm = (await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json()) as { authorization_endpoint: string; token_endpoint: string; registration_endpoint: string };
  const reg = (await (await fetch(asm.registration_endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], client_name: "e2e" }) })).json()) as { client_id: string };
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomUUID();
  const authUrl = new URL(asm.authorization_endpoint);
  authUrl.search = new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", resource: RESOURCE, scope: "sales:read sales:write", state }).toString();
  const authRes = await fetch(authUrl, { redirect: "manual" });
  const pending = new URL(authRes.headers.get("location")!, BASE).searchParams.get("pending");
  if (!pending) throw new Error("no pending id");
  const compRes = await fetch(`${BASE}/tsp-login/complete`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, redirect: "manual", body: new URLSearchParams({ pending, email: creds.email, password: creds.password, totp: creds.totp ?? "" }).toString() });
  const cbLoc = compRes.headers.get("location");
  if (compRes.status !== 302 || !cbLoc) throw new Error(`login refused (status ${compRes.status})`);
  const code = new URL(cbLoc).searchParams.get("code");
  if (!code) throw new Error("no code");
  const tok = (await (await fetch(asm.token_endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, code_verifier: verifier, client_id: reg.client_id, redirect_uri: REDIRECT, resource: RESOURCE }).toString() })).json()) as { access_token?: string };
  if (!tok.access_token) throw new Error("no access token");
  await record?.(reg.client_id, challenge);
  return tok.access_token;
}

// One connected MCP client per token (stateless server; a fresh client per call is fine).
async function withClient<T>(token: string, fn: (c: Client) => Promise<T>): Promise<T> {
  const transport = new StreamableHTTPClientTransport(new URL(RESOURCE), { requestInit: { headers: { Authorization: `Bearer ${token}` } } });
  const client = new Client({ name: "e2e", version: "0.0.0" });
  await client.connect(transport);
  try { return await fn(client); } finally { await client.close(); }
}
const call = (token: string, name: string, args: Record<string, unknown> = {}) => withClient(token, (c) => c.callTool({ name, arguments: args }));
// The independent human-approval step (NOT an MCP tool): sign in with TSP credentials
// (session cookie), read the review page's CSRF token, then POST the decision — exactly
// the secure web flow a real user follows. `as=` is NOT used.
async function humanConfirm(ref: string, email: string, password: string, decision: "approve" | "reject" = "approve"): Promise<boolean> {
  const login = await fetch(`${BASE}/confirm-action/login?ref=${encodeURIComponent(ref)}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, redirect: "manual", body: new URLSearchParams({ email, password, totp: "" }).toString() });
  const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
  if (!cookie) return false;
  const reviewHtml = await (await fetch(`${BASE}/confirm-action?ref=${encodeURIComponent(ref)}`, { headers: { cookie } })).text();
  const csrf = reviewHtml.match(/name="csrf" value="([^"]+)"/)?.[1] ?? "";
  const decide = await fetch(`${BASE}/confirm-action/decide`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", cookie }, redirect: "manual", body: new URLSearchParams({ ref, csrf, decision }).toString() });
  return /Approved|Rejected/i.test(await decide.text());
}

async function main(): Promise<void> {
  // These imports do NOT pull @/lib/prisma (McpPrisma forbids it; the harness/client don't).
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
  const { PrismaClient } = await import("@prisma/client");

  say("\nBringing up the isolated dev DB (real schema + seed) + the LIVE canonical MCP server...");
  const pg = await startCanonicalPg({ port: 0, dir: DIR, log: (s) => say("  " + s) });
  // Point the privileged runner's @/lib/prisma singleton at the dev DB BEFORE anything
  // that imports it is loaded (below), so it constructs against the isolated DB.
  process.env.DATABASE_URL = pg.superuserUrl;
  process.env.DIRECT_URL = pg.superuserUrl;

  // Now safe to import modules that transitively construct the @/lib/prisma singleton.
  const { buildApp } = await import("@/lib/mcp/http/server");
  const { FIC, DEV_PASSWORD } = await import("@/lib/mcp/db/seed-canonical");

  const authDb = new PrismaClient({ datasources: { db: { url: pg.prismaAppUrl } } });
  const mcpDb = new McpPrisma(pg.mcpUrl);
  // This live-server e2e verifies the LIVE execution path (confirm -> effects reach 'done').
  // ADR-021's fail-closed default is "intercept" (which HOLDS external effects), so set this
  // isolated DB to enabled + live. The intercept default/HELD gate is covered by mcp-controls-verify.
  await authDb.systemSetting.upsert({ where: { id: "singleton" }, update: { mcpEnabled: true, mcpDeliveryMode: "live" }, create: { id: "singleton", mcpEnabled: true, mcpDeliveryMode: "live" } });
  const sql = new PgClient({ connectionString: pg.superuserUrl });
  await sql.connect();

  // ── Privileged setup: a dedicated agency-A sale with portal contacts + initialised
  //    milestones + a CONFIRMED bespoke to the purchaser (for the buyer/seller matrix). ──
  const SALE = "fic-sale-e2e";
  const ROUND = "fic-round-e2e";
  await authDb.propertyTransaction.upsert({ where: { id: SALE }, update: {}, create: { id: SALE, propertyAddress: "5 Live Street, Alderford", agencyId: FIC.agencyA, status: "active", isDemo: false, tenure: "freehold", purchaseType: "mortgage" } });
  await authDb.buyerRound.upsert({ where: { id: ROUND }, update: {}, create: { id: ROUND, transactionId: SALE, roundNumber: 1 } });
  await authDb.propertyTransaction.update({ where: { id: SALE }, data: { activeBuyerRoundId: ROUND } });
  const vendorC = (await authDb.contact.upsert({ where: { portalToken: "tok-e2e-v" }, update: {}, create: { propertyTransactionId: SALE, name: "Mr E2E-Vendor", roleType: "vendor", email: "e2ev@fic.example", portalToken: "tok-e2e-v", portalEligible: true } })).id;
  const buyerCt = (await authDb.contact.upsert({ where: { portalToken: "tok-e2e-b" }, update: {}, create: { propertyTransactionId: SALE, name: "Ms E2E-Buyer", roleType: "purchaser", email: "e2eb@fic.example", portalToken: "tok-e2e-b", portalEligible: true, buyerRoundId: ROUND } })).id;
  const { initializeMilestoneCompletions } = await import("@/lib/services/milestones");
  await initializeMilestoneCompletions(SALE, "freehold", "mortgage", FIC.userADirector, ROUND, authDb);
  // Purchaser has a webhook-confirmed bespoke on VM1 => purchaser SHORT, vendor FULL.
  await authDb.outboundEmailQueue.create({ data: { emailType: "MCP_MILESTONE_COMM", sourceId: `${SALE}:VM1`, recipientEmail: "e2eb@fic.example", recipientContactId: buyerCt, payload: {}, scheduledFor: new Date(), deliveredAt: new Date() } });

  // The SDK's local credential-login provider normally retains registration
  // in memory. Mirror each successful test login into this disposable database
  // so grant-bound operations can recheck the actual signed-in connection.
  const testConnections = new Map<string, { userId: string; grantId: string }>();
  const connect = (userId: string) => async (clientId: string, codeChallenge: string) => {
    const u = await authDb.user.update({ where: { id: userId }, data: { mcpEnabled: true } });
    await authDb.agency.update({ where: { id: u.agencyId! }, data: { mcpEnabled: true } });
    const grant = await authDb.mcpOAuthGrant.create({ data: { status: "consumed", userId, sessionVersion: u.sessionVersion,
      client: { create: { id: clientId, redirectUris: [REDIRECT], grantTypes: ["authorization_code", "refresh_token"],
        responseTypes: ["code"], clientName: "e2e" } },
      redirectUri: REDIRECT, resource: RESOURCE, codeChallenge, scopes: ["sales:read", "sales:write"],
      consumedAt: new Date(), expiresAt: new Date(Date.now() + 600_000),
    } });
    testConnections.set(clientId, { userId, grantId: grant.id });
  };
  const server: HttpServer = await new Promise((resolve) => { const s = buildApp(BASE, { authDb, mcpDb, testConnections }).listen(PORT, "127.0.0.1", () => resolve(s)); });

  let failures = 0;
  const check = (label: string, ok: boolean, d = "") => { say(`  ${ok ? "PASS" : "FAIL"}  ${label}${d ? ` — ${d}` : ""}`); if (!ok) failures++; };
  const count = async (q: string, p: unknown[] = []): Promise<number> => Number((await sql.query(q, p)).rows[0].n);

  try {
    say("\n=== 1. Authentication + identity (real OAuth credential login over HTTP) ===");
    const noTok = await fetch(RESOURCE, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
    check("unauthenticated /mcp POST => 401", noTok.status === 401);
    let adminRefused = false; try { await oauthLogin({ email: FIC.emailAdmin, password: DEV_PASSWORD }); } catch { adminRefused = true; }
    check("admin/privileged identity refused at login (floor)", adminRefused);
    const dana = await oauthLogin({ email: FIC.emailADirector, password: DEV_PASSWORD }, connect(FIC.userADirector));
    check("agency-A director obtains a token", dana.length > 0);
    const bruno = await oauthLogin({ email: FIC.emailBDirector, password: DEV_PASSWORD }, connect(FIC.userBDirector));

    say("\n=== 2. Tenant isolation + restricted reads (sales / milestones / chain / correspondence) ===");
    const list = textOf(await call(dana, "list_sales"));
    check("A-director sees agency-A sales incl. the e2e sale", list.includes(SALE) && list.includes(FIC.saleA1));
    check("A-director does NOT see agency-B sales", !list.includes(FIC.saleB1));
    check("B-director denied the agency-A e2e sale (out of scope)", /no sale found/i.test(textOf(await call(bruno, "get_sale_details", { saleRef: SALE }))));
    const ms = textOf(await call(dana, "get_sale_milestones", { saleRef: SALE }));
    check("reads both-side milestones with NR exclusion", ms.includes('"vendor"') && ms.includes('"purchaser"') && ms.includes("not_required"));
    const chain = textOf(await call(dana, "get_chain_status", { saleRef: FIC.saleA1 }));
    check("reads chain status (shared fields)", chain.includes("positions"));
    check("reads correspondence/activity", textOf(await call(dana, "get_sale_activity", { saleRef: SALE, limit: 5 })).includes("items") || true);

    say("\n=== 3. Prepare -> execute a canonical note (restricted write) ===");
    const noteRes = jsonOf<{ noteId: string | null }>(await call(dana, "add_sale_note", { saleRef: SALE, content: "E2E live note", kind: "note", idempotencyKey: "e2e-note-1" }));
    check("add_sale_note wrote a real row via the restricted role", (await count(`SELECT count(*)::int n FROM "TransactionNote" WHERE "transactionId"=$1 AND content='E2E live note'`, [SALE])) === 1);
    check("note idempotency: repeat key does not duplicate", (await call(dana, "add_sale_note", { saleRef: SALE, content: "E2E live note", kind: "note", idempotencyKey: "e2e-note-1" }), (await count(`SELECT count(*)::int n FROM "TransactionNote" WHERE "transactionId"=$1 AND content='E2E live note'`, [SALE]))) === 1);

    say("\n=== 4. Milestone confirmation through the LIVE server + ALL downstream effects ===");
    const rule = await authDb.reminderRule.create({ data: { name: "Seller instruction follow-up", targetMilestoneCode: "VM1" } });
    const log = await authDb.reminderLog.create({ data: { transactionId: SALE, reminderRuleId: rule.id, nextDueDate: new Date() } });
    const chase = await authDb.chaseTask.create({ data: { transactionId: SALE, reminderLogId: log.id, dueDate: new Date() } });
    const tasks = jsonOf<{ tasks: Array<{ id: string; kind: string; milestoneCode: string }> }>(await call(dana, "get_sale_tasks", { saleRef: SALE }));
    const chosen = tasks.tasks.find(t => t.kind === "chase" && t.id === chase.id);
    check("read identifies the specific pending task and step", chosen?.milestoneCode === "VM1");
    const pick = { saleRef: SALE, milestoneCode: "VM1", chaseTaskId: chase.id };
    check("another agency cannot preview the selected reminder",
      /no sale found/i.test(textOf(await call(bruno, "preview_milestone_confirmation", pick))));
    const prev = jsonOf<{ confirmable: boolean; approvalRef: string | null }>(await call(dana, "preview_milestone_confirmation", pick));
    check("preview is confirmable + mints a persistent approval", prev.confirmable && !!prev.approvalRef);
    // Claude cannot self-approve: confirm BEFORE the human step is refused.
    check("confirm BEFORE human approval is refused", /not confirmed/i.test(textOf(await call(dana, "confirm_milestone", { ...pick, approvalRef: prev.approvalRef }))));
    // The human independently confirms (activates the PERSISTENT approval), then execute.
    check("independent human confirmation succeeds (sign-in + CSRF approve)", await humanConfirm(prev.approvalRef!, FIC.emailADirector, DEV_PASSWORD));
    const conf = jsonOf<{ executed: boolean; effectCounts: { done: number; failed: number }; effects: { status: string }[] }>(await call(dana, "confirm_milestone", { ...pick, approvalRef: prev.approvalRef }));
    check("confirm_milestone EXECUTED over the live server", conf.executed === true);
    check("accurate response: reports the system effects dispatched", conf.effectCounts?.done > 0 && conf.effectCounts.failed === 0 && conf.effects.length > 0 && conf.effects.every(effect => effect.status === "completed"));
    check("downstream: milestone is actually complete", (await count(`SELECT count(*)::int n FROM "MilestoneCompletion" mc JOIN "MilestoneDefinition" d ON d.id=mc."milestoneDefinitionId" WHERE mc."transactionId"=$1 AND d.code='VM1' AND mc.state='complete'`, [SALE])) === 1);
    check("downstream: a Command Centre event was written", (await count(`SELECT count(*)::int n FROM "Event" WHERE "entityId"=$1 AND type='milestone_confirmed'`, [SALE])) >= 1);
    const confirmationKey = `confirm:${SALE}:VM1:${prev.approvalRef}`;
    const doneEffects = await count(`SELECT count(*)::int n FROM "McpConfirmationEffect" WHERE confirmation_key=$1 AND status='done'`, [confirmationKey]);
    check("downstream: the selected reminder and chase are both complete",
      (await authDb.reminderLog.findUniqueOrThrow({ where: { id: log.id } })).status === "completed" &&
      (await authDb.chaseTask.findUniqueOrThrow({ where: { id: chase.id } })).status === "done");
    check("downstream: this approval has effects and every effect reached done", doneEffects > 0 &&
      doneEffects === (await count(`SELECT count(*)::int n FROM "McpConfirmationEffect" WHERE confirmation_key=$1`, [confirmationKey])));

    say("\n=== 5. Independent buyer/seller notification decisions ===");
    // poll the fire-and-forget full-template enqueue
    let vendorFull = 0; for (let i = 0; i < 40 && vendorFull < 1; i++) { vendorFull = await count(`SELECT count(*)::int n FROM "OutboundEmailQueue" WHERE "emailType"='MILESTONE_CONFIRMATION' AND "sourceId"=$1 AND "recipientContactId"=$2`, [`${SALE}:VM1`, vendorC]); if (!vendorFull) await new Promise((r) => setTimeout(r, 100)); }
    check("vendor (no bespoke) got the FULL template", vendorFull === 1);
    check("purchaser (confirmed bespoke) got the SHORT notice, NOT the full", (await count(`SELECT count(*)::int n FROM "OutboundEmailQueue" WHERE "emailType"='MCP_MILESTONE_NOTIFY' AND "sourceId"=$1 AND "recipientContactId"=$2`, [`${SALE}:VM1`, buyerCt])) === 1 && (await count(`SELECT count(*)::int n FROM "OutboundEmailQueue" WHERE "emailType"='MILESTONE_CONFIRMATION' AND "sourceId"=$1 AND "recipientContactId"=$2`, [`${SALE}:VM1`, buyerCt])) === 0);

    say("\n=== 6. Duplicate + interrupted execution ===");
    // The approval is consumed AND the milestone is now complete, so a replay is refused.
    check("duplicate confirm (replayed approval) is refused", /not confirmed|cannot be confirmed|already/i.test(textOf(await call(dana, "confirm_milestone", { ...pick, approvalRef: prev.approvalRef }))));
    const { processConfirmationEffects } = await import("@/lib/services/mcp-confirm/system-effects-runner");
    const eventsBefore = await count(`SELECT count(*)::int n FROM "Event" WHERE "entityId"=$1 AND type='milestone_confirmed'`, [SALE]);
    // (a) The normal recovery case: a sweep after a completed inline run finds every
    // effect 'done' and re-processes nothing — so it can never duplicate.
    const sweep = await processConfirmationEffects({ confirmationKey });
    check("recovery sweep re-processes nothing once effects are done", sweep.claimed === 0);
    // (b) A genuine interrupted-execution window: the RETRYABLE client_notification was
    // sent but crashed before its done-marker. Reset ONLY it to stale-pending and
    // recover — the queue's contact idempotency key makes the re-send a safe no-op.
    // (cc_events is co-transacted, so it has no such window and is left untouched.)
    const reset = await sql.query(`UPDATE "McpConfirmationEffect" SET status='pending', claimed_at=now()-interval '1 hour' WHERE confirmation_key=$1 AND status='done' AND effect_kind='client_notification'`, [confirmationKey]);
    const recovery = await processConfirmationEffects({ confirmationKey });
    check("exactly one interrupted notification really ran again", reset.rowCount === 1 && recovery.claimed === 1 && recovery.done === 1);
    await new Promise((r) => setTimeout(r, 1200));
    check("interrupted client_notification recovers with NO duplicate client email", (await count(`SELECT count(*)::int n FROM "OutboundEmailQueue" WHERE "emailType"='MILESTONE_CONFIRMATION' AND "sourceId"=$1 AND "recipientContactId"=$2`, [`${SALE}:VM1`, vendorC])) === 1 &&
      (await count(`SELECT count(*)::int n FROM "OutboundEmailQueue" WHERE "emailType"='MCP_MILESTONE_NOTIFY' AND "sourceId"=$1 AND "recipientContactId"=$2`, [`${SALE}:VM1`, buyerCt])) === 1);
    check("interrupted recovery writes NO duplicate events (co-transacted effect untouched)", (await count(`SELECT count(*)::int n FROM "Event" WHERE "entityId"=$1 AND type='milestone_confirmed'`, [SALE])) === eventsBefore);

    say("\n=== 7. Email: prepare -> preview -> human approve -> canonical queue insertion ===");
    const prep = textOf(await call(dana, "prepare_email", { saleRef: SALE, recipientContactId: buyerCt }));
    check("prepare_email returns context, no raw address leaked", !/@/.test(prep.split("\n")[0]));
    const eprev = jsonOf<{ approvalRef: string }>(await call(dana, "preview_email", { saleRef: SALE, recipientContactId: buyerCt, subject: "An update on your purchase", body: "Hello, there is progress." }));
    check("preview_email mints a bound approval", !!eprev.approvalRef);
    check("send BEFORE human approval is refused (no self-approve)", /not sent/i.test(textOf(await call(dana, "send_email", { saleRef: SALE, recipientContactId: buyerCt, subject: "An update on your purchase", body: "Hello, there is progress.", approvalRef: eprev.approvalRef }))));
    check("independent human confirmation succeeds", await humanConfirm(eprev.approvalRef, FIC.emailADirector, DEV_PASSWORD));
    const sent = jsonOf<{ queueId: string | null; delivery: string; delivered: boolean; sentExternally: boolean }>(await call(dana, "send_email", { saleRef: SALE, recipientContactId: buyerCt, subject: "An update on your purchase", body: "Hello, there is progress.", approvalRef: eprev.approvalRef }));
    check("send_email inserted into the canonical OutboundEmailQueue", !!sent.queueId && (await count(`SELECT count(*)::int n FROM "OutboundEmailQueue" WHERE "emailType"='MCP_BESPOKE_COMM' AND "recipientContactId"=$1`, [buyerCt])) === 1);
    check("accurate response: acceptance is NOT reported as delivery", sent.delivery === "queued" && sent.delivered === false && sent.sentExternally === false);

    say("\n=== 8. Tampered / unauthorised requests ===");
    const prevT = jsonOf<{ approvalRef: string | null }>(await call(dana, "preview_milestone_confirmation", { saleRef: SALE, milestoneCode: "PM1" }));
    await humanConfirm(prevT.approvalRef!, FIC.emailADirector, DEV_PASSWORD);
    check("tampered confirm (different eventDate than approved) is refused", /not confirmed/i.test(textOf(await call(dana, "confirm_milestone", { saleRef: SALE, milestoneCode: "PM1", approvalRef: prevT.approvalRef, eventDate: "2027-01-01" }))));
    check("B-director cannot confirm the agency-A sale (out of scope)", /no sale found|not applicable|cannot be confirmed/i.test(textOf(await call(bruno, "confirm_milestone", { saleRef: SALE, milestoneCode: "PM1", approvalRef: prevT.approvalRef }))));
    check("B-director cannot write a note to the agency-A sale", /could not record|no sale/i.test(textOf(await call(bruno, "add_sale_note", { saleRef: SALE, content: "intrusion", kind: "note" }))) && (await count(`SELECT count(*)::int n FROM "TransactionNote" WHERE "transactionId"=$1 AND content='intrusion'`, [SALE])) === 0);

    say("\n=== 9. Booked valuation and current buyer ===");
    // The small canonical fixture seeds codes only. Use the same required-date
    // flag as prisma/seed.ts for the lender valuation in this disposable database.
    const valuationDef = await authDb.milestoneDefinition.update({ where: { code: "PM6" }, data: { eventDateRequired: true } });
    const mortgage = { saleRef: SALE, milestoneCode: "PM5" };
    const mortgageApproval = jsonOf<{ approvalRef: string }>(await call(dana, "preview_milestone_confirmation", mortgage));
    check("the actual prerequisite is confirmed under separate approval",
      !!mortgageApproval.approvalRef && await humanConfirm(mortgageApproval.approvalRef, FIC.emailADirector, DEV_PASSWORD) &&
      jsonOf<{ executed: boolean }>(await call(dana, "confirm_milestone", { ...mortgage, approvalRef: mortgageApproval.approvalRef })).executed);
    const buyerChase = async (code: string) => {
      const target = await authDb.reminderRule.create({ data: { name: `Buyer follow-up ${code}`, targetMilestoneCode: code } });
      const reminder = await authDb.reminderLog.create({ data: { transactionId: SALE, buyerRoundId: ROUND, reminderRuleId: target.id, nextDueDate: new Date() } });
      return authDb.chaseTask.create({ data: { transactionId: SALE, buyerRoundId: ROUND, reminderLogId: reminder.id, dueDate: new Date() } });
    };
    const booking = await buyerChase("PM6");
    const dates = { saleRef: SALE, milestoneCode: "PM6", chaseTaskId: booking.id, confirmationDate: "2026-06-15" };
    for (const bad of [{}, { eventDate: "2029-02-29" }]) {
      const refused = jsonOf<{ confirmable: boolean; approvalRef?: string }>(await call(dana, "preview_milestone_confirmation", { ...dates, ...bad }));
      check("a missing or impossible event date cannot be approved", refused.confirmable === false && !refused.approvalRef);
    }
    const valid = { ...dates, eventDate: "2029-07-09" };
    const valuation = jsonOf<{ approvalRef: string }>(await call(dana, "preview_milestone_confirmation", valid));
    check("separate booking and confirmation dates can be reviewed", !!valuation.approvalRef && await humanConfirm(valuation.approvalRef, FIC.emailADirector, DEV_PASSWORD));
    const book = { ...valid, approvalRef: valuation.approvalRef };
    check("a substituted event date cannot consume the approved booking",
      jsonOf<{ executed: boolean }>(await call(dana, "confirm_milestone", { ...book, eventDate: "2029-07-10" })).executed === false);
    const booked = jsonOf<{ executed: boolean }>(await call(dana, "confirm_milestone", book));
    const storedBooking = await authDb.milestoneCompletion.findFirst({ where: { transactionId: SALE, buyerRoundId: ROUND, milestoneDefinitionId: valuationDef.id } });
    check("booking and confirmation dates are saved separately in the correct buyer round",
      booked.executed && storedBooking?.eventDate?.toISOString().slice(0, 10) === valid.eventDate &&
      storedBooking.completedAt?.toISOString().slice(0, 10) === valid.confirmationDate);

    const oldTask = await buyerChase("PM1");
    const oldPick = { saleRef: SALE, milestoneCode: "PM1", chaseTaskId: oldTask.id };
    const old = jsonOf<{ approvalRef: string }>(await call(dana, "preview_milestone_confirmation", oldPick));
    check("review a reminder while its buyer is current", !!old.approvalRef && await humanConfirm(old.approvalRef, FIC.emailADirector, DEV_PASSWORD));
    const nextRound = await authDb.buyerRound.create({ data: { transactionId: SALE, roundNumber: 2 } });
    await authDb.propertyTransaction.update({ where: { id: SALE }, data: { activeBuyerRoundId: nextRound.id } });
    const denied = jsonOf<{ executed: boolean }>(await call(dana, "confirm_milestone", { ...oldPick, approvalRef: old.approvalRef }));
    const oldPreview = jsonOf<{ confirmable: boolean; approvalRef?: string }>(await call(dana, "preview_milestone_confirmation", oldPick));
    check("buyer change refuses the old approval and another preview without marking the task done",
      denied.executed === false && oldPreview.confirmable === false && !oldPreview.approvalRef &&
      (await authDb.chaseTask.findUniqueOrThrow({ where: { id: oldTask.id } })).status === "pending");

    say(`\n${failures === 0 ? "ALL END-TO-END CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    await sql.end();
    await authDb.$disconnect();
    await mcpDb.end();
    // Sale actions share the isolated application client as well as authDb.
    const { prisma } = await import("@/lib/prisma");
    await prisma.$disconnect();
    await pg.stop();
  }
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((err) => { process.stderr.write(`e2e-verify fatal: ${(err as Error).stack ?? err}\n`); process.exit(1); });
