---
name: feedback-no-em-dashes-cadence
description: Cadence voice rule — no em dashes anywhere in user-facing copy. Already in drawer-standards but I broke it in the onboarding redesign. Sweep before commit.
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 87f36274-5f25-4ae4-a3fc-dd0983fe155d
---

No em dashes (—) anywhere in Cadence user-facing copy. Confirmed
twice now — once in the drawer-standards reference, and explicitly
flagged again on the onboarding Welcome step 2026-06-25 ("No em
dashes!").

**Why:** voice rule baked into Cadence's tone. The em dash reads as
formal / journalistic; Cadence's voice is conversational and direct.

**How to apply:**
  - Pre-commit sweep: `grep "—"` across every file touched by a
    user-facing change. Anywhere a user might read it, replace with
    a period, a comma, or restructure the sentence.
  - Applies to: button labels, placeholder text, helpers, headings,
    coach-voice templates, error messages, toasts. Not code
    comments — those can use em dashes freely.
  - Pull-quote / citation patterns: instead of `— {firstName}` use
    bare `{firstName}`, or `· {firstName}`, or distinct typography
    (smaller eyebrow).

**Common substitutions:**
  - "X — Y." → "X. Y." (period split)
  - "X — Y, Z" → "X, Y, Z" (comma chain)
  - "X — nothing scary" → "X. Nothing scary."
  - "Tag — value" → "Tag: value" (colon when labelling)

Related: [[reference-drawer-standards]] which already lists this
rule. Saving as its own memory because I missed it across a 4-tranche
onboarding redesign — needs to be a bigger flag.
