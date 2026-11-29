// scripts/mcp-mint.ts
//
// Prints synthetic MCP credentials for the Connected-Intelligence foundation.
// Local-only, no real data. Paste one into Claude Desktop's connector `env`
// (MCP_SYNTHETIC_TOKEN) to connect as that synthetic identity and watch agency
// isolation in action. Run: npm run mcp:mint
//
// SCRIPTS_REGISTRY: ongoing dev tooling for the MCP synthetic foundation
// (package P-D). Delete when the OAuth gateway (pilot package) replaces synthetic
// tokens. Author: Connected Intelligence. Date: 2026-11-28.

import { mintSyntheticToken } from "@/lib/mcp/auth";
import { SYNTHETIC_USERS } from "@/lib/mcp/synthetic/fixtures";

const ORDER = ["user-a-director", "user-b-director", "user-tsp-prog"] as const;

process.stdout.write("Synthetic MCP tokens (LOCAL-ONLY, no real client data):\n\n");
for (const key of ORDER) {
  const u = SYNTHETIC_USERS[key];
  const token = mintSyntheticToken({ ...u });
  process.stdout.write(`# ${u.name} — role=${u.role} agency=${u.agencyId || "(TSP internal progressor)"}\n`);
  process.stdout.write(`${token}\n\n`);
}
process.stdout.write(
  "Each sees ONLY its own files: Agency A → SALE-A1 + SALE-A2; Agency B → SALE-B1; TSP progressor → SALE-A1 (assigned).\n",
);
