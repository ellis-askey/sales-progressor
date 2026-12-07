---
name: cadence-sheet-defaults-flip-2026-06-15
description: Cadence Sheet primitive defaults flipped 2026-06-15 — glass + scroll-fade + accent scrollbar now apply to every drawer/modal by default. Revert path documented.
metadata: 
  node_type: memory
  type: project
  originSessionId: 87f36274-5f25-4ae4-a3fc-dd0983fe155d
---

**The fact:** On 2026-06-15 the Cadence `src/components/ui/Sheet.tsx` primitive had its `fluidGlass` default flipped from `false` → `true`, and a `.sheet-scrollbar` class (defined in `src/index.css`) was applied unconditionally to its scroll containers. That means every Sheet/Drawer in the app now ships with:

- panel bg: `bg-bg/80 backdrop-blur-md` (translucent, blurred)
- top fade overlay: 28px sticky gradient, opacity scroll-driven (invisible at rest, ramps 0→1 over the first 28px of scroll)
- scrollbar: 6px wide, cyan-accent thumb (28% rest / 55% hover / 75% drag), 14px track inset from rounded corners

Before the flip, these were opt-in (`fluidGlass={true}` on a handful of pulse insight drawers + the AccountSheet and ForgotPasswordSheet); every other Sheet used solid `bg-bgElevated`, no fade, and the global 10px scrollbar.

**Why:** The user wanted one consistent premium look across all drawers/modals after iterating on the AccountSheet + ForgotPasswordSheet to nail the glass treatment and scroll-aware fade.

**How to apply:**

- A single per-Sheet revert is `fluidGlass={false}` at the call-site — keeps the scrollbar but reverts panel to opaque + drops the fade.
- A global revert is the default itself in `Sheet.tsx`: change the destructured `fluidGlass = true` (~L120) back to `false`. The prop docblock (~L82) and the file-header doc (~L23-42) both spell out the change + revert path.
- The fade overlay's opacity is written directly to the DOM via a ref + `onScroll` handler (no React re-render per scroll event). It's gated on `fluidGlass`, so opting out via the prop also drops the fade.
- The scrollbar class is unconditional — it applies regardless of `fluidGlass` because it's a visual upgrade with no downside on the solid surface.

If anything renders worse with glass (e.g. dense pickers like DatePicker / TimePicker), the per-Sheet opt-out is the immediate fix; the file-header comment explains exactly how. Linked memories: [[card-review-rebuild-process]].
