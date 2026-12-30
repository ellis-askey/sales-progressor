// lib/mcp/repo/canonical-client.ts
//
// Phase 1 Batch 2 — Client intelligence read tools, all through the RESTRICTED tsp_mcp
// role (RLS-enforced, no privileged fallback):
//
//   • get_portal_engagement — per-sale client portal engagement (visits, messages,
//     expected move date), OR an agency-wide LOW-engagement triage of the live book
//     (clients who have never visited / gone quiet), worst-first.
//   • get_documents — document METADATA only (filename, type, size, source, shared-flag,
//     date) for a sale, OR the most-recent documents across the live book. NEVER the
//     file bytes or the storage path.
//   • get_notifications — the CALLER'S OWN notification-bell feed (user-owned; a director
//     never sees another user's private notifications). Unread first, bounded, exact
//     unread count.
//
// Same discipline as Batch 1: agency-wide reads default to the LIVE book and are swept in
// per-chunk scoped transactions (sweepByChunks); counts are exact, lists bounded top-K with
// total-vs-returned stated; per-sale reads preserve full history; minimisation throughout
// (no raw emails, no file bytes, no storage paths). Notifications are keyed on the acting
// user id (withScopeAndActor sets app.user_id, which the Notification RLS policy reads).

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { recordAudit, type McpActor } from "@/lib/mcp/audit";
import { sweepByChunks } from "@/lib/mcp/repo/sweep";
import { liveContacts } from "./current-buyer";

const DAY_MS = 86_400_000;
const MAX_LIST = 200;
const CLIENT_ROLES = ["vendor", "purchaser"] as const;

function liveScopeWhere(scope: AccessScope): Prisma.PropertyTransactionWhereInput {
  return { ...scopeTransactionWhere(scope), status: { in: ["active", "on_hold"] } };
}
function trimTopK<T extends { _sev: number }>(list: T[], cap: number): T[] {
  list.sort((a, b) => b._sev - a._sev);
  if (list.length > cap) list.length = cap;
  return list;
}
const dayToDate = (day: string): Date => new Date(`${day}T00:00:00Z`);

// ── get_portal_engagement ──────────────────────────────────────────────────────

export async function canonicalPortalEngagement(mcp: McpPrisma, scope: AccessScope, opts: { saleRef?: string | null; nowMs: number; limit?: number }) {
  if (opts.saleRef) {
    const saleRef = opts.saleRef;
    return mcp.withScope(scope, async (tx) => {
      const saleRows = await tx.$queryRaw<Array<{ id: string; propertyAddress: string; activeBuyerRoundId: string | null }>>`
        SELECT id, "propertyAddress", "activeBuyerRoundId" FROM "PropertyTransaction" WHERE id = ${saleRef}`;
      const sale = saleRows[0];
      if (!sale) return null;
      const contacts = await tx.contact.findMany({
        where: { propertyTransactionId: saleRef, roleType: { in: [...CLIENT_ROLES] }, ...liveContacts(sale.activeBuyerRoundId) },
        select: { id: true, name: true, roleType: true },
      });
      const contactIds = contacts.map((c) => c.id);
      const [visits, messages, moveInfo] = await Promise.all([
        contactIds.length ? tx.portalVisit.findMany({ where: { contactId: { in: contactIds } }, select: { contactId: true, day: true } }) : Promise.resolve([] as { contactId: string; day: string }[]),
        tx.portalMessage.findMany({ where: { transactionId: saleRef, contactId: { in: contactIds }, OR: [{ buyerRoundId: null }, { buyerRoundId: sale.activeBuyerRoundId }] }, select: { contactId: true, fromClient: true, createdAt: true, content: true }, orderBy: { createdAt: "desc" } }),
        tx.clientMoveInfo.findMany({ where: { transactionId: saleRef }, select: { side: true, preferredCompletionDate: true, noCompletionPreference: true, flexibility: true } }),
      ]);
      const visitsByContact = new Map<string, string[]>();
      for (const v of visits) (visitsByContact.get(v.contactId) ?? visitsByContact.set(v.contactId, []).get(v.contactId)!).push(v.day);
      const moveBySide = new Map(moveInfo.map((m) => [m.side, m]));
      const clients = contacts.map((c) => {
        const days = (visitsByContact.get(c.id) ?? []).sort();
        const lastDay = days[days.length - 1] ?? null;
        return {
          name: c.name,
          side: c.roleType,
          portalVisits: days.length,
          lastVisit: lastDay,
          lastVisitDaysAgo: lastDay ? Math.max(0, Math.floor((opts.nowMs - dayToDate(lastDay).getTime()) / DAY_MS)) : null,
          hasEverVisited: days.length > 0,
        };
      });
      const fromClient = messages.filter((m) => m.fromClient).length;
      const toClient = messages.length - fromClient;
      const lastMessage = messages[0] ?? null;
      const expectedCompletion = (side: string) => {
        const m = moveBySide.get(side as (typeof CLIENT_ROLES)[number]);
        if (!m) return null;
        return { date: m.preferredCompletionDate ? m.preferredCompletionDate.toISOString().slice(0, 10) : null, noPreference: m.noCompletionPreference ?? null, flexibility: m.flexibility ?? null };
      };
      return {
        saleRef: sale.id,
        address: sale.propertyAddress,
        clients,
        messages: { fromClient, toClient, total: messages.length, last: lastMessage ? { at: lastMessage.createdAt.toISOString(), fromClient: lastMessage.fromClient, preview: lastMessage.content.slice(0, 160) } : null },
        expected: { vendor: expectedCompletion("vendor"), purchaser: expectedCompletion("purchaser") },
        note: "Client portal engagement for this sale. portalVisits/lastVisit come from recorded portal opens; messages are the portal note thread (fromClient = the client wrote it). expected = the client's stated preferred completion date / flexibility (their own 'move info'), where recorded. Raw contact details are not exposed.",
      };
    });
  }

  // Agency-wide: LOW-engagement triage over the LIVE book (never-visited / gone-quiet first).
  const take = Math.min(Math.max(Math.trunc(opts.limit ?? MAX_LIST) || 1, 1), MAX_LIST);
  let totalLive = 0, neverVisited = 0, quiet14 = 0, noClientMessages = 0;
  const kept: Array<{ saleRef: string; address: string; lastClientVisitDaysAgo: number | null; everVisited: boolean; clientMessages: number; _sev: number }> = [];

  await sweepByChunks(
    mcp,
    scope,
    (tx, after, size) =>
      tx.propertyTransaction.findMany({
        where: { ...liveScopeWhere(scope), ...(after ? { id: { gt: after } } : {}) },
        select: { id: true, propertyAddress: true, activeBuyerRoundId: true },
        orderBy: { id: "asc" },
        take: size,
      }),
    async (tx, chunk) => {
      totalLive += chunk.length;
      const ids = chunk.map((r) => r.id);
      const contacts = await tx.contact.findMany({ where: { OR: chunk.map(sale => ({ propertyTransactionId: sale.id, ...liveContacts(sale.activeBuyerRoundId) })), roleType: { in: [...CLIENT_ROLES] } }, select: { id: true, propertyTransactionId: true } });
      const contactIds = contacts.map((c) => c.id);
      const contactToTx = new Map(contacts.map((c) => [c.id, c.propertyTransactionId!]));
      const [visits, messages] = await Promise.all([
        contactIds.length ? tx.portalVisit.findMany({ where: { contactId: { in: contactIds } }, select: { contactId: true, day: true } }) : Promise.resolve([] as { contactId: string; day: string }[]),
        tx.portalMessage.findMany({ where: { transactionId: { in: ids }, contactId: { in: contactIds }, OR: [{ buyerRoundId: null }, { buyerRoundId: { in: chunk.flatMap(sale => sale.activeBuyerRoundId ? [sale.activeBuyerRoundId] : []) } }] }, select: { transactionId: true } }),
      ]);
      const lastVisitByTx = new Map<string, string>();
      for (const v of visits) {
        const txId = contactToTx.get(v.contactId);
        if (!txId) continue;
        const cur = lastVisitByTx.get(txId);
        if (!cur || v.day > cur) lastVisitByTx.set(txId, v.day);
      }
      const msgCountByTx = new Map<string, number>();
      for (const m of messages) if (m.transactionId) msgCountByTx.set(m.transactionId, (msgCountByTx.get(m.transactionId) ?? 0) + 1);

      for (const r of chunk) {
        const lastDay = lastVisitByTx.get(r.id) ?? null;
        const lastDaysAgo = lastDay ? Math.max(0, Math.floor((opts.nowMs - dayToDate(lastDay).getTime()) / DAY_MS)) : null;
        const everVisited = lastDay != null;
        const clientMessages = msgCountByTx.get(r.id) ?? 0;
        const isQuiet = lastDaysAgo != null && lastDaysAgo >= 14;
        if (!everVisited) neverVisited++;
        if (isQuiet) quiet14++;
        if (clientMessages === 0) noClientMessages++;
        // Severity: never-visited is the lowest engagement, then longest-quiet.
        const sev = (!everVisited ? 10_000_000 : 0) + (lastDaysAgo ?? 0);
        kept.push({ saleRef: r.id, address: r.propertyAddress, lastClientVisitDaysAgo: lastDaysAgo, everVisited, clientMessages, _sev: sev });
      }
      trimTopK(kept, take);
    },
  );

  const files = kept.map(({ _sev, ...rest }) => rest);
  return {
    totalLive,
    neverVisited,
    quietOver14Days: quiet14,
    noClientMessages,
    returned: files.length,
    files,
    note: `Client portal engagement across your LIVE book, LOWEST engagement first (never-visited, then longest-quiet). Counts (totalLive/neverVisited/quietOver14Days/noClientMessages) are EXACT; the list returns the ${take} lowest-engagement files. 'lastClientVisitDaysAgo' is null when no client has ever opened the portal for that sale. Call get_portal_engagement with a saleRef for one sale's per-client detail.`,
  };
}

// ── get_documents (metadata only) ───────────────────────────────────────────────

type DocRow = { id: string; filename: string; mimeType: string; fileSize: number; source: string; docType: string | null; sharedWithOtherSide: boolean; contactId: string | null; uploadedById: string | null; createdAt: Date };
const docOut = (d: DocRow) => ({
  documentRef: d.id,
  filename: d.filename,
  mimeType: d.mimeType,
  fileSize: d.fileSize,
  source: d.source, // portal | agent | ...
  docType: d.docType,
  uploadedBy: d.contactId ? "client" : d.uploadedById ? "team" : "unknown",
  sharedWithOtherSide: d.sharedWithOtherSide,
  uploadedAt: d.createdAt.toISOString(),
});

export async function canonicalDocuments(mcp: McpPrisma, scope: AccessScope, opts: { saleRef?: string | null; limit?: number }) {
  if (opts.saleRef) {
    const saleRef = opts.saleRef;
    return mcp.withScope(scope, async (tx) => {
      const saleRows = await tx.$queryRaw<Array<{ id: string; propertyAddress: string; activeBuyerRoundId: string | null }>>`
        SELECT id, "propertyAddress", "activeBuyerRoundId" FROM "PropertyTransaction" WHERE id = ${saleRef}`;
      const sale = saleRows[0];
      if (!sale) return null;
      const docs = await tx.transactionDocument.findMany({
        where: { transactionId: saleRef, OR: [{ buyerRoundId: null }, { buyerRoundId: sale.activeBuyerRoundId }] },
        orderBy: { createdAt: "desc" },
        select: { id: true, filename: true, mimeType: true, fileSize: true, source: true, docType: true, sharedWithOtherSide: true, contactId: true, uploadedById: true, createdAt: true },
      });
      return {
        saleRef: sale.id,
        address: sale.propertyAddress,
        count: docs.length,
        documents: docs.map(docOut),
        note: "Document METADATA for this sale (filename, type, size, source, who uploaded, shared-with-other-side flag, date). The file contents and storage path are NOT exposed. uploadedBy 'client' = a portal upload, 'team' = an agent/internal upload.",
      };
    });
  }

  // Agency-wide: the most-recent documents across the LIVE book, bounded + exact total.
  const take = Math.min(Math.max(Math.trunc(opts.limit ?? MAX_LIST) || 1, 1), MAX_LIST);
  let total = 0;
  const kept: Array<{ saleRef: string; address: string; _sev: number } & ReturnType<typeof docOut>> = [];

  await sweepByChunks(
    mcp,
    scope,
    (tx, after, size) =>
      tx.propertyTransaction.findMany({
        where: { ...liveScopeWhere(scope), ...(after ? { id: { gt: after } } : {}) },
        select: { id: true, propertyAddress: true, activeBuyerRoundId: true },
        orderBy: { id: "asc" },
        take: size,
      }),
    async (tx, chunk) => {
      const ids = chunk.map((r) => r.id);
      const addrByTx = new Map(chunk.map((r) => [r.id, r.propertyAddress]));
      const docs = await tx.transactionDocument.findMany({
        where: { OR: chunk.map(sale => ({ transactionId: sale.id, OR: [{ buyerRoundId: null }, { buyerRoundId: sale.activeBuyerRoundId }] })) },
        select: { id: true, transactionId: true, filename: true, mimeType: true, fileSize: true, source: true, docType: true, sharedWithOtherSide: true, contactId: true, uploadedById: true, createdAt: true },
      });
      total += docs.length;
      for (const d of docs) kept.push({ saleRef: d.transactionId, address: addrByTx.get(d.transactionId) ?? "", _sev: d.createdAt.getTime(), ...docOut(d) });
      trimTopK(kept, take);
    },
  );

  const documents = kept.map(({ _sev, ...rest }) => rest);
  return {
    total,
    returned: documents.length,
    documents,
    note: `Document METADATA across your LIVE book, most recent first. total is EXACT; the list returns the ${take} most recent. This list contains no file contents or storage paths. Call get_documents with a saleRef for one sale's full document list.`,
  };
}

// ── get_notifications (the caller's own bell feed) ───────────────────────────────

export async function canonicalNotifications(mcp: McpPrisma, scope: AccessScope, actorUserId: string, opts: { limit?: number; unreadOnly?: boolean }) {
  const take = Math.min(Math.max(Math.trunc(opts.limit ?? 50) || 1, 1), MAX_LIST);
  // withScopeAndActor sets app.user_id = actorUserId, which the Notification RLS policy
  // reads — so this returns ONLY the caller's own notifications, never another user's.
  return mcp.withScopeAndActor(scope, actorUserId, async (tx) => {
    const where: Prisma.NotificationWhereInput = { userId: actorUserId, ...(opts.unreadOnly ? { readAt: null } : {}) };
    const [rows, unreadCount, total] = await Promise.all([
      tx.notification.findMany({ where, orderBy: { createdAt: "desc" }, take, select: { id: true, type: true, transactionId: true, payload: true, createdAt: true, readAt: true } }),
      tx.notification.count({ where: { userId: actorUserId, readAt: null } }),
      tx.notification.count({ where: { userId: actorUserId } }),
    ]);
    // Resolve the property address for notifications that carry a transactionId AND whose
    // transaction is in the caller's data scope (RLS filters it; out-of-scope -> no address).
    const txIds = [...new Set(rows.map((r) => r.transactionId).filter((x): x is string => !!x))];
    const addrByTx = new Map<string, string>();
    if (txIds.length) {
      const txRows = await tx.$queryRaw<Array<{ id: string; propertyAddress: string }>>`
        SELECT id, "propertyAddress" FROM "PropertyTransaction" WHERE id = ANY(${txIds})`;
      for (const t of txRows) addrByTx.set(t.id, t.propertyAddress);
    }
    const notifications = rows.map((n) => ({
      type: n.type,
      at: n.createdAt.toISOString(),
      read: n.readAt != null,
      address: n.transactionId ? (addrByTx.get(n.transactionId) ?? null) : null,
      payload: n.payload,
    }));
    return {
      unread: unreadCount,
      total,
      returned: notifications.length,
      notifications,
      note: `Your own notification feed (the bell), newest first. unread/total count notifications you can still access; the list returns the latest ${take}${opts.unreadOnly ? " unread" : ""}. These are YOUR notifications only — never another user's. 'address' is shown only when the related sale is in your data scope.`,
    };
  });
}

// ── Registration ────────────────────────────────────────────────────────────────

export function registerCanonicalClientTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma): void {
  const run = async <T>(name: string, input: Record<string, unknown>, fn: () => Promise<T>, summarise: (d: T) => string, notFoundRef?: string): Promise<{ content: Array<{ type: "text"; text: string }> }> => {
    try {
      const data = await fn();
      if (data === null) {
        recordAudit({ actor, tool: name, input, outcome: "not_found", resultSummary: "not found / out of scope" });
        return { content: [{ type: "text" as const, text: `No sale found for "${notFoundRef ?? ""}" within your permitted scope.` }] };
      }
      recordAudit({ actor, tool: name, input, outcome: "ok", resultSummary: summarise(data) });
      const note = (data as { note?: string }).note ?? "";
      return { content: [{ type: "text" as const, text: note }, { type: "text" as const, text: JSON.stringify(data, null, 2) }] };
    } catch (err) {
      recordAudit({ actor, tool: name, input, outcome: "error", resultSummary: (err as Error).message });
      throw err;
    }
  };

  server.registerTool(
    "get_portal_engagement",
    {
      title: "Client portal engagement (per sale, or agency-wide low-engagement triage)",
      description:
        "How engaged the CLIENTS are. With a saleRef: that sale's per-client portal visits, the portal message thread counts + last message, and each side's stated expected completion date / flexibility (their 'move info'). Without a saleRef: an agency-wide triage over the LIVE book, LOWEST engagement first (never-visited, then longest-quiet) — totalLive/neverVisited/quietOver14Days/noClientMessages are exact, the list returns the lowest-engagement N. Raw contact details are never exposed.",
      inputSchema: { saleRef: z.string().optional().describe("Omit for the agency-wide low-engagement triage; pass a saleRef for one sale's per-client detail"), limit: z.number().int().min(1).max(200).optional().describe("Agency-wide only: max files returned (default/cap 200); counts are exact regardless") },
    },
    async (a: Record<string, unknown>) => {
      const saleRef = typeof a.saleRef === "string" && a.saleRef.trim() ? a.saleRef.trim() : null;
      const limit = typeof a.limit === "number" ? a.limit : undefined;
      return run("get_portal_engagement", a ?? {}, () => canonicalPortalEngagement(mcp, scope, { saleRef, nowMs: Date.now(), limit }), (d) => (saleRef ? `engagement for ${(d as { address?: string }).address ?? saleRef}` : `${(d as { totalLive?: number }).totalLive ?? 0} live, ${(d as { neverVisited?: number }).neverVisited ?? 0} never-visited`), saleRef ?? undefined);
    },
  );

  server.registerTool(
    "get_documents",
    {
      title: "Document metadata (per sale, or agency-wide recent)",
      description:
        "Document METADATA only — filename, type, size, source (portal/agent), who uploaded (client/team), shared-with-other-side flag, and date. This tool never returns contents or storage paths. Use preview_read_document separately for a specific document if available. With a saleRef: that sale's full document list. Without a saleRef: the most-recent documents across the LIVE book (total is exact, the list returns the most-recent N).",
      inputSchema: { saleRef: z.string().optional().describe("Omit for the agency-wide recent list; pass a saleRef for one sale's documents"), limit: z.number().int().min(1).max(200).optional().describe("Agency-wide only: max documents returned (default/cap 200); total is exact regardless") },
    },
    async (a: Record<string, unknown>) => {
      const saleRef = typeof a.saleRef === "string" && a.saleRef.trim() ? a.saleRef.trim() : null;
      const limit = typeof a.limit === "number" ? a.limit : undefined;
      return run("get_documents", a ?? {}, () => canonicalDocuments(mcp, scope, { saleRef, limit }), (d) => (saleRef ? `${(d as { count?: number }).count ?? 0} documents` : `${(d as { total?: number }).total ?? 0} documents on the live book`), saleRef ?? undefined);
    },
  );

  server.registerTool(
    "get_notifications",
    {
      title: "Your notification feed (the bell)",
      description:
        "YOUR OWN notification feed (the bell), newest first — never another user's. Each item has its type, timestamp, read/unread state, the related sale's address (when that sale is in your scope), and the notification payload. unread/total count notifications you can still access; the list returns the latest N. Pass unreadOnly to list only unread.",
      inputSchema: { limit: z.number().int().min(1).max(200).optional().describe("Max notifications returned (default 50, cap 200); unread/total counts are exact regardless"), unreadOnly: z.boolean().optional().describe("List only unread notifications") },
    },
    async (a: Record<string, unknown>) => {
      const limit = typeof a.limit === "number" ? a.limit : undefined;
      const unreadOnly = a.unreadOnly === true;
      return run("get_notifications", a ?? {}, () => canonicalNotifications(mcp, scope, actor.userId, { limit, unreadOnly }), (d) => `${(d as { unread?: number }).unread ?? 0} unread / ${(d as { total?: number }).total ?? 0} total`);
    },
  );
}
