---
name: vercel-master-webhook-flake
description: "Vercel silently flakes on sales-progressor: master webhook drops pushes (2x 2026-10-12) AND the git-staging branch alias stops tracking new deploys (2026-10-13) — verify what the DOMAIN serves after every push"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 7d6394c8-3016-4e69-908d-69288b6e9d19
---

**CORRECT prod-deploy route (Ellis confirmed 2026-10-24): `git push origin staging:master`** (fast-forward master to staging). This fires BOTH a staging Preview AND a **Production** build automatically — on 2026-10-24 pushing `2cc8ad11` this way, the master row showed **Production · Building** within ~2 min with NO manual promotion needed. So the webhook does normally work; promotion is the FALLBACK only when it flakes. My flow: push staging, then `git push origin staging:master`, then verify the prod domain serves 200 + (ideally) glance that the Vercel master row is Building/Ready for the new sha.

**DO NOT run `vercel deploy --prod` / `vercel deploy` from the CLI — it gets BLOCKED on this project** (deployment row "View code · vercel deploy", status **Blocked**; 2026-10-23). If the master webhook DOES silently flake (no Production row appears), fall back to: tell Ellis the staging build is ready to **promote via the dashboard** ("Production rebuild of <id>"), or `git commit --allow-empty` + re-push to retrigger — never `vercel deploy`. (Also: don't create worktrees to CLI-deploy; same block.)

Pushing to `master` on sales-progressor sometimes creates NO Vercel production deployment at all — no failed build, no queued build, nothing (staging-branch previews usually still build). Happened twice on 2026-10-12; again 2026-10-23 (pushing the SAME sha to staging then master — the staging Preview built, the master Production deploy never fired, so promote the staging build).

**Why:** unknown; GitHub→Vercel webhook delivery for the master ref silently fails. Ellis should check GitHub repo → Settings → Webhooks → Vercel hook → Recent Deliveries for the error.

**How to apply:**
1. After every prod push, check `npx vercel ls` — the newest deployment must be YOUNGER than the push (don't trust "status Ready" alone; inspect `created`).
2. Cheapest truth test: curl a route that only exists in the new build on portal.thesalesprogressor.co.uk (404 = stale build still serving).
3. Fix: `git commit --allow-empty -m "chore(deploy): retrigger webhook"` → push staging + staging:master. Both builds then fire.
4. Never report a deploy as live until the prod domain actually serves new-build behaviour.

**Staging-alias variant (2026-10-13):** the stable staging URL
`salesprogressor-git-staging-ellis-askeys-projects.vercel.app` silently stopped
tracking the staging branch — deploys built Ready but the alias stayed pinned to
a day-old deployment, so Ellis tested old code without knowing (burned a whole
feedback round). After every staging push: `Invoke-WebRequest` the ALIAS for a
string only in the new build, and if stale run
`npx vercel alias set <newest-deploy-url> salesprogressor-git-staging-ellis-askeys-projects.vercel.app`
(`npx vercel ls` first line = newest deploy).
