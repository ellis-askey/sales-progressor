/** @jest-environment node */
// Exercise both signed-in TSP paths on freshly initialised cash purchases.
// Only the browser request boundary and external analytics are synthetic.
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import { completeMilestone, initializeMilestoneCompletions } from "@/lib/services/milestones";
import { reinstateAsMortgageBuyerAction, reverseMilestoneAction } from "@/app/actions/milestones";

jest.setTimeout(60_000); // The database run includes the full post-response reminder pass.
const mockAfter: Array<() => Promise<void>> = [];
jest.mock("next/server", () => ({
  ...jest.requireActual("next/server"),
  after: (callback: () => Promise<void>) => mockAfter.push(callback),
}));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/session", () => ({ requireSession: jest.fn() }));
jest.mock("@/lib/analytics/posthog-server", () => ({ trackServerEvent: jest.fn(async () => {}) }));

beforeAll(() => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Run via npm run mcp:confirm-jest.");
});
beforeEach(() => {
  mockAfter.length = 0;
  (requireSession as jest.Mock).mockResolvedValue({
    user: { id: FIC.userADirector, role: "director", name: "Test director", agencyId: FIC.agencyA },
  });
});

const steps = ["PM5", "PM6", "PM11"];
async function setup(name: string, agencyId: string = FIC.agencyA) {
  const transactionId = "fic-mortgage-" + name;
  await prisma.propertyTransaction.create({ data: {
    id: transactionId, propertyAddress: "Mortgage test place", agencyId, isDemo: false,
    purchaseType: "cash_buyer", tenure: "freehold", status: "active",
  } });
  const round = await prisma.buyerRound.create({ data: { transactionId, roundNumber: 1 } });
  await prisma.propertyTransaction.update({ where: { id: transactionId }, data: { activeBuyerRoundId: round.id } });
  const actor = agencyId === FIC.agencyA ? FIC.userADirector : FIC.userBDirector;
  await initializeMilestoneCompletions(transactionId, "freehold", "cash_buyer", actor, round.id);
  const rows = () => Promise.all(steps.map(code => prisma.milestoneCompletion.findFirstOrThrow({
    where: { transactionId, buyerRoundId: round.id, milestoneDefinition: { code } },
  })));
  const before = await rows();
  expect(before.map(r => r.state)).toEqual(steps.map(() => "not_required"));
  const input = (code: string) => ({ transactionId, milestoneDefinitionId: before[steps.indexOf(code)].milestoneDefinitionId });
  const states = async () => (await rows()).map(r => r.state);
  const funding = async () => (await prisma.propertyTransaction.findUniqueOrThrow({ where: { id: transactionId } })).purchaseType;
  const initialCount = await prisma.outboundEmailQueue.count();
  const mail = async () => (await prisma.outboundEmailQueue.count()) - initialCount;
  const confirm = (code: string) => completeMilestone({ ...input(code), skipSystemSideEffects: true,
    confirmer: { kind: "user", id: actor, name: "Test director" } });
  return { transactionId, states, input, funding, mail, rows, confirm };
}

it.each(steps)("reinstating %s without an offer restores the normal sequence, with no email", async code => {
  const sale = await setup("open-" + code);
  await reverseMilestoneAction({ ...sale.input(code), newPurchaseType: "mortgage" });
  expect(mockAfter).toHaveLength(1);
  await mockAfter[0]();
  expect(await sale.funding()).toBe("mortgage");
  expect(await sale.states()).toEqual(["available", "locked", "locked"]);
  expect(await sale.mail()).toBe(0);
  await sale.confirm("PM5");
  expect(await sale.states()).toEqual(["complete", "available", "locked"]);
  await sale.confirm("PM6");
  expect(await sale.states()).toEqual(["complete", "complete", "available"]);
});

it("an offer already received fills the missing steps silently. A second click cannot rewrite them", async () => {
  const sale = await setup("offer");
  const save = () => reinstateAsMortgageBuyerAction({ ...sale.input("PM6"), offerAlreadyReceived: true });
  await save();
  expect(mockAfter).toHaveLength(1);
  await mockAfter[0]();
  const saved = await sale.rows();
  expect(saved.every(r => r.state === "complete" && r.backfilledCompletion && r.completedById === FIC.userADirector)).toBe(true);
  expect(await sale.funding()).toBe("mortgage");
  await expect(save()).rejects.toThrow("Check the cash buyer");
  expect(await sale.rows()).toEqual(saved);
  expect(await sale.mail()).toBe(0);
  expect(mockAfter).toHaveLength(1);
});

it("cancels pending notices for reopened steps only and records one reversal for the selected step", async () => {
  const sale = await setup("notices");
  const queue = (code: string, sent: boolean) => prisma.outboundEmailQueue.create({ data: {
    emailType: "MILESTONE_CONFIRMATION", sourceId: sale.transactionId + ":" + code, payload: {},
    recipientEmail: (sent ? "delivered" : "pending") + "@fic.example",
    scheduledFor: new Date("2030-01-01"), sentAt: sent ? new Date() : null,
  } });
  const old = await queue("PM6", true);
  const pending = await queue("PM6", false);
  const different = await queue("PM9", false);
  await reverseMilestoneAction({ ...sale.input("PM11"), newPurchaseType: "mortgage" });
  await mockAfter[0]();
  const kept = await prisma.outboundEmailQueue.findMany({ where: { id: { in: [old.id, pending.id, different.id] } } });
  expect(kept.map(r => r.id).sort()).toEqual([old.id, different.id].sort());
  const events = await prisma.event.findMany({ where: { type: "milestone_reversed", entityId: sale.transactionId } });
  expect(events).toHaveLength(1);
  expect(events[0].metadata).toMatchObject({ code: "PM11", side: "purchaser" });
});

it("both TSP entry points refuse a different agency with no side effects", async () => {
  const sale = await setup("foreign", FIC.agencyB);
  const prior = await sale.rows();
  await expect(reverseMilestoneAction({ ...sale.input("PM5"), newPurchaseType: "mortgage" })).rejects.toThrow("Check the cash buyer");
  await expect(reinstateAsMortgageBuyerAction({ ...sale.input("PM5"), offerAlreadyReceived: true })).rejects.toThrow("Check the cash buyer");
  expect(await sale.funding()).toBe("cash_buyer");
  expect(await sale.rows()).toEqual(prior);
  expect(await sale.mail()).toBe(0);
  expect(mockAfter).toHaveLength(0);
});
