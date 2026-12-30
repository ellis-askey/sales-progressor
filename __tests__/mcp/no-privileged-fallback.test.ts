// __tests__/mcp/no-privileged-fallback.test.ts
//
// I-1 guard: the MCP layer must use the restricted tsp_mcp client ONLY and can never
// silently fall back to the privileged app client (@/lib/prisma) or the Command
// Centre client (@/lib/command/prisma). Enforced statically (no MCP file imports
// either) + a runtime check that a canonical read FAILS rather than falling back.

jest.mock("@/lib/agent-session", () => ({
  hasAdminPowers: (s: { user: { role: string } }) => s.user.role === "admin" || s.user.role === "superadmin",
  hasSuperAdminPowers: (s: { user: { role: string } }) => s.user.role === "superadmin",
}));

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const MCP_DIR = join(process.cwd(), "lib", "mcp");

function mcpSourceFiles(): string[] {
  return (readdirSync(MCP_DIR, { recursive: true }) as string[])
    .filter((p) => p.endsWith(".ts"))
    .map((p) => join(MCP_DIR, p));
}

// APPROVED, narrowly-scoped canonical-service boundary (NOT a silent fallback): the chain controlled-
// reapplication + chain-intel path runs on the app client because the chain DECISION tables
// (EvidencePositionDecision chain-target / ChainNodeStepMark / ChainLinkEntry) and the chain-link SHARED
// reads are deliberately NOT granted to the restricted tsp_mcp role. Every such use is app-layer-gated
// (resolveChainNodeEditScope / canEditNodeIntel + sideKey) and, for writes, re-checks the EXACT approval
// binding inside the same transaction (consumeApprovalOnTx) — documented in lib/mcp/actions/persistence.ts
// and the chain-tools comments. This allowlist covers ONLY @/lib/prisma for these three files; commandDb
// stays forbidden everywhere, and a tripwire below ensures the list can't quietly grow or go stale.
const APPROVED_APP_CLIENT_BOUNDARY = [
  join(MCP_DIR, "chain-tools-canonical.ts"),
  join(MCP_DIR, "repo", "canonical-correspondence-action.ts"),
  join(MCP_DIR, "repo", "canonical-pipeline.ts"),
];
const importsAppClient = (src: string) => /(?:from\s+|(?:import|require)\s*\(\s*)["']@\/lib\/prisma["']/.test(src);
const importsCommandDb = (src: string) => /(?:from\s+|(?:import|require)\s*\(\s*)["']@\/lib\/command\/prisma["']/.test(src);

describe("MCP layer cannot reach a privileged DB connection", () => {
  it("no lib/mcp file imports a privileged client, except the approved chain-boundary files (app client only)", () => {
    // commandDb is forbidden in EVERY MCP file, with no exceptions.
    const commandOffenders = mcpSourceFiles().filter((f) => importsCommandDb(readFileSync(f, "utf8")));
    expect(commandOffenders).toEqual([]);
    // The app client is forbidden except in the three documented chain-boundary files.
    const appOffenders = mcpSourceFiles().filter((f) => importsAppClient(readFileSync(f, "utf8")) && !APPROVED_APP_CLIENT_BOUNDARY.includes(f));
    expect(appOffenders).toEqual([]);
    // Tripwire: every allowlisted file must STILL be a genuine app-client-using chain-boundary file — so a
    // file that no longer needs the app client gets removed from the allowlist, and the list can't rot.
    const stillUsingAppClient = APPROVED_APP_CLIENT_BOUNDARY.filter((f) => importsAppClient(readFileSync(f, "utf8")));
    expect(stillUsingAppClient.sort()).toEqual([...APPROVED_APP_CLIENT_BOUNDARY].sort());
  });

  it("the restricted client constructs its OWN PrismaClient from a passed url (not the app singleton)", () => {
    const src = readFileSync(join(MCP_DIR, "db", "canonical-client.ts"), "utf8");
    expect(src).toMatch(/new PrismaClient\(\{\s*datasources/);
    expect(src).not.toMatch(/from\s+["']@\/lib\/prisma["']/); // imports, not the prose in the header comment
  });

  it("a canonical read FAILS (never falls back) when the restricted DB is unavailable", async () => {
    const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
    const { CanonicalSaleReader } = await import("@/lib/mcp/repo/sale-reader");
    const reader = new CanonicalSaleReader(
      new McpPrisma("postgresql://nobody:nobody@127.0.0.1:1/nodb"),
      { kind: "agency", agencyIds: ["whatever"] },
    );
    await expect(reader.listSales()).rejects.toBeDefined(); // errors out; does not return synthetic data
  }, 30000);
});
