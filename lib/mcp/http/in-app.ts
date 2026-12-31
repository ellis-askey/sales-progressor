// lib/mcp/http/in-app.ts
//
// In-app MCP serving helpers (Phase 2/3): build the MCP server for an authenticated
// request and drive the Web-standard Streamable-HTTP transport (native to Next route
// handlers). Identity/scope are re-resolved per request via the REALM adapter (routing by
// the token's realm — realm confusion is structurally impossible), and the CONNECTION
// (grant) must still be active (connection-specific revocation). No synthetic fallback.

import { ProfessionalMcpServer } from "@/lib/mcp/http/professional-server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { getRealmAdapter } from "@/lib/mcp/oauth/realm";
import { registerReadTools } from "@/lib/mcp/tools";
import { registerCanonicalPipelineTool } from "@/lib/mcp/repo/canonical-pipeline";
import { registerCanonicalAttentionTools } from "@/lib/mcp/repo/canonical-attention";
import { registerGuidanceTools } from "@/lib/mcp/guidance-tools-canonical";
import { registerHistoryTools } from "@/lib/mcp/history-tools-canonical";
import { registerReplacementTools } from "@/lib/mcp/replacement-tools-canonical";
import { registerStickyTools } from "@/lib/mcp/sticky-tools-canonical";
import { registerCareTools } from "@/lib/mcp/care-tools-canonical";
import { registerAccountTools } from "@/lib/mcp/account-tools-canonical";
import { registerPendingMailTools } from "@/lib/mcp/pending-mail-tools-canonical";
import { registerHandoverTools } from "@/lib/mcp/handover-tools-canonical";
import { registerDocumentTools } from "@/lib/mcp/document-tools-canonical";
import { registerCanonicalClientTools } from "@/lib/mcp/repo/canonical-client";
import { registerCanonicalBusinessTools } from "@/lib/mcp/repo/canonical-business";
import { registerCanonicalChaseTools } from "@/lib/mcp/repo/canonical-chase";
import { registerCanonicalEnquiryTools } from "@/lib/mcp/repo/canonical-enquiry";
import { registerCanonicalCheckpointTools } from "@/lib/mcp/repo/canonical-checkpoint";
import { registerCanonicalContactTools } from "@/lib/mcp/repo/canonical-contact";
import { registerCanonicalProfessionalTools } from "@/lib/mcp/repo/canonical-professional";
import { registerCanonicalInviteTools } from "@/lib/mcp/repo/canonical-invite";
import { registerCanonicalFileAssignTools } from "@/lib/mcp/repo/canonical-file-assign";
import { registerCanonicalSaleTools } from "@/lib/mcp/repo/canonical-sale";
import { registerSaleImportTools } from "@/lib/mcp/sale-import-tools-canonical";
import { registerCanonicalSaleEditTools } from "@/lib/mcp/sale-edit-tools-canonical";
import { registerCanonicalMilestoneReverseTools } from "@/lib/mcp/milestone-reverse-tools-canonical";
import { registerCanonicalExchangeTools } from "@/lib/mcp/exchange-tools-canonical";
import { registerCanonicalBookingTools } from "@/lib/mcp/booking-tools-canonical";
import { registerCanonicalStatusTools } from "@/lib/mcp/status-tools-canonical";
import { registerCanonicalWriteTools } from "@/lib/mcp/write-tools-canonical";
import { registerCanonicalCommsTools } from "@/lib/mcp/comms-tools-canonical";
import { registerCanonicalChainTools } from "@/lib/mcp/chain-tools-canonical";
import { registerCanonicalCorrespondenceTools } from "@/lib/mcp/correspondence-tools-canonical";
import { CanonicalSaleReader } from "@/lib/mcp/repo/sale-reader";
import { SERVER_INSTRUCTIONS } from "@/lib/mcp/server-instructions";
// NOTE: this module must NEVER import the privileged app client (@/lib/prisma) — the
// no-privileged-fallback guard enforces that lib/mcp/** only ever touches the restricted
// tsp_mcp client. The OAuth control-plane connection-revocation check (which inherently
// needs the app role, since tsp_mcp is REVOKE'd from those tables) is therefore done by
// the app/ route layer BEFORE calling handleMcpRequest.

export function jsonRpcError(status: number, code: number, message: string, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code, message }, id: null }), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...(headers ?? {}) },
  });
}

// A separate restricted (tsp_mcp) Prisma client, built from MCP_DATABASE_URL. Fail-closed
// if unset. Never falls back to the app client — the MCP data path is RLS-restricted.
let _mcpDb: McpPrisma | null = null;
export function getMcpDb(): McpPrisma {
  const url = process.env.MCP_DATABASE_URL;
  if (!url) throw new Error("MCP_DATABASE_URL is not configured");
  if (!_mcpDb) _mcpDb = new McpPrisma(url);
  return _mcpDb;
}

export async function handleMcpRequest(
  request: Request, authInfo: AuthInfo, baseUrl: string,
  canRelease: (user: { id: string; role: string; agencyId: string | null },
    file: { agentUserId: string | null; assignedUserId: string | null }) => Promise<string | null>,
): Promise<Response> {
  const extra = authInfo.extra as { userId?: string; sessionVersion?: number; realm?: string; grantId?: string } | undefined;
  if (!extra?.userId) return jsonRpcError(401, -32001, "no identity on token");
  // (Connection-specific revocation is checked by the route layer before we get here.)

  const mcpDb = getMcpDb();
  let scope, actor, identity;
  try {
    ({ scope, actor, identity } = await getRealmAdapter(extra.realm ?? "tsp").resolve(mcpDb, extra.userId, extra.sessionVersion));
  } catch (err) {
    return jsonRpcError(403, -32003, err instanceof Error ? err.message : "forbidden");
  }
  // Bind this request to its originating connection (grant), so new approvals carry it and execution is
  // refused from a different / revoked connection. The route layer already verified the grant is active.
  actor = { ...actor, grantId: extra.grantId ?? null };

  const server = new ProfessionalMcpServer({ name: "tsp-connected-intelligence", version: "1.0.0" }, { instructions: SERVER_INSTRUCTIONS }, authInfo.scopes);
  registerReadTools(server, scope, [], actor, new CanonicalSaleReader(mcpDb, scope, actor.userId));
  registerCanonicalPipelineTool(server, scope, actor, mcpDb);
  registerCanonicalAttentionTools(server, scope, actor, mcpDb);
  registerCanonicalClientTools(server, scope, actor, mcpDb);
  const fileContext = {
    mcp: mcpDb, scope, actor, identity, baseUrl,
    canOpen: async (file: { agentUserId: string | null; assignedUserId: string | null }) => !!(await canRelease(identity, file)),
  };
  registerAccountTools(server, { ...fileContext, permissions: authInfo.scopes });
  registerSaleImportTools(server, fileContext);
  registerCareTools(server, fileContext);
  registerStickyTools(server, fileContext);
  registerReplacementTools(server, fileContext);
  registerHistoryTools(server, fileContext);
  registerGuidanceTools(server, fileContext);
  registerPendingMailTools(server, fileContext);
  registerHandoverTools(server, fileContext);
  // Document release requires an active OAuth grant, including after downloading.
  registerDocumentTools(server, scope, actor, mcpDb, baseUrl, async file => {
    if (!extra.userId) throw new Error("Connection unavailable.");
    const fresh = await getRealmAdapter(extra.realm ?? "tsp").resolve(mcpDb, extra.userId, extra.sessionVersion);
    const destination = await canRelease(fresh.identity, file);
    if (!destination) throw new Error("File unavailable.");
    return { scope: fresh.scope, destination };
  });
  registerCanonicalBusinessTools(server, scope, actor, mcpDb);
  registerCanonicalChaseTools(server, scope, actor, mcpDb);
  registerCanonicalEnquiryTools(server, scope, actor, mcpDb, baseUrl, fileContext);
  registerCanonicalCheckpointTools(server, scope, actor, mcpDb, baseUrl);
  registerCanonicalContactTools(server, scope, actor, mcpDb, baseUrl);
  registerCanonicalProfessionalTools(server, scope, actor, mcpDb, baseUrl);
  registerCanonicalInviteTools(server, scope, actor, mcpDb, baseUrl);
  registerCanonicalFileAssignTools(server, scope, actor, mcpDb, baseUrl);
  registerCanonicalSaleTools(server, scope, actor, mcpDb, baseUrl);
  registerCanonicalSaleEditTools(server, scope, actor, mcpDb, baseUrl);
  registerCanonicalMilestoneReverseTools(server, scope, actor, mcpDb, baseUrl); // Phase 4 Batch 4A
  registerCanonicalExchangeTools(server, scope, actor, mcpDb, baseUrl); // Phase 4 Batch 4B
  registerCanonicalBookingTools(server, scope, actor, mcpDb, baseUrl); // Phase 4 Batch 4C
  registerCanonicalStatusTools(server, scope, actor, mcpDb, baseUrl);
  registerCanonicalWriteTools(server, scope, actor, mcpDb, baseUrl);
  registerCanonicalCommsTools(server, scope, actor, mcpDb, baseUrl, authInfo.scopes);
  registerCanonicalChainTools(server, scope, actor, mcpDb, baseUrl);
  registerCanonicalCorrespondenceTools(server, scope, actor, mcpDb);

  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  const response = await transport.handleRequest(request, { authInfo });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

// Public base URL for metadata + audience binding: an explicit config wins (prod), else
// the request origin (local/dev), honouring the forwarded host/proto behind a proxy.
export function baseUrlOf(request: Request): string {
  const configured = process.env.MCP_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_BASE_URL;
  if (configured) return configured.replace(/\/$/, "");
  const h = request.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https");
  if (host) return `${proto}://${host}`;
  return new URL(request.url).origin;
}
