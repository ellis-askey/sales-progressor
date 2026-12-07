---
name: card-review-rebuild-process
description: "The canonical six-phase process for reviewing + rebuilding a Cadence Home card (Coach Home, June 2026 — refined across 10+ card rebuilds). Apply this verbatim when the user shares a screenshot and says \"same review process\" or similar."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 87f36274-5f25-4ae4-a3fc-dd0983fe155d
---

**The rule:** when the user shares a screenshot of a Home card (or any equivalent surface) and asks for a review, follow this six-phase loop. The user has explicitly confirmed this worked across 10+ Coach Home rebuilds and wants it mimicked going forward.

**Why:** the process was developed iteratively across the Coach Home rebuild arc (stat row → Needs Attention → Sessions → Quick Actions → Inbox → Coaching Insight + Tip → Check-ins → Challenges → Digest → Level Up). Each iteration was approved by the user with "this was perfect" or equivalent. The structure is load-bearing for the quality.

**How to apply:**

## Phase 1 — Audit (read code BEFORE writing the review)

- Find the component file via Grep on the visible text in the screenshot.
- Read the implementation thoroughly (call site + the component itself + data shape + helpers + any service signatures).
- Read related primitives (Sheet, Picker, Avatar, etc.) where prop signatures matter.
- For "earn its keep" candidates: check if the underlying feature actually exists (search migrations, edge functions, services).

## Phase 2 — The review document

Mandatory structure with global item numbering:

1. **Opening sentence**: "Read X ([file:lines]), Y, Z" — show evidence of the audit.
2. **Section 1 — How it works** (3-5 numbered items: data source, render, tap targets, edge cases).
3. **Section 2 — What works** (3-5 items, genuine positives).
4. **Section 3 — What lets it down** sub-sectioned by category (Data quality, Interaction, Card chrome, Empty states, Visual polish, Voice/copy, Information architecture). 15-30 items total.
5. **Section 4 — Compared to bar set elsewhere** (2-4 items linking to patterns we've already polished on Home).
6. **Section 5 — Recommended sequencing** in colour-coded tranches:
   - 🟥 Tranche 1 — earn the slot (empty states + headline fix + voice)
   - 🟧 Tranche 2 — render the data we already have (fields on the type that aren't shown)
   - 🟨 Tranche 3 — interaction depth
   - 🟦 Tranche 4 — bigger features (defer for explicit yes/no)
7. **Section 6 — Bigger features to flag** (A, B, C...). These are product decisions, not polish. List 6-10 options. Each gets a paragraph explaining what it'd be + scope warning.

Target: **40-50 numbered items + 6-10 bigger-feature options**. Match that depth — shorter feels superficial; longer becomes hard to absorb.

## Phase 3 — Wait for user response

- User picks tranches that hold.
- User says yes/no on each bigger feature (A, B, C...).
- Sometimes user says "make sure X is properly planned" — heed that specifically when planning the drawer/sheet/flow in question.
- If user asks "does this earn its keep?" — give a truthful answer that's sometimes DELETE. (Three cards were deleted via this verdict: TipOfTheDay, Digest, LevelUp.) When deleting, explain the reasoning + offer alternatives.

## Phase 4 — Plain-English plan

After approval, write a plan that:
- Lives by section (matches the review's tranche structure).
- Each item: short bullet with **→ After:** clause stating what the user will see/get.
- No code-speak, no jargon.
- For new drawers/sheets: describe what it shows top-to-bottom + what gets written on save (which service calls fire).
- End with **file map** + **implementation order**.
- Then immediately proceed — the plan IS the contract.

## Phase 5 — Implementation discipline

- Extract into dedicated files when the component grows past ~200 LOC or gains many new features.
- File naming convention: `<Subject>Card.tsx`, `<Subject>Sheet.tsx`, `<Subject>Panel.tsx`, `<subject>Templates.ts`, `<subject>Helpers.ts`.
- A Templates file holds: per-kind labels, message templates, helpers, urgency/tone classifiers, ranking, label maps.
- Type-check (`npx tsc --noEmit`) after each major step. Clean before proceeding.
- **Wrap parent-level conditional renders** so empty cards don't leave wrapper divs creating double-gap. `{cond ? (<div className="order-..."><X /></div>) : null}`.
- Three empty states on every card matching the Home pattern: no-clients → onboarding pivot; specific-empty → setup CTA; all-done → celebratory compact strip; normal → full card.

## Phase 6 — Final report

End every rebuild with these sections in order:
1. **SQL you need to enter** — at the top, with the raw block to paste OR "None." Always.
2. **Files changed** — list with one-line "what changed" per file.
3. **What you'll see — plain English** by section, mirroring the review numbering.
4. **What I deliberately didn't touch** — scope notes for follow-up arcs.
5. Closing: "Type-check clean. Ready for visual eyeball. Say go and I'll push."

## Recurring patterns to apply across cards

- **Templated messages** for any "send" action — extract to a per-feature `*Templates.ts` file. Voice: warm, direct, no em dashes, three beats max, first-name lead. Fallback "your coach" / "your client" when names aren't resolvable.
- **Batch actions** when 2+ items can be acted on the same way ("Remind all N" / "Nudge all" / "Send to all").
- **One-tap actions over multi-screen flows** wherever possible.
- **Render the data we have** — pull every meaningful field from the type into the card.
- **Real photos** via `getEffectiveAvatar` on every avatar.
- **"See all (N)"** with count in the header trailing.
- **FilterChip with tone tint** for any per-bucket tab/chip strip; auto-hide zero buckets (the AttentionPanel pattern).
- **Recency band grouping** (Today / Yesterday / Earlier) for any time-sorted list.
- **AnimatePresence with motion.div** (`layout`, `exit` opacity 0 + height 0 + scale 0.96) for any list that can dismiss/remove items.
- **Cap visible rows at 3-5** with "Show N more" expander.
- **Conditional parent wrappers** so empty cards don't leave double-gap.

## Anti-patterns to delete on sight

- Synthetic charts (`Math.sin(seed)` over the current value).
- Hardcoded literals presented as deltas ("↑2 vs last 7 days" with the 2 hardcoded).
- Eyebrow + title saying the same word twice (e.g. "DIGEST / Today's digest").
- Aspirational chrome around content that doesn't exist (TipOfTheDay / Digest / LevelUp pattern).
- Bare picker lists without search/photos/sort.
- Hardcoded "Alex" anywhere user-facing.

## The earn-its-keep test

When asked "does this card earn its keep?", apply the test honestly:
- Does it surface real data the user can act on?
- Does it lead somewhere specific (not a generic hub)?
- Does any other Home card already do this better?
- Is the chrome promising a feature that doesn't exist?

If two or more answers go the wrong way: recommend deletion. Don't soften it.

Linked memories: [[explain-before-after-implementing]], [[build-ahead-never-half]].
