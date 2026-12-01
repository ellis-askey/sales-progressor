// lib/mcp/db/mcp-persistence.ts
//
// I-4: persistent approval / idempotency / integration-audit tables for the MCP
// layer, applied to the ISOLATED dev DB only (the harness runs this after the real
// schema + canonical RLS). Additive — it touches nothing in the real schema; the
// same DDL is mirrored as an authored migration file for the eventual prod path
// (docs/active/connected-intelligence/migrations), which is NOT applied here.
//
// Capability model for the restricted tsp_mcp role:
//   • McpApproval          — INSERT (proposed) + SELECT + UPDATE, but a TRIGGER
//                            forbids tsp_mcp setting status='approved' (only the
//                            authenticated confirm path, running as tsp_app, may),
//                            so Claude can never approve its own action.
//   • McpIdempotencyKey     — INSERT + SELECT; the UNIQUE(key) stops double-execute.
//   • McpIntegrationAudit   — INSERT ONLY. No SELECT / UPDATE / DELETE grant, so the
//                            MCP role cannot read, modify or delete audit history.
// RLS binds approvals/idempotency to the acting user; audit insert is WITH CHECK
// bound to the acting user. All keyed to the transaction-local app.* GUCs.

import { MCP_DB_ROLE, APP_DB_ROLE } from "@/lib/mcp/db/canonical-rls";

export const MCP_PERSISTENCE_SQL = `
CREATE TABLE IF NOT EXISTS "McpApproval" (
  id                 text PRIMARY KEY,
  action             text NOT NULL,
  actor_user_id      text NOT NULL,
  agency_id          text NOT NULL,
  sale_id            text NOT NULL,
  payload_hash       text NOT NULL,
  state_version      text NOT NULL,
  status             text NOT NULL DEFAULT 'proposed'
                       CHECK (status IN ('proposed','approved','rejected','expired','executed')),
  -- The immutable, human-readable rendering of EXACTLY the action bound to this
  -- approval (property, sender/recipient/subject/body/signature for email; milestone +
  -- downstream effects for a confirmation). Written once at preview time from the SAME
  -- inputs that produced payload_hash, so the approval page shows precisely what will
  -- execute — never AI-supplied display that could differ from the bound payload.
  display            jsonb,
  -- The originating MCP connection (McpOAuthGrant.id). NULL = legacy/user-bound. New approvals are bound
  -- to it; execution requires a matching connection, and connection revocation expires outstanding ones.
  grant_id           text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  expires_at         timestamptz NOT NULL,
  confirmed_at       timestamptz,
  confirmed_by_user_id text,
  rejected_at        timestamptz,
  executed_at        timestamptz
);
-- Additive column for environments where the table predates connection-binding (idempotent).
ALTER TABLE "McpApproval" ADD COLUMN IF NOT EXISTS grant_id text;
CREATE INDEX IF NOT EXISTS mcp_approval_actor_idx ON "McpApproval" (actor_user_id, status);
CREATE INDEX IF NOT EXISTS mcp_approval_grant_idx ON "McpApproval" (grant_id, status);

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

-- Completion-package slice 3: the per-EFFECT ledger for a confirmed milestone's
-- post-commit SYSTEM side effects (status flip, chain notifications, onward cascade,
-- celebration, Command Centre events, the client notification). One row per
-- (confirmation, effect kind). Created INSIDE the restricted confirm transaction
-- (so the ledger is atomic with the confirmation — if the confirm rolls back, the
-- effects do not exist; if it commits, they are durably queued). Processed by the
-- PRIVILEGED confirmation-effects runner (tsp_app): inline immediately after commit,
-- and swept hourly by the EXISTING outbound drain as the recovery path. Each row is
-- claimed (claimed_at + claim_token, atomic FOR UPDATE SKIP LOCKED) so concurrent
-- runners never process the same effect; retryable effects back off up to a bound
-- then reach the terminal 'failed' state (discoverable, manually recoverable); the
-- external send is at-most-once (done recorded before the irreversible send).
-- UNIQUE(confirmation_key, effect_kind) makes effect creation idempotent, so a
-- duplicate/retried confirmation never enqueues a second effect set.
CREATE TABLE IF NOT EXISTS "McpConfirmationEffect" (
  id               text PRIMARY KEY,
  confirmation_key text NOT NULL,   -- stable per confirmation: confirm:<saleId>:<code>
  transaction_id   text NOT NULL,
  milestone_code   text NOT NULL,
  counterpart_code text,            -- the bilateral counterpart completed in the same confirm, if any
  side             text NOT NULL,
  actor_user_id    text NOT NULL,
  agency_id        text NOT NULL,
  effect_kind      text NOT NULL,
  status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','failed','held')), -- 'held' = external effect intercepted (ADR-021)
  attempts         int  NOT NULL DEFAULT 0,
  claimed_at       timestamptz,
  claim_token      text,
  last_error       text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (confirmation_key, effect_kind)
);
-- Sweep query support: oldest unfinished work, and per-confirmation inline runs.
CREATE INDEX IF NOT EXISTS mcp_cfx_pending_idx ON "McpConfirmationEffect" (status, claimed_at, created_at);
CREATE INDEX IF NOT EXISTS mcp_cfx_key_idx ON "McpConfirmationEffect" (confirmation_key);

-- Grants (restricted role) ----------------------------------------------------
GRANT SELECT, INSERT, UPDATE ON "McpApproval" TO ${MCP_DB_ROLE};
GRANT SELECT, INSERT ON "McpIdempotencyKey" TO ${MCP_DB_ROLE};
GRANT INSERT ON "McpIntegrationAudit" TO ${MCP_DB_ROLE}; -- INSERT ONLY: no read/modify/delete
-- The restricted role only CREATES effect rows (inside the confirm tx) + may read its
-- own. Claiming / updating / executing is the PRIVILEGED runner's job (tsp_app), so no
-- UPDATE/DELETE grant to tsp_mcp — it cannot drive its own side effects.
GRANT SELECT, INSERT ON "McpConfirmationEffect" TO ${MCP_DB_ROLE};

-- The application / authorization-server role (BYPASSRLS): manages the confirm
-- transition on approvals and reads the audit history for the future agency-facing
-- integration-activity interface. (Created after the I-1 blanket grant, so granted
-- explicitly here.)
GRANT SELECT, INSERT, UPDATE, DELETE ON "McpApproval" TO ${APP_DB_ROLE};
GRANT SELECT, INSERT, UPDATE, DELETE ON "McpIdempotencyKey" TO ${APP_DB_ROLE};
GRANT SELECT, INSERT ON "McpIntegrationAudit" TO ${APP_DB_ROLE};
-- The privileged runner drives the effect ledger: claim, execute, mark done/failed.
GRANT SELECT, INSERT, UPDATE, DELETE ON "McpConfirmationEffect" TO ${APP_DB_ROLE};

-- RLS: each MCP user sees/affects only its OWN approvals + idempotency rows -----
ALTER TABLE "McpApproval" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_approval_self ON "McpApproval";
CREATE POLICY mcp_approval_self ON "McpApproval" FOR ALL TO ${MCP_DB_ROLE}
USING (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true))
WITH CHECK (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true));

ALTER TABLE "McpIdempotencyKey" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_idem_self ON "McpIdempotencyKey";
CREATE POLICY mcp_idem_self ON "McpIdempotencyKey" FOR ALL TO ${MCP_DB_ROLE}
USING (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true))
WITH CHECK (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true));

ALTER TABLE "McpIntegrationAudit" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_audit_insert ON "McpIntegrationAudit";
-- INSERT-only policy: no USING (no SELECT/UPDATE/DELETE visibility), WITH CHECK ties
-- each row to the acting user. Combined with the INSERT-only grant, the MCP role can
-- append audit but never read, change or remove it.
CREATE POLICY mcp_audit_insert ON "McpIntegrationAudit" FOR INSERT TO ${MCP_DB_ROLE}
WITH CHECK (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true));

-- Effect ledger RLS: the restricted role may create/read only its OWN confirmation's
-- effect rows (keyed to the acting user). It has no UPDATE/DELETE grant, so it can
-- never claim, re-drive or clear its own side effects — only the privileged runner can.
ALTER TABLE "McpConfirmationEffect" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_cfx_self ON "McpConfirmationEffect";
CREATE POLICY mcp_cfx_self ON "McpConfirmationEffect" FOR ALL TO ${MCP_DB_ROLE}
USING (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true))
WITH CHECK (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true));

-- Claude-cannot-self-approve guard: tsp_mcp may move an approval to 'executed' (or
-- 'expired'), but NEVER to 'approved' — only the authenticated confirm path (which
-- runs as a non-tsp_mcp role) may. Enforced at the database, independent of app code.
CREATE OR REPLACE FUNCTION mcp_approval_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF session_user = '${MCP_DB_ROLE}' AND NEW.status = 'approved' THEN
    RAISE EXCEPTION 'MCP cannot approve its own action — human confirmation is required';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS mcp_approval_guard_trg ON "McpApproval";
CREATE TRIGGER mcp_approval_guard_trg
BEFORE INSERT OR UPDATE ON "McpApproval"
FOR EACH ROW EXECUTE FUNCTION mcp_approval_guard();

-- OAuth CONTROL-PLANE tables (McpOAuthClient / McpOAuthGrant, ADR-026) are managed ONLY
-- by the app/authorization-server role, never by the tool-calling restricted role. They
-- hold client registrations + hashed codes/refresh handles — not tenant data. The
-- restricted role is given NO grant (default-deny), and we REVOKE explicitly for defence
-- in depth, so a compromised MCP tool path cannot read or forge OAuth material. (These
-- tables are created by Prisma; this runs after db push, so they exist.)
REVOKE ALL ON "McpOAuthClient" FROM ${MCP_DB_ROLE};
REVOKE ALL ON "McpOAuthGrant" FROM ${MCP_DB_ROLE};
`;
