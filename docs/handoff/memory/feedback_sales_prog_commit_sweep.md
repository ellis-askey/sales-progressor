---
name: sales-prog-commit-sweep
description: "In Sales Progressor, `git add <paths>` followed by plain `git commit` has swept in unrelated files that were sitting modified/staged in the working tree from prior work. Same issue as [[cadence-commit-sweep]] but in this repo."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: c0a36f3b-d81b-450b-b25f-1e66fd0caa8a
---

In Sales Progressor, `git commit` after `git add <paths>` swept 6 unrelated files (postcode-normalisation refactor + a dead-route deletion + 2 new scripts) into a "hub(fix)" commit that only intended to touch 2 files. Auto-pushed to master + staging before I noticed. This is the same class of bug already captured in [[cadence-commit-sweep]] for the sibling Cadence project — this repo needs the same guard.

**Why:** the working tree in this repo often has partial in-progress work sitting modified or staged from earlier sessions. `git add <paths>` doesn't UN-stage anything, and `git commit` writes everything in the index — not just what `git add` touched in the current command. Result: a hover-fix commit shipped a postcode migration under a misleading message.

**How to apply:**
- **Always** use `git commit --only <path> [<path>...] -m "..."` for scoped commits in this repo. That commits only the listed paths regardless of what else is in the index.
- **Always** run `git status --short` before the commit to see what's in the tree, and `git show --stat HEAD` after to audit what actually landed.
- If unexpected files appear post-commit, tell the user BEFORE pushing. Force-pushing after the fact is destructive; the choice belongs to the user.
- Applies to both master and staging pushes.
