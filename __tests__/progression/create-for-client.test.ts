/**
 * @jest-environment node
 *
 * Create-sale-for-client (Phase 5). Proves the security gates on the new
 * createTransactionAction branch: it is flag-gated, member-gated (any member of
 * the progression business, not only the owner), and the chosen agency must be
 * one of the actor's own clients. These reject before any file is created
 * (returned as a user-safe { error } at the action boundary, not thrown — Next
 * redacts thrown server-action messages in production), so a progression
 * business can never create a file into an agency it has no client
 * relationship with.
 */
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("next/server", () => ({ after: (fn: () => void) => { void fn; } }));
jest.mock("@/lib/session", () => ({ requireSession: jest.fn() }));
jest.mock("@/lib/progression/flags", () => ({ progressionBusinessesEnabled: jest.fn(), progressionBillingCollectEnabled: jest.fn(() => false) }));
jest.mock("@/lib/services/progression-clients", () => ({ resolveBusinessMember: jest.fn() }));
jest.mock("@/lib/progression/business-stripe", () => ({ businessBillingActive: jest.fn(async () => false), BillingSetupRequiredError: class extends Error {} }));
jest.mock("@/lib/agent-session", () => ({ hasAdminPowers: jest.fn(() => false), hasSuperAdminPowers: jest.fn(() => false) }));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    progressionBusinessClient: { findUnique: jest.fn() },
    user: { findFirst: jest.fn() },
    propertyTransaction: { findMany: jest.fn(async () => []) },
    contact: { createMany: jest.fn() },
  },
}));
jest.mock("@/lib/services/transactions", () => ({
  createTransaction: jest.fn(async () => ({ id: "tx_new", activeBuyerRoundId: null })),
  checkOutsourcedHandoverReadiness: jest.fn(() => ({ ready: true, missing: [] })),
  handoverReadinessMessage: jest.fn(() => "missing"),
}));
jest.mock("@/lib/services/handover-readiness", () => ({
  solicitorPairViolation: jest.fn(() => false),
  solicitorHandlerRequiredMessage: jest.fn(() => "handler required"),
}));

import { createTransactionAction } from "@/app/actions/transactions";
import { requireSession } from "@/lib/session";
import { progressionBusinessesEnabled, progressionBillingCollectEnabled } from "@/lib/progression/flags";
import { resolveBusinessMember } from "@/lib/services/progression-clients";
import { businessBillingActive } from "@/lib/progression/business-stripe";
import { createTransaction } from "@/lib/services/transactions";
import { prisma } from "@/lib/prisma";
import type { Session } from "next-auth";

const p = prisma as any;
const sarahSession = { user: { id: "u_sarah", role: "sales_progressor", agencyId: "", email: "sarah@x.co" } } as unknown as Session;

const baseInput = {
  propertyAddress: "1 Test Street, BS1 4PN",
  purchasePrice: null,
  tenure: null,
  purchaseType: null,
  notes: null,
  progressedBy: "progressor" as const,
  contacts: [],
  vendorSolicitorFirmId: null,
  vendorSolicitorContactId: null,
  purchaserSolicitorFirmId: null,
  purchaserSolicitorContactId: null,
  clientAgencyId: "ag_donna",
};

// The happy path runs the real post-create side effects (reminders + intro
// email) against a partial prisma mock; they are fire-and-forget and catch
// their own errors, so we just silence the expected error logging here.
beforeAll(() => { jest.spyOn(console, "error").mockImplementation(() => {}); });
afterAll(() => { (console.error as jest.Mock).mockRestore(); });

beforeEach(() => {
  jest.clearAllMocks();
  (requireSession as jest.Mock).mockResolvedValue(sarahSession);
  (progressionBusinessesEnabled as jest.Mock).mockReturnValue(true);
  // Collection off by default — the card gate only bites when it's on (go-live).
  (progressionBillingCollectEnabled as jest.Mock).mockReturnValue(false);
  (businessBillingActive as jest.Mock).mockResolvedValue(false);
  (resolveBusinessMember as jest.Mock).mockResolvedValue({ businessId: "biz_sarah", userId: "u_sarah" });
  // A valid per-client fee is required before a sale can be created (fee gate).
  p.progressionBusinessClient.findUnique.mockResolvedValue({ id: "link_1", feeModel: { type: "flat", pence: 30000 } });
  p.user.findFirst.mockResolvedValue({ id: "u_donna" });
});

describe("createTransactionAction: create-for-client gates", () => {
  it("rejects when the feature flag is off (no file created)", async () => {
    (progressionBusinessesEnabled as jest.Mock).mockReturnValue(false);
    await expect(createTransactionAction(baseInput)).resolves.toMatchObject({ error: expect.stringMatching(/not enabled/i) });
    expect(createTransaction).not.toHaveBeenCalled();
  });

  it("rejects when the actor is not a progression-business member", async () => {
    (resolveBusinessMember as jest.Mock).mockResolvedValue(null);
    await expect(createTransactionAction(baseInput)).resolves.toMatchObject({ error: expect.stringMatching(/member/i) });
    expect(createTransaction).not.toHaveBeenCalled();
  });

  it("rejects when the chosen agency is NOT one of the actor's clients", async () => {
    p.progressionBusinessClient.findUnique.mockResolvedValue(null);
    await expect(createTransactionAction(baseInput)).resolves.toMatchObject({ error: expect.stringMatching(/not connected to your progression business/i) });
    expect(createTransaction).not.toHaveBeenCalled();
  });

  it("rejects when the client has no fee set (no file created)", async () => {
    p.progressionBusinessClient.findUnique.mockResolvedValue({ id: "link_1", feeModel: null });
    await expect(createTransactionAction(baseInput)).resolves.toMatchObject({ error: expect.stringMatching(/fee/i) });
    expect(createTransaction).not.toHaveBeenCalled();
  });

  it("rejects when billing collection is on and the business has no card (no file created)", async () => {
    (progressionBillingCollectEnabled as jest.Mock).mockReturnValue(true);
    (businessBillingActive as jest.Mock).mockResolvedValue(false);
    await expect(createTransactionAction(baseInput)).resolves.toMatchObject({ error: expect.stringMatching(/payment card/i) });
    expect(createTransaction).not.toHaveBeenCalled();
  });

  it("creates the file when billing collection is on and a card IS on file", async () => {
    (progressionBillingCollectEnabled as jest.Mock).mockReturnValue(true);
    (businessBillingActive as jest.Mock).mockResolvedValue(true);
    await createTransactionAction(baseInput);
    expect(createTransaction).toHaveBeenCalled();
  });
});

describe("createTransactionAction: create-for-client ownership", () => {
  it("tags the file to the actor's business, the client agency, its director, and the actor", async () => {
    await createTransactionAction(baseInput);
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        agencyId: "ag_donna",              // owned by the client agency
        agentUserId: "u_donna",            // attributed to its director
        progressionBusinessId: "biz_sarah", // tagged to the actor's business (access boundary)
        assignedUserId: "u_sarah",         // assigned to the creating progressor
        progressedBy: "progressor",        // -> serviceType outsourced
      }),
    );
  });

  it("only checks the member's OWN business link (no cross-business lookup)", async () => {
    await createTransactionAction(baseInput);
    expect(p.progressionBusinessClient.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { progressionBusinessId_agencyId: { progressionBusinessId: "biz_sarah", agencyId: "ag_donna" } },
      }),
    );
  });
});
