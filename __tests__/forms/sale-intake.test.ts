import { restoreDraftAgencies } from "@/lib/sale-intake/drafts";
import { mapSale, money, submission } from "@/lib/sale-intake/input";
import { checkOutsourcedHandoverReadiness } from "@/lib/services/handover-readiness";

const base = { street: "27 Orchard Road", town: "Maldon", pc: "CM9 5HA", tenure: "Freehold", price: "456789.01" };
const build = (fields: object = {}, overrides: object = {}, client?: string) =>
  mapSale(
    submission.parse({
      d: { ...base, ...fields },
      out: false,
      fund: "Cash",
      ...overrides,
    }),
    client,
    "actor",
  );

describe("Add Sale review", () => {
  it("restores the correct client on refresh and omits disconnected clients", () => {
    const current = { id: "client", agency: "Current name", rate: { pence: 23750 } };
    const rows = [
      { entry: "client", agencyId: "client" },
      { entry: "client", agencyId: "removed" },
      { entry: "client", agencyId: "client", agency: { agency: "Stale name" } },
    ];
    const drafts = restoreDraftAgencies(rows, [{ ...current, id: "other" }, current]);
    expect(drafts.map((d) => d.agency)).toEqual([current, current]);
  });
  it("can start an incomplete file and converts pounds to pence", () => {
    const { input, recipients, receiptCodes } = build();
    expect(input.purchasePrice).toBe(45678901);
    expect(input.propertyAddress).toBe("27 Orchard Road, Maldon, CM9 5HA");
    expect(input.contacts).toEqual([]);
    expect(recipients.size).toBe(0);
    expect(receiptCodes).toEqual([]);
  });
  it("records the two acknowledgements independently", () => {
    expect(build({ buyerReceived: true }).receiptCodes).toEqual(["PM2"]);
    expect(build({ sellerReceived: true }).receiptCodes).toEqual(["VM2"]);
    expect(build({ buyerReceived: true, sellerReceived: true }).receiptCodes).toEqual(["VM2", "PM2"]);
  });
  it("keeps referrals independent even when one firm acts on both sides", () => {
    const common = { firmId: "same", referred: true };
    expect(build({ sellerLaw: { ...common, fee: "12.10" }, buyerLaw: { ...common, fee: "42.50" } }).fees).toEqual([
      4250, 1210,
    ]);
    expect(build({ sellerLaw: { ...common, fee: "13" } }).fees).toEqual([null, 1300]);
  });
  it("only invites the selected recipient and never reuses edits for a changed address", () => {
    const contact = { buyer: "Amy", buyerEmail: "amy@example.invalid" };
    const item = { headline: "This file" };
    const state = { mail: { copies: { "buyer|amy@example.invalid|Amy": item } } };
    expect(build(contact).recipients.size).toBe(0);
    const selected = { ...contact, buyerInvite: true };
    expect(build(selected, state).recipients.get(contact.buyerEmail)).toEqual(item);
    expect(
      build({ ...selected, buyerEmail: "new@example.invalid" }, state).recipients.get("new@example.invalid"),
    ).toBeUndefined();
    expect(build({ ...selected, provider: "external" }, { out: true }).recipients.size).toBe(0);
    expect(build(selected, {}, "client").recipients.size).toBe(0);
  });
  it("separates a business adding for a client from an agency handing over", () => {
    expect(build({}, {}, "client").input.clientAgencyId).toBe("client");
    expect(() => build({}, { out: true })).toThrow("Choose a progressor");
    const sale = {
      provider: "partner",
      buyer: "Martin",
      seller: "Anna",
      sellerPhone: "01632960041",
      buyerEmail: "martin@example.invalid",
      sellerLaw: { firmId: "A", contactId: "B" },
      buyerLaw: { firmId: "C", contactId: "D" },
    };
    const check = (data: object) =>
      checkOutsourcedHandoverReadiness(
        build(data, { out: true }).input as Parameters<typeof checkOutsourcedHandoverReadiness>[0],
      ).ready;
    expect(check(sale)).toBe(true);
    expect(check({ ...sale, buyerEmail: "" })).toBe(false);
    expect(check({ ...sale, sellerPhone: "" })).toBe(false);
    expect(check({ ...sale, sellerLaw: { firmId: "A" } })).toBe(false);
  });
  it("keeps unknown links, existing file ids, directions and opted-in rows", () => {
    const { input, inviteIndexes } = build({
      links: [
        { kind: "unknown", side: "up" },
        { kind: "file", side: "down", uid: "old", sourceId: "actual" },
        { side: "up", street: "12 Road", email: "one@example.invalid" },
        { side: "down", street: "7 Drive", email: "one@example.invalid", invite: true },
      ],
    });
    expect(input.chain?.stubs.map((x) => x.direction)).toEqual(["above", "below", "above", "below"]);
    expect(input.chain?.stubs[1].linkTransactionId).toBe("actual");
    expect(inviteIndexes).toEqual([3]);
  });
  it("rejects contradictions, an unreviewed memo, duplicated contacts and invalid amounts", () => {
    expect(() => build({ onward: true, ends: { up: true } })).toThrow("both ends");
    expect(() => build({ checks: ["street"] })).toThrow("highlighted");
    expect(() =>
      build({
        buyer: "Joe",
        seller: "Ben",
        buyerEmail: "shared@example.invalid",
        sellerEmail: "shared@example.invalid",
      }),
    ).toThrow();
    expect(() => money("100.1", true)).toThrow();
    expect(() => money("1.234")).toThrow();
    expect(() => build({ price: "", basis: "percent", pctFee: "1.25" })).toThrow("sale price");
  });
});
