---
name: reference_font_weight_600_ceiling
description: "The app's 600 font-weight ceiling, what's canonical, and the pre-commit guard that enforces it"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 858b185c-d340-4205-a092-cc516c843397
---

**Nothing ships above font-weight 600** (founder's standing design rule, hardened 2026-12-05). Hierarchy comes from size + colour, not bold. Addresses: street line 500/primary (coral-on-hover in a link), town/postcode 11px/secondary — use the canonical [[reference... PropertyAddress]] `components/ui/PropertyAddress.tsx` + `splitPropertyAddress()` (last-two-comma-parts). Labels/eyebrows must never out-weigh their value; the value (a cell's datum) is primary/600, its label muted/≤600.

**What makes it canonical (new UI from these is auto-correct):** `StatNumber` (600), `StatBlock` (label 500), `PanelHeader` (600), `CountBadge` (600), `LegendItem` (600), `.agent-eyebrow` (600), `.addr-street`, the role classes `.t-title/.t-label/.t-body/.t-meta`, and `globals.css` capping `.font-bold/.font-extrabold/.font-black → 600` (Tailwind utility classes ONLY).

**The gap:** the global cap can't reach HAND-WRITTEN `font-weight:` (CSS classes) or inline `fontWeight:` (JSX). `agent-system.css` is now fully swept to ≤600, but **~266 component files still carry legacy inline `fontWeight: 700+`** (unreviewed pages).

**Enforcement — pre-commit Check 6** (`scripts/hooks/pre-commit`, added 2026-12-05): scans staged ADDITIONS in css/tsx/ts for `font-weight`/`fontWeight` 650-900; **warn-only by default**, blocks under `PHASE5_ENFORCE=1`; excludes boardwalk + /dev; escape a genuine exception with a `weight-ok` comment on the line. Added-lines-only so the 266 legacy files don't block edits. Hook is NOT version-controlled — run `scripts/hooks/install.sh` after editing it or on a fresh clone. See [[feedback_button_library_fix_as_you_go]] (treatment-only, never resize).
