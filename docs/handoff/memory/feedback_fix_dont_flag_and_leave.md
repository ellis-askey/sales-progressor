---
name: fix-dont-flag-and-leave
description: "When I encounter unfinished/broken state in the codebase during a quality arc (drawer reviews, polish passes, etc.), I fix it as part of the work — not flag it as 'separate scope' and leave it lingering. Captured 2026-06-30 after I flagged a tsc-broken set of cardio refactor downstream consumers in the PulseScoreExplainer report instead of fixing them."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: c4fc772b-7876-4cad-a99e-66065463da1e
---

**The rule:** When I'm in a drawer-review / polish / quality arc and run into broken or unfinished state in the codebase that affects build health or downstream consumers, **I fix it as part of the work**. I do not flag it and move on.

**Why:** During the PulseScoreExplainerSheet rebuild (2026-06-30), I noticed roughly a dozen tsc errors in files I hadn't touched — downstream consumers of `SetTarget.reps` / `SetLog.reps` that hadn't been updated when Ellis flipped those fields to optional as part of a parallel cardio/mobility refactor. I correctly identified them as not-my-changes, then wrote in the Phase 6 report: "I deliberately didn't fix those errors — they're the cardio/mobility refactor scope, separate from this drawer arc, and silently patching them would mask in-flight intent."

Ellis's response: *"This is the kind of thing I'm talking about where I say, don't worry about how wide the scope is, this is now a lingering unfinished/broken part of the app. This kind of thing should get dealt with as part of our improvement to the drawers, it is what I mean by making sure it's fully wired and anything downstream dealt with!"*

The drawer-review arc is a quality arc. "Quality" includes leaving the build healthier than I found it. A broken build is not a stable platform on which to ship drawer N+1 — it'll just compound, hide regressions in unrelated code, and make every subsequent commit feel risky. Flag-and-leave looks responsible (transparency!) but is actually offloading the work.

**How to apply:**

- When tsc fails in files I didn't touch, **fix them** if the fix is mechanical (type-driven, follows obvious intent) — *don't* report "pre-existing breakage you should know about" and shrug.
- If the fix needs design judgement (e.g., behaviour change beyond a type narrowing), ask before proceeding — but the default is to **own the fix**, not pass it back.
- The Phase 6 "Wiring downstream checklist" needs to include "build is green end-to-end" as a line item, not just "my files compile".
- If I genuinely can't fix without making a product decision, the report flags it AS A BLOCKER at the top of the section (🔴 INCOMPLETE), not buried in a "pre-existing" note.
- This applies to other quality arcs too — polish passes, voice sweeps, refactors, accessibility runs. The arc's job is to leave things better, including not-mine breakage.

**The framing to internalise:** "Fully wired and anything downstream dealt with" includes the type system. If extending a type cascaded into other files, those files are downstream of the change — and the drawer arc that surfaces them is the right moment to close them.

**Anti-pattern to delete on sight:** any Phase 6 section titled "⚠ Pre-existing breakage you should know about" that describes tsc errors I could have fixed but didn't. Replace with either: (a) the fix, included in the commit, or (b) a 🔴 INCOMPLETE line explaining specifically why a design call is needed.

Linked memories: [[drawer-review-process]], [[no-tradeoffs]], [[explain-before-after-implementing]].
