import type { Prisma, PropertyTransaction } from "@prisma/client";

// Shared by the signed-in action and the assistant. Unknown answers are
// not proof of a chain-free sale. Never infer the user's decision from them.
export function hasRelatedMove(sale: {
  purchaseType: PropertyTransaction["purchaseType"];
  clientMoveInfos: { side: string; buyingOnward: boolean | null; sellingRelated: boolean | null; fundsSource: string | null }[];
}) {
  return sale.purchaseType === "cash_from_proceeds" || sale.clientMoveInfos.some(move =>
    move.side === "vendor" ? move.buyingOnward === true : move.sellingRelated === true || move.fundsSource === "sale");
}

// Repeat the checks in the conditional update to avoid overwriting a linked sale.
export function noChainGuard(purchaseType: PropertyTransaction["purchaseType"]): Prisma.PropertyTransactionWhereInput {
  return {
    chainLinkId: null, noChainNeededAt: null, purchaseType,
    clientMoveInfos: { none: { OR: [
      { side: "vendor", buyingOnward: true },
      { side: "purchaser", sellingRelated: true },
      { side: "purchaser", fundsSource: "sale" },
    ] } },
  };
}
