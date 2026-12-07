---
name: cadence-commit-sweep
description: "In the Cadence repo, `git commit` after `git add <paths>` has twice silently swept previously-unstaged + untracked sibling files into the commit. Use `git commit --only <paths>` and audit `git show --stat HEAD` before considering the commit done."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 2540d28c-699a-4e54-97dd-f4fafe0a800b
---

In the Cadence repo (`C:\Users\ellis\Downloads\cadence-build-package\cadence-build-package`), `git commit -m "..."` has twice swept unstaged and untracked files into the commit even when only specific paths were `git add`-ed:

- 2026-06-?? commit `b9eb178` — 7 unrelated previously-staged coach sheet files got swept in.
- 2026-06-18 commit `2b6a845` — 9 extra files (4 modified + 5 untracked coach photo-sheet files) got swept into a 5-file client cascade-fade commit; auto-pushed to remote main before the sweep was noticed.

There are NO `.husky/` hooks, no active `.git/hooks/*` (samples only), no `core.hooksPath`, no commit aliases, no `commit.template`. The cause has not been root-caused — possibly an IDE auto-stage extension, parallel editor session, or harness behaviour. Cadence also appears to auto-push to origin/main without an explicit `git push`.

**Why:** Twice now, "do not touch coach files" was technically honored at the edit level but violated at the commit level because the sweep bundled coach work the user had in-flight. The commit was already pushed by the time the sweep was visible.

**How to apply:**
1. Before committing in Cadence, always run `git status` AND `git diff --stat --staged` to see the exact staged set.
2. Use `git commit --only <path1> <path2> ...` instead of plain `git commit` — `--only` ignores the rest of the index and only commits the listed paths.
3. Immediately after committing, run `git show --stat HEAD` to verify the file list matches expectation. If it doesn't, the commit has already auto-pushed — stop and surface it before any further git operations.
4. Never assume a Cadence commit is "just the staged files." Verify.

See also: [[feedback_explain_first]] — surfacing the sweep transparently to the user is part of the after-implementation explanation, not something to gloss over.
