---
name: reference_phosphor_ssr_server_components
description: "Server components must import phosphor icons from /dist/ssr, else the Turbopack prod build crashes with \"createContext is not a function\""
metadata: 
  node_type: memory
  type: reference
  originSessionId: 3ee71f90-586f-42a8-8b28-418d2398271b
---

In a **server component** (no `"use client"`), import phosphor icons from **`@phosphor-icons/react/dist/ssr`**, never the bare `@phosphor-icons/react`. The bare (client) entry calls `React.createContext` at module load; in the RSC/server graph `createContext` doesn't exist, so the **production `next build` (turbopack) crashes at "Collecting page data"** with `TypeError: (0, x.createContext) is not a function — Failed to collect configuration for /<route>`. It's NOT a `"use client"`-placement problem and no directive move fixes it (that was a multi-hour red herring once — caused by `ActiveFilterBanner` on `/agent/transactions`; fixed in `f469732b`, 2026-11-24). `export type { ... } from "@phosphor-icons/react"` is fine (type-only, erased at runtime).

Debugging gotchas that wasted hours here:
- **Turbopack caches `.next`**, and the dev server on :3001 locks/writes it — concurrent prod builds reuse stale chunks and give contradictory pass/fail. Build to an isolated dir: added `distDir: process.env.NEXT_BUILD_DIR || ".next"` to next.config, then `NEXT_BUILD_DIR=.next-verify node node_modules/next/dist/bin/next build --turbopack`. Tear the distDir line out before committing.
- A clean `tsc --noEmit` does NOT catch this — it's a runtime module-eval error, only `next build`'s page-data collection surfaces it. See [[feedback_verify_before_proposing_feature_build]].
- Prod build needs `ADMIN_TOTP_ENCRYPTION_KEY` + `ADMIN_AUDIT_HMAC_KEY` (64 hex chars) or it dies early on `/api/command/*`; stub them for local verification.
- Local `npx tsc`/`npx prisma` resolve the wrong binary; call `node node_modules/typescript/bin/tsc` / `node node_modules/prisma/build/index.js` directly.
