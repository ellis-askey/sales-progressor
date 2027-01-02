import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@prisma/client";
import { isGhostActor, recordGodAction } from "@/lib/security/god-mode";

// Optional injected client (default: the app singleton) — see transaction-notes.ts.
export async function touchLastActivity(transactionId: string, db: Prisma.TransactionClient | PrismaClient = prisma): Promise<void> {
  await db.propertyTransaction.update({
    where: { id: transactionId },
    data: { lastActivityAt: new Date() },
  });
}

export async function logActivity(
  transactionId: string,
  content: string,
  actorId: string,
  db: Prisma.TransactionClient | PrismaClient = prisma,
): Promise<void> {
  // Founder god mode: when the actor is a platform operator (superadmin), the
  // agency must see NOTHING. Skip the agency-visible note AND the last-activity
  // bump (both would be traces), and record the action to the private god-log
  // instead. The underlying effect of whatever called logActivity still stands.
  if (await isGhostActor(actorId)) {
    await recordGodAction({
      actorId,
      action: "file_activity",
      targetType: "transaction",
      targetId: transactionId,
      detail: content,
    });
    return;
  }

  await appendAudit(prisma, transactionId, content, actorId);
}

// Transactional callers have already excluded ghost operators under their locked scope.
export async function appendAudit(db: Prisma.TransactionClient | PrismaClient, transactionId: string, content: string, actorId: string | null) {
  await Promise.all([
    db.outboundMessage.create({
      data: {
        transactionId,
        type: "internal_note",
        contactIds: [],
        content,
        createdById: actorId,
        // Every logActivity entry is a system-generated change/event log, not a
        // written note — so it files under the Activity feed's "Audit trail".
        isAuditNote: true,
      },
    }),
    touchLastActivity(transactionId, db),
  ]);
}
