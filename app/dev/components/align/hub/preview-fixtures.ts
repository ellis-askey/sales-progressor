// preview-fixtures.ts — deterministic, isolated DEV preview data for reviewing the
// diary + exchange forecast populated states directly in the Hub (account-exclusive).
// NOT inserted into any transaction; purely presentation inputs swapped client-side.

import type { DiaryEvent } from "./types";
import type { ForecastView } from "./lower/types";

// Exchange today (ready), completion today (ready), an exchange not-ready, a completion
// not-ready, and a long address — covers the states + the confirm / overflow controls.
export const DIARY_PREVIEW: DiaryEvent[] = [
  { type: "exchange", transactionId: "prev-1", address: "12 Oak Lane, Bath, BA1 2QR", status: "ready", readyToExchange: true, href: "/agent/transactions/prev-1" },
  { type: "completion", transactionId: "prev-2", address: "4 Mill Road, Bristol, BS1 5TF", status: "ready", href: "/agent/transactions/prev-2" },
  { type: "exchange", transactionId: "prev-3", address: "The Old Rectory, Fitzmaurice-Kellerman Lane, Little Chalfont, Amersham HP7 9ZZ", status: "not_ready", readyToExchange: false, href: "/agent/transactions/prev-3" },
  { type: "completion", transactionId: "prev-4", address: "9 Elm Street, Wells, BA5 2PL", status: "not_ready", href: "/agent/transactions/prev-4" },
];

export const FORECAST_PREVIEW: ForecastView = {
  weeks: [
    { label: "This wk", count: 3, isCurrent: true, feeLabel: "£4,031", files: [{ address: "12 Oak Lane, Bath", feeLabel: "£1,520" }, { address: "4 Mill Road, Bristol", feeLabel: "£1,311" }, { address: "9 Elm Street, Wells", feeLabel: "£1,200" }] },
    { label: "+1w", count: 6, isCurrent: false, feeLabel: "£8,310", files: [] },
    { label: "+2w", count: 2, isCurrent: false, feeLabel: "£2,450", files: [] },
    { label: "+3w", count: 0, isCurrent: false, feeLabel: null, files: [] },
    { label: "+4w", count: 9, isCurrent: false, feeLabel: "£12,450", files: [] },
  ],
  forecastTotal: 20,
  busiest: "+4w",
  showFee: true,
};
