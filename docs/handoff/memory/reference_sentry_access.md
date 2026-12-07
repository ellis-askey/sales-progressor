---
name: reference_sentry_access
description: How to give me read access to Sentry crashes — no token/MCP connected yet (only a write-only DSN)
metadata: 
  node_type: memory
  type: reference
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

I do NOT currently have access to read the app's Sentry issues/crashes. Checked 2026-09-30:
- The app runs `@sentry/nextjs` and SENDS events via `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` (sentry.client/server/edge.config.ts) — but a DSN is write-only, can't read issues back.
- `SENTRY_AUTH_TOKEN` is ABSENT from local `.env`; the DSN vars live in Vercel, not local. No Sentry MCP server connected to the session.

**To grant read access (Ellis to do), either:**
1. Connect the official **Sentry MCP** server — then I can list/read issues natively. (Preferred.)
2. Paste a **Sentry auth token** with `event:read` / `project:read` scope + the **org + project slug** — I'll query the Sentry REST API (`/api/0/projects/{org}/{project}/issues/`) directly. Use transiently; never commit it.

Once granted: pull recent issues, group them, triage the real ones (e.g. the `prisma.checkpoint` undefined crash hit 2026-09-30 before the client was regenerated).
