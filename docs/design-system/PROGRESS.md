# Progress & session handover

**Read this (and [README.md](README.md)) at the start of every design-system
session. Update it at the end with confirmed progress only.**

---

## Alignment library audit (2026-12-09)

The [library integrity audit](ALIGN_LIBRARY_AUDIT.md) records the three review layers,
the individual composition boundaries and the current verification limits.

## Current position (2026-11-27)

- **Phase:** Exhaustive **population audit — Phase 0 complete**. The workshop is
  well-established; the catalogue now holds **122 entries** across the 5 areas
  (111 approved/implemented from the signed-off flows + 11 `not-reviewed`
  catalogue-gap primitives from Phase 0).
- **The live coverage ledger is now [AUDIT_MANIFEST.md](AUDIT_MANIFEST.md)** —
  routes discovered/audited, usages, distinct implementations, represented, new,
  outstanding, live previews vs representations, verified, blockers (kept
  separately measurable). `registry.ts` `SIGNED_OFF` lists the ~17 signed-off
  flows (auth, hub, all-files, chains, enquiries, reminders, comms,
  automated-emails, password reset, invitations, claim, terms, quote).
- **Phase 0 added:** the additive **`conformance`** axis (+ per-variant
  status/conformance, surfaced in the EntryCard), 11 live catalogue-gap entries
  (Select, DateField, Modal, Drawer, Popover, Tooltip, SegmentedSwitch,
  NumberedTimeline, PriceField, PriceInput, Avatar) all `not-reviewed`, and the
  new **`identity`** category. **No production change; no existing entry or
  approval touched.** This file + REGISTRY.md reconciled to the code.
- **Next:** Phase 1 — the file-detail surface (shell + 11 tabs). Await Ellis's
  review of Phase 0 at `/dev/components` first.

> The dated sections below are **historical context from the auth / foundation
> batches** — preserved, not current. The manifest supersedes them for coverage.

## Coverage (2026-11-20)
- **Foundations: nearly complete** — colour, typography, spacing, sizing, radii, borders, elevation, iconography, motion, z-index all filled from `design/tokens.ts`. Still empty (need a decision/source): **responsive breakpoints**, **light/dark themes**, **density**.
- **Auth pages: fully catalogued** — incl. the previously-missed inline alert/error banner, close (X), field hints, cookie buttons/toggle (now coral), loading + error states. Minor remainders: the footer note, the cookie reopen button.
- **Most Component categories still empty by design** — tables, tabs, modals, drawers, tooltips, navigation, data displays, etc. don't appear on the auth pages; they live on the hub / file view / settings and fill when we mine those pages.

## Open reconciliation decisions (foundation)
1. Auth H1 weight/colour — align to scale (28/600/warm) or keep as approved exception?
2. Auth body ink — warm token ramp or keep the cool auth ink?
3. Register warning hint — align to token warning #C97D1A?
4. Add missing invalid-email error + fuller loading states (Track B).
- **Workspace:** `/dev/components` — live HQ: real `AppBackground`, light/dark
  switcher, five empty areas awaiting review, extensible entry + "Existing
  Behaviour & Exceptions" architecture, dev-only gate.
- **Records:** this directory (README, REGISTRY, DECISIONS, EXCEPTIONS, PROGRESS).
- **Two systems:** `/dev/components` (canonical, law-in-waiting) + Liquid Glass
  (`/dev/design-system`, migration source, deleted once the app is covered).
- **Preserved:** the uiarc gallery at `/dev/components/gallery` (raw source).

## Last confirmed decision

- **2026-11-19** — Programme approved. Two systems coexist now; `/dev/components`
  is built from scratch as the eventual single source of truth; components
  migrate over from Liquid Glass (retired there as they move) until the whole app
  is covered, then Liquid Glass is deleted. _No component-level decisions yet._

## Next agreed action

- **Choose the first thing to review together** — a foundation (e.g. colour,
  spacing, radii) or a component (e.g. buttons, text inputs). Then run the
  workflow: Discover → Compare → Decide → Document.

## Open threads (not yet decided)

- Which foundation/component to open first.
- Where migrated-from-Liquid-Glass components are staged before canonicalising.

---

### Handover notes
Append dated notes here each session: what was confirmed, what's mid-flight, the
single next action. Keep it short.

- **2026-11-27 — Phase 0 of the population audit shipped (DS-only, uncommitted).**
  Added the `conformance` axis + per-variant status; EntryCard conformance chips;
  11 `not-reviewed` catalogue-gap entries (live previews); `identity` category;
  AUDIT_MANIFEST.md; reconciled REGISTRY + PROGRESS. `tsc` clean, `/dev/components`
  renders 200. Existing 111 entries + approvals untouched. **Phase 0 approved.**
- **2026-11-27 — Phase 1 first batch (DS-only, uncommitted).** Exhaustively
  discovered the file-detail surface (shell + 11 tabs) → ~100 distinct
  implementations in AUDIT_MANIFEST §4b (with usages + mountability). Catalogued
  **+6** `not-reviewed` entries: AgentBanner (live), GlassCard (live), the
  uploads family (fills the empty category), the 3 chat-bubble impls (grouped),
  the 5 journey/stepper renderers (grouped). Catalogue now **128**. ~94
  file-detail impls outstanding. `tsc` clean, `/dev/components` 200.
- **2026-11-27 — Phase 1 CLOSE (DS-only, uncommitted).** Drove the file-detail
  population to completion across batches 2–9: **55 Phase-1 entries** (full list
  in AUDIT_MANIFEST §5c) covering the composites (PropertyHero, sidebar cards,
  EnquiryTracker, ClientPortalPreview, ActivityTimeline, ChainView, ChaseTimeline
  constituents), the launchable modal/drawer surface (mounting the real
  `ui/Modal`/`ui/Drawer`/`ui/Popover` shells), the overview sections, and the
  inline chase/exchange-day/chain-step controls. **Catalogue = 177 entries**
  (111 pre-audit + 66 new: 11 Phase 0 · 55 Phase 1) — mechanically counted.
  **B ≈ 96 / 102 distinct file-detail impls** (enumerated rollup; A and the
  11/55 split are exact). **100% of the renderable surface populated.** The 4
  genuine blockers (ChainGeoMap WebGL, DictationMic mic-permission,
  EmailPreviewFrame live-iframe, LinkCard dead-code) await Ellis's steer —
  AUDIT_MANIFEST §6.0. `tsc` **0**, `/dev/components` **200**. Existing
  entries/approvals untouched; unrelated working-tree left alone; **nothing
  committed**.
- **2026-11-27 — Phase 1 blockers RESOLVED + Phase 2 COMPLETE (DS-only, uncommitted).**
  The 4 blockers resolved (batch FILE10): ChainGeoMap fixture representation,
  DictationMic + EmailPreviewFrame mounted real (no mic / no scripts), LinkCard
  catalogued as unreachable legacy (not deprecated). GlassCard lens + cs-…
  documented as in-preview limitations. Then **Phase 2 (settings cluster)**
  fully populated: 3-agent discovery → **61 entries** (SET1–SET8) covering the
  account + business settings surface; business-shared components catalogued
  once with a variant note, **Billing + Team forks** captured as distinct
  implementations, all duplication pairs preserved not normalised (AUDIT_MANIFEST
  §9). Catalogue now **242** (111 pre-audit + 11 Phase 0 + 59 Phase 1 + 61
  Phase 2). `tsc` **0 in `_ds`** (the only whole-repo error is an unrelated
  in-progress other-session file), `/dev/components` **200**. DS-only; existing
  entries/approvals untouched; unrelated working-tree left alone; **nothing
  committed**. **Next action:** Ellis's visual review of all 131 new previews at
  `/dev/components` (deferred to the end of the app-wide exercise); then Phase 3
  (remaining agent pages) on his go-ahead.
- **2026-11-27 — Preview-safety sandbox + Phase 3 COMPLETE (DS-only, uncommitted).**
  (1) Built a dev-only **SafePreviewGuard** (`app/dev/components/_ds/SafePreviewGuard.tsx`,
  mounted in `page.tsx`) that blocks server actions / mutating `/api` / external
  requests in the browser, so the gallery is a safe click sandbox for an
  authenticated viewer — no production change (AUDIT_MANIFEST §6.1a). (2) Verified
  + reconciled the **LinkCard** `USE_COMPACT_TIMELINE` reachability (§6.0). (3)
  **Phase 3** fully populated: 3-agent discovery (~118 impls) → **30 entries**
  (P3A–P3H) covering the remaining agent surface — All Files, new-sale, migrate,
  chains, completions, hub page + residuals, work shells, focus, parked Messages,
  auto-emails cockpit, partners/solicitors, clients/agency-detail, analytics,
  what's-new, progressor-network (audit-only snapshot §10). Page composites are
  faithful representations; pure leaves mount real; all click-safe via the guard.
  **Progressor-network** audited read-only (version recorded §10.1, flagged for
  refresh, files untouched, its tsc error left alone). Catalogue now **272** (111
  pre-audit + 11 Phase 0 + 59 Phase 1 + 61 Phase 2 + 30 Phase 3). `tsc` **0 in my
  boundary** (sole whole-repo error = the other-session progressor-network file),
  `/dev/components` **200**. DS-only; nothing committed. **Next action:** Ellis's
  visual review of all 161 new previews (end of the app-wide exercise); Phases 4+
  (auth/onboarding residuals, cross-cutting variation clusters) on his go-ahead.
- **2026-11-27 — Sandbox hardened + Phases 4/5/6 COMPLETE → app-wide population FINISHED (DS-only, uncommitted).**
  Sandbox rigor pass (useLayoutEffect install, native-form + WebSocket blocks,
  pure classifier + 20/20 isolated test, 5 documented limitations incl. "client
  safeguard, not a server authorization boundary"; AUDIT_MANIFEST §6.1b).
  **Phase 4** (+6) auth/onboarding residuals; **Phase 5** (+18) a new `comparisons`
  area of competing-implementation families (cards/heroes/buttons/icons/identity/
  counts/badges/inputs/type/tabs/modals/drawers/popovers/journeys/motion/density/
  borders/responsive) with side-by-side renders + an interactive motion comparator,
  no winners chosen; **Phase 6** (+7) real pattern/lifecycle entries, empty QA
  governance categories documented as findings not invented. Catalogue now **303**
  (111 pre-audit + 192 new across Phases 0–6). Final reconciliation in
  AUDIT_MANIFEST §11: every discovered in-scope implementation has a disposition;
  exact figures distinguished from the enumerated-rollup estimate; governance
  findings recorded; Progressor-Network refresh requirement retained (concurrent
  work not stabilised — its files untouched, its tsc errors left alone). `tsc`
  **0 in my boundary** (whole-repo errors are all the other session's in-flight
  invoice/marketplace work), `/dev/components` **200**. DS-only; existing entries/
  approvals/signed-off flows preserved; **nothing committed**. **Next action:**
  Ellis's comprehensive visual review + the canonicalisation exercise (the library
  is review-ready; §11.7). **No consolidation performed or to begin in this exercise.**
- **2026-11-27 — Interaction audit + approved patterns catalogued (DS-only, uncommitted).**
  Ran a plain-English interaction/UX audit (`/dev/interaction-audit`; report
  `docs/audits/INTERACTION_UX_AUDIT.md`). Ellis approved 12 of 14 (declined
  focus-staging + checkbox-tick). Catalogued the 12 as `IA_ENTRIES` in
  `components.tsx` — `not-reviewed`, byte-for-byte `sources` (current behaviour +
  the approved impl in the audit motion-kit), live previews mounting the real
  approved primitives. Catalogue **303 → 315** (AUDIT_MANIFEST §12). Adaptations
  of existing canonical pieces + a few tiny new primitives from existing parts —
  no new dependency, no production change, nothing committed. **Next:** production
  implementation of the approved set is a separate, future exercise needing its
  own go-ahead.
