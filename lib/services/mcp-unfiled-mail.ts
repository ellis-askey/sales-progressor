import "server-only";
import type { PendingInboundEmail, Prisma } from "@prisma/client";
import { groupThreads } from "@/lib/hub-filing-threads";
import { fileSavedPendingMessage } from "@/lib/integrations/mail/ingest";
import type { AccountPlan, UnfiledMail } from "@/lib/mcp/actions/account-requests";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { getMcpDb } from "@/lib/mcp/db/restricted";
import { resolveMcpIdentity, sessionForIdentity, type McpIdentityRow } from "@/lib/mcp/oauth/identity";
import { getMailboxFilingScope, mailboxFilingTransactionWhere } from "@/lib/security/access-scope";
import { canAgentAccessFile } from "@/lib/security/agent-file-access";
import type { PendingCandidate, PendingInboundRow } from "./pending-inbound";

type Db = Prisma.TransactionClient;
const owner = (me: McpIdentityRow) => ({ userId: me.id, status: "open",
  ...(me.agencyId ? { OR: [{ agencyId: me.agencyId }, { agencyId: null }] } : {}) });
function ids(value: Prisma.JsonValue) {
  return Array.isArray(value) ? value.flatMap(item =>
    item && typeof item === "object" && "transactionId" in item && typeof item.transactionId === "string"
      ? [item.transactionId] : []) : [];
}

// Rebuild suggestions from current, independently scoped files. Never return
// old addresses from a cached card or treat mailbox ownership as file access.
async function tray(db: Db, me: McpIdentityRow) {
  const mcp = getMcpDb();
  const { identity, scope } = await resolveMcpIdentity(mcp, me.id, me.sessionVersion);
  if (identity.agencyId !== me.agencyId || identity.progressionBusinessId !== me.progressionBusinessId ||
      identity.role !== me.role || identity.progressionBusinessRole !== me.progressionBusinessRole) throw new Error();
  const rows = await db.pendingInboundEmail.findMany({
    where: owner(me), take: 30, orderBy: [{ receivedAt: "desc" }, { id: "asc" }],
    select: { id: true, agencyId: true, source: true, subject: true, receivedAt: true, fromEmail: true, fromName: true,
      toEmail: true, toName: true, direction: true, candidates: true },
  });
  const wanted = [...new Set(rows.flatMap(row => ids(row.candidates)))];
  if (!wanted.length) return { threads: [], canFile: new Set<string>() };
  const available = await mcp.withScopeAndActor(scope, me.id, tx => tx.propertyTransaction.findMany({
    where: { id: { in: wanted } }, select: { id: true },
  }));
  const mail = getMailboxFilingScope(sessionForIdentity(identity));
  const sales = await db.propertyTransaction.findMany({
    where: { AND: [mailboxFilingTransactionWhere(mail), { id: { in: available.map(s => s.id) },
      isDemo: false, status: { not: "draft" } }] },
    select: { id: true, agencyId: true, propertyAddress: true, purchasePrice: true, status: true, agentUserId: true, assignedUserId: true },
  });
  const visible = new Map<string, PendingCandidate>();
  const agencies = new Map<string, string | null>();
  for (const sale of sales) {
    if (!await canAgentAccessFile({ user: identity }, sale)) continue;
    agencies.set(sale.id, sale.agencyId);
    visible.set(sale.id, { transactionId: sale.id, address: sale.propertyAddress, status: sale.status,
      priceLabel: sale.purchasePrice == null ? null : (sale.purchasePrice / 100).toLocaleString("en-GB", {
        style: "currency", currency: "GBP", maximumFractionDigits: 2,
      }) });
  }
  const connected = rows.some(r => r.source === "outlook") && !!await db.outlookConnection.findFirst({
    where: { userId: me.id }, select: { id: true },
  });
  const canFile = new Set<string>();
  const eligible: PendingInboundRow[] = [];
  for (const row of rows) {
    const candidates = ids(row.candidates).filter(id => !row.agencyId || row.agencyId === agencies.get(id))
      .flatMap(id => visible.get(id) ?? []);
    if (!candidates.length || !["inbound", "outbound"].includes(row.direction)) continue;
    const sent = row.direction === "outbound";
    if (!connected || row.source !== "outlook") canFile.add(row.id);
    eligible.push({ id: row.id, direction: sent ? "outbound" : "inbound", subject: row.subject,
      partyName: sent ? row.toName : row.fromName, partyEmail: sent ? row.toEmail ?? "" : row.fromEmail,
      receivedAt: row.receivedAt, candidates, preview: "" });
  }
  return { threads: groupThreads(eligible), canFile };
}

export async function readUnfiledMail(db: Db, me: McpIdentityRow) {
  const { threads, canFile } = await tray(db, me);
  return { unfiledMail: threads.map(group => ({
    messages: group.rows.map(row => ({ messageRef: row.id, subject: row.subject, direction: row.direction,
      name: row.partyName?.includes("@") ? null : row.partyName, at: row.receivedAt.toISOString(),
      suggestedRefs: row.candidates.map(c => c.transactionId), filing: canFile.has(row.id) ? "saved_text" : "open_in_tsp" })),
    suggestions: group.candidates.map(s => ({ saleRef: s.transactionId, address: s.address, status: s.status, price: s.priceLabel })),
  })) };
}

function decisionRow(row: PendingInboundEmail) {
  const sent = row.direction === "outbound";
  const peer = sent ? row.toEmail : row.fromEmail;
  const time = row.receivedAt.toLocaleString("en-GB", { timeZone: "Europe/London", timeZoneName: "short" });
  return { label: sent ? "Sent to" : "Received from", value: [peer || "Unknown address", time, row.subject].join(" · ") };
}

export async function unfiledMailPlan(db: Db, me: McpIdentityRow, change: UnfiledMail): Promise<AccountPlan> {
  const { messageRefs, choice } = change;
  const { threads, canFile } = await tray(db, me);
  const thread = threads.find(t => t.rows.some(r => r.id === messageRefs[0]));
  if (!thread || (messageRefs.length > 1 && (thread.rows.length !== messageRefs.length ||
      thread.rows.some((r, i) => r.id !== messageRefs[i])))) throw new Error();
  const selected = thread.rows.filter(r => messageRefs.includes(r.id));
  // A common subject can group messages from unrelated clients. Never
  // use one message's suggestion as authority for filing a different one.
  const candidates = selected[0].candidates.filter(c =>
    selected.every(row => row.candidates.some(entry => entry.transactionId === c.transactionId)));
  const sale = choice.type === "file" ? candidates.find(c => c.transactionId === choice.saleRef) : undefined;
  if (choice.type === "file" && (!sale || messageRefs.some(id => !canFile.has(id)))) throw new Error();
  const where = { ...owner(me), id: { in: messageRefs } };
  const messages = await db.pendingInboundEmail.findMany({ where, orderBy: [{ receivedAt: "desc" }, { id: "asc" }] });
  if (messages.length !== messageRefs.length) throw new Error();
  const count = messages.length === 1 ? "one email" : messages.length + " emails";
  const target = sale && await db.propertyTransaction.findFirstOrThrow({
    where: { AND: [mailboxFilingTransactionWhere(getMailboxFilingScope(sessionForIdentity(me))), { id: sale.transactionId }] },
    select: { id: true, agencyId: true, progressionBusinessId: true, activeBuyerRoundId: true, agentUserId: true, assignedUserId: true },
  });
  return {
    heading: sale ? "File " + count + " on this sale" : "Dismiss " + count + " from Needs filing",
    state: { target, sale, messages: messages.map(m => hashPayload(m)) },
    rows: [
      ...(sale ? [{ label: "Sale", value: [sale.address, sale.status, sale.priceLabel].filter(Boolean).join(" · ") }] : []),
      ...messages.map(decisionRow),
    ],
    bodyLabel: "What will change",
    body: sale
      ? "People with access to this sale can read the saved email text. This does not fetch attachments or send a reply. Check every address and subject."
      : "Remove these messages from your Needs filing list. Nothing will be added to a sale or deleted from your mailbox.",
    async apply() {
      const saved = await db.pendingInboundEmail.updateMany({ where, data: {
        status: sale ? "filed" : "dismissed", resolvedById: me.id, resolvedAt: new Date(),
        ...(sale ? { resolvedTransactionId: sale.transactionId } : {}),
      } });
      if (saved.count !== messages.length) throw new Error();
      if (sale) {
        for (const message of messages) await fileSavedPendingMessage(db, sale.transactionId, message, me.role);
        return { paths: [["/agent/hub"], ["/agent/transactions/" + sale.transactionId]] };
      }
      return { paths: [["/agent/hub"]] };
    },
  };
}
