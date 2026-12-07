---
name: project_self_link_backlog
description: "Self-link multi-file chains — Scenario A SHIPPED as chain merge (staging b9176f0a, 2026-10-20, NOT pushed); B and C still open."
metadata: 
  node_type: memory
  type: project
  originSessionId: af61ac1f-7855-4f90-a607-1ba26cb9cde7
---

# Self-Link Multi-File Chains

**2026-10-20 — Scenario A BUILT (chain merge), staging commit b9176f0a, NOT pushed.** Trigger: Annalise Wright (Moves By Wright, progressing for Knights Residential) couldn't join 5 Waterworks Close + 11 Porter Drive — both already had their own chains, and the One of my sales search required chainLinkId null. Fix: `selfLinkOwnSale` (lib/services/chains.ts) now merges — picking an already-chained sale splices its chain's spine into the chosen slot (all four contexts: spine above/below, column, between, branch), moves branches as-is (uuid branchKeys + link-id fork anchors survive a chainId flip), re-points ChainNotificationQueue rows, deletes the emptied PropertyChain. Inverse of lib/chain/split.ts. Guards: refuse when the sale is on a branch of its own chain (`chain_shape`) or when its chain has a joined sale outside the caller's scope (`chain_shared`) — never silently restructure another agent's chain. Search endpoint (link-candidates) now returns chained sales with `{others, joinable}`; drawer labels them and disables blocked ones. Silent by design (no emails). Verified: tsc clean + staging-DB e2e, 4 scenarios all passed. V1 limitation: no duplicate-placeholder detection (if the target chain already holds a hand-typed stub of the incoming sale, both show; user removes the stub manually).

Added to backlog 2026-05-20.

## Scenarios to investigate

**Scenario A:** Agent has Sale 1, adds Sale 2 to the chain, Sale 2 already exists in the system. Wants to link existing Sale 2 to the new chain link.

**Scenario B:** Agent has Sale 1, Sale 2 doesn't exist yet but is in the same real-world chain. Wants to create Sale 2 fresh and add it to the chain in one flow.

**Scenario C:** Agent created a stub for Sale 2 expecting to invite someone, later realises they're managing Sale 2 themselves. Wants to attach their existing or new Sale 2 to that stub.

## Stage 1 questions (audit before any design)
- What does the current AddNodeDrawer offer? Just "invite an agent," or are other paths in there?
- Can a PropertyTransaction be linked to an existing ChainLink after both exist? Or only via invite flow?
- Multi-link ownership: can one user own multiple ChainLinks in the same chain? Any constraint preventing it?
- "Create new sale inline" path for Scenario B — does the chain UI support stub-with-deferred-details, or does every transaction go through the full new-sale flow?

## Why: motivation
- **Why:** agents managing multiple properties in the same chain (common in UK estate agency) have no clean path to link them; the invite flow assumes a different agent on each end.
