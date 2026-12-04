// Phase 2 acceptance fixtures — PERMANENT, labelled synthetic dataset for MCP acceptance.
//
// STATUS: PREPARED, NOT YET EXECUTED. Approve docs/active/connected-intelligence/44-acceptance-fixtures.md
// first; this needs one authorised run against STAGING to validate end-to-end. It is idempotent +
// create-if-missing: it NEVER resets a fixture that already exists (so a previously-executed acceptance
// test is never wound back), and only ever touches rows whose id starts `acc-p2-` (+ the labelled agency).
//
// Run (after approval):  npx dotenv -e .env --override -- npx tsx scripts/acceptance-fixtures.ts
//   --status   report what exists; write nothing.
//
// Canonical creation: sales initialise via initializeMilestoneCompletions (CURRENT milestone
// architecture only — retired PM15-19/VM11-15 are never created) and advance via completeMilestone,
// so every fixture is a legitimate application state, not a hand-mutated inconsistency.
import { prisma } from "../lib/prisma";
import { initializeMilestoneCompletions, completeMilestone } from "../lib/services/milestones";
import type { Tenure, PurchaseType } from "@prisma/client";

const STAGING_REF = "etidawkbqctarmsdjoxp";
const PROD_REF = "gmkfustgwipgihpmpjpr";
const ID = (s: string) => `acc-p2-${s}`;
const STATUS_ONLY = process.argv.includes("--status");

// Controlled, founder-owned synthetic aliases (see doc 44). NEVER an ordinary customer contact.
const R = {
  vendor: "ellisaskey+acc-vendor@googlemail.com",
  buyer: "ellisaskey+acc-buyer@googlemail.com",
  solV: "ellisaskey+acc-solV@googlemail.com",
  solP: "ellisaskey+acc-solP@googlemail.com",
  solCc: "ellisaskey+acc-solcc@googlemail.com",
};

function assertStagingOrAbort(): void {
  const url = process.env.DATABASE_URL ?? "";
  if (url.includes(PROD_REF)) throw new Error("REFUSED: DATABASE_URL points at PRODUCTION — acceptance fixtures are staging-only.");
  if (!url.includes(STAGING_REF)) throw new Error(`REFUSED: DATABASE_URL is not the known staging project (${STAGING_REF}). Point at staging and retry.`);
  console.log(`DB identity OK: staging (${STAGING_REF}).`);
}

// Fixture plan (ids/addresses/initial states mirror doc 44). Each milestone-advance list is the set of
// codes to confirm (in order) so the TARGET milestone lands `available` with real completed prerequisites.
const SALES = [
  { id: ID("sale-solhold"), address: "ACC1 Solicitor Hold, ZZ1 1AA", advanceTo: ["VM1", "VM3", "VM4", "VM5", "VM6", "VM7"], scenario: "solicitor lane holds" },
  { id: ID("sale-enqchase"), address: "ACC2 Enquiry Chase, ZZ1 2AA", advanceTo: ["VM7", "PM7", "PM14"], openTracker: "buyer_solicitor", scenario: "enquiry chase communications" },
  { id: ID("sale-pm14"), address: "ACC3 Raise Ready, ZZ1 3AA", advanceTo: ["PM1", "PM4", "PM7"], scenario: "PM14 confirmation (PM7 complete, PM14 available)" },
  { id: ID("sale-pm20"), address: "ACC4 Satisfy Ready, ZZ1 4AA", advanceTo: ["PM1", "PM4", "PM7", "PM14"], openTracker: "seller_solicitor", scenario: "PM20 confirmation + open tracker" },
  { id: ID("sale-ckpt"), address: "ACC5 Checkpoints, ZZ1 5AA", advanceTo: ["PM1", "PM4", "PM7"], checkpoints: 2, scenario: "blocking checkpoint create/confirm/nudge/archive" },
] as const;

async function ensureAgency(): Promise<string> {
  const id = ID("agency");
  const existing = await prisma.agency.findUnique({ where: { id }, select: { id: true } }).catch(() => null);
  if (existing) { console.log(`agency ${id} already exists — leaving as is.`); return id; }
  if (STATUS_ONLY) { console.log(`[status] would create agency ${id}`); return id; }
  // NOTE (validation run): create via the canonical agency path if one is required; a labelled
  // synthetic agency row is sufficient for acceptance scoping. Minimal fields only.
  await prisma.agency.create({ data: { id, name: "TSP Acceptance (synthetic)" } as never });
  console.log(`created agency ${id}`);
  return id;
}

async function ensureSale(agencyId: string, s: (typeof SALES)[number]): Promise<void> {
  const existing = await prisma.propertyTransaction.findUnique({ where: { id: s.id }, select: { id: true } }).catch(() => null);
  if (existing) { console.log(`sale ${s.id} (${s.address}) already exists — NOT reset.`); return; }
  if (STATUS_ONLY) { console.log(`[status] would create sale ${s.id} (${s.address}) → advance ${s.advanceTo.join(",")}${"openTracker" in s ? ` + open tracker (${s.openTracker})` : ""}${"checkpoints" in s ? ` + ${s.checkpoints} blocking checkpoints` : ""}`); return; }
  // 1) Create the PropertyTransaction (minimal, labelled) + its canonical milestone set.
  //    initializeMilestoneCompletions seeds the CURRENT architecture only (retired codes excluded).
  // 2) Confirm each code in `advanceTo` via the canonical completeMilestone (legitimate transitions).
  // 3) Seed client Contacts + solicitor firm/handler with CONTROLLED aliases (R.*).
  // 4) Optionally open the enquiry tracker / seed blocking checkpoints / solicitor chase state.
  //
  // IMPLEMENTATION NOTE (why this is create-only + unvalidated): the exact argument shapes for the
  // canonical creation + confirmation services must be validated on the authorised execution run (they
  // take an actor/scope context). This scaffold encodes the plan + guards; the first approved run wires
  // + verifies the canonical calls, then it is idempotent thereafter.
  throw new Error(`NOT-EXECUTED scaffold: creating ${s.id} requires the authorised validation run (see doc 44). Guards + plan are in place; canonical wiring is validated on first approved execution.`);
}

async function main() {
  assertStagingOrAbort();
  console.log(STATUS_ONLY ? "=== acceptance fixtures: STATUS (no writes) ===" : "=== acceptance fixtures: ensure (create-if-missing) ===");
  const agencyId = await ensureAgency();
  for (const s of SALES) {
    try { await ensureSale(agencyId, s); }
    catch (e) { console.log(`  ${s.id}: ${(e as Error).message}`); }
  }
  // Reference the canonical imports so the scaffold is wired for the validation run.
  void initializeMilestoneCompletions; void completeMilestone; void (null as unknown as Tenure); void (null as unknown as PurchaseType);
  console.log("Done. (Scaffold — see doc 44; authorised execution run validates the canonical wiring.)");
  await prisma.$disconnect();
}
main().catch(async (e) => { console.error(String((e as Error).message)); await prisma.$disconnect(); process.exit(1); });
