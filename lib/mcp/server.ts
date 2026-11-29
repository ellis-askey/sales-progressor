// lib/mcp/server.ts
//
// Connected Intelligence — MCP synthetic foundation (package P-D).
// A minimal, provider-independent MCP server over stdio that exposes read-only
// property tools against SYNTHETIC data, with agency isolation enforced by the
// REAL access-scope functions. It has no database client path and refuses to
// run against real credentials or in production.
//
// Transport: stdio (the standard local MCP transport) — provider-independent;
// any MCP client (Claude Desktop, a scripted client, a future ChatGPT desktop)
// can launch it. The remote OAuth gateway is a later package (ADR-001/002);
// this proves the token → scope → tool → result path end to end.
//
// Run:  npm run mcp:synthetic      (see package.json; sets a dummy DB url + a token)
// Mint: npm run mcp:mint           (prints synthetic tokens for the two agencies)
//
// ALL diagnostics go to stderr — stdout is the JSON-RPC channel for stdio.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { verifySyntheticToken } from "@/lib/mcp/auth";
import { resolveScope } from "@/lib/mcp/scope";
import { registerReadTools } from "@/lib/mcp/tools";
import { registerWriteTools } from "@/lib/mcp/write-tools";
import { registerCommsTools } from "@/lib/mcp/comms-tools";
import { allSyntheticSales } from "@/lib/mcp/synthetic/fixtures";
import { SERVER_INSTRUCTIONS } from "@/lib/mcp/server-instructions";

function die(message: string): never {
  process.stderr.write(`[mcp-synthetic] REFUSING TO START: ${message}\n`);
  process.exit(1);
}

function guardEnvironment(): void {
  // MCP is disabled in production.
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    die("MCP is disabled in production (NODE_ENV=production / VERCEL set).");
  }
  // Hard guard: never run the synthetic server with real database credentials.
  // This server never queries a DB, but refusing a real DATABASE_URL guarantees
  // it can't be pointed at staging/production data by accident.
  const dbUrl = process.env.DATABASE_URL ?? "";
  if (/supabase|pooler\.supabase|\bprisma:\/\//i.test(dbUrl)) {
    die("A real-looking DATABASE_URL is set. The synthetic server must only run with a dummy DB url.");
  }
}

async function main(): Promise<void> {
  guardEnvironment();

  // Fail-closed authentication: no valid credential → no server.
  let principal;
  let scope;
  let who: string;
  try {
    principal = verifySyntheticToken(process.env.MCP_SYNTHETIC_TOKEN);
    scope = resolveScope(principal);
    who = `${principal.name} <${principal.email}> role=${principal.role} agency=${principal.agencyId || "(internal)"} scope=${scope.kind}`;
  } catch (err) {
    die(`authentication failed — ${(err as Error).message}. Set MCP_SYNTHETIC_TOKEN to a token from 'npm run mcp:mint'.`);
  }

  process.stderr.write(`[mcp-synthetic] authenticated: ${who}\n`);

  const actor = { userId: principal.userId, agency: principal.agencyId || "(TSP internal)", scopeKind: scope.kind };
  const server = new McpServer({ name: "tsp-connected-intelligence-synthetic", version: "0.1.0" }, { instructions: SERVER_INSTRUCTIONS });
  registerReadTools(server, scope, allSyntheticSales(), actor);
  registerWriteTools(server, scope, allSyntheticSales(), actor);
  registerCommsTools(server, scope, allSyntheticSales(), actor);

  await server.connect(new StdioServerTransport());
  process.stderr.write("[mcp-synthetic] ready on stdio.\n");
}

main().catch((err) => {
  process.stderr.write(`[mcp-synthetic] fatal: ${(err as Error).stack ?? err}\n`);
  process.exit(1);
});
