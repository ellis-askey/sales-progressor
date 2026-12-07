---
name: project_property_file_resilience
description: "Property-file resilience arc — audit done, 5 PRs shipped to staging (unpushed), 7 deferred; full plan in docs/PROPERTY_FILE_RESILIENCE_AUDIT.md"
metadata: 
  node_type: memory
  type: project
  originSessionId: f0704657-16c6-4e61-a5b6-99493ba0689e
---

Forensic audit "how well does TSP survive a badly-maintained property file". Full report + decisions + PR plan: **docs/PROPERTY_FILE_RESILIENCE_AUDIT.md** (Part II is the source of truth; Part I is evidence). Read that file first before continuing this arc.

**Founder decisions (all resolved, in II.11):** keep the 12-week target (it's intentional; the bug was muddled naming/labels, not a fabricated date); wire the client-chase fail-soft; solicitor missing-data alert must be consequence-driven not day-one nagging; NO historical email replay (resume from now); analytics include-with-coverage not exclude; completeness ≠ sale health; truthful invite states without a new DB column; portal date card shows BOTH 12-week target + a soft estimate (keep existing "12-week" label, point it at the true `twelveWeekTarget`).

**Shipped to `staging`, committed NOT pushed (2026-09-02):** PR1 client-chase cron per-file isolation (f2c55886); PR2 auto-clear fallback markers `clearFallbackForMilestone` (ff965f14); PR3 wire client-chase fail-soft handbacks + reframed chip copy (3022020d); PR5a date hygiene — drop dead `predictedExchangeDate` fallback + reset `twelveWeekTarget` on relist (7e2ff387); PR9 single server-side outsourced handover gate `checkOutsourcedHandoverReadiness` in lib/services/handover-readiness.ts, wired into create/switch/promote, + 9-case unit test (40711744).

**Deferred (need founder input/review before building):** PR4 solicitor alert (needs sign-off on exact anchor milestone per side; VENDOR_SOLICITOR_CODES earliest = VM5/VM7, PURCHASER earliest = PM7 — see lib/solicitor-confirm/codes.ts); PR5b portal date card redesign (client-facing, wants mockup review); PR6 completeness≠health (NOTE: lib/services/health.ts computeHealth is DEAD CODE, real fix is problem-detection.ts stall gating on completedCount>0 which feeds live hub + AI briefs); PR7 truthful invite (write OutboundMessage on manual invite, derive chip from comms + lastVisitedPortalAt); PR8 tenure recovery (`recoverSaleSetupAction` + editable-from-empty hero, calls idempotent initializeMilestoneCompletions); PR10 SP flag visibility (extend internalMode agencyId-drop); PR11 analytics coverage + solicitor fall-through hygiene guard.

**Two-tab hazard is ACTIVE on this repo** — a 2nd Claude tab works modals + solicitor/email/milestone files concurrently, stages files in the shared index, and hits index.lock. Always: wait for lock clear + verify `git diff --cached --name-only` is empty/only-mine, then `git add <my paths>` + `git commit`, then `git show --stat HEAD` audit. Never push until Ellis says. See [[feedback_shared_repo_two_tabs]] [[feedback_sales_prog_commit_sweep]].

Nothing pushed. Per-PR local-link demos requested but the chase pipeline is a global cron (can't safely run on shared staging — would fire test emails), so demos for backend PRs are diff+tsc; UI PRs get clickable links. Dev server: `next dev -p 3001`.
