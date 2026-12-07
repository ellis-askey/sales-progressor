---
name: project_platform_updates_feature
description: "Platform Updates / \"What's new\" feature — founder-curated feed; phased build"
metadata: 
  node_type: memory
  type: project
  originSessionId: 30cf6c42-6dfd-4180-b25a-af6fcf934af6
---

A founder-curated "What's new" feed. Managed in the Command Centre, viewed in the agent app, nothing public until Ellis publishes. Three-phase plan (proposal artifact approved). Reuses: Critique review pattern, critique-storage image pattern, Command content-drafter (Phase 3), notification-bell "seen" stamp (Phase 2), Vercel deploy webhook + `Deployment` table (Phase 3).

**Phase 1 — DONE, committed `6499ef02` on staging, NOT pushed.** Founder-only management, no agent surface.
- `PlatformUpdate` table + enums `PlatformUpdateCategory` (new_feature/improvement/moved), `PlatformUpdateStatus` (draft/published), `PlatformUpdateAudience` (everyone/agency_staff/progression_business/tsp_internal). Born Hidden (status default draft); audience default everyone; `technicalSummary` internal-only, never served; `sourceShas[]` reserved for Phase 3.
- Migration `20261112140000_add_platform_update` applied+verified on STAGING via the pooler (`pg`, direct 5432 host is IPv6-unreachable here). Prod gets it on deploy: `scripts/vercel-db-deploy.mjs` runs `prisma migrate deploy` on prod builds, `db push --accept-data-loss` on preview/staging builds.
- `/command/(protected)/updates` page + `components/command/platform-updates/PlatformUpdatesManager.tsx` (create/edit/publish/hide/delete, private signed-URL screenshots). Actions in `app/actions/platform-updates.ts` all re-assert `hasSuperAdminPowers`. Storage `lib/command/platform-update-storage.ts` (private `platform-update-images` bucket, auto-creates). Nav item in CommandSidebar System section.

**Phase 2 — approved in principle, NOT authorised to build yet.** Agent-facing What's New page + sidebar item + unread dot. Ellis's hard rules:
- Visibility is **server-side**: nav item, page AND unread dot appear ONLY when ≥1 **published** update relevant to the current viewer exists; 0 → feature fully invisible (no nav, no dot, no page). Drafts/hidden NEVER count.
- Publish → visible immediately; hide → disappears from public page AND unread counts immediately.
- `whatsNewSeenAt` = JSON key in `User.agentPreferences` (no schema change), mirror `markAgentBellReadAction`; dot clears only on opening the page, never on navigate-away.

**Phase 2 REFINED requirement (Ellis, 2026-11-12) — audience:** "Everyone" must NOT blanket-send the same announcement to buyers, sellers, agents and progressors. Need sensible targeting by **actual platform roles**. Portals (buyer/seller) are OUT of v1 entirely, so v1 "everyone" = all agent-app users; but agency staff vs progression business vs TSP internal must be individually targetable. Revisit the "everyone" label/semantics in Phase 2 so it reads as "all app users", never portal clients.

**Phase 3 — DONE, committed `a4ef661d` on staging, NOT pushed.** Auto-draft Platform Updates from PRODUCTION releases. Approach: GitHub API + production-triggered (Ellis approved both).
- NOTE: the Vercel deploy webhook (`app/api/webhooks/vercel-deploy`) was never configured — `Deployment` table is EMPTY. So Phase 3 does NOT use it. Instead: a cron `/api/cron/platform-update-drafts` (`*/15`) reads the live prod commit from its OWN `VERCEL_GIT_COMMIT_SHA` at runtime (so it only ever sees successfully-deployed production; no build-script change needed).
- Flow: cron (prod only, guarded by `VERCEL_ENV==="production"`) → dedup via `ProcessedRelease.sha` (unique; one release processed once) → GitHub compare(lastProcessedSha..headSha) via read-only `GITHUB_TOKEN` → deterministic noise filter (`lib/platform-updates/classify.ts`: chore/docs/test/ci/build/style/merge/deps/wip) BEFORE AI → Haiku (`lib/platform-updates/auto-draft.ts`, callClaude) groups commits into features, judges user-facing impact (fix/refactor CAN qualify), skips internal/security/infra → creates HIDDEN drafts (status=draft, origin=auto, sourceReleaseSha, sourceShas, raw commits in technicalSummary never shown).
- Safety: GitHub error → retry next run (no record, no AI cost); AI error/no-token → recorded-or-skip appropriately; all wrapped + Sentry; cron always 200; **never publishes**; automation only INSERTs so edits never overwritten; Dismiss = soft (dismissedAt). First cron run sets a baseline (0 drafts).
- Schema: PlatformUpdate += origin/sourceReleaseSha/dismissedAt; new `ProcessedRelease` dedup table + `PlatformUpdateOrigin` enum. Migration `20261112150000_platform_update_automation` applied+verified on staging.
- Command Centre manager: "Auto" badge + Dismiss + "awaiting review" banner.
- **MANUAL STEP (Ellis):** add read-only fine-grained `GITHUB_TOKEN` (contents:read, sales-progressor only) to Vercel Production — see [[project_platform_updates_feature]] + docs/active/ELLIS_MANUAL_TODO.md. Without it the automation no-ops safely.
- Verified (headless): real-Haiku grouping (3 commits→1), fix kept/refactor+security+chore excluded, sensible audiences, hidden-by-default, dedup, dismiss, prod-only guard. NEEDS PROD verification: live GitHub fetch + full end-to-end on a real prod deploy (requires token + deploy).

**Local dev gotcha:** `prisma generate` EPERMs while the `next dev` server (:3001) holds the engine DLL — stop the dev server, generate, restart. See [[feedback_prisma_generate]].

Related: [[reference_agent_security]], [[feedback_no_auto_push]], [[project_critiques_281_300]].
