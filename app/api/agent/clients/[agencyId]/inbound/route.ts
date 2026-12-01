// Owner-scoped INBOUND MAILBOX status for a progression business's CLIENT agency.
// Companion to the sender routes: sender/* sets up SENDING from the mailbox the
// agency gave the business; this sets up READING that same mailbox so buyer/seller
// replies get filed on the matching sale. A per-client mailbox is a normal
// Outlook/IMAP connection owned by the business owner but tagged with this agencyId
// (so its auto-filing is pinned to this one agency — see the sync engine). Every
// read/write is guarded by assertOwnerOfClient, exactly like the sender routes.

import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { assertOwnerOfClient } from "@/lib/services/progression-clients";
import { isOutlookConfigured } from "@/lib/integrations/outlook/config";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ agencyId: string }> }) {
  if (!progressionBusinessesEnabled()) return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  const { agencyId } = await params;
  const session = await requireSession();
  const owner = await assertOwnerOfClient(session, agencyId);
  if (!owner) return NextResponse.json({ error: "That isn't one of your clients." }, { status: 403 });

  // The mailbox the business uses to SEND for this client — the one they'd also
  // read. Shown on the card and used to pre-target the Microsoft sign-in.
  const link = await prisma.progressionBusinessClient.findUnique({
    where: { progressionBusinessId_agencyId: { progressionBusinessId: owner.businessId, agencyId } },
    select: { senderEmail: true },
  });

  // This client's connections for THIS owner. A per-agency mailbox is a single
  // mailbox; if both providers somehow exist, show the most recently updated.
  const [outlook, imap] = await Promise.all([
    prisma.outlookConnection.findFirst({
      where: { userId: owner.userId, agencyId },
      select: { email: true, displayName: true, lastSyncedAt: true, needsReconnect: true, lastError: true, updatedAt: true },
    }),
    prisma.imapConnection.findFirst({
      where: { userId: owner.userId, agencyId },
      select: { email: true, displayName: true, lastSyncedAt: true, lastError: true, provider: true, updatedAt: true },
    }),
  ]);

  let connection: {
    provider: "outlook" | "imap";
    email: string;
    displayName: string | null;
    lastSyncedAt: string | null;
    needsReconnect: boolean;
    lastError: string | null;
  } | null = null;

  const preferOutlook = outlook && (!imap || outlook.updatedAt >= imap.updatedAt);
  if (outlook && preferOutlook) {
    connection = {
      provider: "outlook",
      email: outlook.email,
      displayName: outlook.displayName,
      lastSyncedAt: outlook.lastSyncedAt?.toISOString() ?? null,
      needsReconnect: outlook.needsReconnect,
      lastError: outlook.lastError,
    };
  } else if (imap) {
    connection = {
      provider: "imap",
      email: imap.email,
      displayName: imap.displayName,
      lastSyncedAt: imap.lastSyncedAt?.toISOString() ?? null,
      needsReconnect: false,
      lastError: imap.lastError,
    };
  }

  return NextResponse.json({
    outlookConfigured: isOutlookConfigured(),
    mailbox: link?.senderEmail ?? null,
    connection,
  });
}
