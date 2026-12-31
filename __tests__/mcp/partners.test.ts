/** @jest-environment node */
import type { Prisma } from "@prisma/client";
import { businessChange, personalChange } from "@/lib/mcp/actions/account-requests";
import { partnerPlan, readPartners } from "@/lib/services/mcp-partners";

jest.mock("@/lib/services/agent", () => ({ readFileViewMode: () => "all" }));

const director = { role: "director", agencyId: "office", progressionBusinessId: null,
  progressionBusinessRole: null, firmName: null, id: "me" };
const fee = { operation: "partner", partner: { action: "brokerFee", firmRef: "current", feePence: 1, vat: "plus" } } as const;

it("requires an agency director before querying any partner records", async () => {
  const query = jest.fn();
  const db = { agencyPreferredBroker: { findUnique: query }, agencyRecommendedSolicitor: { findMany: query } } as unknown as Prisma.TransactionClient;
  for (const actor of [{ ...director, role: "negotiator" }, { ...director, role: "viewer" },
    { ...director, progressionBusinessId: "business" },
    { ...director, agencyId: null, role: "sales_progressor", progressionBusinessId: "business", progressionBusinessRole: "owner" }]) {
    await expect(readPartners(db, actor, {})).rejects.toThrow();
    await expect(partnerPlan(db, actor, fee)).rejects.toThrow();
  }
  expect(query).not.toHaveBeenCalled();
});

it("confines partner writes to a single business setting with integer pence and a stated VAT basis", () => {
  const parse = (fields: object) => businessChange.safeParse({ ...fee, partner: { ...fee.partner, ...fields } }).success;
  expect(personalChange.safeParse(fee).success).toBe(false);
  expect(parse({ feePence: null })).toBe(true);
  expect(parse({ feePence: 0, vat: "inc" })).toBe(true);
  for (const input of [{ agencyId: "other" }, { saleRef: "sale" }, { contact: {} }, { feePence: 1.5 },
    { feePence: 2147483648 }, { feePence: -1 }, { vat: undefined }, { vat: "none" }]) expect(parse(input)).toBe(false);
});

it("rejects a guessed broker reference without writing to a shared directory", async () => {
  const findUnique = jest.fn().mockResolvedValue({ brokerFirmId: "different", brokerFirm: { name: "Unrelated" } });
  const db = { agencyPreferredBroker: { findUnique } } as unknown as Prisma.TransactionClient;
  await expect(partnerPlan(db, director, fee)).rejects.toThrow();
  expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({
    where: { agencyId: "office", brokerFirm: { isDemo: false } },
  }));
  expect(findUnique.mock.calls[0][0].select.brokerFirm.select.handlers.where).toEqual({ isDemo: false });
});

it("requires a firm choice and one handler for a new recommendation", async () => {
  const firm = jest.fn();
  const db = { solicitorFirm: { findFirstOrThrow: firm } } as unknown as Prisma.TransactionClient;
  const action = "recommendSolicitor" as const;
  for (const options of [{}, { firmRef: "firm" }, { firmRef: "firm", firmName: "new", handlerRef: "handler" },
    { firmRef: "firm", handlerRef: "handler", contact: { name: "Example", phone: "123", email: "contact@example.invalid" } }]) {
    await expect(partnerPlan(db, director, { operation: "partner",
      partner: { ...options, action, vat: "inc", feePence: null } })).rejects.toThrow();
  }
  expect(firm).not.toHaveBeenCalled();
});
