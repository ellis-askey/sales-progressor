---
name: project_boardwalk_migrate_sale
description: "Boardwalk self-service Migrate Sale feature — ships dark behind MIGRATE_SALE_AGENCY_IDS; built on staging, not go-live yet"
metadata: 
  node_type: memory
  type: project
  originSessionId: 4ee1519d-d6f7-4c61-b0d6-c20ed6d47340
---

Self-service **Migrate Sale** for Boardwalk Property Co — import an existing in-progress sale (file + backdated historical milestones) SILENTLY. Built on `staging` 2026-11-01, **ships dark**, not yet runtime-tested end to end.

**Gating (ships dark):** `lib/agency-features/migrate-sale.ts` → `canMigrateSale(session)` reads env `MIGRATE_SALE_AGENCY_IDS` (comma-separated DB agency ids; empty = off for all). One helper gates nav + page + action. Agency-id based, never name. Set the var in Vercel once Boardwalk's agency id exists.

**Key files:** page `app/agent/transactions/migrate/page.tsx`; flow `components/transactions-v2/MigrateSaleFlow.tsx` (reuses HeroCard + Stage1Fields + Stage2Sections + FormChainSection + `/api/agent/memo-parse`); grid `components/transactions-v2/migrate/MilestoneHistoryGrid.tsx` (reuses `lib/milestone-sections` + `computeAutoNrCodes`); action `app/actions/migrate-sale.ts` `migrateBoardwalkSaleAction`; shared silent writer `lib/services/migrate-milestones.ts` `applyMigratedMilestoneCompletions` (extracted from admin `migrateCompleteMilestonesAction`, which now calls it). Nav entry added in `AgentShell` above "New sale", gate passed from `app/agent/layout.tsx`.

**Silent-import mechanism (two layers):** (1) file imported with `clientEmailsPaused: true` — the exact field the weekly-update + client-chase crons read — so no client comms until the team clears it from the file's Email settings (deliberate activation). (2) new column `migratedAt` (import instant) — `computeAnchorDate` (extracted to pure `lib/services/chase-anchor.ts`) and the solicitor-chase anchor FLOOR migrated files to it, so historical `completedAt` is preserved but no retrospective chase fires. Historical ticks written directly (bypass `completeMilestone`/`confirmMilestoneAction` where all email/push/invite/completion-pack live) → no comms. `completerId: null` → "Auto-confirmed", no misleading attribution. Legacy admin-migrated files have `migratedAt=null` → unchanged; ordinary sales untouched.

**Reliability:** idempotent via `migrationIdempotencyKey @unique` (retry/double-submit resolves to same file; P2002 race caught); `migrationFinalizedAt` stamped last → partial import is resumable, never reports false success. Reuses `findFirstPairwiseConflict` dedupe + duplicate-address guard + `createChainV2` (chain linked but invites NOT auto-sent). Prereq-validated (DIRECT_PREREQUISITES) server-side.

**Schema migration** `20261101120000_boardwalk_migration_fields` (migratedAt, migrationIdempotencyKey, migrationFinalizedAt + unique index) — additive, `IF NOT EXISTS`, **applied to STAGING via pg over the pooler** (direct host IPv6-only, `migrate`/`db execute --schema` both hit the unreachable 5432). NOT recorded in staging `_prisma_migrations` (idempotent so `migrate deploy` is still safe). **Prod: run `migrate deploy` before code.**

**Go-live steps (see docs/active/ELLIS_MANUAL_TODO.md):** set env var; apply prod migration first; locally restart dev server + `npx prisma generate` (engine DLL was EPERM-locked during build so runtime engine lacks the 3 new columns until regenerated — Vercel regenerates on build automatically). Verified: tsc clean, 37 tests pass (7 new anchor tests), silent path has zero comms calls. See [[reference_deploy_db_architecture]] [[reference_elevra_db_ipv6]] [[feedback_dev_preview_before_approval]].
