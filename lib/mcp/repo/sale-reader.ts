// lib/mcp/repo/sale-reader.ts
//
// The read backing for the property-overview tools (list_sales, get_sale_details),
// so a tool can be flipped from SYNTHETIC to CANONICAL independently of the others
// (the agreed `canonicalBacked` transition). The two backings are EXPLICITLY
// SEPARATE: a canonical reader talks only to the restricted tsp_mcp client and, if
// that is unavailable, it FAILS — it never falls back to synthetic data or a
// privileged connection.

import type { AccessScope } from "@/lib/security/access-scope";
import { scopeTransactionWhere, scopeOwnershipWhere } from "@/lib/security/access-scope";
import type { SyntheticSale } from "@/lib/mcp/synthetic/fixtures";
import { visibleSales, readableSaleByRef } from "@/lib/mcp/scope";
import { buildMilestoneChecklist } from "@/lib/mcp/synthetic/milestone-catalog";
import { getRecordedMilestones, getTasks, getActivity, getChain, getContacts } from "@/lib/mcp/synthetic/detail";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { canonicalMilestones, canonicalActivity, canonicalTasks, canonicalContacts, canonicalChain, canonicalOverview, canonicalAutomationState, type MilestoneReadOpts } from "@/lib/mcp/repo/canonical-detail";

export interface SaleListPage { sales: unknown[]; hasMore: boolean; nextCursor: string | null }
export interface SaleReader {
  readonly backing: "synthetic" | "canonical";
  listSales(limit?: number, cursor?: string | null): Promise<SaleListPage>;
  searchSales(query: string, limit?: number): Promise<SaleListPage>;
  getSale(ref: string): Promise<unknown | null>;
  // Detail reads (I-3). Each returns null when the sale is not found / out of scope.
  getMilestones(ref: string, opts?: MilestoneReadOpts): Promise<unknown | null>;
  getActivity(ref: string, limit: number, cursor?: string | null): Promise<unknown | null>;
  getTasks(ref: string): Promise<unknown | null>;
  getChain(ref: string): Promise<unknown | null>;
  getContacts(ref: string): Promise<unknown | null>;
  getAutomationState(ref: string): Promise<unknown | null>;
}

// ── Synthetic projections (unchanged shapes — the synthetic path is preserved) ──
function summaryOf(s: SyntheticSale) {
  return { saleRef: s.saleRef, address: s.address, status: s.status, stage: s.stage, nextAction: s.nextAction, asOf: s.updatedAt };
}
function detailOf(s: SyntheticSale) {
  const checklist = buildMilestoneChecklist(s, getRecordedMilestones(s.id));
  const tasks = getTasks(s.id);
  const recent = getActivity(s.id, 1)[0];
  const chain = getChain(s.id);
  return {
    saleRef: s.saleRef,
    address: s.address,
    status: s.status,
    stage: s.stage,
    currentMilestone: s.currentMilestoneCode,
    nextAction: s.nextAction,
    price: `£${s.priceGBP.toLocaleString("en-GB")}`,
    tenure: s.tenure,
    purchaseMethod: s.purchaseMethod,
    milestoneSummary: checklist.summary,
    openTaskCount: tasks.filter((t) => t.status !== "done").length,
    mostRecentActivity: recent ? { at: recent.at, type: recent.type, summary: recent.summary } : null,
    chainLength: chain.length,
    chainBlockers: chain.filter((c) => c.blocker).length,
    asOf: s.updatedAt,
    more: "Use get_sale_milestones, get_sale_activity, get_sale_tasks, get_chain_status, get_sale_contacts for detail.",
  };
}

export class SyntheticSaleReader implements SaleReader {
  readonly backing = "synthetic" as const;
  constructor(private scope: AccessScope, private sales: SyntheticSale[]) {}
  async listSales(limit = 100, _cursor: string | null = null) {
    const all = visibleSales(this.scope, this.sales).map(summaryOf);
    const take = Math.min(Math.max(Math.trunc(limit) || 100, 1), 200);
    return { sales: all.slice(0, take), hasMore: all.length > take, nextCursor: null };
  }
  async searchSales(query: string, limit = 50) {
    const q = query.trim().toLowerCase();
    const all = visibleSales(this.scope, this.sales).filter((s) => s.address.toLowerCase().includes(q)).map(summaryOf);
    const take = Math.min(Math.max(Math.trunc(limit) || 50, 1), 100);
    return { sales: all.slice(0, take), hasMore: all.length > take, nextCursor: null };
  }
  async getSale(ref: string) {
    const s = readableSaleByRef(this.scope, this.sales, ref);
    return s ? detailOf(s) : null;
  }
  async getMilestones(ref: string, _opts?: MilestoneReadOpts) {
    // Synthetic fixtures have no authoritative decision log; _opts (decision history) is a canonical-only
    // capability and is intentionally ignored here.
    const s = readableSaleByRef(this.scope, this.sales, ref);
    return s ? buildMilestoneChecklist(s, getRecordedMilestones(s.id)) : null;
  }
  async getActivity(ref: string, limit: number, _cursor?: string | null) {
    const s = readableSaleByRef(this.scope, this.sales, ref);
    if (!s) return null;
    const all = getActivity(s.id);
    const items = all.slice(0, limit);
    return { showing: items.length, total: all.length, items };
  }
  async getTasks(ref: string) {
    const s = readableSaleByRef(this.scope, this.sales, ref);
    if (!s) return null;
    const tasks = getTasks(s.id);
    return { count: tasks.length, open: tasks.filter((t) => t.status !== "done").length, tasks };
  }
  async getChain(ref: string) {
    const s = readableSaleByRef(this.scope, this.sales, ref);
    if (!s) return null;
    const chain = getChain(s.id);
    const blockers = chain.filter((c) => c.blocker);
    return { length: chain.length, positions: chain, blockers: blockers.map((b) => ({ property: b.addressLabel, blocker: b.blocker })) };
  }
  async getContacts(ref: string) {
    const s = readableSaleByRef(this.scope, this.sales, ref);
    if (!s) return null;
    const contacts = getContacts(s.id);
    return { count: contacts.length, contacts };
  }
  async getAutomationState(ref: string) {
    // Synthetic demo data carries no pause/hold state; report an honest "chasing active,
    // nothing paused" shape so the tool degrades rather than erroring on the demo path.
    const s = readableSaleByRef(this.scope, this.sales, ref);
    if (!s) return null;
    return {
      file: { clientEmailsPaused: false, pausedAt: null, pausedBy: null, enquiryChasePaused: false },
      agency: { chaseEmailsEnabled: null, name: null },
      global: { chaseDisabled: false },
      effective: { chasingActive: true, pausedReason: null },
      parties: [],
      contacts: [],
      laneHolds: { client: [], solicitor: [], enquiry: null },
      coverage: "synthetic demo sale — no pause/hold state recorded",
    };
  }
}

// ── Canonical projection (real PropertyTransaction via the restricted tsp_mcp role) ──
// Minimised in I-1 (scalar fields only; no joins, so the MCP role needs SELECT on no
// other table). Milestone / activity / task / chain reads migrate to canonical in
// I-3. Agency isolation is enforced twice: the canonical scope helper narrows the
// query AND the database RLS independently refuses out-of-scope rows.
export class CanonicalSaleReader implements SaleReader {
  readonly backing = "canonical" as const;
  constructor(private db: McpPrisma, private scope: AccessScope, private actor?: string) {}
  async listSales(limit = 100, cursor: string | null = null) {
    return this.db.withScope(this.scope, async (tx) => {
      const take = Math.min(Math.max(Math.trunc(limit) || 100, 1), 200);
      const before = cursor ? new Date(cursor) : null;
      const olderThan = before && !isNaN(before.getTime()) ? { createdAt: { lt: before } } : {};
      const rows = await tx.propertyTransaction.findMany({
        where: { ...scopeTransactionWhere(this.scope), ...olderThan },
        select: { id: true, propertyAddress: true, status: true, updatedAt: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: take + 1,
      });
      const hasMore = rows.length > take;
      const page = rows.slice(0, take);
      const nextCursor = hasMore && page.length > 0 ? page[page.length - 1].createdAt.toISOString() : null;
      return { sales: page.map((r) => ({ saleRef: r.id, address: r.propertyAddress, status: r.status, asOf: r.updatedAt.toISOString() })), hasMore, nextCursor };
    });
  }
  async searchSales(query: string, limit = 50) {
    return this.db.withScope(this.scope, async (tx) => {
      const take = Math.min(Math.max(Math.trunc(limit) || 50, 1), 100);
      const rows = await tx.propertyTransaction.findMany({
        where: { ...scopeTransactionWhere(this.scope), propertyAddress: { contains: query.trim(), mode: "insensitive" } },
        select: { id: true, propertyAddress: true, status: true, updatedAt: true },
        orderBy: { updatedAt: "desc" },
        take: take + 1,
      });
      const hasMore = rows.length > take;
      const page = rows.slice(0, take);
      return { sales: page.map((r) => ({ saleRef: r.id, address: r.propertyAddress, status: r.status, asOf: r.updatedAt.toISOString() })), hasMore, nextCursor: null };
    });
  }
  getSale(ref: string) { return canonicalOverview(this.db, this.scope, ref, this.actor); }
  getMilestones(ref: string, opts?: MilestoneReadOpts) { return canonicalMilestones(this.db, this.scope, ref, opts); }
  getActivity(ref: string, limit: number, cursor?: string | null) { return canonicalActivity(this.db, this.scope, ref, limit, cursor); }
  getTasks(ref: string) { return canonicalTasks(this.db, this.scope, ref, this.actor); }
  getChain(ref: string) { return canonicalChain(this.db, this.scope, ref); }
  getContacts(ref: string) { return canonicalContacts(this.db, this.scope, ref); }
  getAutomationState(ref: string) { return canonicalAutomationState(this.db, this.scope, ref); }
}
