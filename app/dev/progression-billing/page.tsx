// /dev harness — full billing & invoice suite prototype for sales-progression
// businesses (critique 2026-11-25). Sample data only; no production wiring, no
// Stripe, no money movement. For sign-off on the rendered suite (light + dark)
// before any of it is built for real.

import { BillingSuite } from "./BillingSuite";

export const dynamic = "force-dynamic";

export default function ProgressionBillingDevPage() {
  return <BillingSuite />;
}
