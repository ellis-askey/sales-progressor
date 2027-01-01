import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { revokeVerifiedEmail, testVerifiedAddress } from "@/lib/services/verified-emails";

// DELETE — revoke a verified email
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireSession();
  const { id } = await params;
  if (!await revokeVerifiedEmail(session.user.id, id)) return NextResponse.json({ ok: false }, { status: 404 });
  return NextResponse.json({ ok: true });
}

// POST — send a test email from a verified address
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await requireSession();
  const { id } = await params;

  const delivery = await testVerifiedAddress(session.user.id, id, session.user.name);
  return NextResponse.json({ ok: delivery === "accepted", delivery },
    { status: delivery === "blocked" ? 400 : delivery === "unconfirmed" ? 502 : 200 });
}
