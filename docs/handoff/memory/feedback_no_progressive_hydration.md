---
name: no-progressive-hydration
description: "Don't ship staggered progressive hydration on Cadence/Elevra screens. Gated all-or-nothing loads with a clean fade-up cascade beat 100ms saved on TTI."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 3d26f1eb-b31f-4eac-b068-ec07f34f2f56
---

**Rule:** on Cadence/Elevra screens (client home, coach home, etc.), do NOT ship progressive hydration where the shell renders immediately and cards fill in as each slice resolves. Wait for the full data set, then reveal the cards together via the existing Framer Motion cascade (`cardEnter` / `cardEnterPlus` / `screenEnter` — fade up + in).

**Why:** Bundle 17 (2026-07-19, Today screen) tried it. Every card mounted with default empty state, then flashed to real content as its slice landed. The flicker read as buggy — checked "0 meals today" chip re-labelling to "3 meals", empty pulse card popping to a real score, etc. Ellis: "yes it took 0.1 seconds longer but it didn't have the flashes of things coming in — that's rubbish in my opinion." Reverted the same session.

The 100ms saved on time-to-interactive is not worth losing the felt smoothness of the gated fade-up-and-in entrance. Cascade animation IS the perceived-performance win — it visibly says "the page arrived together."

**How to apply:**
- Gated loading: wait for `useAsyncData` to flip to `ready` before rendering cards. `<ContentPulse />` covers the wait.
- Cascade in: use existing `cardEnter` / `cardEnterPlus` Framer variants under `staggerChildren`. Don't re-invent card animation per-screen.
- Load path perf is still a valid target — parallelise sequential fetches, add per-call timeouts against genuine hangs, drop redundant awaits. But the RESULT still lands together.
- Exception: an individual card that's genuinely expensive AND non-blocking (e.g., an AI-generated insight banner behind its own request) can render its own inline skeleton and swap in later. That's card-scoped autonomy, not screen-wide staged hydration.

Related: [[proposals-plain-english-ux]] (the Bundle 17 proposal that led to this — I sold the staged-load as a feature; user felt the flicker before I did).
