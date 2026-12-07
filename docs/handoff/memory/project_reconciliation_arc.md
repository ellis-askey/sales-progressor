---
name: project_reconciliation_arc
description: Approved design decisions for the reconciliation-on-claim arc (M12 or named arc) — Stage 1 complete, Stage 2 starts after M9 + M8 close
metadata:
  type: project
---

# Reconciliation-on-Claim Arc — Approved Design Decisions

Stage 1 doc reviewed and approved by Ellis on 2026-05-20. Stage 2 starts after M9 (mobile walk) and M8 (voice pass) complete.

## Sequencing
1. EC5 fix — DONE (d58b2d6)
2. M9 mobile walk — Ellis performs
3. M8 voice pass — Stage 1 inventory → revisions → ship
4. Reconciliation arc — Stage 2 design, then build

## Approved decisions

**Q1 — Banner behaviour ("I'll set this up later")**
- Persists until at least one milestone is completed. No auto-timeout.
- Transaction detail page only (not sidebar list).
- Manually dismissable via × button.
- If dismissed: show follow-up nudge in empty milestone state ("No milestones logged yet — set them up now") so recoverable.

**Q2 — Date semantics for backdated completions**
- If no date entered: `completedAt = null` (NOT today).
- Rationale: setting today when actual date unknown corrupts MILESTONE_DURATION_MEDIANS — same problem reconciliation is trying to avoid.
- `completedAt = null` + `reconciledAtClaim = true` = "complete with unknown date."
- Analytics and predictions exclude null-dated completions.
- UI shows "Completed (date unknown)" in milestone history.
- Schema: `completedAt DateTime?` is already nullable — no schema change needed for this. ✓
- VERIFY at Stage 2: query logic in `computeMilestoneSideState` and analytics treats `state=complete, completedAt=null` as "complete but undated" not filtered out.

**Q3 — Prerequisite ordering**
- Freeform ticking. No warning, no block.
- Rationale: agent is reconstructing reality at claim time; prereq graph is for forward dependency unlocking, not history reconstruction.

**Q4 — Schema change**
- Yes: add `reconciledAtClaim Boolean @default(false)` to `MilestoneCompletion`.
- Staging first, verify, then production.
- Bundle completedAt nullable confirmation into same migration verification step.

## UI shape (proposed — subject to Stage 2 refinement)
Three-option picker in /claim/confirm after tenure/purchaseType:
- "Starting fresh" → milestones start empty (current default)
- "Already in progress" → expands milestone list; tick + optional date per milestone
- "I'll set this up after claiming" → claim with empty milestones + persistent banner

## API approach
- Option B: separate action (`reconcileClaimMilestonesAction`) called after `/api/claim` succeeds, before redirect.
- Payload: `{ transactionId, completions: { milestoneDefinitionId, completedAt?: string }[] }`
- If reconciliation fails: user lands with empty milestones (same as "I'll sort later"). Not fatal.

## Side effects during claim-time reconciliation
- Claim time is SAFER than exchange time: no contacts, no portal, no active reminders.
- MUST call `unlockDirectDependents()` for each completed milestone (exchange reconciliation doesn't — pre-existing bug, don't repeat).
- No portal notifications needed (portal not set up yet).
- No chase tasks (no contacts yet).
- Tag all completions with `reconciledAtClaim = true`.

## Pre-existing bug (do not fix in this arc)
`confirmExchangeReconciliationAction()` does NOT call `unlockDirectDependents()` for swept milestones — only for the primary milestone. Downstream milestones depending on swept milestones may not unlock. Logged, do not touch in reconciliation arc (Rule 5 — separate PR).
