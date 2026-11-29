import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadApproval, lifecycle, reviewPage, outcomePage } from "@/lib/mcp/http/confirm-page";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const html = (body: string, status = 200) =>
  new NextResponse(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });

// In-app human-approval review page (GET is READ-ONLY — never mutates). Identity is the
// GENUINE NextAuth session (getServerSession); no session -> the real /login. Reuses the
// exact render bound to the immutable approval `display`.
export async function GET(req: NextRequest) {
  const ref = new URL(req.url).searchParams.get("ref") ?? "";
  const a = ref ? await loadApproval(prisma, ref) : null;
  if (!a) return html(outcomePage("This approval link is not valid.", false), 404);
  const state = lifecycle(a);
  if (state !== "pending") return html(outcomePage(`This action has already been ${state === "approved" ? "approved" : state}.`, state === "approved"));
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    const login = new URL("/login", req.url);
    login.searchParams.set("callbackUrl", req.url);
    return NextResponse.redirect(login, { status: 302 });
  }
  return html(reviewPage(a, { uid: session.user.id, name: session.user.name ?? "your account" }));
}
