# Slice 5 — migration + schema-management integration (PROPOSAL, awaiting approval)

**Status:** Proposal only. **Do not execute without approval.** This is the final
completion-package item (#10): fold everything currently applied to the disposable dev
DB into the real Prisma migration / schema-management process so the integration is
*deployable*, staging-first (Law 3), with a clean rollback and no impact on existing
production functionality.

All prior boundaries remain: no commits/pushes/deploys/production changes are made by
this proposal; approval gates execution.

## 1. What currently lives ONLY on the dev DB (must be migrated)

Applied today by the post-`db push` DDL runners (`lib/mcp/db/canonical-rls.ts`,
`lib/mcp/db/mcp-persistence.ts`) against the embedded-postgres dev DB — **never** in
`schema.prisma` or a migration:

1. **Roles:** `tsp_mcp` (restricted, NOINHERIT, NOBYPASSRLS) and the app role mapping.
2. **MCP-owned tables:** `McpApproval`, `McpIdempotencyKey`, `McpIntegrationAudit`,
   `McpConfirmationEffect` (+ their indexes).
3. **RLS policies + GRANTs** for `tsp_mcp` on: `PropertyTransaction` (FOR ALL + write-
   guard trigger), the parent-visible child reads (`MilestoneCompletion`, `TransactionNote`,
   `OutboundMessage`, `ChaseTask`, `ReminderLog`, `Contact`, `TransactionHoldPeriod`),
   the confirmation-write FOR ALL set (`MilestoneCompletion`, `ReminderLog`, `ChaseTask`,
   `ClientChaseState`, `MilestoneProposal`, `MilestoneAvailabilityEvent`, `EnquiryTracker`,
   `Referral`, `ClientMoveInfo`), the I-6 comms tables (`OutboundEmailQueue`, `Agency`,
   `ProgressionBusiness`), the identity own-row `User` column grant, and the Mcp* table
   policies + the `mcp_approval_guard` / `mcp_pt_write_guard` triggers + the
   `mcp_chain_shared` view.
4. **Idempotency key already in prod schema:** `@@unique([emailType, sourceId, recipientContactId])`
   on `OutboundEmailQueue` is ALREADY in `schema.prisma` (no change needed — slice 3
   relies on it). Verify it is actually present in the staging/prod DB before relying on it.

## 2. Proposed migration shape

**A. Prisma-modelled tables (the Mcp* set).** Add the four `Mcp*` models to
`schema.prisma` so the generated client + `prisma migrate` own them. This produces a
standard additive migration (new tables only — zero change to existing tables/columns).
Draft DDL already exists at `migrations/20261128120000_mcp_persistence.sql`; reconcile
it with a `prisma migrate dev`-generated migration so the two don't drift.

**B. Role + RLS + GRANT + trigger + view (raw SQL migration).** These are not
expressible in `schema.prisma`, so they ship as a **hand-authored SQL migration** that
runs AFTER (A). It must be:
- **Idempotent** (`CREATE ROLE IF NOT EXISTS` via a `DO` block; `DROP POLICY IF EXISTS`
  before `CREATE POLICY`; `CREATE OR REPLACE` for functions/views) so a re-run is safe.
- **Enable RLS** on the listed existing tables. **Critical:** enabling RLS is a no-op for
  the existing app role because it is `BYPASSRLS` (production `postgres`/app role) — so
  existing production queries are unaffected. The policies only ever gate `tsp_mcp`.
- **Create `tsp_mcp`** with a password/secret provisioned via env (not committed).

**C. Order within the deploy:** (A) tables → (B) role+RLS+grants. The MCP server is
flag-gated OFF, so no code uses `tsp_mcp` until the flag flips — the migration can land
safely ahead of enabling the feature.

## 3. Staging-first sequencing (Law 3)

1. Land (A)+(B) as migrations on a branch; `prisma migrate deploy` to **staging** only.
2. Verify on staging: (i) existing app behaviour unchanged (run the full regression +
   a spot-check that ordinary milestone confirms/emails/reads work exactly as before —
   RLS is bypassed for the app role); (ii) `tsp_mcp` connects and is correctly fenced
   (re-run the dev verifiers' assertions against staging: cross-tenant refusal, write-
   guard, fail-closed); (iii) the `OutboundEmailQueue` contact-unique is present.
3. Only after staging sign-off: `prisma migrate deploy` to **production** (the feature
   still OFF). No `db push` to prod, ever (per the deploy-DB architecture).
4. Enable the MCP server behind its kill-switch flag as a SEPARATE, later step — not
   part of the migration.

## 4. Rollback

- **(A) tables:** additive + unused while the flag is off → rollback = `DROP TABLE` the
  four `Mcp*` tables (a down migration). No existing data depends on them.
- **(B) role/RLS/grants:** rollback = `DROP POLICY` the MCP policies, `REVOKE` the MCP
  grants, drop the triggers/view, `DROP ROLE tsp_mcp`. Because the app role is
  `BYPASSRLS`, dropping the policies cannot change app behaviour. A down migration script
  ships alongside.
- **Kill switch:** independent of the migration — the server flag OFF disables all MCP
  access instantly without touching schema.
- **Safety property:** at every step, the ONLY consumer of the new objects is the (still-
  off) MCP role, so rollback is low-risk and reversible.

## 5. Compatibility with existing production functionality

- **No existing table/column is altered** (only new `Mcp*` tables + RLS/grants on
  existing tables). The additive `skipRecipientContactIds` parameter + the drain recovery
  sweep are already in shipped code, default-off / best-effort — they do not change
  existing behaviour and are covered by the pre-existing regression baseline.
- **RLS on existing tables is inert for the app role** (BYPASSRLS), so production reads/
  writes are unaffected — this is the single most important compatibility guarantee and
  must be explicitly asserted on staging before prod.
- The `mcp_pt_write_guard` / `mcp_approval_guard` triggers are `session_user`-gated to
  `tsp_mcp`, so they `RETURN NEW` unchanged for every non-MCP writer.

## 6. Effect-ledger retention

`McpConfirmationEffect` grows ~6 rows per MCP confirmation; `McpIntegrationAudit` grows
per MCP action. Proposed policy (confirm the exact windows on approval):
- **`done` effects:** prune after **30 days** (they are post-execution bookkeeping; the
  business outcome lives in the real tables/events).
- **`failed` effects:** **retain until resolved** (the manual-recovery worklist), then
  prune 30 days after resolution.
- **`McpIntegrationAudit`:** retain longer (**≥ 1 year**) as the integration-activity
  record for the future agency-facing surface; archive/prune on a slower cadence.
- **Mechanism:** reuse an EXISTING scheduled job (e.g. the nightly rollup/cron) for the
  prune — **no new cron** without approval. A bounded `DELETE … WHERE status='done' AND
  updated_at < now() - interval '30 days'` on an indexed predicate.

## 7. What this slice does NOT include
- Enabling the MCP server in any environment (separate, later, flag-gated decision).
- The production OAuth authorization-server/hosting decision (ADR-002, roadmap 02/08).
- The live-server runtime hardening beyond the dev `server-only` shim (completion #5 is
  verified in dev via the e2e harness; a production RSC-safe runtime is part of the
  gateway build).

## 8. Acceptance gate for slice 5
Staging migration applied; full existing-functionality regression green on staging;
`tsp_mcp` isolation re-verified on staging; rollback scripts proven on staging; retention
job demonstrated; explicit production-deploy approval obtained. Only then → prod migrate.
