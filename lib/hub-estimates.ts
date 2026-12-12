// lib/hub-estimates.ts
//
// Shared, PURE estimate helpers for the Hub so the Current and Future Glass
// presentations can never drift on the number. No data access and no imports —
// safe to pull into either a server or client module graph.

/**
 * Hours of chasing we estimate one outsourced file saves the agency per week.
 *
 * This is a fixed PRODUCT ASSUMPTION, not a measurement — agreed and documented
 * (docs/help/01-running-your-pipeline/02-hub.mdx, docs/polish-pass/inventory/hub.md).
 * The formula itself must stay unsurfaced to users; only the rounded hours are
 * shown, always labelled as an estimate. (Note: docs/DEMO_RUNBOOK.md prose says
 * "~2 hours" and is out of step with this shipped 2.5 value — surfaced for a
 * separate doc fix, not reconciled here.)
 */
export const CHASE_HOURS_PER_OUTSOURCED_FILE = 2.5;

/** Estimated weekly chasing-hours saved across N outsourced files (rounded). */
export function estimateChaseHoursSaved(outsourcedFiles: number): number {
  return Math.round(outsourcedFiles * CHASE_HOURS_PER_OUTSOURCED_FILE);
}
