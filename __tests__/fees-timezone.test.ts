/** @jest-environment node */
// Proves the fees.ts working-day logic judges the EUROPE/LONDON calendar day, not
// the server-local (UTC on Vercel) clock. Each case uses an instant that sits on a
// DIFFERENT calendar day in UTC vs London, so a server-local implementation would
// classify it wrongly. rollToBusinessDay / businessDaysSince are the exported
// surface; the internal predicates are exercised through them.
import { rollToBusinessDay, businessDaysSince } from "@/lib/services/fees";

const iso = (d: Date) => d.toISOString();

describe("fees.ts working-day logic is Europe/London based", () => {
  test("BST: 23:30Z Sunday is already a working Monday in London — no roll", () => {
    // 2026-06-07T23:30Z → London (BST, +1) = 2026-06-08 00:30, a normal Monday.
    // Server-local (UTC) would see Sunday and roll forward a day; London must not.
    const instant = new Date("2026-06-07T23:30:00.000Z");
    expect(iso(rollToBusinessDay(instant))).toBe("2026-06-07T23:30:00.000Z");
  });

  test("BST: 23:30Z before a bank-holiday Monday rolls to the Tuesday (London)", () => {
    // 2026-05-24T23:30Z → London = 2026-05-25 (Spring bank holiday, Monday). Not
    // deliverable → roll to Tue 2026-05-26 (instant +24h = 2026-05-25T23:30Z).
    const instant = new Date("2026-05-24T23:30:00.000Z");
    expect(iso(rollToBusinessDay(instant))).toBe("2026-05-25T23:30:00.000Z");
  });

  test("GMT: an ordinary weekday instant is unchanged", () => {
    // 2026-02-03T09:00Z → London (GMT) = 2026-02-03 (Tuesday). Deliverable, no roll.
    const instant = new Date("2026-02-03T09:00:00.000Z");
    expect(iso(rollToBusinessDay(instant))).toBe("2026-02-03T09:00:00.000Z");
  });

  test("weekend rolls to Monday (London)", () => {
    // Saturday 2026-10-24T12:00Z → roll to Monday 2026-10-26.
    const instant = new Date("2026-10-24T12:00:00.000Z");
    expect(iso(rollToBusinessDay(instant))).toBe("2026-10-26T12:00:00.000Z");
  });

  test("Christmas close-down (closure window) rolls past the break", () => {
    // 2026-12-25 (Christmas) through the closure window reopens Mon 2026-01-04 2027.
    const instant = new Date("2026-12-25T10:00:00.000Z");
    expect(iso(rollToBusinessDay(instant))).toBe("2027-01-04T10:00:00.000Z");
  });

  test("businessDaysSince counts London working days across a weekend", () => {
    // Fri 2026-06-05 12:00Z → Tue 2026-06-09 12:00Z: Mon(8) + Tue(9) = 2 (Sat/Sun out).
    expect(businessDaysSince(new Date("2026-06-05T12:00:00.000Z"), new Date("2026-06-09T12:00:00.000Z"))).toBe(2);
  });

  test("businessDaysSince excludes a bank holiday", () => {
    // Fri 2026-05-22 → Wed 2026-05-27: Mon 25 is Spring BH, so Tue(26) + Wed(27) = 2.
    expect(businessDaysSince(new Date("2026-05-22T12:00:00.000Z"), new Date("2026-05-27T12:00:00.000Z"))).toBe(2);
  });
});
