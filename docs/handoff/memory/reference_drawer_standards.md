---
name: drawer-standards
description: "Canonical primitives, tokens, voice, motion, and a11y rules every Cadence drawer/modal must conform to. Loaded by [[drawer-review-process]] during Phase 1 so the Section 3 standards-conformance audit is informed."
metadata: 
  node_type: memory
  type: reference
  originSessionId: 87f36274-5f25-4ae4-a3fc-dd0983fe155d
---

**Where these standards came from:** iterated across the Sheet primitive default-flip (2026-06-15), the DrawerActionRowGlass + RowCheckChip rollout, the light-mode token swap, and the AccountSheet / ForgotPasswordSheet / PrePermissionSheet polish arc. They are now the bar every drawer is held to.

## Primitives (use these, do not reinvent)

- **`Sheet`** at `src/components/ui/Sheet.tsx`. Default `fluidGlass={true}`. Handles backdrop, focus trap, ESC, scroll-locking, top-fade overlay, sheet-scrollbar. Position `"bottom"` (mobile sheet) or `"center"` (centered card on `lg:+`, bottom on mobile). Detents `"content"` / `"medium"` / `"full"`.
- **`Modal`** at `src/components/ui/Modal.tsx`. Destructive confirms only (Archive, Delete, End, Cancel session). Never use as a general dialog shell; that is what `Sheet` is for.
- **`DrawerActionRowGlass` + `RowCheckChip`** at `src/components/ui/DrawerActionRowGlass.tsx`. The canonical glass-row pattern (icon badge + title + subtitle + trailing slot). Replaces `DrawerActionRow` when the parent is a fluidGlass Sheet.
- **`DrawerActionRow`** at `src/components/ui/DrawerActionRow.tsx`. Same pattern but for opaque-bg drawers. Still valid; just not the glass surface.
- **`IconBadge`** at `src/components/ui/IconBadge.tsx`. Hero icons in drawer headers AND the icon column of any DrawerActionRow variant. Never inline a coloured disc.
- **`Button`** at `src/components/ui/Button.tsx`. Variants: `primary` (gradient), `secondary` (outline), `ghost` (text), `pill`. Never construct a button from raw classes.
- **`FilterChip`** at `src/components/ui/FilterChip.tsx`. Any tone-aware filter chip.
- **`TextLink`** at `src/components/ui/TextLink.tsx`. Inline text links.
- **`Toast`** via `useToasts()`. Success and error feedback after async actions.

## Tokens (theme-swapped via `[data-theme='light']`)

Defined in `src/index.css`. Use the CSS variables, never hard-code Tailwind colour classes like `bg-bg/80` or `bg-white/[0.04]` because they break in light mode.

| Token | Dark | Light |
|---|---|---|
| `--c-glass-panel-bg` | `rgba(10, 14, 23, 0.80)` | `#ffffff` |
| `--c-glass-fade-from` | `rgba(10, 14, 23, 1)` | `#ffffff` |
| `--c-glass-fade-mid` | `rgba(10, 14, 23, 0.55)` | `rgba(255, 255, 255, 0.55)` |
| `--c-glass-backdrop` | `rgba(10, 14, 23, 0.65)` | `rgba(15, 26, 46, 0.28)` |
| `--c-glass-row-bg` | `rgba(255, 255, 255, 0.04)` | `rgba(15, 26, 46, 0.03)` |
| `--c-glass-row-bg-hover` | `rgba(255, 255, 255, 0.08)` | `rgba(15, 26, 46, 0.06)` |
| `--c-glass-row-border` | `rgba(255, 255, 255, 0.08)` | `rgba(15, 26, 46, 0.08)` |
| `--c-glass-scroll-thumb` | `rgba(56, 225, 255, 0.28)` | `rgba(61, 125, 247, 0.32)` |

Surface tokens (existing, already theme-swapped): `bg-bgElevated`, `bg-bg`, `border-border`, `text-text`, `text-textMuted`, `text-textFaint`, `text-accent`, `text-lime`, `text-warn`, `text-danger`. Always prefer the named token over a literal colour.

## Voice (non-negotiable)

- **No em dashes** in any user-facing string. Use commas or full stops. The em dash is fine in code comments and review docs; it is not fine in toast titles, button labels, body copy, microcopy, error messages, or anything else the user reads.
- Warm, direct, three beats max.
- First-name lead when naming a person.
- "Your coach" / "your client" / "your" fallback when names aren't resolvable. Never "Alex" or any hardcoded name.
- No exclamation marks unless the moment is genuinely celebratory.
- No filler ("Just a quick note", "Hey there"). Lead with substance.
- **Copy as if the feature is live.** Never write copy that admits the backend is not wired (e.g. "Email-driven reset isn't live yet" or "X isn't ready"). Write the production copy as if it works. Track the missing wiring (env vars, API keys, backend hookups, edge function deploys, third-party DPA, etc.) in the Phase 6 "Manual setup TODO" list so the user can action them in one batch. The drawer should feel polished and complete; the wiring debt lives in the TODO list, not in the user-facing copy.

## Motion

- All entrance / exit motion goes through `src/lib/motion.ts` variants (`screenEnter`, `listContainer`, `listItem`, `pressable`, `springSheet`, `sheetMotion`, `backdropMotion`, etc.).
- Respect `prefers-reduced-motion` via the `useReducedMotion` Framer hook on every custom motion. The Sheet primitive already does this for its own entrance.
- No raw CSS keyframe entrances for drawer content unless wrapping in a reduced-motion guard.
- Hover and press states use `pressable` from `lib/motion` (`whileTap={pressable.whileTap}` + `transition={pressable.transition}`).
- Soft fade-and-shift exit on row dismissals: `AnimatePresence mode="popLayout"` + `motion.div` with `layout`, exit `{ opacity: 0, height: 0, scale: 0.96 }`.

## A11y

- `Sheet` handles `aria-modal`, focus trap, ESC. Pass `title` for the labelledby relationship.
- Hide visual title and rely on `aria-label` only when the visual hero already carries the title (`hideTitle` prop).
- Every interactive element keyboard-reachable.
- Touch targets ≥ 44px (use `h-11` / `h-12` minimum on tappable elements).
- `aria-hidden` on decorative icons inside labelled controls.
- Disabled controls still focusable but have `aria-disabled` semantics.
- Screen-reader-only labels via `sr-only` for any icon-only buttons.

## State coverage (must have all four)

Every drawer ships with:

- **Loading** state (skeleton via `<Skeleton />` primitive, not a spinner mid-content).
- **Empty** state (illustration via `<Illustration />` + warm copy + a primary affordance).
- **Error** state (inline message + retry, not a silent failure).
- **Populated** state (the real content).

## Layout

- Mobile is the bottom-anchored sheet (Sheet default below `lg:`). Drag-to-dismiss kept (Sheet handles).
- Desktop on `lg:+` for `position="center"` is the centered card with `max-w-md` (standard) or `max-w-3xl` (wide).
- Header: hero IconBadge LEFT of title for content-style drawers; centered hero for "moment" sheets (success, completion).
- Body: scroll container with `.sheet-scrollbar` (automatic via Sheet).
- Footer: action row, primary right-aligned on `sm:+`, full-width stacked on mobile.

## Wiring conventions

- Drawer takes `open: boolean` + `onClose: () => void` + any data props it needs + a callback for the success path (e.g. `onSaved`, `onSent`, `onLogged`).
- Drawer never owns its own visibility state; the parent owns it.
- Service calls live inside the drawer's submit handler. Success fires the success callback then `onClose()`.
- Errors caught and toasted; do not propagate.
- Optimistic UI is opt-in per drawer; default to "submit, await, success" with a `saving` state on the primary button.

## `/dev/sheets` requirements

- Every drawer has an entry in `src/app/screens/SheetTest.tsx`.
- After any prop signature change, the dev page entry is updated to pass the new prop with seed-data appropriate values.
- Wired status flag in the entry stays accurate (`wired: true` once any production parent imports it; `wired: false` only for genuine orphans).

Linked memories: [[drawer-review-process]], [[card-review-rebuild-process]].
