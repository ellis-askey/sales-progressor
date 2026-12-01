// POST /api/agent/clients/[agencyId]/inbound/imap
//
// Connects a per-client inbound mailbox over IMAP (any provider). Mirrors the
// user-level /api/integrations/imap/connect, but guarded by assertOwnerOfClient
// and tagged with this agencyId so auto-filing is pinned to this client. Receive
// only — sending for a client is set up separately via the sender routes.

import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { assertOwnerOfClient } from "@/lib/services/progression-clients";
import { connectImapMailbox } from "@/lib/integrations/imap/connections";

export async function POST(req: NextRequest, { params }: { params: Promise<{ agencyId: string }> }) {
  if (!progressionBusinessesEnabled()) return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  const { agencyId } = await params;
  const session = await requireSession();
  const owner = await assertOwnerOfClient(session, agencyId);
  if (!owner) return NextResponse.json({ error: "That isn't one of your clients." }, { status: 403 });

  const body = (await req.json().catch(() => ({}))) as {
    email?: string;
    password?: string;
    displayName?: string;
    host?: string;
    port?: number;
    secure?: boolean;
    consent?: boolean;
  };

  if (body.consent !== true) {
    return NextResponse.json({ error: "Please confirm you have permission to connect this mailbox." }, { status: 400 });
  }
  if (!body.email || !body.password) {
    return NextResponse.json({ error: "Enter the mailbox address and an app password." }, { status: 400 });
  }

  const result = await connectImapMailbox(owner.userId, {
    email: body.email,
    password: body.password,
    displayName: body.displayName,
    host: body.host,
    port: body.port,
    secure: body.secure,
    agencyId,
  });

  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
