---
name: ""
metadata: 
  node_type: memory
  originSessionId: babe97e3-8a34-4e57-95cb-9c4c60b8e20f
---

New feature: a button on the client-portal settings page (agency + SPB sides) that opens / gives a copyable link to a fully-populated **example seller portal**, branded to the acting org. Agents preview what their client sees; sales progressors send it to prospects to wow them. Spec: `docs/active/portal-preview/SPEC.md`.

**Locked decisions (Ellis 2026-10-17):** no "demo" marker visible on the portal (reads as a real one); seller first (buyer later); resets once a day to pristine (one shared example per org); shareable link never expires + regenerate option; personalised from day one (prospect first name + property address ride in the link only, never saved, HMAC-signed, label-override only). Absolute rule: everything inside the example is fake and fake stays inside — nothing bleeds to real data.

**Reuses the demo-sale system** (`lib/services/demo-sale.ts`, [[project_settings_audit_remediation]] — the `isDemo` quarantine already excludes demo sales from billing/chasing/reminders/work-queue/access-scope/metrics, and milestone confirms suppress all emails). Preview is a sibling with `demoKind:"portal_preview"`, non-expiring, one per org, branded via the responsible-party portal resolution shipped 2026-10-15.

**Found a real EXISTING bleed to fix:** `SolicitorFirm` is a global shared-by-name table (no agency/demo scope); the onboarding demo upserts fake firms ("Harpenden & Ellwood LLP", "Verulam Legal") into it (`demo-sale.ts:146`), and `app/agent/partners/page.tsx:148` lists ALL firms unfiltered — so fake demo firms already show in every agent's firm directory today.

**Two staging-first migrations needed:** (1) `PropertyTransaction.demoKind` (null | onboarding | portal_preview) so preview doesn't collide with the onboarding demo's "one demo, only if zero real sales" logic; (2) `SolicitorFirm.isDemo` + `SolicitorContact.isDemo` + filter them out of all firm lists/pickers + sweep existing leaked firms.

**Personalisation DROPPED (Option A, 2026-10-17)** — no name/address; everyone sees the same example. Avoids the address-text vs example-photo mismatch.

**BUILT + committed on staging (NOT pushed, migration NOT applied):**
- Phase 0 `ce9f794a` — demoKind on PropertyTransaction + SolicitorFirm/Contact.isDemo + filters (partners dir, firm typeahead `/api/solicitor-firms`, global `/api/search`, solicitor-intel, agency solicitor list) + migration `20261017000000_...` tags the 2 leaked demo firms. (Spec `ed94ce72`.)
- Phase 1 backend `40d58227` — `createPreviewSale` (single never-expiring isDemo seller file, demoKind portal_preview, reuses buildDemoFile(MIDDLE)); `app/actions/portal-preview.ts` getOrCreate/regenerate (director-only, returns vendor portal URL); coexistence guards (onboarding find-or-create + removeDemoSale scope to non-preview; demo agent kept alive while a preview exists). Fixed demoKind mis-placed on User.
- Phase 1 agency button `f06e8660` — `components/account/client-portal/PreviewPortalLink.tsx` (Open / Copy link / Regenerate) on `app/(account)/agent/account/client-portal/page.tsx`. UI NOT screenshot-verified (couldn't run app).

**PUSHED TO PROD 2026-10-17** — on Ellis's explicit repeated instruction, the whole local `staging` (33 commits: this feature + other sessions' client-portal/exchange-push/enquiries/CountBadge/BusinessEmailTemplate work) was pushed origin/staging and fast-forwarded to origin/master (prod) at `f0b66ab6`. This overrode the staging-first hard rule (Ellis's call, pre-launch, SPB untested piece deliberately NOT included). Prod `/agent` login verified up (200). **UNVERIFIED:** whether prod `migrate deploy` applied the new columns/tables (demoKind, SolicitorFirm/Contact.isDemo, BusinessEmailTemplate) — auth-gated surfaces couldn't be checked from here; if migrations didn't apply, firm-list screens + the new SP email editors could error until run. Ellis to log in and click the firm lists + the example preview to confirm.

**Earlier (now moot) blocker:** Phase 0 migration not applied anywhere — the demoKind/isDemo columns don't exist in staging/prod DBs yet, so the code can't run until `prisma db push` (staging) + the 2 firm-tag UPDATEs run. Left to Ellis (which-DB uncertainty + drift-prone history). Note: the onboarding demo (createDemoSale) already existed; parallel session also shipped an INLINE element-preview on the same settings page (different thing from our full/shareable portal).

**ALSO committed 2026-10-17 (agency side complete):**
- UI moved: preview controls (Open / Copy link / Regenerate-on-right) now sit at the BOTTOM of the "Inviting clients" AccountCard, not a separate card. Copy: title "Preview the client portal" + "Explore the full example portal to see what your buyers and sellers see, or copy the link to share a preview with someone else." (`PreviewPortalLink.tsx`, commit `0a1f7bf9`).
- Nightly reset `88ea4c4d` — `resetPreviewSales()` in demo-sale.ts (delete+rebuild+restore token so the shareable link stays stable), wired into the demo-cleanup cron.
- No-email guard `5df674a7` — `portalCompleteMilestone` (the PORTAL confirm path) had NO isDemo guard (agent path did); now a demo/preview confirm persists the tick but emits nothing (emails/push/PostHog/SP-ping/retention/log all skipped via `if (txForGuard.isDemo) return`). Belt-and-braces on the @example.com drop. Other portal confirm paths (checkpoint, related-sale) not guarded — lower risk, @example.com-backstopped; review if extending.

**PORTAL IS NEUTRAL (corrected 2026-10-17):** Ellis checked — the portal page shows NO agency/company/TSP name or logo (agency name was removed from the header; logo/colours only appear in EMAILS, not the portal page). The only identity is the "Your team" card (a person). So the whole "branded SPB version" premise was WRONG — there's nothing to brand. The real-agent-in-team change (`e82a3fdf`, owns preview as the real director) + the SPB version just make "Your team" show the right person.

**SPB version BUILT, committed `fa86e8f5` (NOT pushed):** progression-company owners get the same Open/Copy/Regenerate on their `/agent/settings/client-portal` page. Example is tagged to their business + assigned to them → portal reads outsourced → "Your progressor" + their photo. NO migration: hosted under a single hidden `isInternal` "Portal preview host" company (reuses existing command-centre internal-exclusion) + the sale is isDemo. `createPreviewSale` now takes `{ ownerUserId, agencyId? | progressionBusinessId? }`; `buildDemoFile` gained progressionBusinessId/assignedUserId/progressedBy opts; reset handles both modes; `PreviewPortalLink` gained a `variant` prop. UNTESTED (no running app) — eyeball before prod: SP button → portal shows "Your progressor"; the host company stays out of command-centre company lists; agency version still shows the agent.

**OLD plan (superseded) — SPB branded side:** needs a hidden demo agency per business so the preview carries progressionBusinessId → shows the SPB's branding; that means a 2ND migration (Agency.isDemo) + filtering a fake agency out of command-centre agency lists/metrics (new bleed surface). Deliberately NOT stacked untested on the unapplied Phase 0 migration. Do after Phase 0 migration is applied + agency version eyeballed. Button goes in the SPB client-portal Inviting-clients card.

**Dev-server note:** had to stop :3001 repeatedly to regenerate the Prisma client (it locks query_engine-windows.dll.node); something kept restarting it. Safe to restart.
