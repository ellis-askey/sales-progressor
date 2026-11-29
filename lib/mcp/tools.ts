// lib/mcp/tools.ts
//
// Read-only property tools for the MCP foundation (P-D + P-E). They run against
// the connection's resolved scope and the synthetic fixtures, reusing the REAL
// isolation check (lib/mcp/scope.ts). Every call is recorded in the integration
// audit log (lib/mcp/audit.ts).
//
// Design rules (founder, P-E):
//   • Give Claude the WHOLE transaction — both sides of the milestone checklist —
//     so it reasons from TSP, not from general sales-progression knowledge.
//   • Distinguish MISSING info from an INCOMPLETE milestone, and never treat a
//     completed milestone as proof an email was sent (comms carry their own
//     delivery state).
//   • Keep responses PROPORTIONATE — summaries + pointers, not the whole file.
//   • Everything returned is a RECORDED FACT (or an explicit "not recorded");
//     inference and recommendations are Claude's, kept separate (see the server
//     instructions in lib/mcp/server-instructions.ts).

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { SyntheticSale } from "@/lib/mcp/synthetic/fixtures";
import { recordAudit, type AuditOutcome, type McpActor } from "@/lib/mcp/audit";
import { type SaleReader, SyntheticSaleReader } from "@/lib/mcp/repo/sale-reader";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };

const PROVENANCE = "Recorded in TSP (synthetic). Facts only — treat anything not returned here as not recorded, and keep your own inferences/recommendations separate.";

function out(note: string, payload: unknown): ToolOutput {
  return {
    content: [
      { type: "text", text: note },
      { type: "text", text: JSON.stringify(payload, null, 2) },
    ],
  };
}

function notFound(saleRef: string): { output: ToolOutput; outcome: AuditOutcome; summary: string } {
  return {
    output: { content: [{ type: "text", text: `No sale found for "${saleRef}" within your permitted scope.` }] },
    outcome: "not_found",
    summary: "not found / out of scope",
  };
}

// Wraps a tool handler with uniform audit logging. The impl may be sync or async
// (canonical reads are async); awaiting a non-promise is harmless. A canonical read
// that fails (e.g. the restricted DB is unavailable) throws here and is audited as
// an error — it NEVER falls back to synthetic data or a privileged connection.
function auditHandler(
  actor: McpActor,
  name: string,
  impl: (args: Record<string, unknown>) => { output: ToolOutput; outcome: AuditOutcome; summary: string } | Promise<{ output: ToolOutput; outcome: AuditOutcome; summary: string }>,
) {
  return async (args: Record<string, unknown>): Promise<ToolOutput> => {
    const input = args ?? {};
    try {
      const { output, outcome, summary } = await impl(input);
      recordAudit({ actor, tool: name, input, outcome, resultSummary: summary });
      return output;
    } catch (err) {
      recordAudit({ actor, tool: name, input, outcome: "error", resultSummary: (err as Error).message });
      throw err;
    }
  };
}

// ── Registration ─────────────────────────────────────────────────────────────
//
// The property-overview tools (list_sales, get_sale_details) read through an
// injected SaleReader so each can be flipped synthetic -> canonical independently
// (the agreed per-tool transition). Default is the synthetic reader, so every
// un-migrated caller is unchanged. The other read tools remain synthetic until I-3.

export function registerReadTools(
  server: McpServer,
  scope: AccessScope,
  sales: SyntheticSale[],
  actor: McpActor,
  reader: SaleReader = new SyntheticSaleReader(scope, sales),
): void {
  const saleRefSchema = { saleRef: z.string().min(1).describe("The sale reference, e.g. SALE-A1") };

  server.registerTool(
    "list_sales",
    {
      title: "List sales in view",
      description: "List the property sales the authenticated user may see, with stage + next action. Scope is server-derived; never includes another agency's files.",
      inputSchema: {},
    },
    auditHandler(actor, "list_sales", async () => {
      const mine = await reader.listSales();
      return {
        output: out(mine.length ? `${mine.length} sale(s) in view (${reader.backing}). ${PROVENANCE}` : "No sales in view for this identity.", { count: mine.length, backing: reader.backing, sales: mine }),
        outcome: "ok",
        summary: `${mine.length} sales (${reader.backing})`,
      };
    }),
  );

  server.registerTool(
    "get_sale_details",
    {
      title: "Get sale overview",
      description: "A proportionate overview of one sale: stage, next action, milestone counts, open-task count, most-recent activity, chain size. For full detail use the dedicated tools. Returns not-found if out of scope.",
      inputSchema: saleRefSchema,
    },
    auditHandler(actor, "get_sale_details", async (a) => {
      const s = await reader.getSale(String(a.saleRef));
      if (!s) return notFound(String(a.saleRef));
      return { output: out(`Overview of the sale (${reader.backing}). ${PROVENANCE}`, s), outcome: "ok", summary: `overview (${reader.backing})` };
    }),
  );

  server.registerTool(
    "get_sale_milestones",
    {
      title: "Get the milestone checklist (both sides)",
      description: "The applicable vendor AND purchaser milestone checklist for this sale's transaction type, each with status (complete/available/locked/not_required), completion date (or 'not recorded'), prerequisites and whether it blocks exchange. 'available'/'locked' means INCOMPLETE, not missing. A completed milestone is NOT evidence a client email was sent — check get_sale_activity.",
      inputSchema: saleRefSchema,
    },
    auditHandler(actor, "get_sale_milestones", async (a) => {
      const checklist = (await reader.getMilestones(String(a.saleRef))) as { summary: { complete: number; total: number } } | null;
      if (!checklist) return notFound(String(a.saleRef));
      const note = `Milestone checklist, both sides (${reader.backing}). status: complete | available (incomplete, in progress) | locked (incomplete, prerequisites unmet) | not_required (excluded for this transaction type). completedAtRecorded:false on a complete step = date not recorded (missing, not incomplete). Milestone completion ≠ client emailed — check get_sale_activity. ${PROVENANCE}`;
      return { output: out(note, checklist), outcome: "ok", summary: `${checklist.summary.complete}/${checklist.summary.total} complete (${reader.backing})` };
    }),
  );

  server.registerTool(
    "get_sale_activity",
    {
      title: "Get communication & note history",
      description: "The recorded communication and note history for a sale (most recent first). Outbound emails carry a delivery state — delivered / sent / unknown / failed / not_sent — which is DISTINCT from milestone completion: 'sent' or 'unknown' is NOT proof of delivery. Proportionate: returns the latest few by default; pass `limit` for more.",
      inputSchema: { ...saleRefSchema, limit: z.number().int().min(1).max(20).optional().describe("Max items (default 5)") },
    },
    auditHandler(actor, "get_sale_activity", async (a) => {
      const limit = typeof a.limit === "number" ? a.limit : 5;
      const data = (await reader.getActivity(String(a.saleRef), limit)) as { showing: number; total: number } | null;
      if (!data) return notFound(String(a.saleRef));
      const note = `Latest ${data.showing} of ${data.total} activity item(s) (${reader.backing}). A completed milestone is NOT proof a client was emailed; delivery confirmation for correspondence is reconciled separately. ${PROVENANCE}`;
      return { output: out(note, data), outcome: "ok", summary: `${data.showing}/${data.total} items (${reader.backing})` };
    }),
  );

  server.registerTool(
    "get_sale_tasks",
    {
      title: "Get tasks, reminders & chase history",
      description: "Outstanding tasks, reminders and chase history for a sale: due dates, status (open/overdue/done), owner, and chase count/last-chased where applicable.",
      inputSchema: saleRefSchema,
    },
    auditHandler(actor, "get_sale_tasks", async (a) => {
      const data = (await reader.getTasks(String(a.saleRef))) as { count: number; open: number } | null;
      if (!data) return notFound(String(a.saleRef));
      return { output: out(`${data.count} task/reminder/chase item(s) (${data.open} open, ${reader.backing}). ${PROVENANCE}`, data), outcome: "ok", summary: `${data.open} open (${reader.backing})` };
    }),
  );

  server.registerTool(
    "get_chain_status",
    {
      title: "Get chain positions, dependencies & blockers",
      description: "The chain this sale sits in: each position, whether it's a connected TSP file, its status, and any recorded blocker. Shows only permitted, shared chain data.",
      inputSchema: saleRefSchema,
    },
    auditHandler(actor, "get_chain_status", async (a) => {
      const data = (await reader.getChain(String(a.saleRef))) as { length: number; blockers: unknown } | null;
      if (!data) return notFound(String(a.saleRef));
      const blockerDesc = Array.isArray(data.blockers) ? `${data.blockers.length} recorded blocker(s)` : "blockers not yet surfaced via MCP";
      return { output: out(`Chain: ${data.length} position(s), ${blockerDesc} (${reader.backing}). Only permitted shared-chain fields are shown — never a counterpart's private file. ${PROVENANCE}`, data), outcome: "ok", summary: `${data.length} nodes (${reader.backing})` };
    }),
  );

  server.registerTool(
    "get_sale_contacts",
    {
      title: "Get the people on a sale",
      description: "The permitted contacts on a sale (vendor, purchaser, solicitors, agent, broker) with their role and whether an email/phone is on record. Minimised — no raw contact details.",
      inputSchema: saleRefSchema,
    },
    auditHandler(actor, "get_sale_contacts", async (a) => {
      const data = (await reader.getContacts(String(a.saleRef))) as { count: number } | null;
      if (!data) return notFound(String(a.saleRef));
      return { output: out(`${data.count} contact(s) (${reader.backing}). 'hasEmail/hasPhone:false' = not on record (missing). Raw contact details are not exposed. ${PROVENANCE}`, data), outcome: "ok", summary: `${data.count} contacts (${reader.backing})` };
    }),
  );
}
