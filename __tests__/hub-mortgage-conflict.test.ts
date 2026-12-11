import { mortgageExpiryContext } from "@/lib/hub-mortgage-conflict";

const day = (date: string) => new Date(date + "T12:00:00Z");
const now = day("2026-12-11");

test("distinguishes a confirmed expiry conflict from an estimated one", () => {
  expect(mortgageExpiryContext(day("2026-12-18"), day("2026-12-23"), false, now).conflict).toBe("confirmed");
  expect(mortgageExpiryContext(day("2026-12-18"), day("2026-12-23"), true, now).conflict).toBe("potential");
});

test("uses the effective date supplied by Hub and recalculates after renewal", () => {
  const automatic = day("2026-12-17");
  const manualOverride = day("2026-12-23");
  expect(mortgageExpiryContext(day("2026-12-18"), automatic, false, now).conflict).toBeUndefined();
  expect(mortgageExpiryContext(day("2026-12-18"), manualOverride, false, now).conflict).toBe("confirmed");
  expect(mortgageExpiryContext(day("2027-01-04"), manualOverride, false, now).conflict).toBeUndefined();
});

test("keeps expiry visible without an exchange date and avoids a same-day conflict", () => {
  const past = day("2026-12-10");
  expect(mortgageExpiryContext(past, null, false, now)).toEqual({ expired: true, conflict: undefined });
  expect(mortgageExpiryContext(null, past, false, now)).toEqual({ expired: false, conflict: undefined });
  expect(mortgageExpiryContext(past, past, false, now).conflict).toBeUndefined();
});

test("compares London calendar days across BST", () => {
  const expiry = new Date("2026-06-11T23:30:00Z");
  const exchange = new Date("2026-06-12T12:00:00Z");
  expect(mortgageExpiryContext(expiry, exchange, false, exchange)).toEqual({ expired: false, conflict: undefined });
});
