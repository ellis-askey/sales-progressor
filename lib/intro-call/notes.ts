import type { Prisma } from "@prisma/client";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";

// A slow autosave from a drawer opened on a previous buyer must never populate
// the replacement buyer's notes. Include the round in the write itself.
export async function saveSideNotes(
  db: Prisma.TransactionClient, scope: AccessScope, transactionId: string,
  side: "vendor" | "purchaser", text: string, buyerRoundId?: string | null,
) {
  // Server action arguments must identify exactly one sale. Older sales can
  // have an explicitly null round, but an omitted one cannot bind a buyer.
  const validRound = buyerRoundId === null || (typeof buyerRoundId === "string" && buyerRoundId.trim() !== "");
  if (typeof transactionId !== "string" || !transactionId.trim() || typeof text !== "string" ||
      (side !== "vendor" && (side !== "purchaser" || !validRound))) {
    throw new Error("Reopen the introduction before saving notes.");
  }
  const now = new Date();
  const value = text.trim() ? text : null;
  const result = await db.propertyTransaction.updateMany({
    where: { ...scopeOwnershipWhere(scope, transactionId),
      ...(side === "purchaser" ? { activeBuyerRoundId: buyerRoundId } : {}) },
    data: side === "vendor"
      ? { introCallVendorNotes: value, introCallVendorNotesAt: now }
      : { introCallPurchaserNotes: value, introCallPurchaserNotesAt: now },
  });
  if (result.count !== 1) throw new Error("The sale has changed. Reopen the introduction.");
  return { updatedAt: now.toISOString() };
}

export async function archivePurchaserNotes(
  db: Prisma.TransactionClient, scope: AccessScope, transactionId: string, buyerRoundId: string,
) {
  const where = { ...scopeOwnershipWhere(scope, transactionId), activeBuyerRoundId: buyerRoundId };
  if (!await db.propertyTransaction.findFirst({ where, select: { id: true } })) throw new Error("Sale unavailable");
  await db.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${transactionId} FOR UPDATE`;
  const sale = await db.propertyTransaction.findFirst({
    where: { ...where, status: { in: ["withdrawn", "on_hold"] }, exchangedAt: null },
    select: { introCallPurchaserNotes: true, introCallPurchaserNotesAt: true },
  });
  if (!sale || !await db.buyerRound.findFirst({ where: { id: buyerRoundId, transactionId }, select: { id: true } })) {
    throw new Error("The buyer has changed. Reopen the sale.");
  }
  if (sale.introCallPurchaserNotes !== null || sale.introCallPurchaserNotesAt !== null) {
    await db.buyerRoundIntroArchive.create({
      data: { buyerRoundId, notes: sale.introCallPurchaserNotes, notesAt: sale.introCallPurchaserNotesAt },
    });
  }
}
