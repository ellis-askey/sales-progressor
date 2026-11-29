// lib/services/mcp-controls.ts
//
// Server-enforced runtime controls for MCP (Connected Intelligence) — ADR-020/021/022.
// Lives OUTSIDE lib/mcp/** (it uses the app client) and is called by the app/route layer,
// the confirmation-effects runner, and the outbound-email drain. Everything here is
// DEFAULT-DENY / FAIL-CLOSED: a missing row, a read failure, or an unknown value resolves
// to the SAFE state (MCP off; delivery intercepted) — the opposite of aiEnabled()'s
// default-on, because MCP must never be silently enabled or silently start delivering.
//
//   • Global kill switch: SystemSetting.mcpEnabled (default false) + env break-glass
//     MCP_GLOBAL_DISABLE=true (hard off, no DB). Off == emergency suspension (ADR-022).
//   • Delivery mode (ADR-021): SystemSetting.mcpDeliveryMode ("intercept" default | "live").
//     Forced to "intercept" when suspended, on any non-production VERCEL_ENV, or via the
//     MCP_DELIVERY_MODE=intercept env override. "live" is only reachable by the DB flag on
//     production — so staging can never deliver MCP comms.
//   • Enablement (ADR-020, default-deny): a user may use MCP only when global AND the
//     user's agency AND the user are all enabled, and the account is active.

import { prisma } from "@/lib/prisma";

export type DeliveryMode = "intercept" | "live";
const TTL_MS = 10_000;
let cache: { enabled: boolean; mode: DeliveryMode; at: number } | null = null;

function envForcesSuspended(): boolean {
  return process.env.MCP_GLOBAL_DISABLE === "true";
}

async function readGlobal(): Promise<{ enabled: boolean; mode: DeliveryMode }> {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return { enabled: cache.enabled, mode: cache.mode };
  let enabled = false; // FAIL-CLOSED
  let mode: DeliveryMode = "intercept"; // FAIL-CLOSED
  try {
    const row = await prisma.systemSetting.findUnique({ where: { id: "singleton" }, select: { mcpEnabled: true, mcpDeliveryMode: true } });
    enabled = row?.mcpEnabled === true;
    mode = row?.mcpDeliveryMode === "live" ? "live" : "intercept"; // anything other than exactly "live" => intercept
  } catch {
    enabled = false; mode = "intercept"; // a settings-read failure must NOT enable MCP or start delivery
  }
  cache = { enabled, mode, at: now };
  return { enabled, mode };
}

/** The global MCP kill switch. Default-deny; env break-glass forces off. */
export async function isMcpGloballyEnabled(): Promise<boolean> {
  if (envForcesSuspended()) return false;
  return (await readGlobal()).enabled;
}

/** Emergency-suspension view of the same switch (ADR-022). */
export async function isMcpSuspended(): Promise<boolean> {
  return !(await isMcpGloballyEnabled());
}

/** MCP-originated external-comms delivery mode (ADR-021). Fail-closed to "intercept". */
export async function getMcpDeliveryMode(): Promise<DeliveryMode> {
  if (envForcesSuspended()) return "intercept";
  // Non-production environments NEVER deliver MCP comms, regardless of the stored flag.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return "intercept";
  if (process.env.MCP_DELIVERY_MODE === "intercept") return "intercept";
  return (await readGlobal()).mode;
}
export async function isMcpDeliveryLive(): Promise<boolean> {
  return (await getMcpDeliveryMode()) === "live";
}

/**
 * Per-user enablement (ADR-020): global AND the user's agency AND the user, all
 * default-deny, and the account must be active. Fail-closed on any read error.
 */
export async function isMcpEnabledForUser(userId: string): Promise<boolean> {
  if (!(await isMcpGloballyEnabled())) return false;
  try {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { mcpEnabled: true, deactivatedAt: true, agencyId: true } });
    if (!u || u.deactivatedAt || !u.mcpEnabled || !u.agencyId) return false;
    const a = await prisma.agency.findUnique({ where: { id: u.agencyId }, select: { mcpEnabled: true } });
    return a?.mcpEnabled === true;
  } catch {
    return false; // fail-closed
  }
}

/** Clear the in-process cache so the next read reflects a just-written toggle. */
export function invalidateMcpControlsCache(): void {
  cache = null;
}
