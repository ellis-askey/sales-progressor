---
name: project_chain_completeness
description: "Chain \"Complete / Not complete\" internal pill on the chain drawer; committed staging bc73ed0e, NOT pushed"
metadata: 
  node_type: memory
  type: project
  originSessionId: 4ee1519d-d6f7-4c61-b0d6-c20ed6d47340
---

Chain **Complete / Not complete** status: a small internal pill right-aligned on the chain drawer's Timeline/Map/Activity row. Agent clicks to confirm "the top property is the top of this chain" (or undo). **PER SIDE and PRIVATE** — each agency ticks their own; the other side never sees it (Ellis correction). **LIVE PROD 2026-11-05** — commits `bc73ed0e` + `58a62b42` pushed to master (`fb03aa57..5a2eb24a`, via `git push origin staging:master`). Migrations `20261105140000` (add 3 cols) + `20261105150000_chain_completion_per_side` (drop them + create ChainCompletion) deploy via the prod build's `migrate deploy`. Icon migration kept uncommitted/out of the push.

**Design (agreed with Ellis, corrected twice):** a chain has effectively ONE open end — the top (chains build bottom-up; bottom is the anchor; fall-through already handled by `isChainBroken`). So completeness = top confirmed AND nothing withdrawn. The add-time Top/Middle/Bottom picker in the new-sale form stays a **throwaway convenience** (only hides add-above/below while building; never persisted). Add-above/below buttons must stay available everywhere on the live chain.

**Mechanism — per-side, derived, not a stored boolean:**
- `ChainCompletion` table: one row per (chainId, sideKey). sideKey = `agencySideKey(file.agencyId)` — same private scope as ChainLinkEntry. Marking complete upserts the row with the current top spine link id.
- `getChainV2` derives `complete` for the VIEWER's side only (uses `viewerSideKey`): `myCompletion.topConfirmedLinkId === top-most spine link (min position, branchKey "") AND no link withdrawn`. Other sides' rows fetched server-side (select `completions`) to pick the viewer's; stripped from the wire. Self-correcting (add-above/fall-through flips it, no writes to add-paths).
- `setChainCompleteAction(transactionId, complete)` in `app/actions/chain-intel.ts` — authorised via the caller's own file (`scopeOwnershipWhere`); sideKey = that file's agency. (Replaced the old `/api/chains/[id]/complete` route.)
- Pill in `ChainDrawer.tsx` (`.chain-headrow` + `.chain-complete-pill` in globals.css), optimistic toggle → `setChainCompleteAction` → `fetchChainAndRefresh`. transactionId-scoped.
- Preview: `/dev/chain-complete` (shows it as a single pill; doesn't depict the per-side privacy).

**Icon de-entanglement:** `ChainDrawer.tsx` line-6 icon import was reverted barrel→`@phosphor-icons/react` (added CheckCircle, CircleDashed) so the held-back migration stays out — see [[feedback_icon_work_commit_isolation]].

Branches (onward forks) not handled for completeness v1 — "top" = main spine only. Related: [[project_chain_overhaul]], [[project_chain_agent_chase]].
