/** @jest-environment node */
import { draftChange, saleDraftsEnabled } from "@/lib/mcp/actions/sale-draft-requests";
import { draftSummary } from "@/lib/services/mcp-sale-drafts";

jest.mock("@/lib/sale-intake/transfers", () => ({ ownsObject: jest.fn() }));

const id = "13288521-0fe0-40ae-b5fe-254f541b4038";
const base = { id, revision: 1, agency: { name: "Agency" }, agencyId: "agency", updatedAt: new Date(0) };
const key = { revision: 1, draftRef: id };

it("requires a known revision for every edit and refuses approval input that contains storage, routing or invitation choices", () => {
  const person = { side: "seller", position: 1, name: "Example person" };
  const edit = { operation: "person", ...key, person };
  expect(draftChange.safeParse(edit).success).toBe(true);
  for (const fields of [{ revision: 0 }, { revision: undefined }, { draftRef: "another" }, { clientRef: "other" },
    { actorId: "someone" }, { memo: {} }, { out: true }, { person: { ...person, invite: true } },
    { person: { ...person, position: 5 } }]) expect(draftChange.safeParse({ ...edit, ...fields }).success).toBe(false);
  expect(draftChange.safeParse({ operation: "discard", draftRef: id }).success).toBe(false);
  expect(draftChange.safeParse({ operation: "start", street: " ", draftRef: id }).success).toBe(false);
});

it("requires pounds in the New sale format", () => {
  const edit = { operation: "property", ...key };
  for (const pricePounds of ["240001.05", "0", "", "231500"]) {
    expect(draftChange.safeParse({ ...edit, pricePounds }).success).toBe(true);
  }
  for (const pricePounds of ["240,000", "£100", 1, "1.502", "1e6", "-1"]) {
    expect(draftChange.safeParse({ ...edit, pricePounds }).success).toBe(false);
  }
});

it("leaves out memo, private message, upload and unrecognised fields even on detail", () => {
  const row = { ...base, payload: { d: { buyer2: "Example", buyer2Phone: "123", street: "Test address", note: "hidden",
    seller: { private: "hidden" }, undoPaper: { path: "hidden" } }, s: { street: "hidden" }, mail: { copies: { example: "hidden" } } } };
  const summary = draftSummary(row, false);
  expect(summary).not.toHaveProperty("people");
  expect(JSON.stringify(summary)).not.toContain("Example");
  const detail = draftSummary(row, true);
  expect(detail).toMatchObject({ canDiscard: false, hasAttachments: true, people: [{ side: "buyer", position: 2, name: "Example" }] });
  expect(JSON.stringify(detail)).not.toContain("hidden");
});

it("shows a saved memorandum check only in detail and keeps unsupported fields private", () => {
  const row = { ...base, payload: { d: { memo: { name: "private-file.pdf" }, checks: ["pc", "rawPrivateKey"],
    pc: "AB1 2CD", rawPrivateKey: "private-value" } } };
  expect(draftSummary(row, false)).not.toHaveProperty("memoChecks");
  const detail = draftSummary(row, true);
  expect(detail).toMatchObject({ memoChecks: [{ field: "pc" }, { inTsp: true }] });
  expect(JSON.stringify(detail)).not.toMatch(/rawPrivateKey|private-value|private-file/);
  const change = { operation: "confirmMemoDetail", draftRef: id, revision: 1, field: "pc", value: "AB1 2CD" };
  expect(draftChange.safeParse(change).success).toBe(true);
  expect(draftChange.safeParse({ ...change, document: "unexpected" }).success).toBe(false);
});

it("keeps removal of attached or older drafts in the original notebook", () => {
  expect(draftSummary({ ...base, payload: { d: {} } }, false).canDiscard).toBe(true);
  expect(draftSummary({ ...base, id: "legacy-123456789123456", payload: { d: {} } }, false).canDiscard).toBe(false);
  for (const d of [{ memo: {} }, { picture: {} }, { undoPaper: {} }, { papers: [{}] }]) {
    expect(draftSummary({ ...base, payload: { d } }, false).canDiscard).toBe(false);
  }
});

it("keeps New sale opt-in on production and honours an explicit shutdown everywhere", () => {
  const env = process.env;
  try {
    process.env = { ...env, VERCEL_ENV: "production" };
    delete process.env.ADD_SALE_GLASS;
    expect(saleDraftsEnabled()).toBe(false);
    process.env.ADD_SALE_GLASS = "true";
    expect(saleDraftsEnabled()).toBe(true);
    process.env.VERCEL_ENV = "preview";
    process.env.ADD_SALE_GLASS = "false";
    expect(saleDraftsEnabled()).toBe(false);
  } finally {
    process.env = env;
  }
});
