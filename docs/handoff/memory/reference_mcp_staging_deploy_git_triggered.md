---
name: reference_mcp_staging_deploy_git_triggered
description: "MCP staging deploys MUST be git-triggered (git push origin staging), never vercel deploy CLI — branch-scoped env"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 4356dda8-ceb1-4b04-b87a-6ca07614307e
---

MCP (Connected Intelligence) staging deploys MUST be **git-triggered**, never the Vercel CLI.

`MCP_TOKEN_SECRET`, `MCP_DATABASE_URL` (restricted `tsp_mcp` pooler), and `MCP_PUBLIC_BASE_URL` are
scoped in Vercel to **Preview (staging)** — they inject ONLY into a Preview that Vercel associates
with the `staging` git branch (`githubCommitRef=staging`). `vercel deploy` / `npm run deploy:staging`
— even from a temp clone WITH `.git` — produce a **branchless** deployment (shows as "vercel deploy",
no commit hash), so those vars are absent and `mcp-token.ts` `secret()` (fail-closed) can't verify
tokens → "Claude couldn't finish connecting." (The 2026-12-05 `git archive` and 2026-12-06 clone
attempts were BOTH branchless CLI deploys; the cause is the CLI mode, not missing `.git`.)

**Permanent procedure:**
1. `git push origin staging` (committed commits only; never `master` = prod). Build runs `prisma db push`.
2. `npm run staging:alias` (`scripts/point-staging-alias.mjs`) — auto-aliasing is unreliable (F3); points
   the stable `salesprogressor-git-staging-…` URL at the newest `githubCommitRef=staging` Ready build.
3. Verify: deployment under `vercel ls --meta githubCommitRef=staging`; `vercel env ls preview` shows the
   3 MCP vars scoped "Preview (staging)"; authenticated reconnect is the end-to-end proof.
4. Restricted-role grants/RLS (e.g. broker read) are applied separately + idempotently via the staging
   pooler (`DATABASE_URL`) — `prisma db push` does not manage them. Source: `lib/mcp/db/canonical-rls.ts`.

Never un-scope the secrets to "fix" a missing-env symptom — the branch scoping is correct. See
[[reference_vercel_master_webhook_flake]] (prod path) and doc 47 §6h.
