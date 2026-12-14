// Isolated e2e ENQUIRIES-audit fixtures — additive, run ONLY by the ENQUIRIES
// canonical-acceptance path (scripts/e2e-isolated.mjs, ENQUIRIES_CANONICAL_AUDIT=1),
// AFTER scripts/e2e-fixtures.ts. Kept SEPARATE from e2e-fixtures.ts so the ordinary
// isolated regression (and any concurrent workstream touching that file) is untouched
// and so the enquiry-loop seeding runs only for the signed-in Future Glass Enquiries
// browser matrix.
//
// What it does (all through the canonical lifecycle, never a hand-assembled shortcut):
//   1. Pins the seeded Hartwell director (alex@hartwellpartners.co.uk) as the account
//      the Future Glass Enquiries page renders for — opts them in via the real
//      agentPreferences.experimentalAppearance flag (so getExperimentalAppearanceState
//      resolves `enabled=true` once the orchestrator pins FUTUREGLASS_AUTHORIZED_USER_ID
//      to this id). This is TEST-ONLY appearance seeding, NOT a production cutover: no
//      ENQUIRIES_FG_CUTOVER flag is created or read.
//   2. Opens >= 2 open EnquiryTracker loops on the director's agency's SELF-MANAGED
//      sales via syncEnquiryTracker("VM10") — the same function the milestone engine
//      calls when enquiries are received — so the Enquiries list renders POPULATED
//      (summary RatioMeter, property queue, solicitor ownership, action cluster).
//   3. Flips one loop to the buyer's solicitor via logEnquiryMovement (canonical
//      movement path) so the RatioMeter shows BOTH segments (coral seller / info buyer).
//   4. Assigns a real SolicitorFirm + handler to the sides so SolicitorOwnership renders
//      the canonical role-initial ContactAvatar (not just the Buildings fallback),
//      matching the /dev/canonical specimen.
//
// SAFETY: refuses to run unless DATABASE_URL is a LOOPBACK (embedded) DB.

import { prisma } from "../lib/prisma";
import { syncEnquiryTracker } from "../lib/services/milestones";
import { logEnquiryMovement } from "../lib/enquiries/tracker";

const say = (s: string) => console.log(s);

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (!/@(127\.0\.0\.1|localhost):/.test(url)) {
    throw new Error("REFUSED: e2e-enquiries-fixtures only runs against a loopback embedded DB.");
  }
  say("=== e2e ENQUIRIES-audit fixtures (canonical lifecycle) ===");

  const agency = await prisma.agency.findFirst({ where: { name: "Hartwell & Partners" }, select: { id: true } });
  if (!agency) throw new Error("Hartwell & Partners agency not found — run prisma db seed first.");
  const director = await prisma.user.findUnique({
    where: { email: "alex@hartwellpartners.co.uk" },
    select: { id: true, agentPreferences: true },
  });
  if (!director) throw new Error("seeded director alex@hartwellpartners.co.uk not found.");

  // 1. Opt the director in (the real per-account appearance preference). Paired with
  //    the orchestrator pinning FUTUREGLASS_AUTHORIZED_USER_ID to this id, this makes
  //    getExperimentalAppearanceState → { authorized:true, enabled:true } for them.
  const prefs = (director.agentPreferences && typeof director.agentPreferences === "object")
    ? (director.agentPreferences as Record<string, unknown>)
    : {};
  await prisma.user.update({
    where: { id: director.id },
    data: { agentPreferences: { ...prefs, experimentalAppearance: true } },
  });
  say("  opted the Hartwell director into the experimental appearance (real pref).");

  // 2. Open enquiry loops on the director's agency SELF-MANAGED sales (canonical path).
  const sales = await prisma.propertyTransaction.findMany({
    where: { agencyId: agency.id, serviceType: "self_managed", status: "active", isDemo: false },
    select: { id: true, propertyAddress: true },
    orderBy: { propertyAddress: "asc" },
    take: 4,
  });
  if (sales.length < 2) throw new Error(`need >= 2 self-managed Hartwell sales to open enquiry loops; found ${sales.length}.`);

  // 4 (setup): one shared solicitor firm + two handlers, assigned to the sides so the
  // ownership panel shows the canonical role-initial avatars. Idempotent by firm name.
  const firm = await prisma.solicitorFirm.upsert({
    where: { name: "Hartwell Conveyancing (e2e)" },
    update: {},
    create: { name: "Hartwell Conveyancing (e2e)" },
  });
  const sellerHandler = await prisma.solicitorContact.create({
    data: { firmId: firm.id, name: "Morgan Avery", phone: "01632 960001", email: "morgan.avery@hartwell-conveyancing.test" },
  });
  const buyerHandler = await prisma.solicitorContact.create({
    data: { firmId: firm.id, name: "Riley Chen", phone: "01632 960002", email: "riley.chen@hartwell-conveyancing.test" },
  });

  let opened = 0;
  for (const [index, sale] of sales.entries()) {
    await syncEnquiryTracker(sale.id, "VM10"); // canonical: "enquiries received" opens the loop
    // Assign solicitors to both sides so SolicitorOwnership renders the full panel.
    await prisma.propertyTransaction.update({
      where: { id: sale.id },
      data: {
        vendorSolicitorFirmId: firm.id, vendorSolicitorContactId: sellerHandler.id,
        purchaserSolicitorFirmId: firm.id, purchaserSolicitorContactId: buyerHandler.id,
      },
    });
    // Flip the SECOND loop to the buyer's solicitor via the canonical movement path so
    // the summary RatioMeter renders both segments (one with sellers, one with buyers).
    if (index === 1) {
      await logEnquiryMovement({
        transactionId: sale.id,
        flipsCourtTo: "buyer_solicitor",
        kind: "replies_sent",
        note: "Replies issued in full",
        createdByUserId: director.id,
      });
    }
    opened++;
    say(`  opened enquiry loop on "${sale.propertyAddress}" [${sale.id}]${index === 1 ? " (flipped to buyer's solicitor)" : ""}`);
  }
  say(`  opened ${opened} enquiry loops across the Hartwell self-managed book.`);

  // Emit the director id for the orchestrator to pin as FUTUREGLASS_AUTHORIZED_USER_ID.
  say(`[enquiries-fixtures] DIRECTOR_ID=${director.id}`);
  say("=== e2e ENQUIRIES-audit fixtures ready ===");
}

main().then(() => prisma.$disconnect()).catch(async (e) => {
  console.error("[e2e-enquiries-fixtures] FATAL:", e.message);
  await prisma.$disconnect();
  process.exit(1);
});
