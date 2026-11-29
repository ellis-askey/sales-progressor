import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadApproval, lifecycle, outcomePage, csrf, eq } from "@/lib/mcp/http/confirm-page";
import { activatePersistentApproval, rejectPersistentApproval } from "@/lib/mcp/actions/persistence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const html = (body: string, status = 200) =>
  new NextResponse(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });

// The ONLY mutating approval endpoint. Authenticated NextAuth session + CSRF token (bound
// to session-user + ref) + bound-actor (session user must BE the approval's actor) +
// single-use activate/reject in the store. An MCP bearer token cannot reach this — it is a
// browser session POST, a different credential entirely.
export async function POST(req: NextRequest) {
  const form = await req.formData();
  const ref = String(form.get("ref") ?? "");
  const decision = String(form.get("decision") ?? "");
  const token = String(form.get("csrf") ?? "");

  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    const login = new URL("/login", req.url);
    login.searchParams.set("callbackUrl", `/confirm-action?ref=${encodeURIComponent(ref)}`);
    return NextResponse.redirect(login, { status: 302 });
  }
  if (!ref || !eq(token, csrf(session.user.id, ref))) {
    return html(outcomePage("Security check failed. Please reopen the approval link.", false), 403);
  }
  const a = await loadApproval(prisma, ref);
  if (!a || lifecycle(a) !== "pending") return html(outcomePage("This action is no longer pending.", false));
  if (a.actor_user_id !== session.user.id) {
    return html(outcomePage("This approval was requested by a different user, so you can't action it.", false), 403);
  }

  const exec = async (sql: string, params: unknown[]) => (await prisma.$queryRawUnsafe(sql, ...params)) as Array<Record<string, unknown>>;
  if (decision === "approve") {
    const ok = await activatePersistentApproval(exec, ref, session.user.id);
    return html(outcomePage(ok ? "Approved. Claude can now carry out this action." : "This action could not be approved (it may have expired).", ok));
  }
  const ok = await rejectPersistentApproval(exec, ref, session.user.id);
  return html(outcomePage(ok ? "Rejected. Claude will not carry out this action." : "This action could not be rejected (it may have expired).", true));
}
