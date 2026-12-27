import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getDefaultCard } from "@/lib/stripe";

export class AgencyCardRequired extends Error {
  constructor() {
    super("Add a payment card before starting another sale.");
  }
}

// Resolve Stripe before holding the transaction lock. A customer ID alone is
// insufficient, e.g. a customer who abandoned card setup.
export async function readEnrolment(agencyId: string) {
  const offer = await prisma.agencyExchangeOffer.findUnique({
    where: { agencyId },
    select: { agency: { select: { feeTier: true, stripeCustomerId: true } } },
  });
  if (!offer || offer.agency.feeTier !== "standard") return null;
  const customer = offer.agency.stripeCustomerId;
  const card = customer ? await getDefaultCard(customer) : null;
  return { customer: card && Date.UTC(card.expYear, card.expMonth) > Date.now() ? customer : null };
}

export async function requireCardForAdditionalSale(
  db: Prisma.TransactionClient,
  agencyId: string,
  verified: string | null,
) {
  // Concurrent first sales with different addresses must contend for the same place.
  const [offer] = await db.$queryRaw<
    { awardedSaleId: string | null }[]
  >`SELECT "awardedSaleId" FROM "AgencyExchangeOffer" WHERE "agencyId" = ${agencyId} FOR UPDATE`;
  if (!offer) throw new Error("Unable to verify agency billing");
  if (verified && (await db.agency.count({ where: { id: agencyId, stripeCustomerId: verified } }))) return;
  if (
    offer.awardedSaleId ||
    (await db.propertyTransaction.count({
      where: { agencyId, isDemo: false, progressionBusinessId: null, status: { in: ["active", "on_hold"] } },
    }))
  )
    throw new AgencyCardRequired();
}

// Called inside the milestone transaction. Conditional update elects just one
// winner even if two different properties exchange concurrently.
export async function claimFirstExchange(
  db: Prisma.TransactionClient,
  agencyId: string,
  id: string,
  now: Date,
) {
  await db.agencyExchangeOffer.updateMany({
    where: { agencyId, awardedSaleId: null },
    data: { awardedSaleId: id, awardedAt: now },
  });
  const offer = await db.agencyExchangeOffer.findUniqueOrThrow({ where: { agencyId } });
  if (offer.awardedSaleId !== id) return false;
  await db.propertyTransaction.updateMany({
    where: { id, billedAtExchange: null },
    data: { freeOnExchange: true },
  });
  return true;
}
