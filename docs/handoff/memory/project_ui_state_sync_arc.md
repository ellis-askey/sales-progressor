---
name: project_ui_state_sync_arc
description: UI state-sync audit + 5 proper fixes committed on staging (unpushed 2026-09-07); awaiting push+staging test; 3 deferrals noted
metadata: 
  node_type: memory
  type: project
  originSessionId: 73d6f1e0-7d79-4689-a1ed-bb64a361be4f
---

Forensic repo-wide audit of "action succeeds but some visible UI stays stale until refresh" → `docs/UI_STATE_SYNCHRONISATION_AUDIT.md` (root causes RC1–RC6, mutation→UI map, ranked fixes). Then 5 proper fixes, each its own commit, on `staging`, **UNPUSHED as of 2026-09-07** (per [[feedback_no_auto_push]]). All tsc-clean via pre-commit hook. Not runtime-clicked (leave for Ellis on staging per [[feedback_simple_git_flow]]).

The systemic root cause: `revalidatePath(pathname, "page")` doesn't re-run the `/agent` **layout**, and two surfaces (manual to-dos, chains) mutate via bare `/api/*` route handlers that revalidate nothing.

Fixes committed:
1. **to-do badge** — moved manual-task create/update/delete off `/api/manual-tasks/*` onto server actions in `app/actions/manual-tasks.ts` that `revalidatePath("/agent","layout")`; deleted `/api/manual-tasks/[id]/route.ts`, trimmed collection route to GET. Auth/Law-7 guard ported verbatim.
2. **profile name** — DB-source the display name in `resolveAgentSession`/`AgentShell` (was JWT `session.user.name`, stale till re-login); `updateProfileAction` now revalidates the layout.
3. **portal docs** — delete/share actions → portal `"layout"` scope; upload route adds a layout revalidate; `PortalDocumentsTab` router.refresh() after upload.
4. **bell** — server-backed cleared-at baseline on `User.agentPreferences.agentBellClearedAt` (was per-device localStorage that zeroed history on a fresh device); `markAgentBellReadAction`.
5. **chains** — `fetchChainAndRefresh` wrapper (refetch + router.refresh) at every ChainDrawer post-mutation site + `ViewChainButton.handleNodeSaved`. Did NOT convert `/api/chains/**` to actions (left to the planned [[project_chain_overhaul]]).

Deferred / flagged (NOT done):
- **Updates page still doesn't clear the bell** — a UX decision, needs Ellis's call.
- **chains full route→action conversion** — belongs with the chain overhaul.
- **Doc drift**: `docs/reference/AGENT_SECURITY.md` + `docs/security-audit/permissions-map.md` still describe the deleted `/api/manual-tasks/[id]` endpoint.
- **Out-of-scope but surfaced (Law 10)**: `updateAgencyChasePolicy` (`app/actions/automation.ts:528-534`) appears to `updateMany` **global** `ReminderRule` rows, not per-agency — potential cross-tenant write bleed. Needs a prod schema/data check.
