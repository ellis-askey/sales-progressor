import type { Prisma } from "@prisma/client";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";

// RLS limits the book, but an archived buyer still belongs to the same sale.
// Seller and professional contacts survive a change of buyer. A legacy file
// without a current round may only resolve a purchaser with no round either.
export function liveContacts(activeBuyerRoundId: string | null): Prisma.ContactWhereInput {
  return { OR: [{ roleType: { not: "purchaser" } }, { roleType: "purchaser", buyerRoundId: activeBuyerRoundId }] };
}

// The message, recipient and sale have separate foreign keys. Match all
// three, even when the caller can see both sales. Seller records belong to
// the file. A purchaser and their update must both belong to its live round.
export function currentPortalWhere(sale: { id: string; activeBuyerRoundId: string | null }): Prisma.PortalMessageWhereInput {
  const propertyTransactionId = sale.id;
  const buyerRoundId = sale.activeBuyerRoundId;
  return {
    transactionId: sale.id,
    OR: [
      { buyerRoundId: null, contact: { propertyTransactionId, roleType: "vendor" } },
      { buyerRoundId, contact: { propertyTransactionId, roleType: "purchaser", buyerRoundId } },
    ],
  };
}

export async function isLiveContact(tx: Prisma.TransactionClient, scope: AccessScope, saleId: string, contactId: string) {
  const sale = await tx.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, saleId), select: { activeBuyerRoundId: true },
  });
  return !!sale && !!(await tx.contact.findFirst({
    where: { id: contactId, propertyTransactionId: saleId, ...liveContacts(sale.activeBuyerRoundId) },
    select: { id: true },
  }));
}
