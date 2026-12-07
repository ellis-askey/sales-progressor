---
name: feedback_shared_repo_two_tabs
description: Ellis often runs a SECOND Claude tab on the same repo/branches at once; guard every git op against branch-switches and other-tab merges to prod
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 52bbf775-bc71-4075-b23a-d4bba0ed0a86
---

Ellis frequently works a second Claude Code tab in the SAME `full` repo at the same time (e.g. an onward-purchase/portal arc while I do another feature). Both tabs share ONE working directory, ONE `.git`, and the same `staging`/`master` branches. This bit us repeatedly on 2026-08-22/24.

**Why:** the other tab checks out branches, commits, and does its normal `merge staging into master` + push flow — which (a) silently switches MY working directory's branch mid-task, so my next `git commit` lands on the wrong branch, and (b) sweeps my *staging-only* work onto **prod** before Ellis has reviewed it, because staging→master carries everything on staging.

**How to apply:**
- Before EVERY commit/push, run `git branch --show-current` — don't assume you're still on the branch you started on.
- Only ever `git commit --only <explicit paths>`; never `git add .` (avoids grabbing the other tab's files).
- If you see an `index.lock`, the other tab is mid-git — WAIT, never delete it.
- Expect "staging only" to NOT hold: the other tab's staging→master merge can push your feature to prod. If something must stay off prod, say so and check `git branch -r --contains <sha>` against origin/master before assuming.
- Recover a mis-branched commit by cherry-picking it to the intended branch, then `git branch -f <wrongbranch> origin/<wrongbranch>` to un-leak it (only when the working tree is clean).
- Prefer branch-pointer ops (`git branch -f`, `git push origin a:b`, cherry-pick) over `checkout`+work when the tree may hold the other tab's uncommitted changes. See [[feedback_sales_prog_commit_sweep]] and [[feedback_simple_git_flow]].
