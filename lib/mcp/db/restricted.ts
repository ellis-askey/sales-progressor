import "server-only";
import { McpPrisma } from "@/lib/mcp/db/canonical-client";

// A separate restricted (tsp_mcp) Prisma client, built from MCP_DATABASE_URL. Fail-closed
// if unset. Never falls back to the app client — the MCP data path is RLS-restricted.
let _mcpDb: McpPrisma | null = null;
export function getMcpDb(): McpPrisma {
  const url = process.env.MCP_DATABASE_URL;
  if (!url) throw new Error("MCP_DATABASE_URL is not configured");
  if (!_mcpDb) _mcpDb = new McpPrisma(url);
  return _mcpDb;
}
