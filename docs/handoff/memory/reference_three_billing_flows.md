---
name: reference_three_billing_flows
description: "The three separate £-flows in the product — don't conflate; the £5 is the progression business's platform fee, from add not exchange"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 5177e3e9-bfef-4ee3-84b7-a44741346975
---

Three distinct money flows exist; I conflated them once (assumed the £5 was agency-paid, on exchange — both wrong). Keep them separate:

1. **Agency → TSP (platform):** self-managed = **free**; outsourced = £250/£300/£350 bands (or flat £50 on the outsourced-sunset pricing version). Charged **at exchange**. Anchor: `lib/billing/fee.ts` (`computeFee`).
2. **Progression business → TSP (platform):** the **£5 per sale**. Charged to the **external sales-progression company, NOT the agent/agency**. Counted **from when the sale is ADDED/handed over (not exchange)**, billed monthly on the **1st of the next month**. Anchor: `lib/command/businesses.ts` (`perSalePence` = "£5 × this month's charged sales").
3. **Progression business → its client agency:** the business's OWN rate-card invoice (the client-invoice suite), at exchange/completion. Anchor: `lib/progression/business-client-invoice.ts`.

**How to apply:** when reasoning about hand-over / Assign-a-sale / the Progressor Network, the agency handing a sale to an external progressor pays nothing — so no agency-facing fee warning belongs on that action. The £5 is flow 2 (the progressor's), which isn't tied to any single button. PRODUCT_TRUTH + code remain authoritative for exact figures. Related: [[project_business_billing_golive]], [[project_progressor_network]], [[project_outsourced_sunset]].
