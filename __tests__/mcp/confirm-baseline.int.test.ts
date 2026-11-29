/**
 * @jest-environment node
 *
 * I-5b — regression BASELINE of the EXISTING agent-side milestone-confirmation
 * behaviour, run against the ISOLATED dev DB with the REAL services (no Prisma or
 * business logic mocked; jest.config only stubs the `server-only` bundler marker).
 * `confirmViaCurrentAgentFlow` replicates app/api/milestones/route.ts's "complete"
 * action exactly (bilateral counterpart + exchange-date + maybeAutoCompleteTransaction),
 * so these assertions pin TODAY's behaviour. In increment 2 that inner flow is
 * swapped to the extracted `confirmMilestoneCore` and these same assertions must
 * still pass — that is the equivalence proof.
 *
 * Booted via `npm run mcp:confirm-jest` (embedded-postgres lifecycle in tsx).
 */

import { prisma } from "@/lib/prisma";
import { confirmMilestoneCore, initializeMilestoneCompletions, maybeAutoCompleteTransaction } from "@/lib/services/milestones";
import { FIC } from "@/lib/mcp/db/seed-canonical";

const X1 = FIC.saleX1;
const confirmer = { kind: "user" as const, id: FIC.userADirector, name: "Dana Alderney" };

async function defId(code: string): Promise<string> {
  return (await prisma.milestoneDefinition.findUniqueOrThrow({ where: { code }, select: { id: true } })).id;
}
async function markComplete(code: string): Promise<void> {
  await prisma.milestoneCompletion.updateMany({ where: { transactionId: X1, milestoneDefinitionId: await defId(code) }, data: { state: "complete", completedAt: new Date() } });
}
async function stateOf(code: string): Promise<string | undefined> {
  const row = await prisma.milestoneCompletion.findFirst({ where: { transactionId: X1, milestoneDefinitionId: await defId(code) }, select: { state: true } });
  return row?.state;
}

/**
 * The agent "complete" action's behaviour — now via the EXTRACTED confirmMilestoneCore
 * (exactly what app/api/milestones/route.ts delegates to), plus the unchanged
 * post-transaction step. These assertions were captured green against the pre-
 * extraction inline sequence; staying green here is the equivalence proof.
 */
async function confirmViaCurrentAgentFlow(code: string, eventDate?: string): Promise<void> {
  const primaryId = await defId(code);
  const core = await prisma.$transaction(async (ptx) =>
    confirmMilestoneCore({ transactionId: X1, milestoneDefinitionId: primaryId, confirmer, eventDate: eventDate ? new Date(eventDate) : null }, ptx),
  );
  if (core.code === "VM20" || core.code === "PM27") await maybeAutoCompleteTransaction(X1, { actorUserId: FIC.userADirector });
}

beforeAll(async () => {
  if (!process.env.DATABASE_URL || !/127\.0\.0\.1:546/.test(process.env.DATABASE_URL)) {
    throw new Error("Run via `npm run mcp:confirm-jest` (dev DB), not jest directly.");
  }
  // Initialise X1's full milestone-completion set via the REAL service.
  await initializeMilestoneCompletions(X1, "freehold", "mortgage", FIC.userADirector, FIC.roundX1);
}, 120000);

afterAll(async () => { await prisma.$disconnect(); });

it("S1 reminders/chase: confirming PM5 completes it + auto-clears the active reminder & pending chase", async () => {
  const before = await prisma.reminderLog.findFirst({ where: { transactionId: X1 }, select: { status: true } });
  expect(before?.status).toBe("active");

  await confirmViaCurrentAgentFlow("PM5");

  expect(await stateOf("PM5")).toBe("complete");
  expect((await prisma.reminderLog.findFirst({ where: { transactionId: X1 }, select: { status: true } }))?.status).toBe("completed");
  expect((await prisma.chaseTask.findFirst({ where: { transactionId: X1 }, select: { status: true } }))?.status).toBe("cancelled");
}, 60000);

it("S2 exchange: VM19 completes + auto-counterpart PM26 + exchange-date + billing exchangedAt stamp", async () => {
  await markComplete("VM18"); // VM19 prerequisite
  await markComplete("PM25"); // PM26 prerequisite (buyer side ready at exchange)

  await confirmViaCurrentAgentFlow("VM19", "2027-01-15");

  expect(await stateOf("VM19")).toBe("complete");
  expect(await stateOf("PM26")).toBe("complete"); // bilateral auto-counterpart
  const tx = await prisma.propertyTransaction.findUniqueOrThrow({ where: { id: X1 }, select: { expectedExchangeDate: true, exchangedAt: true } });
  expect(tx.expectedExchangeDate?.toISOString().slice(0, 10)).toBe("2027-01-15");
  expect(tx.exchangedAt).toBeTruthy(); // billing trigger (maybeStampExchange) ran in-transaction
}, 60000);

it("S3 completion: VM20 completes + auto-counterpart PM27 + the file auto-completes", async () => {
  await confirmViaCurrentAgentFlow("VM20");

  expect(await stateOf("VM20")).toBe("complete");
  expect(await stateOf("PM27")).toBe("complete");
  const status = (await prisma.propertyTransaction.findUniqueOrThrow({ where: { id: X1 }, select: { status: true } })).status;
  expect(status).toBe("completed"); // maybeAutoCompleteTransaction
}, 60000);
