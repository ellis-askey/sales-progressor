import type { Prisma } from "@prisma/client";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { forRound, milestoneScopeWhere } from "./milestone-scope";

type Db = Prisma.TransactionClient;

// The decision sequence and a step's status can be identical for two
// different buyers. Check the actual sale, buyer round and checklist too.
// Keep row identifiers and the previous buyer out of the approval display.
export async function stepReview(db: Db, scope: AccessScope, saleId: string) {
  const sale = await db.propertyTransaction.findFirst({
    where: { ...scopeOwnershipWhere(scope, saleId), isDemo: false, status: { not: "draft" } },
    select: { id: true, agencyId: true, agentUserId: true, assignedUserId: true,
      propertyAddress: true, activeBuyerRoundId: true, purchaseType: true, tenure: true,
      hasManagementPack: true, isSharedOwnership: true, status: true, exchangedAt: true, completionDate: true },
  });
  if (!sale) return null;
  const steps = await db.milestoneCompletion.findMany({
    where: { transactionId: saleId, ...milestoneScopeWhere(forRound(sale.activeBuyerRoundId, saleId)) },
    select: { id: true, milestoneDefinitionId: true, buyerRoundId: true, state: true,
      eventDate: true, completedAt: true, updatedAt: true },
    orderBy: { id: "asc" },
  });
  const buyers = sale.activeBuyerRoundId ? await db.contact.findMany({
    where: { propertyTransactionId: saleId, buyerRoundId: sale.activeBuyerRoundId, roleType: "purchaser", isPrincipal: true },
    select: { id: true, name: true }, orderBy: { id: "asc" },
  }) : [];
  return { address: sale.propertyAddress, buyer: buyers.length === 1 ? buyers[0].name : null,
    snapshot: hashPayload({ sale, steps, buyers }) };
}

export async function checkStepReview(db: Db, scope: AccessScope, saleId: string, version: string) {
  // The caller owns this transaction. A buyer replacement needs the sale
  // row too. Lock before the last read and hold through the authority write.
  await db.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${saleId} FOR UPDATE`;
  await db.$queryRaw`SELECT m.id FROM "MilestoneCompletion" m
    JOIN "PropertyTransaction" t ON t.id = m."transactionId"
    WHERE t.id = ${saleId} AND (m."buyerRoundId" IS NULL OR m."buyerRoundId" = t."activeBuyerRoundId")
    ORDER BY m.id FOR UPDATE OF m`;
  const current = await stepReview(db, scope, saleId);
  if (!current || !version.includes("|steps:" + current.snapshot + "|")) {
    throw new Error("The sale or its steps changed since review. Check the current buyer and request fresh approval.");
  }
}
