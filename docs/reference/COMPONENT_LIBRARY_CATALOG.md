# Component Library — Catalog

> **Quick index** (46 KB — jump, don't read whole). Grep `^## ` for anchors.
> What this catalog is · The numbers · 1 Canonical primitives (`components/ui/`) ·
> 2 To extract (primitives needed) · 3 Domain-specific · 4 Outlier
> (grandfathered) · 5 Gallery contract · 6 Naming conventions · 7 Migration order ·
> 8 What gets enforced · 9 Decisions locked at Phase 0 · 10 Footnotes.

> **Scope:** the closed catalogue governs the **current production** system. Per the
> founder-approved Law 14 amendment (2026-11-02), `components/liquid/**` and
> `app/dev/**` are the **forward Liquid Glass** system and are catalogued in
> [`design-system/INVENTORY.md`](design-system/INVENTORY.md) instead — approved
> components there are the default, not a creative ceiling.

The closed catalog of every UI primitive in this codebase. Referenced by [Law 14 (every UI element is a library component)](../../CLAUDE.md#law-14--every-ui-element-is-a-library-component) and [Law 19 (grandfather generously)](../../CLAUDE.md#law-19--grandfather-generously) in CLAUDE.md.

**Sibling doc:** [COMPONENT_LIBRARY.md](COMPONENT_LIBRARY.md) — the developer reference for how to use the canonical patterns (CSS classes, props, examples). This catalog is the **what** (closed list); the sibling is the **how** (usage).

---

## What this catalog is

A **closed** list of every UI primitive the codebase will use. "Closed" means:

- If a pattern is canonical, it lives in `components/ui/` and has an entry below.
- If a pattern is duplicated and should be extracted, it's listed under "To extract" with the current bespoke files marked for migration.
- If a pattern is genuinely one-of-a-kind and stays in a domain folder, it's listed as "Domain-specific" with a one-line reason.
- If a pattern is known wrong but not safe to migrate yet, it's listed as "Outlier (grandfathered)" with a quarterly review date.

**Nothing in this codebase is canonical without an entry here.** A new primitive added to `components/ui/` without a catalog entry violates [Law 14](../../CLAUDE.md#law-14--every-ui-element-is-a-library-component).

The catalog is the contract between the assistant and the founder: when the assistant proposes a new component, the answer is always "where does it sit in COMPONENT_LIBRARY?" If the answer is "it's a new line in 'To extract'", the assistant proposes the entry **before** writing the component.

---

## The numbers (current state, 2026-06-26)

| Metric | Count |
|---|---|
| Canonical primitives in `components/ui/` | 10 |
| Bespoke components in domain folders | 273 |
| Ratio bespoke : canonical | 30 : 1 |
| Files using the `glass-card` utility class | 56 |
| Files using the `agent-btn` utility class | 54 |
| Files using `agent-acc-*` accordion classes | 15 |
| Bespoke Modal components | 18 |
| Bespoke Banner components | 12 |
| Bespoke Card components | 15 |
| Bespoke Drawer components | 6 |

A healthy ratio is closer to 1 : 1 or 1 : 2. We're at 1 : 30. That's the gap.

---

## 1. Canonical primitives (in `components/ui/`)

The 9 components that already exist as primitives. Each gets the same row in this catalog: **purpose · props sketch · states · used by · status**.

### 1.1 `AgentBanner` ✓ canonical

- **Purpose:** standing notice at the top of a surface. Warning / info / success variants.
- **Used by:** ChainDeclineBanner, DirectorJoinedBanner, ExchangeBanner, OnHoldBanner, RelistBanner (the 5 known consumers).
- **Status:** **canonical, under-adopted.** The 12 bespoke banners listed below in §2.3 should migrate to wrap this primitive.

### 1.1b `SettingsNote` ✓ canonical (new 2026-10-07)

- **Purpose:** the calm, inset sibling of `AgentBanner`/`Banner`. Inline notice for settings/account pages, where the glass `Banner` (built to float over the transaction photo backdrop) is too loud. Four tones + neutral; tone is carried **only** by the icon colour (semantic `--agent-*` tokens), coral deliberately excluded.
- **Treatment:** "Frost" — reuses the `--agent-banner-mat-*` material tokens (dark mode already handled), flattened to 14px radius / lighter chrome to sit among settings cards. Server-safe (ssr icons, no client hooks; `action` is a slot).
- **API:** `tone?: "info" | "success" | "warning" | "danger" | "neutral"` · `title: string` · `body?: ReactNode` · `icon?: ReactNode` · `action?: ReactNode`.
- **Used by:** `settings/billing` (first adopter, 2026-10-07).
- **Status:** **canonical, under-adopted.** The ~23 ad-hoc settings/account notices audited 2026-10-07 (three stray blues, coral-as-info, Tailwind `red-50`/`emerald-50`/`amber-50` islands, the ×5 duplicated amber validation box, literal "i" glyphs) should migrate to this one at a time (Law 16). The glass `Banner` stays for the transaction surfaces it was designed for.

### 1.2 `Avatar` ✓ canonical

- **Purpose:** initials-in-a-circle avatar with optional photo. Sized variants.
- **Used by:** hub, transaction sidebar, contact rows.
- **Status:** canonical. Verify all `<div className="rounded-full ...">` patterns in domain folders aren't duplicating this — likely a sweep needed.

### 1.3 `EmptyState` ✓ canonical

- **Purpose:** empty-pool surface (illustration + heading + description + optional CTA).
- **Used by:** lists, hub cards.
- **Status:** **canonical, badly under-adopted.** 4+ surfaces ship inline empty states without using this primitive. Sweep needed during Phase 3.
- **Note:** light-only (hardcoded slate text + blue icon chip). For the hero empty state inside dark-capable slide-over drawers, use `DrawerEmptyState` (§1.3a) instead.

### 1.3a `DrawerEmptyState` ✓ canonical

- **Purpose:** the "hero" empty state for the one primary-action moment inside a slide-over drawer (large title + description + flat coral CTA + optional footnote + optional icon chip).
- **Theme-aware:** reads type scale and colour from `--agent-*` tokens (no `isNight` branching); correct on dark drawer grounds. Carries `.agent-canon-cta` so a `agent-btn agent-btn-primary` action renders as the flat canonical coral button.
- **Distinct from `EmptyState`:** that one is the quieter, light-only, nothing-to-do state. This one is the louder, theme-aware, do-this-now state for drawers.
- **Used by:** `ChainDrawer` ("Build this sale's chain").

### 1.3b `FormSectionHeader` ✓ canonical

- **Purpose:** section header inside a drawer/modal form — outline icon + bold title + optional inline "(optional)" note + optional one-line description + optional trailing badge.
- **Theme-aware:** token-based (light + dark).
- **Used by:** `AddNodeDrawer` (Property / Agency / Agent contact / Notes). Extracted from its local `SectionHeader` 2026-11-23; other form drawers can adopt next.

### 1.3c `SearchField` ✓ canonical

- **Purpose:** the standalone search bar — magnifier + canonical `agent-input-sm` + X clear. Caller owns the query and renders its own results beneath; the bar is identical everywhere, results differ per surface.
- **Used by:** `AddNodeDrawer` (own-file search). Extracted 2026-11-23 from the pattern duplicated in `SearchTabsBar` and `ChainsWorkspace`, which can adopt it next.

### 1.3d `RecipientHeaderCard` ✓ canonical

- **Purpose:** drawer header card with two zones split by a hairline — a property zone (photo + street bold on line 1, town/postcode beneath) and a recipient zone (non-caps "To" label + avatar + name/role). When the recipient is pickable the recipient zone is the dropdown trigger; the picker menu stays with the caller, anchored to the forwarded ref.
- **Theme-aware:** token-based (light + dark). Label uses `agent-section-label agent-section-label-plain` (canonical, not uppercased).
- **Used by:** `ChaseDrawer`. Other send/compose drawers with a property + recipient header can adopt it.

### 1.3e `MultiSelectDropdown` ✓ canonical (new 2026-12-05)

- **Purpose:** a toolbar filter control that looks like the single `Select` (hairline trigger, coral on hover, caret, caller-set height) but opens a checklist so the user can pick several values. Composed from canonical primitives only — `Popover` surface + `FilterCheckbox` rows + a Clear footer. Controlled: caller owns the `string[]` value (URL-driven on the pages that use it); empty array = "all", shown as the placeholder.
- **Used by:** the Automated-emails toolbar (type / recipient / status filters). Any toolbar needing per-field multi-select can adopt it instead of rolling a bespoke dropdown.

### 1.4 `PageHeader` ✓ canonical

- **Purpose:** title + subtitle + optional actions slot at the top of a route.
- **Used by:** all `/agent/*` route pages.
- **Status:** canonical. Strong adoption.

### 1.5 `PriceInput` ✓ canonical

- **Purpose:** £ input with formatting, locale, currency unit.
- **Used by:** new-sale form, edit-sale drawer, fee fields.
- **Status:** canonical. Form-context only.

### 1.6 `RoleIcon` ✓ canonical

- **Purpose:** small role-typed glyph (vendor / purchaser / solicitor / broker).
- **Used by:** contact lists, comm rows, reminder rows.
- **Status:** canonical. Strong adoption.

### 1.7 `SavingPulse` ✓ canonical

- **Purpose:** "saving…" micro-indicator, debounced.
- **Used by:** inline forms.
- **Status:** canonical.

### 1.8 `StatusBadge` ✓ canonical

- **Purpose:** small pill: status text + colour variant (active / on_hold / completed / withdrawn).
- **Used by:** file headers, list rows.
- **Status:** canonical. The 4 bespoke pill/chip components in §2.5 should consider migrating or stay as semantically-distinct primitives.

### 1.9 `TimelineIcon` ✓ canonical

- **Purpose:** small glyph for activity / timeline rows.
- **Used by:** activity feed, recent updates.
- **Status:** canonical.

### 1.10 `Popover` ✓ canonical (new 2026-10-24)

- **Purpose:** THE floating primitive — dropdown menus, tooltips, rich popovers. One locked surface (glass 30% + blur30 + saturate200 + 1px border + soft shadow + radius 10, Lift hover, light+dark) and one behaviour (portalled to `<body>`, z-index above the shell, flips above/below + shifts to stay on screen with an edge gutter, closes on outside-click/escape/scroll). Positioning via [lib/agent/use-anchored-position.ts](../../lib/agent/use-anchored-position.ts).
- **Exports:** `Popover` (click-trigger; `preset="menu"|"popover"`), `PopoverMenuItem`, `PopoverDivider`, `Tooltip` (hover). Lives at [components/ui/Popover.tsx](../../components/ui/Popover.tsx); `.ui-pop*` CSS in agent-system.css.
- **Status:** canonical. Replaces the scattered `agent-dropdown-in` menus, `RowActionsMenu`, focus `fcl-tip`, `lum-menu`, `files-view-menu` (migration in progress — see project_menus_consolidation). Preview/test at `/dev/menus`.

### 1.11 `SectionDisclosure` ✓ canonical (new 2026-10-25)

- **Purpose:** THE "free section bar + free cards" collapsible — a slim standalone bar as the clickable header, and a TRANSPARENT accordion body whose children are standalone cards sitting free at full width. Distinct from `Accordion` (2.6), which wraps its body inside a card; `SectionDisclosure` deliberately does NOT, so list cards never read as cards-inside-a-card and keep full width on mobile. Originated as the work-queue "Needs you / On autopilot" bars.
- **Mechanics:** reuses existing CSS — `.agent-wq-secbar` (neutral glass bar; status reads from the label text colour, not a bar wash), `.agent-acc`/`.open` (grid-rows collapse), `.wq-acc > .agent-acc-in` (shadow room while clipping). Controlled `open`/`onToggle`; optional `count`, `sub`, `right` slot, `labelClassName` (urgency colour), `id` anchor.
- **Lives at** [components/ui/SectionDisclosure.tsx](../../components/ui/SectionDisclosure.tsx).
- **Status:** canonical. Migrating the nested "outer card wraps inner cards" surfaces onto it — Completions (`CompletionsGroupList`, `CompletedSection`) shipped 2026-10-25; Updates (`CommsActivityFeed`), Reviews, To-Do next; the work-queue itself to retrofit last for a single source.

### 1.12 `AccordionBody` + `useRevealStagger` ✓ canonical (new 2026-10-25)

- **Purpose:** the staggered "bloom reveal" on expand — when a disclosure opens, its rows/cards cascade in with the `agent-bloom` blur+rise (the page load-in, fired on reveal) instead of a bare height-slide. `useRevealStagger(open)` ([lib/agent/use-reveal-stagger.ts](../../lib/agent/use-reveal-stagger.ts)) returns a ref for the element whose direct children should stagger; it skips first mount (page entrance owns that) and clears itself after so nothing lingers to sever glass. `useMergedRefs` combines it with an existing ref (e.g. auto-animate). `AccordionBody` ([components/ui/AccordionBody.tsx](../../components/ui/AccordionBody.tsx)) is a drop-in for the hand-rolled `<div class="agent-acc"><div class="agent-acc-in">…</div></div>` that bakes the reveal in and is safe inside `.map()`.
- **Status:** canonical. `SectionDisclosure` uses the hook directly; `AccordionBody` is used by MilestonePanel, ManualTaskList, EmailSettingsDrawer; Reviews uses the hook via `useMergedRefs`. Replaces bare `agent-acc` where a reveal animation is wanted.

### 1.13 `TagInput` ✓ canonical (new 2026-12-04)

- **Purpose:** THE tag-entry field — type to add, Enter/comma to commit, Backspace/arrows to pick a tag (a ring glides to it) then remove; a duplicate pulses the tag that already exists. Tags blur in where typed and the field follows its wrapped rows on a spring. `label` is optional — omit it for a bare control that has its own external affordance (e.g. a tag bar).
- **Theme-aware:** token-based (light + dark). Promoted 2026-12-04 from the arc prototype (uiarc.dev, MIT) and re-themed onto `--agent-*` tokens ([components/ui/TagInput.module.css](../../components/ui/TagInput.module.css)); motion presets in [lib/motion-tokens.ts](../../lib/motion-tokens.ts). Lives at [components/ui/TagInput.tsx](../../components/ui/TagInput.tsx).
- **Used by:** chain node tags (prototype at `/dev/file-desktop`; first production consumer lands with the chain-tags build).
- **Status:** canonical.

---

## 2. To extract — canonical primitives needed

Patterns that are duplicated multiple times across domain folders and should become primitives. Listed in **extraction priority** (most duplicated first). Phase 2 of [BUILD_PLAN.md](../BUILD_PLAN.md) walks this list.

### 2.1 `Card` ✓ shipped 2026-06-26 (Phase 2 Week 4)

- **Status:** canonical. Lives at [components/ui/Card.tsx](../../components/ui/Card.tsx).
- **API:**
  ```tsx
  <Card
    variant="glass" | "solid"        // glass = backdrop-filter + gradient (default); solid = white surface
    padding="none" | "sm" | "md" | "lg"
    interactive                       // cursor + hover shadow + focus-within ring
    loading                           // skeleton overlay, content stays visible underneath
    className                         // passthrough for additional utilities
  >
    {children}
  </Card>
  ```
- **States rendered in gallery:** default, hover, focus-within, loading, all padding sizes, both variants, mobile 375px.
- **Gallery:** [/dev/gallery/card](../../app/dev/gallery/card/page.tsx). Blocked in production.
- **Visual regression:** [e2e/gallery-card.spec.ts](../../e2e/gallery-card.spec.ts). Captures every state.
- **Compound parts (`Card.Header`, `Card.Body`, `Card.Footer`):** intentionally NOT shipped in Phase 2 Week 4. Sub-parts emerge from the first real surface remediation that needs them (Law 14 — never roll a primitive without writing down what it is first; sub-parts will get their own catalog entries when designed from a real consumer).
- **Migration footprint:** 56 files using `glass-card` utility class directly + 15 bespoke `*Card.tsx` files. Each migration is hand-rolled per consumer (Law 16). Order:
  1. ✓ Gallery (proof consumer, 2026-06-26)
  2. Hub cards (ExpiredHoldsCard, HubEmptyWelcomeCard) — single-route, low blast radius
  3. Transaction sidebar cards
  4. Portal cards (PortalNextActionCard, ExplainEmailCard) — customer-facing, do last with most care
- **Estimate:** 1 week to build + gallery; 2 weeks to migrate consumers (interleaved with other Phase 3 work).

### 2.2 `Modal` ✓ shipped 2026-06-29 (Phase 2 Week 6-7)

- **Status:** canonical. Lives at [components/ui/Modal.tsx](../../components/ui/Modal.tsx).
- **API:**
  ```tsx
  <Modal
    open
    onClose
    ariaLabel="..."                                  // required for screen readers
    size="sm" | "md" | "lg"                          // 384 / 448 / 512px max-width
    surface="solid" | "glass"                        // workflow vs in-shell
    zLayer="default" | "escalated" | "deep"          // 50 / 1500 / 2000
    dismissOnBackdrop                                // default true
    showCloseButton                                  // default true; false for required-action flows
  >
    <Modal.Header>{...}</Modal.Header>
    <Modal.Body>{scrollable content}</Modal.Body>
    <Modal.Footer>{actions}</Modal.Footer>
  </Modal>
  ```
- **What the primitive owns:** createPortal to document.body, agent-backdrop-overlay, 2px coral accent line on the top edge, agent-modal-in animation, Phosphor X close button in top-right, Escape key handler, backdrop click handler (configurable), body scroll lock, initial focus to first focusable child, focus restoration to trigger on close. Z-index per [DESIGN_TOKENS.md §z-index](DESIGN_TOKENS.md#z-index--modal-escalation-rule-locked).
- **States rendered in gallery:** sizes (sm/md/lg) + surfaces (solid/glass) + dismiss controls (no backdrop / no close button) + nested z-layer (escalated modal on top of default) + long content scroll + mobile 375px.
- **Gallery:** [/dev/gallery/modal](../../app/dev/gallery/modal/page.tsx).
- **Visual regression:** [e2e/gallery-modal.spec.ts](../../e2e/gallery-modal.spec.ts). Animations disabled in screenshots. Behavioural tests cover Escape + backdrop click dismiss + dismissOnBackdrop=false ignoring the click.
- **Deliberate scope limits (locked Week 6-7):**
  - **No full focus trap.** Initial focus + restoration only — matches the existing canonical pattern in `AddBrokerModal`. None of the 18 bespoke modals have a focus trap today. Adding one is an accessibility upgrade that should apply uniformly during Phase 3 surface remediation, not bolted on now per Law 16.
  - **No `Modal.Confirm` / `Modal.Wizard` / `Modal.Form` compounds.** Emerge from real consumers per Law 14.
- **Migration footprint:** 18 bespoke modals (full list below). Each migration is hand-rolled per consumer (Law 16). Order: lowest-stakes first (EmailPreviewModal, AddBrokerModal, AddFirmModal). Highest-stakes last (RelistFileModal, ReconciliationModal). Some may be **grandfathered** under Law 19 if their behaviour can't be safely matched.

  WelcomeModal, BillingNegotiatorModal, TrialBannerWithModal, TrialExpiredModal, AddBrokerModal, EmailPreviewModal, MortgageModal, ReconciliationModal, SurveyNrConfirmModal, UndoMilestoneModal, AddFirmModal, AutomationStopModal, ClaimWelcomeModal, RelistFileModal, SwitchServiceTypeModal, DuplicateAddressModal, ChangeFileModal, NavAwayModal.

### 2.3 `Banner` ✓ shipped 2026-06-27 (Phase 2 Week 5-6)

- **Status:** canonical. Re-exported as `Banner` from `AgentBanner` at [components/ui/Banner.tsx](../../components/ui/Banner.tsx). New code uses `Banner`; existing `AgentBanner` imports keep working (Law 16).
- **API (unchanged from AgentBanner, validated against all 8 active consumers):**
  ```tsx
  <Banner
    kind="info" | "warning" | "danger" | "success"
    icon={<Icon />}                       // Phosphor recommended; tinted with kind colour
    title="..."
    body="..."                            // optional
    action={{ label, onClick }}           // optional
    dismissible={{ onDismiss }}           // optional
    className="mb-4"                      // optional
  />
  ```
- **Audit correction:** the original catalog claimed 12 bespoke banners to migrate. Re-audit (2026-06-27) found 8 of those already use AgentBanner — they're canonical consumers, not migration targets. Real footprint is 4 non-consumers, each with a documented decision:

  | File | Decision | Reason |
  |---|---|---|
  | `components/portal/ExchangeBanner.tsx` | grandfather (portal-specific) | Uses `portal-ui` palette. Portal is a separate visual system (Law 9). |
  | `components/billing/PaymentBlockBanner.tsx` | migrate-candidate (Phase 3) | Inline CSS implementation; could collapse to `kind="warning"` and `kind="danger"`. Defer to billing-surface Phase 3 remediation. |
  | `components/billing/TrialBannerWithModal.tsx` | grandfather | Composite — banner + embedded modal trigger. Not a pure banner. |
  | `components/analytics/CookieConsentBanner.tsx` | grandfather | Full-page ICO-compliant consent prompt with multiple equal CTAs. Different primitive class entirely. |

- **Gallery:** [/dev/gallery/banner](../../app/dev/gallery/banner/page.tsx). Renders all 4 kinds + action + dismissible + action+dismissible + title-only.
- **Visual regression:** [e2e/gallery-banner.spec.ts](../../e2e/gallery-banner.spec.ts).
- **Active canonical consumers (8, already migrated):** ChainDeclineBanner, DirectorJoinedBanner, ChainSetupFailedBanner, FileHealthBanner, OnHoldBanner, ReconcileLaterBanner, RelistBanner, OutsourcedBanner.

### 2.4 `Drawer` ✓ shipped 2026-06-29 (Phase 2 Week 7-8)

- **Status:** canonical. Lives at [components/ui/Drawer.tsx](../../components/ui/Drawer.tsx).
- **API:**
  ```tsx
  <Drawer
    open
    onClose
    ariaLabel="..."                                  // required for screen readers
    size="sm" | "md" | "lg" | "xl"                   // 440 / 460 / 480 / 560px
    zLayer="default" | "escalated" | "deep"          // 50 / 1500 / 2000
    dismissOnBackdrop                                // default true
    showCloseButton                                  // default true
    isTopmost                                        // default true; pass false on the back drawer of a stack
  >
    <Drawer.Header>{...}</Drawer.Header>
    <Drawer.Body>{scrollable content}</Drawer.Body>
    <Drawer.Footer>{actions}</Drawer.Footer>
  </Drawer>
  ```
- **What the primitive owns** (matches MODAL_DRAWER_SYSTEM §1.1 spec): createPortal, agent-backdrop-overlay, right-anchored full-height panel, glass surface (rgba 0.92 + blur 32 + saturate 1.8), 2px coral accent line on top, agent-drawer-in slide animation, X close button, Escape key handler, backdrop click handler, body scroll lock, initial focus + restoration, z-index per locked rule.
- **Stacked-drawer accent rule:** when a drawer sits behind another drawer (e.g. AddNodeDrawer opened on top of ChainDrawer), the back drawer drops its coral accent line via `isTopmost={false}` so the two accents don't visually collide. Spec §1.1, implemented as a prop.
- **States rendered in gallery:** all 4 sizes + dismiss controls (no backdrop dismiss, no close button) + stacked drawers (outer + inner with isTopmost) + long content scroll + mobile 375px.
- **Gallery:** [/dev/gallery/drawer](../../app/dev/gallery/drawer/page.tsx).
- **Visual regression:** [e2e/gallery-drawer.spec.ts](../../e2e/gallery-drawer.spec.ts). Behavioural tests cover Escape + backdrop click + `dismissOnBackdrop=false` ignore.
- **Deliberate scope limits (locked Week 7-8):**
  - **`hasUnsavedSections` + close prompt NOT in the primitive.** Domain-specific flow that composes around the primitive. See `EditSaleDetailsDrawer` for the prompt UX.
  - **No bottom-sheet variant.** Catalog sketch mentioned `side="bottom"`; spec only documents right-anchored. Bottom-sheet emerges from a real consumer per Law 14.
  - **No mobile-specific layout.** Spec flags this for a future mobile pass; primitive clamps width to viewport.
  - **No full focus trap.** Initial focus + restoration only, same trade-off as Modal.
- **Migration footprint:** 6 bespoke drawers. Each migration is hand-rolled per consumer (Law 16). Order: lowest-stakes first (ArchivedRoundDrawer is mostly read-only display; EditSaleDetailsDrawer is the highest-stakes due to per-section unsaved state).

  AddNodeDrawer, ChainDrawer, ChaseDrawer, ReconciliationDrawer, ArchivedRoundDrawer, EditSaleDetailsDrawer.

- **Drawer + Modal share ~30 lines of overlay logic** (portal mount, escape, scroll lock, focus management, backdrop click). Acceptable duplication for Phase 2. If a third overlay primitive emerges, extract a shared `useOverlay` hook.

### 2.5 `Button` ✓ shipped 2026-06-27 (Phase 2 Week 5)

- **Status:** canonical. Lives at [components/ui/Button.tsx](../../components/ui/Button.tsx).
- **API:**
  ```tsx
  <Button
    variant="primary" | "secondary" | "ghost" | "danger"
    size="xs" | "sm" | "md" | "lg"
    loading                              // spinner + auto-disabled, width preserved
    disabled                             // standard HTML
    onClick                              // standard HTML
    type="button" | "submit" | "reset"   // defaults to "button" (form-safe)
  >
    {children}
  </Button>
  ```
- **States rendered in gallery:** the full variant × size matrix (16 buttons), disabled per variant, loading per variant, with-icon (leading + trailing), focus-visible, hover (primary), mobile 375px.
- **Gallery:** [/dev/gallery/button](../../app/dev/gallery/button/page.tsx). Blocked in production.
- **Visual regression:** [e2e/gallery-button.spec.ts](../../e2e/gallery-button.spec.ts). Loading state uses `animations: disabled` to capture the spinner statically.
- **Deliberate scope limits (locked Week 5):**
  - **`<button>` element only.** Link-shaped buttons that today use `<Link className="agent-btn">` stay grandfathered until a separate `ButtonLink` primitive ships. Polymorphic `<button>`/`<a>` types pull in significant complexity for marginal value.
  - **`agent-btn-color-primary` escape hatch NOT exposed.** That class exists to defeat Tailwind cascade pollution in specific modal contexts (see [COMPONENT_LIBRARY.md](COMPONENT_LIBRARY.md) buttons section). Consumers who need it stay on the raw className pattern and are grandfathered.
- **Migration footprint:** 54 files using `agent-btn`. Each migration is hand-rolled per consumer (Law 16). Order TBD; mechanical class → component swap for most.

### 2.6 `Accordion` ✓ shipped 2026-06-29 (Phase 2 Week 8)

- **Status:** canonical. Lives at [components/ui/Accordion.tsx](../../components/ui/Accordion.tsx).
- **API:**
  ```tsx
  // Uncontrolled
  <Accordion defaultOpen>
    <Accordion.Header>...</Accordion.Header>
    <Accordion.Body>...</Accordion.Body>
  </Accordion>

  // Controlled
  <Accordion open={open} onOpenChange={setOpen}>
    <Accordion.Header showChevron={false}>...</Accordion.Header>
    <Accordion.Body>...</Accordion.Body>
  </Accordion>
  ```
- **What the primitive owns:** uses the existing `agent-acc-*` CSS classes (`.agent-acc-hdr`, `.agent-acc`, `.agent-acc-in`) defined in agent-system.css. The CSS does the grid-template-rows 0fr→1fr animation (200ms open, 150ms close) so no JS height calculation. Primitive adds: controlled + uncontrolled state management, ARIA wiring (`role=button`, `aria-expanded`, `aria-controls`, `aria-labelledby`, `aria-hidden` on the region), keyboard support (Enter + Space toggle), built-in CaretDown chevron that rotates 180° on open (suppressable via `showChevron={false}`), and `useId` for stable ARIA cross-references.
- **States rendered in gallery:** uncontrolled closed + open + no-chevron + keyboard-focusable + controlled mirroring (one `open` state drives two accordions) + mobile 375px.
- **Gallery:** [/dev/gallery/accordion](../../app/dev/gallery/accordion/page.tsx).
- **Visual regression:** [e2e/gallery-accordion.spec.ts](../../e2e/gallery-accordion.spec.ts). Behavioural tests cover click toggle, Enter key, Space key, and the controlled-mode mirroring.
- **Deliberate scope limits (locked Week 8):**
  - **No multi-section accordion group** (where only one section is open at a time). None of the 15 existing consumers need it; emerge from real consumer per Law 14.
  - **No collapsing animation prop overrides.** Use the existing CSS durations (200/150ms) for consistency.
- **Migration footprint:** 15 files using `agent-acc-*` classes raw. Each migration is hand-rolled per consumer (Law 16). Order: mostly mechanical — swap the manual `useState` + `aria-expanded` + `onClick` boilerplate for `<Accordion>` + `<Accordion.Header>` + `<Accordion.Body>`. Used by: RemindersSection, AutomatedEmailsCard, hub accordions, file detail sections.

### 2.7 `Pill` ✓ shipped 2026-06-27 (Phase 2 Week 6)

- **Status:** canonical. Lives at [components/ui/Pill.tsx](../../components/ui/Pill.tsx).
- **API:**
  ```tsx
  <Pill
    tone="default" | "muted" | "info" | "success" | "warning" | "danger"
    size="sm" | "md"
    outline                              // 1px border instead of tinted bg
    onClick                              // optional, makes it interactive
  >
    {children}                           // label, glyph, dot — consumer composes
  </Pill>
  ```
- **Design call:** the original Phase 0 decision said "one Pill primitive with variants (status / delta / stat / info / round)". On building Week 6, those "variants" turned out to be different *consumers* with different business logic (delta arithmetic, relative-date bands, status enum mapping), not different visual styles. Resolution: **tone covers the colour axis; consumers compose their own glyphs via children.** The 4 bespoke pill files stay as domain-specific composers wrapping Pill, not subsumed into variants.
- **States rendered in gallery:** 6 tones × 2 sizes (12 pills) + outline per tone (6) + composed examples (with arrow up/down, dot, "not contacted" outline) + real-world examples mirroring DeltaPill / LastContactedPill / StatPill.
- **Gallery:** [/dev/gallery/pill](../../app/dev/gallery/pill/page.tsx).
- **Visual regression:** [e2e/gallery-pill.spec.ts](../../e2e/gallery-pill.spec.ts).
- **Migration footprint (refined):**

  | File | Decision | Reason |
  |---|---|---|
  | `components/ui/StatusBadge.tsx` | re-implement internally using Pill (follow-up commit) | Existing API stays, internals converge on Pill so visual treatment is consistent. |
  | `components/analytics/DeltaPill.tsx` | grandfather + refactor to compose Pill (Phase 3) | Encodes business logic (diff arithmetic, arrow direction). Wraps Pill, doesn't get subsumed. |
  | `components/contacts/LastContactedPill.tsx` | grandfather + refactor to compose Pill (Phase 3) | Encodes UK-calendar-day band computation. Wraps Pill. |
  | `components/layout/StatPill.tsx` | grandfather + refactor to compose Pill (Phase 3) | Link-shaped (anchor element). Pill doesn't render as `<a>` — composer wraps in a Link. |
  | `components/transaction/RoundChip.tsx` | grandfather (locked Phase 0) | Hover-reveal flip animation is too specific to encode in Pill's variant set. Re-evaluated at the quarterly review. |

### 2.7a `CountBadge` ✓ shipped 2026-10-17

- **Status:** canonical for *count / number* badges on agent surfaces. Lives at [components/ui/CountBadge.tsx](../../components/ui/CountBadge.tsx). Distinct from `Pill` (which is a *label* pill): `CountBadge` renders a number (nav badge, tab count, bell, section count, progress ratio).
- **Style:** "outline" — transparent fill, hairline tone border, tone text. Re-themes via the `--agent-*` accent tokens. Chosen from the `/dev/gallery/number-styles` candidates (option 04), 2026-10-17.
- **API:** `count` (number | string), `tone` (`accent` / `muted` / `danger`), `size` (`sm` / `md`), `soft` (low-emphasis inactive form — faded border), `max` (numeric cap → `${max}+`), `hideZero` (default true).
- **Why it exists:** before this, every count was hand-rolled or a bespoke CSS class — the tab-count pill was copy-pasted verbatim across `ChainsWorkspace`, `PropertyFileTabs`, `FileTabsChrome`; the bell used a literal `bg-red-500`; the coral gradient recipe was re-declared in 4 places. No canonical count primitive existed.
- **Migrated to the component:** `components/layout/AgentBell.tsx` (bell unread, tone danger), the three tab-count pills above (tone accent, `soft` when inactive).
- **Mirrored in CSS (single-consumer, kept for their responsive/positioning integration, same outline spec):** `.agent-rail-badge` (+ tablet corner rule), `.todotabs-count`, `.agent-wq-count`/`--coral`/`--muted`, `.agent-progress-count` in [agent-system.css](../../app/agent/styles/agent-system.css). Fold-in to the component is an optional future cleanup.
- **Gallery:** [/dev/gallery/number-styles](../../app/dev/gallery/number-styles/page.tsx) (candidate showcase).

### 2.8 `Toast` ✓ shipped 2026-06-29 (Phase 2 Week 8-9)

- **Status:** canonical. Re-exported as `Toast` namespace from the existing `AgentToaster` at [components/ui/Toast.tsx](../../components/ui/Toast.tsx). New code uses `ToastProvider` + `useToast`; existing `AgentToaster` + `useAgentToast` imports keep working (Law 16).
- **API (unchanged from AgentToaster):**
  ```tsx
  // Provider — mounted at app/agent/layout.tsx in production
  import { ToastProvider } from "@/components/ui/Toast";
  <ToastProvider>{children}</ToastProvider>

  // Consumer — triggered from any descendant
  import { useToast } from "@/components/ui/Toast";
  const { toast } = useToast();
  toast.success("Sale saved");
  toast.info("Reminder queued", { description: "...", duration: 4000 });
  toast.warning("Solicitor delayed");
  toast.error("Save failed", { description: "..." });

  // Action toast
  toast.info("Dismissed", { action: { label: "Undo", onClick: () => {} } });

  // Persistent (no auto-dismiss)
  toast.warning("Keeps showing", { duration: 0 });

  // Replace-by-id (instead of stacking)
  toast.info("Syncing", { id: "sync", duration: 0 });
  toast.success("Synced", { id: "sync" });  // replaces the previous
  ```
- **States rendered in gallery:** four types (success/info/warning/error) + with-description + with-action + persistent + replace-by-id + stacking-3.
- **Gallery:** [/dev/gallery/toast](../../app/dev/gallery/toast/page.tsx). Wraps interactive demos in its own `<ToastProvider>` instance (the agent layout mounts the global one in production).
- **Visual regression:** [e2e/gallery-toast.spec.ts](../../e2e/gallery-toast.spec.ts). Behavioural tests cover persistent stay-on-screen and stacking.
- **Bespoke consumers to migrate:** ClaimedToast, NewTransactionToast (2 files). Each composes the same toast call but with bespoke styling — migrating to `toast.success(...)` or `toast.info(...)` collapses them to a single line per consumer. Each migration is hand-rolled per Law 16.

### 2.9 `Section` — MEDIUM priority

- **Current state:** 20+ files have a "Section" in their name. Inconsistent shape: some are accordion-wrapped, some are plain. Often a flat heading + body.
- **Action:** if it's a card-shaped section → use `Card`. If it's an accordion → use `Accordion`. The standalone `Section` primitive is probably **not needed** — it's a layout composition, not a distinct primitive. **Recommend: do not extract.**
- **Estimate:** 0 weeks (no extraction, just enforcement via Law 14).

### 2.10 Form fields — MEDIUM priority

- **Current state:** 3 `*Field*.tsx` files, 13 `*Form*.tsx`. No `Input` / `Select` / `TextArea` / `Field` primitives. Forms use raw HTML elements with bespoke styling.
- **Why it matters:** label position, error state, required indicator, focus ring, helper text — all replicated.
- **API sketch:**
  ```tsx
  <Field label="..." error="..." required helperText="...">
    <Input value onChange placeholder />
  </Field>
  ```
- **Decide later:** form work is below-the-line for Phase 2. Estimate after Phase 3 starts — many of the bespoke forms are about to be remediated as part of surface remediation, so the canonical form primitives can emerge from that work rather than being designed in vacuum.
- **Estimate:** TBD.

### 2.11 `Skeleton` ✓ shipped 2026-06-29 (Phase 2 Week 8-9)

- **Status:** canonical. Lives at [components/ui/Skeleton.tsx](../../components/ui/Skeleton.tsx).
- **API:**
  ```tsx
  <Skeleton variant="line"   width="80%" />        // 12px-tall row, percent or px width
  <Skeleton variant="block"  width="50%" height={140} />
  <Skeleton variant="circle" width={48} />         // avatar / role icon
  <Skeleton variant="card" />                      // compound: circle + 3 lines inside a glass-card
  <Skeleton variant="line" animated={false} />     // static ghost — decorative placeholder in settled content
  ```
- **What the primitive owns:** the shimmer gradient + animation, sensible default sizes per variant, ARIA `aria-hidden` (skeletons are visual-only — screen readers shouldn't announce them). Animation uses the existing `agent-shimmer` keyframe in agent-system.css which honours `prefers-reduced-motion` at the OS level.
- **`animated` prop (added 2026-10-11, perf audit F8):** default `true`. Pass `animated={false}` for decorative ghost previews — placeholder shapes that are part of settled content (e.g. the To-Do empty-state section preview in `AgentTodoList`). Rule: **content that is done loading must never shimmer** — a permanent shimmer reads as "still loading" to users and to measurement tooling alike.
- **States rendered in gallery:** line (3 widths) + block (default + custom) + circle (4 sizes) + card (compound) + a real-world composed row (avatar + two lines + action block) + static ghost (`animated={false}`).
- **Gallery:** [/dev/gallery/skeleton](../../app/dev/gallery/skeleton/page.tsx).
- **Visual regression:** [e2e/gallery-skeleton.spec.ts](../../e2e/gallery-skeleton.spec.ts). All captures disable animations so shimmer doesn't diff every run.
- **Deliberate scope limits (locked Week 8-9):**
  - **No `pulse` vs `wave` toggle.** Only the shimmer-wave animation ships, matching the existing `animate-pulse` usages. A `pulse` variant emerges from a real consumer per Law 14.
- **Migration footprint:** 4 files use `animate-pulse` raw. `PanelSkeletons.tsx` and `SpLoadingShell.tsx` are bespoke consumers that encode panel-grid layout knowledge — they stay as domain-specific composers and wrap `Skeleton` for the individual rows. Each migration is hand-rolled per Law 16.

### 2.12 `Tabs` — LOW priority

- **Current state:** 1 `*Tabs*.tsx` file. Tabs appear inline in 5-10 places (Overview / Steps / Reminders / To-Do / Activity on file detail).
- **Action:** extract a `Tabs` primitive. Low priority — the inline tabs work and there's only one prominent consumer (file detail).
- **Estimate:** 0.5 week, defer to Phase 3 of file detail remediation.

---

## 3. Domain-specific (stays where it is)

Patterns that genuinely belong to one domain. Listed for completeness — these don't move to `components/ui/` and don't get migrated.

- **`AgentToaster`** — top-level toast renderer mount, not a primitive instance.
- **`NavAwayModal`** — form-flow-specific; its "you have unsaved changes" semantics aren't a general modal pattern.
- **`MemoStatusBar`** — claim-wizard-specific status indicator.
- **`HeroCard`** — claim-wizard hero card with specific layout.
- **`PropertyIntelCard`** — Land Registry / EPC data card with specific data shape.
- **`RoundChip`** — sale-history chip with hover-reveal "View previous sale". Possibly a candidate for `Pill` variant; defer the call.
- **`StatusControl`** — status dropdown with confirmation modal. File-detail-specific.
- **`AutomationStopModal`** — confirm-then-cancel-flow, file-detail-specific.
- **`MilestoneTimelineStrip`** — 6-stage summary strip (Instructed → Completion) on the file Overview tab. Added 2026-07-03 with the Overview restyle. Reads the display-stage mapping in [lib/milestones/display-stages.ts](../../lib/milestones/display-stages.ts). Promote to `components/ui/` if a second surface needs it.
- **`NextActionCard`** — highest-priority-thing-to-do tile on the file Overview tab. Added 2026-07-03 with the Overview restyle. Wired to the top-priority reminder in `OverviewPanel`. Promote if the portal / hub ever surface the same primitive.
- **`QuickLinksCard`** — small sidebar card with a stack of icon-and-label rows (portal / documents / secure message). Added 2026-07-03 with the Overview restyle. Small, could promote to `components/ui/` quickly if a second sidebar needs it.

Each gets a one-line "why" in the eventual catalog. If a domain folder has 5+ components, that folder needs a `README.md` listing them per [Law 14](../../CLAUDE.md#law-14--every-ui-element-is-a-library-component).

---

## 4. Outlier (grandfathered)

Patterns known to be wrong but not safe to migrate without behavioural risk. Per [Law 19](../../CLAUDE.md#law-19--grandfather-generously), they stay until either (a) their surface comes up for remediation, or (b) the quarterly review reclassifies them.

**Initial entries (founder confirm):**

- **`transactions/` vs `transactions-v2/`** — two parallel implementations of the new-sale form. v2 is the active one; v1 is being phased out. Grandfathered until v1 is fully decommissioned.
- **`transaction/PanelSkeletons`** — bespoke skeletons for file-detail panels. Inline rendering matches the panel grid exactly. Migrate during file-detail Phase 3 remediation, not before.
- **All `*Banner.tsx` files in domain folders** — listed in §2.3 for migration during Banner extraction. Until then, grandfathered.
- **Inline glass-card class usage in 56 files** — migrate during Card extraction. Until then, grandfathered.

Quarterly review date: **2026-09-26** (next quarter). Each grandfathered entry gets a decision: migrate / stay grandfathered / promote to canonical.

---

## 5. The gallery contract

Every canonical primitive renders in `/dev/gallery` in every state. The gallery is gated to dev / preview environments via a feature flag (no prod build).

For each primitive, the gallery story shows:

1. Default state (props at their defaults)
2. Every variant
3. Every size
4. Hover, focus, active, disabled (where interactive)
5. Loading
6. Empty / error (where the component owns state)
7. Mobile 375px AND desktop 1280px

The gallery is the **Phase 2 acceptance gate** per [BUILD_PLAN.md](../BUILD_PLAN.md). The founder walks `/dev/gallery` on desktop and on a real phone, ticks every primitive, and only then does Phase 3 (surface remediation) begin.

Visual regression in CI ([Law 18](../../CLAUDE.md#law-18--visual--behavioural-regression-in-ci)) captures `toHaveScreenshot()` of every gallery state. Any unexplained pixel diff blocks the PR.

---

## 6. Naming conventions

- **PascalCase** for component names: `Card`, `Modal`, `Button`.
- **kebab-case** for file names: `card.tsx`, `modal.tsx`. (Existing primitives use PascalCase filenames — keep existing, use kebab-case for new ones.)
- **No prefix** on canonical primitives: `Card`, not `AgentCard` or `UiCard`. Domain-specific keeps the domain prefix: `HubCard`, `PortalCard`.
- **Compound primitives use dot notation**: `Card.Header`, `Modal.Footer`. The export is a single name; sub-parts hang off it.
- **`*Provider`** for context providers: `ToastProvider`. Mounted near app root.

---

## 7. Migration order (proposed Phase 2 sequence)

This becomes the canonical order in [BUILD_PLAN.md](../BUILD_PLAN.md). 8 primitives across 4-6 weeks.

| Week | Primitive | Why this order |
|---|---|---|
| 1 | `Card` | Most-duplicated. Unlocks every surface remediation. |
| 2 | `Button` | High-frequency, mechanical migration. Builds momentum. |
| 2-3 | `Banner` (extend AgentBanner) | Exists, just extend + migrate 12 consumers. |
| 3 | `Pill` | Light-touch. Low risk. Unlocks `StatusBadge` consolidation. |
| 3-4 | `Modal` | Higher complexity — z-index, focus, scroll. Worth own slot. |
| 4-5 | `Drawer` | Same complexity class as Modal. Builds on shared primitives. |
| 5 | `Accordion` | Mechanical. 15 consumers. |
| 5-6 | `Skeleton` | Light. Bundled with `Toast` if time. |
| 6 | Gallery polish + acceptance gate | Founder review before Phase 3 starts. |

---

## 8. What gets enforced

Once this catalog is approved:

- **Law 14** (mechanically enforced by pre-commit hook): new files in `components/<domain>/` that match a pattern listed in §2 "to extract" are blocked. Override via `LAWS-OVERRIDE: 14 <reason>` if there's a genuine reason.
- **Catalog updates require a PR** with founder review. This catalogue records Current and legacy patterns. Use the [authoritative design-system index](../design-system/INDEX.md) for Future Glass.
- **Domain folders with 5+ components need a `README.md`** listing each component and a one-line "why this is domain-specific."
- **Quarterly review** of grandfathered entries.

---

## 9. Decisions locked at Phase 0 sign-off (2026-06-26)

- **§2.7 Pill consolidation:** **one** `Pill` primitive with variants (`status`, `delta`, `stat`, `info`, `round`). `StatusBadge` aliases for compatibility.
- **§2.10 Form fields:** **defer** form-field extraction to Phase 3 surface remediation. Primitives emerge from real consumers, not designed in vacuum.
- **§3 RoundChip:** **domain-specific** until the `Pill` primitive's variant set proves it can support the hover-reveal flip motion. Re-evaluated at the quarterly review.

---

## 10. Footnotes

- This document is binding. Re-read at the start of any non-trivial UI task.
- Companion docs: [CLAUDE.md Laws](../../CLAUDE.md#laws), [POLISH_TBD.md](../POLISH_TBD.md), [BUILD_PLAN.md](../BUILD_PLAN.md).
- Last updated: 2026-06-26 (Phase 0 sign-off; locked decisions baked in).
