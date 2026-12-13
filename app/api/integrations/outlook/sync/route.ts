// POST /api/integrations/outlook/sync  { connectionId: string }
//
// Reads recent Inbox messages for one of the current user's connected mailboxes
// and logs the ones that confidently match a property file. Returns a summary.
// Scoped to the session user: you can only sync your own mailbox, and it only
// matches against files you're allowed to see.

import { NextResponse } from "next/server";
import { requireSession, forbidViewer } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { syncOutlookMailbox } from "@/lib/integrations/outlook/sync";
import { OutlookAuthError } from "@/lib/integrations/outlook/config";

export async function POST(req: Request) {
  const session = await requireSession();
  const viewerBlock = forbidViewer(session);
  if (viewerBlock) return viewerBlock;

  const body = (await req.json().catch(() => ({}))) as { connectionId?: string };
  if (!body.connectionId) {
    return NextResponse.json({ error: "Missing connectionId" }, { status: 400 });
  }

  const conn = await prisma.outlookConnection.findFirst({
    // purpose="outreach" mailboxes are excluded: manual "Check now" runs the
    // property-file matcher, which the outreach mailbox must never enter.
    where: { id: body.connectionId, userId: session.user.id, purpose: "filing" },
    select: {
      id: true,
      email: true,
      agencyId: true,
      accessToken: true,
      refreshToken: true,
      tokenExpiresAt: true,
      scope: true,
      lastSentSyncAt: true,
    },
  });
  if (!conn) {
    return NextResponse.json({ error: "Mailbox not found" }, { status: 404 });
  }

  try {
    const summary = await syncOutlookMailbox(conn, session);
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    console.error("[outlook] sync failed:", (err as Error).message);
    // A dead sign-in is reported distinctly so the UI can prompt "Reconnect"
    // instead of a generic "try again". syncOutlookMailbox has already flagged
    // needsReconnect on the connection.
    if (err instanceof OutlookAuthError) {
      return NextResponse.json({ error: "reconnect_required", needsReconnect: true }, { status: 409 });
    }
    return NextResponse.json({ error: "sync_failed" }, { status: 502 });
  }
}
