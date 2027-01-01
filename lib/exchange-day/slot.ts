import { prisma } from "@/lib/prisma";
import { isExchangeDayActive } from "@/lib/services/exchange-day";

type SlotField = "exchangeDayMorningEmailAt" | "exchangeDayMiddayEmailAt" | "exchangeDayAfternoonEmailAt"
  | "exchangeDayClientMorningEmailAt" | "exchangeDayClientAuthorityEmailAt";
type Activation = {
  id: string;
  agencyId: string;
  assignedUserId: string | null;
  agentUserId: string | null;
  progressionBusinessId: string | null;
  activeBuyerRoundId: string | null;
  exchangeDayStartedAt: Date | null;
  exchangeDayCancelledAt: Date | null;
  exchangedAt: Date | null;
  completionDate: Date | null;
  propertyAddress: string;
};

// A candidate read is not a claim. Match this precise activation and
// its original unsent value in one update, before contacting anyone.
export function activationWhere(tx: Activation) {
  return {
    id: tx.id, isDemo: false, status: "active" as const, exchangedAt: null,
    agencyId: tx.agencyId, progressionBusinessId: tx.progressionBusinessId,
    assignedUserId: tx.assignedUserId, agentUserId: tx.agentUserId, activeBuyerRoundId: tx.activeBuyerRoundId,
    propertyAddress: tx.propertyAddress, completionDate: tx.completionDate,
    exchangeDayStartedAt: tx.exchangeDayStartedAt, exchangeDayCancelledAt: tx.exchangeDayCancelledAt,
  };
}

export async function claimExchangeSlot<K extends SlotField>(
  tx: Activation & Record<K, Date | null>, field: K, now: Date,
) {
  if (!tx.exchangeDayStartedAt || !isExchangeDayActive(tx, now)) return false;
  const stamp = tx[field];
  if (stamp && stamp >= tx.exchangeDayStartedAt) return false;
  try {
    const result = await prisma.propertyTransaction.updateMany({
      where: { ...activationWhere(tx), [field]: stamp }, data: { [field]: now },
    });
    return result.count === 1;
  } catch {
    // A failed claim sends nothing. A later cron tick can still claim it.
    console.error("[exchange-day] Could not claim slot", tx.id, field);
    return false;
  }
}
