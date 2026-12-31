import { Prisma, type PrismaClient, type OutboundEmailQueue } from "@prisma/client";

// Beyond every real schedule. A manual handoff owns this row until the
// provider responds. No other sender, move, edit or cancel may claim it.
export const PARKED = new Date("2999-12-31T00:00:00.000Z");
export const waitingMail = { sentAt: null, errorAt: null, scheduledFor: { lt: PARKED } } as const;

export function pendingSnapshot(row: OutboundEmailQueue): Prisma.OutboundEmailQueueWhereInput {
  return {
    ...waitingMail, id: row.id, emailType: row.emailType, sourceId: row.sourceId,
    scheduledFor: { equals: row.scheduledFor, lt: PARKED }, editedAt: row.editedAt,
    recipientEmail: row.recipientEmail, recipientContactId: row.recipientContactId, recipientUserId: row.recipientUserId,
    payload: { equals: row.payload === null ? Prisma.JsonNull : row.payload as Prisma.InputJsonValue },
  };
}

class GroupChanged extends Error {}

// A partial win must roll back. Sending the original digest after another
// action took a member would repeat or disclose the removed update.
export async function claimDigest(db: Pick<PrismaClient, "outboundEmailQueue" | "$transaction">,
  rows: OutboundEmailQueue[], now: Date) {
  if (!rows.length) return false;
  const where = { OR: rows.map(pendingSnapshot) };
  const claim = (tx: Pick<Prisma.TransactionClient, "outboundEmailQueue">) =>
    tx.outboundEmailQueue.updateMany({ where, data: { sentAt: now } });
  if (rows.length === 1) return (await claim(db)).count === 1;
  try {
    return await db.$transaction(async tx => {
      if ((await claim(tx)).count !== rows.length) throw new GroupChanged();
      return true;
    });
  } catch (error) {
    if (error instanceof GroupChanged) return false;
    throw error;
  }
}
