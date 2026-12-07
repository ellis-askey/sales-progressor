---
name: reference_futureglass_design_direction
description: Provisional (NOT production-approved) typography + composition direction from the /dev/futureglass design labs
metadata: 
  node_type: memory
  type: reference
  originSessionId: 33b8f266-dc83-4eb4-9795-a8525c5aae90
---

Provisional next-gen design direction, explored in the `/dev/futureglass` labs (live on prod + staging). **Experimental — NOT approved for the production app.** Records decisions so later design labs stay consistent. See [[project_futureglass_liquid_glass_kit]].

**Typography (provisional):** retain **Geist**. Foundation = **direction E + more of B's restraint**. Proposed scale (starting points, not final): display 40/550, page-title 30/600, section 20/550, subsection 18/550, card-title 16/550, panel 15/500, body 15/430, secondary 14/400, metadata 12/400, large numerals 36/500-550 (lighter). Also: **lighter numerical weights**, **greater distinction between heading weights**, **simplify the default scale**, **improve secondary-text contrast**, **retain semantic type tokens**. The real problem in the current app is call-site drift (same role at 3-4 sizes, half-pixel sizes, inline line-heights, non-tabular inline figures), not the font.

**Composition (preferred experimental direction):** a combination of **B architectural alignment + C visual restraint & focal-point hierarchy + D professional density + E operational-first philosophy**. Founder especially likes the **semantic spacing architecture** (`space-text` 3 / `space-tight` 6 / `space-related` 11 / `space-group` 22 / `space-section` 36 / `space-card` 22 / `space-row` 13 / `space-gutter` 28, ×density) and the **boundary principle**: whitespace → hairline → surface → container, in that order of preference, and **never use two at once when one would do**.

**Agreed design principles (apply in all future labs):** NO decorative middle-dot "·" separators; NO habitual uppercase eyebrow labels; NO unnecessary nested containers (card-in-card); NO excessive badges/borders/accent colours; natural language + conventional punctuation; **whitespace and alignment are the primary grouping tool** (related elements feel related without a border); **visual prominence follows operational importance** (for a property card: stage + the one outstanding action + completion date lead — NOT the price); complete preservation of existing information and functionality across any redesign.

Code lives under `app/dev/futureglass/typography/` (TypeLab, `.tl-*`) and `app/dev/futureglass/composition/` (CompLab, `.cxlab`/`.cx-*`). Deploying the LAB to prod is authorised (founder reviews there); applying any of it to the wider production app is NOT.
