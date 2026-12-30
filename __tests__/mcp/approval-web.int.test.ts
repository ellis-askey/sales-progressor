/**
 * @jest-environment node
 *
 * The secure human-approval web flow for MCP significant actions (email + milestone).
 * Exercises the confirm-page handlers + the MCP tools directly against the dev DB,
 * covering the founder's security matrix: GET is read-only (open/prefetch never
 * mutates), approval requires an authenticated session + CSRF (not the bearer token or
 * link possession), a different user/agency can't approve, tampered CSRF is refused,
 * reject + expire are honoured, execution is single-use, and the page shows EXACTLY the
 * bound action that executes. Booted via `npm run mcp:confirm-jest`.
 */

import { prisma } from "@/lib/prisma"; // dev DB superuser — stands in for authDb (a non-tsp_mcp role)
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { initializeMilestoneCompletions } from "@/lib/services/milestones";
import { csrf, handleConfirmGet, handleConfirmLogin, handleConfirmDecide } from "@/lib/mcp/http/confirm-page";
import { registerCanonicalCommsTools } from "@/lib/mcp/comms-tools-canonical";
import { registerCanonicalWriteTools } from "@/lib/mcp/write-tools-canonical";
import { FIC, DEV_PASSWORD } from "@/lib/mcp/db/seed-canonical";
import type { AccessScope } from "@/lib/security/access-scope";

const SALE = "fic-sale-appr";
const ROUND = "fic-round-appr";
const BASE = "http://approval.test";
const scopeA: AccessScope = { kind: "agency", agencyIds: [FIC.agencyA], mcpFile: { id: FIC.userADirector, owners: null } };
const actorA = { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" };

let mcp: McpPrisma;
let buyer: string;
type Handler = (a: Record<string, unknown>) => Promise<{ content: Array<{ type: "text"; text: string }> }>;
const tools = new Map<string, Handler>();
const parse = <T>(r: { content: Array<{ text: string }> }): T => JSON.parse(r.content[1].text) as T;
const noteOf = (r: { content: Array<{ text: string }> }) => r.content.map((c) => c.text).join("\n");

// Minimal express req/res doubles so we can drive the GET/login/decide handlers directly.
interface FakeRes { statusCode: number; headers: Record<string, string>; body: string; status: (c: number) => FakeRes; setHeader: (k: string, v: string) => void; type: () => FakeRes; send: (b: string) => FakeRes; redirect: (u: string) => void }
function res(): FakeRes {
  const r: FakeRes = { statusCode: 200, headers: {}, body: "", status(c) { r.statusCode = c; return r; }, setHeader(k, v) { r.headers[k.toLowerCase()] = v; }, type() { return r; }, send(b) { r.body = b; return r; }, redirect(u) { r.statusCode = 302; r.headers.location = u; } };
  return r;
}
const req = (o: { query?: Record<string, string>; body?: Record<string, string>; cookie?: string }) => ({ query: o.query ?? {}, body: o.body ?? {}, headers: o.cookie ? { cookie: o.cookie } : {} }) as never;
const cookieFrom = (r: FakeRes) => (r.headers["set-cookie"] ?? "").split(";")[0];
const csrfFrom = (r: FakeRes) => r.body.match(/name="csrf" value="([^"]+)"/)?.[1] ?? "";
const statusOf = async (ref: string): Promise<string> => ((await prisma.$queryRawUnsafe(`SELECT status FROM "McpApproval" WHERE id=$1`, ref)) as Array<{ status: string }>)[0]?.status;

let confirmGet: ReturnType<typeof handleConfirmGet>;
let confirmLogin: ReturnType<typeof handleConfirmLogin>;
let confirmDecide: ReturnType<typeof handleConfirmDecide>;

async function newEmailApproval(subject: string, body: string): Promise<{ ref: string; url: string }> {
  const r = await tools.get("preview_email")!({ saleRef: SALE, recipientContactId: buyer, subject, body });
  const p = parse<{ approvalRef: string; approvalUrl: string }>(r);
  return { ref: p.approvalRef, url: p.approvalUrl };
}
// Full web approve: login (session) -> GET review (csrf) -> POST decide.
async function webDecide(ref: string, email: string, decision: "approve" | "reject"): Promise<{ login: FakeRes; review: FakeRes; decide: FakeRes }> {
  const login = res(); await confirmLogin(req({ query: { ref }, body: { email, password: DEV_PASSWORD, totp: "" } }), login as never);
  const cookie = cookieFrom(login);
  const review = res(); await confirmGet(req({ query: { ref }, cookie }), review as never);
  const csrf = csrfFrom(review);
  const decide = res(); await confirmDecide(req({ body: { ref, csrf, decision }, cookie }), decide as never);
  return { login, review, decide };
}

beforeAll(async () => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Run via `npm run mcp:confirm-jest`.");
  mcp = new McpPrisma(process.env.MCP_DEV_MCP_URL);
  await prisma.propertyTransaction.upsert({ where: { id: SALE }, update: {}, create: { id: SALE, propertyAddress: "2 Approval Avenue, Alderford", agencyId: FIC.agencyA, assignedUserId: FIC.userTspProgressor, serviceType: "outsourced", status: "active", isDemo: false, tenure: "freehold", purchaseType: "mortgage" } });
  await prisma.buyerRound.upsert({ where: { id: ROUND }, update: {}, create: { id: ROUND, transactionId: SALE, roundNumber: 1 } });
  await prisma.propertyTransaction.update({ where: { id: SALE }, data: { activeBuyerRoundId: ROUND } });
  buyer = (await prisma.contact.upsert({ where: { portalToken: "tok-appr-b" }, update: {}, create: { propertyTransactionId: SALE, name: "Alex Approver", roleType: "purchaser", email: "appr-b@fic.example", portalToken: "tok-appr-b", portalEligible: true, buyerRoundId: ROUND } })).id;
  await initializeMilestoneCompletions(SALE, "freehold", "mortgage", FIC.userADirector, ROUND);
  registerCanonicalCommsTools({ registerTool: (n: string, _c: unknown, h: Handler) => tools.set(n, h) } as never, scopeA, actorA, mcp, BASE);
  registerCanonicalWriteTools({ registerTool: (n: string, _c: unknown, h: Handler) => tools.set(n, h) } as never, scopeA, actorA, mcp, BASE);
  confirmGet = handleConfirmGet(prisma); confirmLogin = handleConfirmLogin(prisma); confirmDecide = handleConfirmDecide(prisma);
}, 120000);

afterAll(async () => { await mcp?.end(); await prisma.$disconnect(); });

it("preview_email returns a clickable approval URL built from PUBLIC_BASE_URL (not localhost)", async () => {
  const { url } = await newEmailApproval("Hello", "Body");
  expect(url.startsWith(`${BASE}/confirm-action?ref=`)).toBe(true);
  expect(url).not.toMatch(/localhost/);
});

it("GET is READ-ONLY: opening/prefetching the link (no session) shows sign-in and never changes approval state", async () => {
  const { ref } = await newEmailApproval("Read only", "Body");
  const r1 = res(); await confirmGet(req({ query: { ref } }), r1 as never);
  expect(r1.body).toMatch(/Sign in/i);
  const r2 = res(); await confirmGet(req({ query: { ref } }), r2 as never); // prefetch again
  expect(await statusOf(ref)).toBe("proposed"); // unchanged by two GETs
});

it("approval requires an authenticated session + CSRF: a POST with neither is refused, state unchanged", async () => {
  const { ref } = await newEmailApproval("Needs auth", "Body");
  const noSession = res(); await confirmDecide(req({ body: { ref, csrf: "x", decision: "approve" } }), noSession as never);
  expect(noSession.statusCode).toBe(401);
  // Authenticated but tampered CSRF -> 403.
  const login = res(); await confirmLogin(req({ query: { ref }, body: { email: FIC.emailADirector, password: DEV_PASSWORD } }), login as never);
  const bad = res(); await confirmDecide(req({ body: { ref, csrf: "tampered", decision: "approve" }, cookie: cookieFrom(login) }), bad as never);
  expect(bad.statusCode).toBe(403);
  expect(await statusOf(ref)).toBe("proposed");
});

it("a different user cannot approve another user's action (bound-actor), state unchanged", async () => {
  const { ref } = await newEmailApproval("Wrong user", "Body");
  const { review, login } = await webDecide(ref, FIC.emailBDirector, "approve");
  expect(review.body).not.toContain("Wrong user");
  expect(csrfFrom(review)).toBeFalsy();
  // Even with a valid token for the wrong session the account check must refuse.
  const decide = res();
  await confirmDecide(req({ body: { ref, csrf: csrf(FIC.userBDirector, ref), decision: "approve" },
    cookie: cookieFrom(login) }), decide as never);
  expect(decide.statusCode).toBe(403);
  expect(decide.body).toContain("This request was made for a different account.");
  expect(await statusOf(ref)).toBe("proposed");
});

it("the review page shows EXACTLY the bound action, and a human approve → send executes once (single-use)", async () => {
  const subject = "Mortgage valuation booked — 2 Approval Avenue";
  const { ref } = await newEmailApproval(subject, "Your lender's valuation is arranged.");
  const login = res(); await confirmLogin(req({ query: { ref }, body: { email: FIC.emailADirector, password: DEV_PASSWORD } }), login as never);
  const review = res(); await confirmGet(req({ query: { ref }, cookie: cookieFrom(login) }), review as never);
  expect(review.body).toContain(subject); // displayed == bound
  expect(review.body).toContain("appr-b@fic.example"); // exact recipient address shown
  const decide = res(); await confirmDecide(req({ body: { ref, csrf: csrfFrom(review), decision: "approve" }, cookie: cookieFrom(login) }), decide as never);
  expect(decide.body).toMatch(/Approved/i);
  expect(await statusOf(ref)).toBe("approved");
  // Now Claude can execute — once.
  const sent = parse<{ queueId: string | null }>(await tools.get("send_email")!({ saleRef: SALE, recipientContactId: buyer, subject, body: "Your lender's valuation is arranged.", approvalRef: ref }));
  expect(sent.queueId).toBeTruthy();
  expect(await statusOf(ref)).toBe("executed");
  const replay = noteOf(await tools.get("send_email")!({ saleRef: SALE, recipientContactId: buyer, subject, body: "Your lender's valuation is arranged.", approvalRef: ref }));
  expect(replay).toMatch(/not sent|already used|replay/i); // single-use
});

it("rejection is honoured: a rejected approval cannot execute", async () => {
  const { ref } = await newEmailApproval("To be rejected", "Body");
  const { decide } = await webDecide(ref, FIC.emailADirector, "reject");
  expect(decide.body).toMatch(/Rejected/i);
  expect(await statusOf(ref)).toBe("rejected");
  const r = noteOf(await tools.get("send_email")!({ saleRef: SALE, recipientContactId: buyer, subject: "To be rejected", body: "Body", approvalRef: ref }));
  expect(r).toMatch(/not sent|rejected/i);
});

it("an expired pending approval cannot be approved or executed", async () => {
  const { ref } = await newEmailApproval("Will expire", "Body");
  await prisma.$queryRawUnsafe(`UPDATE "McpApproval" SET expires_at = now() - interval '1 minute' WHERE id=$1`, ref);
  const getR = res(); await confirmGet(req({ query: { ref } }), getR as never);
  expect(getR.body).toMatch(/expired/i); // GET shows expired (still read-only)
  const r = noteOf(await tools.get("send_email")!({ saleRef: SALE, recipientContactId: buyer, subject: "Will expire", body: "Body", approvalRef: ref }));
  expect(r).toMatch(/not sent|awaiting|expired/i);
});

it("check_approval_status reports the lifecycle without executing", async () => {
  const { ref } = await newEmailApproval("Status check", "Body");
  expect(parse<{ status: string }>(await tools.get("check_approval_status")!({ approvalRef: ref })).status).toBe("pending");
  await webDecide(ref, FIC.emailADirector, "approve");
  expect(parse<{ status: string }>(await tools.get("check_approval_status")!({ approvalRef: ref })).status).toBe("approved");
  expect(await statusOf(ref)).toBe("approved"); // status check did NOT execute it
});

it("milestone approval works through the same secure flow", async () => {
  const prev = parse<{ approvalRef: string; approvalUrl: string; confirmable: boolean }>(await tools.get("preview_milestone_confirmation")!({ saleRef: SALE, milestoneCode: "VM1" }));
  expect(prev.confirmable).toBe(true);
  expect(prev.approvalUrl.startsWith(`${BASE}/confirm-action?ref=`)).toBe(true);
  const login = res(); await confirmLogin(req({ query: { ref: prev.approvalRef }, body: { email: FIC.emailADirector, password: DEV_PASSWORD } }), login as never);
  const review = res(); await confirmGet(req({ query: { ref: prev.approvalRef }, cookie: cookieFrom(login) }), review as never);
  expect(review.body).toMatch(/Instruct your solicitor|VM1/); // the bound milestone is shown
  const decide = res(); await confirmDecide(req({ body: { ref: prev.approvalRef, csrf: csrfFrom(review), decision: "approve" }, cookie: cookieFrom(login) }), decide as never);
  expect(decide.body).toMatch(/Approved/i);
  const ok = parse<{ executed: boolean }>(await tools.get("confirm_milestone")!({ saleRef: SALE, milestoneCode: "VM1", approvalRef: prev.approvalRef }));
  expect(ok.executed).toBe(true);
}, 60000);
