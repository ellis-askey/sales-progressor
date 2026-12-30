import "server-only";
import { prisma } from "@/lib/prisma";
import { isMcpEnabledForUser } from "@/lib/services/mcp-controls";
import { readPersistentApprovalStatus } from "@/lib/mcp/actions/persistence";
import { resolveMcpIdentity } from "@/lib/mcp/oauth/identity";
import { getMcpDb } from "./in-app";
import type { ApprovalRecord } from "./confirm-page";

// A link and a valid browser session do not confer access to the file.
// Recheck at both display and decision. Execution checks the binding again.
export async function canReviewApproval(a: ApprovalRecord, uid: string): Promise<boolean> {
  if (a.actor_user_id !== uid || !a.grant_id) return false;
  try {
    if (!(await isMcpEnabledForUser(uid))) return false;
    const grant = await prisma.mcpOAuthGrant.findFirst({
      where: { id: a.grant_id, userId: uid, status: "consumed", realm: "tsp", revokedAt: null },
      select: { sessionVersion: true, scopes: true },
    });
    if (!grant || grant.sessionVersion === null || !grant.scopes.includes("sales:write")) return false;
    const mcp = getMcpDb();
    const { scope } = await resolveMcpIdentity(mcp, uid, grant.sessionVersion);
    const live = await readPersistentApprovalStatus(mcp, uid, a.id, { scope, grantId: a.grant_id });
    return live.status === "pending";
  } catch {
    return false;
  }
}
