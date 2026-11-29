// lib/mcp/chain-tools-canonical.ts
//
// C1 — MCP tools for the authenticated agency's PRIVATE chain intelligence (read). Reuses the
// canonical chain read + trust gate via lib/mcp/repo/canonical-chain-intel.ts. Human-readable
// throughout: no internal step keys, node ids or milestone codes in the responses. The viewer is
// derived server-side from the authenticated actor; the only tool argument is the sale id.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { mcpChainCheckins, mcpChainAssessment } from "@/lib/mcp/repo/canonical-chain-intel";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}

export function registerCanonicalChainTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma): void {
  const saleRef = { saleRef: z.string().min(1).describe("The sale id (one of your own sales)") };

  server.registerTool(
    "get_chain_checkins",
    {
      title: "Get your private chain check-ins",
      description:
        "Your agency's OWN private chain intelligence for the chain this sale sits in: every neighbour's plain-English direction (top of chain / above our sale / below our sale / bottom of chain), the nine conveyancing steps you've confirmed vs not-yet-confirmed on each, your private chase-log notes, when you last updated vs last chased each neighbour (these are distinct), break-chain intelligence and noted solicitors where you may see them, and which neighbours are ready to exchange. This is YOUR recorded view — never another agency's private records and never their underlying file. An unconfirmed step means you haven't recorded it, NOT that it hasn't happened. Returns not-found if the sale is out of your scope.",
      inputSchema: { ...saleRef },
    },
    async (a) => {
      const res = await mcpChainCheckins(mcp, scope, actor.userId, String(a.saleRef), Date.now());
      if (res === null) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      if (!res.inChain) return out(res.note);
      return out(res.note, res.chain);
    },
  );

  server.registerTool(
    "get_chain_assessment",
    {
      title: "Assess the whole chain",
      description:
        "A chain-wide read from your agency's entitled data: chain size, your position (counting from the bottom), combined chain value, how many links are connected as TSP files, how many neighbours you've recorded ready to exchange, any sale at risk (withdrawn / on hold / fallen through), and the neighbours that need attention (stale or never-checked check-ins, or a conflict between a sale's status and your recorded progress). Readiness and progress reflect what YOU have recorded; a gap means 'not recorded', not 'not done'. Returns not-found if the sale is out of your scope.",
      inputSchema: { ...saleRef },
    },
    async (a) => {
      const res = await mcpChainAssessment(mcp, scope, actor.userId, String(a.saleRef), Date.now());
      if (res === null) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      if (!res.inChain) return out(res.note);
      return out(res.note, res.assessment);
    },
  );
}
