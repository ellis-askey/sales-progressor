---
name: alex-notes-loop
description: "The investigate → propose → confirm → ship process for working through Alex's product notes one at a time on the Cadence app. Maintains consistency across long sessions of small features so the discipline doesn't drift."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 2540d28c-699a-4e54-97dd-f4fafe0a800b
---

When the user (Ellis, on Cadence) is sending notes from Alex one at a time — "here's a note" → discuss → ship — follow this exact loop for every note. No shortcuts, no skipping steps, even when the answer feels obvious.

**Trigger:** User says something like "Here's note from Alex" / "next note" / quotes Alex's words verbatim and expects investigation. Sometimes preceded by "same process as before".

## The loop (per note)

1. **Investigate first.** Before recommending anything, find what exists. File paths + line numbers. Use Grep / Read directly for narrow questions, spawn one Explore agent for anything spanning 3+ files. Never recommend from training-data memory — always verify against current code.

2. **Report in three parts:**
   - **Does it exist?** — quote what's currently in the code with file:line references. Be precise about partial existence ("data exists but isn't surfaced", "the action wires but never refetches", etc).
   - **Gap or extension** — what's missing in user terms (not code terms). What a coach / client would experience as broken or absent.
   - **Recommendation** — one preferred path with the tradeoff against alternatives. Keep to 3-5 sentences; long proposals lose the thread.

3. **Wait for the user's call.** No code lands until they say proceed. If they push back ("is that really the best?", "what about X?"), revise the recommendation, don't defend the first one.

4. **Self-audit BEFORE the user pushes back.** Two checks every proposal:
   - **Same-screen duplication** (see [[no-same-screen-duplication]]) — would the new surface render the same data as something else already on the same screen? If yes, the plan must include removing the duplicate in the same change.
   - **Best, optimised UX** — would I be slightly embarrassed if the user asked "is this really the best?". If yes, the answer is already no — revise before presenting.

5. **Plan, then execute.** Once approved:
   - Lay out the plan with file paths + the exact same-screen-duplication audit.
   - Single commit unless the change genuinely spans multiple concerns.
   - `npx tsc --noEmit` clean before commit (the persistent `App.tsx` Placeholder error is pre-existing; ignore).
   - `git commit --only <paths>` per the Cadence commit sweep guard ([[cadence-commit-sweep]]).
   - `git push origin main`.

6. **Hand off** with: commit hash + short summary of what landed + what's now visible to test. Ask if ready for the next note.

## What NOT to do

- Don't default to "add a new card" without checking whether an existing surface should extend instead. The user has explicitly called this out.
- Don't propose the obvious answer when an optimised one exists. "I want your best, I shouldn't have had to ask."
- Don't ship the recommendation as soon as the user says "okay" — they want a plan first if scope is non-trivial. The pattern is: investigate → propose → (sometimes revise) → plan → confirm → ship.
- Don't skip pieces of the user's request because they feel out of scope ([[no-tradeoffs]]). If Alex's note has multiple parts ("X and Y"), the plan covers both unless the user explicitly drops Y.
- Don't drift across notes. The conventions from note 1 still apply at note 10 — header copy style, commit message shape, "what landed / what's visible" close-out shape.

## Verbal patterns that have worked

- "Investigating before recommending." — opens an investigation, signals the rhythm.
- "Does it exist? / Gap? / Recommendation." — three-section response shape.
- "Same-screen duplication audit done end-to-end for this surface: X rendered exactly once." — closes the loop on the duplication discipline.
- "Ready for the next note?" — explicit handoff.

## Cross-refs

- [[no-same-screen-duplication]] — the duplication rule applied every proposal.
- [[no-tradeoffs]] — when the user locks scope, deliver all of it.
- [[present-then-wait]] — don't pre-empt the user's pick.
- [[cadence-commit-sweep]] — `git commit --only` discipline.
- [[append-batch-footer-after-prev]] — only relevant if a note's work warrants an action-report entry.
