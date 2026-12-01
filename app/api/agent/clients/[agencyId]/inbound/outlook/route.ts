// GET /api/agent/clients/[agencyId]/inbound/outlook
//
// Starts the Microsoft OAuth flow for a per-client inbound mailbox. Same flow as
// the user-level connect, except the signed state carries this agencyId so the
// shared callback tags the connection to this client and returns here. Guarded by
// assertOwnerOfClient — a business can only start this for its own clients.

import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { assertOwnerOfClient } from "@/lib/services/progression-clients";
import { isOutlookConfigured, buildAuthorizeUrl } from "@/lib/integrations/outlook/config";
import {
  createOutlookState,
  OUTLOOK_STATE_COOKIE,
  OUTLOOK_STATE_MAX_AGE_SECONDS,
} from "@/lib/integrations/outlook/state";

export async function GET(req: NextRequest, { params }: { params: Promise<{ agencyId: string }> }) {
  const { agencyId } = await params;
  const origin = new URL(req.url).origin;
  const clientPage = new URL(`/agent/clients/${agencyId}`, origin);
  clientPage.searchParams.set("tab", "branding");

  if (!progressionBusinessesEnabled()) return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  const session = await requireSession();
  const owner = await assertOwnerOfClient(session, agencyId);
  if (!owner) return NextResponse.json({ error: "That isn't one of your clients." }, { status: 403 });

  if (!isOutlookConfigured()) {
    clientPage.searchParams.set("inbound", "error");
    clientPage.searchParams.set("reason", "not_configured");
    return NextResponse.redirect(clientPage);
  }

  // Pre-target the mailbox the business sends from for this client, if set.
  const link = await prisma.progressionBusinessClient.findUnique({
    where: { progressionBusinessId_agencyId: { progressionBusinessId: owner.businessId, agencyId } },
    select: { senderEmail: true },
  });

  const { state, cookieValue } = createOutlookState(session.user.id, agencyId);
  const res = NextResponse.redirect(buildAuthorizeUrl(state, link?.senderEmail ?? undefined));
  res.cookies.set(OUTLOOK_STATE_COOKIE, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: OUTLOOK_STATE_MAX_AGE_SECONDS,
  });
  return res;
}
