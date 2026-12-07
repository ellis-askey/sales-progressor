---
name: Run prisma generate after schema changes
description: Must run npx prisma generate (kill dev server first) after any schema change. Never use --no-engine for dev server workflow.
metadata:
  type: feedback
---
After any schema change, run:
1. Kill the dev server (`Stop-Process -Name "node" -Force`)
2. `npx prisma generate` (no flags)
3. Restart dev server

**Why:** The dev server must be killed first — on Windows, the Prisma query engine DLL is locked by any running Node process and `generate` fails with EPERM while it's running. After killing, plain `generate` works fine.

**NEVER use `--no-engine` for the dev server workflow.** `--no-engine` generates a Prisma Accelerate client that requires a `prisma://` URL at runtime. This project uses a direct `postgresql://` connection, so `--no-engine` breaks the runtime with "URL must start with prisma://". It caused a crash in May 2026 that required a clean `npm install` + `prisma generate` to fix.

**`--no-engine` is ONLY safe for `npx tsc --noEmit` checks** (type-checking only, no runtime). If you use it for tsc, you must run plain `npx prisma generate` before restarting the dev server.

**How to apply:** Kill server → `npx prisma generate` → restart server. Do this after every schema.prisma change.
