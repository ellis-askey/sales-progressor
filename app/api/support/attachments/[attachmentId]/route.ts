// GET /api/support/attachments/[attachmentId] (Business OS Batch 7B, M4)
// The ONLY way a support attachment is ever served. Re-verifies conversation
// membership on EVERY request (the sender's customer org, or superadmin —
// the same actorOwnsConversation rule as every other support read), then
// mints a fresh short-lived signed URL and redirects to it. No public URLs,
// no stored signed URLs, no existence oracle across tenants (a foreign or
// missing attachment is the same 404). Token-less requests get 401.

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { getSupportAttachmentForActor } from "@/lib/services/support/attachments";
import type { SupportActor } from "@/lib/services/support/service";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ attachmentId: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const actor: SupportActor = {
    userId: session.user.id,
    agencyId: session.user.agencyId || null,
    businessId: session.user.progressionBusinessId || null,
    isSuperadmin: hasSuperAdminPowers(session),
  };

  const { attachmentId } = await params;
  try {
    const access = await getSupportAttachmentForActor(actor, attachmentId);
    if (!access) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.redirect(access.url, 302);
  } catch {
    return NextResponse.json(
      { error: "We couldn't open that attachment. Please try again." },
      { status: 500 },
    );
  }
}
