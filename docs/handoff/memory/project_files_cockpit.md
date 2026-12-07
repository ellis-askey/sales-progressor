---
name: project_files_cockpit
description: "Founder-only 'what to work on next' cockpit — merges critiques #12 + #29; approved, building 2026-09-29"
metadata:
  node_type: memory
  type: project
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

Founder-only operational cockpit, merging 28th-batch critique **#12** (private "gone quiet" list) + **#29** (revolving carousel of active files with inline per-side actions + coverage stat). Approved by Ellis 2026-09-29; artifact played with + refined; "Proceed with build."

**Placement:** LEFT NAV of the agent app (AgentShell), NOT the Command Centre. Gated to ONLY the founder (Ellis — the `isEllis` concept already used on OverviewPanel; find its server-side check).

**What it is:** list of ACTIVE, OUTSOURCED (serviceType 'outsourced') files across all agencies, ordered MOST-NEGLECTED FIRST (longest since last human touch to the file). Act on a side → the file animates to the BOTTOM (FLIP, like enquiries rows) — ever-revolving. Coverage stat up top: "X of Y files touched · last 10 days".

**Locked decisions:**
1. Outsourced-to-us files only (self-managed = agency's job, excluded).
2. "Touch" = HUMAN contact only, resets the clock: logged call, email you sent, WhatsApp, portal update/message, a chase YOU send (even AI-drafted — you pressed send). NOT: automated step-chaser, automated milestone emails, reminders/system notifications, a client confirming in their portal. (Filter comms by isAutomated=false + real contact type.)
3. Order = most-neglected first; red "Quiet N working days" badge at >=5 working days, amber 3-4. "Quiet" per file = working days since last human touch to EITHER side (min across sides). Working days = weekdays minus UK bank holidays (reuse fees.ts helper; may need a count-working-days fn).
4. Windows: "quiet/red" at 5 working days; coverage stat window = 10 days. UI/UX my call.

**Interaction (locked from approved artifact):** tapping Call/Email/WhatsApp on a side LOGS that human touch (logCommAction) AND launches tel:/wa.me where sensible → file drops to bottom, coverage +1, quiet count -1.

**5 UI refinements (Ellis, on the artifact):**
1. NO "seller"/"buyer" text label before the name (avatar colour conveys side).
2. Avatar = profile picture, else colour-coded SVG fallback (ContactAvatar/ActorAvatar).
3. Pills must use our GLASS treatment (Pill glass), not flat.
4. Animation + hovers well done (Ellis liked the artifact's hovers).
5. Property file photo (with fallback) to the LEFT of the address; usual hover-over on the picture; hovering ANY part of the address turns the first line coral (primary); clicking picture OR address → property file (/agent/transactions/[id]).

**Artifacts:** files-cockpit (approved), plus earlier files-view-pills/composer-controls/etc.

**Status 2026-09-29: SHIPPED PROD (master @ bc55ed4f).** Route `/agent/focus` (nav label "Focus", Target icon), founder-gated (email === ellis@thesalesprogressor.co.uk, 404 else). Files: `lib/services/fees.ts` (+businessDaysSince — working-days-elapsed counter reusing private UK_BANK_HOLIDAYS set), NEW `lib/services/next-files.ts` (getNextFiles: active+outsourced via scopeTransactionWhere{kind:all}; last human touch per side from OutboundMessage[isAutomated:false,type:outbound,status reached] + PortalMessage[fromClient:false]; purchaser contacts round-scoped to activeBuyerRoundId; order neglect desc; 10-day coverage), NEW `app/agent/focus/page.tsx` (force-dynamic), NEW `components/next/FilesCockpit.tsx` (PropertyThumb+coral address Link, ContactAvatar image|roleType fallback, Pill glass, FLIP reorder via flushSync, inline call/email/whatsapp → logCommAction + tel/wa.me/mailto, what-counts table), `AgentShell.tsx` (Focus nav item after Hub, Target import). tsc clean. Deciding: actions auto-log a touch with content "Called/Emailed/WhatsApp to {name} — logged from your focus list" (may want to revisit if it clutters activity). Related: [[project_critique_remediation_28th]], [[reference_exchange_date_business_day]].
