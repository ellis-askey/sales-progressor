// scripts/phase4-4c-seed-staging.ts
//
// Seeds ONE synthetic staging fixture for the Batch-4C native acceptance pass: a sale under the
// already-MCP-enabled d8-fifty-agency with a buyer-logged PROVISIONAL survey (PM9) booking and a
// provisional lender-valuation (PM6) booking, so confirm → reschedule → release can be exercised
// sequentially on one fixture by one account (d8-director@d8fifty.staging). Idempotent: re-running
// resets the fixture. Synthetic data only; no production, no real comms (delivery mode = intercept).
//
//   Run with the STAGING DATABASE_URL injected (see docs 58/60).
//   node --import tsx scripts/phase4-4c-seed-staging.ts
//
// SCRIPTS_REGISTRY: Phase 4 Batch 4C native-acceptance fixture; retain until 4C accepted; delete after.
// Author: Connected Intelligence. Date: 2026-12-23.
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const SALE_ID = "p4c-booking-sale";
const AGENCY = "d8-fifty-agency";
const ACTOR = "d8-fifty-director";

async function main() {
  const ag = await prisma.agency.findUnique({ where: { id: AGENCY }, select: { id: true, mcpEnabled: true } });
  if (!ag) throw new Error(`Agency ${AGENCY} not found on this database — are you pointed at staging?`);

  const pm9 = await prisma.milestoneDefinition.findUnique({ where: { code: "PM9" }, select: { id: true } });
  const pm6 = await prisma.milestoneDefinition.findUnique({ where: { code: "PM6" }, select: { id: true } });
  if (!pm9 || !pm6) throw new Error("PM9/PM6 milestone definitions missing");

  // Reset any prior fixture (idempotent).
  await prisma.milestoneCompletion.deleteMany({ where: { transactionId: SALE_ID } });
  await prisma.propertyTransaction.deleteMany({ where: { id: SALE_ID } });

  await prisma.propertyTransaction.create({
    data: {
      id: SALE_ID,
      propertyAddress: "7 Booking Way, Testington TE5 2BK",
      agencyId: AGENCY,
      status: "active",
      isDemo: false,
      serviceType: "outsourced",     // exercises the agent booking-day diary path (intercepted)
      assignedUserId: ACTOR,
      agentUserId: ACTOR,
      purchasePrice: 275000,
      tenure: "freehold",
      purchaseType: "mortgage",
    },
  });

  const future = (days: number) => { const d = new Date("2027-03-01T00:00:00.000Z"); d.setUTCDate(d.getUTCDate() + days); return d; };
  // Buyer-logged provisional bookings: state complete + awaiting our confirmation + comms held.
  await prisma.milestoneCompletion.create({
    data: { transactionId: SALE_ID, milestoneDefinitionId: pm9.id, state: "complete", awaitingBookingConfirmation: true, eventDate: future(14), confirmedByPortal: true },
  });
  await prisma.milestoneCompletion.create({
    data: { transactionId: SALE_ID, milestoneDefinitionId: pm6.id, state: "complete", awaitingBookingConfirmation: true, eventDate: future(21), confirmedByPortal: true },
  });

  console.log(JSON.stringify({
    saleId: SALE_ID,
    address: "7 Booking Way, Testington TE5 2BK",
    agency: AGENCY,
    mcpEnabled: ag.mcpEnabled,
    actor: "d8-director@d8fifty.staging",
    provisional: { PM9: { eventDate: future(14).toISOString().slice(0, 10) }, PM6: { eventDate: future(21).toISOString().slice(0, 10) } },
  }, null, 2));
}
main().catch((e) => { console.error(e.message || e); process.exit(1); }).finally(() => prisma.$disconnect());
