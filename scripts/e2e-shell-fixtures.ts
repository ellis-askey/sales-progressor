// Isolated e2e SHELL-audit fixtures — additive, run ONLY by the SHELL canonical-
// acceptance path (scripts/e2e-isolated.mjs, SHELL_CANONICAL_AUDIT=1), AFTER
// scripts/e2e-fixtures.ts. Kept SEPARATE from scripts/e2e-enquiries-fixtures.ts
// (which is an in-flight, uncommitted file owned by the Enquiries workstream — we
// do NOT edit it) so neither the ordinary isolated regression nor that workstream
// is touched.
//
// Purpose: isolate the PURE application-shell cutover. The Future Glass SHELL (top
// + left nav) is active for an authorised, non-impersonating identity when
// SHELL_FG_CUTOVER is on (set by the orchestrator) — INDEPENDENT of any page's
// CONTENT cutover and independent of the per-account opt-in preference. To exercise
// that honestly we need a seeded agency director who is:
//   • PINNED as the authorised identity (the orchestrator pins
//     FUTUREGLASS_AUTHORIZED_USER_ID to the id this script emits), and
//   • NOT opted into the experimental appearance preference — so every page that
//     gates its CONTENT on the opt-in (`enabled`) or on its own page cutover (which
//     the orchestrator deliberately leaves unset) keeps rendering its CURRENT
//     content inside the Future Glass shell.
//
// What it does (all through the canonical lifecycle, never a hand-assembled shortcut):
//   1. Resolves the seeded Hartwell director (alex@hartwellpartners.co.uk) and
//      DEFENSIVELY ensures their experimentalAppearance preference is NOT set to
//      true (so content stays Current — this is the whole point of the shell audit).
//   2. Opens >= 2 open EnquiryTracker loops on the director's agency's SELF-MANAGED
//      sales via syncEnquiryTracker("VM10") — the same function the milestone engine
//      calls when enquiries are received — so cut-over and non-cut-over pages have
//      real content and nav badges to render inside the shell.
//   3. Emits the director id for the orchestrator to pin as the authorised identity.
//
// SAFETY: refuses to run unless DATABASE_URL is a LOOPBACK (embedded) DB.

import { prisma } from "../lib/prisma";
import { syncEnquiryTracker } from "../lib/services/milestones";

const say = (s: string) => console.log(s);

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (!/@(127\.0\.0\.1|localhost):/.test(url)) {
    throw new Error("REFUSED: e2e-shell-fixtures only runs against a loopback embedded DB.");
  }
  say("=== e2e SHELL-audit fixtures (pure shell cutover; opt-in OFF) ===");

  const agency = await prisma.agency.findFirst({ where: { name: "Hartwell & Partners" }, select: { id: true } });
  if (!agency) throw new Error("Hartwell & Partners agency not found — run prisma db seed first.");
  const director = await prisma.user.findUnique({
    where: { email: "alex@hartwellpartners.co.uk" },
    select: { id: true, agentPreferences: true },
  });
  if (!director) throw new Error("seeded director alex@hartwellpartners.co.uk not found.");

  // 1. Ensure the opt-in is NOT set. A fresh seed has no experimentalAppearance key,
  //    but strip it defensively so the shell audit is never contaminated by a stale
  //    true — the shell must be active PURELY from SHELL_FG_CUTOVER, not the pref.
  const prefs = (director.agentPreferences && typeof director.agentPreferences === "object")
    ? { ...(director.agentPreferences as Record<string, unknown>) }
    : {};
  if ("experimentalAppearance" in prefs) {
    delete prefs.experimentalAppearance;
    await prisma.user.update({ where: { id: director.id }, data: { agentPreferences: prefs } });
    say("  stripped a stale experimentalAppearance pref (opt-in stays OFF for the shell audit).");
  } else {
    say("  director has no experimentalAppearance pref (opt-in OFF, as required).");
  }

  // 2. Open enquiry loops on the director's agency SELF-MANAGED sales (canonical path)
  //    so pages have real content + nav badges to render inside the Future Glass shell.
  const sales = await prisma.propertyTransaction.findMany({
    where: { agencyId: agency.id, serviceType: "self_managed", status: "active", isDemo: false },
    select: { id: true, propertyAddress: true },
    orderBy: { propertyAddress: "asc" },
    take: 3,
  });
  if (sales.length < 2) throw new Error(`need >= 2 self-managed Hartwell sales to open enquiry loops; found ${sales.length}.`);

  let opened = 0;
  for (const sale of sales) {
    await syncEnquiryTracker(sale.id, "VM10"); // canonical: "enquiries received" opens the loop
    opened++;
    say(`  opened enquiry loop on "${sale.propertyAddress}" [${sale.id}]`);
  }
  say(`  opened ${opened} enquiry loops across the Hartwell self-managed book.`);

  // Emit the director id for the orchestrator to pin as FUTUREGLASS_AUTHORIZED_USER_ID.
  say(`[shell-fixtures] DIRECTOR_ID=${director.id}`);
  say("=== e2e SHELL-audit fixtures ready ===");
}

main().then(() => prisma.$disconnect()).catch(async (e) => {
  console.error("[e2e-shell-fixtures] FATAL:", e.message);
  await prisma.$disconnect();
  process.exit(1);
});
