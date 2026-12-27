/** @jest-environment node */
import { nextStep, preferences, preferenceMask, isSetup } from "../model";
import { checkpointWelcome } from "@/app/actions/welcome-journey";
import { welcomeContext } from "../context";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/session", () => ({
  requireSession: async () => ({ user: { id: "me", role: "director" } }),
}));
jest.mock("../context", () => ({ welcomeContext: jest.fn() }));
jest.mock("@/lib/prisma", () => ({ prisma: { $transaction: jest.fn() } }));

const scope = { userId: "me", step: "choices", workspace: "my-agency", kind: "agency" };
const agency = { role: "director", agencyId: scope.workspace };
const db = {
  user: { findUnique: jest.fn(), update: jest.fn() },
  $queryRaw: jest.fn(),
  $executeRaw: jest.fn(),
  agency: { update: jest.fn() },
  progressionBusiness: { update: jest.fn() },
};
beforeEach(() => {
  jest.clearAllMocks();
  (welcomeContext as jest.Mock).mockResolvedValue(scope);
  (prisma.$transaction as jest.Mock).mockImplementation((cb) => cb(db));
  db.user.findUnique.mockResolvedValue(agency);
  db.$queryRaw.mockResolvedValue([{ state: { step: "choices", workspace: scope.workspace } }]);
});

test("all 32 combinations survive a return to setup, including zero", () => {
  for (let i = 0; i < 32; i++) expect(preferenceMask(preferences(i))).toBe(i);
  expect(preferences(4)).toEqual({
    client: false,
    solicitor: false,
    enquiries: true,
    weekly: false,
    chain: false,
  });
  expect(nextStep("client", true)).toBe("client");
  expect(nextStep("sale", false)).toBe("intro");
  expect(nextStep("complete", false)).toBe("complete");
  for (const role of ["member", "team", "linked", "existing"] as const) expect(isSetup(role)).toBe(false);
});

test("Finish later stores all-off as a draft and never enables delivery", async () => {
  expect(await checkpointWelcome(scope.workspace, "later", 0)).toBe(true);
  const state = JSON.parse(db.$executeRaw.mock.calls[0][1]);
  expect(state).toMatchObject({ step: "choices", deferred: true, draft: 0 });
  expect(db.agency.update).not.toHaveBeenCalled();
  expect(db.user.update).not.toHaveBeenCalled();
});

test("confirmation maps the enquiries switch to both delivery paths", async () => {
  expect(await checkpointWelcome(scope.workspace, "confirm", 4)).toBe(true);
  expect(db.agency.update).toHaveBeenCalledWith({
    where: { id: scope.workspace },
    data: {
      chaseEmailsEnabled: false,
      solicitorChaseEnabled: false,
      enquiryReplyChaseEnabled: true,
      enquiryRaiseChaseEnabled: true,
      weeklyClientUpdatesEnabled: false,
      chainNeighbourUpdatesEnabled: false,
    },
  });
  expect(db.progressionBusiness.update).not.toHaveBeenCalled();
  expect(JSON.parse(db.$executeRaw.mock.calls[0][1]).step).toBe("start");
});

test("a stale tab, a permission change and an invalid selection cannot write", async () => {
  for (const bad of [-1, NaN, 1.1, 32, undefined])
    expect(await checkpointWelcome(scope.workspace, "confirm", bad)).toBe(false);
  expect(await checkpointWelcome("different", "confirm", 3)).toBe(false);
  db.user.findUnique.mockResolvedValueOnce({ ...agency, role: "negotiator" });
  expect(await checkpointWelcome(scope.workspace, "confirm", 1)).toBe(false);
  db.$queryRaw.mockResolvedValueOnce([{ state: { step: "complete", workspace: scope.workspace } }]);
  expect(await checkpointWelcome(scope.workspace, "confirm", 1)).toBe(false);
  (welcomeContext as jest.Mock).mockResolvedValueOnce({ ...scope, kind: "linked" });
  expect(await checkpointWelcome(scope.workspace, "confirm", 31)).toBe(false);
  expect(db.agency.update).not.toHaveBeenCalled();
  expect(db.$executeRaw).not.toHaveBeenCalled();
});

test("a sale needs confirmed choices and a client with agreed fees", async () => {
  expect(await checkpointWelcome(scope.workspace, "sale")).toBe(false);
  for (const flag of ["firstClient", "needsClientFee"]) {
    (welcomeContext as jest.Mock).mockResolvedValueOnce({
      ...scope,
      step: "start",
      kind: "owner",
      [flag]: true,
    });
    expect(await checkpointWelcome(scope.workspace, "sale")).toBe(false);
  }
  expect(db.$executeRaw).not.toHaveBeenCalled();
});
