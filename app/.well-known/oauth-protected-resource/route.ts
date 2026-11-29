import { NextRequest, NextResponse } from "next/server";
import { protectedResourceMetadata } from "@/lib/mcp/oauth/flow";
import { baseUrlOf } from "@/lib/mcp/http/in-app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// MCP protected-resource metadata: points clients at the authorization server.
export async function GET(req: NextRequest) {
  return NextResponse.json(protectedResourceMetadata(baseUrlOf(req)), { headers: { "cache-control": "no-store" } });
}
