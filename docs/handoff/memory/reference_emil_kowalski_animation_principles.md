---
name: reference_emil_kowalski_animation_principles
description: "Emil Kowalski's web-animation/motion craft principles (from his free essays) to apply when building UI motion, especially high-craft marketing/product pages"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 338a01ee-60ea-41ad-b43f-94d2d36b9185
---

Learned from Emil Kowalski's free writing at **emilkowal.ski** (essays "Great animations", "7 practical animation tips", "You don't need animations", "The magic of clip-path", "Developing taste") and his open-source libs **Sonner** (toast) and **Vaul** (drawer), GitHub `@emilkowalski`. His paid course **animations.dev** is gated (not ingested). Apply these when the user wants polished / Apple-grade web motion.

**Timing**
- Keep UI animations **under 300ms**. 180ms feels more responsive than 400ms; dropdowns ~300ms. Fast motion improves *perceived* performance even when real time is identical.

**Easing**
- Use **ease-out** for elements entering/exiting the screen (fast start, slows at the end). Avoid the built-in CSS easing keywords; author a **custom cubic-bezier** for stronger impact. Easing + duration must match the design's overall vibe.
- Prefer **spring physics** for a natural feel ("nothing in the real world appears/disappears instantly"). Exemplar: iOS Dynamic Island.

**Specific technique rules**
- Buttons: scale down on press, `:active { scale: 0.97 }` for tactile feedback.
- Never animate **from `scale(0)`** — start at **0.9+** for a gentle, natural entrance.
- **Origin-aware** popovers/menus: set `transform-origin` from the trigger (e.g. `var(--radix-...-transform-origin)`) so they scale from their source, not center.
- **Interruptibility** is essential — animations must be reversible/interruptible mid-flight. CSS transitions do this natively; Framer Motion needs explicit support.
- Repeated tooltips: delay the first, make subsequent ones **instant** (`data-instant` → `transition-duration: 0ms`).
- **Blur to mask imperfections**: `filter: blur(2px)` + a crossfade smooths state transitions when nothing else works.
- `clip-path` is underused for creative reveals.

**Restraint (the most-skipped rule)**
- Animate only to **enrich information or signal a state change**. Don't animate keyboard-initiated or many-times-a-day actions — repetition makes them feel slow. "You don't need animations." Raycast's *lack* of enter animations is praised.

**Performance**
- Animate **only `transform` and `opacity`** (composite step only). Avoid animating margin/padding/width/height (trigger layout + paint + composite). Under a busy main thread, **CSS/WAAPI outperform** rAF-based libs (Framer Motion); reach for CSS/hardware-accelerated animation there. `will-change` sparingly.

**Accessibility**
- Respect `prefers-reduced-motion` — substitute/simplify; motion can make people feel sick or distracted.

**Exemplars he rates:** Dynamic Island, Sonner (elegant `ease`, slightly slower), Vaul / Family drawer (opacity + height in harmony), Raycast (restraint). Refine by trial-and-error; review with fresh eyes later ("developing taste").
