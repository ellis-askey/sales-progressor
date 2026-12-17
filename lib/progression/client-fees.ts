// A progressor's per-client rate card — how they charge for the sales they
// progress for a given client agency. Stored as JSON on
// ProgressionBusinessClient.feeModel, validated here. Pure + isomorphic: used by
// the Overview service (server) and the fee-engine editor (client).

export type FlatFee = { type: "flat"; pence: number };
export type TieredBand = { uptoPence: number | null; pence: number };
export type TieredFee = { type: "tiered"; bands: TieredBand[] };
export type PercentFee = { type: "percent"; bps: number }; // basis points: 30 = 0.30%
// Two flat fees chosen by the sale's tenure: freehold vs leasehold. Leasehold work
// (management packs, extra enquiries) usually warrants a higher fee.
export type TenureFee = { type: "tenure"; freeholdPence: number; leaseholdPence: number };
export type ClientFeeModel = FlatFee | TieredFee | PercentFee | TenureFee;

export const DEFAULT_FEE_MODEL: ClientFeeModel = { type: "flat", pence: 30000 }; // £300 / sale

export const DEFAULT_TIERS: TieredBand[] = [
  { uptoPence: 30000000, pence: 25000 },  // up to £300k -> £250
  { uptoPence: 50000000, pence: 35000 },  // £300k–£500k -> £350
  { uptoPence: 75000000, pence: 45000 },  // £500k–£750k -> £450
  { uptoPence: null, pence: 55000 },       // £750k+ -> £550
];

/**
 * The fee (pence) this model charges for a sale, or null. `tenure` is only needed
 * by the tenure model ("freehold"/"leasehold"); it is ignored by the others.
 * A tenure model defaults to the freehold fee when tenure is unknown, so it is
 * always computable (never "unpriceable" like a price-based model with no price).
 */
export function calculateClientFee(
  model: ClientFeeModel | null,
  pricePence: number | null,
  tenure?: string | null,
): number | null {
  if (!model) return null;
  switch (model.type) {
    case "flat":
      return model.pence;
    case "percent":
      return pricePence == null ? null : Math.round((pricePence * model.bps) / 10000);
    case "tenure":
      return tenure === "leasehold" ? model.leaseholdPence : model.freeholdPence;
    case "tiered": {
      if (pricePence == null) return null;
      const bands = [...model.bands].sort(
        (a, b) => (a.uptoPence ?? Number.POSITIVE_INFINITY) - (b.uptoPence ?? Number.POSITIVE_INFINITY),
      );
      for (const b of bands) if (b.uptoPence == null || pricePence <= b.uptoPence) return b.pence;
      return bands.length ? bands[bands.length - 1].pence : null;
    }
  }
}

/** Validate/sanitise unknown JSON (from the DB or a form) into a ClientFeeModel. */
export function parseFeeModel(raw: unknown): ClientFeeModel | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.type === "flat" && typeof o.pence === "number" && o.pence >= 0) {
    return { type: "flat", pence: Math.round(o.pence) };
  }
  if (o.type === "percent" && typeof o.bps === "number" && o.bps >= 0 && o.bps <= 10000) {
    return { type: "percent", bps: Math.round(o.bps) };
  }
  if (
    o.type === "tenure" &&
    typeof o.freeholdPence === "number" && o.freeholdPence >= 0 &&
    typeof o.leaseholdPence === "number" && o.leaseholdPence >= 0
  ) {
    return { type: "tenure", freeholdPence: Math.round(o.freeholdPence), leaseholdPence: Math.round(o.leaseholdPence) };
  }
  if (o.type === "tiered" && Array.isArray(o.bands)) {
    const rawBands = o.bands.filter((b): b is Record<string, unknown> => !!b && typeof b === "object");
    // A malformed band must invalidate the whole rate card (→ treated as "fee not
    // set"), never silently become a £0 band that reads as "free" (audit P5).
    const bands: TieredBand[] = [];
    let valid = rawBands.length > 0;
    for (const b of rawBands) {
      const uptoOk = b.uptoPence == null || (typeof b.uptoPence === "number" && b.uptoPence >= 0);
      const penceOk = typeof b.pence === "number" && b.pence >= 0;
      if (!uptoOk || !penceOk) { valid = false; break; }
      bands.push({ uptoPence: typeof b.uptoPence === "number" ? Math.round(b.uptoPence) : null, pence: Math.round(b.pence as number) });
    }
    if (valid && bands.length) return { type: "tiered", bands };
  }
  return null;
}

/** A one-line human summary of a fee model. */
export function feeModelSummary(model: ClientFeeModel | null): string {
  if (!model) return "No fee model set";
  if (model.type === "flat") return `£${(model.pence / 100).toLocaleString()} per sale`;
  if (model.type === "percent") return `${(model.bps / 100).toFixed(2)}% of price`;
  if (model.type === "tenure") return `£${(model.freeholdPence / 100).toLocaleString()} freehold · £${(model.leaseholdPence / 100).toLocaleString()} leasehold`;
  return `Tiered · ${model.bands.length} price bands`;
}

/** Validate before writing. Keep the historical read/calculation path intact. */
export function validPricingDraft(model: ClientFeeModel): boolean {
  const amount = (n:number) => Number.isSafeInteger(n) && n >= 0;
  switch(model.type){
    case "flat": return amount(model.pence);
    case "tenure": return amount(model.freeholdPence) && amount(model.leaseholdPence);
    case "percent": return amount(model.bps) && model.bps <= 10000;
    case "tiered": {
      let previous = -1;
      return model.bands.length > 0 && model.bands.every((band,index) => {
        if(!amount(band.pence)) return false;
        if(band.uptoPence === null) return index === model.bands.length-1;
        if(!amount(band.uptoPence) || band.uptoPence <= previous) return false;
        previous=band.uptoPence;
        return true;
      });
    }
  }
}

/** Reject lossy normalisation when saving or using captured terms. */
export function validatedFeeTerms(raw: unknown): ClientFeeModel | null {
  const model = parseFeeModel(raw);
  if (!model || !validPricingDraft(model)) return null;
  const input = raw as Record<string,unknown>;
  if (model.type === "tiered") {
    const bands = input.bands;
    if (!Array.isArray(bands) || bands.length !== model.bands.length) return null;
    return model.bands.every((v,i) =>
      bands[i]?.uptoPence === v.uptoPence && bands[i]?.pence === v.pence
    ) ? model : null;
  }
  return Object.entries(model).every(([key,val]) => input[key] === val) ? model : null;
}

/** The agreement is fixed at assignment. The value used for a variable fee is not. */
export function assignedClientFee(sale: {
  clientFeeTerms: unknown;
  priceAtExchange: number | null;
  purchasePrice: number | null;
  tenure?: string | null;
}) {
  return calculateClientFee(validatedFeeTerms(sale.clientFeeTerms), sale.priceAtExchange ?? sale.purchasePrice, sale.tenure);
}
