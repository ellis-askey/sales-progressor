---
name: reference_labelinput_stacked_spacing
description: "Stacked LabelInput fields need reserved top clearance for the floating label; use FieldStack or topGap — don't hand-tune per form"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 30cf6c42-6dfd-4180-b25a-af6fcf934af6
---

The canonical `LabelInput` (floating label) lifts its label ONTO the field's top border on focus/fill, overhanging the box by ~6px. The dense `size="sm"` preset reserves **no** top padding (`topGap: 0`), so a tight gap between stacked fields lets a lower field's lifted label crowd the field above. The founder kept having to flag "needs a few extra pixels when the title is inside the border" — they asked to lock it.

**The lock (built 2026-11, during the Connections canonical pass):**
- Vertical runs of fields → wrap in `FieldStack` from [[project_tsp_design_system_programme]] (`components/ui/FieldStack.tsx`). It bakes `gap: 16` (exported as `FIELD_STACK_GAP`), which clears the sm overhang with room.
- Two-up grids of fields (can't use a vertical stack) → pass `topGap={6}` (or so) to each `LabelInput` instead. That reserves the clearance INSIDE each field's box, so the grid row stays aligned and the top field doesn't collide with whatever sits above it.

Don't re-derive the magic number per form. `md` preset already reserves 12px top pad so it doesn't crowd; the problem is specific to `sm`.
