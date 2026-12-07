---
name: project_partners_rebuild
description: "Partners page rebuild (agent level-up + internal clean slate); PR0-4 committed on staging UNPUSHED 2026-08-30, visual verification outstanding"
metadata: 
  node_type: memory
  type: project
  originSessionId: d1a1a654-18e2-4b9d-abec-f299ce4eabae
---

Rebuild of `/agent/partners`. Spec: docs/active/partners-rebuild/00-spec.md. Locked decisions: brokers in the directory, firm-detail click-through, internal view via access-scope, referral £ hidden from plain sales_progressor but shown to admin/superadmin + hybrid ellis account (via `hasAdminPowers`).

Shipped as 6 commits on `staging`, **committed NOT pushed** (per [[feedback_no_auto_push]]):
- PR0 spec, PR1 brokers + intel on cards, PR2 search/sort + firm-detail route `/agent/partners/[kind]/[id]`, PR3 internal cross-agency directory via `getAccessScope` + new `*ForScope` service variants, PR4 motion/loading/voice/polish.
- New services: `lib/services/brokers.ts`; `*ForScope` variants in solicitors.ts / brokers.ts / analytics.ts (where-parameterised cores, agent callers delegate).

**Verification debt (important):** dev server on :3001 was down for the whole arc, so NOTHING was rendered live. tsc clean throughout. Needs a browser pass as director, admin/superadmin, plain sales_progressor, plus an out-of-scope firm deep-link 404 check before this is truly done ([[feedback_explain_first]] / Law 2).

Grandfathered (Law 19, in POLISH_TBD 2026-08-30): inline styles not migrated to primitives blind; "all"-scope directory unpaginated; per-firm stuck/at-risk metric deferred (doesn't exist in codebase).

Guard the shared repo against the second Claude tab ([[feedback_shared_repo_two_tabs]]) — a `feat(growth)` commit from the other tab interleaved during this arc.
