---
name: boardwalk-trial-cockpit
description: "Trial cockpit at /command/trials/boardwalk — 7 tabs, LIVE PROD; trial registry in lib/command/trials.ts (10 Nov 2026 → 10 May 2027, target 27 staff)"
metadata: 
  node_type: memory
  type: project
  originSessionId: 30cf6c42-6dfd-4180-b25a-af6fcf934af6
---

Boardwalk Property Co is on a 6-month trial (10 Nov 2026 → 10 May 2027, ~27 staff target). A dedicated superadmin cockpit is LIVE PROD at `/command/trials/boardwalk` (sidebar: "Boardwalk trial"): 7 tabs — Overview (trial clock, 7d-vs-prior KPI wall, daily pulse, watch lists), Team (activation funnel, league table, invite log), Usage, Files (migrated book vs new instructions), Actions (who-confirms split, auto-chase share), Clients (portal funnel, email deliverability), Setup (readiness, switches, integrations, customisation depth).

**Why:** Ellis calls Boardwalk "our key to exponential growth" and wants EVERYTHING tracked during the trial.

**How to apply:** The trial window is NOT in the schema — it lives in the code registry `lib/command/trials.ts` (`TRIALS` array; agency resolved by name with a contains fallback, so staging/prod ids don't matter). Next trial agency = one new entry + nav link. Data layer `lib/command/trial-cockpit.ts`, tab components `components/command/trials/*`. All read-only over commandDb; counting rules exclude isDemo/isMigrated files, reflected/backfilled milestones, and @thesalesprogressor.co.uk oversight accounts. Related: [[in-house-progressor-pairing-rules]].
