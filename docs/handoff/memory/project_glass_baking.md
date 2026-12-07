---
name: project_glass_baking
description: "How to bake Design Lab glass picks as the app-wide default, page by page"
metadata: 
  node_type: memory
  type: project
  originSessionId: 7010c65d-5630-46bc-91b4-e69c553dd2d9
---

Ellis perfects each page's glass in the Design Lab, exports JSON (picks + styles), then I hard-code it as the "for everybody" default page by page. Three mechanisms:

- **GlassCard surfaces** → add `{light,dark}` to `DEFAULT_PICKS` (lib/glass/default-picks.ts). `usePickForCard` reads it.
- **useGlassTag surfaces** (tabs, filters, bespoke cards — most retrofitted chrome) → pass a **per-call `baseline` arg**: `useGlassTag(id, label, {light, dark})`. Deliberately NOT global `DEFAULT_PICKS`: many tag surfaces across pages share `DEFAULT_PICKS` entries (e.g. `updates-tx-card`), so honouring it globally would restyle other pages. Baseline keeps a bake scoped to its own component.
- **Custom styles (`cs-…`)** → add to `DEFAULT_STYLES` (lib/glass/custom.ts); the provider merges them into every user's styles so cs- picks resolve + render for all, and the Lab lists them. User forks always take a new id, so defaults are never mutated.

All baked looks stay Lab-overridable per account.

**First page baked: Focus** (2026-10-25) — file/enquiries/searches cards use cs-b7c9ec28 (light) / cs-053799eb (dark); tabs bar + side filter v02/v05. The active-tab pill is its own surface id `${glassId}-pill` (e.g. `focus-tabs-pill`).

Two things that silently kill blur while tint/border still work (both fixed, watch for them on other pages):
- **Nesting strip** `[data-glass-id] [data-glass-id] { backdrop-filter:none!important; box-shadow:none!important }` in app/styles/glass.css — kills nested tagged cards. Custom styles now emit blur+shadow `!important` to win (an explicit pick is deliberate).
- **Composite-layer trap**: an ancestor with a `forwards`/`both`-filling CSS animation on transform/opacity stays a composite layer forever → severs descendant backdrop-filter from the aurora. Fixed `.todotabs-panel` by switching `fill: both` → `backwards`. See [[reference_app_light_look]].

Design Lab drawer is drag-to-move (header handle) and no longer dims/blocks the page. See [[feedback_dev_preview_before_approval]].
