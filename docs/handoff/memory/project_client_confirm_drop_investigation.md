---
name: project_client_confirm_drop_investigation
description: "Prod audit 2026-09-24 — client milestone confirmations down ~50% MoM; mostly organic, chase-email respond link never used"
metadata: 
  node_type: memory
  type: project
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

Read-only prod audit 2026-09-24 (Ellis felt confirmations had dropped). Findings:

- **Mechanism healthy.** Both senders firing: CLIENT_CHASE autopilot (89 sent/30d, cron `30 9 * * 1-6`) + MILESTONE_CONFIRMATION (229/30d), both sent within last hour that day. 18 active ClientChaseState, all 14 agencies `chaseEmailsEnabled=on`, 0 off.
- **Confirmations genuinely down ~50%.** Client portal confirms (MilestoneCompletion.confirmedByPortal, incl. cascades): 46 (0-30d) vs 96 (30-60d) vs 104 (60-90d). AGENT confirms stayed high → pipeline moves because agents mark steps done, clients self-confirm less.
- **Mostly ORGANIC, not nudge-driven.** Real client clicks (Event.portal_action_confirmed, telemetry only exists since ~2026-09-07 Portal Engagement v2): last 60d n=19 → 58% never chased on that step (organic app visit), 32% chased ≤4d before, 11% earlier.
- **CORRECTION — "respond link unused" was WRONG.** `statusReason='Client confirmed via the portal'` = 0 all-time is a CODE ARTIFACT, not proof the link is unused. `completeMilestone` (milestones.ts:1311-1314) cancels the chase `status:active → cancelled/"Milestone confirmed"` and runs BEFORE `portalConfirmFromRespondAction`'s `status:active → completed/"Client confirmed via the portal"` stamp (portal.ts:275-285) — so that stamp is UNREACHABLE (nothing active left). We therefore CANNOT distinguish chase-link confirms from in-app confirms via statusReason. Chase-email CTA = single "Open the page" button → `/portal/[token]/respond?items=codes` (client-chase-digest.ts:392); respond page IS wired to portalConfirmFromRespondAction (RespondList.tsx:115).
- **REAL BUG: escalated chase states never cleaned up on confirm.** Prod: status escalated=**211**, active=16, completed=22. Both cancel paths (milestones.ts:1312 and portal.ts:280) filter `status:"active"` only, so an escalated chase whose milestone gets confirmed stays `escalated` → inflates the 211 escalated pile + loses attribution. Chase-email OPEN rate is healthy (58% last 30d, 52/89), so non-opening is NOT the problem.
- **ATTRIBUTION FIX shipped to STAGING 2026-09-24 (commit 4b56f5bf, NOT prod yet).** `portalConfirmMilestoneAction` gains optional `source` (default "app"); `portalConfirmFromRespondAction` passes "chase"; recorded on Event.metadata.source (portal_action_confirmed). `src=chase` breadcrumb added to chase-email respond link (client-chase-digest.ts). Forward-only. Headless proof blocked by `server-only` guard in the action import graph — verify instead by querying prod Event.metadata.source after real confirms (~1 day). Query: Event where type='portal_action_confirmed', group by metadata->>'source'.
- **Nudge/organic split still valid** (used lastChasedAt≤4d, not statusReason): ~32% chased ≤4d before confirm, ~58% organic. Conclusion "mostly organic + confirms down ~50% MoM" stands.

Attribution fields: client confirm = MilestoneCompletion.confirmedByPortal=true + confirmedByContactId; agent = completedById set. ~40% of confirmedByPortal rows have no contactId (downstream cascade completions, not real clicks). Confirm paths: client=portalCompleteMilestone (lib/services/portal.ts), agent=completeMilestone (lib/services/milestones.ts). Audit scripts were throwaway in scratchpad (PROD_DATABASE_URL, PrismaClient datasource override).
