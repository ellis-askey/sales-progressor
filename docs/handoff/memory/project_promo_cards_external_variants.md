---
name: project_promo_cards_external_variants
description: Promo cards redesign shipped; external demo + partners variants deferred agency-only
metadata: 
  node_type: memory
  type: project
  originSessionId: 4ee1519d-d6f7-4c61-b0d6-c20ed6d47340
---

The three hub/empty-state promo cards (shared `components/agent/PromoCard.tsx`, solid coral `IconTile`, glow removed 2026-11-25) were redesigned off prod critique #3. Shipped state:

- **Email** nudge (`EmailSetupPrompt`): BOTH audiences live — agency copy + external-business copy (`audience="business"`, hub mounts for business owners).
- **Demo** card (`AllFilesEmptyState`): agency only — gated `{!isProg && …}`. External hidden because the "Explore demo sale" button opens `getOrCreateDemoSaleAction`, which is agency-keyed (throws for agencyId-null external businesses).
- **Partners** card (`PartnersEmptyState`): agency only — external users never reach it (they render the generic `EmptyDirectory`); its add-flows are agency-keyed.

**Founder decision (2026-11-25): leave demo + partners agency-only.** External users get a clean lighter experience (email card + tidy empty states). #3 ticked on that basis.

**Deferred follow-up (copy already written, in the transcript / my dev page):** to give external users all three, build (a) a business-scoped demo sale path, and (b) route external users to a proper business partners empty state. External strings: demo = "See what a fully progressed sale looks like" / partners = "Your professional network starts here". Not scoped unless external businesses become a bigger focus. See [[project_command_centre_businesses]], [[project_business_billing_golive]].
