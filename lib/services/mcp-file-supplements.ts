import "server-only";
import { currentPortalWhere } from "@/lib/mcp/repo/current-buyer";
import { prisma } from "@/lib/prisma";
import { scopeOwnershipWhere, scopeTransactionWhere, type AccessScope } from "@/lib/security/access-scope";

// The restricted role cannot read BuyerRound. Project only the start of the
// exact buyer still in scope, then filter messages on the restricted role
// before pagination. Never fall back to a previous buyer on a failed lookup.
export async function currentActivityWhere(scope: AccessScope, file: { id: string; activeBuyerRoundId: string | null }) {
  const { visibleCommsWhere } = await import("./comms");
  const sale = await prisma.propertyTransaction.findFirst({
    where: { AND: [scopeOwnershipWhere(scope, file.id),
      { activeBuyerRoundId: file.activeBuyerRoundId, isDemo: false, status: { not: "draft" } }] },
    select: { agencyId: true, activeBuyerRound: { select: { transactionId: true, createdAt: true } } },
  });
  if (!sale || (file.activeBuyerRoundId && sale.activeBuyerRound?.transactionId !== file.id) ||
      (scope.kind === "agency" && !sale.agencyId)) return null;
  const start = sale.activeBuyerRound?.createdAt ?? null;
  const messages = visibleCommsWhere({
    transactionId: file.id, agencyId: scope.kind === "agency" ? sale.agencyId : null,
    activeBuyerRoundId: file.activeBuyerRoundId, activeRoundCreatedAt: start,
  });
  return { messages: { ...messages, channel: { not: "whatsapp" as const } },
    portal: { ...currentPortalWhere(file), fromClient: false },
    notes: { transactionId: file.id, ...(start ? { createdAt: { gte: start } } : {}) } };
}

// These projections are not granted to the restricted role. Require a
// matching live file on the application query as well as the connector read.
export async function fileSupplement(scope: AccessScope, ref: string) {
  const where = scopeOwnershipWhere(scope, ref);
  return Promise.all([
    prisma.priceHistory.findMany({
      where: { transactionId: ref, transaction: where },
      select: { oldPrice: true, newPrice: true, createdAt: true }, orderBy: { createdAt: "asc" },
    }).catch(() => []),
    prisma.propertyTransaction.findFirst({
      where, select: { progressionBusinessId: true, agency: { select: { name: true } } },
    }).catch(() => null),
  ]);
}

export function chainFreshness(scope: AccessScope, ids: string[]) {
  return prisma.chainLink.findMany({
    where: { transactionId: { in: ids }, transaction: scopeTransactionWhere(scope) },
    select: { transactionId: true, lastChainCheckAt: true, lastAgentChasedAt: true },
  }).catch(() => null);
}

// A chain ID alone must never grant access to placeholders. Only the shared
// structural fields are available on a chain anchored by one of these files.
export function sharedPlaceholders(scope: AccessScope, chainIds: string[], fileIds: string[]) {
  return prisma.chainLink.findMany({
    where: { chainId: { in: chainIds }, transactionId: null,
      chain: { links: { some: { transactionId: { in: fileIds }, transaction: scopeTransactionWhere(scope) } } } },
    select: { chainId: true, position: true, stubPropertyAddress: true },
  }).catch(() => []);
}
