---
name: elevra-marketplace-merge
description: "Alex's marketplace batch (Find a Coach, public challenges, highlights, categories) merged + LIVE 2026-09-05; coach_public_profile geo hardened at merge; backup tag pre-alex-marketplace-merge"
metadata: 
  node_type: memory
  type: project
  originSessionId: 5479a8e5-1d1e-4389-9670-d90126b53736
---

Alex's alex/challenge-engine batch (~6,400 lines) merged to main and deployed 2026-09-05. Ellis's ruling: "go with whatever Alex chose" — marketplace ON: challenges + Find a Coach open to solo users; messages/book/check-ins/reports stay behind RequireCoachAttached.

Key facts for future sessions:
- Migrations renumbered 0241-0244 (his 0237-0240 collided) and applied to live DB.
- 0243 needed a fix: constraint drop must precede the visibility 'public'→'coached' rename UPDATE.
- I HARDENED `coach_public_profile` beyond Alex's design (privacy, Ellis approved via "do what you gotta"): geo columns null unless `allow_public_profile`, postcode outward half only, lat/lng rounded 2dp (~1km). Coach's own editor reads the `coaches` table so sees full postcode. Don't "fix" the view back to raw columns.
- Public leaderboard view exposes first name + score + rank only.
- Find a Coach search is EMPTY until coaches opt in (allow_public_profile default false) — not a bug.
- Undo point: git tag `pre-alex-marketplace-merge` on origin.
- Merge-staging trap hit twice now: edits made after `git add` during conflict resolution were left unstaged, so the merge commit differed from the verified tree. Check `git status --short` immediately after any merge commit. See [[sales-prog-commit-sweep-guard]].

Second batch merged + LIVE 2026-09-07 (3c3c69e9): FoodHero, workout sharing, spacing unification, launch flags. `FEATURES.findACoachLive=false` (Find a Coach HIDDEN on live until flipped in src/lib/featureFlags.ts) and `wearablesLive=false`. 61-file conflict storm because Alex NEVER PULLS MAIN — he builds on his own old branch, so his sweeps collide with the shipped icon-plain/Pill design system, and his branch deletes IconBadge imports as clean auto-merge hunks (restore imports when resolving). Resolution rule used (Ellis-endorsed): keep shipped primitives, adopt his spacing deltas, keep his features. Tell Alex to `git pull origin main` into his branch before each work session.
