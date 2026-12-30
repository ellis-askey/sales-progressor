import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canReviewApproval } from "@/lib/mcp/http/review-access";
import { loadApproval, lifecycle, outcomePage, terminalOutcomePage, csrf, eq } from "@/lib/mcp/http/confirm-page";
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
    return html(outcomePage("This link didn't check out. Reopen the approval from your conversation.", false, { heading: "Couldn't continue", tone: "negative" }), 403);
  }
  const a = await loadApproval(prisma, ref);
  if (!a || lifecycle(a) !== "pending") return html(outcomePage("This action has already been dealt with.", false, { heading: "No longer pending", tone: "neutral" }));
  if (a.actor_user_id !== session.user.id) {
    return html(outcomePage("This request was made for a different account. Sign in as that person to review it.", false, { heading: "Different account", tone: "negative" }), 403);
  }

  if (!(await canReviewApproval(a, session.user.id))) {
    return html(outcomePage("This approval is no longer available.", false, { heading: "Can't continue", tone: "neutral" }), 403);
  }
  const exec = async (sql: string, params: unknown[]) => (await prisma.$queryRawUnsafe(sql, ...params)) as Array<Record<string, unknown>>;
  if (decision === "approve") {
    const ok = await activatePersistentApproval(exec, ref, session.user.id);
    return html(ok ? terminalOutcomePage("approved") : outcomePage("This action couldn't be approved. It may have expired.", false, { heading: "Couldn't approve", tone: "neutral" }));
  }
  const ok = await rejectPersistentApproval(exec, ref, session.user.id);
  return html(ok ? terminalOutcomePage("rejected") : outcomePage("This action couldn't be rejected. It may have expired.", false, { heading: "Couldn't reject", tone: "neutral" }));
}
