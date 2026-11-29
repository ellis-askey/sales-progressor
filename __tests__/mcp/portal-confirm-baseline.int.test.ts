/**
 * @jest-environment node
 *
 * I-6 completion slice 2 (#9) — PORTAL buyer/seller confirmation regression. I-5b
 * extracted ONLY the agent route into confirmMilestoneCore; the portal path
 * (portalCompleteMilestone) was deliberately untouched, so its intentional
 * differences must be preserved by construction. This pins that behaviour against
 * the real services + dev DB: a client CAN confirm a client-confirmable milestone;
 * a client CANNOT confirm an agent-only code; an already-complete step is a graceful
 * no-op (no re-run); and a withdrawn/completed sale blocks portal confirmation.
 *
 * Booted via `npm run mcp:confirm-jest` (dev DB). Uses a dedicated fixture sale so it
 * never perturbs the X1/X2 sales the other int suites drive.
 */

import { prisma } from "@/lib/prisma"; // dev DB (privileged) — SETUP only
import { initializeMilestoneCompletions } from "@/lib/services/milestones";
import { portalCompleteMilestone, PORTAL_AGENT_ONLY_ERROR, PORTAL_TRANSACTION_INACTIVE_ERROR } from "@/lib/services/portal";
import { FIC } from "@/lib/mcp/db/seed-canonical";

const SALE = "fic-sale-portal";
const ROUND = "fic-round-portal";
const VENDOR_TOKEN = "tok-portal-vendor";
const BUYER_TOKEN = "tok-portal-buyer";

async function defId(code: string, side: "vendor" | "purchaser"): Promise<string> {
  return (await prisma.milestoneDefinition.findFirstOrThrow({ where: { code, side }, select: { id: true } })).id;
}
async function stateOf(code: string): Promise<string | undefined> {
  const row = await prisma.milestoneCompletion.findFirst({ where: { transactionId: SALE, milestoneDefinition: { code } }, select: { state: true } });
  return row?.state;
}

beforeAll(async () => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Run via `npm run mcp:confirm-jest`.");
  await prisma.propertyTransaction.upsert({
    where: { id: SALE },
    update: {},
    create: { id: SALE, propertyAddress: "9 Portal Court, Alderford", agencyId: FIC.agencyA, status: "active", isDemo: false, tenure: "freehold", purchaseType: "mortgage" },
  });
  await prisma.buyerRound.upsert({ where: { id: ROUND }, update: {}, create: { id: ROUND, transactionId: SALE, roundNumber: 1 } });
  await prisma.propertyTransaction.update({ where: { id: SALE }, data: { activeBuyerRoundId: ROUND } });
  // Portal-eligible principals with tokens (the real portal write path keys on these).
  await prisma.contact.upsert({
    where: { portalToken: VENDOR_TOKEN }, update: {},
    create: { propertyTransactionId: SALE, name: "Mr Portal-Vendor", roleType: "vendor", email: "pv@fic.example", portalToken: VENDOR_TOKEN, portalEligible: true },
  });
  await prisma.contact.upsert({
    where: { portalToken: BUYER_TOKEN }, update: {},
    create: { propertyTransactionId: SALE, name: "Ms Portal-Buyer", roleType: "purchaser", email: "pb@fic.example", portalToken: BUYER_TOKEN, portalEligible: true, buyerRoundId: ROUND },
  });
  await initializeMilestoneCompletions(SALE, "freehold", "mortgage", FIC.userADirector, ROUND);
}, 120000);

afterAll(async () => { await prisma.$disconnect(); });

it("a client CAN confirm a client-confirmable milestone via the portal (PM1)", async () => {
  expect(await stateOf("PM1")).toBe("available");
  await portalCompleteMilestone({ token: BUYER_TOKEN, milestoneDefinitionId: await defId("PM1", "purchaser") });
  expect(await stateOf("PM1")).toBe("complete");
}, 60000);

it("a client CANNOT confirm an agent-only code via the portal (VM19 exchange), and nothing is written", async () => {
  await expect(portalCompleteMilestone({ token: VENDOR_TOKEN, milestoneDefinitionId: await defId("VM19", "vendor") })).rejects.toThrow(PORTAL_AGENT_ONLY_ERROR);
  expect(await stateOf("VM19")).not.toBe("complete");
}, 60000);

it("confirming an already-complete milestone is a graceful no-op (no re-run, no error)", async () => {
  // PM1 is already complete from test 1. A double-tap must not throw or re-run.
  await expect(portalCompleteMilestone({ token: BUYER_TOKEN, milestoneDefinitionId: await defId("PM1", "purchaser") })).resolves.toBeUndefined();
  expect(await stateOf("PM1")).toBe("complete");
}, 60000);

it("a withdrawn/completed sale blocks portal confirmation (status guard preserved)", async () => {
  await prisma.propertyTransaction.update({ where: { id: SALE }, data: { status: "completed" } });
  try {
    await expect(portalCompleteMilestone({ token: VENDOR_TOKEN, milestoneDefinitionId: await defId("VM1", "vendor") })).rejects.toThrow(PORTAL_TRANSACTION_INACTIVE_ERROR);
    expect(await stateOf("VM1")).not.toBe("complete");
  } finally {
    await prisma.propertyTransaction.update({ where: { id: SALE }, data: { status: "active" } });
  }
}, 60000);
