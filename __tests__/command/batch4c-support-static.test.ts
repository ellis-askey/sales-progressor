/**
 * Business OS Batch 4C — Support messenger (M1): DB-free source guards.
 *
 * Proves the structural security and isolation properties straight from the
 * committed source (no database): the service refuses cross-tenant access,
 * the customer actions derive the org from the SESSION (never client input)
 * and block viewers, both nav entries exist, and the support surface imports
 * NOTHING from the transaction-messaging system (doc 07 §1 — a parallel pair,
 * not forced reuse).
 */
import * as fs from "fs";
import * as path from "path";

const ROOT = path.join(__dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

const SERVICE = read("lib/services/support/service.ts");
const ACTIONS = read("app/actions/support.ts");
const ADMIN_ACTIONS = read("app/actions/support-admin.ts");
const AGENT_PAGE = read("app/agent/support/page.tsx");
const CC_NAV = read("components/command/workspace-nav.ts");
const AGENT_SHELL = read("components/layout/AgentShell.tsx");

describe("service refuses cross-tenant access", () => {
  it("membership check compares the conversation org to the ACTOR's org", () => {
    // actorOwnsConversation: superadmin passes; otherwise the conversation's
    // agencyId/businessId must equal the actor's.
    expect(SERVICE).toMatch(/if \(actor\.isSuperadmin\) return true;/);
    expect(SERVICE).toMatch(/convo\.agencyId === actor\.agencyId/);
    expect(SERVICE).toMatch(/convo\.businessId === actor\.businessId/);
    expect(SERVICE).toMatch(/return false;/);
  });

  it("every read/write path gates on ownership or the org filter", () => {
    // getConversation + sendMessage + markRead all go through the membership check.
    expect(SERVICE.match(/actorOwnsConversation\(/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
    // Lists use the customer org filter (fail-closed: no org → throw).
    expect(SERVICE).toMatch(/function customerOrgWhere/);
    expect(SERVICE).toMatch(/throw new Error\("Support access requires an agency or progression-business membership"\)/);
  });

  it("startConversation takes the org from the actor, never from input", () => {
    const start = SERVICE.slice(SERVICE.indexOf("export async function startConversation"));
    const fnBody = start.slice(0, start.indexOf("export async function sendMessage"));
    expect(fnBody).toMatch(/actor\.agencyId/);
    expect(fnBody).toMatch(/actor\.businessId/);
    // No org identifiers in the input contract.
    expect(fnBody).not.toMatch(/input\.agencyId/);
    expect(fnBody).not.toMatch(/input\.businessId/);
  });

  it("resolve/reopen are TSP-only", () => {
    expect(SERVICE).toMatch(/if \(!actor\.isSuperadmin\) throw new Error\("Only TSP can resolve a conversation"\)/);
    expect(SERVICE).toMatch(/if \(!actor\.isSuperadmin\) throw new Error\("Only TSP can reopen a conversation"\)/);
  });

  it("the service has no auth imports — callers pass the session-derived actor", () => {
    expect(SERVICE).not.toMatch(/next-auth/);
    expect(SERVICE).not.toMatch(/@\/lib\/session/);
    expect(SERVICE).not.toMatch(/@\/lib\/auth/);
  });
});

describe("customer actions: session-derived org + viewer block", () => {
  it("uses requireSession + forbidViewer", () => {
    expect(ACTIONS).toMatch(/import \{ requireSession, forbidViewer \} from "@\/lib\/session"/);
    expect(ACTIONS).toMatch(/forbidViewer\(session\)/);
  });

  it("builds the actor from the session only", () => {
    expect(ACTIONS).toMatch(/agencyId: session\.user\.agencyId \|\| null/);
    expect(ACTIONS).toMatch(/businessId: session\.user\.progressionBusinessId \|\| null/);
    // Rejects both-null unless superadmin.
    expect(ACTIONS).toMatch(/!actor\.agencyId && !actor\.businessId && !actor\.isSuperadmin/);
    // No action accepts an org id from the client.
    expect(ACTIONS).not.toMatch(/input\.agencyId/);
    expect(ACTIONS).not.toMatch(/input\.businessId/);
  });

  it("admin actions are superadmin-gated and audit resolve/reopen", () => {
    expect(ADMIN_ACTIONS).toMatch(/hasSuperAdminPowers\(session\)\) redirect\(/);
    expect(ADMIN_ACTIONS).toMatch(/recordAdminActionSafe/);
    expect(ADMIN_ACTIONS).toMatch(/support_conversation_resolve/);
    expect(ADMIN_ACTIONS).toMatch(/support_conversation_reopen/);
  });
});

describe("navigation entries", () => {
  it("CC Customers section has the Support workspace item", () => {
    expect(CC_NAV).toMatch(/\{ href: "\/command\/support", label: "Support", Icon: LifeBuoy \}/);
  });

  it("agent shell has the Message us entry pointing at /agent/support", () => {
    expect(AGENT_SHELL).toMatch(/href: "\/agent\/support", label: "Message us"/);
  });
});

describe("no imports from transaction messaging (parallel system, not reuse)", () => {
  const FORBIDDEN = [/lib\/services\/messaging/, /lib\/agency-features\/messages/];

  function allFilesUnder(relDir: string): string[] {
    const abs = path.join(ROOT, relDir);
    if (!fs.existsSync(abs)) return [];
    const out: string[] = [];
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      const rel = path.join(relDir, entry.name);
      if (entry.isDirectory()) out.push(...allFilesUnder(rel));
      else if (/\.(ts|tsx)$/.test(entry.name)) out.push(rel);
    }
    return out;
  }

  const surfaces = [
    ...allFilesUnder("lib/services/support"),
    ...allFilesUnder("app/agent/support"),
    ...allFilesUnder("components/support"),
    ...allFilesUnder("components/command/support"),
    "app/actions/support.ts",
    "app/actions/support-admin.ts",
  ];

  it("covers the expected files", () => {
    expect(surfaces.length).toBeGreaterThanOrEqual(6);
  });

  it.each(surfaces)("%s imports no transaction-messaging module", (rel) => {
    const src = read(rel);
    for (const pattern of FORBIDDEN) expect(src).not.toMatch(pattern);
  });

  it("the support service touches only Support tables (never the transaction Conversation)", () => {
    expect(SERVICE).not.toMatch(/prisma\.conversation\b/);
    expect(SERVICE).not.toMatch(/prisma\.message\b/);
  });
});
