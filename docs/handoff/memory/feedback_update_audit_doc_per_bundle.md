---
name: update-audit-doc-per-bundle
description: "After each bundle ships, tick off closed findings in docs/active/client-audit-2026-07-18.md (or whichever audit doc drives the arc). Skip this and future proposals build on stale scope."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 3d26f1eb-b31f-4eac-b068-ec07f34f2f56
---

**Rule:** every bundle in the Cadence/Elevra client-audit remediation arc closes with an update to the audit doc — mark each finding it addressed as `- [x]` with a short "(Bundle N)" tag on the same line. Do it AS the commit lands, not in a separate sweep.

**Why:** Bundle 18 proposed 7 findings, 4 of which were already closed by Bundles 5 and 13. Wasted a whole proposal cycle re-litigating scope, and Ellis had to catch it in the tool result. The audit doc is the single source of truth for "what's still open"; leaving it stale means every future proposal rebuilds on rot.

**How to apply:**
- Add "update audit doc" as a task in the bundle's todo list; land it in the same commit as the code changes (so the doc and the fix ship atomically).
- Format: `- [x] **#TRN** ... — closed in Bundle N.` (Keep the original text so future readers can see what changed.)
- If a bundle discovers a finding is already closed from an earlier bundle: mark it during that bundle's doc update too. That's how Bundles 5/13's "silent" TR fixes became visible.
- Code comments like `TR5 fix (Bundle 18, 2026-07-19)` are the ground truth — grep `Bundle \d+` in `src/` to reconcile if the doc drifts.
- Audit doc lives at `docs/active/client-audit-2026-07-18.md`. Plain-English companion at `docs/active/client-audit-plain-english.md` — update both.

**Retroactive sweep:** the audit doc will need a one-time backfill for Bundles 1-18 before the next bundle proposal. `git log --oneline --grep="client\|Bundle"` + `grep -rn "Bundle \d\+" src/` gets you the mapping.

Related: [[proposals-plain-english-ux]] (proposals describe user experience) — a stale audit doc kills the proposal step.
