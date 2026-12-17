// Pure rate-card logic: pricing a sale from a fee model, and validating stored
// JSON back into a typed model.
import { calculateClientFee, parseFeeModel, validatedFeeTerms, validPricingDraft } from "@/lib/progression/client-fees";

describe("calculateClientFee", () => {
  it("flat charges the same fee regardless of price", () => {
    expect(calculateClientFee({ type: "flat", pence: 30000 }, 45000000)).toBe(30000);
    expect(calculateClientFee({ type: "flat", pence: 30000 }, null)).toBe(30000);
  });

  it("percent is basis points of the price", () => {
    // 0.30% of £450,000 = £1,350
    expect(calculateClientFee({ type: "percent", bps: 30 }, 45000000)).toBe(135000);
    expect(calculateClientFee({ type: "percent", bps: 30 }, null)).toBeNull();
  });

  it("tiered picks the band the price falls in (and the open top band above all)", () => {
    const m = { type: "tiered" as const, bands: [
      { uptoPence: 30000000, pence: 25000 },
      { uptoPence: 50000000, pence: 35000 },
      { uptoPence: null, pence: 55000 },
    ] };
    expect(calculateClientFee(m, 25000000)).toBe(25000); // £250k -> first band
    expect(calculateClientFee(m, 45000000)).toBe(35000); // £450k -> middle band
    expect(calculateClientFee(m, 90000000)).toBe(55000); // £900k -> open top band
  });

  it("tenure charges by tenure, defaulting to freehold when unknown", () => {
    const m = { type: "tenure" as const, freeholdPence: 30000, leaseholdPence: 40000 };
    expect(calculateClientFee(m, 45000000, "leasehold")).toBe(40000);
    expect(calculateClientFee(m, 45000000, "freehold")).toBe(30000);
    expect(calculateClientFee(m, null, null)).toBe(30000);      // unknown tenure -> freehold
    expect(calculateClientFee(m, null)).toBe(30000);            // tenure arg omitted -> freehold
  });

  it("returns null for no model", () => {
    expect(calculateClientFee(null, 100)).toBeNull();
  });
});

describe("parseFeeModel", () => {
  it("accepts valid shapes", () => {
    expect(parseFeeModel({ type: "flat", pence: 30000 })).toEqual({ type: "flat", pence: 30000 });
    expect(parseFeeModel({ type: "percent", bps: 30 })).toEqual({ type: "percent", bps: 30 });
    expect(parseFeeModel({ type: "tiered", bands: [{ uptoPence: null, pence: 500 }] }))
      .toEqual({ type: "tiered", bands: [{ uptoPence: null, pence: 500 }] });
    expect(parseFeeModel({ type: "tenure", freeholdPence: 30000, leaseholdPence: 40000 }))
      .toEqual({ type: "tenure", freeholdPence: 30000, leaseholdPence: 40000 });
  });

  it("rejects junk / out-of-range", () => {
    expect(parseFeeModel(null)).toBeNull();
    expect(parseFeeModel({ type: "flat" })).toBeNull();
    expect(parseFeeModel({ type: "percent", bps: 99999 })).toBeNull();
    expect(parseFeeModel({ type: "tiered", bands: [] })).toBeNull();
    expect(parseFeeModel({ type: "tenure", freeholdPence: 30000 })).toBeNull(); // missing leaseholdPence
    expect(parseFeeModel({ type: "nope" })).toBeNull();
  });
});

describe("pricing changes", () => {
  it("distinguishes a cleared amount from an explicitly entered zero", () => {
    expect(validPricingDraft({type:"flat",pence:NaN})).toBe(false);
    expect(validPricingDraft({type:"flat",pence:0})).toBe(true);
    expect(validPricingDraft({type:"tenure",freeholdPence:30000,leaseholdPence:NaN})).toBe(false);
    expect(validPricingDraft({type:"percent",bps:10001})).toBe(false);
  });
  it("rejects duplicate, reversed and unreachable bands", () => {
    const valid = (...limits:(number|null)[]) => validPricingDraft({type:"tiered",bands:limits.map(uptoPence=>({uptoPence,pence:25000}))});
    expect(valid(100,100,null)).toBe(false);
    expect(valid(200,100,null)).toBe(false);
    expect(valid(100,null,200)).toBe(false);
    expect(valid(100,200,null)).toBe(true);
  });
});

test("captured terms must be complete, ordered and exact",()=>{
  for(const input of [
    {type:"flat",pence:0.5}, {type:"percent",bps:7.5}, {type:"tenure",freeholdPence:10},
    {type:"tiered",bands:[null,{pence:10,uptoPence:null}]},
    {type:"tiered",bands:[{pence:10}]},
    {type:"tiered",bands:[{pence:1,uptoPence:100},{pence:1,uptoPence:90}]},
  ]) expect(validatedFeeTerms(input)).toBeNull();
  expect(validatedFeeTerms({type:"flat",pence:0})).toEqual({type:"flat",pence:0});
});
