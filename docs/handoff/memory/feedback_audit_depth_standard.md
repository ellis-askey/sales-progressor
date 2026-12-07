---
name: feedback-audit-depth-standard
description: Drawer/screen audit tranches need implementation-level depth — each tranche breaks into 5-6 sub-parts, each sub-part is itself detailed (props, tokens, aria, edge cases). Second pushback landed 2026-07-03.
metadata: 
  node_type: memory
  type: feedback
  originSessionId: c4fc772b-7876-4cad-a99e-66065463da1e
---

For any [[drawer-review-process]] Phase 2 plan, each in-depth tranche must be written at implementation-level depth — the same detail as if briefing a fresh contributor about to write the code.

**Every tranche has 5-6 named sub-parts** (1a / 1b / 1c / 1d / 1e / 1f). One tranche with only 3 sub-parts is under-scoped or too shallow. If a concern only has 3 sub-parts, either merge with another tranche or expand each sub-part more deeply.

**Every sub-part carries all of:**
- **What triggers it** — the prop shape, data path, precondition
- **Specific rendering** — visual composition down to token names (`bg-[var(--c-glass-row-border)]`), layout classes, breakpoint behaviour
- **Interactions** — aria-*, keyboard, focus-visible, motion vs reduced-motion
- **Edge cases** — silent-when, fallbacks, defensive paths, zero-state, error-state
- **Where it plugs in** — into the existing structure, imports needed, primitive re-use
- **Prop-shape changes** — new optional props, defaults, silent-when-absent behaviour

**Additional features** get their own numbered/lettered list (8-10 real value-adds per drawer for coach-drawer bar). Hygiene (voice fix, focus rings, registry flip, curly apostrophes, drop-unused-import) is **not** counted as an additional feature.

**Why:** two pushbacks now:
- **First on 2026-07-03** during PrDetail audit: I compressed each tranche into one paragraph — the user pushed back with "not sure if you've summarised them here and it is the same depth, or if they're shallow."
- **Second on 2026-07-03** during GoalHistory audit: I wrote 3 sub-parts per tranche at moderate depth. User pushed back with "Our 3 tranches were like 10 points each before." Meaning the *count* of concerns hit per tranche matters — 3 sub-parts isn't enough; 5-6 with proper implementation notes is the bar.

The tranche that landed cleanly on the second attempt had:
- Tranche 1: 6 sub-parts (title dup, empty scaffold, attribution tint, row polish, motion baseline, sheet detent) — each with implementation notes
- Tranche 2: 6 sub-parts (inline diff, filter chips, count summary, search, memory hint, filter interaction) — same depth
- Tranche 3: 5 sub-parts (extended date formatter, sticky footer, pagination, row keys, focus visibility) — same depth

**How to apply:** before presenting any drawer/screen Phase 2, count sub-parts per tranche. If < 5, expand. Each sub-part gets multi-line implementation notes covering the six checklist items above. Related: [[drawer-review-process]], [[card-review-process]].
