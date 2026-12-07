---
name: project_milestone_unlock_selfheal
description: Milestone locked/available is a cached field that can go stale; contract-pack reflection skips unlock cascade when counterpart already complete; plan queued
metadata: 
  node_type: memory
  type: project
  originSessionId: 2663708f-5ed1-4ed0-b81f-bb2c9a2f788f
---

Milestone `locked`/`available` is a **cached** `MilestoneCompletion.state` field, only flipped by `unlockDirectDependents` (lib/services/milestones.ts) as a post-completion side effect. Nothing recomputes it afterwards, so a missed unlock strands a step forever while the reminder engine (which recomputes readiness live) disagrees.

**Precise root cause found 2026-09-28 on 2 The Courtyard (prod tx `cmtvhfbiu000ba2rneocfyuhs`):** the contract-pack pair VM7/PM7 complete together via a recursive `completeMilestone` reflection (milestones.ts:1435-1464). If the counterpart row is ALREADY `complete` when the reflection fires, the recursive call hits the `!wonRace` early return (milestones.ts:1276-1282) and skips ALL side effects — including PM7's unlock cascade. So PM7's buyer dependents (PM8 searches, PM14 enquiries-raised) were stranded `locked`. Generalises to: any milestone already `complete` when its completion path is re-invoked never cascades its dependents (triggered by seed/back-fill/repair writes or a race).

**Repair applied to that one file (with Ellis's explicit approval):** flipped PM8 + PM14 locked→available on prod + recorded `became_available` events. Guarded/idempotent one-off script (deleted after).

**Plan (NOT built):** docs/active/milestone-unlock-selfheal/00-plan.md — recommend Option A (nightly reconcile job + shared `reconcileMilestoneStates` helper + manual admin trigger + backfill) plus surfacing the swallowed `unlockDirectDependents` failures. Defer making the Steps view compute live (Option B) unless it recurs.

Prod writes are gated by the auto-mode classifier — name the specific change and get explicit approval (see [[feedback_execute_dont_hand_off_sql]]). Prod query pattern: read `PROD_DATABASE_URL` from `.env`, `new PrismaClient({ datasources: { db: { url }}})`, run the .mjs from the project root (not scratchpad) so `@prisma/client` resolves.
