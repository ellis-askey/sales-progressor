---
name: project_solid_cards_direction
description: "Moving off frosted-glass cards to SOLID cards (white light / true-black dark), applied page-by-page via the Design Lab"
metadata: 
  node_type: memory
  type: project
  originSessionId: f5f4aab1-3989-4109-8545-dc58b1cda891
---

Founder call (2026-11-28): the frosted-glass cards wash out over the iridescence/aurora background and look "crap/washed out". Moving to **solid** cards — white in light, **true black `#0a0b0f`** in dark (lifted-black rejected). Separation = hairline + soft layered shadow, not translucency.

Baked six styles into `DEFAULT_STYLES` ([[project_glass_baking]]) in `lib/glass/custom.ts`, labelled under "Your styles" in the Design Lab picker — the full solid surface family (Card / Hero / Inset × light/dark):
- `cs-501d00a1` Solid White · Card, `cs-501d00b2` Solid White · Hero (shadow 30 / 46)
- `cs-501d00c3` Solid Black · Card, `cs-501d00d4` Solid Black · Hero (shadow 34 / 50)
- `cs-501d00e5` Solid White · Inset, `cs-501d00f6` Solid Black · Inset (faint translucent fill, no shadow, for nested cards)
Card/Hero are `bgA:1, blur:0` (fully opaque); Inset is a low-alpha tint meant to layer on an opaque parent. Pick Light + Dark per card to migrate pages one at a time; glass recipes stay until every page is moved.

**Only surfaces are bakeable as lab styles.** The full card taxonomy = 10 types but a recipe only holds surface (bg/border/shadow). Card surface covers Section / Metric / List / Interactive / Selectable; Hero covers Empty-state; Inset is nested. Status rail, option ring/tick, interactive hover/focus/pressed, and the Promo coral tile are **component chrome applied in code at bake time**, NOT lab picks. Workflow: Ellis assigns Solid Card/Hero/Inset per card + flags which are status/selectable/promo → I bake the pick AND wire the chrome.

**How to apply:** these only control surface (bg/blur/border/shadow) — NOT radius/padding (component-level), and recipe gradients are white-only so the coral-rail "Accent" hero can't be a recipe. Hero = deeper-shadow variant of the same solid surface.

**Baked to solid so far (2026-12-04 export, master WIP — not pushed):** Hub (all 7 cards + diary), Reminders/Work-queue (file card, filter bar, search, section bar), Enquiries card, Completions (search, workspace list), To-Do (page group, completed bar, tabs + pill, add-form), Updates (day bar, file card, filter rail), Auto-emails (banner, attention, sending-today, coverage, activity) + By-sale cockpit (row, quiet). File page LIGHT-only moved too (property-hero, milestone-timeline, steps-list, steps-progress) + My-Files pipeline column/card LIGHT — dark on those kept their prior pick (scoped per-mode). `hub-your-clients` (business-owner-only) NOT in export, left on v05.

Prototype harnesses (dev-only, block in prod, over real `AppBackground` w/ light/dark toggle), committed to staging NOT pushed:
- `/dev/solid-cards` — hero (Clean + Accent) + 3 standard treatments + glass-vs-solid before/after.
- `/dev/card-system` — the full taxonomy (sticky nav): Foundations + 10 types (Hero, Section, Metric, List & feed, Interactive, Status, Nested, Selectable, Empty, Promo) + states appendix. This is the reference.
