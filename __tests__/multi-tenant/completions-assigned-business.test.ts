/** @jest-environment node */
import { prisma } from "@/lib/prisma";
import { getAgentCompletions, getAgentCompletedFiles, getCompletionsMomentum, resolveInternalVisibility, type AgentVisibility } from "@/lib/services/agent";
import { TSP_ONLY_TX_WHERE } from "@/lib/security/access-scope";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    propertyTransaction: { findMany: jest.fn().mockResolvedValue([]) },
    milestoneDefinition: { findMany: jest.fn().mockResolvedValue([]) },
    user: { findUnique: jest.fn().mockResolvedValue(null) },
    progressionBusinessClient: { findMany: jest.fn().mockResolvedValue([]) },
  },
}));

const query = jest.mocked(prisma.propertyTransaction.findMany);

describe("Completions read boundaries", () => {
  beforeEach(() => query.mockClear());

  const cases: [string, AgentVisibility, object][] = [
    ["external see-own", resolveInternalVisibility("own", "sales_progressor", false, "business-a", "progressor", false),
      { assignedUserId: "own", progressionBusinessId: "business-a", isDemo: false }],
    ["external see-all", resolveInternalVisibility("own", "sales_progressor", false, "business-a", "owner"),
      { progressionBusinessId: "business-a", isDemo: false }],
    ["TSP assigned", resolveInternalVisibility("own", "sales_progressor"),
      { assignedUserId: "own", isDemo: false, ...TSP_ONLY_TX_WHERE }],
    ["in-house assigned", { userId: "own", agencyId: "agency-a", seeAll: false, firmName: null },
      { agencyId: "agency-a", OR: [{ agentUserId: "own" }, { assignedUserId: "own" }] }],
  ];

  test.each(cases)("%s attaches its boundary to every active, history and performance read", async (_label, visibility, where) => {
    await getAgentCompletions(visibility);
    await getAgentCompletedFiles(visibility);
    await getCompletionsMomentum(visibility);

    expect(query).toHaveBeenCalledTimes(5);
    for (const [args] of query.mock.calls) {
      expect(args?.where).toMatchObject(where);
    }
  });
});
