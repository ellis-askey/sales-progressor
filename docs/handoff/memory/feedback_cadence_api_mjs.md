---
name: cadence-api-mjs-must-be-committed
description: "In the Cadence repo, when adding or changing api/_src/*.ts files, the generated api/*.mjs bundle MUST be committed alongside the source. Vercel validates the functions block BEFORE running buildCommand."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 87f36274-5f25-4ae4-a3fc-dd0983fe155d
---

When adding or changing an `api/_src/<name>.ts` Vercel serverless
function in the Cadence repo:

1. Add an entry to `scripts/build-api.mjs` ENTRIES for the new file
2. Run `npm run build:api` locally to produce `api/<name>.mjs`
3. **Commit the `.mjs` bundle in the same commit as the `.ts`
   source.** It must be tracked in git.

**Why:** Vercel's deploy pipeline validates `vercel.json`'s
`functions` block + discovers serverless functions in `api/*.mjs`
BEFORE running `npm run build`. If a `.mjs` referenced by an active
endpoint is missing from the repo, the deploy fails at the
function-validation step (Error in ~35-40s) before the build script
even runs. The `.gitignore` file explicitly calls this out:

> With GitHub-driven deploys Vercel validates `vercel.json`'s
> `functions` block BEFORE running buildCommand, so the .mjs
> artifacts must exist in the repo.

**How to apply:** After writing a new `api/_src/*.ts`:
```
npm run build:api
git add api/_src/<name>.ts api/<name>.mjs scripts/build-api.mjs
```

**The incident (2026-06-20):** Every Vercel deploy for 3 days
silently failed because 4 new `.mjs` bundles weren't committed
(my `alert-note-suggestion.mjs` + `availability-suggestion.mjs`,
parallel session's `challenge-draft.mjs` + `template-draft.mjs`).
The user only noticed when they looked at the deployments tab.
Fixed in `969baca` by committing the 8 stale/missing artifacts.

Related: [[cadence-commit-sweep]] — always use `git commit --only`
and audit `git show --stat HEAD`.
