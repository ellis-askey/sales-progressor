---
name: claim-first-run-arc
description: "Claim flow overhaul + #237 chase-set-up welcome — ~17 commits LIVE STAGING 2026-10-13 (ff03ee04..4bc7e415), NOT prod; B (2FA+SSO claim login) built but OAuth round-trip unwalked; C disputed by Ellis"
metadata: 
  node_type: memory
  type: project
  originSessionId: 3d5f7fdf-dee1-499b-9d41-4949a40ee60a
---

Big claim-flow day (2026-10-13), all on staging (`ff03ee04..4bc7e415`), **NOT pushed to prod**:

- **#237 (resolved by Ellis in CC)**: claiming agents now get the chase set-up welcome (SelfManagedWelcomeModal `variant="claim"`) after the chain welcome, WHATEVER path they take — "later" → immediately; "Set up" → after the reconcile closes (ClaimFirstRunFlow state machine + `sp:reconcile-closed` event from ReconcileLaterBanner). Rides `?newUser=1` (replayable by appending `?claimed=1&newUser=1` to a file URL). Directors only (prefs are agency-wide).
- **Signup page**: two-card grid; chain folds to the claimer's sale when account fields complete (header address + rule fold too; toggle re-opens); ladder window ALWAYS contains the invited slot (ghostTopCount for truncation above); sale pickers live inside the chain card; benefits strip one row centred; gradient keek-house fallback (ClaimHouseGlyph, public/welcome-ready-bg.png is the separate final-step sketch).
- **Claim login**: split into two cards (claim-login-grid); B BUILT — loginPrecheck + authenticator-code stage (main-login parity) + Google/Microsoft buttons with `callbackUrl=/claim/confirm?token=` (existing logged-in confirm completes the claim). Share-link bug fixed (email editable when invite carries none). **OAuth round-trip NOT yet walked with a real Google account** — verify before calling B done.
- **C (claim-login structure) PARKED — Ellis believes my assessment is wrong**; revisit with him, don't build.
- Polish: main-auth alignment (labels/eye/inputs/warm errors/greys), 9px input padding across auth, canonical DateField now opens on any click (showPicker), reconcile ticked = 1px coral border, locked hint needs flex-basis:100% (name row is wrapping flex), prompt strip animates out, welcome ledes lost text-wrap:balance, peach sketch bg fades in on final welcome step (both modals).
- **Dev sheet**: `card-claim-login` in /dev/sheets (Chains) renders the real ClaimLoginForm in 3 states via dev-only `initialStage` prop.
- Demo chain: "Critique 237 demo chain" on staging (Hartwell & Partners origin) — share tokens are SINGLE-USE and Ellis burns them fast when testing; seed new stub links on that chain (positions increment; the seed scripts pattern is in session history).
- Staging alias must be re-pinned after every push (see [[vercel-master-webhook-flake]]).
