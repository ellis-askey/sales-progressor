---
name: reference-test-route-convention
description: /test/* is a route prefix for disposable mockups/usability probes; as of 2026-05-25 it is auth-gated (logged-in non-agent roles only), NOT public
metadata: 
  node_type: memory
  type: reference
  originSessionId: 996a730f-fad6-47f5-bc2c-fe2c3ac134bb
---

The `/test/*` path prefix is for **disposable mockups and usability probes** — self-contained pages Ellis uses to validate "would this work?" (email/UI previews, no real data, no backend).

**AUTH STATUS (corrected 2026-08-30):** `/test/*` is **NO LONGER public**. In the 2026-05-25 pre-launch dev-route gate, `test` (along with bg-test, login-preview, helpdrawertest, audit-gallery) was removed from the middleware exclusion list — see the comment in [middleware.ts](middleware.ts) around line 209-211. Current behaviour, verified 2026-08-30:
- The NextAuth `authorized` callback returns `!!token` for `/test/*`, so **any logged-in session passes the gate** (unauthenticated → 307 to `/login`).
- In the middleware body, **agent roles (negotiator/director) are redirected to `/agent/hub`** because `/test` is not in `agentAllowed`.
- Net: **only admin / superadmin / sales_progressor can reach `/test/*`**, and only while logged in. Ellis (superadmin) can open these links directly in his browser on :3001. `curl` with no session will 307 — that is expected, not a bug.

**Implication:** `/test/*` is fine for previews Ellis views himself, but it is NOT shareable to external non-users (solicitors, prospects) anymore — they have no session. For truly public probes, a different mechanism is needed.

**How:**
1. Create `app/test/<probe-name>/page.tsx`
2. Build as a self-contained client component (`useState`, no DB calls)
3. Give Ellis `http://localhost:3001/test/<probe-name>` (or the staging URL); he opens it logged in
4. **Delete the file** when done — this convention is for throwaways, not permanent routes; leave them uncommitted where possible.

**Don't repurpose for permanent features.** If a "test" page graduates into something real, move it out of `/test/*`.

See [[reference_agent_security]] for the full middleware role/route model.
