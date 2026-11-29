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
// keyed on overridePredictedDate ?? expectedExchangeDate (hub.ts forecast buckets). A few
// batched queries cover the whole book; nothing is per-sale.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { recordAudit, type McpActor } from "@/lib/mcp/audit";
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
const MAX_SALES = 500; // bounded: cap the scan; report truncation rather than run unbounded
const AT_RISK = new Set(["withdrawn", "fell_through", "fallen_through", "on_hold", "stalled"]);

export interface PipelineOverviewOpts {
  // Default view is the LIVE pipeline (active + on_hold). Pass true to include every
  // non-terminal status (adds draft); terminal (completed/withdrawn) are always summarised
  // as counts only, never itemised.
  includeAll?: boolean;
  nowMs: number; // injected so the handler controls "now" (and tests are deterministic)
}

export async function canonicalPipelineOverview(mcp: McpPrisma, scope: AccessScope, opts: PipelineOverviewOpts) {
  return mcp.withScope(scope, async (tx) => {
    const now = new Date(opts.nowMs);
    const in7 = new Date(opts.nowMs + 7 * 864e5);
    const in30 = new Date(opts.nowMs + 30 * 864e5);
    const stallBefore = new Date(opts.nowMs - STALL_DAYS * 864e5);

    // All in-scope sales (RLS-narrowed AND scope-helper-narrowed). Terminal statuses are
    // counted separately; the itemised set is the live pipeline (or all non-terminal).
    const all = await tx.propertyTransaction.findMany({
      where: scopeTransactionWhere(scope),
      select: { id: true, propertyAddress: true, status: true, purchaseType: true, expectedExchangeDate: true, overridePredictedDate: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    });
    const terminal = new Set(["completed", "withdrawn"]);
    const liveStatuses = opts.includeAll ? null : new Set(["active", "on_hold"]);
    const terminalCounts = { completed: 0, withdrawn: 0 };
    for (const r of all) { if (r.status === "completed") terminalCounts.completed++; else if (r.status === "withdrawn") terminalCounts.withdrawn++; }
    const candidates = all.filter((r) => !terminal.has(r.status) && (!liveStatuses || liveStatuses.has(r.status)));
    const truncated = candidates.length > MAX_SALES;
    const rows = candidates.slice(0, MAX_SALES);
    const ids = rows.map((r) => r.id);

    if (ids.length === 0) {
      return { totalInScope: all.length, shown: 0, terminalCounts, stageCounts: {}, flags: { overdue: 0, stalled: 0, onHold: 0, exchangingThisWeek: 0, exchangingThisMonth: 0, chainRisk: 0, needsAttention: 0 }, prioritised: [], truncated: false, note: "No live pipeline files in scope." };
    }

    // Batched: stage inputs, recent genuine completions (stall), active holds, chain risk.
    const [stageCompletions, recentCompletions, holdRows, chainRiskRows] = await Promise.all([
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
    const emptyForecast = { expectedExchangeDate: null, overridePredictedDate: null, targetCompletionDate: null };

    const stageCounts: Record<string, number> = {};
    const flags = { overdue: 0, stalled: 0, onHold: 0, exchangingThisWeek: 0, exchangingThisMonth: 0, chainRisk: 0, needsAttention: 0 };
    const items = rows.map((r) => {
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
      return {
        saleRef: r.id, address: r.propertyAddress, status: r.status,
        stage: { key: stageKey, name: STAGE_NAME.get(stageKey) ?? stageKey },
        exchangeDate: eff ? eff.toISOString().slice(0, 10) : null, daysToExchange,
        flags: { overdue, stalled, onHold, chainRisk, exchangingThisWeek, exchangingThisMonth },
        needsAttention, reasons, _severity: severity,
      };
    });

    // Prioritised = the needs-attention files, most time-critical first, then the rest
    // (so the AI investigates targeted files via get_sale_details / get_sale_activity).
    const prioritised = items
      .filter((i) => i.needsAttention)
      .sort((a, b) => b._severity - a._severity || (a.daysToExchange ?? 1e9) - (b.daysToExchange ?? 1e9))
      .map(({ _severity, ...rest }) => rest);
    const rest = items.filter((i) => !i.needsAttention).map(({ _severity, ...rest }) => rest);

    return {
      totalInScope: all.length,
      shown: rows.length,
      terminalCounts,
      stageCounts,
      flags,
      prioritised,
      healthy: rest.length,
      truncated,
      note: `Whole-book pipeline overview via the restricted tsp_mcp role (one batched read; stages from the canonical pipeline resolver, stalled = no milestone progress in ${STALL_DAYS}+ days). Use this to TRIAGE the whole pipeline, then call get_sale_details / get_sale_activity / get_chain_status on the prioritised files for correspondence and detailed evidence — aggregate flags are a prioritisation signal, NOT a substitute for reviewing a file.${truncated ? ` Showing the first ${MAX_SALES} of ${candidates.length} live files — narrow by handling the prioritised set first.` : ""}`,
    };
  });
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
