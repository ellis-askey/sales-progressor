import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleRegister } from "@/lib/mcp/oauth/flow";
import { OAuthStoreError } from "@/lib/mcp/oauth/db-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Dynamic Client Registration (DCR). Persisted + growth-capped in db-store.
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "invalid_request", error_description: "JSON body required" }, { status: 400 }); }
  try {
    const client = await handleRegister(prisma, body);
    return NextResponse.json(client, { status: 201, headers: { "cache-control": "no-store" } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "registration failed";
    const status = err instanceof OAuthStoreError ? 400 : 500;
    return NextResponse.json({ error: "invalid_client_metadata", error_description: msg }, { status });
  }
}
