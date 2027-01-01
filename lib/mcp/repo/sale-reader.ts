// lib/mcp/repo/sale-reader.ts
//
// The read backing for the property-overview tools (list_sales, get_sale_details),
// so a tool can be flipped from SYNTHETIC to CANONICAL independently of the others
// (the agreed `canonicalBacked` transition). The two backings are EXPLICITLY
// SEPARATE: a canonical reader talks only to the restricted tsp_mcp client and, if
// that is unavailable, it FAILS — it never falls back to synthetic data or a
// privileged connection.

import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import { scopeTransactionWhere, scopeOwnershipWhere } from "@/lib/security/access-scope";
import type { SyntheticSale } from "@/lib/mcp/synthetic/fixtures";
import { visibleSales, readableSaleByRef } from "@/lib/mcp/scope";
import { buildMilestoneChecklist } from "@/lib/mcp/synthetic/milestone-catalog";
import { getRecordedMilestones, getTasks, getActivity, getChain, getContacts } from "@/lib/mcp/synthetic/detail";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { canonicalMilestones, canonicalActivity, canonicalPortalUpdate, canonicalTasks, canonicalContacts, canonicalChain, canonicalOverview, canonicalAutomationState, type MilestoneReadOpts } from "@/lib/mcp/repo/canonical-detail";

export interface SaleListPage { sales: unknown[]; hasMore: boolean; nextCursor: string | null }
export type SaleFilters = { status?: "active" | "on_hold" | "completed" | "withdrawn"; mineOnly?: boolean };

// A continuation is a position, never a permission. Repeat the current access
// check on every request. Bind the position to the same list and filters.
function pageKey(query: string | null, f: SaleFilters, actor?: string) {
  return createHash("sha256").update(JSON.stringify([query?.trim().toLowerCase() ?? null,
    f.status ?? null, !!f.mineOnly, actor ?? null])).digest("base64url");
}
const invalidPage = () => new Error("Use the nextCursor from this same list and filters, or start again without a cursor.");
function encodePosition(key: string, at: Date, id: string) {
  return Buffer.from(JSON.stringify([key, at.toISOString(), id])).toString("base64url");
}
function position(cursor: string | null, key: string, legacy: boolean) {
  if (!cursor) return null;
  // Accept the original ISO cursor for unfiltered sales lists.
  if (legacy && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(cursor) && Number.isFinite(Date.parse(cursor))) {
    return { at: new Date(cursor), id: null };
  }
  try {
    const [list, stamp, id] = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    const at = new Date(stamp);
    if (list === key && typeof id === "string" && id && id.length <= 256 && !id.includes("\0") &&
        encodePosition(key, at, id) === cursor) return { at, id };
  } catch { /* Report only the recovery path. */ }
  throw invalidPage();
}

export interface SaleReader {
  readonly backing: "synthetic" | "canonical";
  listSales(limit?: number, cursor?: string | null, filters?: SaleFilters): Promise<SaleListPage>;
  searchSales(query: string, limit?: number, cursor?: string | null, filters?: SaleFilters): Promise<SaleListPage>;
  getSale(ref: string): Promise<unknown | null>;
  // Detail reads (I-3). Each returns null when the sale is not found / out of scope.
  getMilestones(ref: string, opts?: MilestoneReadOpts): Promise<unknown | null>;
  getExchangeFees?(ref: string, offset: number): Promise<unknown | null>;
  getExchangePlan?(ref: string): Promise<unknown | null>;
  getActivity(ref: string, limit: number, cursor?: string | null): Promise<unknown | null>;
  getActivityThread?(ref: string, activityRef?: string, offset?: number, alertOptions?: boolean): Promise<unknown | null>;
  getTasks(ref: string): Promise<unknown | null>;
  getServiceOptions?(ref: string): Promise<{ destinations: unknown[] } | null>;
  getFileAssignment?(ref: string): Promise<{ owners: unknown[]; progressors: unknown[] } | null>;
  getHandovers?(ref: string, taskRef?: string, offset?: number): Promise<{ handovers: unknown[] } | null>;
  getChain(ref: string): Promise<unknown | null>;
  getContacts(ref: string): Promise<unknown | null>;
  getAutomationState(ref: string): Promise<unknown | null>;
  getSections?(ref: string): Promise<unknown | null>;
  getFileMessages?(ref: string, side: "buyer" | "seller", offset: number): Promise<unknown | null>;
  getFileSummary?(ref: string): Promise<unknown | null>;
  getInformation?(ref: string, view: import("@/lib/services/mcp-property-information").FileInformation, months?: number): Promise<unknown | null>;
  getSetup?(ref: string): Promise<unknown | null>;
  getClientSettings?(ref: string): Promise<unknown | null>;
  getReminderHistory?(ref: string, taskId: string): Promise<{ entries: unknown[] } | null>;
  getChaseTimeline?(ref: string, offset: number, limit: number): Promise<unknown | null>;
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
  private page(query: string | null, limit: number, cursor: string | null, filters: SaleFilters) {
    const key = pageKey(query, filters, "synthetic");
    const marker = position(cursor, key, false);
    const all = visibleSales(this.scope, this.sales).filter(s => (!filters.status || filters.status === s.status) &&
      (query == null || s.address.toLowerCase().includes(query.trim().toLowerCase()))).map(summaryOf);
    const start = marker ? all.findIndex(s => s.saleRef === marker.id) + 1 : 0;
    if (filters.mineOnly || (marker && start === 0)) throw invalidPage();
    const take = Math.min(Math.max(Math.trunc(limit) || 1, 1), query == null ? 200 : 100);
    const sales = all.slice(start, start + take);
    const hasMore = start + take < all.length;
    return { sales, hasMore, nextCursor: hasMore ? encodePosition(key, new Date(0), sales[sales.length - 1].saleRef) : null };
  }
  async listSales(limit = 100, cursor: string | null = null, filters: SaleFilters = {}) {
    return this.page(null, limit, cursor, filters);
  }
  async searchSales(query: string, limit = 50, cursor: string | null = null, filters: SaleFilters = {}) {
    return this.page(query, limit, cursor, filters);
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
  constructor(private db: McpPrisma, private scope: AccessScope, private actor?: string, private baseUrl?: string) {}
  listSales(limit = 100, cursor: string | null = null, filters: SaleFilters = {}) {
    return this.page(null, limit, cursor, filters);
  }
  searchSales(query: string, limit = 50, cursor: string | null = null, filters: SaleFilters = {}) {
    return this.page(query, limit, cursor, filters);
  }
  private async page(query: string | null, limit: number, cursor: string | null, filters: SaleFilters) {
    const listing = query === null;
    const key = pageKey(query, filters, this.actor);
    const before = position(cursor, key, listing && !filters.mineOnly && !filters.status);
    const field = listing ? "createdAt" : "updatedAt";
    const take = Math.min(Math.max(Math.trunc(limit) || 1, 1), listing ? 200 : 100);
    const and: Prisma.PropertyTransactionWhereInput[] = [scopeTransactionWhere(this.scope)];
    if (filters.status) and.push({ status: filters.status });
    if (filters.mineOnly) {
      if (!this.actor) throw new Error("Reconnect to see your own sales.");
      and.push({ OR: [{ agentUserId: this.actor }, { assignedUserId: this.actor }] });
    }
    if (query !== null) {
      if (!query.trim()) throw new Error("Enter an address or postcode.");
      and.push({ propertyAddress: { contains: query.trim(), mode: "insensitive" } });
    }
    if (before) {
      const older = { [field]: { lt: before.at } };
      and.push(before.id ? { OR: [older, { [field]: before.at, id: { gt: before.id } }] } : older);
    }
    return this.db.withScope(this.scope, async tx => {
      const rows = await tx.propertyTransaction.findMany({
        where: { AND: and },
        select: { id: true, propertyAddress: true, status: true, updatedAt: true, createdAt: true },
        orderBy: [{ [field]: "desc" }, { id: "asc" }],
        take: take + 1,
      });
      const hasMore = rows.length > take;
      const page = rows.slice(0, take);
      const last = page[page.length - 1];
      const nextCursor = hasMore ? encodePosition(key, last[field], last.id) : null;
      return { sales: page.map(r => ({ saleRef: r.id, address: r.propertyAddress, status: r.status, asOf: r.updatedAt.toISOString() })),
        hasMore, nextCursor };
    });
  }
  getSale(ref: string) { return canonicalOverview(this.db, this.scope, ref, this.actor); }
  getMilestones(ref: string, opts?: MilestoneReadOpts) { return canonicalMilestones(this.db, this.scope, ref, opts); }
  async getExchangePlan(ref: string) {
    if (!this.actor) return null;
    const { readExchangePlan } = await import("@/lib/services/mcp-exchange-plan");
    return readExchangePlan({ mcp: this.db, scope: this.scope, actor: {
      userId: this.actor, scopeKind: this.scope.kind, agency: this.scope.kind === "agency" ? this.scope.agencyIds[0] : "(TSP internal)",
    } }, ref);
  }
  async getExchangeFees(ref: string, offset: number) {
    if (!this.actor || this.scope.kind !== "agency") return null;
    const { readExchangeFees } = await import("@/lib/services/mcp-billing-adjustment");
    return readExchangeFees({ mcp: this.db, scope: this.scope,
      actor: { userId: this.actor, scopeKind: this.scope.kind, agency: this.scope.agencyIds[0] } }, ref, offset);
  }
  getActivity(ref: string, limit: number, cursor?: string | null) { return canonicalActivity(this.db, this.scope, ref, limit, cursor); }
  async getActivityThread(ref: string, activityRef?: string, offset?: number, alertOptions?: boolean) {
    if (!this.actor) return null;
    if (activityRef?.startsWith("portal:")) {
      return alertOptions ? null : canonicalPortalUpdate(this.db, this.scope, ref, activityRef.slice(7), offset ?? 0);
    }
    const { readActivityThread } = await import("@/lib/services/mcp-activity-threads");
    return readActivityThread({mcp: this.db, scope: this.scope, actor: {
      userId: this.actor, scopeKind: this.scope.kind, agency: this.scope.kind === "agency" ? this.scope.agencyIds[0] : "(TSP internal)",
    }}, ref, activityRef, offset, alertOptions);
  }
  getTasks(ref: string) { return canonicalTasks(this.db, this.scope, ref, this.actor); }
  async getServiceOptions(ref: string) {
    if (!this.actor) return null;
    const { serviceOptions } = await import("@/lib/services/mcp-service-change");
    return serviceOptions({mcp: this.db, scope: this.scope, actor: {
      userId: this.actor, scopeKind: this.scope.kind, agency: this.scope.kind === "agency" ? this.scope.agencyIds[0] : "(TSP internal)",
    }}, ref);
  }
  async getFileAssignment(ref: string) {
    if (!this.actor) return null;
    const { assignmentChoices } = await import("@/lib/services/mcp-file-assignment");
    return assignmentChoices({mcp: this.db, scope: this.scope, actor: {
      userId: this.actor, scopeKind: this.scope.kind, agency: this.scope.kind === "agency" ? this.scope.agencyIds[0] : "(TSP internal)",
    }}, ref);
  }
  async getHandovers(ref: string, taskRef?: string, offset?: number) {
    if (!this.actor) return null;
    const { readHandovers } = await import("@/lib/services/mcp-task-requests");
    return readHandovers({mcp: this.db, scope: this.scope, actor: {
      userId: this.actor, scopeKind: this.scope.kind, agency: this.scope.kind === "agency" ? this.scope.agencyIds[0] : "(TSP internal)",
    }}, ref, taskRef, offset);
  }
  getChain(ref: string) { return canonicalChain(this.db, this.scope, ref); }
  getContacts(ref: string) { return canonicalContacts(this.db, this.scope, ref); }
  getAutomationState(ref: string) { return canonicalAutomationState(this.db, this.scope, ref); }
  async getReminderHistory(ref: string, taskId: string) {
    if (!this.actor) return null;
    const { readLinkedHistory } = await import("@/lib/services/reminder-history");
    return readLinkedHistory({ mcp: this.db, scope: this.scope, actor: {
      userId: this.actor, scopeKind: this.scope.kind, agency: this.scope.kind === "agency" ? this.scope.agencyIds[0] : "(TSP internal)",
    } }, ref, taskId);
  }
  async getFileMessages(ref: string, side: "buyer" | "seller", offset: number) {
    if (!this.actor) return null;
    const { readFileMessages } = await import("@/lib/services/mcp-file-messages");
    return readFileMessages({mcp:this.db,scope:this.scope,actor:{
      userId:this.actor,scopeKind:this.scope.kind,agency:this.scope.kind==="agency"?this.scope.agencyIds[0]:"(TSP internal)",
    }},ref,side,offset);
  }
  async getSections(ref: string) {
    if (!this.actor || !this.baseUrl) return null;
    const { readFileSections } = await import("@/lib/services/mcp-file-sections");
    return readFileSections({ mcp: this.db, scope: this.scope, baseUrl: this.baseUrl, actor: {
      userId: this.actor, scopeKind: this.scope.kind, agency: this.scope.kind === "agency" ? this.scope.agencyIds[0] : "(TSP internal)",
    } }, ref);
  }
  async getFileSummary(ref: string) {
    if (!this.actor) return null;
    const { readFileSummary } = await import("@/lib/services/mcp-file-summary");
    return readFileSummary({ mcp: this.db, scope: this.scope, actor: {
      userId: this.actor, scopeKind: this.scope.kind, agency: this.scope.kind === "agency" ? this.scope.agencyIds[0] : "(TSP internal)",
    } }, ref);
  }
  async getInformation(ref: string, view: import("@/lib/services/mcp-property-information").FileInformation, months?: number) {
    if (!this.actor) return null;
    const { readInformation } = await import("@/lib/services/mcp-property-information");
    return readInformation({mcp:this.db,scope:this.scope,actor:{
      userId:this.actor,scopeKind:this.scope.kind,agency:this.scope.kind==="agency"?this.scope.agencyIds[0]:"(TSP internal)",
    }},ref,view,months);
  }
  async getSetup(ref: string) {
    if (!this.actor) return null;
    const { readSaleSetup } = await import("@/lib/services/mcp-sale-setup");
    return readSaleSetup({ mcp: this.db, scope: this.scope, actor: {
      userId: this.actor, scopeKind: this.scope.kind, agency: this.scope.kind === "agency" ? this.scope.agencyIds[0] : "(TSP internal)",
    } }, ref);
  }
  async getClientSettings(ref: string) {
    if (!this.actor) return null;
    const { readClientSettings } = await import("@/lib/services/mcp-file-settings");
    return readClientSettings(this.db, this.actor, ref);
  }
  async getChaseTimeline(ref: string, offset: number, limit: number) {
    if (!this.actor) return null;
    const { readChaseTimeline } = await import("@/lib/services/mcp-chase-timeline");
    return readChaseTimeline(this.db, this.scope, this.actor, ref, offset, limit);
  }
}
