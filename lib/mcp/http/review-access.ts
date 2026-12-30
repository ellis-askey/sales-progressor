import "server-only";
import { membershipKey, OPTIONAL_SCOPES, validPermissions } from "@/lib/mcp/oauth/permissions";
import { reviewGrant } from "@/lib/services/mcp-controls";
import { readPersistentApprovalStatus } from "@/lib/mcp/actions/persistence";
import { resolveMcpIdentity } from "@/lib/mcp/oauth/identity";
import { getMcpDb } from "./in-app";
import type { ApprovalRecord } from "./confirm-page";

// A link and a valid browser session do not confer access to the file.
// Recheck at both display and decision. Execution checks the binding again.
export async function canReviewApproval(a: ApprovalRecord, uid: string): Promise<boolean> {
  if (a.actor_user_id !== uid || !a.grant_id) return false;
  try {
    const grant = await reviewGrant(uid, a.grant_id);
    if (!grant || grant.sessionVersion === null || !validPermissions(grant.scopes)) return false;
    const mcp = getMcpDb();
    const { scope, identity } = await resolveMcpIdentity(mcp, uid, grant.sessionVersion);
    if (grant.scopes.some(s => OPTIONAL_SCOPES.includes(s)) &&
        (!grant.accountBinding || grant.accountBinding !== membershipKey(identity))) return false;
    const live = await readPersistentApprovalStatus(mcp, uid, a.id, { scope, grantId: a.grant_id, permissions: grant.scopes });
    return live.status === "pending";
  } catch {
    return false;
  }
}
