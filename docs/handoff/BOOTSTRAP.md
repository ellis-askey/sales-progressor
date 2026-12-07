# Session bootstrap — start here on any new account / machine

Purpose: let Ellis sign in with a different Claude account (or on a different
machine) and have Claude Code behave **identically** to the established working
relationship, without re-explaining anything. Everything that normally lives
outside the repo (the accumulated memory, the preferences, the agents/settings)
has been committed here so it travels in git.

---

## The prompt to paste

In a fresh session, paste exactly this:

> Read `docs/handoff/BOOTSTRAP.md` and follow it fully before doing anything else.

That's the whole handoff. The steps below are what that prompt tells you (Claude)
to do.

---

## Claude: do this, in order

**1. Install the memory so it persists across future sessions.**
Your system prompt names your auto-memory directory (under
`…/.claude/projects/<project-slug>/memory/`). Copy every file from
`docs/handoff/memory/` into that directory, preserving `MEMORY.md` as the index.
On the same machine + folder the slug is identical and this is a no-op refresh;
on a new machine the slug differs, so copy into whatever path your system prompt
gives. After copying, re-read `MEMORY.md` — it is the index to the rest.

If you cannot write to that directory, skip the install and just **read** every
file in `docs/handoff/memory/` for this session. `MEMORY.md` first, then follow
its links on demand.

**2. Read the repo source-of-truth.** `CLAUDE.md` in full, then the docs it
points at as needed — `docs/PRODUCT_TRUTH.md` (facts), `docs/LAWS_REFERENCE.md`
(the real enforcement status of the Laws). If this file and those disagree,
**they win**.

**3. Confirm, briefly.** One line back to Ellis: memory installed (or read-only),
CLAUDE.md read, ready — and name anything that didn't come across (see below).

---

## What does NOT travel in git (expected gaps)

- **MCP connectors** — The Sales Progressor, Gmail, Google Drive/Calendar, Canva,
  etc. are authorised per claude.ai account. On a new account they start
  unauthorised. Flag when you need one; Ellis reconnects it via claude.ai
  connector settings. Until then, don't claim sale/email/calendar facts.
- **Large standard skills** — `impeccable`, `apple-design`. These are standard
  Claude skills a new account gets through the normal skill mechanism, so they
  are intentionally not committed (22M+). If they're missing and needed, re-add
  them; the `.claude/settings.local.json` hooks that reference `impeccable`
  no-op safely when it's absent.

---

## Durable working rules (fallback if memory didn't install)

The full nuance is in `docs/handoff/memory/` — these are the load-bearing ones:

**Workflow**
- Present, then wait. **No auto-push, ever** — build + commit locally, show Ellis,
  he pushes.
- `/dev` preview before approving any new UI or redesign.
- Deploy once per **phase**, not per PR — batch local-only work, consolidate at
  phase end.
- No choice popups (don't use AskUserQuestion) — ask in plain chat.
- Verify before proposing a build — grep/read first, don't assume a feature is
  missing. Propose the proper version before any quick fix.

**Build quality**
- Never half-build. A stub is a typed service in `lib/services/` returning
  production-shaped data, never a dead control or "coming soon" (Law 13).
- Fix, don't flag-and-leave. No same-screen duplication.
- Preserve shipped production UI — don't standardise or re-token un-migrated
  pages without explicit sign-off. New UI / approved redesigns follow the forward
  Liquid Glass system (`docs/reference/design-system/`).

**Comms**
- Plain English, 2nd person, explain before + after. UX means the USER's
  experience. Honest over reassuring; specific over vague; surface
  contradictions, don't reconcile silently.

**Git / deploy (Windows, this repo)**
- Branch flow: `staging` → test → `master`. No worktrees. Dev server on `:3001`.
- `git push origin staging:master` **is** the production deploy — never
  `vercel deploy`.
- Commit with explicit paths / `git commit --only`; run `git status` pre-flight
  so unrelated files aren't swept in. PowerShell: keep commit messages quote-free
  or use a heredoc.
- `npx tsc --noEmit` clean before commit; `npx prisma generate` before tsc.

---

## Keeping this current

This is a point-in-time snapshot. When the memory in your home directory has
drifted meaningfully from `docs/handoff/memory/`, refresh the copy and commit it
so the next handoff is accurate.
