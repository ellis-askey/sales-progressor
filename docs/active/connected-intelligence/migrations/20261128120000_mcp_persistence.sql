-- Connected Intelligence — I-4 additive migration: MCP persistence tables.
--
-- STATUS: authored 2026-11-28. Applied to the ISOLATED dev DB ONLY (via the
-- embedded-postgres harness, lib/mcp/db/mcp-persistence.ts). NOT applied to staging
-- or production. When the pilot reaches a real database, this is the additive
-- migration to apply (Law 3: staging first, then prod) — it creates only NEW tables
-- and touches nothing in the existing schema, so existing application behaviour is
-- unchanged. The RLS policies + grants + the self-approval guard trigger are
-- role-specific (tsp_mcp) and live alongside the table DDL in mcp-persistence.ts;
-- the production wiring of the restricted role is a separate, later, approved step.
--
-- This file is the human-authored record of the additive DDL. The canonical,
-- executed source in dev is MCP_PERSISTENCE_SQL (kept in sync by hand; both are
-- additive CREATE TABLE IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS "McpApproval" (
  id                   text PRIMARY KEY,
  action               text NOT NULL,
  actor_user_id        text NOT NULL,
  agency_id            text NOT NULL,
  sale_id              text NOT NULL,
  payload_hash         text NOT NULL,
  state_version        text NOT NULL,
  status               text NOT NULL DEFAULT 'proposed'
                         CHECK (status IN ('proposed','approved','rejected','expired','executed')),
  created_at           timestamptz NOT NULL DEFAULT now(),
  expires_at           timestamptz NOT NULL,
  confirmed_at         timestamptz,
  confirmed_by_user_id text,
  executed_at          timestamptz
);
CREATE INDEX IF NOT EXISTS mcp_approval_actor_idx ON "McpApproval" (actor_user_id, status);

CREATE TABLE IF NOT EXISTS "McpIdempotencyKey" (
  id             text PRIMARY KEY,
  key            text NOT NULL UNIQUE,
  actor_user_id  text NOT NULL,
  agency_id      text NOT NULL,
  result_summary text,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "McpIntegrationAudit" (
  id             text PRIMARY KEY,
  correlation_id text NOT NULL,
  actor_user_id  text NOT NULL,
  agency_id      text NOT NULL,
  tool           text NOT NULL,
  action         text,
  sale_id        text,
  outcome        text NOT NULL,
  result_summary text,
  before_value   jsonb,
  after_value    jsonb,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mcp_audit_actor_idx ON "McpIntegrationAudit" (actor_user_id, created_at);
CREATE INDEX IF NOT EXISTS mcp_audit_corr_idx ON "McpIntegrationAudit" (correlation_id);

-- Retention (proportionate, applied operationally — not in this DDL): approvals and
-- idempotency rows are short-lived operational records and may be pruned after a
-- bounded window (e.g. approvals 30 days past expiry/execution, idempotency keys 30
-- days). The integration audit is the durable history that backs the future
-- agency-facing integration-activity interface and is retained per the data-
-- retention policy; it stores correlation ids + outcomes + minimal before/after
-- values, NOT credentials, tokens, or full email bodies (write-amplification + PII
-- minimisation). No second audit system is needed — this table is that source.

-- ─────────────────────────────────────────────────────────────────────────────
-- ADDENDUM (2026-11-29, ADR-026) — OAuth control-plane tables for the IN-APP auth
-- server. `McpOAuthClient` (DCR registrations) and `McpOAuthGrant` (the authorize ->
-- code -> refresh CONNECTION record; codes + refresh handles stored SHA-256 hashed)
-- are added as PRISMA MODELS, so `prisma migrate` creates them (part A) — they are NOT
-- hand-authored here. This migration only records their ACCESS RESTRICTION: they are
-- authorization-server control-plane, so the restricted tsp_mcp role gets NO grant and
-- is explicitly revoked (defence in depth). Bounded retention: a scheduled cleanup
-- prunes expired/consumed grants and abandoned client registrations (DCR-growth guard).
-- Applied LOCALLY only for now; staging-first when Slice 5 lands.
--   REVOKE ALL ON "McpOAuthClient" FROM tsp_mcp;
--   REVOKE ALL ON "McpOAuthGrant"  FROM tsp_mcp;
