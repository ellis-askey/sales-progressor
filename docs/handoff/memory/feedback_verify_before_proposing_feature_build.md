---
name: verify-before-proposing-feature-build
description: "When an audit finding claims a whole feature is missing, grep for the underlying primitive before proposing a build. Multiple findings across the client audit turned out to be \"already built, just not wired here.\""
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 3d26f1eb-b31f-4eac-b068-ec07f34f2f56
---

**Rule:** any time an audit finding rated S1 says "no X drilldown" / "no Y feature" / "documented feature missing" / "Law 13 flag", spend 60 seconds greping for the underlying primitive across `src/**/*.{ts,tsx}` BEFORE proposing a real feature build. Real feature builds are expensive; wiring is cheap. The Cadence/Elevra audit repeatedly conflates the two.

**Why:** at least four occurrences of this pattern in the client-audit remediation arc (Bundles 16, 17, 18, 34). Most recent: TR9 (2026-07-20). Audit said no exercise-detail drilldown in ProgrammeOverview's "Whole block" — "S1 documented feature missing." Ellis pushed back ("I feel like we definitely already have this? We have drawers for it I'm sure?"). One grep for `ExerciseDetail` surfaced [[../../src/app/state/exerciseDetailHost.tsx]] — a full global host with an open-by-id API and a fully-featured sheet (video, form cues, alternates, coach notes). Every other consumer wired it up; ProgrammeOverview didn't. The "S1 feature miss" was a two-line wiring fix.

Same pattern earlier:
- Bundle 16 (Messages) — audit implied MSG7/8/13/14/15 needed a full drafts + timeout + preservation build; a good chunk was already handled by earlier bundles.
- Bundle 18 (Train) — audit listed 7 findings, 4 already closed by prior bundles' fixes elsewhere in the file (TR2, TR4, TR10, TR12).
- Bundle 20 (Dismiss guards) — audit's Q4 pattern claimed 6 sheets needed dirtyGuard; 5 already had it.

**How to apply:**

Before writing a proposal that includes "we need to build X for the client":

1. **Grep the surface name.** `grep -rn "X" src/` — is there a component / hook / provider named after the missing feature?
2. **Grep the API shape.** `grep -rn "openX\|useX\|Xsheet\|Xhost" src/` — is there an existing global mount point?
3. **Grep the data model.** Is there a type / field / service method that matches the alleged missing capability?
4. **Check nearby consumers.** If some other surface uses this feature, that's a strong signal the primitive exists; the current finding is likely wiring, not build.

If any of 1-4 hits: the fix is probably wiring. **Change the proposal.** Don't propose a full build.

If none hit after 60 seconds of looking: the finding may genuinely require a build. Proceed with the proposal, but include the grep results as evidence.

**Cost of skipping this check:** you waste a full proposal cycle re-litigating scope (like Bundle 18) or worse, you plan a whole bundle around building something that already exists (like nearly happened with TR9).

Related: [[update-audit-doc-per-bundle]] — same root cause (the audit doc drifts from code truth). This rule catches drift on the "missing feature" axis; the audit-doc rule catches drift on the "already closed" axis.
