---
name: reference_tsp_component_architecture
description: "TSP component-architecture audit — the three button systems, where motion/overlay/table/feedback primitives live, what to reuse vs reconcile"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 33b8f266-dc83-4eb4-9795-a8525c5aae90
---

Durable findings from a full component-architecture audit (2026-12-06), for the
`/dev/futureglass` "Controls, Components & Micro-interactions" studio lab. These
are codebase facts; reuse them for any real component/design-system work.

**Three competing BUTTON systems (the biggest inconsistency):**
1. `.agent-btn` CSS (`app/agent/styles/agent-system.css:745+`, primary = coral
   gradient `:810`) — ~123 raw className uses.
2. `components/ui/Button.tsx` — React wrapper over `.agent-btn`.
3. `components/arc/button/` — Motion-driven (width-aware press, label morph),
   primary = **ink-on-slab** (`button.module.css:48`), ~82 imports, server-safe
   via `button-classes.ts`. Technically the best; **primary conflict: coral
   gradient vs ink slab.** Reconcile to ink + accessible coral (white-on-coral
   fails AA 2.8:1; coral + DARK text = 6.3:1).

**MOTION tokens already exist — adopt, don't reinvent:** `lib/motion-tokens.ts`
(durations instant .1/fast .15/standard .2/considered .36; ease.enter
[0.16,1,0.3,1]/exit [0.7,0,0.84,0]; springs responsive 520/44, gentle 340/34,
snappy/smooth/morph; "exits quicker than entries") + `design/tokens.ts` CSS
mirror + real spring physics `components/liquid/lib/spring.ts` + hook
`lib/motion/use-reduced-motion.ts`. Library = `motion/react` (framer-motion 11;
99 files) — 2 `framer-motion` holdouts (LiquidToggle, SlideToConfirm). Many
`ui/*` + CSS components IGNORE the tokens — that's the gap.

**OVERLAYS — reuse, don't rebuild:** `components/ui/GlassDrawer.tsx` is the
migration-canonical surface (side/sheet/modal, 55+ consumers, ~52/53 migrated per
`docs/active/drawers-migration/manifest.json`), competing with the spec-canonical
`Modal.tsx`/`Drawer.tsx` (`docs/reference/MODAL_DRAWER_SYSTEM.md`, locked 280ms
spring but ships a 240ms outlier `agent-system.css:2519`). `components/ui/Popover.tsx`
+ `lib/agent/use-anchored-position.ts` is the ONE clean floating layer (menu/
popover/tooltip presets, custom positioning, singleton tooltip). `components/arc/*`
is `@ts-nocheck` dev-gallery-only — NOT canonical. No production right-click
context menu exists.

**TABLES:** CSS grid + div rows (not `<table>`) — `TransactionTable.tsx` +
`TransactionRowView.tsx`, tab-aware columns, container-query card↔grid switch,
tabular-nums, distinct stage (JourneyBar) / health (RiskBadge) / next-action cells.

**FEEDBACK:** custom `components/agent/AgentToaster.tsx` (NOT sonner; countdown
ring, replace-by-id, a11y live regions). `InlineAlert.tsx` bordered-not-washed
(but its hexes drift from the semantic tokens — fix). `Skeleton.tsx` (variants +
reduced-motion). Optimistic-with-revert pattern (not `useOptimistic`).

**ICONS:** two libraries — Phosphor (agent, `^2.1.10`, bold default/fill for
status) vs lucide (command/boardwalk, ~141 files). No IconContext default →
inconsistent sizing. `/dist/ssr` import for server components applied ad hoc.

**INPUTS:** canonical `LabelInput` + `FieldStack` (floating-label SVG notch);
`PriceField` over `arc/money-input` (pence storage); `LiquidToggle` the switch;
`arc/segmented-control` the best traveling-indicator. Validation fragmented.

Related: [[reference_tsp_colour_audit]] (ink-primary + coral signature),
[[reference_futureglass_design_direction]], [[reference_app_light_look]],
[[reference_phosphor_ssr_server_components]], [[reference_nextfont_client_graph_turbopack]].
