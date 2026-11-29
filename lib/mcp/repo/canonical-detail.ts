// lib/mcp/repo/canonical-detail.ts
//
// I-3: canonical per-sale detail reads for the MCP tools, against the REAL tables
// through the RESTRICTED role. Each call runs ONE scoped transaction (set GUCs
// once, then a few queries) so multi-query tools stay efficient and don't re-auth
// per query. Agency / assigned / shared-chain isolation is enforced by the DATABASE
// (base PropertyTransaction RLS + the child "parent-visible" policies), so an
// out-of-scope sale simply reads as not-found, and a chain counterpart's PRIVATE
// child rows are never returned. We reuse the real pure business logic
// (computeAutoNrCodes, DIRECT_PREREQUISITES, the MilestoneState vocabulary); only
// the query orchestration + proportionate projection is MCP-specific. No synthetic
// fallback, no privileged connection.

import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { computeAutoNrCodes } from "@/lib/milestone-auto-nr";
import { DIRECT_PREREQUISITES } from "@/lib/milestone-prerequisites";

// Resolve the sale under scope; null => not-found / out of scope (RLS-enforced).
async function readTx(tx: Prisma.TransactionClient, ref: string) {
  const rows = await tx.$queryRaw<Array<{ id: string; tenure: string | null; purchaseType: string | null; hasManagementPack: boolean; isSharedOwnership: boolean; propertyAddress: string }>>`
    SELECT id, tenure, "purchaseType", "hasManagementPack", "isSharedOwnership", "propertyAddress"
    FROM "PropertyTransaction" WHERE id = ${ref}`;
  return rows[0] ?? null;
}

export async function canonicalMilestones(mcp: McpPrisma, scope: AccessScope, ref: string) {
  return mcp.withScope(scope, async (tx) => {
    const t = await readTx(tx, ref);
    if (!t) return null;
    const defs = await tx.milestoneDefinition.findMany({
      select: { id: true, code: true, name: true, side: true, blocksExchange: true, predecessorCode: true, orderIndex: true },
      orderBy: { orderIndex: "asc" },
    });
    const completions = await tx.milestoneCompletion.findMany({
      where: { transactionId: ref },
      select: { milestoneDefinitionId: true, state: true, completedAt: true },
    });
    const byDef = new Map(completions.map((c) => [c.milestoneDefinitionId, c]));
    const nr = computeAutoNrCodes(t.purchaseType as never, t.tenure as never, t.hasManagementPack, t.isSharedOwnership);
    const completeSet = new Set<string>();
    for (const d of defs) {
      const c = byDef.get(d.id);
      if (nr.has(d.code) || c?.state === "complete" || c?.state === "not_required") completeSet.add(d.code);
    }
    const build = (d: (typeof defs)[number]) => {
      const c = byDef.get(d.id);
      let status: string;
      let notRequiredReason: string | undefined;
      if (nr.has(d.code)) {
        status = "not_required";
        notRequiredReason = "Not applicable for this transaction type";
      } else if (c) {
        status = c.state; // the real persisted state
      } else {
        const prereqs = DIRECT_PREREQUISITES[d.code] ?? [];
        status = prereqs.every((p) => completeSet.has(p)) ? "available" : "locked";
      }
      const completedAt = c?.completedAt ?? null;
      return {
        code: d.code,
        side: d.side,
        title: d.name,
        status,
        blocksExchange: d.blocksExchange,
        prerequisites: DIRECT_PREREQUISITES[d.code] ?? [],
        completedAt: completedAt ? completedAt.toISOString().slice(0, 10) : null,
        completedAtRecorded: completedAt != null, // false + complete => date not recorded (missing)
        ...(notRequiredReason ? { notRequiredReason } : {}),
      };
    };
    const built = defs.map(build);
    const summary = built.reduce(
      (a, m) => { a.total++; if (m.status === "complete") a.complete++; else if (m.status === "available") a.available++; else if (m.status === "locked") a.locked++; else a.notRequired++; return a; },
      { complete: 0, available: 0, locked: 0, notRequired: 0, total: 0 },
    );
    return { transactionType: { tenure: t.tenure, purchaseType: t.purchaseType }, vendor: built.filter((m) => m.side === "vendor"), purchaser: built.filter((m) => m.side === "purchaser"), summary };
  });
}

export async function canonicalActivity(mcp: McpPrisma, scope: AccessScope, ref: string, limit: number) {
  return mcp.withScope(scope, async (tx) => {
    const t = await readTx(tx, ref);
    if (!t) return null;
    const [notes, messages] = await Promise.all([
      tx.transactionNote.findMany({ where: { transactionId: ref }, select: { id: true, content: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 40 }),
      // The canonical correspondence table carries BOTH directions (CommType =
      // internal_note | outbound | inbound); reading it unfiltered + projecting the
      // direction gives complete authorised inbound AND outbound correspondence, not
      // only sent mail. internal_note rows are the logActivity mirror → surfaced as notes.
      tx.outboundMessage.findMany({ where: { transactionId: ref }, select: { id: true, subject: true, recipientName: true, content: true, createdAt: true, type: true, method: true, sentAt: true, deliveredAt: true, openedAt: true, failedAt: true, failureReason: true }, orderBy: { createdAt: "desc" }, take: 40 }),
    ]);
    // Per-item delivery state for OUTBOUND correspondence (defect #4). Truthful,
    // RECORDED-vs-VERIFIED: delivered/opened = externally CONFIRMED (webhook); sent =
    // ACCEPTED by the mail system but NOT proof of delivery; failed = bounced/blocked;
    // unknown = no signal yet (e.g. queued, or a non-tracked method). Acceptance is
    // never reported as delivery.
    const deliveryOf = (m: { sentAt: Date | null; deliveredAt: Date | null; openedAt: Date | null; failedAt: Date | null; failureReason: string | null }) => {
      if (m.failedAt) return { state: "failed" as const, at: m.failedAt.toISOString(), verified: true, reason: m.failureReason ?? undefined };
      if (m.openedAt) return { state: "opened" as const, at: m.openedAt.toISOString(), verified: true };
      if (m.deliveredAt) return { state: "delivered" as const, at: m.deliveredAt.toISOString(), verified: true };
      if (m.sentAt) return { state: "sent" as const, at: m.sentAt.toISOString(), verified: false }; // accepted, NOT confirmed delivered
      return { state: "unknown" as const, verified: false };
    };
    const items = [
      ...notes.map((n) => ({ id: n.id, at: n.createdAt.toISOString(), type: "note" as const, summary: n.content.slice(0, 280) })),
      ...messages.map((m) =>
        m.type === "internal_note"
          ? { id: m.id, at: m.createdAt.toISOString(), type: "note" as const, summary: (m.content ?? "").slice(0, 280) }
          : {
              id: m.id,
              at: m.createdAt.toISOString(),
              type: "correspondence" as const,
              direction: m.type === "inbound" ? ("inbound" as const) : ("outbound" as const),
              method: m.method ?? undefined,
              subject: m.subject ?? undefined,
              recipient: m.recipientName ?? undefined,
              summary: (m.content ?? "").slice(0, 280),
              // delivery state applies only to outbound mail we sent; inbound has none.
              ...(m.type !== "inbound" ? { delivery: deliveryOf(m) } : {}),
            },
      ),
    ].sort((a, b) => (a.at < b.at ? 1 : -1));
    return { showing: Math.min(limit, items.length), total: items.length, items: items.slice(0, limit), note: "Inbound + outbound correspondence and notes. Each OUTBOUND item carries delivery.state — delivered/opened = externally CONFIRMED (verified:true); sent = ACCEPTED by the mail system but NOT confirmed delivered (verified:false); failed = bounced/blocked; unknown = no signal yet. A recorded or 'sent' item is NOT proof the client received it." };
  });
}

export async function canonicalTasks(mcp: McpPrisma, scope: AccessScope, ref: string) {
  return mcp.withScope(scope, async (tx) => {
    const t = await readTx(tx, ref);
    if (!t) return null;
    const [chases, reminders, manual] = await Promise.all([
      tx.chaseTask.findMany({ where: { transactionId: ref }, select: { id: true, dueDate: true, status: true, chaseCount: true, lastChasedAt: true, notes: true }, orderBy: { dueDate: "asc" } }),
      tx.reminderLog.findMany({ where: { transactionId: ref }, select: { id: true, nextDueDate: true, status: true }, orderBy: { nextDueDate: "asc" } }),
      tx.manualTask.findMany({ where: { transactionId: ref }, select: { id: true, title: true, dueDate: true, status: true, notes: true }, orderBy: { createdAt: "desc" } }),
    ]);
    const tasks = [
      ...manual.map((m) => ({ id: m.id, kind: "task" as const, title: m.title, dueDate: m.dueDate?.toISOString().slice(0, 10) ?? null, status: m.status, summary: m.notes ?? null })),
      ...chases.map((c) => ({ id: c.id, kind: "chase" as const, dueDate: c.dueDate.toISOString().slice(0, 10), status: c.status, chaseCount: c.chaseCount, lastChasedAt: c.lastChasedAt?.toISOString() ?? null, summary: c.notes ?? null })),
      ...reminders.map((r) => ({ id: r.id, kind: "reminder" as const, dueDate: r.nextDueDate.toISOString().slice(0, 10), status: r.status })),
    ];
    const CLOSED = new Set(["completed", "cancelled", "inactive", "done", "resolved"]);
    const open = tasks.filter((t2) => !CLOSED.has(String(t2.status))).length;
    return { count: tasks.length, open, tasks, coverage: "manual tasks + chase tasks + reminders" };
  });
}

export async function canonicalContacts(mcp: McpPrisma, scope: AccessScope, ref: string) {
  return mcp.withScope(scope, async (tx) => {
    const t = await readTx(tx, ref);
    if (!t) return null;
    const contacts = await tx.contact.findMany({ where: { propertyTransactionId: ref }, select: { id: true, name: true, roleType: true, email: true, phone: true, isPrincipal: true } });
    return {
      count: contacts.length,
      // Minimised (P-E): booleans for presence, NOT raw email/phone.
      contacts: contacts.map((c) => ({ ref: c.id, kind: c.roleType, name: c.name, isPrincipal: c.isPrincipal, hasEmail: !!c.email, hasPhone: !!c.phone })),
    };
  });
}

// Chain positions via the superuser-owned shared view: only permitted shared fields
// (address, status, position), never a counterpart's private file.
export async function canonicalChain(mcp: McpPrisma, scope: AccessScope, ref: string) {
  return mcp.withScope(scope, async (tx) => {
    const t = await readTx(tx, ref);
    if (!t) return null;
    // Derive the chain from the shared view ONLY (tsp_mcp has no direct ChainLink
    // grant): ref's own row is present (it is owned), so its chainId scopes the rest.
    const rows = await tx.$queryRaw<Array<{ id: string; propertyAddress: string; status: string; position: number }>>`
      SELECT s.id, s."propertyAddress", s.status, s.position
      FROM mcp_chain_shared s
      WHERE s."chainId" = (SELECT "chainId" FROM mcp_chain_shared WHERE id = ${ref} LIMIT 1)
      ORDER BY s.position ASC`;
    const positions = rows.map((r) => ({ position: r.position, address: r.propertyAddress, status: r.status, thisSale: r.id === ref, connected: true }));

    // Blockers + holds for THIS (owned) sale only — a counterpart's holds/reasons are
    // private, so the chain exposes only the shared status/position for other links.
    // Holds come straight from the canonical TransactionHoldPeriod (active = not ended).
    const holdRows = await tx.transactionHoldPeriod.findMany({
      where: { transactionId: ref, endedAt: null },
      select: { reason: true, startedAt: true, plannedEndAt: true },
      orderBy: { startedAt: "desc" },
    });
    const holds = holdRows.map((h) => ({ reason: h.reason ?? null, since: h.startedAt.toISOString().slice(0, 10), plannedEndAt: h.plannedEndAt ? h.plannedEndAt.toISOString().slice(0, 10) : null }));

    // Exchange blockers = the blocksExchange milestones not yet complete / not-required
    // (reusing the SAME pure rules as the milestone read: auto-NR + the persisted state).
    const defs = await tx.milestoneDefinition.findMany({ where: { blocksExchange: true }, select: { id: true, code: true, name: true, side: true } });
    const completions = await tx.milestoneCompletion.findMany({ where: { transactionId: ref }, select: { milestoneDefinitionId: true, state: true } });
    const byDef = new Map(completions.map((c) => [c.milestoneDefinitionId, c.state]));
    const nr = computeAutoNrCodes(t.purchaseType as never, t.tenure as never, t.hasManagementPack, t.isSharedOwnership);
    const exchangeBlockers = defs
      .filter((d) => !nr.has(d.code) && !["complete", "not_required"].includes(byDef.get(d.id) ?? ""))
      .map((d) => ({ code: d.code, title: d.name, side: d.side }));

    return {
      length: positions.length,
      positions,
      thisSale: { onHold: holds.length > 0, holds, exchangeBlockers },
      blockersNote: "Holds + exchange blockers are for THIS sale (a counterpart's are private); an empty exchangeBlockers list means every exchange-gating milestone on this sale is complete or not required.",
    };
  });
}
