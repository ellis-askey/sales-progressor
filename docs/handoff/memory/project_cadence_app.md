---
name: cadence-app
description: Cadence is a separate project (coach+client PWA for personal trainers) living at C:\Users\ellis\Downloads\cadence-build-package\cadence-build-package — not part of Sales Progressor
metadata: 
  node_type: memory
  type: project
  originSessionId: 2d72275a-de81-4c8a-bfa1-8c951f3100eb
---

**Cadence** is the second product Ellis is building — a Progressive Web App for personal trainers and their clients. Distinct from Sales Progressor (different repo, different mission, different constitution).

**Location:** `C:\Users\ellis\Downloads\cadence-build-package\cadence-build-package`

**Constitution:** [CLAUDE.md](C:\Users\ellis\Downloads\cadence-build-package\cadence-build-package\CLAUDE.md) at the repo root. **Read it before any cadence work.** Owns the 10 (now 11) laws, the platform decision (PWA, not native), and the source-of-truth doc table.

**Stack (updated 2026-06-13):** Vite + React 18 (strict TS) + Tailwind + Framer Motion + vite-plugin-pwa (Workbox). Zustand for app state. Backend is Supabase end-to-end (Postgres + Auth + Storage + RLS). The earlier IndexedDB mock layer was deleted 2026-06-13 in the demo-removal sweep — every service now lives under `src/services/supabase/*`, with three dependency-free services (pwa, aiCoach, taxonomy) under `src/services/builtin/*`. Test accounts are seeded via `scripts/db/seed-accounts.cjs`. Vitest for tests.

**Two founders, one is a non-dev:** Alex is a personal trainer, not a developer. Plain-English in chat is mandatory; engineering depth in the code is mandatory. Never simplify code to match the explanation.

**Current state (2026-06-08):** Phase 0/1/2-prelude per `DECISIONS.log`, but Phase 4/5 features (workout, coach surfaces, programme builder, check-in inbox + review) already shipping ahead of the formal phase order. Phase 4.5 "Gym capability profile" feature in progress on branch `dev/gymuploadfeature` — Step 1 (types + taxonomy + capability resolver) shipped 2026-06-08; plan at [docs/gymuploadfeature-plan.md](C:\Users\ellis\Downloads\cadence-build-package\cadence-build-package\docs\gymuploadfeature-plan.md).

**Workflow contract:** Before any non-trivial build, follow the POLISH-PLAYBOOK 12-line pre-build checklist. Plan, then stop for approval. Commits should be incremental and isolated — `git add -A` is risky because the working tree often carries unrelated in-progress edits from other sessions.

**Repo gotcha:** `.gitignore` used to have `*.log` which excluded `DECISIONS.log` (a project-critical file). Fixed on `dev/gymuploadfeature` with `!DECISIONS.log`. Verify the un-ignore stuck if working on a fresh branch.

Related: [[build-ahead-never-half-build]] (Cadence Law 11).
