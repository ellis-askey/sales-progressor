---
name: reference_prod_promotion_excludes_mcp
description: staging carries ~55 MCP commits that must NOT reach prod; promote to master by cherry-picking only the non-MCP commits
metadata: 
  node_type: memory
  type: reference
  originSessionId: 9b1f81a4-de24-465f-90da-fa8e37b9b82f
---

As of 2026-12-02, `staging` is far ahead of `master` and the bulk of the gap is the **MCP / Connected-Intelligence arc (~55 commits, `*(mcp)` prefixes)**, which is **staging-only and must stay out of production**. Promoting normally (`git push origin staging:master`) would drag MCP to prod.

**Prod-promotion procedure (keep MCP out):**
1. `git fetch`, then `git cherry -v origin/master origin/staging` — `+` = not on master (patch-id), `-` = already there. This is how you find what still needs promoting and skips already-promoted work (earlier feature commits were promoted directly from another tab under *different SHAs* — patch-id dedupe catches them).
2. The non-MCP commits are the ones WITHOUT a `*(mcp)` subject (also exclude `docs: … descoped from MCP`). Feature/fix/style commits for activity, chain, agent, empty-states, sent-email, progression, command are the promotable set.
3. Stash the working tree (`git stash -u` — there's a long-standing ~67-file stray WIP pile from other tabs: proposal refactor, `_ds` dev components, design-system docs — do NOT commit those), `git checkout -b promote-nonmcp-N origin/master`, `git cherry-pick -x <non-mcp commits oldest→newest>`.
4. They cherry-pick cleanly: MCP and non-MCP overlap only in `prisma/schema.prisma` (different regions — MCP models ~line 7600+, everything else elsewhere) and a docs log. Verify `git diff --name-only origin/master..HEAD | grep -i mcp` is empty.
5. tsc (slow here, run in background; `.next/dev/types/validator.ts` errors about stashed `/dev/*` pages are ARTIFACTS, filter them: `grep 'error TS' | grep -v '^\.next/'`). Then `git push origin promote-nonmcp-N:master` (fast-forward). Switch back to staging, `git stash pop`, delete the temp branch.

See [[reference_vercel_master_webhook_flake]] (push IS the prod route; may need empty-commit re-push) and [[reference_deploy_db_architecture]] (prod deploy runs `migrate deploy`; staging deploy runs `db push`, so pushing staging first auto-applies additive columns to staging = staging-first satisfied).
