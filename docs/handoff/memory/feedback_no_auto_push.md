---
name: no-auto-push
description: Commit but do NOT push after every scoped change. Frequent pushes have a cost the user is paying.
metadata: 
  node_type: memory
  type: feedback
  originSessionId: c4fc772b-7876-4cad-a99e-66065463da1e
---

Commit scoped changes, but **do not run `git push` after every commit**. The user pays for pushes and the run-of-audits pattern was firing 10+ pushes in a session.

**Why:** Told on 2026-07-06 during the drawer-audit run: "stop pushing everything - commit it but dont push, so many pushes is costing me". Reinforced 2026-09-02: after I pushed to staging+prod after each small unit in the hub-review run, "we're going to do lots of work on local and then push at once - we're pushing too often and it costs". Even a single answered "push to stage and prod" is per-request, NOT a standing licence to push after every subsequent unit.

**How to apply:**
- After a scoped commit, stop at commit. Do NOT chain `git push` — not even to staging.
- Accumulate MANY commits locally across a whole work session; push once at the end when the user says so. Don't push per-unit even if each unit is done and green.
- When the user is ready to push, they'll tell me ("push", "ship it", "push to main", "push all of them").
- If asked to push, batch anything unpushed with a single `git push` — one push covers however many commits are queued.
- End-of-work reports should list the commit SHA(s) and note `(local — not pushed)` when relevant so the user knows their state.
- Exception: if the user explicitly said "commit and push" for a specific commit, follow that instruction. Default is commit-only.
