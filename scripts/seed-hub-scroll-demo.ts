// scripts/seed-hub-scroll-demo.ts
//
// STAGING-ONLY synthetic demo data for reviewing Future Glass Hub long-list
// (scroll) behaviour on the EXISTING account ellis@thesalesprogressor.co.uk.
//
// ellis@ is an internal "sales_progressor" + hybrid admin → the Hub resolves
// `internalMode: "admin_all"`, so its Enquiries/Surveys tabs show TSP's own
// OUTSOURCED book (serviceType="outsourced", progressionBusinessId=null,
// status="active", isDemo=false). Fixtures are built to match that exact scope
// (lib/services/hub.ts getStalledEnquiries / getBookingsToConfirm).
//
// Seeds (all property addresses prefixed "[Hub scroll demo]"):
//   - 16 enquiries that qualify for the Hub Enquiries tab: 8 "gone quiet"
//     (stalled) + 8 "chase again" (lib/enquiries/tracker.ts buckets).
//   - 12 upcoming bookings that qualify for the Hub Surveys tab: 6 surveys
//     (PM9) + 6 valuations (PM6), awaitingBookingConfirmation, eventDate 3-14d out.
//   - 1 diary event for TODAY (expectedExchangeDate = today) ONLY if the Hub
//     diary is currently empty for this account.
//
// SAFETY — fixtures can NEVER trigger a real email / SMS / automated chase:
//   - every fixture transaction has enquiryChasePaused=true + clientEmailsPaused=true
//     → excluded from BOTH enquiry chase cron queries (lib/enquiries/chase.ts,
//     raise-chase.ts) before any send OR escalation;
//   - the dedicated fixture Agency has all chase flags disabled;
//   - every synthetic contact uses an @example.com address, which
//     isNonDeliverableRecipient (lib/email.ts) drops before SendGrid;
//   - bookings are awaiting-confirmation with future eventDates, so no
//     booking-reminder email fires; there is no SMS/WhatsApp path for these.
//
// Guards: refuses to run unless DATABASE_URL is the known STAGING Supabase ref;
// hard-refuses the known PROD ref. Idempotent: skips any fixture whose address
// already exists. Preserves all existing records + permissions.
//
// Run (seed):     npx tsx scripts/seed-hub-scroll-demo.ts
// Run (cleanup):  npx tsx scripts/seed-hub-scroll-demo.ts --cleanup
//
// Status: untracked staging utility (NOT committed / NOT deployed — app code is
// kept separate from this seed, per the request). Register in
// docs/SCRIPTS_REGISTRY.md only if you decide to commit it (Law 15).
// Lifetime: throwaway staging demo — run --cleanup after the Hub scroll review.

import { config as loadEnv } from "dotenv";
import { PrismaClient, type Prisma } from "@prisma/client";

loadEnv({ path: process.env.SEED_ENV_PATH || "c:/Users/ellis/Downloads/Sales Prog App/full/.env" });

const STAGING_REF = "etidawkbqctarmsdjoxp";
const PROD_REF = "gmkfustgwipgihpmpjpr";
const PREFIX = "[Hub scroll demo]";
const ELLIS_EMAIL = "ellis@thesalesprogressor.co.uk";
const AGENCY_NAME = "[Hub scroll demo] Agency";

const url = process.env.DATABASE_URL || "";
const ref = (url.match(/postgres\.([a-z0-9]+)/) || url.match(/db\.([a-z0-9]+)\.supabase/) || [])[1] || "(none)";
const host = (url.match(/@([^:/?]+)/) || [])[1] || "(none)";
if (ref === PROD_REF) { console.error(`REFUSING: DATABASE_URL is PRODUCTION (ref=${ref}).`); process.exit(2); }
if (ref !== STAGING_REF) { console.error(`REFUSING: DATABASE_URL is not the known staging ref (ref=${ref}, host=${host}).`); process.exit(2); }
console.log(`✓ confirmed STAGING  (ref=${ref}, host=${host})`);

const CLEANUP = process.argv.includes("--cleanup");
const prisma = new PrismaClient();

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);
const daysFromNow = (n: number) => new Date(Date.now() + n * DAY);

async function cleanup() {
  const txs = await prisma.propertyTransaction.findMany({
    where: { propertyAddress: { startsWith: PREFIX } },
    select: { id: true },
  });
  const ids = txs.map((t) => t.id);
  console.log(`Cleanup: ${ids.length} fixture transactions found.`);
  if (ids.length) {
    const mc = await prisma.milestoneCompletion.deleteMany({ where: { transactionId: { in: ids } } });
    const mv = await prisma.enquiryMovement.deleteMany({ where: { tracker: { transactionId: { in: ids } } } });
    const et = await prisma.enquiryTracker.deleteMany({ where: { transactionId: { in: ids } } });
    const ct = await prisma.contact.deleteMany({ where: { propertyTransactionId: { in: ids } } });
    const tx = await prisma.propertyTransaction.deleteMany({ where: { id: { in: ids } } });
    console.log(`  removed: ${mc.count} completions, ${mv.count} movements, ${et.count} trackers, ${ct.count} contacts, ${tx.count} transactions`);
  }
  const ag = await prisma.agency.deleteMany({ where: { name: AGENCY_NAME } });
  console.log(`  removed: ${ag.count} fixture agency`);
  console.log("Cleanup complete.");
}

async function seed() {
  const ellis = await prisma.user.findUnique({ where: { email: ELLIS_EMAIL }, select: { id: true, role: true } });
  if (!ellis) throw new Error(`User ${ELLIS_EMAIL} not found on staging.`);
  console.log(`ellis@ id=${ellis.id} role=${ellis.role}`);

  const defs = await prisma.milestoneDefinition.findMany({ where: { code: { in: ["PM6", "PM9"] } }, select: { id: true, code: true } });
  const PM6 = defs.find((d) => d.code === "PM6")?.id; // valuation
  const PM9 = defs.find((d) => d.code === "PM9")?.id; // survey
  if (!PM6 || !PM9) throw new Error("PM6/PM9 milestone definitions missing on staging.");

  // Dedicated, clearly-labelled fixture agency (chase fully disabled) to own the
  // outsourced files. Keeps fixtures isolated + cleanly removable; touches no real agency.
  const agency = await prisma.agency.upsert({
    where: { id: (await prisma.agency.findFirst({ where: { name: AGENCY_NAME }, select: { id: true } }))?.id ?? "__none__" },
    update: {},
    create: {
      name: AGENCY_NAME,
      chaseEmailsEnabled: false,
      solicitorChaseEnabled: false,
      enquiryReplyChaseEnabled: false,
      enquiryRaiseChaseEnabled: false,
    },
    select: { id: true },
  });
  console.log(`fixture agency id=${agency.id}`);

  // Common scope so each file shows in ellis's admin_all Hub + is inert to chasing.
  const scope = {
    agencyId: agency.id,
    serviceType: "outsourced" as const,
    status: "active" as const,
    isDemo: false,
    progressionBusinessId: null,
    agentUserId: ellis.id,
    assignedUserId: ellis.id,
    enquiryChasePaused: true,
    clientEmailsPaused: true,
  };

  async function upsertTx(address: string, extra: Prisma.PropertyTransactionUncheckedCreateInput) {
    const existing = await prisma.propertyTransaction.findFirst({ where: { propertyAddress: address }, select: { id: true } });
    if (existing) { console.log(`  skip (exists): ${address}`); return { id: existing.id, created: false }; }
    const row = await prisma.propertyTransaction.create({ data: { propertyAddress: address, ...scope, ...extra }, select: { id: true } });
    return { id: row.id, created: true };
  }

  async function addContact(txId: string, name: string) {
    const exists = await prisma.contact.findFirst({ where: { propertyTransactionId: txId, roleType: "purchaser" }, select: { id: true } });
    if (exists) return exists.id;
    const c = await prisma.contact.create({
      data: { propertyTransactionId: txId, name, roleType: "purchaser", email: `fixture+${txId.slice(-6)}@example.com` },
      select: { id: true },
    });
    return c.id;
  }

  const STREETS = ["Elm Grove", "Oak Rise", "Beech Close", "Cedar Way", "Maple Court", "Willow Lane", "Birch Mews", "Hazel Walk",
    "Rowan Drive", "Aspen Row", "Linden Gardens", "Chestnut Avenue", "Sycamore Terrace", "Juniper Close", "Alder Green", "Poplar Hill"];
  const TOWNS = ["Bristol, BS6", "Bath, BA1", "Cardiff, CF10", "Exeter, EX1", "Bedminster, BS3", "Clifton, BS8"];

  // ── 16 enquiries: 8 gone-quiet (stalled) + 8 chase-again ──────────────────
  let stalled = 0, chaseAgain = 0;
  for (let i = 0; i < 16; i++) {
    const n = String(i + 1).padStart(2, "0");
    const address = `${PREFIX} Enquiry ${n}, ${i + 1} ${STREETS[i % STREETS.length]}, ${TOWNS[i % TOWNS.length]} ${n}AA`;
    const goneQuiet = i < 8;
    const { id, created } = await upsertTx(address, {
      purchasePrice: (350_000 + i * 5_000) * 100,
      createdAt: daysAgo(40),
      lastActivityAt: daysAgo(goneQuiet ? 25 : 7),
    } as Prisma.PropertyTransactionUncheckedCreateInput);
    if (created) {
      if (goneQuiet) {
        // Gone quiet: never chased/touched, opened > 13 working days ago.
        await prisma.enquiryTracker.create({ data: {
          transactionId: id, currentlyWith: i % 2 ? "buyer_solicitor" : "seller_solicitor",
          openedAt: daysAgo(25), lastMovementAt: daysAgo(25),
          lastChasedAt: null, lastTouchAt: null, snoozedUntil: null, awaitingPackAt: null, closedAt: null, chaseCount: 0,
        } });
        stalled++;
      } else {
        // Chase again: chased ~7d ago (leash of 2 working days elapsed), not resting.
        await prisma.enquiryTracker.create({ data: {
          transactionId: id, currentlyWith: i % 2 ? "buyer_solicitor" : "seller_solicitor",
          openedAt: daysAgo(30), lastMovementAt: daysAgo(25), lastChasedAt: daysAgo(7),
          lastTouchAt: null, snoozedUntil: null, awaitingPackAt: null, closedAt: null, chaseCount: 1,
        } });
        chaseAgain++;
      }
      await addContact(id, `Demo Buyer ${n}`);
    }
  }
  console.log(`Enquiries seeded this run: ${stalled} gone-quiet, ${chaseAgain} chase-again`);

  // ── 12 upcoming bookings: 6 surveys (PM9) + 6 valuations (PM6) ─────────────
  let surveys = 0, valuations = 0;
  for (let i = 0; i < 12; i++) {
    const n = String(i + 1).padStart(2, "0");
    const isSurvey = i < 6;
    const address = `${PREFIX} Booking ${n}, ${i + 1} ${STREETS[(i + 3) % STREETS.length]}, ${TOWNS[(i + 2) % TOWNS.length]} ${n}BB`;
    const { id, created } = await upsertTx(address, {
      purchasePrice: (400_000 + i * 7_500) * 100,
      createdAt: daysAgo(20),
      lastActivityAt: daysAgo(2),
    } as Prisma.PropertyTransactionUncheckedCreateInput);
    if (created) {
      const contactId = await addContact(id, `Demo Buyer B${n}`);
      await prisma.milestoneCompletion.create({ data: {
        transactionId: id, milestoneDefinitionId: isSurvey ? PM9 : PM6,
        state: "complete", awaitingBookingConfirmation: true,
        eventDate: daysFromNow(3 + i), buyerRoundId: null,
        confirmedByContactId: contactId, completedById: ellis.id, completedAt: daysAgo(1),
      } });
      if (isSurvey) surveys++; else valuations++;
    }
  }
  console.log(`Bookings seeded this run: ${surveys} surveys, ${valuations} valuations`);

  // ── 1 diary event for today, only if the Hub diary is currently empty ──────
  const t0 = new Date(); t0.setHours(0, 0, 0, 0); const t1 = new Date(t0); t1.setDate(t1.getDate() + 1);
  const tspOutsourced: Prisma.PropertyTransactionWhereInput = {
    serviceType: "outsourced", AND: [{ OR: [{ progressionBusinessId: null }, { progressionBusiness: { isTsp: true } }] }],
  };
  const realDiaryToday =
    (await prisma.propertyTransaction.count({ where: { ...tspOutsourced, status: "active", isDemo: false, expectedExchangeDate: { gte: t0, lt: t1 }, propertyAddress: { not: { startsWith: PREFIX } } } })) +
    (await prisma.propertyTransaction.count({ where: { ...tspOutsourced, status: "completed", completionDate: { gte: t0, lt: t1 }, propertyAddress: { not: { startsWith: PREFIX } } } }));
  const diaryAddress = `${PREFIX} Diary event today, 1 Exchange Street, Bristol, BS1 1ZZ`;
  const diaryExists = await prisma.propertyTransaction.findFirst({ where: { propertyAddress: diaryAddress }, select: { id: true } });
  if (realDiaryToday > 0) {
    console.log(`Diary: ${realDiaryToday} real diary event(s) today — NOT adding a synthetic one.`);
  } else if (diaryExists) {
    console.log("Diary: synthetic diary event already present — skip.");
  } else {
    const today = new Date(); today.setHours(12, 0, 0, 0);
    await upsertTx(diaryAddress, {
      purchasePrice: 525_000 * 100, createdAt: daysAgo(60), lastActivityAt: daysAgo(1),
      expectedExchangeDate: today, overridePredictedDate: today,
    } as Prisma.PropertyTransactionUncheckedCreateInput);
    console.log("Diary: added 1 synthetic exchange-today diary event.");
  }

  console.log("\nSeed complete.");
}

void (async () => {
  try {
    if (CLEANUP) await cleanup(); else await seed();
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
})();
