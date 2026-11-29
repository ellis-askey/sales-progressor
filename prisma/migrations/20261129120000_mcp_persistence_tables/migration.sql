-- MCP (Connected Intelligence) persistence tables — PRODUCTION migration.
--
-- PURPOSE: creates the four MCP persistence tables (McpApproval, McpIdempotencyKey,
-- McpIntegrationAudit, McpConfirmationEffect) as first-class relations, plus their CHECK
-- constraints, restricted-role GRANTs, RLS policies and the self-approval guard trigger.
-- These were previously raw-SQL tables applied out-of-band; they are now Prisma models
-- (prisma/schema.prisma) so the staging `prisma db push` keeps them, and this authored
-- migration is the PRODUCTION (`prisma migrate deploy`) path (Law 3: staging first).
--
-- STATUS: NOT applied to production. Prepared 2026-11-29. The CREATE TABLE + index SQL is
-- exactly what Prisma generates for the models (no schema drift); the CHECK/GRANT/RLS/
-- trigger layer (which Prisma cannot express) is appended below.
--
-- ORDERING / ASSUMPTION: the restricted role `tsp_mcp` and the BYPASSRLS app role
-- (`postgres`, which OWNS these tables) must already exist — created by the earlier MCP
-- roles + canonical-RLS migration in the prod-promotion sequence. The GRANT/RLS block is
-- GUARDED so that if `tsp_mcp` is absent (e.g. a fresh dev DB), the tables are still
-- created and only the restricted-role security is skipped — never a hard failure.
-- Tables are owned by the migration role (`postgres`, BYPASSRLS), so no app-role GRANT is
-- needed (it owns them + bypasses RLS). No `tsp_app` dev role is referenced.

-- CreateTable
CREATE TABLE "McpApproval" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "agency_id" TEXT NOT NULL,
    "sale_id" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "state_version" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'proposed',
    "display" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "confirmed_at" TIMESTAMPTZ(6),
    "confirmed_by_user_id" TEXT,
    "rejected_at" TIMESTAMPTZ(6),
    "executed_at" TIMESTAMPTZ(6),

    CONSTRAINT "McpApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpIdempotencyKey" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "agency_id" TEXT NOT NULL,
    "result_summary" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "McpIdempotencyKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpIntegrationAudit" (
    "id" TEXT NOT NULL,
    "correlation_id" TEXT NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "agency_id" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "action" TEXT,
    "sale_id" TEXT,
    "outcome" TEXT NOT NULL,
    "result_summary" TEXT,
    "before_value" JSONB,
    "after_value" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "McpIntegrationAudit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpConfirmationEffect" (
    "id" TEXT NOT NULL,
    "confirmation_key" TEXT NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "milestone_code" TEXT NOT NULL,
    "counterpart_code" TEXT,
    "side" TEXT NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "agency_id" TEXT NOT NULL,
    "effect_kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "claimed_at" TIMESTAMPTZ(6),
    "claim_token" TEXT,
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "McpConfirmationEffect_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mcp_approval_actor_idx" ON "McpApproval"("actor_user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "McpIdempotencyKey_key_key" ON "McpIdempotencyKey"("key");

-- CreateIndex
CREATE INDEX "mcp_audit_actor_idx" ON "McpIntegrationAudit"("actor_user_id", "created_at");

-- CreateIndex
CREATE INDEX "mcp_audit_corr_idx" ON "McpIntegrationAudit"("correlation_id");

-- CreateIndex
CREATE INDEX "mcp_cfx_pending_idx" ON "McpConfirmationEffect"("status", "claimed_at", "created_at");

-- CreateIndex
CREATE INDEX "mcp_cfx_key_idx" ON "McpConfirmationEffect"("confirmation_key");

-- CreateIndex
CREATE UNIQUE INDEX "mcp_cfx_confirmation_effect_key" ON "McpConfirmationEffect"("confirmation_key", "effect_kind");

-- CHECK constraints (not expressible in Prisma; preserved from the original DDL) ---------
ALTER TABLE "McpApproval"
  ADD CONSTRAINT "mcp_approval_status_check"
  CHECK (status IN ('proposed','approved','rejected','expired','executed'));
ALTER TABLE "McpConfirmationEffect"
  ADD CONSTRAINT "mcp_cfx_status_check"
  CHECK (status IN ('pending','done','failed','held'));

-- Row-level security (always enabled; policies/grants applied only when tsp_mcp exists) --
ALTER TABLE "McpApproval" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "McpIdempotencyKey" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "McpIntegrationAudit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "McpConfirmationEffect" ENABLE ROW LEVEL SECURITY;

-- Claude-cannot-self-approve guard (SECURITY DEFINER; session_user-gated). The role name
-- is a string literal in the body, so this is safe to create even if the role is absent.
CREATE OR REPLACE FUNCTION mcp_approval_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $fn$
BEGIN
  IF session_user = 'tsp_mcp' AND NEW.status = 'approved' THEN
    RAISE EXCEPTION 'MCP cannot approve its own action — human confirmation is required';
  END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS mcp_approval_guard_trg ON "McpApproval";
CREATE TRIGGER mcp_approval_guard_trg
BEFORE INSERT OR UPDATE ON "McpApproval"
FOR EACH ROW EXECUTE FUNCTION mcp_approval_guard();

-- Restricted-role GRANTs + RLS policies — guarded so a DB without tsp_mcp still migrates
-- (tables created; restricted-role security skipped until the role exists).
DO $guard$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tsp_mcp') THEN
    -- Grants (capability model): approval RW, idempotency append+read, audit INSERT-only,
    -- effect-ledger create+read (no UPDATE/DELETE — only the privileged runner drives it).
    EXECUTE 'GRANT SELECT, INSERT, UPDATE ON "McpApproval" TO tsp_mcp';
    EXECUTE 'GRANT SELECT, INSERT ON "McpIdempotencyKey" TO tsp_mcp';
    EXECUTE 'GRANT INSERT ON "McpIntegrationAudit" TO tsp_mcp';
    EXECUTE 'GRANT SELECT, INSERT ON "McpConfirmationEffect" TO tsp_mcp';

    -- Each MCP user sees/affects only its OWN approvals / idempotency / effect rows,
    -- keyed on the transaction-local app.* GUCs the restricted client sets.
    EXECUTE 'DROP POLICY IF EXISTS mcp_approval_self ON "McpApproval"';
    EXECUTE 'CREATE POLICY mcp_approval_self ON "McpApproval" FOR ALL TO tsp_mcp
             USING (current_setting(''app.mcp'', true) = ''1'' AND actor_user_id = current_setting(''app.user_id'', true))
             WITH CHECK (current_setting(''app.mcp'', true) = ''1'' AND actor_user_id = current_setting(''app.user_id'', true))';

    EXECUTE 'DROP POLICY IF EXISTS mcp_idem_self ON "McpIdempotencyKey"';
    EXECUTE 'CREATE POLICY mcp_idem_self ON "McpIdempotencyKey" FOR ALL TO tsp_mcp
             USING (current_setting(''app.mcp'', true) = ''1'' AND actor_user_id = current_setting(''app.user_id'', true))
             WITH CHECK (current_setting(''app.mcp'', true) = ''1'' AND actor_user_id = current_setting(''app.user_id'', true))';

    -- INSERT-only audit: no USING (no read/update/delete visibility), WITH CHECK ties the
    -- row to the acting user. Combined with the INSERT-only grant: append but never read/alter.
    EXECUTE 'DROP POLICY IF EXISTS mcp_audit_insert ON "McpIntegrationAudit"';
    EXECUTE 'CREATE POLICY mcp_audit_insert ON "McpIntegrationAudit" FOR INSERT TO tsp_mcp
             WITH CHECK (current_setting(''app.mcp'', true) = ''1'' AND actor_user_id = current_setting(''app.user_id'', true))';

    EXECUTE 'DROP POLICY IF EXISTS mcp_cfx_self ON "McpConfirmationEffect"';
    EXECUTE 'CREATE POLICY mcp_cfx_self ON "McpConfirmationEffect" FOR ALL TO tsp_mcp
             USING (current_setting(''app.mcp'', true) = ''1'' AND actor_user_id = current_setting(''app.user_id'', true))
             WITH CHECK (current_setting(''app.mcp'', true) = ''1'' AND actor_user_id = current_setting(''app.user_id'', true))';
  END IF;
END $guard$;
