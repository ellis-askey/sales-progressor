// scripts/mcp-emit-migration.ts
//
// Emits the CONSOLIDATED staging/prod MCP migration SQL from the AUTHORITATIVE source
// (lib/mcp/db/mcp-persistence.ts + lib/mcp/db/canonical-rls.ts — the same SQL the dev
// harness applies and every verify script exercises), so the migration can never drift
// from the verified code. Output: docs/active/connected-intelligence/migrations/
// staging_mcp_consolidated.generated.sql. PREPARATION ONLY — not executed anywhere.
//   npx tsx scripts/mcp-emit-migration.ts
// SCRIPTS_REGISTRY: dev tooling to assemble the Slice-5 migration from source.

import { writeFileSync } from "node:fs";
import { MCP_PERSISTENCE_SQL } from "@/lib/mcp/db/mcp-persistence";
import { CANONICAL_RLS_SQL } from "@/lib/mcp/db/canonical-rls";

const OUT = "C:/Users/ellis/Downloads/Sales Prog App/full/docs/active/connected-intelligence/migrations/staging_mcp_consolidated.generated.sql";

const header = `-- ============================================================================
-- CONSOLIDATED MCP STAGING MIGRATION (Slice 5 part B + persistence + operational)
-- GENERATED from lib/mcp/db/{mcp-persistence,canonical-rls}.ts by
-- scripts/mcp-emit-migration.ts — do NOT hand-edit; regenerate from source.
--
-- APPLY ORDER (staging first, then prod after sign-off — Law 3):
--   1. Deploy the branch so \`prisma db push\` (staging) / \`prisma migrate deploy\` (prod)
--      creates the ADDITIVE Prisma-modelled tables + columns:
--        - models McpOAuthClient, McpOAuthGrant
--        - SystemSetting.mcpEnabled (default false), SystemSetting.mcpDeliveryMode
--          (default 'intercept'), Agency.mcpEnabled (default false),
--          User.mcpEnabled (default false)
--      These are additive + default-deny, so MCP stays OFF and existing behaviour is
--      unchanged on deploy.
--   2. Provision the restricted role password OUT OF BAND (never in this file):
--        ALTER ROLE tsp_mcp PASSWORD '<MCP_DB_PASSWORD from the secret store>';
--   3. Run THIS file (idempotent) in the Supabase SQL editor against STAGING.
--
-- SAFETY: enabling RLS is INERT for the app/pooled role because it is BYPASSRLS; the
-- policies only ever gate tsp_mcp. The restricted role is NOBYPASSRLS NOINHERIT LOGIN.
-- ============================================================================

-- Create the restricted role if absent (password set out-of-band in step 2 above).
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
`;

const mid = `
-- ---------------------------------------------------------------------------
-- (B) Restricted-role grants + RLS policies + write-guard trigger + chain view
--     on the EXISTING canonical tables. Source: lib/mcp/db/canonical-rls.ts
--     NOTE: the dev harness also (re)creates tsp_app/tsp_mcp with dev passwords at
--     the top of CANONICAL_RLS_SQL; on staging/prod the role already exists (created
--     above) and tsp_app is the real app role — those dev CREATE ROLE lines are
--     idempotent (IF NOT EXISTS) and the dev-password ALTERs must be STRIPPED before
--     applying to staging (they are dev-only). Review the emitted SQL and remove any
--     \`ALTER ROLE ... PASSWORD 'tsp_..._pw'\` lines before running against staging.
-- ---------------------------------------------------------------------------
`;

// STAGING-CLEAN: drop the dev role-setup block + all tsp_app references by slicing
// CANONICAL_RLS_SQL from the FIRST tsp_mcp grant onward. The dev block creates tsp_app +
// tsp_mcp with hardcoded BYPASSRLS passwords (for the disposable embedded cluster only) and
// must NEVER reach staging — the staging app role is `postgres`, and tsp_mcp is created
// password-less by the header (password set out-of-band). Everything from the first
// `GRANT ... "PropertyTransaction" TO tsp_mcp` is tsp_mcp-scoped and staging-safe.
const RLS_MARKER = 'GRANT SELECT, INSERT, UPDATE ON "PropertyTransaction" TO tsp_mcp;';
const idx = CANONICAL_RLS_SQL.indexOf(RLS_MARKER);
if (idx === -1) throw new Error("RLS marker not found — refusing to emit an unverified migration");
const rlsStaging = CANONICAL_RLS_SQL.slice(idx);

// On staging the PRIVILEGED confirmation-effects runner is `postgres` (the BYPASSRLS app
// role), which OWNS the Mcp* tables it creates here — so the dev `GRANT ... TO tsp_app`
// lines (tsp_app is the dev-only app-role analogue) are both wrong-role and unnecessary.
// Strip them. Comments mentioning tsp_app are harmless and left in place.
const persistenceStaging = MCP_PERSISTENCE_SQL.replace(
  /^GRANT .* TO tsp_app;\s*$/gm,
  "-- (dev app-role grant removed for staging: the postgres app role owns these tables)",
);

const out = header + persistenceStaging + mid + rlsStaging + "\n";
// Safety assertions — refuse to write a migration that would create a dev role, reference
// tsp_app as a ROLE (grant/alter), or leak a dev password. (Comment text may say "tsp_app".)
for (const bad of ["CREATE ROLE tsp_app", "TO tsp_app", "ALTER ROLE tsp_app", "tsp_app_pw", "tsp_mcp_pw"]) {
  if (out.includes(bad)) throw new Error(`refusing to emit: migration still contains '${bad}'`);
}
writeFileSync(OUT, out);
process.stdout.write(`Wrote STAGING-CLEAN consolidated migration:\n  ${OUT}\n  (${out.length} bytes)\n`);
process.stdout.write("Verified: no tsp_app role, no dev passwords. tsp_mcp created password-less; set the password out-of-band.\n");
