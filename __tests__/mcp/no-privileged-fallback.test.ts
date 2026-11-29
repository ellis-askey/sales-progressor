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

describe("MCP layer cannot reach a privileged DB connection", () => {
  it("no lib/mcp file imports the privileged app client or commandDb", () => {
    const offenders = mcpSourceFiles().filter((f) => {
      const src = readFileSync(f, "utf8");
      return /from\s+["']@\/lib\/prisma["']/.test(src) || /from\s+["']@\/lib\/command\/prisma["']/.test(src);
    });
    expect(offenders).toEqual([]);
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
