---
name: use-canonical-button
description: "In Cadence / Elevra, use the canonical `<Button>` primitive from components/ui/Button.tsx for every CTA. Never roll a raw `<button className=\"bg-lime rounded-pill ...\">`"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: c4fc772b-7876-4cad-a99e-66065463da1e
---

Every CTA in Cadence / Elevra uses the canonical `<Button>` from [components/ui/Button.tsx](../../../../Downloads/cadence-build-package/cadence-build-package/src/components/ui/Button.tsx). Primary variant renders as the brand gradient with the pressable + sheen-sweep behaviour. Do NOT roll a bespoke `<button className="bg-lime rounded-pill px-4 py-2 ...">` — even when the visual "feels close", the tokens rot and it reads as flat/boring next to real primaries.

**Why:** flagged twice on the Challenges footer "Ask Alex" CTA (2026-07-10). Ellis: "you have also done it AGAIN by adding this very boring primary button rather than OUR primary button!" — same failure mode as an earlier Cadence session. The `bg-lime` flat pill has no gradient, no press behaviour, no sheen — visually distinct from every other primary in the app.

**How to apply:**
- Any CTA → `<Button variant="primary" leadingIcon="message" onClick={...}>Label</Button>`.
- Destructive → `variant="danger"`. Secondary → `variant="secondary"`. Ghost → `variant="ghost"`.
- Two sizes only: default `sm` for inline / card / footer CTAs, `xl` for drawer/modal footer saves (per Button.tsx header doc, 2026-06-16 canon).
- If a design genuinely needs a bespoke pill (rare), add it to the canonical primitives first — see Law 14 in the Sales Progressor CLAUDE.md pattern (component canonicalisation).
- Same rule for progress fills: `MiniProgressBar` with `tone="brand"` uses the brand gradient. Flat `tone="lime"` / `tone="accent"` reads as "wrong" against a brand-toned sibling — pin to `"brand"` unless the tone is genuinely status-signalling (warn / danger).
