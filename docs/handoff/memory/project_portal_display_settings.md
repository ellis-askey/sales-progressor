---
name: ""
metadata: 
  node_type: memory
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

Hide "key dates" (and 3 other portal cards) from clients. BUILT 2026-09-24, tsc clean, committed (b718ca8f + ad1ee084) on staging, NOT pushed. Needs staging test + prod push later.

**Two levels:** Director sets agency-wide defaults on a NEW **Account → Client portal** page (`/agent/account/client-portal`, director-only, nav item in AccountLeftNav). Any sale overrides KEY-DATES ONLY in the file's drawer (the old "Email settings" drawer, renamed **"Client settings"**).

**4 agency toggles** (all default true = today): `Agency.showPortalKeyDates` (12-wk target + estimated exchange card + add-to-calendar btn), `showPortalCosts` (buyer SDLT + "Your costs" card via `showCosts`/taskPrompt), `showPortalProgressPercent` (numeric "N of 6" in hero ring — NOTE: live portal shows "N of 6" not a literal %; PortalHomeView/CircularProgress with real % is UNUSED; interpreted as hiding the ring number), `showPortalWelcomeSheet` (first-visit sheet, gated in portal layout via welcomeSeen||!welcomeSheet).

**Per-file override is PER-SIDE (2026-09-24):** `PropertyTransaction.portalKeyDatesOverrideVendor` + `portalKeyDatesOverridePurchaser` (Boolean?, null=follow agency, true=show, false=hide) + shared SetAt/SetById audit. (Replaced the single `portalKeyDatesOverride`.) Resolve in `getPortalData` per the VIEWING contact's side: `keyDatesOverride = viewerSide==="vendor" ? tx.…Vendor : tx.…Purchaser; keyDates = keyDatesOverride ?? agency.showPortalKeyDates ?? true`. Date-change post (portal.ts ~2894) filters recipient contacts per side. Drawer = two Seller/Buyer 3-state controls. Action `setTransactionKeyDatesOverride(txId, side, override)`. Agency toggles stay UNIVERSAL (both sides) by design. Migration 20260924120000 edited to add the two per-side cols; staging DB manually migrated (added two, dropped single). Real-component previews on the director page (dad93f50): PortalKeyDatesCard extracted; PortalCostsCard gained `previewMode`.

**BLOCKED committing per-side rework 2026-09-24:** pre-commit tsc fails on OTHER TAB's uncommitted WIP error (EnquiriesTriageList.tsx:273 + MilestonePanel/PropertyIntelCard/TransactionRowView/retention modified) — two-tab hazard. My files clean. Held commit; don't touch their WIP; don't --no-verify.

Actions: `setAgencyPortalDisplay` + `setTransactionKeyDatesOverride` in app/actions/portal-display.ts. Drawer three-state control (Follow agency/Show/Hide) via loadEmailSettings+EmailSettingsState carrying portalKeyDatesOverride + agencyShowPortalKeyDates. Migration prisma/migrations/20260924120000_portal_display_settings (Agency + PropertyTransaction ALTERs). Completion date after exchange ALWAYS stays (separate banner). Whole card hidden when off (no green band).

Date-change leak FIXED (47ba8190): the estimated-date-change client post (portal.ts ~2894) is skipped when resolved keyDates is hidden.

**Staging DB columns applied manually 2026-09-24** via pooler raw SQL (ADD COLUMN IF NOT EXISTS, DATABASE_URL) — local/staging works now; prod gets them via the migration on deploy. Dev server needs a RESTART to pick up the regenerated Prisma client (engine DLL was locked during generate; .js/.d.ts updated fine).
