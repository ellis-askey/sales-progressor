// scripts/mcp-fix-sender-rls.ts
//
// Applies the sender-resolution grant/policy fix to an ALREADY-RUNNING disposable dev
// DB (default the remote-demo cluster on 127.0.0.1:5461), live, without a restart — so
// an active demonstration session keeps its connection. Idempotent. Mirrors exactly the
// DDL now in lib/mcp/db/canonical-rls.ts (so a fresh boot already includes it). Dev only.
//
// Run: npx tsx scripts/mcp-fix-sender-rls.ts [superuserUrl]
// SCRIPTS_REGISTRY: one-shot hotfix applier for the slice-4 demo. Delete after the demo.

import { Client } from "pg";

const URL = process.argv[2] ?? "postgresql://postgres:postgres@127.0.0.1:5461/postgres";
const DDL = `
GRANT SELECT (id, name, email, role, "agencyId", "progressionBusinessId", "progressionBusinessRole", "canViewAllFiles", "deactivatedAt", "sessionVersion", "preferredSenderEmail") ON "User" TO tsp_mcp;
DROP POLICY IF EXISTS mcp_user_sender ON "User";
CREATE POLICY mcp_user_sender ON "User" FOR SELECT TO tsp_mcp
USING (
  current_setting('app.mcp', true) = '1'
  AND EXISTS (SELECT 1 FROM "PropertyTransaction" t WHERE t."agentUserId" = "User".id OR t."assignedUserId" = "User".id)
);
`;

async function main() {
  const c = new Client({ connectionString: URL });
  await c.connect();
  try {
    await c.query(DDL);
    // Confirm the policy + the column grant are present.
    const pol = (await c.query(`SELECT policyname FROM pg_policies WHERE tablename='User' AND policyname='mcp_user_sender'`)).rowCount;
    const col = (await c.query(`SELECT 1 FROM information_schema.column_privileges WHERE grantee='tsp_mcp' AND table_name='User' AND column_name='preferredSenderEmail'`)).rowCount;
    process.stdout.write(`applied: mcp_user_sender policy present=${pol}, preferredSenderEmail grant present=${col}\n`);
  } finally {
    await c.end();
  }
}
main().catch((e) => { process.stderr.write(`fix fatal: ${(e as Error).stack ?? e}\n`); process.exit(1); });
