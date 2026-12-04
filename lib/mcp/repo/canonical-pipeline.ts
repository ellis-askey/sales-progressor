// lib/mcp/repo/canonical-pipeline.ts
//
// Phase C: ONE consolidated, batched whole-book overview for the MCP layer, so an AI
// assistant can prioritise an entire agency's pipeline in a SINGLE tool call instead of
// retrieving every property individually (the 132-sale / ~790-call / ~2,400-query review).
//
// Isolation vs reuse: the app's hub/pipeline services (lib/services/hub.ts, pipeline.ts)
// run on the PRIVILEGED client + AgentVisibility, which would bypass the restricted-role
// RLS the entire MCP security model depends on. So this runs under mcpDb.withScope
// (tsp_mcp + transaction-local GUCs + RLS) and REUSES the canonical BUSINESS RULES rather
// than the privileged queries: the exact pipeline-board stage resolver
// (lib/milestones/display-stages.ts) and the same thresholds the hub uses — stalled =
// active + no genuine milestone completion in 14 days (hub.ts "Stalled"), exchange windows
// keyed on overridePredictedDate ?? expectedExchangeDate (hub.ts forecast buckets).
//
// Phase 1 consolidation (2026-12-03): terminal counts + the in-scope total come from a
// single DB GROUP-BY (no full-history scan into memory); the candidate (live / non-terminal)
// set is KEYSET-swept in CHUNK pages, EACH in its OWN short scoped transaction (sweepByChunks)
// so stageCounts + flags are EXACT across the whole set (not capped by the itemisation
// threshold) WITHOUT holding one long interactive transaction (Prisma's 5s cap) — a 10.5k
// sweep inside a single transaction expired at ~8s. Per-chunk memory + query size stay bounded
// (page <= CHUNK; child reads IN (<= CHUNK ids), no N+1, no unbounded IN, no OFFSET). The
// prioritised LIST is a bounded top-K; flags.needsAttention carries the exact total.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Prisma, TransactionStatus } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { prisma } from "@/lib/prisma";
import { recordAudit, type McpActor } from "@/lib/mcp/audit";
import { sweepByChunks } from "@/lib/mcp/repo/sweep";
import {
  resolveDisplayStages,
  currentBoardStage,
  DISPLAY_STAGES,
  type PurchaseTypeForStages,
  type MilestoneRowForStages,
} from "@/lib/milestones/display-stages";

const STAGE_NAME = new Map(DISPLAY_STAGES.map((s) => [s.key, s.name]));
// The codes that bound a display stage — derived from the canonical DISPLAY_STAGES
// definitions (same set pipeline.ts scans), so there is no second copy to drift.
const STAGE_CODES = [...new Set(DISPLAY_STAGES.flatMap((s) => [...s.entryCodes, ...s.exitCodes]))];
const STALL_DAYS = 14; // hub.ts "Stalled": no genuine milestone completion in 14 days
const CHUNK = 500; // keyset page size: bounds per-chunk memory + each child read's IN list
const MAX_PRIORITISED = 200; // bounded drill-down list (flags.needsAttention is the exact total)
const AT_RISK = new Set(["withdrawn", "fell_through", "fallen_through", "on_hold", "stalled"]);

export interface PipelineOverviewOpts {
  // Default view is the LIVE pipeline (active + on_hold). Pass true to include every
  // non-terminal status (adds draft); terminal (completed/withdrawn) are always summarised
  // as counts only, never itemised.
  includeAll?: boolean;
  nowMs: number; // injected so the handler controls "now" (and tests are deterministic)
}

export async function canonicalPipelineOverview(mcp: McpPrisma, scope: AccessScope, opts: PipelineOverviewOpts) {
  const now = new Date(opts.nowMs);
  const in7 = new Date(opts.nowMs + 7 * 864e5);
  const in30 = new Date(opts.nowMs + 30 * 864e5);
  const stallBefore = new Date(opts.nowMs - STALL_DAYS * 864e5);

  // Status histogram via ONE grouped aggregate: accurate lifetime terminal counts + the
  // in-scope total WITHOUT loading every historical row into memory (the GROUP BY runs in
  // the DB, under RLS). Own short transaction. Preserves terminalCounts exactly.
  const statusAgg = await mcp.withScope(scope, (tx) => tx.propertyTransaction.groupBy({ by: ["status"], where: scopeTransactionWhere(scope), _count: true }));
  const countByStatus = new Map<TransactionStatus, number>();
  for (const g of statusAgg) countByStatus.set(g.status, g._count);
  const totalInScope = [...countByStatus.values()].reduce((a, b) => a + b, 0);
  const terminalCounts = { completed: countByStatus.get("completed") ?? 0, withdrawn: countByStatus.get("withdrawn") ?? 0 };
  const terminal = new Set<TransactionStatus>(["completed", "withdrawn"]);
  // Itemised statuses: the live pipeline by default, or every non-terminal with includeAll.
  const candidateStatuses = (opts.includeAll
    ? [...countByStatus.keys()].filter((s) => !terminal.has(s))
    : (["active", "on_hold"] as TransactionStatus[])
  ).filter((s) => countByStatus.has(s));
  const candidateTotal = candidateStatuses.reduce((a, s) => a + (countByStatus.get(s) ?? 0), 0);

  const emptyFlags = { overdue: 0, stalled: 0, onHold: 0, exchangingThisWeek: 0, exchangingThisMonth: 0, chainRisk: 0, needsAttention: 0 };
  if (candidateTotal === 0) {
    return { totalInScope, shown: 0, terminalCounts, stageCounts: {} as Record<string, number>, flags: emptyFlags, prioritised: [], healthy: 0, truncated: false, note: "No live pipeline files in scope." };
  }

  const emptyForecast = { expectedExchangeDate: null, overridePredictedDate: null, targetCompletionDate: null };
  const daysAgo = (d: Date | null | undefined): number | null => (d ? Math.floor((opts.nowMs - new Date(d).getTime()) / 864e5) : null);

  // EXACT book-level aggregates — accumulated over EVERY candidate file across all chunks.
  const stageCounts: Record<string, number> = {};
  const flags = { ...emptyFlags };
  type Item = {
    saleRef: string; address: string; status: string;
    stage: { key: string; name: string };
    exchangeDate: string | null; daysToExchange: number | null;
    flags: { overdue: boolean; stalled: boolean; onHold: boolean; chainRisk: boolean; exchangingThisWeek: boolean; exchangingThisMonth: boolean };
    chain: { size: number; positionFromTop: number; positionFromBottom: number; lastCheckedDays: number | null; lastChasedDays: number | null; checkInStale: boolean | null; freshnessKnown: boolean } | null;
    needsAttention: boolean; reasons: string[]; _severity: number;
  };
  const prioritisedAcc: Item[] = [];
  let processed = 0;

  // Keyset-sweep the candidate set, EACH chunk in its own short scoped transaction.
  await sweepByChunks(
    mcp,
    scope,
    (tx, after, take) => {
      // `where` is annotated so its type does not depend on `after` (reassigned by the sweep).
      const where: Prisma.PropertyTransactionWhereInput = { ...scopeTransactionWhere(scope), status: { in: candidateStatuses }, ...(after ? { id: { gt: after } } : {}) };
      return tx.propertyTransaction.findMany({
        where,
        select: { id: true, propertyAddress: true, status: true, purchaseType: true, expectedExchangeDate: true, overridePredictedDate: true, createdAt: true },
        orderBy: { id: "asc" },
        take,
      });
    },
    async (tx, rows) => {
      const ids = rows.map((r) => r.id);

      // C2 chain enrichment, BATCHED + BOUNDED per chunk (no N+1):
      //  • chainMetaRows / chainRiskRows — the restricted mcp_chain_shared VIEW (granted;
      //    cross-agency-safe — only shared status/position of chains the scope participates in).
      //  • freshnessRows — own-side check-in freshness on ChainLink (NOT granted to tsp_mcp): the
      //    ONLY privileged (@/lib/prisma) dependency, keyed on this chunk's OWN in-scope ids
      //    (Option-A bridge). FAIL-SOFT: it feeds a non-critical triage HINT, so if unavailable
      //    we degrade to "no freshness" (null) rather than fail the whole-book triage.
      // Each IN (ids) with ids bounded at CHUNK, so cost is O(chunk) not O(book).
      const [stageCompletions, recentCompletions, holdRows, chainRiskRows, chainMetaRows, freshnessRows] = await Promise.all([
        tx.milestoneCompletion.findMany({
          where: { transactionId: { in: ids }, state: { in: ["complete", "not_required"] }, milestoneDefinition: { code: { in: STAGE_CODES } } },
          select: { transactionId: true, state: true, milestoneDefinition: { select: { code: true } } },
        }),
        // A genuine (non-reconciled) completion in the stall window ⇒ not stalled.
        tx.milestoneCompletion.findMany({
          where: { transactionId: { in: ids }, state: "complete", completedAt: { gte: stallBefore } },
          select: { transactionId: true },
        }),
        tx.transactionHoldPeriod.findMany({ where: { transactionId: { in: ids }, endedAt: null }, select: { transactionId: true } }),
        // Other links in the same chain whose shared status is at-risk ⇒ chain risk for our
        // sale. status is the TransactionStatus ENUM, so cast to text before comparing to the
        // string list (the list may hold values not in the enum, which must simply not match
        // rather than raise "invalid input value for enum").
        tx.$queryRaw<Array<{ id: string }>>`
          SELECT DISTINCT me.id
          FROM mcp_chain_shared me
          JOIN mcp_chain_shared other ON other."chainId" = me."chainId" AND other.id <> me.id
          WHERE me.id = ANY(${ids}) AND other.status::text = ANY(${[...AT_RISK]})`,
        // Chain size + this sale's position (one aggregate over the shared view; position is the
        // view's dbPosition where 0 = top of chain).
        tx.$queryRaw<Array<{ id: string; position: number; size: number }>>`
          SELECT me.id, me.position, c.size
          FROM mcp_chain_shared me
          JOIN (SELECT "chainId", COUNT(*)::int AS size FROM mcp_chain_shared GROUP BY "chainId") c
            ON c."chainId" = me."chainId"
          WHERE me.id = ANY(${ids})`,
        prisma.chainLink
          .findMany({ where: { transactionId: { in: ids } }, select: { transactionId: true, lastChainCheckAt: true, lastAgentChasedAt: true } })
          // null (NOT []) signals the freshness source was UNAVAILABLE, so we can report
          // "unknown" rather than misreporting a missing check-in as stale.
          .catch(() => null as { transactionId: string; lastChainCheckAt: Date | null; lastAgentChasedAt: Date | null }[] | null),
      ]);

      const stageByTx = new Map<string, MilestoneRowForStages[]>();
      for (const c of stageCompletions) {
        const list = stageByTx.get(c.transactionId) ?? [];
        list.push({ code: c.milestoneDefinition.code, isComplete: c.state === "complete", isNotRequired: c.state === "not_required" });
        stageByTx.set(c.transactionId, list);
      }
      const recentSet = new Set(recentCompletions.map((r) => r.transactionId));
      const holdSet = new Set(holdRows.map((r) => r.transactionId));
      const chainRiskSet = new Set(chainRiskRows.map((r) => r.id));
      const chainMetaByTx = new Map(chainMetaRows.map((r) => [r.id, { size: r.size, position: r.position }]));
      const freshnessAvailable = freshnessRows !== null;
      const freshnessByTx = new Map((freshnessRows ?? []).map((r) => [r.transactionId!, { checkedAt: r.lastChainCheckAt, chasedAt: r.lastAgentChasedAt }]));

      for (const r of rows) {
        processed++;
        const stageKey = currentBoardStage(resolveDisplayStages(stageByTx.get(r.id) ?? [], emptyForecast, (r.purchaseType as PurchaseTypeForStages | null) ?? null));
        stageCounts[stageKey] = (stageCounts[stageKey] ?? 0) + 1;
        const eff = r.overridePredictedDate ?? r.expectedExchangeDate;
        const daysToExchange = eff ? Math.round((eff.getTime() - opts.nowMs) / 864e5) : null;
        const isActive = r.status === "active";
        const overdue = !!eff && eff < now && isActive;
        const exchangingThisWeek = !!eff && eff >= now && eff <= in7;
        const exchangingThisMonth = !!eff && eff >= now && eff <= in30;
        const stalled = isActive && !recentSet.has(r.id);
        const onHold = r.status === "on_hold" || holdSet.has(r.id);
        const chainRisk = chainRiskSet.has(r.id);
        const reasons: string[] = [];
        if (overdue) reasons.push(`exchange date ${Math.abs(daysToExchange ?? 0)}d overdue`);
        if (stalled) reasons.push(`no milestone progress in ${STALL_DAYS}+ days`);
        if (onHold) reasons.push("on hold");
        if (chainRisk) reasons.push("a chain link is withdrawn / on hold");
        if (exchangingThisWeek) reasons.push("exchanging within 7 days");
        const needsAttention = overdue || stalled || onHold || chainRisk;
        if (overdue) flags.overdue++;
        if (stalled) flags.stalled++;
        if (onHold) flags.onHold++;
        if (exchangingThisWeek) flags.exchangingThisWeek++;
        if (exchangingThisMonth) flags.exchangingThisMonth++;
        if (chainRisk) flags.chainRisk++;
        if (needsAttention) flags.needsAttention++;
        // Severity for ordering: overdue/exchanging-soon are the most time-critical.
        const severity = (overdue ? 4 : 0) + (exchangingThisWeek ? 3 : 0) + (chainRisk ? 2 : 0) + (stalled ? 1 : 0) + (onHold ? 1 : 0);
        // Chain triage hint (C2): size, position, and check-in freshness — so a whole-book sweep can
        // spot stale chains without a per-file tool call. Null when the sale is not in a chain.
        const cm = chainMetaByTx.get(r.id);
        const fr = freshnessByTx.get(r.id);
        const lastCheckedDays = freshnessAvailable ? daysAgo(fr?.checkedAt) : null;
        const chain = cm
          ? {
              size: cm.size,
              positionFromTop: cm.position + 1, // 1 = top of chain
              positionFromBottom: cm.size - cm.position, // 1 = bottom of chain
              lastCheckedDays,
              lastChasedDays: freshnessAvailable ? daysAgo(fr?.chasedAt) : null,
              // null = check-in freshness UNKNOWN (the freshness source was unavailable) — distinct
              // from true (we KNOW there has been no check-in in 14+ days). Never infer "stale" from
              // missing data; freshnessKnown:false says the source could not be read this call.
              checkInStale: freshnessAvailable ? (lastCheckedDays === null || lastCheckedDays >= 14) : null,
              freshnessKnown: freshnessAvailable,
            }
          : null;
        if (needsAttention) {
          prioritisedAcc.push({
            saleRef: r.id, address: r.propertyAddress, status: r.status,
            stage: { key: stageKey, name: STAGE_NAME.get(stageKey) ?? stageKey },
            exchangeDate: eff ? eff.toISOString().slice(0, 10) : null, daysToExchange,
            flags: { overdue, stalled, onHold, chainRisk, exchangingThisWeek, exchangingThisMonth },
            chain,
            needsAttention, reasons, _severity: severity,
          });
        }
      }

      // Trim the bounded prioritised list per chunk (most time-critical first).
      prioritisedAcc.sort((a, b) => b._severity - a._severity || (a.daysToExchange ?? 1e9) - (b.daysToExchange ?? 1e9));
      if (prioritisedAcc.length > MAX_PRIORITISED) prioritisedAcc.length = MAX_PRIORITISED;
    },
  );

  const prioritised = prioritisedAcc.map(({ _severity, ...rest }) => rest);
  const healthy = processed - flags.needsAttention;
  const listTruncated = flags.needsAttention > prioritised.length;

  return {
    totalInScope,
    shown: processed, // candidates CONSIDERED (exact) — stageCounts + flags are over all of these
    terminalCounts,
    stageCounts,
    flags,
    prioritised, // bounded top-K by severity; flags.needsAttention is the exact total
    healthy,
    truncated: listTruncated,
    note: `Whole-book pipeline overview via the restricted tsp_mcp role (keyset-swept in per-chunk scoped transactions; stages from the canonical pipeline resolver, stalled = no milestone progress in ${STALL_DAYS}+ days). totalInScope + terminalCounts come from a DB group-by (no full-history scan); stageCounts + flags are EXACT over all ${processed} candidate file(s); prioritised is the top ${MAX_PRIORITISED} by severity (flags.needsAttention = the exact total needing attention). Use this to TRIAGE the whole pipeline, then call get_sale_details / get_sale_activity / get_chain_status on the prioritised files for correspondence and detailed evidence — aggregate flags are a prioritisation signal, NOT a substitute for reviewing a file.${listTruncated ? ` ${flags.needsAttention} need attention; the ${prioritised.length} most time-critical are listed.` : ""}`,
  };
}

// Register the consolidated overview tool. Canonical-only (needs the restricted client),
// so it is wired from the in-app server where mcpDb exists.
export function registerCanonicalPipelineTool(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma): void {
  server.registerTool(
    "get_pipeline_overview",
    {
      title: "Triage the whole pipeline in one call",
      description:
        "THE FIRST TOOL for any whole-book / whole-pipeline / 'review all my sales' / prioritisation request. Returns, in ONE batched call, every live file's stage, exchange date, and risk flags (overdue, stalled, on-hold, chain-link-at-risk, exchanging-soon), plus book-level stage and flag counts and a pre-prioritised list of the files needing attention. Prefer this over calling the per-sale tools across many files — then drill into the prioritised files with get_sale_details / get_sale_activity / get_chain_status for correspondence and detailed evidence. The aggregate flags prioritise; they do not replace reviewing a file.",
      inputSchema: { includeAll: z.boolean().optional().describe("Default false = the live pipeline (active + on hold). true also includes draft files; completed/withdrawn are always summarised as counts only.") },
    },
    async (a: Record<string, unknown>) => {
      const input = a ?? {};
      try {
        const data = await canonicalPipelineOverview(mcp, scope, { includeAll: input.includeAll === true, nowMs: Date.now() });
        recordAudit({ actor, tool: "get_pipeline_overview", input, outcome: "ok", resultSummary: `${data.shown} live, ${data.flags.needsAttention} need attention` });
        return { content: [{ type: "text" as const, text: data.note }, { type: "text" as const, text: JSON.stringify(data, null, 2) }] };
      } catch (err) {
        recordAudit({ actor, tool: "get_pipeline_overview", input, outcome: "error", resultSummary: (err as Error).message });
        throw err;
      }
    },
  );
}
