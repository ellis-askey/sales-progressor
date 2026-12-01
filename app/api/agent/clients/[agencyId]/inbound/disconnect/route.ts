// POST /api/agent/clients/[agencyId]/inbound/disconnect
//
// Stops reading this client's mailbox. Deletes the per-client connection rows for
// this owner + agency (both providers, so a single call clears whichever is set).
// Scoped by { userId, agencyId } so a business can only ever remove its own
// client's mailbox, and never the owner's user-level connection (agencyId null).

import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { assertOwnerOfClient } from "@/lib/services/progression-clients";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ agencyId: string }> }) {
  if (!progressionBusinessesEnabled()) return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  const { agencyId } = await params;
  const session = await requireSession();
  const owner = await assertOwnerOfClient(session, agencyId, { allowRemoved: true });
  if (!owner) return NextResponse.json({ error: "That isn't one of your clients." }, { status: 403 });

  await Promise.all([
    prisma.outlookConnection.deleteMany({ where: { userId: owner.userId, agencyId } }),
    prisma.imapConnection.deleteMany({ where: { userId: owner.userId, agencyId } }),
  ]);

  return NextResponse.json({ ok: true });
}
