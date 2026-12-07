---
name: reference_hover_tint_dark_gotcha
description: "--agent-hover-tint is 94% WHITE in every agent theme (no dark value) — any kept bespoke menu row using it renders a white box on the dark glass in dark mode. Fixed once via .ui-pop[data-theme] override to the neutral ink Lift."
metadata: 
  node_type: memory
  type: reference
  originSessionId: 81c24ce7-328b-451c-a6ab-4586ab95fbdc
---

**Gotcha:** `--agent-hover-tint` is defined as `rgba(255,255,255,0.94)` (94% white) in EVERY agent theme block in `app/agent/styles/themes.css` — there is no dark/night value. On light menu surfaces it reads as a faint lift; on a DARK surface (agent dark mode) it renders as a near-SOLID WHITE BOX. Any row that hovers on `var(--agent-hover-tint)` (`.enq-mi`, `.rv-mi`, `.act-mi`, `.cf-row`, `.agent-hover-row`, `.agent-dropdown-item`/`.fm-row`, `.pipe-more-item`, …) hits this.

**Why it bit the menus consolidation:** menus migrated onto the glass `.ui-pop` panel kept their ORIGINAL rows (only the panel surface was swapped). Those rows still used `--agent-hover-tint` → white box in dark mode. The canonical `.ui-pop-item` was fine because it uses `rgba(var(--ui-ink), 0.06)` (neutral ink that flips light/dark via `.ui-pop[data-night]`). Ellis caught it on the live Enquiries menu, 2026-10-24.

**The fix (commit a0682ae9, agent-system.css ~line 5267):** one scoped rule —
`.ui-pop[data-theme] { --agent-hover-tint: rgba(var(--ui-ink), 0.06); --agent-hover-tint-strong: rgba(var(--ui-ink), 0.10); }`
`.ui-pop[data-theme]` (class+attr = 0,0,2,0) beats `[data-theme="sunset"]` (0,0,1,0) so it wins the cascade regardless of CSS load order; it only re-points the token INSIDE menu panels, never app-wide.

**Lessons / how to apply:**
1. When migrating a menu but KEEPING its bespoke rows, verify the row HOVER in DARK mode, not just light — surface-swap alone doesn't fix hover.
2. Prefer converting rows to `PopoverMenuItem`/`.ui-pop-item` (adaptive neutral Lift) over keeping bespoke rows.
3. Portalled menus stamp `data-theme=<agentThemeName>` (e.g. "sunset") + `data-night` — so night overrides scoped to `.agent-shell-root[data-night]` or `[data-theme="dark"]` DON'T apply on the portal. Only `[data-night]` / `.nv2-night[data-night]` / `.ui-pop[data-night]`-scoped rules do. This is why tokens with only light values (or only shell-scoped night values) break on portalled content. See [[project_menus_consolidation]].
