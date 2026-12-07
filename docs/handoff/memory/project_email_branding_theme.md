---
name: project_email_branding_theme
description: "Agency client-email brand theme (hero/button/links colours) — studio LIVE, template threading PENDING"
metadata: 
  node_type: memory
  type: project
  originSessionId: 935e697e-05c4-4398-a237-a2a4a2ab5f64
---

Lets an agency colour their CLIENT emails beyond the logo: hero band under the logo (solid/gradient + direction), CTA button, link colour, header text (auto-contrast or custom), optional footer band, rounded/square corners. "Match my logo" / "Match my app colour" shortcuts. Tier 1+2 from the options brainstorm; Tier 3 (fonts, spacing sliders, custom CSS, per-email theming) deliberately excluded.

**Architecture:** single source of truth `lib/email/brand-theme.ts` — `resolveEmailTheme()` (gradient assembly + WCAG auto-contrast, coral DEFAULTS so uncustomised = unchanged), `emailHeroBand()` + `emailButton()` renderers, `sanitizeEmailThemeInput()`. Stored as `Agency.emailTheme` JSON (migration 20260908120000; on staging + prod). Studio = `components/account/v2/EmailBrandingStudio.tsx` (theme controls + live preview via resolveEmailTheme, milestone/invite/completion toggle). Save via PATCH on `/api/agent/agency-logo` + `/api/command/agencies/[id]/logo`. Profile page (agent) passes `theme` + `appAccent`.

**LIVE on staging + prod 2026-09-08** (commit cd9d6672 + layout 4af1543a): studio + preview + save.

**PENDING — the important gap:** the theme is NOT yet threaded into the email TEMPLATES. So on prod a director can set colours + see the preview, but SENT emails still render coral. Coral hero/button are hand-rolled in ~30 files; the ~10 CLIENT-facing ones to thread via the shared renderers: milestones (lib/services/portal.ts + lib/email/milestone-digest*), portal invite (app/api/portal/invite/route.ts), ready-to-exchange, survey, client-weekly-update, client-chase-digest, exchange-day/emails, comms visible-update, portal-message, completion pack. PLATFORM emails (password reset, team invites, chain, verification, etc.) STAY Sales-Progressor coral. Superadmin agency page doesn't pre-fill an existing theme yet (minor).

Relates to [[reference_live_email_copy]], [[reference_agency_sender_policy]].
