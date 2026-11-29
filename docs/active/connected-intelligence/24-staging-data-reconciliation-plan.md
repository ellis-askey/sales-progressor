# 24 — Staging data reconciliation plan (Phase D)

**Status:** PLAN ONLY — no data changes made or authorised yet. Prepared 2026-11-29.
Scope: STAGING only. Requires separate founder approval before ANY row is changed.

The MCP hands-on test surfaced two **data** (not code) issues on staging. The code-side causes
are already fixed (Phase B read-correctness + the idempotent seeder, Phase D). This plan covers
remediating the *existing* staging rows, narrowly and reversibly, **without** a bulk sweep.

## Guard rails (founder, non-negotiable)

- Do **not** delete, merge or bulk-update existing staging sales, correspondence or milestone
  records without separate approval.
- **Retain useful contradictory test scenarios.** Several staging files are *deliberately*
  inconsistent (a locked step with met prerequisites, a milestone with a missing completion
  date, an on-hold stalled file) so acceptance testing can exercise how Connected Intelligence
  reports contradictions. These must survive reconciliation — the goal is to remove *accidental
  seed noise*, never the intentional edge cases.
- Every step is per-file and reversible; no `UPDATE`/`DELETE` without an explicit id list and a
  dry-run count first.

## Issue 1 — Duplicate seeded correspondence

**Code cause (fixed):** `lib/mcp/db/seed-demo-rich.ts` created `OutboundMessage` (and
reminder/chase/hold) rows with a fresh id on every run, so re-running the demo-rich seed inserted
duplicate historical emails. **Fixed in Phase D:** those creates now use deterministic ids +
`upsert` (and notes/tasks are existence-guarded), so a re-seed is a no-op — no new duplicates.

**Current staging state (measured, read-only):** a scan of **Hartwell & Partners** found **0
exact-duplicate message groups** — so the itemised test agency has no duplicate-email debt to
clean today. (The hands-on observation was tentative; if it recurs it is most likely non-exact
near-duplicates or a different agency.)

**Reconciliation (only if duplicates are found, on approval):**
1. Dry-run report per agency: group `OutboundMessage` by `(transactionId, type, subject, content, createdAt)` having `count > 1`; list the redundant ids (keep the earliest `id`, list the rest).
2. Founder reviews the id list.
3. On approval, delete only the listed redundant ids (keep one per group). Per-file, bounded, reversible from the report.
4. Re-run the dry-run to confirm `0` groups.

## Issue 2 — Milestones persisted `locked` despite met prerequisites

**Classification:** staging **seed artifact**, faithfully echoed by BOTH the app and MCP (the app
also trusts persisted `state` at read time; MCP now matches it — Phase B). It arises when a
completion row was written directly by a seed path without running the unlock cascade
(`unlockDirectDependents`), so a step stays `locked` even though its prerequisites are complete.

**MCP code side (fixed in Phase B):** MCP now (a) filters the retired enquiry codes and (b) gives
the persisted row precedence over the read-time auto-NR overlay, so it reports the *recorded*
state rather than a silently-recomputed one — distinguishing recorded from derived, as instructed.
So MCP no longer *adds* confusion; the underlying stale rows remain a data matter.

**Reconciliation (on approval, per-file, NOT bulk):**
1. Identify affected files: completion rows with `state = 'locked'` on live files whose
   `DIRECT_PREREQUISITES` are all `complete`/`not_required` (computed with the real prerequisite
   map, excluding the deliberately-contradictory test files below).
2. For each affected file, re-run the EXISTING canonical availability reconciliation
   (`reconcileAvailability` / `unlockDirectDependents` in `lib/services/milestones.ts`) — the same
   logic the app uses when a milestone completes — so `locked → available` transitions settle
   through the engine, not a hand-written `UPDATE`.
3. **Exclude** the intentional contradiction fixtures (see below) so they stay testable.
4. Re-read via `get_sale_milestones` to confirm.

## Issue 3 — `not_required` rows carrying a completion date

Phase B removed the *read-time* contradiction (MCP no longer overlays auto-NR on a recorded
completion). If any **data-level** rows exist that are persisted `not_required` with a non-null
`completedAt`, the canonical fix mirrors the app's `markNotRequired` (which nulls `completedAt`):
on approval, per the affected id list, null `completedAt` on `not_required` rows — again excluding
any deliberate test fixture.

## Deliberately-contradictory fixtures to PRESERVE

Do not reconcile files/steps that are seeded inconsistent on purpose for acceptance testing
(e.g. a step intentionally left `locked` with met prerequisites, a `complete` step with a missing
date, the on-hold stalled files). Before any reconciliation run, the founder confirms the keep-list
so acceptance testing retains its contradiction coverage.

## What happens without reconciliation

Nothing breaks. The idempotent seeder stops new seed noise; MCP reports recorded state truthfully
and flags contradictions rather than hiding them. Reconciliation is a tidy-up, gated on approval —
not a prerequisite for the demo.
