import "server-only";
import { reviewGrantSessionVersion } from "@/lib/services/mcp-controls";
import { readPersistentApprovalStatus } from "@/lib/mcp/actions/persistence";
import { resolveMcpIdentity } from "@/lib/mcp/oauth/identity";
import { getMcpDb } from "./in-app";
import type { ApprovalRecord } from "./confirm-page";

// A link and a valid browser session do not confer access to the file.
// Recheck at both display and decision. Execution checks the binding again.
export async function canReviewApproval(a: ApprovalRecord, uid: string): Promise<boolean> {
  if (a.actor_user_id !== uid || !a.grant_id) return false;
  try {
    const version = await reviewGrantSessionVersion(uid, a.grant_id);
    if (version === null) return false;
    const mcp = getMcpDb();
    const { scope } = await resolveMcpIdentity(mcp, uid, version);
    const live = await readPersistentApprovalStatus(mcp, uid, a.id, { scope, grantId: a.grant_id });
    return live.status === "pending";
  } catch {
    return false;
  }
}
