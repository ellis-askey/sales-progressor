import type { Prisma, SaleIntake } from "@prisma/client";
import { saleAddressKey } from "@/lib/utils/address";
import { clearUndo, ownsObject, prepareTransfer } from "@/lib/sale-intake/transfers";
import { prisma } from "@/lib/prisma";
import { deleteFromStorage, storageObjectExists } from "@/lib/supabase-storage";
import { mapSale, submission } from "@/lib/sale-intake/input";

jest.mock("@/lib/prisma", () => ({ prisma: { saleIntake: { findFirst: jest.fn() } } }));
jest.mock("@/lib/supabase-storage", () => ({
  storageObjectExists: jest.fn(),
  deleteFromStorage: jest.fn(),
}));

describe("Add Sale address and chain review", () => {
  test("town, punctuation, case and postcode spacing can vary", () => {
    expect(saleAddressKey("Flat 1, 24 Rose Lane, Pinner, HA5 3QP")).toBe(
      saleAddressKey("Apartment 1, 24 Rose Lane, HA53QP"),
    );
    expect(saleAddressKey("24 Rose Lane, HA5 3QP")).toBe(saleAddressKey("24 ROSE LANE, Pinner, ha53qp"));
  });
  test.each([
    ["Flat 1, 24 Rose Lane", "Flat 12, 4 Rose Lane"],
    ["2-4 Rose Lane", "24 Rose Lane"],
    ["Flat 1, Rowan House", "Flat 1, Rose House"],
  ])("distinguishes %s and %s", (a, b) => {
    expect(saleAddressKey(a + ", HA5 3QP")).not.toBe(saleAddressKey(b + ", HA5 3QP"));
  });
  test("only selected chain invitations must have distinct recipients", () => {
    const invited = {
      side: "up",
      street: "1 Hill Road",
      uid: "first",
      email: "test@example.com",
      invite: true,
      kind: "external",
    };
    const next = { ...invited, street: "2 Hill Road", email: "TEST@example.com", uid: "second" };
    const build = (links: unknown[], fields = {}) =>
      mapSale(
        submission.parse({
          d: { street: "14 Rose Lane", tenure: "Freehold", links, ...fields },
          out: false,
          fund: "Cash",
        }),
        undefined,
        "actor",
      );
    expect(build([invited]).inviteIndexes).toEqual([0]);
    expect(() => build([invited, next])).toThrow(/separate/);
    expect(build([invited, { ...next, invite: false }]).inviteIndexes).toEqual([0]);
    expect(() => build([{ ...next, phone: "342" }])).toThrow(/phone/);
    expect(() => build([next], { buyer: "A", buyerEmail: invited.email })).toThrow(/separate/);
  });
});

const ref = { id: "draft", revision: 4 };
const property = { id: "sale", agencyId: "agency", propertyAddress: "24 Rose Lane, Pinner, HA5 3QP" };
const buyer = { name: "Pat Jones", email: "pat@example.com" };
const pdf = (n: number) => ({
  name: n + ".pdf",
  size: 4000,
  type: "application/pdf",
  path: "intake/author/draft/97d618f8-70c4-4a28-9852-780603f9091" + n + ".pdf",
});
function draft(extra = {}) {
  return {
    ...ref,
    agencyId: property.agencyId,
    authorId: "author",
    workspace: "agency:agency",
    payload: {
      entry: "new",
      out: false,
      fund: "Cash",
      d: {
        street: "24 Rose Lane",
        pc: "HA53QP",
        tenure: "Freehold",
        buyer: buyer.name,
        buyerEmail: buyer.email,
        buyer2: "Jo Jones",
        buyer2Email: "jo@example.com",
        buyerReceived: true,
        sellerReceived: false,
        memo: pdf(1),
        papers: [pdf(2)],
        ...extra,
      },
    },
  } as unknown as SaleIntake;
}
describe("Add Sale relist", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.saleIntake.findFirst as jest.Mock).mockResolvedValue(draft());
    (storageObjectExists as jest.Mock).mockResolvedValue(true);
    (deleteFromStorage as jest.Mock).mockResolvedValue(undefined);
  });
  test("claims an exact unsold revision once and transfers joint buyers, receipts and documents", async () => {
    const transfer = await prepareTransfer(ref, property, "author", buyer);
    expect(transfer.receiptCodes).toEqual(["PM2"]);
    const db = {
      saleIntake: { deleteMany: jest.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValue({ count: 0 }) },
      contact: { createMany: jest.fn() },
      transactionDocument: { createMany: jest.fn() },
    };
    const tx = db as unknown as Prisma.TransactionClient;
    await transfer.commit(tx, "round");
    expect(db.saleIntake.deleteMany).toHaveBeenCalledWith({
      where: {
        ...ref,
        agencyId: property.agencyId,
        authorId: "author",
        saleId: null,
      },
    });
    expect(db.contact.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ name: "Jo Jones", propertyTransactionId: "sale", buyerRoundId: "round" })],
    });
    expect(db.transactionDocument.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ source: "agent", storagePath: pdf(2).path }),
        expect.objectContaining({ source: "mos", storagePath: pdf(1).path }),
      ],
    });
    await expect(transfer.commit(tx, "round")).rejects.toThrow(/changed/);
    expect(db.contact.createMany).toHaveBeenCalledTimes(1);
  });
  test("requires the same property and owned, available documents", async () => {
    await expect(
      prepareTransfer(ref, { ...property, propertyAddress: "2 Other Street" }, "author", buyer),
    ).rejects.toThrow(/property/);
    expect(ownsObject("other", ref.id, pdf(1).path)).toBe(false);
    (storageObjectExists as jest.Mock).mockResolvedValue(false);
    await expect(prepareTransfer(ref, property, "author", buyer)).rejects.toThrow(/document/);
  });
  test("the removed paper stays recoverable until commit and live documents are protected", async () => {
    await clearUndo(draft({ undoPaper: pdf(1) }));
    await clearUndo(draft({ undoPaper: pdf(2) }));
    await clearUndo(draft({ undoPaper: { ...pdf(3), path: "other/" + pdf(3).path } }));
    expect(deleteFromStorage).not.toHaveBeenCalled();
    await clearUndo(draft({ undoPaper: pdf(3) }));
    expect(deleteFromStorage).toHaveBeenCalledWith(pdf(3).path);
  });
});
