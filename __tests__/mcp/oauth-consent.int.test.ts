/** @jest-environment node */
import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";
import { GET, POST } from "@/app/api/mcp/oauth/authorize/route";
import { handleRegister } from "@/lib/mcp/oauth/flow";
import { connectionReviewPage } from "@/lib/mcp/http/approval-shell";
import { invalidateMcpControlsCache } from "@/lib/services/mcp-controls";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));

const base = "https://consent.example.invalid";
const endpoint = base + "/api/mcp/oauth/authorize";
const destination = "https://assistant.example.invalid/cb";
let clientId: string;
let agencyId: string;
let actor: string;
let colleague: string;
const signIn = (id: string, role = "director") => (getServerSession as jest.Mock).mockResolvedValue({
  user: { id, name: "Synthetic", email: "account@example.invalid", role, agencyId },
});
beforeAll(async () => {
  if (!process.env.MCP_DEV_APP_URL) throw new Error("Run via mcp:confirm-jest");
  process.env.MCP_PUBLIC_BASE_URL = base;
  invalidateMcpControlsCache();
  const agency = await prisma.agency.create({ data: { name: "Consent agency", mcpEnabled: true } });
  agencyId = agency.id;
  const create = (name: string) => prisma.user.create({ data: {
    name, email: name + "@consent.example.invalid", agencyId, role: "director", mcpEnabled: true,
  } });
  actor = (await create("One")).id;
  colleague = (await create("Two")).id;
  clientId = (await handleRegister(prisma, { redirect_uris: [destination] })).client_id;
});
beforeEach(() => signIn(actor));
afterAll(async () => { await prisma.$disconnect(); });

function start(scope = "sales:read") {
  const query = new URLSearchParams({ client_id: clientId, redirect_uri: destination, response_type: "code",
    state: "test-state", code_challenge: "a".repeat(43), code_challenge_method: "S256", scope });
  return GET(new NextRequest(endpoint + "?" + query));
}
async function parked(scope?: string) {
  const response = await start(scope);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("referrer-policy")).toBe("strict-origin");
  const html = await response.text();
  expect(html).toContain(new URL(destination).origin);
  const grant = html.match(/name="grant" value="([^"]+)"/)![1];
  const csrf = html.match(/name="csrf" value="([^"]+)"/)![1];
  expect(await prisma.mcpOAuthGrant.findUnique({ where: { id: grant } })).toMatchObject({ status: "pending", codeHash: null });
  return { html, grant, csrf };
}
function decide({ grant, csrf }: { grant: string; csrf: string }, decision = "allow", origin = base, options: string[] = []) {
  const form = new URLSearchParams({ grant, csrf, decision });
  for (const key of options) form.append("option", key);
  return POST(new NextRequest(endpoint, { method: "POST", headers: { origin },
    body: form }));
}

it("requires an explicit choice and issues a code only once", async () => {
  const request = await parked("sales:read sales:write");
  expect(request.html).toContain("read and change sales");
  const responses = await Promise.all([decide(request), decide(request)]);
  const approved = responses.filter(r => r.status === 303);
  expect(approved).toHaveLength(1);
  const url = new URL(approved[0].headers.get("location")!);
  expect(url.origin + url.pathname).toBe(destination);
  expect(url.searchParams.has("code")).toBe(true);
  expect(url.searchParams.get("state")).toBe("test-state");
});
const full = "sales:read sales:write personal:settings business:admin support:messages";
it.each([[], ["personal:settings"], ["business:admin"], ["support:messages"], full.split(" ").slice(2)].map(options => ({ options })))(
  "grants only the explicit choices $options", async ({ options }) => {
    const request = await parked(full);
    expect(request.html.match(/type="checkbox"/g)).toHaveLength(3);
    expect(request.html).not.toContain(" checked");
    expect(request.html).toContain("For your own Needs filing list, share email subjects, names, dates and suggested sales.");
    expect(request.html).toContain("Filing or dismissing mail needs a separate approval in TSP.");
    expect(request.html).toContain("reminders, welcome call script, Hub weather postcode, sending addresses and personal and shared email templates");
    expect(request.html).toContain("Your own New sale drafts include property and contact details. Sharing a memorandum needs permission to make changes and your separate approval each time. Your personal to-dos include notes and progress.");
    expect(request.html).toContain("Also share progressor names and your general task requests, notes and updates. Sending a request or reminder needs permission to make changes and your approval in TSP.");
    expect(request.html).toContain("Share setup progress, inbox addresses, sync status and whether your chase writing style has been learned.");
    expect(request.html).toContain("team welcome call script, preferred partners, referral fees, private firm notes and incoming business requests");
    expect(request.html).toContain("Owners also share client agencies, contacts, rates, sending addresses, invoice totals, status and schedules.");
    expect(request.html).toContain("Owners can check outgoing requests. Owners also share client signature text and sign-offs. Test emails go to the owner only. Incoming agency introductions can include a message. A decision can email the requesting director. Creating an agency can email a director a setup link. Each change needs separate approval.");
    expect(request.html).toContain("Extra seats can affect the bill from the moment of invitation.");
    expect(request.html).toContain("Directors share removed team members, negotiator contact details and whether a photo is set.");
    expect(request.html).toContain("They can review edits, photo resets, removal and reinstatement. Reinstatement restores file access.");
    expect(request.html).toContain("Owners can also review invoice layout and timing. Turning on a schedule can email clients regularly.");
    expect(request.html).toContain("Directors can also share billing totals, pending credits and terms status.");
    expect(request.html).toContain("Agencies can also share CRM requests.");
    expect(request.html).toContain("You can also approve a guide rating or send text feedback with your account details to TSP.");
    expect(request.html).toContain("Share attachment names and sizes. Sharing one file also needs permission to make changes and separate approval in TSP each time.");
    expect((await decide(request, "allow", base, options)).status).toBe(303);
    const grant = await prisma.mcpOAuthGrant.findUniqueOrThrow({ where: { id: request.grant } });
    expect(grant.scopes).toEqual(["sales:read", "sales:write", ...options]);
    expect(grant.accountBinding).toEqual(options.length ? JSON.stringify(["agency", agencyId, "director", "24:team"]) : null);
  });
it("rejects additional, repeated, unavailable and changed-role options", async () => {
  const request = await parked("sales:read personal:settings");
  for (const options of [["support:messages"], ["sales:write"], ["personal:settings", "personal:settings"]]) {
    expect((await decide(request, "allow", base, options)).status).toBe(400);
  }
  await prisma.user.update({ where: { id: actor }, data: { role: "negotiator", canViewAllFiles: true } });
  try {
    signIn(actor, "negotiator");
    expect((await decide(request)).status).toBe(403);
    const limited = await parked(full);
    expect(limited.html).not.toContain("business:admin");
    expect((await decide(limited, "allow", base, ["business:admin"])).status).toBe(400);
  } finally {
    await prisma.user.update({ where: { id: actor }, data: { role: "director", canViewAllFiles: false } });
  }
});
it("cancellation returns no code and cannot be reversed by resubmission", async () => {
  const request = await parked();
  expect(request.html).toContain("read-only");
  expect(request.html).not.toContain("Approve each change in TSP.");
  const cancelled = await decide(request, "deny");
  expect(cancelled.headers.get("referrer-policy")).toBe("no-referrer");
  const url = new URL(cancelled.headers.get("location")!);
  expect(url.searchParams.get("error")).toBe("access_denied");
  expect(url.searchParams.has("code")).toBe(false);
  expect((await decide(request)).status).toBe(400);
});
it("binds the decision to the origin, form, account and still enabled role", async () => {
  const request = await parked();
  expect((await decide(request, "allow", "https://other.example.invalid")).status).toBe(403);
  expect((await decide(request, "allow", "null")).status).toBe(403);
  expect((await decide({ ...request, csrf: "bad" })).status).toBe(403);
  signIn(colleague);
  expect((await decide(request)).status).toBe(403);
  await prisma.user.update({ where: { id: actor }, data: { role: "viewer" } });
  try {
    signIn(actor, "viewer");
    expect((await start()).status).toBe(403);
    expect((await decide(request)).status).toBe(403);
  } finally {
    await prisma.user.update({ where: { id: actor }, data: { role: "director" } });
  }
});
it("refuses unknown scopes and keeps the Canonical specimen inert", async () => {
  expect((await start("sales:admin")).status).toBe(400);
  const preview = connectionReviewPage({ name: "<script>", destination, write: true, staging: true });
  expect(preview).not.toMatch(/<form|<script|name="grant"/);
  expect(preview).toContain("&lt;script&gt;");
});
