import "server-only";
import { isDeepStrictEqual } from "node:util";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import type { AccessScope } from "@/lib/security/access-scope";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { sessionForIdentity, scopeFromIdentity } from "@/lib/mcp/oauth/identity";
import { prisma } from "@/lib/prisma";
import { activityFileWhere, resolveAgentVisibility, resolveInternalVisibility } from "./agent";
import { BELL_MENU_LIMIT, readBellRows, readBellNotices } from "./agent-bell";

// The bell and Updates both narrow TSP visibility by the current connection.
// Return only files that pass both the captured scope and today's role.
export async function mcpActivityScope(mcp: McpPrisma, scope: AccessScope, userId: string) {
  if (scope.mcpFile?.id !== userId) throw new Error();
  const live = await mcp.readIdentity(userId);
  if (!live || live.deactivatedAt || (live.role === "negotiator" && live.fileOwners === undefined)) throw new Error();
  const current = scopeFromIdentity(live);
  const { mcpFile, ...bound } = scope;
  if (!mcpFile || !isDeepStrictEqual(bound, current)) throw new Error();
  current.mcpFile = { id: userId, owners: live.role === "negotiator" ? live.fileOwners ?? null : null };
  const files = { AND: [scopeTransactionWhere(scope), scopeTransactionWhere(current)] };
  const session = sessionForIdentity(live);
  const vis = live.role === "sales_progressor"
    ? resolveInternalVisibility(userId, live.role, false, live.progressionBusinessId, live.progressionBusinessRole, live.canViewAllFiles)
    : await resolveAgentVisibility(userId, session.user.agencyId);
  return { live, files, session, vis };
}

export async function readMcpBadges(mcp: McpPrisma, scope: AccessScope, userId: string) {
  const { live, session } = await mcpActivityScope(mcp, scope, userId);
  const owners = live.role === "negotiator" ? live.fileOwners ?? null : null;
  if (!isDeepStrictEqual(owners, scope.mcpFile?.owners)) throw new Error("Check file access");
  const { agencyUserHasSelfManagedFiles } = await import("@/lib/agent/self-managed-nav");
  const { computeNavBadgeCounts } = await import("@/lib/agent/nav-badges");
  const enabled = await agencyUserHasSelfManagedFiles(live.role, userId, live.agencyId);
  const counts = await computeNavBadgeCounts(session, enabled, scope);
  return { ...counts,
    note: "These are the numbers beside your TSP pages for permitted files and tasks. Completions are for today in the UK. The bell and What’s new are separate. Nothing was marked as read.",
  };
}

// Never promote a read into a bell clear. Use the current TSP baseline and
// the same bounded event sources as the menu. Every file is checked again
// under the restricted role before any typed result or count is returned.
export async function readMcpBell(mcp: McpPrisma, scope: AccessScope, userId: string,
  options: { limit?: number; unreadOnly?: boolean }) {
  const { live, files, session, vis } = await mcpActivityScope(mcp, scope, userId);
  const now = new Date();
  const { agentPreferences } = await prisma.user.findFirstOrThrow({
    where: { id: userId, sessionVersion: live.sessionVersion, role: live.role, agencyId: live.agencyId,
      progressionBusinessId: live.progressionBusinessId, deactivatedAt: null },
    select: { agentPreferences: true },
  });
  const saved = (agentPreferences as { agentBellClearedAt?: unknown } | null)?.agentBellClearedAt;
  // The first TSP mount starts at now. Chat mirrors that initial view
  // without persisting a baseline for someone who has never opened it.
  const since = typeof saved === "string" && Number.isFinite(Date.parse(saved)) ? new Date(saved) : now;
  // The restricted role cannot join User by firm name. Preserve TSP's firm
  // filter with opaque owner IDs, in addition to both connection boundaries.
  // A director's session has no owner list, so narrow to their agency here.
  let visibleFiles = activityFileWhere(vis, files);
  if (vis.seeAll && vis.firmName) {
    if (scope.kind !== "agency" || !live.agencyId || !scope.agencyIds.includes(live.agencyId)) throw new Error();
    const owners = live.role === "director"
      ? (await prisma.user.findMany({ where: { agencyId: live.agencyId, firmName: vis.firmName },
          select: { id: true } })).map(u => u.id)
      : live.fileOwners;
    if (!owners) throw new Error();
    visibleFiles = { AND: [files, { agencyId: live.agencyId, agentUserId: { in: owners } }] };
  }
  const notices = await mcp.withScopeAndActor(scope, userId, db => readBellNotices(db, userId, visibleFiles));
  const rows = await readBellRows(session, vis, now, { files, notices });
  const ids = [...new Set(rows.map(row => row.item.txId).filter(Boolean))];
  const allowed = new Set((await mcp.withScopeAndActor(scope, userId, db =>
    db.propertyTransaction.findMany({ where: { id: { in: ids }, ...files }, select: { id: true } }))).map(sale => sale.id));
  const records = rows.filter(row => !row.item.txId || allowed.has(row.item.txId)).map(({ type, at, item, countable }) => ({
    type, at: item.at, read: !countable || at <= since, address: item.address, saleRef: item.txId || null,
    sentence: item.sentence, updateLabel: item.updateLabel,
  }));
  const unseen = records.filter(item => !item.read);
  // A manual clear covers the entire visible bell, including items outside
  // the first menu page. It can never advance beyond what was reviewed.
  const through = unseen[0]?.at;
  const clear = through && Date.parse(through) <= now.getTime() ? {
    through, reviewRef: hashPayload([userId, saved, unseen]),
  } : null;
  const limit = Math.min(200, Math.max(1, options.limit ?? BELL_MENU_LIMIT));
  const notifications = (options.unreadOnly ? unseen : records).slice(0, limit);
  return {
    clear, unread: unseen.length, total: records.length, returned: notifications.length, notifications,
    note: "Your TSP bell for permitted files and visible tasks. Counts cover the bell window. Your own confirmations do not add to unread. Reading here leaves TSP unchanged.",
  };
}
