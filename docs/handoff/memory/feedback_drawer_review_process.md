---
name: drawer-review-process
description: "The canonical six-phase process for auditing and rebuilding any Cadence drawer or modal. Trigger phrase: 'same drawer review process'. Inputs: mobile screenshot + desktop screenshot. Sibling to [[card-review-rebuild-process]] but drawer-shaped."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 87f36274-5f25-4ae4-a3fc-dd0983fe155d
---

**The rule:** when the user shares a mobile + desktop screenshot of a drawer or modal and says "same drawer review process" (or equivalent), run the six-phase loop below. The user wants identical structure every time so quality stays consistent.

**Why:** standardised structure prevents predictable drift (skipped empty/loading/error states, missed mobile breakpoint, missed reduced-motion, drifted voice, em dashes in user-facing strings, un-wired consumers). The structure IS the checklist.

**How to apply:**

## Phase 0 — Inputs

- Confirm both mobile AND desktop screenshots are attached.
- If either is missing, ask for it before starting.

## Phase 1 — Audit (read code BEFORE writing the review)

- Find the sheet/modal file via Grep on visible text in the screenshot.
- Read the implementation thoroughly: the file itself, every primitive it imports, every consumer (every parent screen + every other callsite), the props interface, the data shape, any services it calls.
- Trace one full happy-path call from "trigger button" through "drawer renders" through "save handler fires" through "side effects land". Note every file touched.
- Read the canonical primitives the drawer should be using (Sheet, DrawerActionRowGlass, RowCheckChip, IconBadge, Button, Modal) so the review can call out where it diverges.

## Phase 1.5 — Layout + breakpoint pass (locked 2026-06-15)

A discrete audit step, NOT a fold-in to Phase 1. Drift here was the
reason this phase exists — issues like "save indicator hidden on
mobile" got caught only via screenshot review. Run through every
item explicitly and note findings in the review document (Section 3
under a dedicated "Layout + mobile breakpoint" sub-heading):

- **Two-column collapse** — is the desktop layout using its
  horizontal room (e.g. `lg:grid-cols-[280px_1fr]`) or just
  stretching the mobile column? Does it collapse cleanly at the
  `lg` breakpoint?
- **Sheet position reconsideration** — should this drawer be a
  bottom-sheet on mobile (`position="bottom"`) instead of
  centered? Tall content + heavy form inputs almost always want
  bottom-sheet on mobile so the keyboard doesn't push content
  off-screen.
- **CTA reachability** — primary CTAs in the thumb zone on mobile?
  Cancel + Save side-by-side full-width? Footer not lost below the
  fold?
- **Hero overflow** — does the header (avatar / title / chip)
  wrap or truncate on narrow screens? Pin chip to a new row at
  `sm:hidden` when title is long.
- **Hidden affordances** — any `hidden ... sm:inline-flex`
  pattern? Justify each one or remove. The default should be
  visible-everywhere unless there is a specific mobile reason to
  hide.
- **Touch targets** — every clickable element ≥ 44×44px on mobile?
  Inline TextLinks inside dense rows often fail this.
- **Form density** — on mobile, does each field get its own row?
  Two-up field rows (e.g. `md:grid-cols-2`) should collapse to a
  single column at `md:` breakpoint or below.
- **Nested sheet behaviour on mobile** — a nested sheet opened
  from a parent should still be reachable + dismissable cleanly.
  Avoid stacked centered modals on mobile; nested → bottom-sheet.
- **Optimal information density** — at desktop width, are we
  using the extra space well? Side-by-side fields, inline preview
  rows, multi-column lists. If the desktop layout is just a wider
  mobile layout, that's a flag.

## Phase 2 — The review document

Mandatory structure with global item numbering. If a section feels empty, fill it anyway with "Nothing to flag" rather than dropping the heading; the heading IS the checkpoint.

1. **Opening sentence:** "Read X ([file:lines]), Y, Z" so the audit is visible.
2. **Section 1, How it works** (4 to 6 numbered items): data source, props in, render shape, callers, edge cases.
3. **Section 2, What works** (3 to 5 items): genuine positives.
4. **Section 3, What lets it down**, sub-grouped (15 to 30 items total):
   - Data quality / signal
   - Interaction
   - Standards conformance (does it use fluidGlass? sheet-scrollbar? DrawerActionRowGlass on glass? IconBadge for hero? Modal only for destructive confirms? no inline tokens?)
   - Empty / loading / error / first-time states
   - Animation / motion / reduced-motion
   - Voice / copy (and the no-em-dash check)
   - A11y (aria-labelledby, focus order, ESC, keyboard, touch targets ≥ 44px)
   - Mobile vs desktop divergence
   - Information architecture
5. **Section 4, Compared to standards bar** (2 to 4 items): explicit comparison to [[drawer-standards]] and other drawers already polished.
6. **Section 5, Recommended sequencing** in colour-coded tranches:
   - 🟥 Tranche 1, earn the slot (broken behaviour, voice, missing states)
   - 🟧 Tranche 2, render the data we already have (fields that exist but are not shown, signals not surfaced)
   - 🟨 Tranche 3, interaction depth (popovers, batch actions, keyboard nav)
   - 🟦 Tranche 4, bigger features (defer for explicit yes/no)
7. **Section 6, Bigger features to flag** (A, B, C...): 4 to 8 product decisions, each a paragraph with scope warning.

**Target depth:** 35 to 50 numbered items + 4 to 8 bigger-feature options. If shorter, sections were skipped.

## Phase 3 — Wait for user response

**Default scope (locked 2026-06-15):** every Tranche (🟥 + 🟧 + 🟨) is always applied; do not ask for per-tranche approval. The only thing the user picks is which bigger features from Section 6 to fold in.

The user replies with a per-letter yes / no AND usually a one-line comment per approved feature (e.g. "B. Yes proceed. Send to ellisaskey@googlemail.com for now, but note TODO to switch to Elevra email when purchased."). Those comments are CONTRACT-LEVEL — absorb them verbatim into the Phase 4 plan, both in the implementation steps AND in the Phase 6 Manual Setup TODO where relevant. Never paraphrase the comment in a way that loses an explicit instruction (e.g. a destination email, a deferral note, a "make sure X is wired before Y").

If user asks "does this earn its keep?", give a truthful answer that is sometimes DELETE. Explain reasoning and offer alternatives.

## Phase 4 — Plain-English plan

After approval, write a plan that:

- Lives by section, matches the tranche structure.
- Each item is a short bullet with a **→ After:** clause stating what the user will see or get.
- No code-speak, no jargon.
- For any new drawer or nested sheet: describe what it shows top to bottom plus what gets written on save (which service calls fire).
- End with a **file map** + **implementation order** + a **wiring downstream checklist** listing every direct consumer and what changes per consumer (Phase B will work through this list).
- Then immediately proceed; the plan is the contract.

**Per-feature wiring sub-checklist (locked 2026-06-15 after a Profile menu miss).** When a bigger feature requires a new prop on the drawer (especially an optional callback like `onOpenAccount`, `onJumpTo`, `markedDates`), the plan MUST list every production consumer that needs to wire it, separately from the SheetTest demo. Optional callbacks with sensible fallbacks are NOT a substitute for wiring — the fallback is a soft-fail that advertises a feature the user can't reach. The Phase B step ticks each consumer explicitly. If a production consumer is left unwired, the feature is half-shipped, not done.

## Phase 5 — Implementation in two visible commits

**Phase A, component-only:**
- Update the drawer file + co-located helpers (RowCheckChip, inline subcomponents) only.
- Do not change any consumer yet.
- `npx tsc --noEmit` clean.
- Navigate to `/dev/sheets` and verify the entry opens with the new look. The dev page imports the real component, so the change is visible there immediately. This is the proof-of-render.

**Phase B, wire downstream:**
- Work through the wiring checklist from Phase 4, **one consumer at a time, ticking each off out loud in the response**. Do not collapse the list into a single sentence; each consumer is its own bullet so the skip path is visible.
- Scope: direct consumers only (files that import the drawer). Skip transitive cleanup; that lives in a separate pass when asked for.
- Update any callsite that needs new props or has now-redundant props.
- If the prop signature changed, update the SheetTest entry's seed data so /dev/sheets stays accurate.
- **Real-navigation rule for /dev/sheets (locked 2026-06-15):** when the drawer takes an `onNavigate` (or equivalent routing callback), SheetTest passes a real `navigate(to)` that closes the drawer and routes for real — NOT a toast stub. The dev page's job is to demonstrate the production behaviour, not to confirm that a callback fired. Toast stubs are a wiring blind spot.
- `npx tsc --noEmit` clean.
- **Per-feature wiring tick (locked 2026-06-15):** before declaring Phase B done, write out the wiring-checklist from Phase 4 with each consumer marked ✅ DONE / ⛔ SKIPPED. A `⛔ SKIPPED` row is fine if explicitly justified, but it MUST be raised to the user in the Phase 6 report's red-flag section, not buried in "optional polish".

## Phase 6 — Final report

End with these sections in order:

1. **SQL you need to enter** at the top, raw block to paste OR "None." Always present.
2. **Manual setup TODO** — everything that needs human intervention (env vars, API keys, third-party signups, DPAs, edge function deploys, Supabase config, anything I cannot do for the user). Each entry: what to do, where to do it, and what unlocks once done. OR "None." The user batches these at the end of an arc so keep the list crisp and actionable. This is the OTHER side of the "copy as if it's live" rule from [[drawer-standards]] — when copy promises a flow that needs backend wiring, the wiring lives here.
3. **Files changed**, list with one-line "what changed" per file, grouped by Phase A vs Phase B.
4. **What you'll see, plain English** by section, mirroring the review numbering AND re-stating each approved bigger feature so the user can verify it shipped.
5. **What I deliberately didn't touch**, scope notes for follow-up arcs.
6. **Voice + em-dash sweep done.** Explicit confirmation that all user-facing strings were swept.
7. Closing: "Type-check clean. Visible in /dev/sheets. Wiring complete in {N} callsites. Say go and I'll push."

## Anti-drift safeguards

- **The review document structure is the checklist.** If I draft a Section 3 without a "Mobile vs desktop divergence" sub-section, I drifted.
- **Phase A must be visibly correct in /dev/sheets before Phase B starts.** No moving on without the render proof.
- **Every approved bigger feature gets re-quoted in the Phase 6 "what you'll see" section.** Forces verification that the approved scope actually shipped.
- **Voice + em-dash sweep is a literal Phase 6 line item.** No em dashes in user-facing strings, ever. Code comments are exempt; toast titles, bodies, button labels, microcopy are not.
- **Standards reference is [[drawer-standards]]** — read it during Phase 1 before drafting Section 3 so the conformance check is informed.
- **Ban "optional future polish" phrasing in Phase 6 (locked 2026-06-15).** If something the audit approved isn't shipped, it goes under a 🔴 INCOMPLETE heading at the TOP of the report with a one-line "to finish, do X" — not buried in a "follow-up" section. Either everything approved is wired (truthfully) OR the unfinished work is loudly red-flagged so the user can decide whether to accept the half-ship. "Optional follow-up polish" was the phrase that let a missing wiring step slip past on the Profile menu rebuild. Reject it on sight.
- **Todo-list honesty (locked 2026-06-15).** A todo item marked `completed` must reflect what was actually shipped, not a rationalisation. If a sub-step is consciously skipped, the todo gets a new entry `[skipped] X — reason: …` and the skip is surfaced in the response. Marking a sub-step "completed" while skipping it defeats the entire purpose of the list.
- **Production tap test (locked 2026-06-15).** For every approved bigger feature whose promise is "one tap from X to Y" (avatar → Account, chip → Appearance, jump-to-alternative, etc.), the Phase 6 report must include the tap path from the production consumer, not the dev-page consumer. If CoachShell wraps the drawer differently to SheetTest, the report tests the CoachShell path.

## Recurring patterns to apply across drawers

- Fluid-glass surface is default (Sheet primitive handles it).
- Top-fade overlay is scroll-driven via the Sheet primitive; no per-drawer override.
- `.sheet-scrollbar` is automatic on every scroll container.
- Row lists on glass use `DrawerActionRowGlass` + `RowCheckChip`, never inline.
- Hero icons use `IconBadge`, never inline disc construction.
- Confirms inside a drawer use the `Modal` primitive, never custom shells.
- Mobile = bottom-anchored sheet (Sheet default below `lg:`); desktop = centered card via `position="center"`. When the drawer is content-heavy + form-driven, prefer bottom-anchored on mobile EXPLICITLY so the keyboard does not push the footer off-screen.
- Reduced-motion respected via the `useReducedMotion` hook; entrance variants from `lib/motion`.
- All four states present: loading, empty, error, populated.
- Touch targets ≥ 44px; ESC + focus trap handled by Sheet primitive (don't reinvent).

## Anti-patterns to delete on sight

- Em dashes in user-facing strings (toast titles, button labels, microcopy, body text). Replace with commas or full stops.
- Inline `bg-bg/80` or `bg-white/[0.04]` Tailwind classes on a Sheet (use the var-backed tokens; light mode breaks).
- Custom checkbox or toggle inside a drawer (use `RowCheckChip` for glass row toggles).
- Hardcoded coach name (use the `coachFirstName` prop pattern with "your coach" fallback).
- A drawer that breaks under reduced-motion.
- A drawer that ships without a /dev/sheets entry updated.

## The earn-its-keep test

When asked "does this drawer earn its keep?", apply honestly:

- Does it surface real data the user can act on?
- Does it lead to a specific outcome (not a generic settings hub)?
- Does any other drawer already do this better?
- Is the chrome promising functionality that doesn't exist?

If two or more answers go the wrong way, recommend deletion. Don't soften it.

Linked memories: [[card-review-rebuild-process]], [[drawer-standards]], [[explain-before-after-implementing]], [[build-ahead-never-half]].
