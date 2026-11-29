"use server";

// Command Centre control surface for MCP (Connected Intelligence) — ADR-020/021/022.
// Server-ENFORCED: every action re-checks superadmin powers server-side (the UI is not the
// gate), audits via the existing admin-audit ledger, invalidates the controls cache so a
// toggle takes effect within the short TTL, and revalidates the page. No parallel admin
// system — reuses requireSession + hasSuperAdminPowers + recordAdminActionSafe + the
// existing Mcp* operational tables.

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { prisma } from "@/lib/prisma";
import { recordAdminActionSafe } from "@/lib/command/audit/write";
import { invalidateMcpControlsCache, type DeliveryMode } from "@/lib/services/mcp-controls";
import { revokeConnection, revokeAllForUser } from "@/lib/mcp/oauth/db-store";

type Result = { ok: true } | { ok: false; error: string };
const PATH = "/command/mcp";

async function guard() {
  const session = await requireSession();
  if (!hasSuperAdminPowers(session)) return { session: null, error: "Forbidden" as const };
  return { session, error: null };
}

async function setGlobal(data: { mcpEnabled?: boolean; mcpDeliveryMode?: DeliveryMode }, action: string): Promise<Result> {
  const { session, error } = await guard();
  if (!session) return { ok: false, error };
  const before = await prisma.systemSetting.findUnique({ where: { id: "singleton" }, select: { mcpEnabled: true, mcpDeliveryMode: true } });
  await prisma.systemSetting.upsert({
    where: { id: "singleton" },
    update: { ...data, updatedBy: session.user.id },
    create: { id: "singleton", ...data, updatedBy: session.user.id },
  });
  await recordAdminActionSafe({ adminUserId: session.user.id, action, targetType: "system", targetId: "singleton", beforeValue: before ?? {}, afterValue: data });
  invalidateMcpControlsCache();
  revalidatePath(PATH);
  return { ok: true };
}

/** Global MCP availability (the runtime kill switch). */
export async function setMcpGlobalEnabledAction(enabled: boolean): Promise<Result> {
  return setGlobal({ mcpEnabled: enabled }, "mcp.global.enabled");
}

/** Delivery mode for MCP-originated external comms (intercept | live). */
export async function setMcpDeliveryModeAction(mode: DeliveryMode): Promise<Result> {
  if (mode !== "intercept" && mode !== "live") return { ok: false, error: "Unknown delivery mode." };
  return setGlobal({ mcpDeliveryMode: mode }, "mcp.delivery_mode");
}

/** Emergency suspension: off + intercept in one action (ADR-022). */
export async function emergencySuspendMcpAction(): Promise<Result> {
  return setGlobal({ mcpEnabled: false, mcpDeliveryMode: "intercept" }, "mcp.emergency_suspend");
}

/** Controlled resume (enablement stays default-deny per agency/user). */
export async function resumeMcpAction(): Promise<Result> {
  return setGlobal({ mcpEnabled: true }, "mcp.resume");
}

export async function setAgencyMcpEnabledAction(agencyId: string, enabled: boolean): Promise<Result> {
  const { session, error } = await guard();
  if (!session) return { ok: false, error };
  const before = await prisma.agency.findUnique({ where: { id: agencyId }, select: { mcpEnabled: true } });
  if (!before) return { ok: false, error: "Agency not found." };
  await prisma.agency.update({ where: { id: agencyId }, data: { mcpEnabled: enabled } });
  await recordAdminActionSafe({ adminUserId: session.user.id, action: "mcp.agency.enabled", targetType: "agency", targetId: agencyId, beforeValue: before, afterValue: { mcpEnabled: enabled } });
  invalidateMcpControlsCache();
  revalidatePath(PATH);
  return { ok: true };
}

export async function setUserMcpEnabledAction(userId: string, enabled: boolean): Promise<Result> {
  const { session, error } = await guard();
  if (!session) return { ok: false, error };
  const before = await prisma.user.findUnique({ where: { id: userId }, select: { mcpEnabled: true } });
  if (!before) return { ok: false, error: "User not found." };
  await prisma.user.update({ where: { id: userId }, data: { mcpEnabled: enabled } });
  await recordAdminActionSafe({ adminUserId: session.user.id, action: "mcp.user.enabled", targetType: "user", targetId: userId, beforeValue: before, afterValue: { mcpEnabled: enabled } });
  invalidateMcpControlsCache();
  revalidatePath(PATH);
  return { ok: true };
}

/** Ordinary connection revocation (ADR-022): kill ONE MCP connection. */
export async function revokeMcpConnectionAction(grantId: string): Promise<Result> {
  const { session, error } = await guard();
  if (!session) return { ok: false, error };
  await revokeConnection(prisma, grantId);
  await recordAdminActionSafe({ adminUserId: session.user.id, action: "mcp.connection.revoke", targetType: "mcp_connection", targetId: grantId, beforeValue: {}, afterValue: { revoked: true } });
  revalidatePath(PATH);
  return { ok: true };
}

/** Revoke ALL of a user's MCP connections (e.g. alongside a sessionVersion bump). */
export async function revokeAllMcpConnectionsForUserAction(userId: string): Promise<Result> {
  const { session, error } = await guard();
  if (!session) return { ok: false, error };
  const n = await revokeAllForUser(prisma, userId);
  await recordAdminActionSafe({ adminUserId: session.user.id, action: "mcp.connection.revoke_all", targetType: "user", targetId: userId, beforeValue: {}, afterValue: { revoked: n } });
  revalidatePath(PATH);
  return { ok: true };
}
