---
name: project_react_19_upgrade
description: "React 18.3.1 -> 19.3.1 upgrade; done on branch react-19-upgrade, tsc+dev-render verified, NOT merged/pushed"
metadata: 
  node_type: memory
  type: project
  originSessionId: 33b8f266-dc83-4eb4-9795-a8525c5aae90
---

Upgraded the app from **React 18.3.1 to React 19.3.1** (react, react-dom, @types/react, @types/react-dom all -> 19). Done 2026-12-05 on branch **`react-19-upgrade`** (off `staging` HEAD, which includes [[project_futureglass_liquid_glass_kit]]). Committed as **f5efb188**. NOT merged to staging, NOT pushed, no production build yet.

Motivation: make React-19 libraries (the Liquid Glass kit) work natively, dropping the `--legacy-peer-deps` hack. With react@19 the `@ui-sdk` `>=19` peer is satisfied, so install is now clean.

**Dependency audit first (cleared it):** scanned every installed dep's React peer range — ALL 28 React-rendering libs already support 19 (every Radix primitive, Stripe, framer-motion/motion, next-auth, recharts, phosphor, lucide, dnd-kit, lottie, speed-insights, next 16). Zero real blockers (the only "no" was react-dom@18 itself, which you upgrade together). Audit script: scratchpad `react19-audit.cjs` (reads each node_modules/*/package.json peerDependencies.react via semver.satisfies).

**The whole upgrade was ONE root cause:** React 19's `@types/react` makes `useRef<T>(null)` return `RefObject<T | null>` instead of `RefObject<T>`. That produced exactly **36 tsc errors**, all "RefObject<T | null> not assignable to RefObject<T>". Fixed at the **receivers** (not call sites) by widening ref params/props/return types to `RefObject<T | null>` — type-only, runtime-identical, backward-compatible (the fns already guard with `?.`). No `!`/`as` hacks, no codemods (Law 16). 14 files: components/liquid/ui/{primitives,controls,overlays}.tsx (useAnchored/usePopover/useEscClose), lib/agent/use-reveal-stagger.ts (return), lib/transaction/people-open-intent.ts (usePeopleOpenIntent ref param), components/agent/ReviewsSection.tsx (anchorRef prop), components/transaction/HeroPhotoUpload.tsx (inputRef), components/transaction/demo-tour/DemoTourController.tsx (cardRef), components/transactions-v2/form/ContactsRow.tsx (scrollRef), and 5 /dev local copies (hub-glass-v3, hub-slice, library/{controls,overlays,lib}). **Pattern for future React-19-ref errors: widen the receiver to `RefObject<T | null>`.**

Also verified NO other React-19 breakers in our code: 0 findDOMNode, 0 legacy ReactDOM.render, 0 string refs, 0 defaultProps-on-fn, 0 propTypes, 0 legacy contextTypes. 6 class components (fine in 19), 38 forwardRef (fine).

**Verified:** `tsc --noEmit` clean (0 errors whole project); fresh dev server (had to kill the stale :3001 process PID — Next 16 allows only one dev server per dir, and the old process was running React-18-in-memory against React-19 node_modules) renders /, /login, /agent/hub (auth redirect), /dev/futureglass all 200 with no Turbopack/React runtime errors. **NOT done:** production `next build` (note: `npm run build` runs scripts/vercel-db-deploy.mjs first — use `npx next build` to avoid the DB step; and it writes to `.next`, conflicting with a running dev server), full browser click-through.
