---
name: cadence-arbitrary-pixels
description: "Cadence's custom Tailwind scale rebinds keyword steps — always use `h-[Npx]` arbitrary values for real button sizes (32/40/44/48px). Regressed on IconButton twice."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 87f36274-5f25-4ae4-a3fc-dd0983fe155d
---

In Cadence, the custom Tailwind spacing scale ([design/tokens.ts:207](design/tokens.ts#L207)) rebinds the keyword steps: `h-7 = 32px, h-8 = 40px, h-9 = 48px, h-10 = 64px, h-11 = 80px`. This means `h-11 w-11` — which looks like "the standard 44px iconbutton" against habit — actually renders at **80px** here.

**Why:** Ellis's complaints — "the circle around the <- arrow is MASSIVE, i've changed these so many times but when you build something new you always build with them massive like this". Root cause is the primitive being written against the wrong assumption; each time it regressed the fix landed at the usage site instead of the primitive. Fixed at the primitive on 2026-07-08 in `components/ui/IconButton.tsx` by switching to arbitrary `h-[Npx]` values.

**How to apply:**
- Any Cadence UI element that needs a real 32 / 36 / 40 / 44 / 48px size must use arbitrary values: `h-[44px] w-[44px]`, not `h-11 w-11`.
- Before touching sizing on any primitive under `components/ui/`, verify against tokens.ts whether the keyword step matches the intended pixel size on the custom scale.
- Related: [[cadence-avatar-oval-clip]] — same class of regression on Avatar's wrapper span using `h-12 w-12` where the custom scale didn't define step 12.
