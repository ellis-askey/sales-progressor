# Future Glass — enforcement architecture

> Historical Liquid Glass programme reference. For active Future Glass rules, component discovery and enforcement, start at the [authoritative design-system index](../../design-system/INDEX.md). This file preserves the earlier programme and does not supersede current rules.

**Status: proposed. Not enforced against the production application yet.** This
document records how the approved Future Glass design system will eventually
become an authoritative engineering system, so that implementing an approved
button means *consuming the approved component*, not re-deciding how to style a
button. Enforcement happens during the later migration programme, not now.

Future Glass is the destination; the current application, `/dev/components`,
`/dev/sheets` and the legacy tokens are the current generation and are **not**
competing authorities. The direction of influence is Future Glass → the app.

## 1. The manifest is the source of truth

`app/dev/futureglass/approve/manifest.ts` (version-controlled) enumerates every
design-system family and composition pattern as an item with:

- `status` (Provisional / Retain / Reconcile / Further work),
- a concise **design contract** (the binding specification),
- `impl` — a pointer to the **real implementation** (file + export), so an
  approval attaches to actual code, never a screenshot,
- any genuinely unresolved `decision`,
- a `version`.

Formal decisions are made in the account-gated workspace at
`/dev/futureglass/approve` and persisted per-account
(`agentPreferences.futureglassApprovals`) **against the item's `version`**.
Bumping an item's `version` after a meaningful change invalidates the prior
approval and surfaces it as "re-review" — approvals can never silently drift from
the implementation they approved.

Once an item is approved, its decision is baked back into the manifest in a commit
(the manifest carries the approved status + version), making the manifest the
durable, git-versioned record of what is approved and which implementation it
approves.

## 2. The layers the system will govern

1. **Semantic tokens.** One token source (the `.sx` system consolidated from the
   colour/type/spacing labs): type roles, `--sp-*` spacing, semantic colour roles,
   radii, elevation, motion. Components read tokens by role; no arbitrary values.
2. **Canonical components.** One implementation per family (the studio `.sx`
   primitives + the real liquid-glass materials). The approval workspace and the
   eventual app consumers import the *same* modules — there is no second
   implementation to drift.
3. **Variants.** Each component's supported variants are enumerated in its
   contract; a consumer picks a variant, never a bespoke style.
4. **Material configuration.** The glass material is one shared WebGL2 runtime
   (offscreen/collapsed culling, idle-at-rest, theme-synced) with a defined
   reduced-effects fallback. Material intensity is a token/prop, not ad-hoc CSS.
5. **Motion primitives.** One role-named motion vocabulary (`studio/motion.ts`);
   components consume named springs/timings with reduced-motion fallbacks rather
   than hand-rolling durations.
6. **Composition patterns.** Approved patterns (property card, feed, operational
   list + filters, stats, forms/settings, headings) are the reference art
   direction; new screens compose from them.
7. **Usage rules.** The prohibitions and rules (no decorative middle-dots, no
   uppercase eyebrows, no blurred focus halos, no universal black hover, no
   arbitrary type/spacing, restrained accent/pills, reuse the real material, no
   information loss for minimalism) are recorded per item and system-wide.

## 3. How enforcement will work (later, during migration)

- **Packaged components.** The canonical implementation layer graduates from
  `app/dev/futureglass/**` to a shared `components/futureglass/**` package that app
  routes import. The approval workspace continues to import the same modules.
- **Lint / codemod gates.** Rules become lint checks (e.g. no raw hex/weight/px
  outside tokens on Future Glass surfaces; no banned patterns), introduced
  page-by-page as each surface migrates — never flipped on globally at once.
- **Visual + behavioural regression.** Each approved component and composition gets
  a specimen story; Playwright visual snapshots (light + dark, reduced-motion/fx)
  and behavioural happy-paths run in CI, so a regression against an approved design
  fails the build. The approval workspace's specimens are the seed for these.
- **Agent instructions.** The forward-UI guidance (CLAUDE.md + this folder)
  references the manifest as the authority: a development agent implementing an
  approved family must consume the approved component and honour its contract,
  not re-style independently.

## 4. Scope and safety now

- The approval workspace is **server-gated to a single account** via the existing
  experimental-appearance infrastructure (raw authenticated identity, immutable
  id, default-deny, impersonation-safe); it `notFound()`s for everyone else in
  every environment.
- No production component default, token, layout, workflow or permission is
  changed by this exercise. `/dev/components` and `/dev/sheets` are untouched.
- The gated Updates (`/agent/comms`) appearance experiment and its authorisation
  infrastructure are preserved as-is.
