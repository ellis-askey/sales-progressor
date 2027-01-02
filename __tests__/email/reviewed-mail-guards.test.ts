/** @jest-environment node */
import { claimAgentChase } from "@/lib/services/agent-chase-claim";
import { completeDigest, editedDigest } from "@/lib/email/pending-claim";
import { movedMailTime } from "@/lib/email/business-hours";
import { clientMailPaused } from "@/lib/email/client-mail-paused";

test("only one sender wins a chase for the same link and prior time across accounts", async () => {
  const held = new Set<string>();
  const createMany = jest.fn(async ({ data: [row] }: { data: { key: string }[] }) => {
    if (held.has(row.key)) return { count: 0 };
    held.add(row.key);
    return { count: 1 };
  });
  const db = { mcpIdempotencyKey: { createMany } } as unknown as Parameters<typeof claimAgentChase>[0];
  const result = await Promise.all(["a","b"].map(user => claimAgentChase(db, "link", null, user, "agency")));
  expect(result.filter(Boolean)).toHaveLength(1);
  expect(createMany).toHaveBeenCalledWith(expect.objectContaining({ skipDuplicates: true }));
  expect(await claimAgentChase(db, "link", new Date(1000), "a", "agency")).not.toBeNull();
});

const rowIds = ["a", "b", "c"];
const rows = rowIds.map(id => ({ id, emailType: "MILESTONE_CONFIRMATION",
  payload: { digestOverride: { subject: "Progress", text: "Three steps", rowIds } } }));

test("the combined text belongs only to the full set of reviewed steps", () => {
  expect(rows.every(editedDigest)).toBe(true);
  expect(completeDigest([...rows].reverse())).toBe(true);
  expect(completeDigest(rows.slice(1))).toBe(false);
  expect(completeDigest(rows.slice(2))).toBe(false);
  expect(completeDigest([...rows, { ...rows[0], id: "new" }])).toBe(false);
  expect(completeDigest([rows[0], rows[1], { ...rows[2], payload: {} }])).toBe(false);
  expect(completeDigest(rows.map(r => ({ ...r, payload: {} })))).toBe(true);
  expect(completeDigest(rows.map(r => ({ ...r, payload: { digestOverride: { subject: "Old", text: "Unknown steps" } } })))).toBe(false);
});

test.each([
  ["2027-01-13", "2027-01-13T08:00:00.000Z"],
  ["2027-07-14", "2027-07-14T07:00:00.000Z"],
  ["2027-07-17", "2027-07-19T07:00:00.000Z"],
])("moving to %s respects London opening time", (date, expected) => {
  expect(movedMailTime(date)?.toISOString()).toBe(expected);
});
test.each(["2027-02-31", "invalid", "2999-12-31"])("rejects unavailable date %s", value => {
  expect(movedMailTime(value)).toBeNull();
});
test("a paused party stays paused without blocking the other side", () => {
  const file = { clientEmailsPaused: false, vendorEmailsPaused: true, purchaserEmailsPaused: false };
  expect(clientMailPaused(file, "vendor")).toBe(true);
  expect(clientMailPaused(file, "purchaser")).toBe(false);
  expect(clientMailPaused({ ...file, clientEmailsPaused: true }, "purchaser")).toBe(true);
});
