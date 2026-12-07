---
name: reference_app_light_look
description: "The agent app's light \"feel like our app\" look = AppBackground iridescence + frosted-glass cards, NOT the warm-cream tokens"
metadata: 
  node_type: memory
  type: reference
  originSessionId: e5cb85e0-9804-4f38-bc09-9e2ef16a95a5
---

When asked to make a standalone/public page (e.g. `/quote/[token]`) "feel like the app / the light side of the app", the defining elements are:

1. **The WebGL iridescent backdrop** — `components/decor/AppBackground.tsx` (light path = white base + cyan/lavender `Iridescence` at ~0.18 opacity). This is the pearlescent lilac/peach shimmer on every agent page. Mounted in `app/agent/layout.tsx` as `fixed inset-0 -z-10`; portable to any page (it's `"use client"`, self-contained, defaults to light when no `data-theme="dark"`). Also `import "@/app/styles/elevra.css"` for the iOS fallback.
2. **Frosted-glass cards** floating over it — translucent white (~0.55-0.60 alpha) + `backdrop-filter: blur(24px) saturate(180%)` so the shimmer reads through.

To apply: mount `<AppBackground/>`, set the page's `<main>` background to `transparent` (add a `-z-20` fallback gradient for the pre-mount/no-WebGL frame), and make cards frosted glass.

**Why:** On 2026-08-15 I "re-skinned" the survey quote page from one flat warm-cream to the app's warm-cream "sunset" tokens (`design/tokens.ts` / `themes.css`) and Ellis correctly said the style hadn't changed — because the cream colour was never the point. The warm tokens are just the theme's neutrals; the *look* is the iridescence + glass. Don't confuse the palette tokens for the visual identity. See [[project_solicitor_confirm_feature]] cluster of client-portal work.
