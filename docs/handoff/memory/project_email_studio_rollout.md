---
name: project_email_studio_rollout
description: Email Studio advanced designer + full end-to-end rollout arc (agency + progression-business email theming)
metadata: 
  node_type: memory
  type: project
  originSessionId: a313e174-14e4-4746-8ea0-5807bf8f16e8
---

Full end-to-end email-theming arc (user chose "full end-to-end, roll out to everyone" on 2026-10-10). Lets agency directors AND progression businesses fully design client-facing emails (header style, colour, type, layout, buttons, logo) with a live preview; the advanced designer was prototyped in an artifact then ported in.

**Architecture (confirmed by user):** ONE component (`components/account/v2/EmailStudio.tsx`), three mount sites, different save targets. Resolver order at send time: client agency's own `Agency.emailTheme` → business `ProgressionBusiness.emailTheme` (house style) → TSP coral defaults.
- Mount #1 agency director → Account/Profile "Email branding" → `Agency.emailTheme` via `/api/agent/agency-logo`. EXISTS, uses new component (gated).
- Mount #2 business owner → NEW "Your house style" settings surface → `ProgressionBusiness.emailTheme`. THEME-ONLY (no logo: client emails always use the client agency's logo). NOT BUILT.
- Mount #3 business editing a client → AgencyWorkspace Branding tab → that client `Agency.emailTheme` via `/api/agent/clients/[agencyId]/logo`. EXISTS, uses new component (gated).

**STATUS: ALL LIVE ON PROD 2026-10-10. Send-path renderer now live too (`3a9adb94`).** Gate removed — every director + business owner has the advanced studio.

**Send-path fidelity (FINISHED for the main client email):** `lib/email/studio-render.ts` `renderStudioEmail()` is the server twin of the preview — honours header style, fonts, size/weight/tracking/leading, alignment, accent (button+links), width/padding, sections/dividers, button, card, footer, brand mark, photo banner. `richMilestoneEmailHtml` client (vendor/purchaser) path routes through it; internal progressor + agent-dashboard copies stay legacy. resolveAgencySenderForTransaction returns studioTheme+brandName and hands it to the renderer ONLY when emailTheme is non-null (customised) — uncustomised files keep the exact old hand-rolled email (zero blast radius). **Fixed the real accent bug**: studio stored `accentColor` but old send read `buttonColor`, so button/link colour never sent; renderer reads accent. **Fixed NaN bug**: colour-header monogram used 3-char `tint("#fff")` → NaN (was also wrong in live preview).
**Send-test button**: polished gradient primary, top-right of the preview; POST `/api/agent/email-studio/test` mails the CURRENT unsaved design to the signed-in user's own address via the same renderer (verify in a real inbox).
**Secondary emails + accent audit `0e7b1ef8` (prod 2026-10-10):** portalProgressEmailHtml + portalStepConfirmedHtml now ALSO renderStudioEmail (full fidelity, customised-only). Fixed accentColor everywhere: resolveEmailTheme now falls back buttonColor→accentColor, so the brand accent colours button+links on ALL colour-themed client emails (studio stores accentColor; colour path read buttonColor → accent never flowed before).

**EVERYTHING LIVE ON PROD as of 2026-10-10 (through `0c66dba2`).** Mobile/UI sweep-ups live too: milestone editor (step input full-width, "Freehold only" caps, polished gradient Save), EmailStudio (hide inactive step pip <=900px; looks = 2-row swipe carousel with dynamic edge fades <=1024px; min-width:0 fixes mobile clip/overflow + trimmed nested padding), SenderDomainSection (facts + address-pill stack to rows <560px). Commits `f01d04e9` (sweep-ups) + `0c66dba2` (mobile fixes).

**Specialised-emails sweep `f40675a2` (LIVE PROD 2026-10-10):** added `bodyHtml` escape hatch to renderStudioEmail (keeps an email's own body markup — bullets, tone branching, compliance footer — while theming the shell; `blocks` now optional). Converted the last 3: completion-pack (renderCompletionPackBody → portalEmailHtml richBody, both send paths; sample/preview stays legacy), client chase digest (assembleDigestPayload studio shell with tone body + survey callout + pause/unsubscribe compliance footer kept) + edited-chase (renderEditedChaseEmailHtml; studio ingredients stored in queue payload so automation.ts rebuild + enquiries.ts paths re-render themed), exchange-day morning+authority. **NOW: EVERY client email full-fidelity for customised agencies/businesses; uncustomised unchanged.** TWO unpushed commits on top of prod (0e7b1ef8): `4707ab39` + `f40675a2`. BOTH NEED PUSH.

**Remaining-emails sweep `4707ab39` (COMMITTED staging, NOT pushed, 2026-10-10):** routed through renderStudioEmail (customised-only gate, legacy fallback): portal invite (buildPortalInviteEmail), ready-to-exchange, written client update (buildClientUpdateEmail → comms.ts + portal-messages.ts), weekly client update, post-completion survey, other-side progress update (portalEmailHtml). All thread studioTheme+brandName+logo from resolveAgencySenderForTransaction. HELD (documented, still colour-path but carry accent): client chase digest + edited-chase (A/B subjects, survey-quote offer, pause/unsubscribe compliance footer, Outlook tables), exchange-day coordination emails (time-critical table layout), completion-pack (multiple send paths + preview). NEEDS PUSH.

**CODE-VERIFIED fidelity map (pre-sweep audit; sweep above moved most colour-only → full):** renderStudioEmail (FULL: fonts/header-style/layout/accent) used ONLY by the 3 milestone-family client emails in portal.ts (richMilestone client @2171, portalProgress @2009, portalStepConfirmed @2045). ALL OTHER client emails (portal-invite, client-weekly-update, client-chase-digest, ready-to-exchange, exchange-day/client-send, survey, portal-messages, comms, completion-pack via portalEmailHtml, other-side update) = COLOUR theme via resolveEmailTheme/emailButton → honour header colour + accent(button/links) + footer, NOT fonts/header-layout. All pull theme from resolveAgencySenderForTransaction = `tx.agency.emailTheme ?? tx.progressionBusiness.emailTheme` (covers self-managed=agency, outsourced=agency-or-business-house-style, TSP row null=coral). View surfaces: Studio preview+Send-test = same engine (faithful); chase preview = previewChaseEmailAction (preview==send); /command email catalogue = own theme-kind axis (NOT per-agency live theme); AgencyMilestoneEmailsEditor = wording only. **Remaining full-fidelity gap: all non-milestone client emails are colour-level only.** SenderDomainSection faded-icon fix still SKIPPED (other tab owns file).

**Commits (all on prod):**
- PR A `3027edd3` — `ProgressionBusiness.emailTheme Json?` column + prod migration `20261010010000_progression_business_email_theme` (pure ADD COLUMN). Staging syncs via Vercel db push.
- PR B1 `8089a495` — extended `EmailThemeInput` (brand-theme.ts) with numeric slider overrides (headlinePx, headingWeightNum, trackingEm, lineHeight, widthPx, padX, buttonRadiusPx/PadY/PadX/FontPx, cardRadiusPx, shadowAmt, gradAngle, gradStop1/2) + `logoMode` (monogram/wordmark/logo) + bannerScene/bannerOverlay; sanitize clamps numerics. `resolveStudioTheme` (email-theme-studio.ts) prefers overrides, falls back to tokens (backward-compatible). Added 13 looks → 37 total.
- PR B2 `8557d389` — rebuilt EmailStudio.tsx: 2-step circle-pips, sliders, draggable 2-stop gradient bar, type ramp, grid colour cells + eyedropper, visual option cards, 3-mode brand mark (monogram/wordmark/contained logo on matched tile), photo-banner scene+darken, click-to-edit preview. Renders via resolveStudioTheme. 38 looks total.
- PR C/D/E `4e092ff2` (+ em-dash fix `79f12730`): C = business "Your house style" card on /agent/settings/emails mounting EmailStudio `themeOnly` (no logo) → PATCH `/api/agent/settings/email-theme` → ProgressionBusiness.emailTheme (owner-gated). D = resolveAgencySenderForTransaction theme = `(agency.emailTheme ?? progressionBusiness.emailTheme) ?? null` → resolveEmailTheme. E = studio-flag.ts emailStudioEnabled() returns true (rollout).

**Three mounts (all live, gate removed):** #1 director Account→Profile→"Email branding"; #2 business owner /agent/settings/emails→"Your house style" (themeOnly); #3 business editing a client → that client's Branding tab.

**Gate:** `lib/email/studio-flag.ts` `emailStudioEnabled(email)` — Ellis's 5 accounts only (incl +nm director, +sm business owner). PR E removes it.

**REMAINING (pending user review of the designer on their accounts):**
- PR C — mount #2 surface + theme-only PATCH endpoint (`/api/agent/business/theme` → ProgressionBusiness.emailTheme, owner-gated) + `allowLogo` prop on EmailStudio (hide logo upload + "Logo" brand-mark option when false).
- PR D (RISKY) — send-path: business-branch resolver (client agency → business → TSP), thread the FULL StudioTheme through the hand-rolled `lib/services/portal.ts` email templates so fonts/header-style/layout/buttons actually render (today only the simple resolveEmailTheme colours flow).
- PR E — white-label client emails (drop TSP footer, keep on platform emails), remove the gate, fix SenderDomainSection faded "emails send from" icon backer.

**Constraints:** no-auto-push (wait for explicit "push"); two-tab hazard (another Claude tab shares repo — stage only explicit paths); do NOT delete TSP. Artifact: https://claude.ai/code/artifact/aa0f8ab6-86e6-481d-8576-de908c1d8c77

Related: [[reference_live_email_copy]] [[project_email_branding_theme]] [[project_agency_email_control]] [[reference_deploy_db_architecture]] [[feedback_sales_prog_commit_sweep]]
