/** @jest-environment node */
import { saveSideNotes } from "@/lib/intro-call/notes";

const scope = { kind: "agency" as const, agencyIds: ["agency-a"] };
const updateMany = jest.fn();
const db = { propertyTransaction: { updateMany } } as unknown as Parameters<typeof saveSideNotes>[0];

beforeEach(() => updateMany.mockReset().mockResolvedValue({ count: 1 }));

it.each([
  [undefined, "purchaser", "Notes", "round"],
  [" ", "vendor", "Notes", null],
  [123, "vendor", "Notes", null],
  ["sale", "unknown", "Notes", "round"],
  ["sale", "purchaser", "Notes", undefined],
  ["sale", "purchaser", "Notes", "  "],
  ["sale", "purchaser", "Notes", 123],
  ["sale", "purchaser", null, "round"],
])("refuses an incomplete introduction edit before the write (%#)", async (...args) => {
  const edit = saveSideNotes as (...args: unknown[]) => Promise<unknown>;
  await expect(edit(db, scope, ...args)).rejects.toThrow("Reopen the introduction");
  expect(updateMany).not.toHaveBeenCalled();
});

it("binds an explicit null buyer round to a sale with no round", async () => {
  await saveSideNotes(db, scope, "sale", "purchaser", "Old sale", null);
  expect(updateMany).toHaveBeenCalledWith({
    where: { id: "sale", agencyId: "agency-a", activeBuyerRoundId: null },
    data: { introCallPurchaserNotes: "Old sale", introCallPurchaserNotesAt: expect.any(Date) },
  });
});

it("keeps a seller edit independent of the purchaser round", async () => {
  await saveSideNotes(db, scope, "sale", "vendor", "   ");
  expect(updateMany).toHaveBeenCalledWith({
    where: { id: "sale", agencyId: "agency-a" },
    data: { introCallVendorNotes: null, introCallVendorNotesAt: expect.any(Date) },
  });
});
