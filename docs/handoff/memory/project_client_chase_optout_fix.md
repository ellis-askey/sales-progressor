---
name: project_client_chase_optout_fix
description: "Escalated client-chases now hand off to the agent + honest badge + couple-as-one; LIVE prod 2026-09-08 (b6f4136c); Madeeha PM11 data reset DONE"
metadata: 
  node_type: memory
  type: project
  originSessionId: d737d143-671c-4908-bab2-f9efa1eea7b4
---

Fix for the "Client opted out but still auto-chasing" report (22 Dewsleys Lane / tx cmsrpkvgb000d9leh7crq7qq9, milestone PM11 mortgage offer). Committed b6f4136c; LIVE prod 2026-09-08. Madeeha PM11 reset DONE on prod (status active, chaseCount 1, lastChasedAt=firstChasedAt 26 Aug) — now shows the couple as engaged; will hand to needs-you via silence path ~1 day later, correctly labelled.

**Root cause found:** two independent "opt-out" concepts never reconciled. (1) The milestone badge (`lib/services/client-chase-state.ts`) rendered escalated chases as "Client opted out" though nobody unsubscribed. (2) `resolveAutopilot` (`lib/services/reminder-autopilot.ts`) never reads chase state, so an escalated chase stayed in the autopilot lane with a phantom countdown. (3) The escalation writer in `lib/services/client-chase-cron.ts` flipped status to "escalated" but never called `createAgentChaseTaskForMilestone`, so it never reached the agent's "needs you" pile. Also: chasing tracked each contact separately, so one half of a couple engaging didn't ease off the other (why Madeeha got chased twice/given-up while Jawad, who engaged 26 Aug, only got 1).

**Three fixes shipped (b6f4136c, 3 files):**
- Escalation pass now calls `createAgentChaseTaskForMilestone` (kind `max_chases_exhausted` / `days_cap_exhausted`, already-existing infra) → lands in needs-you, kills phantom countdown. Deduped per (tx, milestone) so a couple doesn't double-note.
- Badge: escalated → "Chased N times, no reply" (real count; cap is a GLOBAL 2, silence a GLOBAL 14 days, not per-step); genuine unsubscribe → "Opted out of emails". New chip kind "exhausted" + chaseCount on AggregatedClientChase.
- Couple-as-one: `coupleEngagedByTxCode` (keyed by tx+milestoneCode = one side) in BOTH findDueClientChases and findEscalationCandidates; either partner's engagement pauses the whole side. Applies to joint buyers AND sellers.

**PENDING after prod deploy:** reset Madeeha's PM11 ClientChaseState (contactId cmsrpkw50000k9leh7p6vlo8r) to status "active", statusReason null, chaseCount 1, lastChasedAt = firstChasedAt 2026-08-26T08:31:38.166Z. MUST be done only AFTER new code is on prod (old code would re-chase her). Then couple-as-one pauses her (Jawad engaged 26 Aug 09:27); silence escalation ~1 day later hands it to the pile correctly.

**Known smaller issue left (not in scope):** during a normal engagement pause, `resolveAutopilot` still shows an autopilot countdown that won't send until the client goes quiet again. Milder + self-resolving; flagged, not fixed.

**Verification done:** tsc clean; new engagement query runs on staging. NOT driven end-to-end through the UI (needs a seeded couple scenario). Related: [[project_client_chase_arc]].
