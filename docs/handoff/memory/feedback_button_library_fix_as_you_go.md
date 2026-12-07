---
name: button-library-fix-as-you-go
description: "Canonical numbered button library at /dev/button-library; Ellis fixes wrong buttons as-you-go by number, no big sweep"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 9354e7ab-9271-4c10-89ae-6d09eb3800a2
---

Ellis ran a button-consistency effort but chose NOT to do a comprehensive sweep (too risky — context-dependent buttons get mis-swept). Instead: a canonical numbered **button library** lives at `/dev/button-library`. When he hits a wrong button in the app he says "make this #3" and it becomes that canonical. New canonicals append as **#N** — numbers are stable and never renumbered (the number IS the contract).

**The library (stable numbers):** 1 Primary (gloss), 2 Secondary, 3 Ghost, 4 Neutral/Cancel, 5 Danger, 6 Ghost-bordered (these 6 = core), 7 Coral outline, 8 Link, 9 Icon button, 10 Segment pill, 11 Split primary, 12 Switch, 13 Segmented control, 14 Option card. Each maps to a real `.agent-btn-*` class / `<Button>` variant / documented pattern.

**Why:** a flat before/after ledger can't show the surrounding screen, so secondary/ghost/cancel choices are only "right" in context. Fix-as-you-go lets Ellis judge each in place.

**How to apply:**
- **HARD RULE — treatment only.** A button migration changes fill/gloss/shadow/border/colour ONLY. NEVER change width, height, padding, or corner radius. Nothing gets resized.
- Route inline one-offs through `<Button>` / `.agent-btn-color-primary` (Tailwind-proof twin), or point a bespoke CSS class at the `--agent-btn-*` tokens. **Never paste the gloss inline** — that's how the drift started.
- One surface per commit so any single spot is a one-line veto.
- The canonical primary = solid gloss (vertical gradient + inner top highlight + 2px underledge), token-driven and customised by the [[project_portal_preview_feature]]-adjacent App Colour Studio. Shipped to staging 2026-10-17 (commit eed007e1): `.agent-btn-primary` / `.agent-btn-color-primary` / `.account-btn-primary` now gloss.
- `/dev/buttons` = the migration ledger (the record of what maps where); `/dev/button-library` = the living reference. Don't confuse them.

Deferred/parked (NOT to sweep): splits, option cards, toggles/segmented, icon buttons, links beyond obvious, and the internal TSP dashboard (its own blue/slate system). Secondary/ghost/cancel one-offs are a later per-screen pass WITH Ellis. His logged preference: a bare slate-text cancel keeps its text colour.
