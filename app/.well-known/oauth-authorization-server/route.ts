import { NextRequest, NextResponse } from "next/server";
import { authorizationServerMetadata } from "@/lib/mcp/oauth/flow";
import { baseUrlOf } from "@/lib/mcp/http/in-app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// RFC 8414 authorization-server metadata for the in-app MCP OAuth server.
export async function GET(req: NextRequest) {
  return NextResponse.json(authorizationServerMetadata(baseUrlOf(req)), { headers: { "cache-control": "no-store" } });
}
