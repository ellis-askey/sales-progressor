---
name: project_onward_visibility
description: "Onward-purchase visibility arc — let a seller (and agent) report their onward purchase progress so we/the agents get visibility before the agent above claims. Spec agreed 2026-08-22, awaiting build approval."
metadata: 
  node_type: memory
  type: project
  originSessionId: dde0216c-9308-41af-a0ef-7ebfea8763ca
---

# Onward-Purchase Visibility Arc

Full spec: `docs/active/onward-visibility/00-discovery.md`. Logic fully agreed with
Ellis 2026-08-22.

**Stage 1 SHIPPED to staging + production 2026-08-22** (commit `ec00891a`, merged to
master `2c03b705`). Migration `20260822120000_add_onward_tracker` applied + verified on
both DBs. Files: `lib/services/onward.ts`, `app/actions/onward.ts`,
`components/transaction/OnwardPurchaseCard.tsx` (mounted in `OverviewPanel.tsx` beside
the chain card), two new tables. Agent-side only so far; confirms are source=agent.
NOTE: staging had migration drift (exchange-day cols existed unrecorded) — resolved with
`migrate resolve --applied 20260821170000_exchange_day_client_email_guards`.

**Stage 2 SHIPPED to staging + production 2026-08-22** (commit `07d06d68`, merged master
`3652e585`). Seller reports their onward from a THIRD panel on the Progress tab (swipe
opposite the buyer view), grouped like their own steps with onward-specific voice
(`lib/onward-copy.ts` — Ellis approves copy, Q7). `PortalMilestoneList` generalised 2→N
panels. Exchange cascade (our VM19 → onward PM26, `cascadeOnwardExchange` in
`lib/services/onward.ts`, hooked in `completeMilestone`) + completion gate (onward PM27
blocked until our VM20). Mortgage-offer shortcut modal on the Information tab back-fills
PM5/PM6/PM11 (`backfillOnwardMortgageOffer`). New: `PortalOnwardPanel.tsx`,
`app/actions/portal-onward.ts`, `lib/onward-copy.ts`. Deleted the flat PortalOnwardStepList.
Confirm UI is inline-expand (not the full bottom sheet) — flagged as optional polish.

NOTE: this repo has a PARALLEL session doing WhatsApp integration on the SAME local
`staging` branch. When merging to master, merge `origin/staging` (NOT local staging) to
avoid dragging their unpushed work to prod. Prod push carried WhatsApp Phase 2 foundation
(inert) per Ellis's OK; Phase 3 bridge was correctly excluded.

**Stage 3 SHIPPED to staging + production 2026-08-22** (commit `6da4a516`, merged master
`773cbe58`, prod deploy green; no migration). Inheritance on claim. New in
`lib/services/onward.ts`: `getOnwardInheritanceForLink` (seller-below at position X+1 →
their onwardTracker → {tenure, purchaseType, stepCodes}) + `supersedeOnwardTrackerForLink`
(retire on claim). Wired: `app/api/claim/route.ts` calls supersede after both create+link
claims; `app/claim/confirm/page.tsx` computes inheritance (maps stepCodes→purchaser defIds)
and passes to `components/claim/ClaimConfirmForm.tsx`, which pre-fills tenure/purchaseType,
defaults reconciliationMode="in_progress", pre-ticks reported steps, shows a banner. Reuses
live `reconcileClaimMilestonesAction`. Committed cleanly after the parallel WhatsApp session
finished (all branches synced at 7c437127 first). No live demo built (needs claim scaffold).

Stage 4 (loose ends) still pending: chainSetupPending entry point, abandon/changed lifecycle
controls, optional bottom-sheet confirm polish, seller-facing label voice sign-off.

## The problem
A seller's onward purchase only becomes a real file (with milestones) when the agent
above CLAIMS. Until then it's a stub with nothing in it. Agents on outsourced files
want to see where their onward is. Reconciliation-on-claim (the "catch up" wizard) is
LIVE but starts blank — nothing feeds it.

## Agreed decisions (all locked except portal placement)
- **Actor:** BOTH — seller confirms onward steps in their portal (reusing the exact
  buyer confirmation drawer), AND agent can fill/edit on the file.
- **Data home:** a "shadow tracker" on the seller's OWN file (two new tables:
  `OnwardTracker` + `OnwardStepConfirmation` keyed to real PM milestone codes). NOT a
  ghost transaction. This is what defuses the portal's cross-file wall.
- **Steps:** full/majority buyer step set, gated by tenure + purchaseType, real unlock
  ordering reused from the engine. Exchange/completion clickable but gated: onward
  "completed" blocked until OUR sale completes; OUR exchange auto-cascades to mark their
  onward exchanged.
- **Inheritance:** on claim, pre-fill the existing reconciliation wizard from the
  tracker (reuses `reconcileClaimMilestonesAction`), agent reviews/accepts; tracker then
  retires (SUPERSEDED).
- **Visibility:** PRIVATE to our side only. Never pushed into the cross-agency chain
  view — client input isn't gospel. Everything labelled "reported" (Ellis approves copy).
- **Depth:** ONE LEVEL only (the seller's own onward; not the onward's onward).
- **Tier:** universal (self-managed + outsourced).
- **Notifications:** none/no chasing in v1.

## Staging (each shippable alone)
1. Tables + agent-side reported card beside chain widget (delivers the asked-for value).
2. Seller portal surface (placement TBD — prototype at build, NOT the Info tab) +
   exchange/completion gating + fold in old `buyingOnward`/`onwardReadyToExchange` fields.
3. Inheritance-on-claim wizard pre-fill.
4. `chainSetupPending` entry point, lifecycle controls (abandoned/changed), parked hooks.

## Key ground-truth (verified 2026-08-22)
- Chains = separate files linked by integer `position` (0 = top, no onward). "Agent
  above" = position-1. See `docs/chain-feature/`.
- Reconciliation-on-claim is LIVE: `reconcileClaimMilestonesAction`
  (`app/actions/milestones.ts:1047`), wired at `app/api/claim/route.ts:236`.
- NO cross-file milestone propagation anywhere; chain-mates see only rolled-up % + get
  exchange/completion emails.
- Portal confirm is hard-scoped to the contact's own transaction
  (`portalCompleteMilestone`, `lib/services/portal.ts`).
- Which steps apply = tenure (freehold/leasehold) + purchaseType
  (mortgage/cash_buyer/cash_from_proceeds), via `lib/milestone-auto-nr.ts`.
- Prior decision: portal "Chain view" was DEFERRED (Ellis found it unnecessary); this is
  a narrower slice. Relates to [[project_reconciliation_arc]], [[project_self_link_backlog]].
</content>
