import "server-only";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { AccessScope } from "@/lib/security/access-scope";
import { agencyUserHasSelfManagedFiles } from "@/lib/agent/self-managed-nav";
import { getOpenEnquiries, type OpenEnquiryRow } from "./enquiries";
import { mcpActivityScope } from "./mcp-bell";

type Filters = {
  saleRef?: string; limit?: number; offset?: number; search?: string;
  side?: OpenEnquiryRow["currentlyWith"]; bucket?: OpenEnquiryRow["attentionBucket"];
  sort?: "attention" | "quietest" | "recent";
};

// Same fields and priority order as EnquiriesTriageList. The service owns all
// deadline calculations and attention buckets, including pack and personal holds.
function matches(r: OpenEnquiryRow, query: string) {
  return !query || [r.address, r.clientNames, r.vendorSolicitor, r.purchaserSolicitor, r.vendorSolicitorContactName,
    r.purchaserSolicitorContactName, r.vendorSolicitorEmail, r.purchaserSolicitorEmail]
    .some(s => s?.toLowerCase().includes(query));
}

const priority = (r: OpenEnquiryRow) => r.stalled ? 0 : r.needsAttention ? 1 : r.restingUntil ? 3 : 2;
const last = (r: OpenEnquiryRow) => r.lastMovement?.occurredAt.getTime() ?? 0;

export async function readEnquiryQueue(mcp: McpPrisma, scope: AccessScope, userId: string, f: Filters) {
  const { live, files, vis } = await mcpActivityScope(mcp, scope, userId);
  if (!["director", "negotiator", "sales_progressor"].includes(live.role)) throw new Error();
  if (!await agencyUserHasSelfManagedFiles(live.role, userId, live.agencyId)) {
    return { available: false, note: "The Enquiries queue needs a self-managed sale in your TSP sales history." };
  }
  const ownerUserId = live.role !== "sales_progressor" && !vis.seeAll ? userId : undefined;
  const rows = await getOpenEnquiries(scope, { ownerUserId, transactionId: f.saleRef }, files);
  // Intersect the page results with the actor-bound connection before searching,
  // counting or returning anything. Never emit a property photo, contact list,
  // solicitor email, message body or staff note in a queue summary.
  const ids = rows.map(r => r.transactionId);
  const allowed = new Set((await mcp.withScopeAndActor(scope, userId, tx =>
    tx.propertyTransaction.findMany({ where: { id: { in: ids }, status: "active", ...files }, select: { id: true } })))
    .map(t => t.id));
  const totals = { needChecking: 0, awaiting: 0, expected: 0, onHold: 0, withSellers: 0, withBuyers: 0 };
  const query = f.search?.trim().toLowerCase() ?? "";
  const list = rows.filter(r => {
    if (!allowed.has(r.transactionId)) return false;
    totals[r.attentionBucket]++;
    if (r.currentlyWith === "seller_solicitor") totals.withSellers++;
    else totals.withBuyers++;
    return (!f.side || r.currentlyWith === f.side) && (!f.bucket || r.attentionBucket === f.bucket) && matches(r, query);
  });
  if (f.sort === "recent") list.sort((a,b) => last(b) - last(a));
  else if (f.sort === "quietest") list.sort((a,b) => b.quietDays - a.quietDays);
  else list.sort((a,b) => priority(a) - priority(b) || b.quietDays - a.quietDays);
  const start = f.offset ?? 0;
  const end = start + (f.limit ?? 25);
  return {
    available: true, totalOpen: totals.withSellers + totals.withBuyers, totals, matching: list.length,
    nextOffset: end < list.length ? end : null,
    enquiries: list.slice(start, end).map(r => ({
      saleRef: r.transactionId, address: r.address, currentlyWith: r.currentlyWith, bucket: r.attentionBucket,
      needsAttention: r.needsAttention, stalled: r.stalled, awaitingPack: r.awaitingPack,
      quietDays: r.quietDays, partial: r.partial, chaseCount: r.chaseCount, lastMovementAt: r.lastMovement?.occurredAt ?? null,
      nextChaseAt: r.nextChaseAt, expectedRepliesBy: r.snoozeKind === "expected" ? r.expectedDate : null,
      personalReminderAt: r.snoozeKind === "personal" ? r.expectedDate : null,
    })),
    note: "TSP Enquiries in your current sales view. Totals precede the filters. A personal reminder is not a promised reply. Check the individual sale before chasing.",
  };
}
