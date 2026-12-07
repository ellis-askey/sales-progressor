---
name: reference_icon_catalogue_uncommitted_dep
description: The /dev icon-catalogue commit on staging imports an UNCOMMITTED dir — never promote it to prod
metadata: 
  node_type: memory
  type: reference
  originSessionId: 858b185c-d340-4205-a092-cc516c843397
---

The staging commit `ff4bad94` "feat(dev): icon catalogue on /dev/components (critique #254)" edits `app/dev/components/_ds/components.tsx` to **import from `../../interaction-audit/_audit/motion-kit`** — but `app/dev/interaction-audit/` is an **untracked WIP dir in another tab**, never committed. So the commit builds locally (untracked file present in the working tree) but **fails the Vercel/Turbopack build on a clean checkout**: `Module not found: Can't resolve '../../interaction-audit/_audit/motion-kit'` at components.tsx:228.

**Do NOT cherry-pick/promote ff4bad94 to prod until `app/dev/interaction-audit/` is itself committed.** On 2026-12-05 I promoted it in a non-MCP sweep; prod build failed; fixed by reverting the cherry-picked copy (`c2089a40` → revert `198dc4e5`). The old prod `components.tsx` (101ab9e8) had zero interaction-audit refs and built fine.

General lesson for prod promotion here: a committed file can depend on **untracked** files that only exist in a tab's working tree. `git cherry`/patch-equivalence won't catch it. When promoting a large `/dev` commit, grep the committed tree for imports of untracked dirs before pushing. See [[reference_prod_promotion_excludes_mcp]] and [[feedback_shared_repo_two_tabs]].
