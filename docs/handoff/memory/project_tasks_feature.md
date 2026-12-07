---
name: project_tasks_feature
description: "Per-file Tasks feature (critique #23) + probate-granted (#21) as its first task type — model agreed, artifact + build pending"
metadata: 
  node_type: memory
  type: project
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

Founder critiques #21 + #23 (2026-09-29 batch) are ONE piece of work: a per-file **Tasks** system, with **probate granted** as its first concrete task type. See [[project_critique_remediation_28th]].

**#21 (verbatim):** "Add probate in somewhere so we have somewhere to click probate granted - where's that best placed?" Today there is NO probate concept anywhere — the word only appears as an example in the free-text "on hold" reason placeholder (components/transaction/StatusControl.tsx + AutomationStopModal.tsx). Nothing structured.

**#23 (verbatim):** "Tying in with the probate granted thing, I'm thinking about a tasks (agents side name) and maybe to do it something on clients portal - they can either add nuanced things for the clients/themselves to confirm, need to flesh's it out with an artifact"

**Agreed model (Ellis, 2026-09-29):**
- Per-file tasks the SP/agent creates for the nuanced, off-script things the fixed milestone list doesn't cover. Probate-granted is a built-in task type (so #21 comes for free — DON'T build probate as a one-off milestone).
- CONFIRMATION: the agent/SP can confirm ANY task at ANY time. Each task additionally has a **"show to client" option per side** (buyer/seller portal) — surfacing it to that client lets them ALSO self-confirm from their portal. It's an OPTION given to clients so it doesn't get forgotten before exchange; the agent never loses the ability to confirm everything themselves. So "agent task" vs "client task" is really just: is it also shown to the client.
- Task source (proposed, NOT locked): BOTH a picklist of common ones (probate granted, deed of variation, indemnity policy, etc.) + free-text for nuanced items.
- Agent-side NAME for the feature: TBD (founder wants to name it).
- Needs an ARTIFACT to flesh out before build (founder asked for one).

**#27 = the Files cockpit** (already built, /agent/focus) — verbatim was "ever turning carousel of all active files... inline action call email WhatsApp... X out of X files touched in past 10 days." Marked RESOLVED in prod CritiqueNote 2026-09-29 (adminNotes: delivered by Files cockpit).

Related pattern precedent: conditional/not-applicable milestones already exist (leasehold-only management pack VM8/VM9/PM12) — an option if tasks ever need journey-gating. Exchange-gate consideration if probate blocks exchange.

**Interactive artifact = the build spec (Ellis approved as base 2026-09-29):** https://claude.ai/code/artifact/8d63dab9-3b03-4f2d-a658-5b9ce730de5c — DON'T recreate the mockup when building; it's a close replica. Build-fidelity notes locked by Ellis:
- Agent primary buttons = the enquiries page `.enq-btn-primary2` (agent-system.css:2543-2558): `linear-gradient(180deg,var(--agent-coral),var(--agent-coral-deep))`, white, radius 9, `box-shadow:inset 0 1px 0 rgba(255,255,255,0.28)`, hover brightness(1.04). Use for "Add checkpoint" + agent row Confirm.
- Selection pills (picklist chips, side segment) = the activity-log name-pill pattern (`pillStyle` in components/activity/CommsEntry.tsx:82-92): 1px border BOTH states (no shift), selected = surface-elevated bg (NO faded/tinted fill), 1px coral-deep border, coral text, `boxShadow 0 2px 8px rgba(15,23,42,0.10)`, `translateY(-1px)` lift. Ellis: "lift on them, don't have faded backgrounds."
- Inputs/date pickers = subtle border + coral focus ring, NO black native box (0.5px coral border on hover). Canonical date picker = components/ui/DateField.tsx (native type=date + "Choose a date" empty overlay). Use it in composer (target date) + confirm (completion date).
- NAME ALL parties by name, never generic "the seller/the buyer" (artifact uses James Hartley / Priya Anand). Confirmed-by shows the person's name; client sees "by you"; agent-on-behalf shows "by your team", never the client.
- Portal confirm button stays the real portal PortalButton tactile gradient (that's a portal surface, not agent).

**"Both" = both sides must confirm** (each their own part), tracked per side, names who did each + when. Client whose part is done sees "Waiting on [other name]".

**Client-facing framing (Ellis leaning, artifact default): "Things to confirm"** section on the portal HOME/Overview tab (not a new tab); action items also rise into "Your next step". NOT "tasks". Options shown: Things to confirm / To confirm / Your confirmations / Your checklist.

**TO-DO PAGE TIE-IN (Ellis flag 2026-09-29):** Checkpoints conceptually tie into the internal /agent/to-do page (Reviews due + Internal to-dos + From agents), but that page "is starting to look a bit crowded." Decide before build whether open checkpoints roll up onto To-Do or stay file-scoped for v1. Likely a SEPARATE To-Do declutter concern (Law 5). Screenshot 2026-09-29 shows To-Do sections: Reviews due (Upcoming), Internal to-dos, Completed, From agents.

**DECISIONS FINAL (Ellis 2026-09-29):** name = **Checkpoints** (internal) / **Things to confirm** (client). Nudge = **push only** via a chevron options menu (.ce-menu recipe) + agent bell; HIDE the nudge option if the client has no push subscription; NO email/auto-nudge yet (future). Exchange gate = an **animated tickbox** (AnimatedTick) "must be done before exchange"; a blocking checkpoint blocks BOTH sides (exchange is joint). "Things to confirm" = fixed section on portal home for v1. TO-DO page declutter = separate concern later.

**BUILD IN PROGRESS (BUILDING NOW, staging branch):**
- ✅ Phase 1-2 + gate + bell — COMMITTED f92e2abe (staging, UNPUSHED), tsc-clean:
  - schema: Checkpoint + CheckpointConfirmation (@@unique checkpointId+party) + enums CheckpointAudience(none/vendor/purchaser/both) + CheckpointParty(vendor/purchaser/agent). Migration prisma/migrations/20260929223143_add_checkpoints (additive; NOT yet applied to staging DB — apply before e2e test).
  - lib/services/checkpoints.ts: listCheckpoints / createCheckpoint / confirmCheckpoint / unconfirmCheckpoint / nudgeCheckpoint (pushToContact, delivered) / archiveCheckpoint. Overseer bell via createNotification type "checkpoint_confirmed".
  - lib/checkpoints/blocking.ts: requiredParties() + hasOpenBlockingCheckpoints() (prisma-only, no cycle). Wired into milestones.ts maybeUnlockExchangeGate (guard), maybeLockExchangeGate (relock condition), exchangeReady computation.
  - lib/updates-copy.ts: checkpoint_confirmed added to bellNotificationSentence + BELL_NOTIFICATION_TYPES + pillLabelForType ("Confirmed").
- ✅ Phase 3 agent card — COMMITTED 84de7078 (staging, UNPUSHED). app/actions/checkpoints.ts (scope-guarded create/confirm/nudge/archive), components/transaction/CheckpointsCard.tsx (server) + CheckpointsPanel.tsx (client: picklist pillStyle pills, DateField, show-to segment, AnimatedTick blocksExchange box, enq-btn-primary2, .ce-menu chevron Nudge hidden when !pushSide, named parties). Wired into OverviewPanel between chain card + activity notes.
- ✅ Phase 4 portal — COMMITTED 6186e602 (staging, UNPUSHED). portalConfirmCheckpointAction in app/actions/portal.ts (token→contact→side, assertLivePortalRound, audience check, isAgentPortalView backstop). components/portal/PortalThingsToConfirm.tsx (PortalSheet+PortalButton+DateField+confetti, open/waiting/done, named parties). Wired into app/portal/[token]/page.tsx after PortalNextActionCard.
- ✅ STAGING DB MIGRATED 2026-09-30: direct URL unreachable (Supabase IPv6-only, see [[reference_elevra_db_ipv6]]) so applied the 12 additive DDL statements via a throwaway tsx script over the WORKING pooler DATABASE_URL ($executeRawUnsafe per statement). Verified: db.checkpoint.count() + db.checkpointConfirmation.count() work (rows=0). Tables live on staging.
- ✅ Review-pass polish COMMITTED 2e8ba19c: portal sheet title "Are you sure?" + dropped "we'll let everyone know"; agent card removed "(N open)" pill, Add = plain text "+ Add" with spinning + on reveal, kebab → DotsThreeVertical with coral border+icon hover; kebab MENU now portals to <body> (matches contacts RowKebab — was hiding behind cards/right rail), closes on outside-click/scroll; contacts kebab (ContactsSection RowKebab) gained same coral hover.
- ✅✅ SHIPPED PROD 2026-09-30: pushed staging→master @ 2e8ba19c (9d7abb8f..2e8ba19c). Checkpoints commits f92e2abe+84de7078+6186e602+2e8ba19c PLUS other-tab work (read-only agent portal window 73ba67e6/aa4f03e7, client-portal file tab fc7fdb6d, enquiries file-panel parity 69fc2667/f64f010e). Additive checkpoints migration applies to PROD via Vercel migrate deploy — VERIFY Vercel deploy GREEN (esp. migration step). No new env vars (VAPID/push already configured).
- RUNTIME LESSON: `prisma generate` EPERM-fails while dev server holds the engine DLL → .d.ts types update (tsc passes) but runtime client lacks new model delegates → `prisma.<model>` undefined at runtime. For schema changes: stop dev server, run a CLEAN `prisma generate`, restart — don't trust tsc alone. [[feedback_prisma_generate]]
- STILL FUTURE (not built): email fallback + auto-nudge for nudges; To-Do page declutter (separate concern); possibly extend coral-hover to professional-section buttons (Ellis said "4 buttons" — only contacts kebab done, awaiting confirmation if he meant more).
- Push infra: pushToContact(contactId,{title,body,url}) in lib/services/push.ts; PortalPushSubscription (contactId→Contact→tx, roleType); hide nudge when portalPushSubscription.count===0. Reusable UI: AnimatedTick (components/ui/AnimatedTick.tsx), .ce-menu chevron recipe (CommsEntry + clampPopoverRight + CompletionCardMenus portal), AgentBell (Notification model).
