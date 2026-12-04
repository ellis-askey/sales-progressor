import type { GlassPicks } from "./variants";

// App-wide per-mode glass defaults — Ellis's Design Lab picks, applied as the
// baseline look for every user (overridable per-account via the Design Lab).
//
// Fallback order in usePickForCard:
//   user's own pick  →  DEFAULT_PICKS  →  GlassCard's defaultVariant prop  →  v00
// so an entry here overrides the component's hardcoded defaultVariant.
//
// A glassId with no matching GlassCard on screen is simply inert. Grows as
// Ellis sends more pages of picks. Typed as GlassPicks so every id is
// compile-checked against the variant catalog. 2026-08-10.
export const DEFAULT_PICKS: GlassPicks = {
  // Hub cards — Ellis's export, 2026-12-04 (solid cards: white Card/Hero in
  // light, true-black Card/Hero in dark — the move off frosted glass that washed
  // out over the aurora, see lib/glass/custom.ts). Hero depth on the two header
  // cards (pipeline-glance, wins / activity-ribbon use Solid Black · Hero on dark).
  "hub-wins": { light: "cs-501d00a1", dark: "cs-501d00d4" },
  "todo-main": { light: "v05", dark: "v05" },
  "nav-topbar": { light: "v19", dark: "v19" },
  "nav-sidebar": { light: "v19", dark: "v19" },
  // Top-bar search trigger — Thin glass on dark for every agent-app user (light
  // stays the default hairline look, per Ellis). Paired with the glass.css rule
  // that re-asserts the v04 blur past the nested-glass strip. 2026-11-03.
  "nav-search": { dark: "v04" },
  // New sale CTA — Ellis's live pick, baked so every agent gets the same button
  // (previously only Ellis had this, via a personal saved pick; everyone else saw
  // the plain base button). Light uses the frosted main custom style, dark v04.
  // Both are already app-wide (cs-b7c9ec28 is in DEFAULT_STYLES; v04 is built in).
  // The per-mode split is why the SSR mode-seeding fix matters here. 2026-11-03.
  "nav-newsale": { light: "cs-b7c9ec28", dark: "v04" },
  "updates-day": { light: "v05", dark: "v05" },
  "sidebar-fees": { light: "v06", dark: "v05" },
  "contacts-card": { light: "v05", dark: "v04" },
  "hub-attention": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "hub-diary": { light: "cs-501d00b2", dark: "cs-501d00d4" },
  // Business-owner-only "Your clients" card — not in Ellis's export; matched to the
  // solid Card family (white light / true-black dark) so it reads with the rest of
  // the hub. 2026-12-04.
  "hub-your-clients": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "myfiles-table": { light: "cs-501d00a1", dark: "v05" },
  // My Files · Pipeline / Forecast / Map — Ellis's export, 2026-12-04 (solid cards,
  // both modes): pipeline column on Solid · Card, pipeline card on Solid · Inset,
  // forecast + map on Solid · Hero.
  "files-pipeline-column": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "files-pipeline-card": { light: "cs-501d00e5", dark: "cs-501d00f6" },
  "files-forecast": { light: "cs-501d00b2", dark: "cs-501d00d4" },
  "files-map-patches": { light: "cs-501d00b2", dark: "cs-501d00d4" },
  "overview-risk": { light: "cs-b7c9ec28", dark: "cs-053799eb" },
  // Property hero — light to Solid White · Hero per Ellis's export (2026-12-04);
  // dark keeps the Dark Property Hero (cs-9049173a).
  "property-hero": { light: "cs-501d00b2", dark: "cs-9049173a" },
  "sidebar-agent": { light: "v06", dark: "v05" },
  "steps-section": { light: "v05", dark: "v05" },
  "todo-internal": { light: "v05", dark: "v05" },
  // My Files table + search — light to Solid White · Card per Ellis's export
  // (2026-12-04); dark kept (table v05, search v07).
  "myfiles-search": { light: "cs-501d00a1", dark: "v07" },
  "overview-notes": { light: "v23", dark: "v11" },
  // Steps · Exchange progress + Checklist — light to the Light Main Card per
  // Ellis's export (2026-12-04); dark keeps the frosted default (v05).
  "steps-progress": { light: "cs-b7c9ec28", dark: "v05" },
  "steps-list": { light: "cs-b7c9ec28" },
  "auto-emails-row": { light: "v08", dark: "v05" },
  // "By sale" cockpit — Ellis's export, 2026-12-04 (solid cards: white Card in
  // light, true-black Card in dark). Row + quiet summary cards (All set / Paused)
  // both on Solid · Card so the cockpit reads as one piece.
  "auto-cockpit-row": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "auto-cockpit-quiet": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "reminders-group": { light: "v05", dark: "v05" },
  // To-Do page (GlassCard / usePickForCard) — Ellis's export, 2026-12-04 (solid
  // cards). Task group on Solid · Card; the add-task composer (todo-add-form, a
  // <form> that reads usePickForCard) on Solid White · Card in light.
  "todo-page-group": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "todo-add-form": { light: "cs-501d00a1" },
  // Updates page — Ellis's export, 2026-12-04 (solid cards). The file card
  // (updates-tx-card) and filter rail (updates-filter-rail) are useGlassTag
  // surfaces, so their baked look is passed as a baseline at their call sites in
  // CommsActivityFeed (NOT here — a DEFAULT_PICKS entry is inert for a useGlassTag
  // tag). The day bar is a GlassCard: Solid · Card in both modes.
  "updates-day-bar": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  // Completions page — Ellis's export, 2026-12-04 (solid cards). Search & tabs card
  // and the workspace list are GlassCards on Solid · Card in both modes. The
  // section / completed bars keep dark-only v05; momentum keeps its v05 on dark.
  "completions-search": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "completions-workspace-list": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "completions-section-bar": { dark: "v05" },
  "completions-completed-bar": { dark: "v05" },
  "completions-momentum": { light: "v03" },
  "hub-service-split": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "sidebar-key-dates": { light: "v06", dark: "v05" },
  // Milestone timeline strip — light to the Light Main Card per Ellis's export
  // (2026-12-04); dark keeps the Dark Property Hero (cs-9049173a).
  "milestone-timeline": { light: "cs-b7c9ec28", dark: "cs-9049173a" },
  "overview-reminders": { light: "v04", dark: "v04" },
  "steps-not-required": { light: "v05", dark: "v10" },
  // Analytics page — Ellis's export, 2026-12-04 (solid cards). List card on Solid ·
  // Card; stat card + counts banner on Solid · Hero on dark. Period tabs + pill are
  // TodoTabs props baked in AnalyticsClientShell, not here.
  "analytics-list-card": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "analytics-stat-card": { light: "cs-501d00a1", dark: "cs-501d00d4" },
  "analytics-counts": { light: "cs-501d00b2", dark: "cs-501d00d4" },
  "hub-activity-ribbon": { light: "cs-501d00a1", dark: "cs-501d00d4" },
  "hub-pipeline-glance": { light: "cs-501d00b2", dark: "cs-501d00d4" },
  "hub-pipeline-health": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "overview-ai-summary": { light: "v27", dark: "v05" },
  "overview-solicitors": { light: "v05", dark: "v05" },
  "reminders-completed": { light: "v05", dark: "v05" },
  // Reminders file card (GlassCard) — Ellis's export, 2026-12-04 (solid cards).
  "reminders-file-card": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  // Enquiries · summary card (GlassCard). Light v03 per Ellis's export, 2026-10-25;
  // dark keeps its v05 defaultVariant. Other Enquiries surfaces are useGlassTag so
  // their baked look is passed as a baseline in EnquiriesTriageList, not here.
  "enquiries-summary": { light: "v03" },
  "sidebar-quick-links": { light: "v06", dark: "v05" },
  "sidebar-sale-health": { light: "v06", dark: "v05" },
  "todo-agent-requests": { light: "v05", dark: "v05" },
  "activity-comms-entry": { light: "v22", dark: "v22" },
  "overview-next-action": { light: "v18", dark: "v19" },
  "reminders-filter-bar": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "hub-exchange-forecast": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "activity-compose-email": { light: "v08", dark: "v08" },
  "reminders-alerts-strip": { light: "v27", dark: "v25" },
  "overview-property-intel": { light: "cs-b7c9ec28", dark: "cs-053799eb" },
  // Overview cards — Ellis's export, 2026-10-25 (the main "frosted everywhere" look).
  "overview-people": { light: "cs-b7c9ec28", dark: "cs-053799eb" },
  "overview-checkpoints": { light: "cs-b7c9ec28", dark: "cs-053799eb" },
  "overview-activity-notes": { light: "cs-b7c9ec28", dark: "cs-053799eb" },
  // Property chain card (newly tagged, see PropertyChainCard). Dark Frosted
  // Main Everywhere, paired with the light main card.
  "overview-chain": { light: "cs-b7c9ec28", dark: "cs-053799eb" },
  "overview-recent-activity": { light: "v05", dark: "v05" },
  "reminders-automated-emails": { light: "v22", dark: "v22" },
  "contacts-person": { light: "v03", dark: "v04" },
  "new-sale-drop-memo": { light: "v26", dark: "v16" },
  "new-sale-research": { light: "v05", dark: "v05" },
  "new-sale-sold-prices": { light: "v05", dark: "v05" },
  "new-sale-hero": { light: "v08", dark: "v04" },
  "new-sale-portal-invite": { light: "v15", dark: "v15" },
  "new-sale-vendors": { light: "v05", dark: "v04" },
  "new-sale-purchasers": { light: "v05", dark: "v04" },
  "new-sale-solicitors": { light: "v05", dark: "v04" },
  "new-sale-chain": { light: "v28", dark: "v28" },
  "new-sale-file-worth": { light: "v06", dark: "v07" },
  "new-sale-notes": { light: "v06", dark: "v04" },

  // Chains page (GlassCard) — Ellis's export, 2026-12-04 (solid cards). Chain card +
  // needs-setup card on Solid · Card (both modes). The search bar, check-in row and
  // push-to-exchange card are useGlassTag, so their baselines are passed at their
  // call sites (CheckInsList etc.), not here.
  "chains-card": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "chains-nochain-card": { light: "cs-501d00a1", dark: "cs-501d00c3" },

  // Onboarding empty states (Hub / Completions / To-Do / Updates / All Files /
  // Analytics). Mostly dark-only picks — light stays v00 baseline. 2026-08-31.
  "empty-hub-place": { dark: "v04" },
  "empty-hub-attention": { dark: "v04" },
  "empty-hub-picture": { dark: "v04" },
  "empty-hub-finish": { light: "v20", dark: "v19" },
  "hub-email-nudge": { light: "v25", dark: "v21" },
  "empty-completions-profile": { dark: "v04" },
  "empty-completions-agency": { dark: "v04" },
  "empty-completions-invite": { dark: "v04" },
  "empty-todo-notes": { dark: "v04" },
  "empty-todo-sale": { dark: "v04" },
  // Not in Ellis's export (only shows for outsourced agencies) — matched to its
  // two sibling cards so the row is consistent. 2026-08-31.
  "empty-todo-progressor": { dark: "v04" },
  "empty-updates-solicitor": { dark: "v04" },
  "empty-updates-progress": { dark: "v04" },
  "empty-updates-confirmed": { dark: "v04" },
  "empty-allfiles-demo": { light: "v25", dark: "v21" },
  "empty-allfiles-risk": { dark: "v04" },
  "empty-allfiles-next": { dark: "v04" },
  "empty-allfiles-exchange": { dark: "v04" },
  "empty-analytics-solicitors": { dark: "v04" },
  "empty-analytics-commission": { dark: "v04" },
  "empty-analytics-conversion": { dark: "v04" },
  "empty-partners-broker": { dark: "v04" },
  "empty-partners-solicitor": { dark: "v04" },
  "empty-partners-network": { dark: "v04" },
  // Mirrors the All Files "finished example" card.
  "empty-partners-nosales": { light: "v25", dark: "v21" },

  // Enquiries "all clear" empty state — matched to the other empty-state cards
  // (dark v04, light stays v00) so the how-it-works cards render identically.
  "empty-enquiries-overview": { dark: "v04" },
  "empty-enquiries-chasing": { dark: "v04" },

  // Progression-business empty-state variants (Hub owner, Completions owner,
  // Reminders) — these were missing, so their cards fell to v00 (solid dark) while
  // the agency equivalents rendered v04 (frosted). Matched to v04 (dark only, light
  // stays v00) so an external progressor's empty-state cards render identically to
  // every other page. 2026-10-03.
  "empty-hub-prog-clients": { dark: "v04" },
  "empty-hub-prog-sales": { dark: "v04" },
  "empty-hub-prog-picture": { dark: "v04" },
  "empty-completions-add-clients": { dark: "v04" },
  "empty-completions-profile-prog": { dark: "v04" },
  "empty-reminders-chase": { dark: "v04" },
  "empty-reminders-who": { dark: "v04" },
  "empty-reminders-cold": { dark: "v04" },
  // Auto-emails + chains info cards were never baked, so their dark cards fell
  // back to a different look than every other empty state. Same v04 pick now.
  "empty-autoemails-milestones": { dark: "v04" },
  "empty-autoemails-chasing": { dark: "v04" },
  "empty-autoemails-status": { dark: "v04" },
  "empty-chains-links": { dark: "v04" },
  "empty-chains-blocker": { dark: "v04" },
  "empty-chains-loop": { dark: "v04" },

  // Ellis's export, 2026-10-31. GlassCard tags only (the useGlassTag surfaces in
  // the same export — chase-*, documents-*, activity-searchbar, chain-add-btn,
  // file-setup-row — are baked as per-call baselines at their call sites, since a
  // DEFAULT_PICKS entry is inert for a useGlassTag tag).
  "file-setup": { light: "cs-b7c9ec28", dark: "cs-053799eb" },
  "sidebar-property": { dark: "v05" },
  // To-Do completed bar + Auto-emails cockpit — Ellis's export, 2026-12-04 (solid
  // cards). Banner + activity on Solid · Hero; completed bar, coverage, attention
  // and sending-today on Solid · Card. Both modes.
  "todo-completed-bar": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "auto-emails-banner": { light: "cs-501d00b2", dark: "cs-501d00d4" },
  "auto-emails-activity": { light: "cs-501d00b2", dark: "cs-501d00d4" },
  "auto-emails-coverage": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "auto-emails-attention": { light: "cs-501d00a1", dark: "cs-501d00c3" },
  "auto-emails-sending-today": { light: "cs-501d00a1", dark: "cs-501d00c3" },
};
