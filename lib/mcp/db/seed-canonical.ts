// lib/mcp/db/seed-canonical.ts
//
// Fictitious transactions for the I-1 dev DB, representing our different agency and
// permission structures, seeded through a PRIVILEGED Prisma client (the disposable
// cluster superuser) so Prisma supplies defaults for the real schema's many columns.
// NO real client data — invented agencies/people/addresses only.
//
//   Agency A (Alderney):  A1 outsourced to a TSP progressor, A2 self-managed.
//   Agency B (Brightwater): B1 (chain-linked to A1), B2 (not linked).
//   Chain C1 links A1 (seller side) <-> B1 (onward purchase) — the shared chain.
//
// Exercises: agency scope (A director sees A1+A2), assigned scope (the TSP
// progressor sees only A1), and shared-chain exposure (A may see B1's SHARED fields
// but not its private file).

import type { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";

// Shared dev password for the fictitious accounts (never a real credential).
export const DEV_PASSWORD = "devpassword123";
// Plaintext TOTP secret for the 2FA fixture (stored unencrypted; decryptIfEncrypted
// returns it as-is). Only used to prove 2FA can't be bypassed, never to accept.
export const DEV_TOTP_SECRET = "JBSWY3DPEHPK3PXP";

export const FIC = {
  agencyA: "fic-agency-a",
  agencyB: "fic-agency-b",
  userADirector: "fic-user-a-director",
  userTspProgressor: "fic-user-tsp-progressor",
  userBDirector: "fic-user-b-director",
  user2fa: "fic-user-2fa",
  userAdmin: "fic-user-admin",
  emailADirector: "dana@fic.example",
  emailTspProgressor: "pat@fic.example",
  emailBDirector: "bruno@fic.example",
  email2fa: "twofa@fic.example",
  emailAdmin: "admin@fic.example",
  saleA1: "fic-sale-a1",
  saleA2: "fic-sale-a2",
  saleB1: "fic-sale-b1",
  saleB2: "fic-sale-b2",
  // Dedicated I-5b baseline sale (agency A) + its onward purchase, kept separate
  // from A1/A2/B1 so the confirmation scenarios don't perturb the read/write
  // verifiers' fixtures. X1 (seller side) is chain-linked to X2 (the onward buyer).
  saleX1: "fic-sale-x1",
  saleX2: "fic-sale-x2",
  roundX1: "fic-round-x1",
  chainC1: "fic-chain-c1",
  chainCX: "fic-chain-cx",
} as const;

// A fuller vendor + purchaser milestone-definition catalogue for the I-5b baseline
// (the real catalogue is operational reference data, not a callable seed). Codes +
// sides + order cover the prerequisite chains the confirmation scenarios exercise;
// prerequisites themselves come from the real DIRECT_PREREQUISITES map at runtime.
const BASELINE_MILESTONE_DEFS: Array<{ code: string; side: "vendor" | "purchaser" }> = [
  ...["VM1", "VM3", "VM4", "VM5", "VM6", "VM7", "VM8", "VM9", "VM10", "VM16", "VM17", "VM18", "VM19", "VM20", "VM21"].map((code) => ({ code, side: "vendor" as const })),
  ...["PM1", "PM3", "PM4", "PM5", "PM6", "PM7", "PM8", "PM9", "PM10", "PM11", "PM12", "PM13", "PM14", "PM20", "PM21", "PM22", "PM23", "PM24", "PM25", "PM26", "PM27"].map((code) => ({ code, side: "purchaser" as const })),
];

export async function seedCanonical(db: PrismaClient): Promise<void> {
  const password = await hash(DEV_PASSWORD, 10);

  await db.agency.createMany({
    data: [
      { id: FIC.agencyA, name: "Alderney & Co (fictitious)" },
      { id: FIC.agencyB, name: "Brightwater Estates (fictitious)" },
    ],
    skipDuplicates: true,
  });

  await db.user.createMany({
    data: [
      { id: FIC.userADirector, name: "Dana Alderney", email: FIC.emailADirector, role: "director", agencyId: FIC.agencyA, password },
      // TSP internal progressor: agencyId null (mirrors the real model), assigned A1.
      { id: FIC.userTspProgressor, name: "Pat Progressor", email: FIC.emailTspProgressor, role: "sales_progressor", agencyId: null, password },
      { id: FIC.userBDirector, name: "Bruno Brightwater", email: FIC.emailBDirector, role: "director", agencyId: FIC.agencyB, password },
      // 2FA-enabled director (agency A) — proves the MCP login cannot bypass 2FA.
      { id: FIC.user2fa, name: "Tara Twofactor", email: FIC.email2fa, role: "director", agencyId: FIC.agencyA, password, totpActivatedAt: new Date(0), totpSecret: DEV_TOTP_SECRET },
      // Admin — proves the privilege floor refuses founder/admin/superadmin at login.
      { id: FIC.userAdmin, name: "Ada Admin", email: FIC.emailAdmin, role: "admin", agencyId: null, password },
    ],
    skipDuplicates: true,
  });

  await db.propertyTransaction.createMany({
    data: [
      { id: FIC.saleA1, propertyAddress: "12 Oak Avenue, Alderford", agencyId: FIC.agencyA, assignedUserId: FIC.userTspProgressor, serviceType: "outsourced", status: "active", isDemo: false, purchasePrice: 435000, tenure: "freehold", purchaseType: "mortgage" },
      { id: FIC.saleA2, propertyAddress: "5 Maple Close, Alderford", agencyId: FIC.agencyA, status: "active", isDemo: false, purchasePrice: 289950, tenure: "leasehold", purchaseType: "cash_buyer" },
      { id: FIC.saleB1, propertyAddress: "88 Riverside Walk, Brightwater", agencyId: FIC.agencyB, status: "active", isDemo: false, purchasePrice: 612000, tenure: "freehold", purchaseType: "mortgage" },
      { id: FIC.saleB2, propertyAddress: "3 Kiln Row, Brightwater", agencyId: FIC.agencyB, status: "active", isDemo: false, purchasePrice: 254000, tenure: "freehold", purchaseType: "mortgage" },
      // I-5b baseline sale (agency A, freehold/mortgage) + its onward purchase X2.
      { id: FIC.saleX1, propertyAddress: "1 Baseline Way, Alderford", agencyId: FIC.agencyA, status: "active", isDemo: false, purchasePrice: 500000, tenure: "freehold", purchaseType: "mortgage" },
      { id: FIC.saleX2, propertyAddress: "2 Onward Street, Alderford", agencyId: FIC.agencyA, status: "active", isDemo: false, purchasePrice: 650000, tenure: "freehold", purchaseType: "mortgage" },
    ],
    skipDuplicates: true,
  });

  // BuyerRound for X1 so purchaser-side milestone scope is a normal (non-gap) file.
  await db.buyerRound.createMany({ data: [{ id: FIC.roundX1, transactionId: FIC.saleX1, roundNumber: 1 }], skipDuplicates: true });
  await db.propertyTransaction.update({ where: { id: FIC.saleX1 }, data: { activeBuyerRoundId: FIC.roundX1 } });

  // X1's chain (seller side) <-> X2 (onward purchase), for the onward-cascade scenario.
  await db.propertyChain.createMany({ data: [{ id: FIC.chainCX, agencyId: FIC.agencyA, name: "Baseline chain (fictitious)" }], skipDuplicates: true });
  await db.chainLink.createMany({
    data: [
      { id: "fic-link-x1", chainId: FIC.chainCX, position: 1, transactionId: FIC.saleX1 },
      { id: "fic-link-x2", chainId: FIC.chainCX, position: 2, transactionId: FIC.saleX2 },
    ],
    skipDuplicates: true,
  });
  // X1 client contacts (principals) for confirmation-notification scenarios.
  await db.contact.createMany({
    data: [
      { propertyTransactionId: FIC.saleX1, name: "Mr Vendor-X", roleType: "vendor", email: "vendor-x1@fic.example", isPrincipal: true },
      { propertyTransactionId: FIC.saleX1, buyerRoundId: FIC.roundX1, name: "Ms Buyer-X", roleType: "purchaser", email: "buyer-x1@fic.example", isPrincipal: true },
    ],
    skipDuplicates: true,
  });

  // The chain C1 is rooted at agency A (the seller side); it links A1 <-> B1.
  await db.propertyChain.createMany({
    data: [{ id: FIC.chainC1, agencyId: FIC.agencyA, name: "Oak Avenue chain (fictitious)" }],
    skipDuplicates: true,
  });

  // Chain C1 links A1 (position 1) and B1 (position 2). A2 and B2 are not in it.
  await db.chainLink.createMany({
    data: [
      { id: "fic-link-a1", chainId: FIC.chainC1, position: 1, transactionId: FIC.saleA1 },
      { id: "fic-link-b1", chainId: FIC.chainC1, position: 2, transactionId: FIC.saleB1 },
    ],
    skipDuplicates: true,
  });

  // ── I-3 child data: milestone catalogue + completions, contacts, notes ──
  // A small slice of the real milestone catalogue (both sides), incl. VM8 so the
  // freehold not-required rule is exercised on A1.
  await db.milestoneDefinition.createMany({
    data: BASELINE_MILESTONE_DEFS.map((d, i) => ({ code: d.code, name: d.code, side: d.side, orderIndex: i + 1 })),
    skipDuplicates: true,
  });
  const defs = await db.milestoneDefinition.findMany({ where: { code: { in: ["VM1", "PM1", "PM8"] } }, select: { id: true, code: true } });
  const defId = (code: string) => defs.find((d) => d.code === code)!.id;
  await db.milestoneCompletion.createMany({
    data: [
      { transactionId: FIC.saleA1, milestoneDefinitionId: defId("VM1"), state: "complete", completedAt: new Date("2026-10-30") },
      { transactionId: FIC.saleA1, milestoneDefinitionId: defId("PM1"), state: "complete", completedAt: new Date("2026-10-30") },
      // complete but NO date recorded — exercises "missing info" vs "incomplete".
      { transactionId: FIC.saleA1, milestoneDefinitionId: defId("PM8"), state: "complete", completedAt: null },
    ],
    skipDuplicates: true,
  });
  await db.contact.createMany({
    data: [
      { propertyTransactionId: FIC.saleA1, name: "Mr Okafor", roleType: "vendor", email: "vendor-a1@fic.example", phone: "0700000001" },
      { propertyTransactionId: FIC.saleA1, name: "Sophie Buyer", roleType: "purchaser", email: "buyer-a1@fic.example" }, // no phone on record
      { propertyTransactionId: FIC.saleB1, name: "Ms Lindqvist", roleType: "vendor", email: "vendor-b1@fic.example" },
    ],
    skipDuplicates: true,
  });
  await db.transactionNote.createMany({
    data: [
      { transactionId: FIC.saleA1, content: "Call with the buyer - reassured enquiries progressing." },
      { transactionId: FIC.saleB1, content: "PRIVATE B1 note - must never be visible to agency A." },
    ],
    skipDuplicates: true,
  });

  // I-5b baseline scaffolding: an active reminder + pending chase targeting PM5 on
  // A1, so confirming PM5 exercises autoCompleteRemindersForMilestone (reminder ->
  // completed, chase -> cancelled). Lets the regression baseline snapshot a real
  // side-effect of the existing confirmation chain.
  const existingRule = await db.reminderRule.findFirst({ where: { name: "PM5 chase (fictitious)" }, select: { id: true } });
  if (!existingRule) {
    const rule = await db.reminderRule.create({ data: { name: "PM5 chase (fictitious)", targetMilestoneCode: "PM5" } });
    for (const txId of [FIC.saleA1, FIC.saleX1]) {
      const log = await db.reminderLog.create({ data: { transactionId: txId, reminderRuleId: rule.id, status: "active", nextDueDate: new Date("2026-12-01") } });
      await db.chaseTask.create({ data: { transactionId: txId, reminderLogId: log.id, status: "pending", dueDate: new Date("2026-12-01") } });
    }
  }
}
