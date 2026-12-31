import "server-only";
import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { londonDayBounds, toUKDateStr } from "@/lib/utils";
import { completionFileWhere, getAgentCompletions, getCompletionsMomentum } from "./agent";
import { mcpActivityScope } from "./mcp-bell";

type Input = {
  view: "completionDiary" | "completedSales" | "completionPerformance";
  fromDate?: string; toDate?: string; address?: string; limit?: number; offset?: number;
  bucket?: "overdue" | "this_week" | "next_week" | "later" | "no_date";
};
// Resolve both midnights separately. The UK clock change can make the day 23 or 25 hours.
const ukMidnight = (iso: string, plus = 0) =>
  londonDayBounds(new Date(Date.parse(iso + "T12:00:00Z") + plus * 86400000)).start;
const day = (date: Date | null) => date ? toUKDateStr(date) : null;

// The page uses rolling 7 and 14 day boundaries, not Monday to Sunday.
function urgency(now: Date) {
  const today = toUKDateStr(now);
  const seven = toUKDateStr(new Date(+now + 7 * 86400000));
  const fourteen = toUKDateStr(new Date(+now + 14 * 86400000));
  return (date: string | null) => !date ? "no_date" : date < today ? "overdue" :
    date < seven ? "this_week" : date < fourteen ? "next_week" : "later";
}

export async function readCompletionReport(mcp: McpPrisma, scope: AccessScope, userId: string, input: Input) {
  const { view, bucket, fromDate, toDate, address, offset = 0, limit = 25 } = input;
  if ((fromDate && toDate && fromDate > toDate) || (bucket && view !== "completionDiary") ||
      (bucket === "no_date" && (fromDate || toDate)) ||
      (view === "completionPerformance" && (fromDate || toDate || address || input.offset != null || input.limit != null))) {
    return { available: false, note: "Choose an inclusive range for the diary or completed list. Performance uses TSP’s fixed periods. Undated sales cannot have a date filter." };
  }
  const { vis, files } = await mcpActivityScope(mcp, scope, userId);
  // The visibility stored on the TSP profile can only narrow the current grant.
  const status = view === "completionDiary" ? "active" : "completed";
  const visible: Prisma.PropertyTransactionWhereInput = { AND: [files, { status, isDemo: false }] };
  if (view === "completedSales") {
    return mcp.withScopeAndActor(scope, userId, async tx => {
      const base = completionFileWhere(vis, visible);
      const where: Prisma.PropertyTransactionWhereInput = { AND: [base,
        ...(address ? [{ propertyAddress: { contains: address, mode: "insensitive" as const } }] : []),
        ...(fromDate || toDate ? [{ completionDate: {
          ...(fromDate ? { gte: ukMidnight(fromDate) } : {}),
          ...(toDate ? { lt: ukMidnight(toDate, 1) } : {}),
        } }] : []),
      ] };
      const [total, matching, rows] = await Promise.all([
        tx.propertyTransaction.count({ where: base }),
        tx.propertyTransaction.count({ where }),
        tx.propertyTransaction.findMany({ where, select: { id: true, propertyAddress: true, completionDate: true,
          purchasePrice: true, exchangedAt: true }, orderBy: [{ completionDate: "desc" }, { id: "asc" }], take: limit, skip: offset }),
      ]);
      return { view, total, matching, nextOffset: offset + rows.length < matching ? offset + rows.length : null,
        items: rows.map(r => ({ saleRef: r.id, address: r.propertyAddress, exchanged: day(r.exchangedAt),
          completed: day(r.completionDate), pricePence: r.purchasePrice })),
        note: "Completed sales in your current TSP view. Dates are inclusive UK dates. Values are in pence." };
    });
  }

  // The TSP calculations use its service connection. Intersect them with
  // the authorised ids before counts, fee calculation and performance samples.
  const ids = await mcp.withScopeAndActor(scope, userId, tx =>
    tx.propertyTransaction.findMany({ where: visible, select: { id: true } }));
  const restriction = { AND: [visible, { id: { in: ids.map(row => row.id) } }] };
  if (view === "completionPerformance") {
    const performance = await getCompletionsMomentum(vis, restriction);
    return {
      view, performance,
      note: "Completed sales and value cover 30 days. Average exchange to completion and the 12-week target use eligible completions in the last 180 days. Check each sample size. A missing average or percentage is not zero.",
    };
  }
  const diary = await getAgentCompletions(vis, restriction);
  const now = new Date();
  const classify = urgency(now);
  const counts = { overdue: 0, this_week: 0, next_week: 0, later: 0, no_date: 0 };
  const items = diary.files.map(r => {
    const planned = day(r.completionDate);
    const group = classify(planned);
    counts[group]++;
    return { saleRef: r.id, address: r.propertyAddress, exchanged: day(r.exchangedAt), planned,
      bucket: group, pricePence: r.purchasePrice, viewerFeePence: r.viewerFeePence };
  }).filter(r => (!bucket || r.bucket === bucket) &&
    (!fromDate || (r.planned && r.planned >= fromDate)) && (!toDate || (r.planned && r.planned <= toDate)) &&
    (!address || r.address.toLowerCase().includes(address.toLowerCase())))
    .sort((a, b) => (a.planned ?? "z").localeCompare(b.planned ?? "z") || a.saleRef.localeCompare(b.saleRef));
  const end = offset + limit;
  return { view, today: toUKDateStr(now), counts, total: diary.files.length, matching: items.length,
    feeAudience: diary.feeAudience, matchedFeesPence: items.reduce((sum, r) => sum + (r.viewerFeePence ?? 0), 0),
    missingFees: items.filter(r => r.viewerFeePence == null).length, items: items.slice(offset, end),
    nextOffset: end < items.length ? end : null,
    note: "Exchanged sales still waiting for completion. Counts precede filters. This week and next week are rolling seven-day windows from today. Fees are the viewer’s diary figures in pence. Check missing fees before quoting a total." };
}
