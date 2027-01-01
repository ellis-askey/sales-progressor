import "server-only";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getMcpDb } from "@/lib/mcp/db/restricted";
import { resolveMcpIdentity, sessionForIdentity, type McpIdentityRow } from "@/lib/mcp/oauth/identity";
import { hashPayload } from "@/lib/mcp/actions/approval";
import type { AccountPlan, SyncInbox, StopSending, DisconnectInbox } from "@/lib/mcp/actions/account-requests";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { canUseAgentMailbox } from "@/lib/integrations/mailbox-access";
import { isOutlookConfigured } from "@/lib/integrations/outlook/config";
import { FilingAccessChanged, type FilingControl } from "@/lib/integrations/mail/operation";
import { runCheckedSync, type FilingConnection } from "@/lib/integrations/mail/checked-sync";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import { isMcpDeliveryLive, isMcpEnabledForUser } from "./mcp-controls";

type Db = Prisma.TransactionClient;
type Check = { live: boolean; version: string };
type Row = { id: string; email: string; agencyId: string | null; updatedAt: Date; needsReconnect?: boolean };
const fields = { id:true, email:true, updatedAt:true, agencyId:true } as const;

export function syncReference(userId: string, provider: SyncInbox["provider"], row: Row) {
  if (!safeActivityInput(row.email) || !z.string().email().safeParse(row.email) ||
      (provider === "outlook" && (!isOutlookConfigured() || row.needsReconnect))) return;
  return hashPayload({userId, provider, id:row.id, email:row.email, client:row.agencyId, updatedAt:row.updatedAt});
}

function permitted(me: McpIdentityRow) {
  if (!canUseAgentMailbox(me) || (me.progressionBusinessId && !progressionBusinessesEnabled())) throw new Error();
}

async function inspect(db: Db, me: McpIdentityRow, change: SyncInbox) {
  permitted(me);
  const { provider, syncRef } = change;
  const where = { userId:me.id, OR:[{agencyId:null},{agencyId:me.agencyId}] };
  const rows = provider === "outlook"
    ? await db.outlookConnection.findMany({where:{...where,purpose:"filing"}, select:{...fields,needsReconnect:true}})
    : await db.imapConnection.findMany({where,select:fields});
  const row = rows.find(item => syncReference(me.id, provider, item) === syncRef);
  if (!row) throw new Error();
  const connection: FilingConnection = { id:row.id, email:row.email, userId:me.id, agencyId:row.agencyId, updatedAt:row.updatedAt, provider };
  const {scope} = await resolveMcpIdentity(getMcpDb(),me.id,me.sessionVersion);
  const live = await isMcpDeliveryLive();
  const sent = process.env.SENT_ITEMS_ENABLED === "true";
  const readEmail = process.env.EMAIL_AI_READ_ENABLED === "true";
  const version = hashPayload({connection,scope,live,sent,readEmail});
  return {connection,scope,live,sent,readEmail,version};
}

// Use the route shown on Connections. A personal filing inbox is separate
// from the client-facing route on a sale managed by a progression business.
export async function sendingRoute(db: Db, me: { id: string; agencyId: string | null }) {
  if (!me.agencyId) return { scope: "personal_inbox", checkInTsp: true,
    note: "A personal inbox does not determine the sender buyers and sellers see on a managed sale." };
  const { senderContext, personalSendsFrom } = await import("@/lib/integrations/imap/connections");
  const ctx = await senderContext(me.id, db);
  if (ctx.agencyId !== me.agencyId) throw new Error();
  const matches = ctx.email ? await db.imapConnection.findMany({
    where: { userId: me.id, email: { equals: ctx.email, mode: "insensitive" } },
    select: { agencyId: true, sendEnabled: true, email: true },
  }) : [];
  if (matches.some(row => row.agencyId && row.agencyId !== me.agencyId) ||
      (ctx.email && (!safeActivityInput(ctx.email) || !z.string().email().safeParse(ctx.email).success)))
    return { scope: "personal_inbox", checkInTsp: true };
  const { address, via } = personalSendsFrom(ctx, matches.some(row => row.sendEnabled && row.email === ctx.email));
  return { scope: "personal_on_self_managed_sales", address, via,
    note: "Configured personal sending on self-managed sales. Updates and managed sales can use a different sender. This does not confirm delivery." };
}

// Disabling an already linked inbox does not need any server credentials.
// Enabling sends a test message and checks the provider password, which
// are both part of setup inside TSP.

// This is a separate decision from disabling SMTP. A broken link still needs to
// be removable, so do not require a working provider, access token or syncRef.
export function disconnectReference(userId: string, provider: "outlook" | "imap", row: Row) {
  if (!safeActivityInput(row.email) || !z.string().email().safeParse(row.email)) return;
  return hashPayload({ operation: "disconnectInbox", userId, provider, id: row.id,
    email: row.email, client: row.agencyId, updatedAt: row.updatedAt });
}

export async function disconnectPlan(db: Db, me: McpIdentityRow, change: DisconnectInbox): Promise<AccountPlan> {
  permitted(me);
  const { provider, disconnectRef } = change;
  const where = { userId: me.id, OR: [{ agencyId: null }, { agencyId: me.agencyId }] };
  const matches = provider === "outlook"
    ? await db.outlookConnection.findMany({ where: { ...where, purpose: "filing", outreachMessages: { none: {} } },
        select: { ...fields, needsReconnect: true } })
    : await db.imapConnection.findMany({ where, select: { ...fields, sendEnabled: true } });
  const inbox = matches.find(row => disconnectReference(me.id, provider, row) === disconnectRef);
  if (!inbox) throw new Error();
  const sending = "sendEnabled" in inbox && inbox.sendEnabled;
  const owner = await db.user.findUniqueOrThrow({ where: { id: me.id }, select: { preferredSenderEmail: true } });
  const preferred = owner.preferredSenderEmail?.toLowerCase() === inbox.email.toLowerCase();
  const route = await sendingRoute(db, me);
  return {
    heading: "Disconnect a personal mailbox",
    rows: [
      { label: "Mailbox", value: inbox.email },
      { label: "Connection", value: provider === "imap" ? "IMAP" : "Outlook" },
      { label: "Incoming mail", value: "Stop future filing through this connection. Keep already filed messages." },
      { label: "Sending", value: sending
        ? "Also remove mailbox sending. TSP may use a different sending address. Check Connections."
        : "This does not change your other sending methods." },
      ...(preferred ? [{ label: "Preferred address", value: "Check your saved sender in Connections after removing this mailbox." }] : []),
    ],
    bodyLabel: "What changes",
    body: "Remove this connection from TSP. Your mailbox and the messages at your provider remain. To use this inbox again, reconnect it in TSP.",
    state: { userId: me.id, provider, inbox, preferred, route },
    apply: async () => {
      const exact = { id: inbox.id, userId: me.id, email: inbox.email, agencyId: inbox.agencyId, updatedAt: inbox.updatedAt };
      const removed = provider === "outlook"
        ? await db.outlookConnection.deleteMany({ where: { ...exact, purpose: "filing", outreachMessages: { none: {} } } })
        : await db.imapConnection.deleteMany({ where: exact });
      if (removed.count !== 1) throw new Error();
      return { paths: [[me.agencyId ? "/agent/account/connections" : "/agent/settings/connections", "page"]] };
    },
  };
}

export async function stopSendingPlan(db: Db, me: McpIdentityRow, change: StopSending): Promise<AccountPlan> {
  permitted(me);
  const inboxes = await db.imapConnection.findMany({
    where: { userId: me.id, OR: [{ agencyId: null }, { agencyId: me.agencyId }], sendEnabled: true },
    select: { ...fields, sendEnabled: true },
  });
  const inbox = inboxes.find(row => syncReference(me.id, "imap", row) === change.syncRef);
  if (!inbox) throw new Error();
  const owner = await db.user.findUniqueOrThrow({ where: { id: me.id },
    select: { preferredSenderEmail: true, email: true } });
  const route = await sendingRoute(db, me);
  const preferred = owner.preferredSenderEmail?.toLowerCase() === inbox.email.toLowerCase();
  const reset = preferred ? "TSP will clear this sending choice and use your sign-in address to select a sender." :
    "Your saved sending choice stays unchanged.";
  const { disableMailboxSending } = await import("@/lib/integrations/imap/connections");
  return {
    heading: "Turn off sending from this inbox",
    rows: [
      { label: "Inbox", value: inbox.email },
      ...("via" in route && route.via === "domain" ? [{ label: "Verified domain",
        value: "A verified domain currently takes priority over mailbox sending on self-managed sales." }] : []),
      { label: "Receiving", value: "The inbox stays connected for incoming mail." },
      { label: "Sending", value: reset },
    ],
    bodyLabel: "What changes",
    body: "Only mailbox sending turns off. Verified domains can still send. TSP may use the shared address. No test email will be sent. Turn sending back on in Connections.",
    state: { inbox, owner, route },
    apply: async () => {
      await disableMailboxSending(me.id, inbox.id, db);
      return { paths: [[me.agencyId ? "/agent/account/connections" : "/agent/settings/connections", "page"]] };
    },
  };
}

export async function syncPlan(db: Db, me: McpIdentityRow, change: SyncInbox): Promise<AccountPlan> {
  const {connection,live,sent,readEmail,version} = await inspect(db,me,change);
  return {
    heading:"Check one connected inbox",
    state:version,
    rows:[
      {label:"Mailbox",value:connection.email},
      {label:"Connection",value:connection.provider==="outlook" ? "Microsoft Outlook" : "IMAP"},
      {label:"Check",value:sent ? "Recent messages including Sent items." : "Recent incoming messages."},
      {label:"Filing",value:"TSP can save matching mail and attachments on sales you can access. Uncertain matches can appear in Needs filing."},
      ...(readEmail ? [{label:"Email suggestions",value:"TSP may use AI to summarise incoming mail and suggest updates."}] : []),
      {label:"In chat",value:"Counts only. No messages, attachments or provider errors."},
      {label:"Result",value:live ? "Check once. No outgoing email." : "Testing only. No mailbox access or filing."},
    ],
    apply:async()=>({inboxCheck:{live,version}}),
  };
}

// Re-query the same restricted live-file scope at the point of filing.
// Matching a folder, a thread or an address never grants file access.
export async function checkFilingTargets(me: McpIdentityRow, scope: FilingControl["scope"], ids: string[]) {
  const mcp = getMcpDb();
  const fresh = await resolveMcpIdentity(mcp,me.id,me.sessionVersion);
  if (hashPayload(fresh.scope)!==hashPayload(scope)) throw new FilingAccessChanged();
  if (!ids.length) return;
  const unique = [...new Set(ids)];
  const allowed = await mcp.withScopeAndActor(fresh.scope,me.id,tx=>tx.propertyTransaction.count({
    where:{AND:[scopeTransactionWhere(fresh.scope),{id:{in:unique}}]},
  }));
  if (allowed!==unique.length) throw new FilingAccessChanged();
}

export async function finishSync(me: McpIdentityRow, change: SyncInbox, saved: Check, checkGrant: () => Promise<void>) {
  if (!saved.live) return {status:"held" as const};
  await checkGrant();
  const current = await inspect(prisma,me,change);
  if (!current.live || current.version !== saved.version) return {status:"blocked" as const};
  const {connection,scope,sent,readEmail} = current;
  const {id,userId,email,agencyId,provider} = connection;
  const control: FilingControl = {
    scope,
    async authorize(ids) {
      try {
        // Token refresh may update the provider row. Always check the same
        // person, address, purpose and tenant again after remote work.
        await checkGrant();
        permitted(me);
        if (!await isMcpEnabledForUser(userId) || !await isMcpDeliveryLive() ||
            readEmail !== (process.env.EMAIL_AI_READ_ENABLED==="true") || sent !== (process.env.SENT_ITEMS_ENABLED==="true")) throw new Error();
        const where = {id,userId,email,agencyId};
        const present = provider==="outlook"
          ? await prisma.outlookConnection.findFirst({where:{...where,purpose:"filing",needsReconnect:false},select:{id:true}})
          : await prisma.imapConnection.findFirst({where,select:{id:true}});
        if (!present) throw new Error();
        await checkFilingTargets(me,scope,ids);
      } catch { throw new FilingAccessChanged(); }
    },
  };
  const counts = await runCheckedSync(connection, sessionForIdentity(me), control);
  return {status:"checked" as const,...counts};
}
