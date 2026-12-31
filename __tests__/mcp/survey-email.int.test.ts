/** @jest-environment node */
// Only the signed-in browser session is simulated. No transport or provider.
import { prisma } from "@/lib/prisma";
import { FIC } from "@/lib/mcp/db/seed-canonical";
import { requireSession } from "@/lib/session";
import { buildSurveyorEmailDraft } from "@/app/actions/survey-email";

jest.mock("@/lib/session", () => ({ requireSession: jest.fn() }));
beforeAll(() => {
  if (!process.env.MCP_DEV_MCP_URL) throw new Error("Run via npm run mcp:confirm-jest.");
});
const login = (agencyId: string) => (requireSession as jest.Mock).mockResolvedValue({
  user: { id: agencyId === FIC.agencyA ? FIC.userADirector : FIC.userBDirector, role: "director", agencyId },
});
async function setup(label: string) {
  login(FIC.agencyA);
  const id = "fic-access-" + label;
  await prisma.propertyTransaction.create({ data: { id, agencyId: FIC.agencyA, status: "active",
    propertyAddress: "Test & Example Road", surveyLevel: "level_2", bookedSurveyorEmail: "office@fic.example" } });
  const old = await prisma.buyerRound.create({ data: { transactionId: id, roundNumber: 1, status: "withdrawn", archivedAt: new Date() } });
  const current = await prisma.buyerRound.create({ data: { transactionId: id, roundNumber: 2 } });
  await prisma.propertyTransaction.update({ where: { id }, data: { activeBuyerRoundId: current.id } });
  const pm9 = await prisma.milestoneDefinition.findUniqueOrThrow({ where: { code: "PM9" } });
  for (const round of [old, current]) {
    await prisma.milestoneCompletion.create({ data: { transactionId: id, milestoneDefinitionId: pm9.id, state: "complete",
      buyerRoundId: round.id, eventDate: new Date(round.id === old.id ? "2024-05-13" : "2030-05-29") } });
  }
  const contact = (name: string, buyerRoundId: string | null, phone: string) => prisma.contact.create({ data: {
    name, roleType: "purchaser", isPrincipal: true, buyerRoundId, phone, email: name.toLowerCase() + "@fic.example", propertyTransactionId: id,
  } });
  await contact("Earlier", old.id, "01933 000001");
  return { id, contact, current };
}

it("the TSP action uses the current survey date and buyer and returns no internal booking metadata", async () => {
  const { id, contact, current } = await setup("current");
  await contact("Casey", current.id, "01933 000002");
  const result = await buildSurveyorEmailDraft(id, "buyer");
  if (!result.ok) throw new Error(result.error);
  expect(result.draft.cc).toEqual([{ email: "casey@fic.example", name: "Casey" }]);
  expect(result.draft.bodyHtml).toContain("29 May 2030");
  expect(result.draft.bodyHtml).toContain("01933 000002");
  expect(result.draft.bodyHtml).toContain("Level 2");
  expect(result.draft.bodyHtml).toContain("Test &amp; Example Road");
  expect(result).not.toHaveProperty("booking");
  login(FIC.agencyB);
  expect((await buildSurveyorEmailDraft(id, "keys")).ok).toBe(false);
});

it("a principal without a buyer round cannot substitute for a replacement buyer in a TSP draft", async () => {
  const { id, contact } = await setup("unassigned");
  await contact("Legacy", null, "01933 000003");
  const result = await buildSurveyorEmailDraft(id, "buyer");
  if (!result.ok) throw new Error(result.error);
  expect(result.draft.cc).toEqual([]);
  expect(result.draft.bodyHtml).not.toMatch(/Legacy|Earlier|01933|copied in/);
});

it("a file with no buyer rounds can still email its own legacy buyer", async () => {
  login(FIC.agencyA);
  const id = "fic-access-legacy";
  await prisma.propertyTransaction.create({ data: { id, agencyId: FIC.agencyA, status: "active",
    propertyAddress: "Original Test Road", bookedSurveyorEmail: "office@fic.example",
    contacts: { create: { name: "Taylor", email: "legacy@fic.example", roleType: "purchaser", isPrincipal: true } } } });
  const result = await buildSurveyorEmailDraft(id, "keys");
  if (!result.ok) throw new Error(result.error);
  expect(result.draft.cc).toEqual([{ name: "Taylor", email: "legacy@fic.example" }]);
});
