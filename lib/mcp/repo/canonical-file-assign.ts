// File delegation uses the signed-in review bridge. Keep the same tool names
// and inputs. Owner and progressor changes have different pools and effects.
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";

export function registerCanonicalFileAssignTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const ctx = { scope, actor, mcp, baseUrl };
  const input = {
    saleRef: z.string().min(1).max(128),
    action: z.enum(["owner", "progressor", "unassign_progressor", "service"]),
    userRef: z.string().min(1).max(128).optional().describe("For owner or progressor only. Choose a person from get_sale_tasks view fileAssignment."),
    destinationRef: z.string().min(1).max(128).optional().describe("For service only. Use the exact selection in get_sale_tasks view serviceOptions."),
    version: z.string().min(1).max(128).optional().describe("For service only. Use the saved version in the same selection."),
  };
  server.registerTool("preview_assign_file", {
    title: "Review who handles a sale",
    description: "Use get_sale_tasks view fileAssignment for an owner, progressor or unassign_progressor. Check the work address in TSP. To change the progression service, use view serviceOptions and pass the exact selection for the chosen company or agency. Check changed file access, fees and chase settings before approval. Individual to-dos are separate.",
    inputSchema: input,
  }, async args => {
    const { reviewFileAssignment } = await import("@/lib/services/mcp-file-assignment");
    return reviewFileAssignment(ctx,args);
  });
  server.registerTool("assign_file", {
    title: "Change who handles a sale",
    description: "Use the exact preview_assign_file choice after the person approves it in TSP. Recheck who now handles the file. Phone alerts depend on notification settings.",
    inputSchema: { ...input, approvalRef: z.string().min(1) },
  }, async ({approvalRef,...args}) => {
    const { reviewFileAssignment } = await import("@/lib/services/mcp-file-assignment");
    return reviewFileAssignment(ctx,args,approvalRef);
  });
}
