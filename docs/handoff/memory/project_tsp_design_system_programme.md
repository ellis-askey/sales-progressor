---
name: project-tsp-design-system-programme
description: Long-term programme to build ONE canonical design system from the existing app at /dev/components
metadata: 
  node_type: memory
  type: project
  originSessionId: 4ee1519d-d6f7-4c61-b0d6-c20ed6d47340
---

Long-term (months) programme: build a **canonical design system from the EXISTING shipped app** — the eventual single source of truth ("law"). Not a redesign; consolidate what exists, preserve sizing/proportions/behaviour, consistency without forced uniformity.

**Two systems, one destination:** `/dev/components` = the canonical HQ (law-in-waiting, built from scratch). Liquid Glass ([[project-liquid-glass-design-system]]: `/dev/design-system`, `docs/reference/design-system/`, `components/liquid/`) = forward system + **migration source**; components retire from it as they move over; deleted once the app is fully covered.

**Durable source of truth = repo, not memory:** [docs/design-system/](../../..) — README (mission/boundary/14 rules/statuses/workflow), REGISTRY, DECISIONS, EXCEPTIONS, PROGRESS. **Read docs/design-system/README.md + PROGRESS.md before any programme work.** CLAUDE.md source-of-truth table has a "Canonical design system" row.

**Workspace code:** `app/dev/components/page.tsx` (thin, dev-gated) → `_ds/` (registry.ts IA+types EMPTY, Workspace.tsx shell, EntryCard.tsx, workspace.css). Reuses real `components/decor/AppBackground.tsx` + `<html data-theme>` theme (restored on unmount). uiarc gallery preserved at `/dev/components/gallery`.

**Governance (hard):** recommend-don't-decide (Ellis approves); no production migration without sign-off; preserve protected exceptions ("Existing Behaviour & Exceptions"); shared changes assessed across all states; never assume silence = approval. Decision statuses: Not reviewed→Proposed→Under review→Approved→Implemented→Deprecated (approved ≠ implemented ≠ migrated).

**Status (2026-11-19):** workshop BUILT + verified, EMPTY awaiting review. Next: Ellis picks first foundation/component to review. Not committed. Relates to [[feedback-card-reskin-holistic]].
