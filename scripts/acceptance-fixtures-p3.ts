// Phase 3 acceptance fixtures — PURPOSE-BUILT, labelled synthetic dataset for the native MCP
// acceptance of Phase-3 write capabilities. STAGING-ONLY, idempotent, create-if-missing (never resets
// an existing fixture), controlled founder-owned aliases, ZZ3 postcodes, "(ACC P3)" labels. Every sale
// is a legitimate canonical state (createTransaction + initializeMilestoneCompletions + canonical
// contact/chain inserts) — never a hand-mutated inconsistency (the Phase-2 lesson). NO external
// communication or payment can occur: self-managed creates fire no intro email; chains are created with
// NO auto-invite; the £5 path is NOT triggered here (the external-business create is driven during
// acceptance). Directory/agency/business/user rows are simple canonical inserts with fixed acc-p3 ids;
// SALES are keyed/idempotent by ADDRESS (createTransaction mints its own id — we never rename a PK).
//
//   Status (no writes):  DATABASE_URL=<staging session pooler> npm run acceptance:p3-fixtures -- --status
//   Build:               DATABASE_URL=<staging session pooler> npm run acceptance:p3-fixtures
//
// SCRIPTS_REGISTRY: dev tooling for Connected-Intelligence Phase 3 native acceptance fixtures.
// Reusable (not one-shot). Delete when the acceptance programme retires. Author: Connected Intelligence.
// Date: 2026-12-05. STAGING-ONLY; refuses production.

import { prisma } from "../lib/prisma";
import { createTransaction } from "../lib/services/transactions";
import { initializeMilestoneCompletions } from "../lib/services/milestones";
import { createChainV2 } from "../lib/services/chains";
import { randomUUID } from "node:crypto";

const STAGING_REF = "etidawkbqctarmsdjoxp";
const PROD_REF = "gmkfustgwipgihpmpjpr";
const STATUS_ONLY = process.argv.includes("--status");
const ID = (s: string) => `acc-p3-${s}`;
const say = (s: string) => process.stdout.write(s + "\n");

// Established fixtures (resolved by this session's staging audit).
const HARTWELL = "cmpehuy5000002ebfbuh1ns1k"; // Hartwell & Partners (Emily's agency; the acceptance scope)
const EMILY = "cmpehuy7s00052ebfstgttv4m";    // Emily Chen (director; the acceptance identity)

// Controlled, founder-owned synthetic aliases (never a real customer).
const R = {
  vendor: "ellisaskey+acc-p3-vendor@googlemail.com", buyer: "ellisaskey+acc-p3-buyer@googlemail.com",
  solV: "ellisaskey+acc-p3-solV@googlemail.com", solP: "ellisaskey+acc-p3-solP@googlemail.com",
  broker: "ellisaskey+acc-p3-broker@googlemail.com", neighbour: "ellisaskey+acc-p3-neighbour@googlemail.com",
  onward: "ellisaskey+acc-p3-onward@googlemail.com", bizOwner: "ellisaskey+acc-p3-bizowner@googlemail.com",
  client: "ellisaskey+acc-p3-client@googlemail.com",
};

function assertStagingOrAbort(): void {
  const url = process.env.DATABASE_URL ?? "";
  if (url.includes(PROD_REF)) throw new Error("REFUSED: DATABASE_URL points at PRODUCTION — acceptance fixtures are staging-only.");
  if (!url.includes(STAGING_REF)) throw new Error(`REFUSED: DATABASE_URL is not the known staging project (${STAGING_REF}).`);
  say(`DB identity OK: staging (${STAGING_REF}).`);
}

const norm = (a: string) => a.toLowerCase().replace(/\s+/g, " ").trim();
// SALES are idempotent by ADDRESS within the owning agency (never by a forced PK — createTransaction
// mints its own id and renaming a PK would orphan the round/contacts/milestones FKs). Returns the id.
async function ensureSale(label: string, address: string, opts: { withContacts?: boolean; agencyId?: string; agentUserId?: string } = {}): Promise<string | null> {
  const agencyId = opts.agencyId ?? HARTWELL;
  const agentUserId = opts.agentUserId ?? EMILY;
  const rows = await prisma.propertyTransaction.findMany({ where: { agencyId }, select: { id: true, propertyAddress: true, activeBuyerRoundId: true } });
  const found = rows.find((r) => norm(r.propertyAddress) === norm(address));
  if (STATUS_ONLY) { say(`  [status] would ${found ? "verify/backfill" : "create"} sale "${label}" (${address})${opts.withContacts ? " + vendor+buyer contacts" : ""}`); return found?.id ?? null; }
  let realId: string, roundId: string | null;
  if (found) { realId = found.id; roundId = found.activeBuyerRoundId; say(`  sale "${label}" (${address}) exists [${realId}] — verifying seed (idempotent).`); }
  else {
    const tx = await createTransaction({
      propertyAddress: address, agencyId, agentUserId, assignedUserId: undefined, progressedBy: "agent",
      tenure: "freehold", purchaseType: "mortgage", purchasePrice: 39500000, notes: "ACC P3 fixture — synthetic.", // purchasePrice is PENCE → 39,500,000 = £395,000
    } as Parameters<typeof createTransaction>[0]);
    realId = tx.id; roundId = tx.activeBuyerRoundId; say(`  created sale "${label}" (${address}) [${realId}]`);
  }
  // Idempotent seed/backfill: initializeMilestoneCompletions is per-def create-if-missing, so calling it
  // unconditionally self-heals a half-seeded row from an interrupted run (no duplicates).
  await initializeMilestoneCompletions(realId, "freehold", "mortgage", agentUserId, roundId);
  say(`    milestones ensured (${await prisma.milestoneCompletion.count({ where: { transactionId: realId } })}).`);
  if (opts.withContacts && (await prisma.contact.count({ where: { propertyTransactionId: realId, roleType: { in: ["vendor", "purchaser"] } } })) === 0) {
    await prisma.contact.createMany({ data: [
      { propertyTransactionId: realId, name: "Victoria Vendor (ACC P3)", email: R.vendor, phone: "07700900301", roleType: "vendor", isPrincipal: true, portalEligible: true, portalToken: randomUUID() },
      { propertyTransactionId: realId, name: "Peter Purchaser (ACC P3)", email: R.buyer, phone: "07700900302", roleType: "purchaser", isPrincipal: true, portalEligible: true, portalToken: randomUUID(), buyerRoundId: roundId },
    ] });
    say(`    seeded vendor+buyer contacts.`);
  }
  return realId;
}

const txHasChain = async (id: string) => !!(await prisma.propertyTransaction.findUnique({ where: { id }, select: { chainLinkId: true } }))?.chainLinkId;

async function main() {
  assertStagingOrAbort();
  say(STATUS_ONLY ? "\n=== ACC P3 fixtures: STATUS (no writes) ===" : "\n=== ACC P3 fixtures: ensure (create-if-missing) ===");
  const ids: Record<string, string | null> = {};

  // ── 1. Solicitor + broker directory (assign_solicitor / assign_broker target) ──
  say("\n[1] Solicitor + broker directory");
  if (!(await prisma.solicitorFirm.findUnique({ where: { id: ID("solfirm") }, select: { id: true } }).catch(() => null))) {
    if (!STATUS_ONLY) {
      await prisma.solicitorFirm.create({ data: { id: ID("solfirm"), name: "Acceptance Law LLP (ACC P3)" } });
      await prisma.solicitorContact.createMany({ data: [
        { id: ID("sol-handler-v"), firmId: ID("solfirm"), name: "Hannah Handler (ACC P3)", email: R.solV, role: "Partner" },
        { id: ID("sol-handler-p"), firmId: ID("solfirm"), name: "Henry Handler (ACC P3)", email: R.solP, role: "Associate" },
      ] });
    }
    say(`  ${STATUS_ONLY ? "[status] would create" : "created"} SolicitorFirm ${ID("solfirm")} + 2 handlers`);
  } else say(`  SolicitorFirm ${ID("solfirm")} exists.`);
  if (!(await prisma.brokerFirm.findUnique({ where: { id: ID("brokerfirm") }, select: { id: true } }).catch(() => null))) {
    if (!STATUS_ONLY) {
      await prisma.brokerFirm.create({ data: { id: ID("brokerfirm"), name: "Acceptance Mortgages (ACC P3)" } });
      await prisma.brokerContact.create({ data: { id: ID("broker-contact"), firmId: ID("brokerfirm"), name: "Bella Broker (ACC P3)", email: R.broker } });
    }
    say(`  ${STATUS_ONLY ? "[status] would create" : "created"} BrokerFirm ${ID("brokerfirm")} + contact`);
  } else say(`  BrokerFirm ${ID("brokerfirm")} exists.`);

  // ── 2. Manage-target sale (contact edit/reissue + solicitor/broker assign + file assign + portal invite) ──
  say("\n[2] Manage-target sale");
  ids.manage = await ensureSale("manage", "1 Acceptance Way, Hartwell, ZZ3 1AA", { withContacts: true });

  // ── 3. Self-managed create duplicate pair ──
  say("\n[3] Self-managed create duplicate pair");
  ids.dup = await ensureSale("dup", "2 Duplicate Row, Hartwell, ZZ3 2AA");
  say(`  CLEAN address for a successful create (NOT pre-created): "5 Fresh Create Close, Hartwell, ZZ3 5AA"`);

  // ── 4. Unclaimed chain (invite + structure edit/move/remove + grow add/branch/insert = class D) ──
  say("\n[4] Unclaimed chain around a sale");
  ids.chain = await ensureSale("chain", "3 Chain Root, Hartwell, ZZ3 3AA", { withContacts: true });
  if (!STATUS_ONLY && ids.chain && !(await txHasChain(ids.chain))) {
    const chain = await createChainV2({ transactionId: ids.chain, agencyId: HARTWELL, userId: EMILY, stubs: [
      { direction: "above", stubPropertyAddress: "Onward Placeholder, ZZ3 7AA", stubAgencyName: "Neighbour Estates (ACC P3)", stubAgentName: "Nadia Neighbour", stubAgentEmail: R.neighbour, stubAgentPhone: "07700900310", stubNotes: "ACC P3 invite target" },
      { direction: "below", stubPropertyAddress: "", stubAgencyName: "", stubAgentName: null, stubAgentEmail: null, stubAgentPhone: null, stubNotes: "ACC P3 bottom placeholder" },
    ] });
    say(`  created unclaimed chain ${chain.id} (origin claimed + above-stub[email] + below-stub)`);
  } else if (ids.chain) say(`  [status/exists] unclaimed chain around the chain-root sale`);

  // ── 5. grow_chain create (no chain) + self_link source ──
  say("\n[5] grow_chain create + self-link source");
  ids.nochain = await ensureSale("nochain", "4 No Chain Lane, Hartwell, ZZ3 4AA");
  if (ids.nochain) say(`  no chain → grow_chain action:create target.`);
  ids.selflink = await ensureSale("selflink", "6 Self Link Street, Hartwell, ZZ3 6AA");
  if (ids.selflink) say(`  no chain → grow_chain action:self_link target.`);

  // ── 6. Shared chain (a second agency's CLAIMED node → class C; move LOCKED) ──
  say("\n[6] Shared chain (foreign claimed node)");
  if (!(await prisma.agency.findUnique({ where: { id: ID("agency-onward") }, select: { id: true } }).catch(() => null))) {
    if (!STATUS_ONLY) {
      await prisma.agency.create({ data: { id: ID("agency-onward"), name: "Onward Movers (ACC P3)" } });
      await prisma.user.create({ data: { id: ID("onward-director"), name: "Olivia Onward (ACC P3)", email: R.onward, role: "director", agencyId: ID("agency-onward") } });
    }
    say(`  ${STATUS_ONLY ? "[status] would create" : "created"} Onward agency + director`);
  } else say(`  Onward agency exists.`);
  ids.sharedroot = await ensureSale("sharedroot", "7 Shared Chain Road, Hartwell, ZZ3 8AA", { withContacts: true });
  ids.onward = await ensureSale("onward", "8 Onward Chain Road, Onwardton, ZZ3 9AA", { agencyId: ID("agency-onward"), agentUserId: ID("onward-director") });
  if (!STATUS_ONLY && ids.sharedroot && ids.onward) {
    // Get-or-create the chain around the Hartwell root (origin claimed at position 0).
    let rootLink = await prisma.propertyTransaction.findUnique({ where: { id: ids.sharedroot }, select: { chainLinkId: true, chainLink: { select: { chainId: true } } } });
    let chainId = rootLink?.chainLink?.chainId ?? null;
    if (!chainId) { const chain = await createChainV2({ transactionId: ids.sharedroot, agencyId: HARTWELL, userId: EMILY, stubs: [] }); chainId = chain.id; say(`  created chain ${chainId} (Hartwell claimed origin)`); }
    // Insert the Onward CLAIMED node at the next free spine position, if not already present (idempotent).
    if (!(await txHasChain(ids.onward))) {
      const maxPos = (await prisma.chainLink.aggregate({ where: { chainId, branchKey: "" }, _max: { position: true } }))._max.position ?? -1;
      const onwardLink = await prisma.chainLink.create({ data: { chainId, position: maxPos + 1, createdByUserId: ID("onward-director"), transactionId: ids.onward, claimedByUserId: ID("onward-director"), claimedAt: new Date(), inviteStatus: "CLAIMED" } });
      await prisma.propertyTransaction.update({ where: { id: ids.onward }, data: { chainLinkId: onwardLink.id } });
      say(`  SHARED chain ${chainId}: added Onward (foreign claimed) at position ${maxPos + 1}`);
    } else say(`  shared chain already has the Onward node.`);
  } else if (ids.sharedroot) say(`  [status/exists] shared chain`);

  // ── 7. External progression business + client + fee + owner (external-business create fixtures) ──
  say("\n[7] External progression business + client + fee + owner");
  if (!(await prisma.progressionBusiness.findUnique({ where: { id: ID("extbiz") }, select: { id: true } }).catch(() => null))) {
    if (!STATUS_ONLY) {
      await prisma.progressionBusiness.create({ data: { id: ID("extbiz"), name: "Acceptance Progression Co (ACC P3)", isTsp: false } });
      await prisma.agency.create({ data: { id: ID("client-agency"), name: "ACC P3 Client Agency" } });
      await prisma.user.createMany({ data: [
        { id: ID("biz-owner"), name: "Oscar Owner (ACC P3)", email: R.bizOwner, role: "sales_progressor", progressionBusinessId: ID("extbiz"), progressionBusinessRole: "owner" },
        { id: ID("client-director"), name: "Clara Client (ACC P3)", email: R.client, role: "director", agencyId: ID("client-agency") },
      ] });
      await prisma.progressionBusinessClient.create({ data: { id: ID("pbc"), progressionBusinessId: ID("extbiz"), agencyId: ID("client-agency"), feeModel: { type: "flat", pence: 15000 } as never, provisionedByBusiness: true } });
    }
    say(`  ${STATUS_ONLY ? "[status] would create" : "created"} external business + client agency + £150 flat fee + owner`);
  } else say(`  External business exists.`);

  say("\nDone.");
  await prisma.$disconnect();
}

main().catch(async (e) => { say("FIXTURE ERROR: " + ((e as Error).stack ?? (e as Error).message)); await prisma.$disconnect(); process.exit(1); });
