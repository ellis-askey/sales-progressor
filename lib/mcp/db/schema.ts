// lib/mcp/db/schema.ts
//
// DDL for the disposable local Postgres that proves database-enforced agency
// isolation + write protection for the MCP path (package P-G). Synthetic only;
// NEVER applied to staging/production.
//
// Two roles model the production reality (confirmed by the P-B checks):
//   • tsp_app — the ORDINARY application role, BYPASSRLS (like prod `postgres`).
//     The database treats it as a trusted application connection.
//   • tsp_mcp — the RESTRICTED MCP role: NOT a superuser, NOT BYPASSRLS, NOINHERIT,
//     minimal grants. Every MCP query runs as this role and is therefore subject
//     to RLS + the write-guard triggers. Because MCP uses a DISTINCT role, an MCP
//     request can NEVER be mistaken for a trusted ordinary-app write.
//
// Identity/scope is propagated as TRANSACTION-LOCAL settings (set_config(...,true)),
// so it resets at commit/rollback and cannot carry over between pooled connections.
// Missing context => RLS matches no rows and the write trigger RAISEs (fail-closed).

export const MCP_DB_ROLE = "tsp_mcp";
export const APP_DB_ROLE = "tsp_app";
export const MCP_DB_PASSWORD = "mcp_pw_synthetic";
export const APP_DB_PASSWORD = "app_pw_synthetic";

export const SETUP_SQL = `
-- -- Roles --------------------------------------------------------------------
DROP ROLE IF EXISTS ${MCP_DB_ROLE};
DROP ROLE IF EXISTS ${APP_DB_ROLE};
CREATE ROLE ${APP_DB_ROLE} LOGIN PASSWORD '${APP_DB_PASSWORD}' BYPASSRLS NOINHERIT;
CREATE ROLE ${MCP_DB_ROLE} LOGIN PASSWORD '${MCP_DB_PASSWORD}' NOINHERIT;

-- -- Tables (owned by the bootstrap superuser) --------------------------------
CREATE TABLE property_transaction (
  id text PRIMARY KEY,
  agency_id text NOT NULL,
  assigned_user_id text,
  address text
);
-- high-impact write tables carry a denormalised agency/assignee so RLS read
-- policies need no self-join (the BEFORE trigger stamps them from the parent tx).
CREATE TABLE sale_note (
  id serial PRIMARY KEY,
  transaction_id text NOT NULL REFERENCES property_transaction(id),
  content text,
  kind text,
  created_by text,
  agency_id text,
  assigned_user_id text
);
CREATE TABLE milestone_completion (
  id serial PRIMARY KEY,
  transaction_id text NOT NULL REFERENCES property_transaction(id),
  code text,
  state text,
  agency_id text,
  assigned_user_id text
);
-- shared chain (denormalised: the OTHER side's agency/assignee for the read policy)
CREATE TABLE chain_link (
  transaction_id text NOT NULL,
  linked_transaction_id text NOT NULL,
  linked_agency_id text,
  linked_assigned_user_id text
);

-- -- Grants to the restricted MCP role (everything still gated by RLS/triggers) -
GRANT SELECT ON property_transaction TO ${MCP_DB_ROLE};
GRANT SELECT ON chain_link TO ${MCP_DB_ROLE};
GRANT SELECT, INSERT, UPDATE ON sale_note TO ${MCP_DB_ROLE};
GRANT SELECT, INSERT, UPDATE ON milestone_completion TO ${MCP_DB_ROLE};
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${MCP_DB_ROLE};

-- -- Row-Level Security (reads) — only for the MCP role, keyed to the GUCs -----
ALTER TABLE property_transaction ENABLE ROW LEVEL SECURITY;
ALTER TABLE property_transaction FORCE ROW LEVEL SECURITY;
ALTER TABLE sale_note ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_note FORCE ROW LEVEL SECURITY;
ALTER TABLE milestone_completion ENABLE ROW LEVEL SECURITY;
ALTER TABLE milestone_completion FORCE ROW LEVEL SECURITY;
ALTER TABLE chain_link ENABLE ROW LEVEL SECURITY;
ALTER TABLE chain_link FORCE ROW LEVEL SECURITY;

-- current_setting(..., true) returns NULL when unset => the predicate is false =>
-- NO rows => fail-closed when the MCP context is missing.
CREATE POLICY mcp_pt_read ON property_transaction FOR SELECT TO ${MCP_DB_ROLE} USING (
  current_setting('app.mcp', true) = '1' AND (
       (current_setting('app.mcp_scope', true) = 'agency'   AND agency_id = current_setting('app.mcp_agency', true))
    OR (current_setting('app.mcp_scope', true) = 'assigned' AND assigned_user_id = current_setting('app.mcp_user', true))
    -- shared chain: readable if chain-linked to an in-scope transaction (shared
    -- fields only — private notes are NOT shared, see sale_note policy below).
    OR EXISTS (
         SELECT 1 FROM chain_link cl
         WHERE cl.transaction_id = property_transaction.id
           AND (   (current_setting('app.mcp_scope', true) = 'agency'   AND cl.linked_agency_id = current_setting('app.mcp_agency', true))
                OR (current_setting('app.mcp_scope', true) = 'assigned' AND cl.linked_assigned_user_id = current_setting('app.mcp_user', true)) )
       )
  )
);
CREATE POLICY mcp_chain_read ON chain_link FOR SELECT TO ${MCP_DB_ROLE} USING (current_setting('app.mcp', true) = '1');

-- Notes / milestones: DIRECT scope only (no chain sharing of private records).
CREATE POLICY mcp_note_read ON sale_note FOR SELECT TO ${MCP_DB_ROLE} USING (
  current_setting('app.mcp', true) = '1' AND (
       (current_setting('app.mcp_scope', true) = 'agency'   AND agency_id = current_setting('app.mcp_agency', true))
    OR (current_setting('app.mcp_scope', true) = 'assigned' AND assigned_user_id = current_setting('app.mcp_user', true)) )
);
CREATE POLICY mcp_note_write ON sale_note FOR INSERT TO ${MCP_DB_ROLE} WITH CHECK (current_setting('app.mcp', true) = '1');
CREATE POLICY mcp_note_update ON sale_note FOR UPDATE TO ${MCP_DB_ROLE} USING (current_setting('app.mcp', true) = '1') WITH CHECK (current_setting('app.mcp', true) = '1');
CREATE POLICY mcp_ms_read ON milestone_completion FOR SELECT TO ${MCP_DB_ROLE} USING (
  current_setting('app.mcp', true) = '1' AND (
       (current_setting('app.mcp_scope', true) = 'agency'   AND agency_id = current_setting('app.mcp_agency', true))
    OR (current_setting('app.mcp_scope', true) = 'assigned' AND assigned_user_id = current_setting('app.mcp_user', true)) )
);
CREATE POLICY mcp_ms_write ON milestone_completion FOR INSERT TO ${MCP_DB_ROLE} WITH CHECK (current_setting('app.mcp', true) = '1');
CREATE POLICY mcp_ms_update ON milestone_completion FOR UPDATE TO ${MCP_DB_ROLE} USING (current_setting('app.mcp', true) = '1') WITH CHECK (current_setting('app.mcp', true) = '1');

-- -- Write guard (triggers) — the authoritative high-impact write protection ---
-- Fires regardless of BYPASSRLS. SECURITY DEFINER (owned by the superuser) with a
-- pinned search_path, so it reads the parent transaction WITHOUT RLS to resolve
-- the true agency, stamps the denormalised columns, and RAISEs unless the MCP
-- context is present AND authorises the target property. Ordinary-app writes
-- (tsp_app) are left to the application layer (this guard no-ops for them).
CREATE OR REPLACE FUNCTION mcp_write_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $fn$
DECLARE tx_agency text; tx_assignee text; scope text; ok boolean;
BEGIN
  -- session_user = the LOGIN role (tsp_mcp/tsp_app), unaffected by SECURITY DEFINER
  -- (current_user would be the function owner here).
  IF session_user <> '${MCP_DB_ROLE}' THEN
    RETURN COALESCE(NEW, OLD); -- ordinary application write — not guarded here
  END IF;
  IF current_setting('app.mcp', true) IS DISTINCT FROM '1' THEN
    RAISE EXCEPTION 'MCP write rejected: no MCP security context (fail-closed)';
  END IF;
  SELECT agency_id, assigned_user_id INTO tx_agency, tx_assignee
    FROM property_transaction WHERE id = COALESCE(NEW.transaction_id, OLD.transaction_id);
  IF tx_agency IS NULL THEN
    RAISE EXCEPTION 'MCP write rejected: unknown property %', COALESCE(NEW.transaction_id, OLD.transaction_id);
  END IF;
  scope := current_setting('app.mcp_scope', true);
  ok := (scope = 'agency'   AND tx_agency = current_setting('app.mcp_agency', true))
     OR (scope = 'assigned' AND tx_assignee IS NOT NULL AND tx_assignee = current_setting('app.mcp_user', true));
  IF NOT ok THEN
    RAISE EXCEPTION 'MCP write rejected: property % is outside the authorised scope', COALESCE(NEW.transaction_id, OLD.transaction_id);
  END IF;
  IF TG_OP <> 'DELETE' THEN
    NEW.agency_id := tx_agency;
    NEW.assigned_user_id := tx_assignee;
    RETURN NEW;
  END IF;
  RETURN OLD;
END; $fn$;
REVOKE EXECUTE ON FUNCTION mcp_write_guard() FROM PUBLIC;

CREATE TRIGGER trg_note_guard BEFORE INSERT OR UPDATE OR DELETE ON sale_note
  FOR EACH ROW EXECUTE FUNCTION mcp_write_guard();
CREATE TRIGGER trg_ms_guard BEFORE INSERT OR UPDATE OR DELETE ON milestone_completion
  FOR EACH ROW EXECUTE FUNCTION mcp_write_guard();
`;

export const SEED_SQL = `
INSERT INTO property_transaction (id, agency_id, assigned_user_id, address) VALUES
  ('A1', 'agency-a', 'prog-1', '12 Oak Avenue'),
  ('A2', 'agency-a', NULL,     '5 Maple Close'),
  ('B1', 'agency-b', NULL,     '88 Riverside Walk'),
  ('B2', 'agency-b', NULL,     '3 Canal Street');     -- NOT chain-linked to Agency A
-- A1 (agency-a) and B1 (agency-b) are in a shared chain. The link carries only the
-- OTHER side's AGENCY (not the assigned progressor), so the shared read is agency-
-- scoped — a TSP progressor assigned A1 does NOT inherit B1 via the chain.
INSERT INTO chain_link (transaction_id, linked_transaction_id, linked_agency_id, linked_assigned_user_id) VALUES
  ('A1', 'B1', 'agency-b', NULL),
  ('B1', 'A1', 'agency-a', NULL);
INSERT INTO sale_note (transaction_id, content, kind, created_by, agency_id, assigned_user_id) VALUES
  ('A1', 'Private note on A1', 'note', 'app', 'agency-a', 'prog-1'),
  ('B1', 'Private note on B1', 'note', 'app', 'agency-b', NULL);
INSERT INTO milestone_completion (transaction_id, code, state, agency_id, assigned_user_id) VALUES
  ('A1', 'VM10', 'complete', 'agency-a', 'prog-1'),
  ('B1', 'PM8', 'available', 'agency-b', NULL);
`;
