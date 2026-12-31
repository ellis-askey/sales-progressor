import "server-only";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { toUKDateStr } from "@/lib/utils";
import { getAgentUpdatesFeed, type UpdateFeedEntry } from "./agent";
import { mcpActivityScope } from "./mcp-bell";

type Filter = { day?: string; kinds?: UpdateFeedEntry["kind"][]; sides?: ("vendor" | "purchaser")[];
  stages?: string[]; who?: UpdateFeedEntry["who"][]; saleRef?: string; address?: string };

// Explicit fields only. Never export page props, actors' photos, storage
// addresses, signed links, document contents or raw alert payloads.
function detail(e: UpdateFeedEntry) {
  switch (e.kind) {
    case "milestone": return { code: e.code, stage: e.stageKey, sentence: e.sentence };
    case "price": return { oldPricePence: e.oldPrice, newPricePence: e.newPrice, reason: e.reason, byName: e.byName };
    case "note": return { content: e.content, byName: e.byName };
    case "reply": return { content: e.content };
    case "document": return { filename: e.filename, mimeType: e.mimeType, byName: e.byName };
    case "notification": return { sentence: e.sentence, label: e.pill };
  }
}

export async function readFileUpdates(mcp: McpPrisma, scope: AccessScope, userId: string, filters: Filter) {
  const { files, vis } = await mcpActivityScope(mcp, scope, userId);
  const rows = await getAgentUpdatesFeed(vis, false, files);
  const ids = [...new Set(rows.map(e => e.transaction.id))];
  // Recheck against the restricted connection after assembling the feed.
  const allowed = new Set((await mcp.withScopeAndActor(scope, userId, db =>
    db.propertyTransaction.findMany({ where: { id: { in: ids }, ...files }, select: { id: true } }))).map(t => t.id));
  return rows.filter(e => allowed.has(e.transaction.id) &&
    (!filters.saleRef || filters.saleRef === e.transaction.id) &&
    (!filters.address || e.transaction.propertyAddress.toLowerCase().includes(filters.address.toLowerCase())) &&
    (!filters.kinds || filters.kinds.includes(e.kind)) &&
    (!filters.who || filters.who.includes(e.who)) &&
    // CommsActivityFeed.passes keeps rows that have no side. Its stage
    // selector only removes steps, so notes and other activity still appear.
    (!filters.sides || !e.side || filters.sides.includes(e.side)) &&
    (!filters.stages || e.kind !== "milestone" || (e.stageKey && filters.stages.includes(e.stageKey))) &&
    (!filters.day || filters.day === toUKDateStr(e.at))
  ).map(e => ({
    saleRef: e.transaction.id, address: e.transaction.propertyAddress, kind: e.kind, side: e.side, who: e.who,
    day: toUKDateStr(e.at), at: e.at.toISOString(), ...detail(e),
  }));
}
