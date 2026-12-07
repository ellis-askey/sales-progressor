---
name: auto-emails-page-upgrade
description: Approved 5-phase upgrade of /agent/automated-emails; Phase 1 truth pass BUILT a4dad287 staging unpushed; plan at docs/active/auto-emails-upgrade/PLAN.md
metadata: 
  node_type: memory
  type: project
  originSessionId: 23ed23cb-4d61-4a13-871f-f5ddf8a34356
---

Ellis called the Auto emails page "the crappest of the lot"; full audit +
5-phase plan approved ("Proceed", 2026-10-21). Plan doc (single source):
docs/active/auto-emails-upgrade/PLAN.md. Four-section target shape approved:
Outbox / History / Problems / Insights.

ALL 5 PHASES BUILT 2026-10-21, staging UNPUSHED: P1 a4dad287, P2 9283f36d
(Outbox, 4 tabs, true predicted previews), P3 0207d595 (Move send/chase,
per-file Pause on Insights, solicitor mirror writes on agent-less files),
P4 887d14a1 (filter-row width:100% stacking fix, library buttons, one chip),
P5 f3e28bf2 (fan-out waves of 8 cap 300 + visible caps "N+"), docs 88ef6486.
Grandfathered + follow-ups listed at the foot of PLAN.md. Awaiting Ellis's
visual check on staging. Detail of P1 below:

Phase 1 (truth pass) BUILT, commit a4dad287, staging UNPUSHED:
- ONE problem definition (overview's queueProblemOr + solicitorProblemWhere,
  now exported) drives banner, needs-attention panel, renamed "Problems" tab
  (incl. missing-emails strip), and coverage per-file issue counts.
- Banner: 3 honest states (paused / needs attention / healthy = nothing needs
  a person); "Sent today N · still to go M" replaced "Chasing today".
- Issues KPI tile deleted from activity strip; tab counts always computed
  (forecast always fetched); AutoRefresh component = 2-min self-refresh +
  "Updated HH:MM"; admin subtitle honest ("files our team runs");
  londonDayBounds in lib/utils replaced 3 UTC-midnight approximations.

Remaining: Phase 2 Outbox re-centre (upcoming emails get TRUE previews via the
same compose engine; 7 tabs → 4), Phase 3 controls (pause file from page, move
send via the chase reschedule control, solicitor parity), Phase 4 polish
(one CategoryChip on Pill, library buttons, canonical filter row, no raw
enum/internal words — see EmailDetailDrawer automationLabel fallthrough),
Phase 5 scale guardrails (per-file prediction fan-out, silent 5k/20k caps).

Gotcha hit during build: the OTHER Claude tab ran npm install mid-session —
node_modules/.bin emptied, npx tsc broke; use node node_modules/typescript/bin/tsc.
