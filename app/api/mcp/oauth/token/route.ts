import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { exchangeToken, OAuthFlowError } from "@/lib/mcp/oauth/flow";
import { OAuthStoreError } from "@/lib/mcp/oauth/db-store";
import { McpTokenError } from "@/lib/mcp/oauth/mcp-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// OAuth token endpoint: authorization_code (atomic consume + PKCE) + refresh_token
// (rotation + replay detection). No client secret (public PKCE clients).
export async function POST(req: NextRequest) {
  const ct = req.headers.get("content-type") ?? "";
  let body: Record<string, string> = {};
  try {
    if (ct.includes("application/json")) body = await req.json();
    else { const f = await req.formData(); for (const [k, v] of f.entries()) body[k] = String(v); }
  } catch { return NextResponse.json({ error: "invalid_request" }, { status: 400 }); }

  try {
    const result = await exchangeToken(prisma, body);
    return NextResponse.json(result, { headers: { "cache-control": "no-store", pragma: "no-cache" } });
  } catch (err) {
    const code = err instanceof OAuthFlowError ? err.code : err instanceof OAuthStoreError ? "invalid_grant" : err instanceof McpTokenError ? "invalid_grant" : "server_error";
    const status = code === "server_error" ? 500 : 400;
    return NextResponse.json({ error: code, error_description: err instanceof Error ? err.message : "token error" }, { status, headers: { "cache-control": "no-store" } });
  }
}
