// lib/format/money.ts — shared UK currency formatting, so financial values aren't
// formatted independently in every component. Governed by the numerical-formatting
// standard (Typography + Content & Component Governance + Dimensions & Responsiveness):
//   • Desktop / where space allows: the FULL, accurately-formatted figure with
//     thousands separators and no misleading approximation symbol (moneyFull).
//   • Genuinely space-constrained contexts (mobile, compact tablet, chart axes):
//     a compact figure (moneyCompact) — the full value stays available via a title/
//     tooltip at the call site.
// Inputs are pence. No rounding of the underlying calculation — presentation only.

const GBP = (pounds: number) => `£${pounds.toLocaleString("en-GB")}`;

/** Exact, fully-separated figure, e.g. 403100 → "£4,031". No approximation symbol. */
export function moneyFull(pence: number | null | undefined): string {
  if (pence == null) return "£0";
  return GBP(Math.round(pence / 100));
}

/** Compact figure for constrained space, e.g. 403100 → "£4k", 14_600_000_00 → "£14.6m".
 *  Not prefixed with "≈" — compact is a presentation choice, not an approximate value. */
export function moneyCompact(pence: number | null | undefined): string {
  if (pence == null) return "£0";
  const p = Math.round(pence / 100);
  if (Math.abs(p) >= 1_000_000) return `£${(p / 1_000_000).toFixed(1).replace(/\.0$/, "")}m`;
  if (Math.abs(p) >= 1_000) return `£${(p / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return GBP(p);
}
