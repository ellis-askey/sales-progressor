// GET /api/integrations/outlook/connect-outreach
//
// Starts the SEPARATE Microsoft OAuth flow for the dedicated outreach mailbox
// (Business OS Batch 8E — runbook doc 11 Phase B). Command Centre feature:
// superadmin-gated with the same guard as the /api/command routes. Mirrors the
// filing connect route exactly (signed user-bound state in an httpOnly cookie,
// redirect to Microsoft) with two differences: the OUTREACH scope set
// (offline_access, User.Read, Mail.ReadWrite.Shared, Mail.Send.Shared) and a
// purpose:"outreach" marker signed INTO the state, which the shared callback
// branches on. One redirect URI — no new Entra config beyond the scopes.
//
// The MEMBER credential signs in (the shared mailbox has no sign-in); the
// sending identity is enforced later by targeting /users/{OUTREACH_MAILBOX_ADDRESS}
// on every Graph call. Connecting NEVER enables sending: campaign dispatch
// (OUTREACH_DISPATCH_ENABLED) and replies (OUTREACH_REPLIES_ENABLED) are
// separate switches that stay off.

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { prisma } from "@/lib/prisma";
import {
  isOutlookConfigured,
  buildAuthorizeUrl,
  outreachOAuthConfig,
  OUTREACH_OUTLOOK_SCOPE_STRING,
} from "@/lib/integrations/outlook/config";
import {
  createOutlookState,
  OUTLOOK_STATE_COOKIE,
  OUTLOOK_STATE_MAX_AGE_SECONDS,
} from "@/lib/integrations/outlook/state";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const reqUrl = new URL(req.url);
  const back = new URL("/command/growth", reqUrl.origin);
  back.searchParams.set("tab", "inbox");

  if (!isOutlookConfigured()) {
    back.searchParams.set("outreach", "error");
    back.searchParams.set("reason", "not_configured");
    return NextResponse.redirect(back);
  }

  // Reconnect convenience: pre-select the MEMBER account that last authorised
  // the outreach connection (never the shared mailbox — it has no sign-in).
  const existing = await prisma.outlookConnection
    .findFirst({ where: { purpose: "outreach" }, select: { email: true } })
    .catch(() => null);
  const loginHint = existing?.email ?? undefined;

  const { state, cookieValue } = createOutlookState(session.user.id, null, "outreach");
  const res = NextResponse.redirect(
    buildAuthorizeUrl(state, loginHint, {
      scope: OUTREACH_OUTLOOK_SCOPE_STRING,
      oauth: outreachOAuthConfig(),
    }),
  );
  res.cookies.set(OUTLOOK_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: OUTLOOK_STATE_MAX_AGE_SECONDS,
  });
  return res;
}
