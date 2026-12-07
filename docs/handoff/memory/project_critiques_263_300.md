---
name: project_critiques_263_300
description: "Critique batch 263-300 (Command-Centre numbering = 21-22 Oct notes): #284 + #285 + #287-290 now built, ticked, PUSHED to staging 2026-10-23; earlier 5 fixes also pushed; ~20 open items remain batched"
metadata: 
  node_type: memory
  type: project
  originSessionId: 81c24ce7-328b-451c-a6ab-4586ab95fbdc
---

Critiques 263-300 worked 2026-10-23.

**CRITICAL numbering reality (burned me this session):** the Command Centre critique page (`app/command/(protected)/critique/page.tsx`) does `findMany({ orderBy:{createdAt:"desc"}, take:300 })` then `seq = notes.length - i`. So its numbers are over the **newest 300 only**, not all rows. With 330 total notes, CC #k == asc-index (k+30). My first pull numbered asc over ALL 330 and was ~30 OLD of the screen — reported mostly-resolved nonsense. To match the CC: replicate `desc, take:300, seq=300-i`. CC #263-300 at this date = the 21-22 Oct notes (31 open of 38). See [[project_critiques_281_300]] which flagged the same gotcha.

**5 fixes BUILT on `staging`, UNPUSHED (awaiting Ellis "push"):**
- #300 (691e4993) chain stub edit perms: `canEditNodeIntel` (lib/chain/intel.ts) had NO "platform" branch → superadmin (founder) fell through to false everywhere; admin ("all") could edit, he couldn't. Added platform to tspInternal + claimed-node true. Added outsourced-business reach: `viewerProgressesChainFromTxs` + `loadChainEditContext` (stub-permissions.ts) threaded through chains.ts canEditStub flag AND all 4 mutation routes (edit/remove, invite, share, photo). Claimed rows stay off-limits from chain for everyone. Table agreed with Ellis.
- #293 (c02a5de8) All-files "Chase overdue" ignored snooze: snooze lives on ReminderLog.snoozedUntil, list derived overdue from child ChaseTask.dueDate. lib/services/transactions.ts now pulls snoozedUntil + drops future-parked tasks from the working set (Option A: row falls to next real state, NO "Snoozed" chip). Also guarded the engine (reminders.ts ~1131/1262 via `snoozedInFuture`) so a never-chased snoozed reminder isn't resurrected with a past date.
- #298A (09bc3105) edited solicitor chases stored null html → viewer reconstructed a DIFFERENT branded shell. chase.ts now builds the exact wrapped text it sends and stores it.
- #298B (dcd7b7ab) NEW `OutboundMessage.sentFromEmail` (migration 20261023120000_outbound_message_sent_from) — **applied to STAGING via pooler** (`$executeRawUnsafe ADD COLUMN IF NOT EXISTS`; direct 5432 unreachable here so `prisma db execute`/`migrate deploy`/`migrate status` all fail — use PrismaClient over DATABASE_URL pooler). Prod gets it via migrate deploy on next deploy. Populated at every send site (solicitor chase, 4 enquiry callers via logEnquiryChaseComm.fromEmail, compose now+drain). sent-chase-email.ts returns fromEmail (falls back to resolved sender on pre-capture rows); SentEmailModal shows From/To lines.
- #298C (ad73371e) client milestone-update emails (comms.ts emailVisibleUpdateToClients) stored NO copy. Now attaches the sent render + From to the EXISTING update comm row (not new rows → no activity-feed dup). Viewable where that row opens (Focus comms). Open-email button on the file ACTIVITY timeline for update rows = optional follow-up (getActivityTimeline exposes no sentEmailId today).

**Remaining ~26 open (investigated, batched, NOT built):** full plain-English batch report given to Ellis. Highlights:
- Quick/do-now: hub #271 (drop mobile pills all rows) #272 #276; chains #279 #280 #282 #288 #289 #290; focus #297; all-files #291 ("In the book"->rename); automated-emails #277 trivia (backers/icons/underline/humanise retry_age_exceeded) + make summary tiles clickable; #295B completed file in Needs Attention (missing active-file filter in automated-emails-overview queueProblems/solProblems).
- Decide first: #263 exchange banner (BUILT+LIVE, needs /dev review), #273, #292 (count vs filter: already-exchanged counted not filtered), #295A (two "today" definitions), #299 (timeline order), #283 (add Finances-arranged 9th step - bumps ready-to-exchange 8->9), #284 ("Your sale" when outsourced-to-us), #286 (confirmer photo/name plumbing), #274 (to-do add update+date), #275 (Note button + property search), #278, #287, #296 (digest the 6 exchange pushes into 1).
- Biggest builds: #277 row rebuild (two-row vendor/purchaser avatar) + inline email view (not drawer); #285 chains Chase button -> reuse neighbour-chase drawer link-targeted; #294 chain %-readiness (future).
- #269 genuinely resolved (completion-day: VM20/PM27 excluded from reminders + clients hard-blocked). #281 blocked on Ellis (6 empty states from ChatGPT thread).

**UPDATE 2026-10-23 (later):** pushed `staging` up to 79f17a1f (origin b42b3118..79f17a1f). Now live on staging + ticked in prod CC:
- #287/#288/#289/#290 (940fc1bf) no-chain tab tidy + mobile.
- #284 (79f17a1f) "Your sale · added by {agent}" on Push-to-exchange: `ExchangePushRow.ours` = a sale the viewer RUNS (linkIsOurs: agency→agencyIds, business→businessId, assigned→userId, all/platform→assignedUserId===viewer). Drives label + `chaseable=!ours` only; readiness NOT forced for our other sales (only the open file isUs is force-ready). exchange-push.ts LINK_SELECT now selects assignedUserId+progressionBusinessId.
- #285 (79f17a1f) Push-to-exchange Chase now opens `ChaseNeighbourDrawer` in NEW link-targeted mode (`chainLinkId` prop). neighbour-chase.ts gained resolveLinkChaseTarget/getLinkChaseContext/draftLinkChase/sendLinkChase/logLinkChaseHandoff (targets ANY link by id, CLAIMED→claimedBy.email or STUB→stubAgentEmail; two-sided subject; ask="ready to exchange?"). New actions in app/actions/neighbour-chase.ts (getLinkChaseContextAction etc). Drawer footer has "Mark as chased" (markChainLinkChasedAction) inside. Extracted shared `runChaseModel`. Label decision: "Your sale · added by [agent]"; chase works on CLAIMED too.
- Ticking off = run PROD_DATABASE_URL (prod proj gmkfustgwipgihpmpjpr; .env DATABASE_URL is STAGING) via a repo-root one-off `.mjs` using PrismaClient datasource override → commandDb.critiqueNote.update resolvedAt. Prod read/write needs explicit same-turn go-ahead (auto classifier blocks otherwise).

Related: [[feedback_sales_prog_commit_sweep]] (used git commit --only, excluded other-tab AgentShell.tsx), [[reference_deploy_db_architecture]], [[feedback_no_auto_push]], [[project_chain_agent_chase]], [[feedback_tick_critique_when_done]].
