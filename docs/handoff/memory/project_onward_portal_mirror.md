---
name: project_onward_portal_mirror
description: "Onward portal mirror — Phase 1 LIVE PROD; side tab shows the real onward/related file's steps; kill switch + Phase 2 pending"
metadata: 
  node_type: memory
  type: project
  originSessionId: b99fe45d-dafb-40b7-a099-cde611770fe4
---

When a client's onward purchase (vendor) or related sale (purchaser) is a file WE run (same team), their sale portal's side tab ("Your onward" / "Your sale") shows that **real file's steps** — confirmable when we can tie the person, read-only otherwise — instead of the old lightweight stand-in tracker.

**Status: Phase 1 BUILT + LIVE PROD (shipped 2026-10-30).** Spec is the source of truth: `docs/active/onward-portal-mirror.md`.

Key pieces:
- `lib/services/progressing-team.ts` — `isSameProgressingTeam` (same progression business / both TSP / same agency). Covers all 3 service models.
- `lib/services/onward.ts` — `resolveOwnOnwardFileId` (team-aware chain-neighbour resolver; `isLinkedSaleOwnAgency` rewired onto it).
- `lib/services/portal-twin.ts` — `matchTwinByEmail` / `resolveTwinContactOnFile` (person-tie by unambiguous email).
- `app/portal/[token]/progress/page.tsx` — `buildNeighbourStepsPanel`: renders a nested `PortalMilestoneList` (no onward/other panels = solo column) for the neighbour. Confirm uses the neighbour's OWN token → writes to the real file, fires its normal emails. No refactor of the 806-line component needed.

Safety: wrapped in try/catch (can't break the portal); **kill switch `ONWARD_PORTAL_MIRROR_ENABLED=false`** (Vercel env) disables it everywhere, no revert. Loaders are read-only (no visit-stamp/automation on the neighbour).

**Real test pair (prod): Mario & Koula Achillea** — 15 Emperor Close (`cmvs1vjb70002y5ezaw5kc0j6`) buying Long Meadow (`cmvs220ec003ey5ez8ixy8rgw`); emails match so the confirmable path fires.

**Not yet done:** end-to-end click-test (visual + one real confirm on the Achillea pair) never run; Phase 2 (stored agent-confirmed tie for no-email pairs, auto-matched at `selfLinkOwnSale`), carry-over of pre-link manual ticks, automated E2E, read-only-sheet polish. Related: [[project_self_link_backlog]], [[project_related_sale]].
