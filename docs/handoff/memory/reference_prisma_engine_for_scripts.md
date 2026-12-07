---
name: prisma-engine-for-scripts
description: "Local DB scripts AND the local dev server need the engine-equipped prisma client; --no-engine breaks both (P6001), and in the dev server it masquerades as 'Incorrect email or password'"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 42c4f6f5-a8b1-4f88-a336-60df03a8c071
---

The Sales Progressor project uses `npx prisma generate --no-engine` as the default local generation (see [[feedback_prisma_generate]]). That makes the client compatible with the Edge runtime / Accelerate at runtime, but means local scripts that import `@prisma/client` and hit the DB will fail with **P6001: "the URL must start with the protocol `prisma://`"**.

## The dev server needs the engine too (incident 2026-08-08)

`npx next dev` on localhost uses the same generated client with a direct `postgresql://` URL. After a `--no-engine` generate, EVERY DB call in the running app throws P6001 — and NextAuth swallows it in `authorize()`, so the visible symptom is "Incorrect email or password" on login, not a Prisma error. Burned an hour on 2026-08-08 chasing passwords/rate limits. Rule: before starting (or while running) a local dev server, generate WITH engine (`npx prisma generate`, no flag). The `--no-engine` build is only for the tsc-only workflow when nothing will actually connect. Diagnostic shortcut: a 401 on `/api/auth/callback/credentials` with NO `[AUDIT] login_*` line in the server log means the DB call threw — check for P6001 in the log.

## Never run `prisma generate` while the dev server is live (incident 2026-08-27)

Running `npx prisma generate` (any flags) while `npx next dev` is already running swaps out `node_modules/.prisma/client` files the live server has loaded, corrupting its Turbopack worker pool. Symptom: EVERY route (including `/api/auth/session`) then fails with the generic **"Jest worker encountered N child process exceptions, exceeding retry limit"** — it reads like a code bug in whatever page you opened, but it's global dev-server corruption, not your code (tsc stays green). Fix: kill the dev server, `rm -rf .next/dev .next/cache`, restart. To seed/run scripts mid-session, generate BEFORE starting the dev server, or restart the dev server right after any generate. See [[feedback_sales_prog_commit_sweep]] and the two-tab hazard [[feedback_shared_repo_two_tabs]].

## Workflow for running local DB scripts

1. **Before running**: `npx prisma generate` (no flag) — generates client with bundled query engine
2. **Run the script**: `npx tsx scripts/<name>.ts`
3. **After running**: `npx prisma generate --no-engine` — restores engine-less client so `npx tsc --noEmit` works under the user's normal workflow

## How to tell which way the client was generated

If the client throws `P6001` on a DB call, it's the engine-less build → regenerate without `--no-engine`.

## Why both URLs exist in .env

- `DATABASE_URL` is the postgresql:// URL used by migrations and local scripts (engine-equipped client)
- `DIRECT_URL` is also postgresql:// — required by Prisma for migrations
- In production / Vercel runtime, the engine-less client connects via Accelerate; locally we need the engine-equipped client for direct postgres access

## What NOT to do

Don't try to make local scripts go through Accelerate — they need direct postgres. Just toggle the client generation as above.
