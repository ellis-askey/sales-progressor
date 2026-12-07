---
name: transaction-intelligence-project
description: "Major new arc briefed 2026-08-18, discovery NOT started — Transaction Intelligence Layer (evidence → observations → resolved state → analytics) with a living doc at docs/TRANSACTION_INTELLIGENCE.md"
metadata: 
  node_type: memory
  type: project
  originSessionId: 9ebae388-fecc-4f9c-9cb3-d133ea79d49a
---

Ellis briefed a major internal capability on 2026-08-18 (two long prompts in
chat): a **Transaction Intelligence Layer** that treats everything the app
already captures (inbound/outbound email, milestones, confirms, documents,
tracker events) as EVIDENCE, extracts structured OBSERVATIONS (AI, with
confidence/provenance/negation-awareness), resolves current STATE without
overwriting history, and enables retrospective ANALYTICS (lender turnaround,
deed-of-covenant frequency, delay episodes, etc.).

Status: **paused before any work** (usage budget, resuming ~2026-08-19 evening).

When resuming:
- First deliverable is DISCOVERY ONLY (no code): deep repo sweep of comms,
  documents, AI infra, crons, analytics/audit, schema; then create
  `docs/TRANSACTION_INTELLIGENCE.md` as the canonical LIVING project doc
  (21 mandated sections incl. decision log + implementation-status table),
  then propose phases + safest phase 1 and wait.
- Core principles from the brief: extend/integrate/reuse over replace;
  passive/async hooks (extraction failure must never block existing
  pipelines); evidence auditable (fact → observation → evidence); history
  preserved; mentions ≠ facts; extensible taxonomy with future
  admin-approved discovery of new concept types; store raw events not just
  derived metrics.
- The full requirements live in the 2026-08-18 chat prompts; if that context
  is gone, ask Ellis to re-paste them rather than guessing.
