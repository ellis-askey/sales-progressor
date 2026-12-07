---
name: project_in_house_progression
description: "Boardwalk CM->progressor workflow — backend LIVE PROD, UI phases remaining"
metadata: 
  node_type: memory
  type: project
  originSessionId: 30cf6c42-6dfd-4180-b25a-af6fcf934af6
---

Boardwalk wants a two-owner model on self-managed sales: a **client manager** (the originating agent, `PropertyTransaction.agentUserId`) + an **in-house progressor** (`assignedUserId`, from the pool Laura Falk + Ruby Pomphrey). Spec: [docs/active/in-house-progression/00-spec.md]. Founder decisions: soft separation (All-files vs the nav Mine toggle, no access-scope change); progressor pool = Laura + Ruby; anyone can assign/reassign either owner as long as it's activity-logged; everyone stays see-all and toggles to Mine. Gated per-agency via `Agency.inHouseProgressionEnabled`.

**LIVE PROD (2026-11-06):** backend + enablement shipped.
- **P0** `c2628092` — schema: `Agency.inHouseProgressionEnabled` + `User.isInHouseProgressor` (migration `20261106120000_in_house_progression`, applied prod via build migrate deploy + staging via node).
- **P1** `b48583f1` — `txWhere` Mine branch = `OR [{agentUserId},{assignedUserId}]` ([lib/services/agent.ts] ~L108). Universal + harmless (other agencies' self-managed files have null assignee). A progressor's Mine now shows assigned sales.
- **P2** `b7005810` — `assignUserAction` opened to agency users on their own self-managed file when the agency is enabled + assignee is `isInHouseProgressor` (pool); `reassignAgentAction` opened to negotiators in enabled agencies. Both gated + already log activity. ([app/actions/transactions.ts])
- **P5 data** — Boardwalk (`cd56ae75c487eaa6d38e974a5`) `inHouseProgressionEnabled=true`; Laura + Ruby `isInHouseProgressor=true`. (DB only, no code.)

- **P2 UI** `d9542f29` — "set/change progressor" control on self-managed file pages ([components/transaction/AssignProgressorControl.tsx] → `assignUserAction`; helper `listInHouseProgressors` in [lib/services/agency-team.ts]; mounted in [app/agent/transactions/[id]/layout.tsx] agentSlot, gated `inHouseEnabled`).
- **P3** `48f46d7d` (+ type fix `04eadd29`) — new-sale pickers in [components/transactions-v2/NewSaleFlow.tsx]: "Who agreed this?" (agentUserId, open to any agency user) + "Who's progressing it?" (assignedUserId, pool, optional/"decide later"). `createTransactionAction` accepts `inHouseProgressorId`, opens the owner override for enabled agencies, validates the progressor to the pool. Props threaded from [app/agent/transactions/new/page.tsx]; FormFields field in [components/transactions-v2/form/types.ts].

**ALL LIVE PROD (pushed 2026-11-06).** Feature complete.

**P4 (unassigned pile) — DROPPED** by founder: progressor/CM are selected at add-sale stage, so no pile needed.

**P6 display surfaces — LIVE PROD (pushed 2026-11-06), Option B (always show both; empty progressor = "Not assigned yet"):**
- P6a `fcab1e4b` — file-page Agent card: two entries (Client manager + Progressor) w/ UserAvatar ([AgentFileSidebar.tsx] + [SidebarPanel.tsx]; props `inHouseProgressor`/`inHouseProgressorName`/`inHouseProgressorImage` — note existing `progressorName` prop is the progression-BUSINESS name, don't collide).
- P6b `9c7c77ea` — Files list "Handled by" (self-gated on assignedUser presence, two Person rows) + file hero "Managing this file" (CM + Progressor). [TransactionRowView.tsx], [PropertyHero.tsx], layout pass.
- P6c `55064374` — Completions row shows CM + progressor ([CompletionFileRowView.tsx] + completions queries in [lib/services/agent.ts] now fetch agentUser + serviceType + agency.inHouseProgressionEnabled).

**SEPARATION (founder concern, verified):** gated 3 ways everywhere — `inHouseProgressionEnabled` (Boardwalk) AND `serviceType==="self_managed"` AND `!isInternalStaff`. Internal lanes (`internalMode` admin_all/assigned) resolve FIRST in txWhere, untouched. Fees: self_managed → "Free" is checked BEFORE the assignedUser branch, so no TSP progressor-fee misfire. A Boardwalk file's assignedUserId is a negotiator's id, never a TSP progressor's. Nothing internal-gated is exposed.

**Caveat (still true):** Boardwalk's existing migrated sales have Laura/Ruby in `agentUserId` (owner), not `assignedUserId`. New sales set it right via the pickers; existing files need re-attribution via the file-page controls (change owner → real CM; set progressor → Laura/Ruby).

**Note:** pre-commit tsc is now **warn-only** (doesn't block) — verify tsc manually before pushing. See [[feedback_icon_work_commit_isolation]], [[reference_deploy_db_architecture]], [[reference_bulk_agency_team_onboarding]].
