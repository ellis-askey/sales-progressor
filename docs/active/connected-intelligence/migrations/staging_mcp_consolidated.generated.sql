-- ============================================================================
-- CONSOLIDATED MCP STAGING MIGRATION (Slice 5 part B + persistence + operational)
-- GENERATED from lib/mcp/db/{mcp-persistence,canonical-rls}.ts by
-- scripts/mcp-emit-migration.ts — do NOT hand-edit; regenerate from source.
--
-- Apply only after the reviewed schema migrations, first on staging.
-- Never run db push on a shared database. Install the role, policies and
-- protected views in a single transaction. Verify before enabling a tenant.
-- Provision the role password separately through the secret store only.
--
-- SAFETY: enabling RLS is INERT for the app/pooled role because it is BYPASSRLS; the
-- policies only ever gate tsp_mcp. The restricted role is NOBYPASSRLS NOINHERIT LOGIN.
-- ============================================================================

BEGIN;
-- Create the restricted role if absent. Leave existing credentials unchanged.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tsp_mcp') THEN
    CREATE ROLE tsp_mcp WITH LOGIN NOBYPASSRLS NOINHERIT;
  END IF;
END
$$;
GRANT CONNECT ON DATABASE postgres TO tsp_mcp;
GRANT USAGE ON SCHEMA public TO tsp_mcp;

-- ---------------------------------------------------------------------------
-- (A) MCP-owned persistence tables + grants + RLS + the approval-guard trigger
--     + the OAuth control-plane REVOKE. Source: lib/mcp/db/mcp-persistence.ts
-- ---------------------------------------------------------------------------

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
GRANT SELECT, INSERT, UPDATE ON "McpApproval" TO tsp_mcp;
GRANT SELECT, INSERT ON "McpIdempotencyKey" TO tsp_mcp;
GRANT INSERT ON "McpIntegrationAudit" TO tsp_mcp; -- INSERT ONLY: no read/modify/delete
-- The restricted role only CREATES effect rows (inside the confirm tx) + may read its
-- own. Claiming / updating / executing is the PRIVILEGED runner's job (tsp_app), so no
-- UPDATE/DELETE grant to tsp_mcp — it cannot drive its own side effects.
GRANT SELECT, INSERT ON "McpConfirmationEffect" TO tsp_mcp;

-- The application / authorization-server role (BYPASSRLS): manages the confirm
-- transition on approvals and reads the audit history for the future agency-facing
-- integration-activity interface. (Created after the I-1 blanket grant, so granted
-- explicitly here.)
-- (dev app-role grant removed for staging: the postgres app role owns these tables)
-- (dev app-role grant removed for staging: the postgres app role owns these tables)
-- (dev app-role grant removed for staging: the postgres app role owns these tables)
-- The privileged runner drives the effect ledger: claim, execute, mark done/failed.
-- (dev app-role grant removed for staging: the postgres app role owns these tables)
-- RLS: each MCP user sees/affects only its OWN approvals + idempotency rows -----
ALTER TABLE "McpApproval" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_approval_self ON "McpApproval";
CREATE POLICY mcp_approval_self ON "McpApproval" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true))
WITH CHECK (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true));

ALTER TABLE "McpIdempotencyKey" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_idem_self ON "McpIdempotencyKey";
CREATE POLICY mcp_idem_self ON "McpIdempotencyKey" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true))
WITH CHECK (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true));

ALTER TABLE "McpIntegrationAudit" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_audit_insert ON "McpIntegrationAudit";
-- INSERT-only policy: no USING (no SELECT/UPDATE/DELETE visibility), WITH CHECK ties
-- each row to the acting user. Combined with the INSERT-only grant, the MCP role can
-- append audit but never read, change or remove it.
CREATE POLICY mcp_audit_insert ON "McpIntegrationAudit" FOR INSERT TO tsp_mcp
WITH CHECK (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true));

-- Effect ledger RLS: the restricted role may create/read only its OWN confirmation's
-- effect rows (keyed to the acting user). It has no UPDATE/DELETE grant, so it can
-- never claim, re-drive or clear its own side effects — only the privileged runner can.
ALTER TABLE "McpConfirmationEffect" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_cfx_self ON "McpConfirmationEffect";
CREATE POLICY mcp_cfx_self ON "McpConfirmationEffect" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true))
WITH CHECK (current_setting('app.mcp', true) = '1' AND actor_user_id = current_setting('app.user_id', true));

-- Claude-cannot-self-approve guard: tsp_mcp may move an approval to 'executed' (or
-- 'expired'), but NEVER to 'approved' — only the authenticated confirm path (which
-- runs as a non-tsp_mcp role) may. Enforced at the database, independent of app code.
CREATE OR REPLACE FUNCTION mcp_approval_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF session_user = 'tsp_mcp' AND NEW.status = 'approved' THEN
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
REVOKE ALL ON "McpOAuthClient" FROM tsp_mcp;
REVOKE ALL ON "McpOAuthGrant" FROM tsp_mcp;

-- ---------------------------------------------------------------------------
-- (B) Restricted-role grants + RLS policies + write-guard trigger + chain view
--     on the EXISTING canonical tables. Source: lib/mcp/db/canonical-rls.ts
--     Development roles and credentials are excluded by the generator.
-- ---------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE ON "PropertyTransaction" TO tsp_mcp;

-- Row-level security: the MCP role sees/affects only rows its scope owns ---------
-- FOR ALL with WITH CHECK is the AUTHORITATIVE read + write protection: USING
-- restricts which rows are visible to SELECT/UPDATE/DELETE, WITH CHECK restricts the
-- rows INSERT/UPDATE may produce. No context (app.mcp <> '1') => predicate false =>
-- reads 0 rows, writes refused (fail-closed). The trigger below adds an explicit
-- RAISE message on top for INSERT/UPDATE.
ALTER TABLE "PropertyTransaction" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mcp_pt_read ON "PropertyTransaction";
DROP POLICY IF EXISTS mcp_pt_all ON "PropertyTransaction";
CREATE POLICY mcp_pt_all ON "PropertyTransaction" FOR ALL TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND "isDemo" = false
  AND (
       (current_setting('app.scope_kind', true) = 'agency'
          AND "agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ',')))
    OR (current_setting('app.scope_kind', true) = 'assigned'
          AND "assignedUserId" = current_setting('app.user_id', true))
    OR (current_setting('app.scope_kind', true) = 'business'
          AND "progressionBusinessId" = current_setting('app.business_id', true))
  )
)
WITH CHECK (
  current_setting('app.mcp', true) = '1'
  AND "isDemo" = false
  AND (
       (current_setting('app.scope_kind', true) = 'agency'
          AND "agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ',')))
    OR (current_setting('app.scope_kind', true) = 'assigned'
          AND "assignedUserId" = current_setting('app.user_id', true))
    OR (current_setting('app.scope_kind', true) = 'business'
          AND "progressionBusinessId" = current_setting('app.business_id', true))
  )
);

-- Write guard (SECURITY DEFINER, session_user-gated, pinned search_path). Ordinary
-- app writes (session_user <> tsp_mcp) pass untouched. MCP writes must carry a
-- context and may only touch rows in scope; otherwise the DATABASE rejects them.
CREATE OR REPLACE FUNCTION mcp_pt_write_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF session_user <> 'tsp_mcp' THEN
    RETURN NEW;
  END IF;
  IF current_setting('app.mcp', true) IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'MCP write rejected: no MCP security context (fail-closed)';
  END IF;
  IF NOT (
       (current_setting('app.scope_kind', true) = 'agency'
          AND NEW."agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ',')))
    OR (current_setting('app.scope_kind', true) = 'assigned'
          AND NEW."assignedUserId" = current_setting('app.user_id', true))
    OR (current_setting('app.scope_kind', true) = 'business'
          AND NEW."progressionBusinessId" = current_setting('app.business_id', true))
  ) THEN
    RAISE EXCEPTION 'MCP write rejected: property % is outside the authorised scope', NEW.id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS mcp_pt_write_guard_trg ON "PropertyTransaction";
CREATE TRIGGER mcp_pt_write_guard_trg
BEFORE INSERT OR UPDATE ON "PropertyTransaction"
FOR EACH ROW EXECUTE FUNCTION mcp_pt_write_guard();

-- Shared-chain exposure: ONLY permitted shared fields of a chain-linked counterpart
-- (address, status, chain position), NEVER the private file. The base table's RLS
-- (above) admits only OWNED rows, so a counterpart's private row is DB-refused; this
-- view, owned by the superuser, reads ChainLink/PropertyTransaction to expose the
-- shared columns of transactions that share a chain with a row the scope owns. The
-- MCP role gets SELECT on the VIEW only (not on ChainLink), so it can never widen
-- the exposed columns.
CREATE OR REPLACE VIEW mcp_chain_shared AS
SELECT t.id, t."propertyAddress", t.status, cl."chainId", cl.position
FROM "PropertyTransaction" t
JOIN "ChainLink" cl ON cl."transactionId" = t.id
WHERE current_setting('app.mcp', true) = '1'
  AND EXISTS (
    SELECT 1
    FROM "ChainLink" own_cl
    JOIN "PropertyTransaction" own_t ON own_t.id = own_cl."transactionId"
    WHERE own_cl."chainId" = cl."chainId"
      AND (
           (current_setting('app.scope_kind', true) = 'agency'
              AND own_t."agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ',')))
        OR (current_setting('app.scope_kind', true) = 'assigned'
              AND own_t."assignedUserId" = current_setting('app.user_id', true))
        OR (current_setting('app.scope_kind', true) = 'business'
              AND own_t."progressionBusinessId" = current_setting('app.business_id', true))
      )
  );

GRANT SELECT ON mcp_chain_shared TO tsp_mcp;

-- Child tables (I-3): the MCP role may read a child row ONLY when the parent
-- transaction is visible to it. The EXISTS subquery runs under tsp_mcp, so the
-- base PropertyTransaction policy filters it to in-scope rows — agency / assigned /
-- business isolation is inherited automatically, and a chain counterpart's PRIVATE
-- rows (notes, correspondence, milestones, tasks) stay hidden because the base
-- policy does NOT admit the counterpart row (only mcp_chain_shared exposes its few
-- shared fields). No context => base returns nothing => child hidden (fail-closed).
-- Reference tables are the shared catalogue/config: SELECT, no RLS. MilestoneDefinition
-- (the catalogue) + ReminderRule (chase/reminder config; autoCompleteRemindersForMilestone
-- joins it). Not tenant data; safe to read globally.
GRANT SELECT ON "MilestoneDefinition" TO tsp_mcp;
GRANT SELECT ON "ReminderRule" TO tsp_mcp;

-- helper applied per child table below (txcol = the FK column to PropertyTransaction)

ALTER TABLE "MilestoneCompletion" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_milestonecompletion_read ON "MilestoneCompletion";
CREATE POLICY mcp_milestonecompletion_read ON "MilestoneCompletion" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "MilestoneCompletion"."transactionId")
);
GRANT SELECT ON "MilestoneCompletion" TO tsp_mcp;

ALTER TABLE "TransactionNote" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_transactionnote_read ON "TransactionNote";
CREATE POLICY mcp_transactionnote_read ON "TransactionNote" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "TransactionNote"."transactionId")
);
GRANT SELECT ON "TransactionNote" TO tsp_mcp;

ALTER TABLE "OutboundMessage" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_outboundmessage_read ON "OutboundMessage";
CREATE POLICY mcp_outboundmessage_read ON "OutboundMessage" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "OutboundMessage"."transactionId")
);
GRANT SELECT ON "OutboundMessage" TO tsp_mcp;

ALTER TABLE "ChaseTask" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_chasetask_read ON "ChaseTask";
CREATE POLICY mcp_chasetask_read ON "ChaseTask" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ChaseTask"."transactionId")
);
GRANT SELECT ON "ChaseTask" TO tsp_mcp;

ALTER TABLE "ReminderLog" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_reminderlog_read ON "ReminderLog";
CREATE POLICY mcp_reminderlog_read ON "ReminderLog" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ReminderLog"."transactionId")
);
GRANT SELECT ON "ReminderLog" TO tsp_mcp;

ALTER TABLE "Contact" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_contact_read ON "Contact";
CREATE POLICY mcp_contact_read ON "Contact" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "Contact"."propertyTransactionId")
);
GRANT SELECT ON "Contact" TO tsp_mcp;

ALTER TABLE "TransactionHoldPeriod" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_holdperiod_read ON "TransactionHoldPeriod";
CREATE POLICY mcp_holdperiod_read ON "TransactionHoldPeriod" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "TransactionHoldPeriod"."transactionId")
);
GRANT SELECT ON "TransactionHoldPeriod" TO tsp_mcp;

-- Phase 1 Batch 1 (read-only): parent-visible SELECT for the attention-surface child
-- tables get_checkpoints + get_enquiries read. SELECT-only — no INSERT / UPDATE /
-- DELETE grant, so these stay read tools (MCP never creates / confirms a checkpoint or
-- logs an enquiry movement). Parent-transaction visibility is MANDATORY, exactly like
-- the I-3 read policies above:
--   • Checkpoint has a direct transactionId -> the standard parent-visible predicate.
--   • CheckpointConfirmation has only checkpointId -> it inherits scope by joining up
--     through its Checkpoint to the PropertyTransaction (so a confirmation is readable
--     only when its sale is in scope). The join is written out in full rather than
--     relying on Checkpoint's own RLS applying inside the sub-query.
--   • EnquiryMovement has only trackerId -> it inherits scope by joining up through its
--     EnquiryTracker to the PropertyTransaction. (EnquiryTracker itself is already
--     granted — the FOR ALL policy below — but the movement rows were not.)
-- An out-of-scope row simply reads as absent (fail-closed), same as every other child.
ALTER TABLE "Checkpoint" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_checkpoint_read ON "Checkpoint";
CREATE POLICY mcp_checkpoint_read ON "Checkpoint" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "Checkpoint"."transactionId"));
GRANT SELECT ON "Checkpoint" TO tsp_mcp;

ALTER TABLE "CheckpointConfirmation" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_checkpointconfirmation_read ON "CheckpointConfirmation";
CREATE POLICY mcp_checkpointconfirmation_read ON "CheckpointConfirmation" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (
  SELECT 1 FROM "Checkpoint" c JOIN "PropertyTransaction" t ON t.id = c."transactionId"
  WHERE c.id = "CheckpointConfirmation"."checkpointId"
));
GRANT SELECT ON "CheckpointConfirmation" TO tsp_mcp;

ALTER TABLE "EnquiryMovement" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_enquirymovement_read ON "EnquiryMovement";
CREATE POLICY mcp_enquirymovement_read ON "EnquiryMovement" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (
  SELECT 1 FROM "EnquiryTracker" e JOIN "PropertyTransaction" t ON t.id = e."transactionId"
  WHERE e.id = "EnquiryMovement"."trackerId"
));
GRANT SELECT ON "EnquiryMovement" TO tsp_mcp;

-- Phase 1 Batch 2 (Client intelligence, read-only): parent-visible SELECT for the
-- client-facing child tables get_portal_engagement + get_documents read, plus the
-- user-owned Notification feed get_notifications reads. SELECT-only — no write grant.
--   • PortalMessage + TransactionDocument have a direct transactionId -> parent-visible.
--   • PortalVisit has only contactId -> it inherits scope by joining up through its
--     Contact to the PropertyTransaction (so a visit is readable only when its sale is
--     in scope), written out in full like CheckpointConfirmation.
--   • Notification is USER-OWNED (the bell feed), NOT transaction-scoped: a user may read
--     ONLY their own notifications. Keyed on app.user_id (set by withScopeAndActor), so an
--     agency director never sees another user's private notifications. An out-of-scope /
--     other-user row simply reads as absent (fail-closed).
ALTER TABLE "PortalMessage" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_portalmessage_read ON "PortalMessage";
CREATE POLICY mcp_portalmessage_read ON "PortalMessage" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "PortalMessage"."transactionId"));
GRANT SELECT ON "PortalMessage" TO tsp_mcp;

ALTER TABLE "TransactionDocument" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_transactiondocument_read ON "TransactionDocument";
CREATE POLICY mcp_transactiondocument_read ON "TransactionDocument" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "TransactionDocument"."transactionId"));
GRANT SELECT ON "TransactionDocument" TO tsp_mcp;

ALTER TABLE "PortalVisit" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_portalvisit_read ON "PortalVisit";
CREATE POLICY mcp_portalvisit_read ON "PortalVisit" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (
  SELECT 1 FROM "Contact" c JOIN "PropertyTransaction" t ON t.id = c."propertyTransactionId"
  WHERE c.id = "PortalVisit"."contactId"
));
GRANT SELECT ON "PortalVisit" TO tsp_mcp;

ALTER TABLE "Notification" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_notification_read ON "Notification";
CREATE POLICY mcp_notification_read ON "Notification" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND "userId" = current_setting('app.user_id', true));
GRANT SELECT ON "Notification" TO tsp_mcp;

-- Phase 1 Batch 3 (Business oversight, read-only): director-scoped billing visibility.
-- Invoice is AGENCY-billing data, exposed ONLY to an AGENCY scope (never the external
-- business or assigned/internal scopes), keyed on the agency_ids GUC — so a director sees
-- only their own agency's invoices. The director-vs-negotiator gate is enforced in the APP
-- layer (get_billing reads the caller's role via readIdentity); this policy is the DB floor
-- that additionally guarantees cross-agency isolation. InvoiceLine inherits scope by joining
-- up through its Invoice. SELECT-only — no write grant. get_reporting + get_chain_workspace
-- need NO new grants (they reuse PropertyTransaction fees + the risk engine, and the already
-- granted mcp_chain_shared view + the Option-A ChainLink freshness bridge).
ALTER TABLE "Invoice" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_invoice_read ON "Invoice";
CREATE POLICY mcp_invoice_read ON "Invoice" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND current_setting('app.scope_kind', true) = 'agency' AND "agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ',')));
GRANT SELECT ON "Invoice" TO tsp_mcp;

ALTER TABLE "InvoiceLine" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_invoiceline_read ON "InvoiceLine";
CREATE POLICY mcp_invoiceline_read ON "InvoiceLine" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "Invoice" i WHERE i.id = "InvoiceLine"."invoiceId"));
GRANT SELECT ON "InvoiceLine" TO tsp_mcp;

-- I-5a write capability: the MCP role may INSERT a note or a manual task ONLY on a
-- transaction it can see (parent-visible WITH CHECK). INSERT grant only — no
-- UPDATE/DELETE — so these are append-only. ManualTask also gets a parent-visible
-- SELECT so get_sale_tasks can surface manual tasks. An out-of-scope write is
-- refused by the DATABASE, exactly like the PropertyTransaction write guard.
GRANT INSERT ON "TransactionNote" TO tsp_mcp;
DROP POLICY IF EXISTS mcp_transactionnote_insert ON "TransactionNote";
CREATE POLICY mcp_transactionnote_insert ON "TransactionNote" FOR INSERT TO tsp_mcp
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "TransactionNote"."transactionId"));

-- 1B task management: SELECT + INSERT + UPDATE (DELETE withheld — MCP never removes a
-- task). UPDATE lets MCP complete / amend / reschedule / snooze a task it can see. The
-- UPDATE policy is parent-visible on BOTH sides: USING gates which rows may be updated,
-- WITH CHECK gates what the row may BECOME — so the parent "transactionId" cannot be
-- re-pointed to an out-of-scope sale. The restrictive policy also protects task
-- audiences on shared files for every query, including counts and readbacks.
GRANT SELECT, INSERT, UPDATE ON "ManualTask" TO tsp_mcp;
ALTER TABLE "ManualTask" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_manualtask_audience ON "ManualTask";
CREATE POLICY mcp_manualtask_audience ON "ManualTask" AS RESTRICTIVE FOR ALL TO tsp_mcp
USING (
  NOT "isPossible" AND (
    (current_setting('app.scope_kind', true) = 'agency'
      AND "agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ','))
      AND NOT "isInternalSelfAssigned")
    OR (current_setting('app.scope_kind', true) IN ('business', 'assigned')
      AND ("isInternalSelfAssigned" OR "isReview" OR "isAgentRequest"))
  )
);
DROP POLICY IF EXISTS mcp_manualtask_read ON "ManualTask";
CREATE POLICY mcp_manualtask_read ON "ManualTask" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND "transactionId" IS NOT NULL AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ManualTask"."transactionId"));
DROP POLICY IF EXISTS mcp_manualtask_insert ON "ManualTask";
CREATE POLICY mcp_manualtask_insert ON "ManualTask" FOR INSERT TO tsp_mcp
WITH CHECK (current_setting('app.mcp', true) = '1' AND "transactionId" IS NOT NULL AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ManualTask"."transactionId"));
DROP POLICY IF EXISTS mcp_manualtask_update ON "ManualTask";
CREATE POLICY mcp_manualtask_update ON "ManualTask" FOR UPDATE TO tsp_mcp
USING      (current_setting('app.mcp', true) = '1' AND "transactionId" IS NOT NULL AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ManualTask"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND "transactionId" IS NOT NULL AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ManualTask"."transactionId"));

-- I-5b confirmation writes: completeMilestone's in-transaction side effects write
-- these child tables. Each is gated by the same "parent transaction is visible to
-- me" rule (so an out-of-scope confirmation is DB-refused), FOR ALL so SELECT +
-- INSERT + UPDATE are all covered; grants withhold DELETE. The I-3 read policies on
-- the first three are replaced by the FOR ALL policy (same USING predicate, so reads
-- are unchanged).

ALTER TABLE "MilestoneCompletion" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_milestonecompletion_read ON "MilestoneCompletion";
DROP POLICY IF EXISTS mcp_milestonecompletion_rw ON "MilestoneCompletion";
CREATE POLICY mcp_milestonecompletion_rw ON "MilestoneCompletion" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "MilestoneCompletion"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "MilestoneCompletion"."transactionId"));
GRANT SELECT, INSERT, UPDATE ON "MilestoneCompletion" TO tsp_mcp;

ALTER TABLE "ReminderLog" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_reminderlog_read ON "ReminderLog";
DROP POLICY IF EXISTS mcp_reminderlog_rw ON "ReminderLog";
CREATE POLICY mcp_reminderlog_rw ON "ReminderLog" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ReminderLog"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ReminderLog"."transactionId"));
GRANT SELECT, INSERT, UPDATE ON "ReminderLog" TO tsp_mcp;

ALTER TABLE "ChaseTask" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_chasetask_read ON "ChaseTask";
DROP POLICY IF EXISTS mcp_chasetask_rw ON "ChaseTask";
CREATE POLICY mcp_chasetask_rw ON "ChaseTask" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ChaseTask"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ChaseTask"."transactionId"));
GRANT SELECT, INSERT, UPDATE ON "ChaseTask" TO tsp_mcp;

ALTER TABLE "ClientChaseState" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_clientchasestate_read ON "ClientChaseState";
DROP POLICY IF EXISTS mcp_clientchasestate_rw ON "ClientChaseState";
CREATE POLICY mcp_clientchasestate_rw ON "ClientChaseState" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ClientChaseState"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ClientChaseState"."transactionId"));
GRANT SELECT, INSERT, UPDATE ON "ClientChaseState" TO tsp_mcp;

ALTER TABLE "MilestoneProposal" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_milestoneproposal_read ON "MilestoneProposal";
DROP POLICY IF EXISTS mcp_milestoneproposal_rw ON "MilestoneProposal";
CREATE POLICY mcp_milestoneproposal_rw ON "MilestoneProposal" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "MilestoneProposal"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "MilestoneProposal"."transactionId"));
GRANT SELECT, INSERT, UPDATE ON "MilestoneProposal" TO tsp_mcp;

ALTER TABLE "MilestoneAvailabilityEvent" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_milestoneavailabilityevent_read ON "MilestoneAvailabilityEvent";
DROP POLICY IF EXISTS mcp_milestoneavailabilityevent_rw ON "MilestoneAvailabilityEvent";
CREATE POLICY mcp_milestoneavailabilityevent_rw ON "MilestoneAvailabilityEvent" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "MilestoneAvailabilityEvent"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "MilestoneAvailabilityEvent"."transactionId"));
GRANT SELECT, INSERT, UPDATE ON "MilestoneAvailabilityEvent" TO tsp_mcp;

ALTER TABLE "EnquiryTracker" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_enquirytracker_read ON "EnquiryTracker";
DROP POLICY IF EXISTS mcp_enquirytracker_rw ON "EnquiryTracker";
CREATE POLICY mcp_enquirytracker_rw ON "EnquiryTracker" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "EnquiryTracker"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "EnquiryTracker"."transactionId"));
GRANT SELECT, INSERT, UPDATE ON "EnquiryTracker" TO tsp_mcp;

ALTER TABLE "EnquiryRaiseChase" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_enquiryraisechase_read ON "EnquiryRaiseChase";
DROP POLICY IF EXISTS mcp_enquiryraisechase_rw ON "EnquiryRaiseChase";
CREATE POLICY mcp_enquiryraisechase_rw ON "EnquiryRaiseChase" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "EnquiryRaiseChase"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "EnquiryRaiseChase"."transactionId"));
GRANT SELECT, INSERT, UPDATE ON "EnquiryRaiseChase" TO tsp_mcp;

ALTER TABLE "Referral" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_referral_read ON "Referral";
DROP POLICY IF EXISTS mcp_referral_rw ON "Referral";
CREATE POLICY mcp_referral_rw ON "Referral" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "Referral"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "Referral"."transactionId"));
GRANT SELECT, INSERT, UPDATE ON "Referral" TO tsp_mcp;

ALTER TABLE "ClientMoveInfo" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_clientmoveinfo_read ON "ClientMoveInfo";
DROP POLICY IF EXISTS mcp_clientmoveinfo_rw ON "ClientMoveInfo";
CREATE POLICY mcp_clientmoveinfo_rw ON "ClientMoveInfo" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ClientMoveInfo"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "ClientMoveInfo"."transactionId"));
GRANT SELECT, INSERT, UPDATE ON "ClientMoveInfo" TO tsp_mcp;

-- I-6 communications: the MCP role may read/write OutboundEmailQueue rows ONLY for a
-- recipient CONTACT that belongs to an in-scope transaction. The queue has no
-- transactionId, so scope is inherited transitively through the Contact (whose own
-- RLS is already parent-transaction-visible) — this also correctly covers client
-- contacts that have no platform User account. An out-of-scope / wrong-contact row is
-- DB-refused. (Idempotency for contact recipients is NOT the queue's unique index —
-- it allows NULL recipientUserId duplicates — so MCP dedups via McpIdempotencyKey.)
ALTER TABLE "OutboundEmailQueue" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_outboundemailqueue_rw ON "OutboundEmailQueue";
CREATE POLICY mcp_outboundemailqueue_rw ON "OutboundEmailQueue" FOR ALL TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND "recipientContactId" IS NOT NULL AND EXISTS (SELECT 1 FROM "Contact" c WHERE c.id = "OutboundEmailQueue"."recipientContactId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND "recipientContactId" IS NOT NULL AND EXISTS (SELECT 1 FROM "Contact" c WHERE c.id = "OutboundEmailQueue"."recipientContactId"));
GRANT SELECT, INSERT, UPDATE ON "OutboundEmailQueue" TO tsp_mcp;

-- I-6 sender/branding resolution: resolveAgencySenderForTransaction reads the file's
-- Agency (branding/sender identity) + ProgressionBusiness. Scoped to the caller's OWN
-- agency / business (or the TSP business), so cross-tenant branding is not readable.
ALTER TABLE "Agency" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_agency_self ON "Agency";
CREATE POLICY mcp_agency_self ON "Agency" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND id = ANY (string_to_array(current_setting('app.agency_ids', true), ',')));
GRANT SELECT ON "Agency" TO tsp_mcp;

ALTER TABLE "ProgressionBusiness" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_progressionbusiness_self ON "ProgressionBusiness";
CREATE POLICY mcp_progressionbusiness_self ON "ProgressionBusiness" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND (id = current_setting('app.business_id', true) OR "isTsp" = true));
GRANT SELECT ON "ProgressionBusiness" TO tsp_mcp;

-- Identity (I-2): the restricted role reads ONLY its OWN User row, and only the
-- non-sensitive identity columns (NO password / totpSecret / backup codes — a
-- column-level grant makes them unreadable even on the own row). Used per request
-- to re-resolve role/agency/suspension/sessionVersion so revocation, role changes
-- and agency changes are enforced on subsequent requests — through the SAME
-- restricted connection, with no privileged fallback. Credential VERIFICATION at
-- login is a separate authentication-server concern (the app connection), not this.
-- preferredSenderEmail is added to the column grant because the canonical sender
-- resolver (resolveAgencySenderForTransaction) reads it for the acting progressor/agent
-- when building the agency's outbound "From". It is a sender-config address, NOT a
-- credential; the sensitive columns (password / totpSecret / backup codes) remain
-- un-granted and therefore unreadable even on the own row.
-- isDemo is granted (Phase 2 Batch 2A) so the canonical assignable-pool rule
-- (listAssignableAgentsForAgency, which filters isDemo=false) can be REUSED verbatim on the
-- restricted role for task-assignment eligibility — referencing it in a WHERE needs column SELECT.
-- It is a non-sensitive showcase flag; the credential columns (password/totpSecret/backup codes)
-- stay un-granted and unreadable.
GRANT SELECT (id, name, email, role, "agencyId", "progressionBusinessId", "progressionBusinessRole", "canViewAllFiles", "deactivatedAt", "sessionVersion", "preferredSenderEmail", "isDemo") ON "User" TO tsp_mcp;
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_user_self ON "User";
CREATE POLICY mcp_user_self ON "User" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND id = current_setting('app.user_id', true)
);
-- Sender resolution: the restricted role may ALSO read a User row when that user is the
-- agent or assigned progressor of a PropertyTransaction it can SEE. The inner query is
-- itself RLS-gated for tsp_mcp (the base PropertyTransaction policy admits only in-scope
-- files), so this exposes ONLY the sender identity of files the caller is already
-- authorised to see — NOT a blanket User read, and still only the granted columns. An
-- out-of-scope user's row stays invisible.
DROP POLICY IF EXISTS mcp_user_sender ON "User";
CREATE POLICY mcp_user_sender ON "User" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (
    SELECT 1 FROM "PropertyTransaction" t
    WHERE t."agentUserId" = "User".id OR t."assignedUserId" = "User".id
  )
);
-- Teammate lookup (Phase 2 Batch 2A, point 1): the restricted role may read a User row for a
-- member of the caller's OWN agency, so task assignment matches the ordinary application's
-- canonical eligibility (listAssignableAgentsForAgency) instead of the narrower "works a file I
-- can see" proxy. Strictly AGENCY-scope + the caller's own agency_ids — a business / assigned /
-- internal caller does NOT widen through this policy, and another agency's users stay invisible.
-- Only the already-granted non-credential columns are exposed (password/totpSecret/backup codes
-- remain un-granted). This is the SAME agency roster a director already sees in Settings.
DROP POLICY IF EXISTS mcp_user_teammate ON "User";
CREATE POLICY mcp_user_teammate ON "User" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND current_setting('app.scope_kind', true) = 'agency'
  AND "agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ','))
);

-- D4 (Connected Intelligence): the correspondence -> action attribution ledger. The
-- TABLE + its plain indexes are a Prisma model (created by db push); here we add the
-- restricted-role grant, the parent-correspondence-visible RLS, and the PARTIAL unique
-- index that enforces action-level idempotency on EXECUTED rows only. The ledger links an
-- inbound email to the evidence-backed action it grounded; written INSIDE the same restricted
-- transaction as a milestone confirmation, or co-committed with the reversible chain write in one
-- app transaction (lib/mcp/repo/canonical-correspondence-action.ts).
--
-- APPEND-ONLY for the MCP role: SELECT + INSERT only (NO UPDATE, NO DELETE). The restricted role
-- can read its own ledger + insert new rows; it can NEVER alter an existing row, so an executed
-- action identity and the evidence snapshot are immutable to Claude's path. Corrections are NEW
-- rows (a different email => a different correspondenceKey). The ONLY mutation of an existing row
-- is the trusted retention sweep (the BYPASSRLS app role) nulling the personal snapshot fields
-- (sourceSender/sourceReceivedAt/sourceSubject) when the correspondence is purged (confirmation 4);
-- that is not available to tsp_mcp and never changes the action identity or status.
GRANT SELECT, INSERT ON "CorrespondenceAction" TO tsp_mcp;
-- Defensive: remove any UPDATE/DELETE a prior slice may have granted (append-only restored).
REVOKE UPDATE, DELETE ON "CorrespondenceAction" FROM tsp_mcp;
ALTER TABLE "CorrespondenceAction" ENABLE ROW LEVEL SECURITY;
-- Drop the earlier FOR ALL policy (claim-first era) and replace with explicit SELECT + INSERT
-- policies, so even the policy surface is append-only (no UPDATE/DELETE policy exists).
DROP POLICY IF EXISTS mcp_correspondenceaction_rw ON "CorrespondenceAction";
DROP POLICY IF EXISTS mcp_correspondenceaction_read ON "CorrespondenceAction";
DROP POLICY IF EXISTS mcp_correspondenceaction_insert ON "CorrespondenceAction";
-- Entitlement is the PARENT correspondence's visibility: the EXISTS runs under tsp_mcp, so the
-- OutboundMessage RLS (parent-transaction-visible) narrows it to in-scope email, inheriting
-- agency / assigned / business isolation. The row's agencyId is tenant METADATA + part of the
-- dedup key, NEVER the entitlement check (req 4). No context => EXISTS false => fail-closed, so a
-- fabricated / cross-tenant correspondenceKey admits no row and no write.
CREATE POLICY mcp_correspondenceaction_read ON "CorrespondenceAction" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1'
  AND EXISTS (SELECT 1 FROM "OutboundMessage" m WHERE m.id = "CorrespondenceAction"."correspondenceKey"));
CREATE POLICY mcp_correspondenceaction_insert ON "CorrespondenceAction" FOR INSERT TO tsp_mcp
WITH CHECK (current_setting('app.mcp', true) = '1'
  AND EXISTS (SELECT 1 FROM "OutboundMessage" m WHERE m.id = "CorrespondenceAction"."correspondenceKey"));
-- Action-level idempotency (confirmation 1 + 3): the SAME email can produce many DIFFERENT
-- actions, but each (email, agency, target, actionKey) EXECUTES at most once. Partial on
-- status='executed' so a proposed / rejected / expired / failed attempt is recorded (audit +
-- visibility) yet never occupies the slot — a legitimate subsequent attempt can still reach
-- 'executed'. agencyId is in the key so a cross-tenant correspondenceKey collision can never
-- dedup across agencies. (Prisma can't express a partial unique; the model carries a plain
-- @@index on the same columns for the planner.)
CREATE UNIQUE INDEX IF NOT EXISTS mcp_corraction_executed_uq
  ON "CorrespondenceAction" ("correspondenceKey", "agencyId", "targetKind", "targetId", "actionKey")
  WHERE status = 'executed';

-- == EvidencePositionDecision (doc 31 v2): append-only authority-decision log ==
-- SELECT + INSERT only (append-only; no UPDATE/DELETE ever). Tenancy is gated by the TARGET's own
-- visibility, never agencyId-only, and a null/absent parent correspondence can never widen access.
-- TRANSACTION-target decisions (the milestone path, which runs on the restricted role) delegate to
-- PropertyTransaction's RLS (identical to every other related-table policy), so agency / assigned /
-- business / all / platform scope is preserved exactly. CHAIN_LINK-target decisions are written and
-- read on the APP client inside the canonical chain services, under the existing app-layer
-- canEditNodeIntel + sideKey gate (as all private chain intel already is), so for the restricted role
-- they are CLOSED (fail-closed): the role never needs them. The app-layer service validation (actor,
-- position identity, evidence ref, tenant, target, private sideKey) is the authoritative check; this RLS
-- is defence-in-depth. No side-key GUC or link-scoped view is needed because the chain path never
-- reaches this table through the restricted role.
GRANT SELECT, INSERT ON "EvidencePositionDecision" TO tsp_mcp;
REVOKE UPDATE, DELETE ON "EvidencePositionDecision" FROM tsp_mcp;
ALTER TABLE "EvidencePositionDecision" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_evidence_decision_sel ON "EvidencePositionDecision";
DROP POLICY IF EXISTS mcp_evidence_decision_ins ON "EvidencePositionDecision";
CREATE POLICY mcp_evidence_decision_sel ON "EvidencePositionDecision" FOR SELECT TO tsp_mcp
USING (current_setting('app.mcp', true) = '1' AND "targetKind" = 'transaction'
  AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "EvidencePositionDecision"."targetId"));
CREATE POLICY mcp_evidence_decision_ins ON "EvidencePositionDecision" FOR INSERT TO tsp_mcp
WITH CHECK (current_setting('app.mcp', true) = '1' AND "targetKind" = 'transaction'
  AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "EvidencePositionDecision"."targetId"));

-- == Phase 2 Batch 2A (write): chase + pause operational writes ==
-- manage_chase (record / snooze / wake / escalate / hold_lane / pause+resume) and
-- manage_task (assign / reopen) call the canonical chase/pause/task services on the
-- restricted role. MOST target tables are ALREADY writable, parent-transaction-visible:
--   ChaseTask / ReminderLog / MilestoneCompletion / EnquiryTracker -> the I-5b FOR ALL block;
--   ManualTask -> SELECT+INSERT+UPDATE (above); the pause flags are COLUMNS on
--   PropertyTransaction, covered by mcp_pt_all + the write-guard trigger (an UPDATE that
--   leaves agencyId/assignedUserId/progressionBusinessId unchanged passes the guard).
-- These add the THREE still-missing grants, each parent-transaction-visible WITH CHECK,
-- NO DELETE, minimal (column-scoped where practical):
--   • SolicitorChaseState — the solicitor hold lane (hold_lane upserts snoozeUntil). New table.
--   • OutboundMessage INSERT — the internal "Manual chase recorded." record + the escalate
--     internal_note. SELECT is already granted (I-3 read); add INSERT only.
--   • Contact UPDATE (emailsPausedAt only) — pause_contact. SELECT already granted; the
--     column-level grant means MCP can toggle ONLY the pause field, nothing else on a contact.
ALTER TABLE "SolicitorChaseState" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_solicitorchasestate_rw ON "SolicitorChaseState";
CREATE POLICY mcp_solicitorchasestate_rw ON "SolicitorChaseState" FOR ALL TO tsp_mcp
USING      (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "SolicitorChaseState"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "SolicitorChaseState"."transactionId"));
GRANT SELECT, INSERT, UPDATE ON "SolicitorChaseState" TO tsp_mcp;

DROP POLICY IF EXISTS mcp_outboundmessage_insert ON "OutboundMessage";
CREATE POLICY mcp_outboundmessage_insert ON "OutboundMessage" FOR INSERT TO tsp_mcp
WITH CHECK (current_setting('app.mcp', true) = '1' AND "transactionId" IS NOT NULL AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "OutboundMessage"."transactionId"));
GRANT INSERT ON "OutboundMessage" TO tsp_mcp;

DROP POLICY IF EXISTS mcp_contact_update ON "Contact";
CREATE POLICY mcp_contact_update ON "Contact" FOR UPDATE TO tsp_mcp
USING      (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "Contact"."propertyTransactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "Contact"."propertyTransactionId"));
-- Phase 2 granted ONLY ("emailsPausedAt","updatedAt") for pause_contact. Phase 3 Batch 3A
-- (manage_contact edit + reissue_portal_link) broadens the column set to the identity +
-- portal-link fields the canonical updateContactForScope / reissuePortalTokenForScope write:
-- name, phone, email, isPrincipal, portalEligible, isBusiness, companyName, portalToken.
-- roleType and buyerRoundId stay UN-granted, so MCP can never reclassify a contact's side or
-- move it between buyer rounds — only edit its details / reset its link. updatedAt is Prisma's
-- auto @updatedAt stamp (must be grantable or the whole UPDATE is permission-denied).
GRANT UPDATE ("name", "phone", "email", "isPrincipal", "portalEligible", "isBusiness", "companyName", "portalToken", "emailsPausedAt", "updatedAt") ON "Contact" TO tsp_mcp;

-- Phase 3 Batch 3A (manage_contact create): INSERT a new client contact. Parent-transaction-
-- visible WITH CHECK so a contact can only be added to a sale in the caller's scope; table-level
-- INSERT (Prisma writes the full model row), the scope gate is the RLS predicate. No DELETE.
DROP POLICY IF EXISTS mcp_contact_insert ON "Contact";
CREATE POLICY mcp_contact_insert ON "Contact" FOR INSERT TO tsp_mcp
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "Contact"."propertyTransactionId"));
GRANT INSERT ON "Contact" TO tsp_mcp;

-- == Phase 2 Batch 2B (write): enquiry movement INSERT ==
-- manage_enquiry (log_movement / touch / record_chase / pack_hold) writes EnquiryMovement rows
-- and updates EnquiryTracker. EnquiryTracker is ALREADY writable (the I-5b FOR ALL block). The
-- only missing grant is EnquiryMovement INSERT (Batch 1 granted it SELECT-only) — parent-visible
-- by joining up through its EnquiryTracker to the PropertyTransaction, exactly like its read
-- policy. No DELETE/UPDATE (movements are append-only for MCP).
DROP POLICY IF EXISTS mcp_enquirymovement_insert ON "EnquiryMovement";
CREATE POLICY mcp_enquirymovement_insert ON "EnquiryMovement" FOR INSERT TO tsp_mcp
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (
  SELECT 1 FROM "EnquiryTracker" e JOIN "PropertyTransaction" t ON t.id = e."transactionId"
  WHERE e.id = "EnquiryMovement"."trackerId"
));
GRANT INSERT ON "EnquiryMovement" TO tsp_mcp;

-- == Phase 2 Batch 2C (write): checkpoint operations ==
-- manage_checkpoint (create / confirm / archive / nudge) writes Checkpoint + CheckpointConfirmation
-- and opens/re-locks the exchange gate (MilestoneCompletion — already FOR ALL from I-5b). Batch 1
-- granted both SELECT-only; add the writes, parent-transaction-visible WITH CHECK, NO DELETE
-- (archive is a soft archivedAt UPDATE; un-confirm is not exposed). The cross-user bell
-- Notification + the client push run POST-COMMIT on the privileged client (they can't run as the
-- restricted role), so no Notification/push grant is added here.
--   • Checkpoint: INSERT (create) + UPDATE (archive archivedAt, nudge lastNudgedAt).
--   • CheckpointConfirmation: INSERT (confirm), parent-visible by joining up through its Checkpoint.
DROP POLICY IF EXISTS mcp_checkpoint_insert ON "Checkpoint";
CREATE POLICY mcp_checkpoint_insert ON "Checkpoint" FOR INSERT TO tsp_mcp
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "Checkpoint"."transactionId"));
DROP POLICY IF EXISTS mcp_checkpoint_update ON "Checkpoint";
CREATE POLICY mcp_checkpoint_update ON "Checkpoint" FOR UPDATE TO tsp_mcp
USING      (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "Checkpoint"."transactionId"))
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t.id = "Checkpoint"."transactionId"));
GRANT INSERT, UPDATE ON "Checkpoint" TO tsp_mcp;

DROP POLICY IF EXISTS mcp_checkpointconfirmation_insert ON "CheckpointConfirmation";
CREATE POLICY mcp_checkpointconfirmation_insert ON "CheckpointConfirmation" FOR INSERT TO tsp_mcp
WITH CHECK (current_setting('app.mcp', true) = '1' AND EXISTS (
  SELECT 1 FROM "Checkpoint" c JOIN "PropertyTransaction" t ON t.id = c."transactionId"
  WHERE c.id = "CheckpointConfirmation"."checkpointId"
));
GRANT INSERT ON "CheckpointConfirmation" TO tsp_mcp;

-- -- Solicitor discovery (Acceptance B, Part 1) - TRANSACTION-DERIVED, READ-ONLY ----------
-- A SolicitorFirm / SolicitorContact row is readable ONLY when an IN-SCOPE, non-demo
-- PropertyTransaction references it as either side's firm/contact. This exposes the firm
-- name + handler name/business-email/phone/role for the sale's ACTUAL solicitors (the same
-- records the canonical chase-recipient resolver uses) WITHOUT any directory browsing (no
-- row is visible unless attached to one of the caller's own sales), WITHOUT write access,
-- and WITHOUT cross-tenant leakage (the EXISTS inlines the SAME scope predicate the base
-- PropertyTransaction policy applies). Column-minimised SELECT grants only.
ALTER TABLE "SolicitorFirm" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_solicitorfirm_read ON "SolicitorFirm";
CREATE POLICY mcp_solicitorfirm_read ON "SolicitorFirm" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (
    SELECT 1 FROM "PropertyTransaction" pt
    WHERE (pt."vendorSolicitorFirmId" = "SolicitorFirm".id OR pt."purchaserSolicitorFirmId" = "SolicitorFirm".id)
      AND pt."isDemo" = false
      AND (
           (current_setting('app.scope_kind', true) = 'agency'   AND pt."agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ',')))
        OR (current_setting('app.scope_kind', true) = 'assigned' AND pt."assignedUserId" = current_setting('app.user_id', true))
        OR (current_setting('app.scope_kind', true) = 'business' AND pt."progressionBusinessId" = current_setting('app.business_id', true))
      )
  )
);
GRANT SELECT (id, name, "isDemo") ON "SolicitorFirm" TO tsp_mcp;

ALTER TABLE "SolicitorContact" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_solicitorcontact_read ON "SolicitorContact";
CREATE POLICY mcp_solicitorcontact_read ON "SolicitorContact" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (
    SELECT 1 FROM "PropertyTransaction" pt
    WHERE (pt."vendorSolicitorContactId" = "SolicitorContact".id OR pt."purchaserSolicitorContactId" = "SolicitorContact".id)
      AND pt."isDemo" = false
      AND (
           (current_setting('app.scope_kind', true) = 'agency'   AND pt."agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ',')))
        OR (current_setting('app.scope_kind', true) = 'assigned' AND pt."assignedUserId" = current_setting('app.user_id', true))
        OR (current_setting('app.scope_kind', true) = 'business' AND pt."progressionBusinessId" = current_setting('app.business_id', true))
      )
  )
);
-- Handler fields the chase actually uses: name, business email, phone, assistant CC, role. No image.
GRANT SELECT (id, "firmId", name, phone, email, "secondaryEmail", role, "isDemo") ON "SolicitorContact" TO tsp_mcp;

-- Broker firm + handler (adviser): the SAME shared-catalogue pattern as SolicitorFirm/
-- Contact — a global catalogue row is readable only when it is attached (buyer-side
-- broker* OR seller-side onwardBroker*) to an in-scope, non-demo file. Column-scoped to
-- the handler fields a read needs (name/phone/email); no referral-fee columns live here
-- (those are on PropertyTransaction/Referral and are NOT granted to the MCP role).
ALTER TABLE "BrokerFirm" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_brokerfirm_read ON "BrokerFirm";
CREATE POLICY mcp_brokerfirm_read ON "BrokerFirm" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (
    SELECT 1 FROM "PropertyTransaction" pt
    WHERE (pt."brokerFirmId" = "BrokerFirm".id OR pt."onwardBrokerFirmId" = "BrokerFirm".id)
      AND pt."isDemo" = false
      AND (
           (current_setting('app.scope_kind', true) = 'agency'   AND pt."agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ',')))
        OR (current_setting('app.scope_kind', true) = 'assigned' AND pt."assignedUserId" = current_setting('app.user_id', true))
        OR (current_setting('app.scope_kind', true) = 'business' AND pt."progressionBusinessId" = current_setting('app.business_id', true))
      )
  )
);
GRANT SELECT (id, name) ON "BrokerFirm" TO tsp_mcp;

ALTER TABLE "BrokerContact" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_brokercontact_read ON "BrokerContact";
CREATE POLICY mcp_brokercontact_read ON "BrokerContact" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (
    SELECT 1 FROM "PropertyTransaction" pt
    WHERE (pt."brokerContactId" = "BrokerContact".id OR pt."onwardBrokerContactId" = "BrokerContact".id)
      AND pt."isDemo" = false
      AND (
           (current_setting('app.scope_kind', true) = 'agency'   AND pt."agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ',')))
        OR (current_setting('app.scope_kind', true) = 'assigned' AND pt."assignedUserId" = current_setting('app.user_id', true))
        OR (current_setting('app.scope_kind', true) = 'business' AND pt."progressionBusinessId" = current_setting('app.business_id', true))
      )
  )
);
GRANT SELECT (id, "firmId", name, phone, email, "secondaryEmail") ON "BrokerContact" TO tsp_mcp;

-- Agency-specific handler override (the canonical resolveSolicitorContactForAgency precedence):
-- an agency sees ONLY its own override rows (never another agency's handler variations).
ALTER TABLE "SolicitorContactAgencyOverride" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS mcp_solcontactoverride_read ON "SolicitorContactAgencyOverride";
CREATE POLICY mcp_solcontactoverride_read ON "SolicitorContactAgencyOverride" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND current_setting('app.scope_kind', true) = 'agency'
  AND "agencyId" = ANY (string_to_array(current_setting('app.agency_ids', true), ','))
);
-- Full-table SELECT: this table holds ONLY an agency's own handler-override fields (no
-- credentials); the RLS above already restricts it to the caller's own agency rows.
GRANT SELECT ON "SolicitorContactAgencyOverride" TO tsp_mcp;
-- The normal app continues to use its session and file page guard. These
-- predicates only narrow the restricted MCP role. Also replayed after db push.
-- Do not expose the firm's name or grant new access to User columns.
CREATE OR REPLACE FUNCTION public.mcp_visible_owners() RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $scope$
  SELECT CASE
    WHEN u.role::text <> 'negotiator' THEN NULL::text[]
    WHEN NOT u."canViewAllFiles" THEN ARRAY[]::text[]
    WHEN NULLIF(u."firmName",'') IS NULL THEN NULL::text[]
    ELSE ARRAY(SELECT colleague.id FROM public."User" colleague
               WHERE colleague."agencyId" = u."agencyId" AND colleague."firmName" = u."firmName")
  END
  FROM public."User" u
  WHERE current_setting('app.mcp', true) = '1' AND u.id = current_setting('app.user_id', true)
    AND u."deactivatedAt" IS NULL
$scope$;
REVOKE ALL ON FUNCTION public.mcp_visible_owners() FROM PUBLIC;

-- The parent policy and shared-chain anchor both need live User and firm
-- checks. A direct User subquery in the policy would recurse through the
-- sender policy. Never use an owner, firm or business supplied by a tool.
CREATE OR REPLACE FUNCTION public.mcp_file_permitted(agency text, owner_id text, assigned_id text, business text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $scope$
  SELECT EXISTS (
    SELECT 1 FROM public."User" u
    WHERE current_setting('app.mcp', true) = '1'
      AND u.id = NULLIF(current_setting('app.file_actor', true), '')
      AND u."deactivatedAt" IS NULL AND NOT u."isDemo"
      AND (NULLIF(current_setting('app.user_id', true), '') IS NULL OR u.id = current_setting('app.user_id', true))
      AND CASE current_setting('app.scope_kind', true)
        WHEN 'agency' THEN u."agencyId" = agency AND
          (u.role::text = 'director' OR (u.role::text = 'negotiator' AND (
            u.id = owner_id OR u.id = assigned_id OR (u."canViewAllFiles" AND
              (NULLIF(u."firmName",'') IS NULL OR EXISTS (
                SELECT 1 FROM public."User" colleague WHERE colleague.id = owner_id
                  AND colleague."agencyId" = agency AND colleague."firmName" = u."firmName"
              )))
          )))
        WHEN 'business' THEN u.role::text = 'sales_progressor' AND u."progressionBusinessId" = business
          AND (u."progressionBusinessRole"::text = 'owner' OR u."canViewAllFiles")
        WHEN 'assigned' THEN u.role::text = 'sales_progressor' AND u.id = assigned_id
          AND (u."progressionBusinessId" = business OR
            (u."progressionBusinessId" IS NULL AND (business IS NULL OR EXISTS (
              SELECT 1 FROM public."ProgressionBusiness" b WHERE b.id = business AND b."isTsp"
            ))))
        ELSE false
      END
  )
$scope$;
REVOKE ALL ON FUNCTION public.mcp_file_permitted(text,text,text,text) FROM PUBLIC;

DO $install$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tsp_mcp') THEN
    GRANT EXECUTE ON FUNCTION public.mcp_visible_owners() TO tsp_mcp;
    GRANT EXECUTE ON FUNCTION public.mcp_file_permitted(text,text,text,text) TO tsp_mcp;
    ALTER TABLE public."PropertyTransaction" ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS mcp_live_file ON public."PropertyTransaction";
    CREATE POLICY mcp_live_file ON public."PropertyTransaction" AS RESTRICTIVE FOR ALL TO tsp_mcp
    USING (NOT "isDemo" AND status::text <> 'draft' AND
      public.mcp_file_permitted("agencyId","agentUserId","assignedUserId","progressionBusinessId"));
    ALTER TABLE public."Notification" ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS mcp_live_notification ON public."Notification";
    CREATE POLICY mcp_live_notification ON public."Notification" AS RESTRICTIVE FOR SELECT TO tsp_mcp
    USING ("transactionId" IS NULL OR EXISTS (
      SELECT 1 FROM public."PropertyTransaction" t WHERE t.id = "Notification"."transactionId"
    ));

    -- Owner-executed view. Only chains with a live file the actor can open
    -- may expose the existing shared fields. Never use drafts as neighbours.
    IF to_regclass('public.mcp_chain_shared') IS NOT NULL THEN
      CREATE OR REPLACE VIEW public.mcp_chain_shared AS
      SELECT t.id, t."propertyAddress", t.status, cl."chainId", cl.position
      FROM public."PropertyTransaction" t
      JOIN public."ChainLink" cl ON cl."transactionId" = t.id
      WHERE current_setting('app.mcp', true) = '1' AND t.status::text <> 'draft' AND NOT t."isDemo"
        AND EXISTS (
          SELECT 1 FROM public."ChainLink" own_cl
          JOIN public."PropertyTransaction" own_t ON own_t.id = own_cl."transactionId"
          WHERE own_cl."chainId" = cl."chainId" AND NOT own_t."isDemo" AND own_t.status::text <> 'draft'
            AND public.mcp_file_permitted(own_t."agencyId", own_t."agentUserId", own_t."assignedUserId", own_t."progressionBusinessId")
            AND CASE current_setting('app.scope_kind', true)
              WHEN 'agency' THEN own_t."agencyId" = ANY(string_to_array(current_setting('app.agency_ids', true), ','))
              WHEN 'business' THEN own_t."progressionBusinessId" = current_setting('app.business_id', true)
              WHEN 'assigned' THEN own_t."assignedUserId" = current_setting('app.user_id', true)
              ELSE false
            END
        );
    END IF;
  END IF;
END
$install$;
-- Continue using the same live membership function and the restrictive policy.
-- The two uncorrelated tests are true only for organisation-wide access:
-- an agency user who can open a sale with no owner or assignee can open
-- every live sale in that agency. Business-wide access is independent of
-- owner and assignee. Everyone else still needs the row-specific decision.
-- Each test is local to this SQL statement, never cached across requests.
DO $scope$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tsp_mcp') THEN
    ALTER POLICY mcp_live_file ON public."PropertyTransaction"
    USING (NOT "isDemo" AND status::text <> 'draft' AND
      CASE
        WHEN "agencyId" = (SELECT CASE
          WHEN current_setting('app.scope_kind', true) = 'agency'
            AND public.mcp_file_permitted(current_setting('app.agency_ids', true), NULL, NULL, NULL)
          THEN current_setting('app.agency_ids', true) END) THEN true
        WHEN "progressionBusinessId" = (SELECT CASE
          WHEN current_setting('app.scope_kind', true) = 'business'
            AND public.mcp_file_permitted(NULL, NULL, NULL, current_setting('app.business_id', true))
          THEN current_setting('app.business_id', true) END) THEN true
        ELSE public.mcp_file_permitted("agencyId","agentUserId","assignedUserId","progressionBusinessId")
      END);
  END IF;
END
$scope$;
-- A visible parent sale does not make a private progression-team
-- communication visible to the agency. Apply this even to projections
-- (latest activity, email evidence and counts) that do not fetch the flag.
-- The existing parent policy checks live membership and assignment.
DO $audience$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tsp_mcp') THEN
    ALTER TABLE public."OutboundMessage" ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS mcp_activity_audience ON public."OutboundMessage";
    CREATE POLICY mcp_activity_audience ON public."OutboundMessage" AS RESTRICTIVE FOR SELECT TO tsp_mcp
      USING (
        current_setting('app.mcp', true) = '1'
        AND CASE current_setting('app.scope_kind', true)
          WHEN 'agency' THEN NOT "businessOnly"
          WHEN 'business' THEN true
          WHEN 'assigned' THEN true
          ELSE false
        END
        AND method IS DISTINCT FROM 'whatsapp'
        AND channel <> 'whatsapp'
      );
  END IF;
END
$audience$;

COMMIT;
