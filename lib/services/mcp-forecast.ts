import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { toUKDateStr } from "@/lib/utils";
import { getPipelineStageMap } from "./pipeline";
import { calculateRiskScore } from "./risk";
import { listTransactions } from "./transactions";
import { mcpActivityScope } from "./mcp-bell";

const advanced = new Set(["enquiries", "contracts", "exchange", "completion"]);
const day = 86_400_000;
type Row = Awaited<ReturnType<typeof listTransactions>>[number];

// Same health inputs as TransactionRowView.riskLevelForRow. Stage, viewer
// fees and active-round health come from the native All Files services.
function windowFor(row: Row, stage: string | undefined, now: Date) {
  if (!stage || !advanced.has(stage)) return 20;
  const h = row.health;
  const risk = calculateRiskScore({
    onTrack: h.onTrack, escalatedTaskCount: h.escalatedTasks, overdueTaskCount: h.pendingOverdueTasks,
    daysSinceLastActivity: h.lastActivityAt ? Math.floor((+now - +new Date(h.lastActivityAt)) / day) : null,
    daysStuckOnMilestone: h.daysStuckOnMilestone, awaitingDeposit: h.awaitingDeposit, inChain: h.inChain, exchanged: h.exchanged,
  });
  return risk.level === "high" ? 11 : 5;
}

export async function readExchangeForecast(mcp: McpPrisma, scope: AccessScope, userId: string,
  { offset = 0, limit = 25 }: { offset?: number; limit?: number }) {
  const now = new Date();
  const { live, vis, files, session } = await mcpActivityScope(mcp, scope, userId);
  const agency = !!live.agencyId && !live.progressionBusinessId && (live.role === "director" || live.role === "negotiator");
  if (!agency && live.role !== "sales_progressor") throw new Error();
  const active: Prisma.PropertyTransactionWhereInput = { AND: [files, { status: "active", isDemo: false }] };
  const permitted = await mcp.withScopeAndActor(scope, userId, tx =>
    tx.propertyTransaction.findMany({ where: active, select: { id: true } }));
  // Intersect before loading any file details and recheck before returning
  // totals. A revoked file must not survive in an aggregate or an example.
  const rows = await listTransactions(session.user.agencyId, agency && !vis.seeAll ? userId : undefined,
    agency && vis.seeAll ? { allAgentFiles: true, firmName: vis.firmName } : undefined, agency ? undefined : scope,
    undefined, { AND: [active, { id: { in: permitted.map(r => r.id) } }] });
  const ids = rows.map(r => r.id);
  const stages = await getPipelineStageMap(ids, new Map(rows.map(r => [r.id, r.purchaseType])));
  const fresh = await mcpActivityScope(mcp, scope, userId);
  if (!isDeepStrictEqual(vis, fresh.vis) || !isDeepStrictEqual(live, fresh.live)) throw new Error();
  const monthlyFeeTargetPence = await mcp.withScopeAndActor(scope, userId, async tx => {
    const stillVisible = await tx.propertyTransaction.count({ where: { AND: [active, fresh.files, { id: { in: ids } }] } });
    if (stillVisible !== ids.length) throw new Error();
    if (!agency) return null;
    return (await tx.agency.findFirstOrThrow({ where: { id: session.user.agencyId, mcpEnabled: true },
      select: { monthlyFeeTargetPence: true } })).monthlyFeeTargetPence;
  });
  const [year, month] = toUKDateStr(now).split("-").map(Number);
  const buckets = Array.from({ length: 12 }, (_, i) => ({
    month: new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 7),
    files: 0, feesPence: 0, likelyFiles: 0, likelyFeesPence: 0, atRiskFiles: 0, atRiskFeesPence: 0,
    earliest: null as string | null, latest: null as string | null,
  }));
  let noDate = 0, outsidePeriod = 0;
  const items = rows.map(row => {
    const prediction = row.overridePredictedDate ?? row.expectedExchangeDate;
    const predictedExchange = prediction && toUKDateStr(prediction);
    const bucket = buckets.find(b => b.month === predictedExchange?.slice(0, 7));
    const spread = windowFor(row, stages.get(row.id), now);
    const likely = spread === 5;
    if (!prediction) noDate++;
    else if (!bucket) outsidePeriod++;
    else {
      const start = toUKDateStr(new Date(+prediction - spread * day));
      const end = toUKDateStr(new Date(+prediction + spread * day));
      if (!bucket.earliest || start < bucket.earliest) bucket.earliest = start;
      if (!bucket.latest || end > bucket.latest) bucket.latest = end;
      bucket.files++;
      bucket.feesPence += row.feePence;
      if (likely) { bucket.likelyFiles++; bucket.likelyFeesPence += row.feePence; }
      else { bucket.atRiskFiles++; bucket.atRiskFeesPence += row.feePence; }
    }
    return { saleRef: row.id, address: row.propertyAddress, predictedExchange, viewerFeePence: row.feePence,
      group: !prediction ? "no_date" : !bucket ? "outside_period" : likely ? "likely" : "at_risk" };
  }).sort((a, b) => (a.predictedExchange ?? "~").localeCompare(b.predictedExchange ?? "~") || a.saleRef.localeCompare(b.saleRef));
  let cumulativeFeesPence = 0, cumulativeFiles = 0;
  const months = buckets.map((b, i) => {
    cumulativeFeesPence += b.feesPence;
    cumulativeFiles += b.files;
    return { ...b, cumulativeFeesPence, cumulativeFiles,
      differencePence: monthlyFeeTargetPence === null ? null : b.feesPence - monthlyFeeTargetPence,
      cumulativeDifferencePence: monthlyFeeTargetPence === null ? null : cumulativeFeesPence - (i + 1) * monthlyFeeTargetPence };
  });
  return { available: true, months, monthlyFeeTargetPence, noDate, outsidePeriod, totalActive: rows.length,
    feeAudience: agency ? "agency" : live.progressionBusinessId ? "business" : "progression",
    items: items.slice(offset, offset + limit), nextOffset: offset + limit < items.length ? offset + limit : null,
    note: "Visible active files only. Months use predicted exchange dates in the UK. Likely and at risk reflect stage and file health. All amounts are in pence. Negative differences show a shortfall against the whole agency target. These estimates do not establish an invoice amount or date." };
}
