---
name: reference_cadence_webhook_flake
description: "Cadence/Elevra Vercel git webhook flakes — creates a prod deployment but never builds it, leaving the live domain on an old build"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 5479a8e5-1d1e-4389-9670-d90126b53736
---

The Cadence/Elevra Vercel git webhook (push to `main` → build `cadence-v1.vercel.app`) **flakes**: a `git push origin main` registers a Production deployment but the build **never runs** — `vercel inspect <url>` shows `status UNKNOWN`, zero build logs, no production alias. The live domain silently stays on the last successfully-built deployment (seen 2026-11-24: prod stuck 4 days on a Nov-20 build while every push since sat UNKNOWN; all of testimonials/Money/Command-Usage/health-docs/supplements/GLP-1 + the urgent Book-crash fix were merged, pushed, and NOT live).

**Diagnose:** `vercel inspect cadence-v1.vercel.app` → if the resolved deployment's `created` date is old, the alias is stuck. Confirm with `curl -sI https://cadence-v1.vercel.app/` — a large `Age:` + `X-Vercel-Cache: HIT` = stale.

**Fix (sanctioned route):** re-fire the webhook with a no-op commit — `git commit --allow-empty -m "chore: re-trigger prod deploy" && git push origin main`. A real `● Building` deployment appears within ~30s, goes `● Ready` in ~2–3 min, and auto-promotes to the live domain (verify: `curl -sI` shows `Age: 0`, `X-Vercel-Cache: MISS`, new `assets/index-*.js` hash).

Do **NOT** use `vercel --prod` / `vercel deploy` to fix this — it's a local-source deploy, banned for this project (bypasses git reproducibility; the auto-mode classifier also blocks it). `vercel promote` is the documented fallback but needs an already-built deployment, which the flaked one doesn't have — so the empty-commit re-push is the go-to. See [[reference_vercel_master_webhook_flake]] (the Sales Prog equivalent) and [[project_cadence_app]].
