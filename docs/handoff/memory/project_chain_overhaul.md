---
name: project_chain_overhaul
description: "Chain overhaul + intro drawer arc — logic agreed 2026-08-28, spec at docs/active/chain-overhaul/00-spec.md, build not started"
metadata: 
  node_type: memory
  type: project
  originSessionId: d416c360-aabb-4d21-8cf6-1f68221ea2a4
---

Chain overhaul + intro-call drawer arc. Logic agreed with Ellis 2026-08-28. Full
spec: docs/active/chain-overhaul/00-spec.md. Build NOT started.

Locked decisions:
- Today you can only edit an EMPTY stub, edit button only shows to the person who
  typed it, and none of the wanted intel fields exist. This arc builds the real
  edit surface + fields. (My earlier "team can already edit chains" was an
  overclaim — corrected.)
- Editing follows file ownership: sale creator, assigned neg (overseer), agency
  director, internal team. Never another agency's claimed node. Unclaimed stubs
  editable by whoever added them + internal team (already true).
- New intel fields on ChainLink, private to our side + the owning agency ONLY:
  prepared-to-break-chain, may-break-if-required, break conditions, expected
  timescale/delays, chain notes, last chain check date. Never other agencies,
  never client.
- Chain-free / first-time-buyer / cash-buyer STATUS is shown to other agencies.
- Progress stays the % bar as now; no predicted timescale on shared card.
- Onward visibility ([[project_onward_visibility]]) is FOLDED IN as a shared data
  home the chain card reads from — not rebuilt. Portal writes it, card reads it.
- Intro-call checklist = carousel toggle inside the card's expand panel; internal-
  team-only for now; "Introduction complete" writes an auto internal note.
- Self-linking your own files IN scope: joins as fully-claimed link immediately,
  no invite, both ends editable.
- Branching (one property → two onward paths, chain becomes a tree) DEFERRED to
  its own separate arc AFTER this one + the intro drawer. It re-models chain from a
  straight line; big job.

Build order: (1) intel fields + edit surface, (2) show chain-free/FTB/cash + read
onward onto card, (3) onward tracker build, (4) intro checklist + complete-note,
(5) self-link own files, (6) branching (separate arc).

STEP 1 STATUS (2026-08-28): BUILT + tsc clean + migration APPLIED to staging +
read-path verified against live staging DB. NOT yet committed, NOT pushed, NOT
UI-click-tested. Files: prisma/schema.prisma (BreakChainStance enum + 5 ChainLink
cols), migration 20260828190000_chain_node_intel, lib/chain/intel.ts (new
view/edit gate), app/actions/chain-intel.ts (new), lib/services/chains.ts
(getChainV2 + getChainForTransactionV2 now take IntelViewer; intel gated per
viewer, ownership fields stripped from wire), app/api/chains/route.ts (passes
viewer ctx), components/chain/LinkCard.tsx (expand panel + inline form) +
ChainDrawer.tsx (onSaveIntel wired). Break-chain modelled as a 3-option enum
(PREPARED/IF_REQUIRED/UNWILLING) not two booleans — flagged to Ellis, easy to flip.

STAGING MIGRATION DRIFT FIXED (side-effect, 2026-08-28): staging had a failed
migration 20260827130000_add_outsourced_at (P3009, "column already exists") plus 5
later migrations already present via a past `db push` but unrecorded. Staging
Vercel builds had been failing at migrate deploy since 2026-08-27. Resolved by
`migrate resolve --applied` on all 6 already-present migrations (verified each
object exists in DB first), then `migrate deploy` applied only mine. Status now
"up to date". Lesson: someone used `prisma db push` on staging; watch for recurrence.

STEP 2 STATUS (2026-08-28): Part 1 (buyer-position badge — cash / first-time,
shared across the chain, derived from purchaseType + clientFirstTimeBuyer) BUILT +
tsc clean, NO migration needed (read-only), NOT yet committed. Green success-tinted
chip on each chain card via getChainV2 buyerPosition. Part 2 (onward on card) NOT
built — paused, see below.

PLAN CORRECTION (2026-08-28): the onward-visibility tracker is ALREADY BUILT AND
SHIPPED to staging + prod (stages 1-3, 2026-08-22, no feature flag) — see
[[project_onward_visibility]] (the MEMORY.md index hook was stale and said "awaiting
build approval"; the detailed memory + the code say shipped). So arc step 3 ("build
the onward tracker") is DONE already. The agent-side OnwardPurchaseCard is already
on the file OverviewPanel. Therefore step 2 Part 2 must NOT re-render the onward
card in the chain drawer (same-screen duplication, [[feedback_no_same_screen_duplication]])
— it should be a compact summary + link-in. Paused for Ellis to confirm placement.

This was "Aspect 1" of two Ellis briefed. Aspect 2 = the intro-call checklist =
step 4 of this arc (Ellis confirmed do it after the chain work). Nothing new.
