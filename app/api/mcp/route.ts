import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyAccessToken } from "@/lib/mcp/oauth/mcp-token";
import { canAgentAccessFile } from "@/lib/security/agent-file-access";
import { permitsRequest } from "@/lib/mcp/oauth/db-store";
import { isMcpSuspended, isMcpEnabledForUser } from "@/lib/services/mcp-controls";
import { handleMcpRequest, baseUrlOf, jsonRpcError } from "@/lib/mcp/http/in-app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The MCP resource endpoint (Streamable HTTP, stateless, JSON responses). Bearer-gated by
// the dedicated MCP token layer; audience-bound to THIS endpoint (RFC 8707). On 401 it
// advertises the protected-resource metadata so clients can discover the auth server.
function unauthorized(base: string, detail: string): Response {
  return jsonRpcError(401, -32001, detail, {
    "WWW-Authenticate": `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"`,
  });
}

export async function POST(req: NextRequest) {
  const base = baseUrlOf(req);
  const m = (req.headers.get("authorization") ?? "").match(/^Bearer (.+)$/i);
  if (!m) return unauthorized(base, "missing bearer token");

  let info;
  try { info = await verifyAccessToken(m[1]); } catch { return unauthorized(base, "invalid or expired token"); }

  // Strict audience binding: the token's resource must be THIS mcp endpoint.
  const expected = `${base}/api/mcp`;
  if (!info.resource || info.resource.href.replace(/\/$/, "") !== expected) {
    return jsonRpcError(403, -32003, "token audience does not match this resource");
  }

  // Global kill switch / emergency suspension (ADR-020/022): a DB-backed flag read per
  // request (fail-closed), so a Command-Centre toggle disables MCP instantly with no deploy.
  if (await isMcpSuspended()) return jsonRpcError(503, -32002, "MCP is currently suspended");

  // Connection-specific revocation: the token's connection (grant) must still be active.
  // Done here (app layer) on the privileged client — the OAuth control-plane tables are
  // deliberately unreadable by the restricted tsp_mcp role used inside handleMcpRequest.
  const extra = info.extra as { grantId?: string; userId?: string; realm?: string; sessionVersion?: number } | undefined;
  const connectionActive = async () => !!extra?.grantId && !!extra.userId && !!extra.realm && extra.sessionVersion != null &&
    permitsRequest(prisma, extra.grantId, {
      clientId: info.clientId, userId: extra.userId, realm: extra.realm, sessionVersion: extra.sessionVersion,
      resource: expected, scopes: info.scopes,
    }).catch(() => false);
  if (!(await connectionActive())) {
    return unauthorized(base, "Reconnect to confirm access for this account");
  }

  // Per-user/agency enablement (ADR-020, default-deny): global AND agency AND user, active.
  if (!extra?.userId || !(await isMcpEnabledForUser(extra.userId))) {
    return jsonRpcError(403, -32003, "MCP is not enabled for this account");
  }

  return handleMcpRequest(req, info, base, async (user, file) => {
    if (!extra.grantId || extra.userId !== user.id || await isMcpSuspended() || !(await connectionActive())
      || !(await isMcpEnabledForUser(user.id)) || !(await canAgentAccessFile({ user }, file))) return null;
    // Use the actual callback origin shown on consent, never a client-supplied display name.
    const grant = await prisma.mcpOAuthGrant.findFirst({
      where: { id: extra.grantId, userId: user.id, clientId: info.clientId, revokedAt: null, status: "consumed" },
      select: { redirectUri: true },
    });
    return grant ? new URL(grant.redirectUri).origin : null;
  });
}

export async function GET() {
  return jsonRpcError(405, -32000, "Method Not Allowed (stateless MCP server; use POST)");
}
