---
name: project_focus_next_prototype
description: "Focus page rethink prototype at /dev/focus-next; final \"The Briefing\" editorial redesign + pending design-workflow proposal"
metadata: 
  node_type: memory
  type: project
  originSessionId: 4ee1519d-d6f7-4c61-b0d6-c20ed6d47340
---

Unrestricted redesign of the Focus page (`/agent/focus`) as an isolated `/dev/focus-next` prototype. Dev-only, local mock state, no DB/sends. Committed on `staging` as `2e93608b`, NOT pushed.

**Final direction: "The Briefing"** — a warm-dark editorial two-zone composition, bespoke (no liquid-glass kit dependency; own CSS in `styles.ts`, own modals/toast). Left = priority-ordered feed of sale "stories" (both seller+buyer, last exchange, one next action); right = sticky weekly **coverage rail** (stat + "Still to reach" worklist with Done buttons + Set-aside/Reached disclosures) so routine contact never buries urgent work. Two-voice type system: serif (Iowan/Georgia) for masthead + addresses + key numbers, sans for the operational layer; TSP coral accent. Files: `page.tsx`, `styles.ts` (FOCUS_CSS, `fb-` prefix), `mock.ts` (seed + derivations), `common.tsx` (shared helpers).

The three explored directions live at `app/dev/focus-next/explore/a` (Briefing, chosen spine), `/b` (Command Surface heat-grid, rejected — empty-container problem), `/c` (Focus Flow one-at-a-time, light/emerald; its paired-sides detail folded into the final). Verified in-browser across 8 states (1440/1728/900/390, caught-up, single-story, compose modal, sparse/extensive history).

**PENDING:** a proposed reusable TSP design workflow (exploration-before-implementation, independent rendered critique, reject-mediocre-first-attempts) was presented for approval but NOT installed. Do not create/modify any skill or project instructions for it without explicit go-ahead. See [[project_liquid_glass_design_system]], [[project_impeccable_installed]], [[feedback_dev_preview_before_approval]].
