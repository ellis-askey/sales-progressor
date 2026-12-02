// Shared data loader for the file-detail Steps surface.
//
// StepsPanel (the Activity tab) and ChainStepsRail (the Chain tab's right rail)
// both render the exact same MilestonePanel, so they need the exact same data
// bundle. This resolves it once. Every fetch goes through the request-scoped
// React.cache helpers, so when both surfaces (or the sidebar / Overview) ask for
// the milestone view in the same request, only one underlying query runs.

import { prisma } from "@/lib/prisma";
import { getMilestonesCached, getGraceDaysCached, getClientChaseStatesCached } from "@/lib/services/cached-fetchers";

export async function loadStepsPanelData(transactionId: string, agencyId: string, userId: string) {
  const [milestoneData, graceDaysMap, clientChaseByCode, activeRound, me] = await Promise.all([
    getMilestonesCached(transactionId, agencyId).catch(() => null),
    getGraceDaysCached().catch(() => new Map<string, number>()),
    getClientChaseStatesCached(transactionId).catch(() => ({})),
    // Active round's createdAt — floors the "Awaiting X days" staleness badge so
    // a relisted file's new buyer doesn't inherit a prior round's prereq date.
    // Also carries the principal clients per side for the tab avatars (#287).
    prisma.propertyTransaction
      .findUnique({
        where: { id: transactionId },
        select: {
          activeBuyerRoundId: true,
          activeBuyerRound: { select: { createdAt: true } },
          contacts: {
            where: { roleType: { in: ["vendor", "purchaser"] }, isPrincipal: true },
            select: { name: true, roleType: true, image: true, buyerRoundId: true },
            orderBy: { createdAt: "asc" },
          },
        },
      })
      .catch(() => null),
    // The confirming user's own display photo, so the optimistic "Confirmed by
    // you" avatar shows the real picture instantly (the session carries only the
    // name, not the image).
    prisma.user.findUnique({ where: { id: userId }, select: { image: true } }).catch(() => null),
  ]);

  if (!milestoneData) return null;

  const graceDaysByCode: Record<string, number> = Object.fromEntries(graceDaysMap);
  const activeRoundStartedAt = activeRound?.activeBuyerRound?.createdAt ?? null;
  const contacts = activeRound?.contacts ?? [];
  const vendorPeople = contacts
    .filter((c) => c.roleType === "vendor")
    .map((c) => ({ name: c.name, roleType: c.roleType, image: c.image ?? null }));
  const purchaserPeople = contacts
    .filter((c) => c.roleType === "purchaser" && (c.buyerRoundId == null || c.buyerRoundId === activeRound?.activeBuyerRoundId))
    .map((c) => ({ name: c.name, roleType: c.roleType, image: c.image ?? null }));

  return {
    milestoneData,
    graceDaysByCode,
    clientChaseByCode,
    activeRoundStartedAt,
    vendorPeople,
    purchaserPeople,
    currentUserImage: me?.image ?? null,
  };
}
