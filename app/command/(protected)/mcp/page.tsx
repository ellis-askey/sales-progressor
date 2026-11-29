import { prisma } from "@/lib/prisma";
import { McpControlPanel } from "@/components/command/mcp/McpControlPanel";

export const dynamic = "force-dynamic";

// Command Centre MCP control + visibility surface. The (protected) layout gates superadmin.
// Reads are RESILIENT: the Mcp* operational tables + OAuth grants exist only after the
// Slice-5 migration, so each read falls back to empty pre-migration (the page still renders).
async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try { return await fn(); } catch { return fallback; }
}

export default async function McpCommandPage() {
  const settingsRow = await safe(() => prisma.systemSetting.findUnique({ where: { id: "singleton" }, select: { mcpEnabled: true, mcpDeliveryMode: true } }), null);
  const settings = { mcpEnabled: settingsRow?.mcpEnabled ?? false, mcpDeliveryMode: settingsRow?.mcpDeliveryMode ?? "intercept" };

  const agencies = await safe(() => prisma.agency.findMany({ where: { mcpEnabled: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }), []);
  const users = await safe(() => prisma.user.findMany({ where: { mcpEnabled: true }, select: { id: true, name: true, email: true }, orderBy: { name: "asc" } }), []);

  const connRows = await safe(() => prisma.mcpOAuthGrant.findMany({ where: { status: { in: ["code", "consumed"] } }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, userId: true, clientId: true, realm: true, createdAt: true, revokedAt: true } }), [] as Array<{ id: string; userId: string | null; clientId: string; realm: string; createdAt: Date; revokedAt: Date | null }>);
  const connections = connRows.map((c) => ({ ...c, createdAt: c.createdAt.toISOString(), revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null }));

  const approvalsRaw = await safe(() => prisma.$queryRaw<Array<{ id: string; status: string; actor_user_id: string; created_at: Date }>>`SELECT id, status, actor_user_id, created_at FROM "McpApproval" ORDER BY created_at DESC LIMIT 25`, []);
  const approvals = approvalsRaw.map((a) => ({ ...a, created_at: new Date(a.created_at).toISOString() }));

  const auditRaw = await safe(() => prisma.$queryRaw<Array<{ tool: string; action: string; outcome: string; actor_user_id: string; created_at: Date }>>`SELECT tool, action, outcome, actor_user_id, created_at FROM "McpIntegrationAudit" ORDER BY created_at DESC LIMIT 25`, []);
  const audit = auditRaw.map((a) => ({ ...a, created_at: new Date(a.created_at).toISOString() }));

  const effects = await safe(() => prisma.$queryRaw<Array<{ effect_kind: string; status: string; transaction_id: string; last_error: string | null }>>`SELECT effect_kind, status, transaction_id, last_error FROM "McpConfirmationEffect" WHERE status IN ('failed', 'held') ORDER BY updated_at DESC LIMIT 25`, []);

  return (
    <div style={{ padding: 24 }}>
      <McpControlPanel settings={settings} agencies={agencies} users={users} connections={connections} approvals={approvals} audit={audit} effects={effects} />
    </div>
  );
}
