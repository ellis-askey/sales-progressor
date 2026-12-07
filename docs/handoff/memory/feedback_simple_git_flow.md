---
name: feedback-simple-git-flow
description: "No worktrees, no branch-per-task — work in the main folder, commit immediately, push straight to staging then master"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: a87aaecd-8433-4e6f-8414-51d77fb2741f
---

Ellis's git flow for Sales Progressor is deliberately simple: **push straight to staging, test, push to production** — even when we're both working at the same time. Do NOT over-engineer it.

**Why:** On 2026-08-09 the session got messy and Ellis called it out ("how do we stop fucking this up with the branches"). The cause was entirely my habits, not his files:
1. I created extra git **worktrees** (`dev-gallery-worktree`, `sc-worktree`) — separate checkouts with their own node_modules + generated Prisma client, and I ran a **second dev server on :3011**. His `:3001` (the `full` folder) never reads those, so my work looked "not applied."
2. I **held commits** "for review" instead of committing + pushing, making the work invisible everywhere.
3. I made a **branch per task** (24 local branches piled up); every time he pushed master/staging my side branch drifted and needed rebasing. That reconciliation IS the "clashing" — self-inflicted, not caused by parallel work.

**How to apply:**
- Work in the **one** main folder (`c:\Users\ellis\Downloads\Sales Prog App\full`), one dev server (`:3001`). No worktrees unless he explicitly asks.
- **Commit immediately** with explicit file paths (`git commit --only <paths>` per [[feedback_sales_prog_commit_sweep]]), don't sit on uncommitted work.
- Push to the **staging** branch → he tests on staging → push to **master** (prod). Straight through.
- Don't spin up a per-task `feat/*` branch by default; work off `staging` and promote to `master`.
- Parallel work is fine — just commit + push promptly and let git fast-forward.
