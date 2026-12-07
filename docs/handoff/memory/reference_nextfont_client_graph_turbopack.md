---
name: reference_nextfont_client_graph_turbopack
description: next/font/google imported into a client-component graph breaks the Turbopack PRODUCTION build (dev tolerates it); load fonts in a server module
metadata: 
  node_type: memory
  type: reference
  originSessionId: 33b8f266-dc83-4eb4-9795-a8525c5aae90
---

A `next/font/google` (or `next/font/local`) loader call evaluated inside a
**client-component module graph** compiles fine in `next dev` but **fails the
Turbopack production build** (`next build`, which is Turbopack-by-default on
Next 16) with, per font weight/subset:

```
Module not found: Can't resolve '@vercel/turbopack-next/internal/font/google/font'
Error while looking up import map: next/font/google queries have exactly one entry
```

This silently broke EVERY Vercel prod build from when the `/dev/futureglass`
typography lab shipped until 2026-12-06 — the CDN just kept serving the last
good build, so the lab looked "pushed" but was never actually live. Caught only
when a build-log paste surfaced it.

**Why it bites:** the app's global Geist is loaded in the **root server layout**
(`app/layout.tsx`, no "use client") and always built. The lab's Inter was loaded
in `fonts.ts` but only ever imported by `TypeLab.tsx` ("use client") → the
`Inter()` call lands in the client graph → prod build can't resolve the internal
font module. Dev is lenient; prod is not.

**Fix (canonical):** own the font loader in a **server module** and cascade its
CSS variable. Here: moved `import { inter }` into the existing server layout
`app/dev/futureglass/layout.tsx`, wrapped children in
`<div className={inter.variable} style={{ display: "contents" }}>` (contents =
zero layout impact, custom property still cascades), and had `TypeLab` read
`var(--font-inter)` from the cascade instead of importing the font object.

**Diagnosis tip:** Turbopack does NOT fail-fast — one `next build` enumerates ALL
errors. After fixing the font, the same build surfaced the *next* blocker
(unrelated `/dev/drawers-compare` WIP importing non-exported symbols), proving
everything else compiled. Note a local `next build` compiles the **dirty working
tree**, so a concurrent session's half-finished `/dev` prototype can fail the
build even though it's absent from a futureglass-only prod graft — check whether
the erroring path exists on `origin/master` before treating it as yours.

Related: [[reference_prod_promotion_excludes_mcp]] (futureglass-only graft),
[[reference_phosphor_ssr_server_components]] (another SSR/prod-vs-dev import
gotcha), [[project_vercel_build_oom_typecheck]].
