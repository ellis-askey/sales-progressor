---
name: project_business_persale_charge_date_control
description: "Command Centre control to set/defer which monthly invoice a brought-in sale's £5 bills under; LIVE after push, built for the MbW Jan deferral"
metadata: 
  node_type: memory
  type: project
  originSessionId: 93e0670c-4dfa-4584-b08f-447b936ca447
---

Command Centre → progression business detail → **Billing tab** → "Per-sale charges" panel. First mutation on the previously read-only business workspace. Superadmin-only; sets `PropertyTransaction.businessPerSaleChargedAt` on selected **brought-in (migrated)** sales; refuses anything already invoiced to Stripe (invoicedAt-null guard); audit-logged.

**Why:** to park the [[project_boardwalk_mbw_onboarding]] import (£100 over 16, soon 20, sales) on Moves By Wright's **1 January** bill instead of 1 December.

**How timing actually works:** setting a date makes the £5 billable and groups it under that date's month on the in-app statement; the nightly job pushes it to Stripe where it rides the business's **next** monthly invoice (anchored to the 1st). Future dates do NOT defer the Stripe push. So: in December, **after the 1 Dec invoice has gone out**, set the date to a January day → nothing on December, £100 on MbW's January statement, collected on the 1 Jan invoice. The panel spells this out on screen.

Files: `lib/command/business-charges.ts` (loader), `app/command/(protected)/businesses/[id]/actions.ts` (`setPerSaleChargeDateAction`), `components/command/businesses/PerSaleChargesPanel.tsx`, wired into the billing tab. No schema change.

**Status: LIVE PROD (2026-11-30, pushed via `36e99822`).** Action it in early December: open the MbW business → Billing tab, set the brought-in sales' charge date to a January day AFTER the 1 Dec invoice has gone out. See [[reference_three_billing_flows]] (flow 2: biz→TSP £5/sale). Built same session as [[project_marketplace_independent_client_guard]].
