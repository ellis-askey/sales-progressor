import "server-only";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { resolveNotificationPrefs, saveNotificationChoice } from "@/lib/agent/notification-prefs";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { canUseClientCare, settings } from "./client-care";
import { applyCareChange, changes } from "./client-care-changes";
import { feedbackPlan, finishFeedback } from "./mcp-help-feedback";
import { isMcpDeliveryLive, isMcpEnabledForUser } from "./mcp-controls";
import { businessPlan, businessSnapshot } from "./mcp-business-settings";
import { chaseExample } from "./mcp-chase-example";
import { readDesign, finishDesignTest } from "./mcp-email-design";
import { readClientAgencies, readBusinessSender, readOutgoing, readIntroductions, finishIntroduction, finishClient } from "./mcp-client-agencies";
import { clientInbox } from "./mcp-client-inbox";
import { readPartners } from "./mcp-partners";
import { invoiceLedger, invoiceSettings } from "./mcp-client-invoices";
import { checkClientBill, finishInvoiceIssue } from "./mcp-invoice-issue";
import { agencyBilling } from "./mcp-agency-billing";
import { syncPlan, finishSync, sendingRoute, stopSendingPlan, disconnectPlan } from "./mcp-mailbox-sync";
import { readUnfiledMail, unfiledMailPlan } from "./mcp-unfiled-mail";
import { requestPlan, readRequests } from "./mcp-task-requests";
import { personalTaskPlan, readPersonalTasks } from "./mcp-personal-tasks";
import { crmInterestList, crmInterestPlan, incomingConnections } from "./mcp-agency-requests";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { canTestSender, revokeVerifiedEmail, senderSelection, senderTestMessage, testVerifiedAddress,
  type SenderSelection } from "./verified-emails";
import { readSaleDrafts, saleDraftPlan } from "./mcp-sale-drafts";
import { welcomeCallPlan, welcomeCallSettings } from "./mcp-welcome-call";
import { hubPlan, hubPostcode, productUpdates } from "./mcp-hub-settings";
import { getWeatherForLocation } from "@/lib/weather/resolve";
import { getConversation, listMyConversations, markRead, sendMessage, startConversation, recordSuggestionFeedback,
  type SupportActor } from "./support/service";
import { consumeApprovalOnTx, hashPayload } from "@/lib/mcp/actions/persistence";
import { readTemplates, templatePlan } from "./mcp-email-templates";
import { finishSignatureTest, readSignature, signaturePlan } from "./mcp-signature";
import { readAutomatedWording } from "./mcp-automated-wording";
import { isClientOnboarding, isTemplateChange, type TemplateChange } from "@/lib/mcp/actions/account-requests";
import { ownSetup, ownConnections, writingStatus, resetStylePlan } from "./mcp-account-setup";
import { sessionForIdentity } from "@/lib/mcp/oauth/identity";
import type { TemplateVarValues } from "@/lib/email/templates/variables";
import { accountPermission, membershipKey, offeredOptions, PERSONAL, samePermissions, WRITE } from "@/lib/mcp/oauth/permissions";
import type { McpIdentityRow } from "@/lib/mcp/oauth/identity";
import type { AccountChange, AccountPlan, PersonalChange, SupportChange } from "@/lib/mcp/actions/account-requests";

type Tx = Prisma.TransactionClient;
export type Subject = { identity: McpIdentityRow; grantId?: string | null; permissions: string[] };

// Account operations have no sale to anchor them. Recheck the live connection,
// tenant, user and role inside the same transaction as the scoped operation.
// The assistant never supplies an organisation ID, user ID or database filter.
export async function account(db: Tx, subject: Subject, tool: string, write: boolean) {
  const { identity, grantId, permissions } = subject;
  const required = accountPermission(tool);
  if (!required || !grantId || !permissions.includes(required) || (write && !permissions.includes(WRITE))) throw new Error();
  if (write) {
    await db.$queryRaw`SELECT id FROM "McpOAuthGrant" WHERE id = ${grantId} AND "userId" = ${identity.id} FOR SHARE`;
    await db.$queryRaw`SELECT id FROM "User" WHERE id = ${identity.id} FOR UPDATE`;
  }
  const grant = await db.mcpOAuthGrant.findFirstOrThrow({
    where: { id: grantId, userId: identity.id, sessionVersion: identity.sessionVersion, status: "consumed", realm: "tsp", revokedAt: null },
    select: { scopes: true, accountBinding: true },
  });
  const me = await db.user.findFirstOrThrow({
    where: { id: identity.id, isDemo: false, sessionVersion: identity.sessionVersion, deactivatedAt: null, mcpEnabled: true },
    select: { id: true, role: true, agencyId: true, firmName: true, progressionBusinessId: true, progressionBusinessRole: true },
  });
  if (!grant.accountBinding || grant.accountBinding !== membershipKey(me) ||
      !offeredOptions(grant.scopes, me).includes(required) || !samePermissions(permissions, grant.scopes)) throw new Error();
  const org = me.agencyId
    ? await db.agency.findFirstOrThrow({ where: { id: me.agencyId, mcpEnabled: true }, select: { id: true, name: true } })
    : await db.progressionBusiness.findFirstOrThrow({ where: { id: me.progressionBusinessId!, mcpEnabled: true, isTsp: false },
        select: { id: true, name: true } });
  const actor: SupportActor = { userId: me.id, agencyId: me.agencyId, businessId: me.progressionBusinessId, isSuperadmin: false };
  return { me, org, actor, grantId, binding: grant.accountBinding };
}

async function personal(db: Tx, id: string) {
  const row = await db.user.findUniqueOrThrow({ where: { id },
    select: { image:true, name: true, jobTitle: true, phone: true, directMobile: true, agentPreferences: true, retentionEmailOptOut: true } });
  const { name, jobTitle, phone, directMobile } = row;
  const profilePhoto = { present: !!row.image,
    version: row.image ? hashPayload({ id, image:row.image }) : null,
    uploadInTsp: true, maxBytes: 5*1024*1024, formats: ["JPG","PNG","WebP"] };
  return { profile: { name, jobTitle, phone, directMobile }, profilePhoto, alerts: resolveNotificationPrefs(row),
    careWorkingDays: settings(row.agentPreferences).interval ?? 5 };
}

// The Sending addresses card belongs to the current person. The account
// domain and each individual inbox have distinct verification states.
function senderVersion(userId: string, row: SenderSelection) {
  return hashPayload({ userId, row });
}

async function senderPlan(db: Tx, me: { id: string; agencyId: string | null },
  change: import("@/lib/mcp/actions/account-requests").SenderAction): Promise<AccountPlan> {
  if (!me.agencyId && !progressionBusinessesEnabled()) throw new Error();
  const row = await db.userVerifiedEmail.findFirstOrThrow({
    where: { id: change.addressRef, userId: me.id, status: { not: "revoked" } }, select: senderSelection,
  });
  if (senderVersion(me.id, row) !== change.version || !safeActivityInput(row.email)) throw new Error();
  const address = { label: "Sending address", value: row.email };
  if (change.choice === "remove") {
    return {
      heading: "Remove a personal sending address",
      rows: [address, {label: "Effect", value: "Remove the entry and cancel any pending verification link or code."}],
      bodyLabel: "What stays connected",
      body: "Your login, inbox and any verified company domain stay in place. Check your sending options again after removal.",
      state: row,
      apply: async () => {
        if (!await revokeVerifiedEmail(me.id, row.id, db)) throw new Error();
        return { paths: [[me.agencyId ? "/agent/account/connections" : "/agent/settings/connections", "page"]] };
      },
    };
  }
  if (!canTestSender(row)) throw new Error();
  const { name } = await db.user.findUniqueOrThrow({ where: {id:me.id}, select: {name:true} });
  if (name && !safeActivityInput(name)) throw new Error();
  const mail = senderTestMessage(name, row.email);
  const live = process.env.VERCEL_ENV === "production" && await isMcpDeliveryLive();
  const state = { row, mail, live };
  return {
    heading: "Test your sending address",
    rows: [{label:"From", value:mail.from}, {label:"To",value:mail.to}, {label:"Subject",value:mail.subject},
      {label:"Delivery",value:live ? "Send one test to your own address." : "Test held. No email will be sent."}],
    bodyLabel: "Test message", body: mail.text, state,
    apply: async () => ({ senderTest: { version: hashPayload(state), live, name } }),
  };
}

// No provider identifiers, DNS records, links, codes or mailbox secrets.
async function sendingAddresses(db: Tx, me: { id: string; agencyId: string | null }, offset = 0) {
  if (!me.agencyId && !progressionBusinessesEnabled()) throw new Error();
  const { email } = await db.user.findUniqueOrThrow({ where: { id: me.id }, select: { email: true } });
  const domain = email?.split("@")[1]?.toLowerCase();
  const verified = me.agencyId && domain ? await db.verifiedDomain.findFirst({
    where: { agencyId: me.agencyId, domain, status: "verified" }, select: { id: true },
  }) : null;
  const rows = await db.userVerifiedEmail.findMany({
    where: { userId: me.id, status: { not: "revoked" } },
    select: senderSelection,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip: offset, take: 26,
  });
  return { sendingAddresses: {
    personalSending: await sendingRoute(db, me),
    workAddress: email, agencyDomainVerified: !!verified,
    addresses: rows.slice(0, 25).map(r => ({ addressRef: r.id, version: senderVersion(me.id, r),
      canTest: canTestSender(r), address: r.email, status: r.status, domainStatus: r.verifiedDomain?.status ?? null })),
    nextOffset: rows.length > 25 ? offset + 25 : null, setupInTsp: true,
  } };
}

// The settings screens separate the user's email and phone switches from
// automatic mail to clients. Never read device endpoints, keys or user agents.
export async function readAlertStatus(subject: Subject, ctx: import("./mcp-reviewed-sale").SaleClient, offset = 0) {
  const { mcp, actor, scope } = ctx;
  const id = actor.userId;
  if (id !== subject.identity.id || subject.grantId !== actor.grantId ||
      !Number.isSafeInteger(offset) || offset < 0 || offset > 1_000_000 || !await isMcpEnabledForUser(id)) throw new Error();
  const { mcpActivityScope } = await import("./mcp-bell");
  const { live, files } = await mcpActivityScope(mcp, scope, id);
  const agency = !!live.agencyId && !live.progressionBusinessId;
  const allowed = async (db: Tx) => {
    const { me } = await account(db, subject, "get_personal_settings", false);
    if (me.role !== live.role || me.agencyId !== live.agencyId || me.progressionBusinessId !== live.progressionBusinessId ||
        (agency ? !["director", "negotiator"].includes(me.role) :
          me.role !== "sales_progressor" || !me.progressionBusinessId || !progressionBusinessesEnabled())) throw new Error();
  };
  const personalStatus = await prisma.$transaction(async db => {
    await allowed(db);
    const row = await db.user.findUniqueOrThrow({ where: { id },
      select: { agentPreferences: true, retentionEmailOptOut: true } });
    const { push: { saleRelisted, ...phone }, ...email } = resolveNotificationPrefs(row);
    void saleRelisted; // No corresponding user choice on either settings screen.
    const devices = await db.agentPushSubscription.aggregate({
      where: { userId: id }, _count: { _all: true }, _max: { lastUsedAt: true },
    });
    return { email, phone, registrations: devices._count._all,
      lastPushAcceptedAt: devices._max.lastUsedAt?.toISOString() ?? null };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });

  // Even a negotiator allowed to open other people's files sees only owned
  // or assigned, self-managed files in Account > Notifications.
  const filter: Prisma.PropertyTransactionWhereInput = {
    ...files, isDemo: false, status: { in: ["active", "on_hold"] }, clientEmailsPaused: true,
    ...(agency && { serviceType: "self_managed" }),
    ...(live.role === "negotiator" && { OR: [{ assignedUserId: id }, { agentUserId: id }] }),
  };
  const paused = await mcp.withScopeAndActor(scope, id, db => db.propertyTransaction.findMany({
    where: filter, orderBy: [{ propertyAddress: "asc" }, { id: "asc" }], skip: offset, take: 26,
    select: { id: true, propertyAddress: true, pausedAt: true },
  }));
  const check = await mcpActivityScope(mcp, scope, id);
  const visible = await mcp.withScopeAndActor(scope, id, db => db.propertyTransaction.count({
    where: { AND: [filter, check.files], id: { in: paused.map(t => t.id) } },
  }));
  if (visible !== paused.length || !await isMcpEnabledForUser(id)) throw new Error();
  await allowed(prisma);
  return { ...personalStatus,
    pausedFiles: paused.slice(0, 25).map(t => ({ saleRef: t.id, address: t.propertyAddress, pausedAt: t.pausedAt?.toISOString() ?? null })),
    nextOffset: paused.length > 25 ? offset + 25 : null,
    page: agency ? "/agent/account/notifications" : "/agent/settings/notifications",
  };
}

export async function readFileSignatures(subject: Subject, ctx: import("./mcp-reviewed-sale").SaleClient, ref: string) {
  if (subject.identity.id !== ctx.actor.userId || subject.grantId !== ctx.actor.grantId ||
      !await isMcpEnabledForUser(subject.identity.id)) throw new Error();
  return prisma.$transaction(async db => {
    await account(db, subject, "get_personal_settings", false);
    const { fileSignatures } = await import("./mcp-signature");
    return fileSignatures(db, ctx, ref);
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export type AccountRead = {
  conversationRef?: string;
  section?: "alertStatus" | "emailDesign" | "chaseExample" | "pendingInvitations" | "automatedWording" | "signature" | "clientSignature" | "clientInbox" | "setup" | "mailboxStatus" | "writingStyle" | "welcomeCall" | "weather" | "productUpdates" | "emailTemplates" | "clients" | "incomingRequests" | "outgoingRequests" | "partners" | "sender" | "sendingAddresses" | "crm" | "connections" | "invoices" | "invoiceSettings" | "agencyBilling" | "personalTasks" | "taskRequests" | "unfiledMail";
  milestoneCode?: string;
  wording?: import("@/lib/mcp/actions/account-requests").WordingTarget;
  taskRef?: string;
  solicitorRef?: string;
  brokerRef?: string;
  clientRef?: string;
  draftRef?: string;
  earlier?: boolean;
  templateRef?: string;
  saleRef?: string;
  offset?: number;
  query?: string;
};

export async function readAccount(subject: Subject, tool: "get_sale_drafts" | "get_personal_settings" | "get_business_settings" | "get_support",
  options: AccountRead = {}, values?: TemplateVarValues): Promise<Record<string, unknown>> {
  if (options.section === "alertStatus") throw new Error(); // Only the file-scoped handler can read this section.
  if (options.section !== "chaseExample" && options.milestoneCode !== undefined) throw new Error();
  if (options.section !== "automatedWording" && options.wording) throw new Error();
  if (options.section !== "emailTemplates" && (options.templateRef || options.saleRef || values)) throw new Error();
  if (options.section !== "partners" && (options.solicitorRef || options.brokerRef)) throw new Error();
  if (options.section !== "emailDesign" && options.section !== "clients" && options.section !== "sender" && options.section !== "clientSignature" && options.section !== "invoices" && options.section !== "clientInbox" && options.clientRef) throw new Error();
  if ((options.draftRef || options.earlier!==undefined) && tool !== "get_sale_drafts") throw new Error();
  if (options.taskRef && options.section !== "personalTasks" && options.section !== "taskRequests") throw new Error();
  if (tool !== "get_sale_drafts" && options.section !== "personalTasks" && options.section !== "taskRequests" && options.section !== "emailTemplates" && options.section !== "clients" && options.section !== "partners" &&
      (options.query !== undefined || (options.section !== "pendingInvitations" && options.section !== "sendingAddresses" && options.section !== "invoices" && options.section !== "outgoingRequests" && options.section !== "incomingRequests" && options.offset !== undefined))) throw new Error();
  if (!await isMcpEnabledForUser(subject.identity.id)) throw new Error();
  if (options.section === "mailboxStatus") {
    if (tool !== "get_personal_settings" || options.conversationRef) throw new Error();
    const permitted = async () => {
      const { me } = await account(prisma, subject, tool, false);
      if (me.progressionBusinessId && !progressionBusinessesEnabled()) throw new Error();
    };
    await permitted();
    const result = await ownConnections(subject.identity);
    await permitted();
    if (!await isMcpEnabledForUser(subject.identity.id)) throw new Error();
    return result;
  }
  if (options.section === "weather") {
    if (tool !== "get_personal_settings") throw new Error();
    // Do not hold a transaction open across a provider request. Recheck
    // the consent and location before returning a potentially slow forecast.
    const location = () => prisma.$transaction(async db => {
      const { me } = await account(db, subject, tool, false);
      return hubPostcode(db, me.id);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    const postcode = await location();
    const forecast = await getWeatherForLocation(postcode);
    if (postcode !== await location() || !await isMcpEnabledForUser(subject.identity.id)) throw new Error();
    return { weather: { postcode, forecast } };
  }
  return prisma.$transaction(async db => {
    const { me, actor } = await account(db, subject, tool, false);
    if (tool === "get_sale_drafts") return readSaleDrafts(db, me, options);
    const { section, conversationRef } = options;
    if (section === "emailDesign") {
      if (tool !== "get_business_settings" || conversationRef) throw new Error();
      return readDesign(db,me,options.clientRef);
    }
    if (section === "chaseExample") {
      if (tool !== "get_business_settings" || conversationRef || !options.milestoneCode) throw new Error();
      return chaseExample(db,me,options.milestoneCode);
    }
    if (section === "automatedWording") {
      if (conversationRef || tool !== "get_business_settings") throw new Error();
      return readAutomatedWording(db, me, options.wording);
    }
    if (section === "signature" || section === "clientSignature") {
      if (conversationRef || (section === "signature" ? tool !== "get_personal_settings" || !!options.clientRef
        : tool !== "get_business_settings" || !options.clientRef)) throw new Error();
      return readSignature(db, me, options.clientRef);
    }
    if (section === "setup" || section === "writingStyle") {
      if (tool !== "get_personal_settings" || conversationRef || (me.progressionBusinessId && !progressionBusinessesEnabled())) throw new Error();
      return section === "setup" ? ownSetup(db, subject.identity) : writingStatus(db, me.id);
    }
    if (section === "unfiledMail") {
      if (tool !== "get_personal_settings" || conversationRef) throw new Error();
      return readUnfiledMail(db, subject.identity);
    }
    if (section === "taskRequests") {
      if (tool !== "get_personal_settings" || conversationRef) throw new Error();
      return readRequests(db, subject.identity, options);
    }
    if (section === "personalTasks") {
      if (tool !== "get_personal_settings") throw new Error();
      return readPersonalTasks(db, me, options);
    }
    if (section === "crm") {
      if (tool !== "get_support" || conversationRef) throw new Error();
      return crmInterestList(db, me);
    }
    if (section === "agencyBilling") {
      if (tool !== "get_business_settings" || conversationRef) throw new Error();
      return agencyBilling(db, me);
    }
    if (section === "pendingInvitations") {
      if (tool !== "get_business_settings" || conversationRef || me.role !== "director" || !me.agencyId ||
          me.progressionBusinessId || (options.offset ?? 0) > 1_000_000) throw new Error();
      const { pendingTeamInvitations } = await import("./mcp-business-settings");
      return pendingTeamInvitations(db, me.agencyId, options.offset);
    }
    if (section === "invoiceSettings") {
      if (tool !== "get_business_settings" || conversationRef) throw new Error();
      return invoiceSettings(db, me);
    }
    if (section === "invoices") {
      if (tool !== "get_business_settings" || conversationRef || (options.clientRef && options.offset !== undefined)) throw new Error();
      if (options.clientRef) return checkClientBill(db, me, options.clientRef);
      return invoiceLedger(db, me, options.offset);
    }
    if (section === "connections") {
      if (tool !== "get_business_settings") throw new Error();
      return incomingConnections(db, me);
    }
    if (section === "sendingAddresses") {
      if (tool !== "get_personal_settings") throw new Error();
      return sendingAddresses(db, me, options.offset);
    }
    if (section === "clientInbox") {
      if (tool !== "get_business_settings" || !options.clientRef || conversationRef) throw new Error();
      await account(db, subject, "get_personal_settings", false);
      return clientInbox(db, me, options.clientRef);
    }
    if (section === "sender") {
      if (tool !== "get_business_settings") throw new Error();
      return readBusinessSender(db, me, options.clientRef);
    }
    if (section === "partners") {
      if (tool !== "get_business_settings") throw new Error();
      return readPartners(db, me, options);
    }
    if (section === "incomingRequests") {
      if (tool !== "get_business_settings" || conversationRef) throw new Error();
      return readIntroductions(db, me, options.offset);
    }
    if (section === "outgoingRequests") {
      if (tool !== "get_business_settings") throw new Error();
      return readOutgoing(db, me, options.offset);
    }
    if (section === "clients") {
      if (tool !== "get_business_settings") throw new Error();
      return readClientAgencies(db, me, options);
    }
    if (section === "emailTemplates") {
      if (tool === "get_support" || (!!options.saleRef !== !!values)) throw new Error();
      return readTemplates(db, sessionForIdentity(subject.identity),
        tool === "get_personal_settings" ? "personal" : "company", options, values);
    }
    if (section === "productUpdates") {
      if (tool !== "get_personal_settings") throw new Error();
      return { productUpdates: (await productUpdates(db, me.id, !!me.progressionBusinessId)).view };
    }
    if (section === "welcomeCall") {
      if (tool === "get_support") throw new Error();
      return welcomeCallSettings(db, me, tool === "get_personal_settings" ? "personal" : "agency");
    }
    if (tool === "get_personal_settings") {
      const { alerts, ...profile } = await personal(db, me.id);
      if (me.progressionBusinessId && !progressionBusinessesEnabled()) return profile;
      // The relisted-sale notification is not a switch on either settings page.
      const { saleRelisted: hidden, ...push } = alerts.push;
      void hidden;
      return { ...profile, alerts: { ...alerts, push } };
    }
    if (tool === "get_business_settings") return businessSnapshot(db, me);
    if (!conversationRef) {
      const conversations = await listMyConversations(actor, db);
      return { conversations: conversations.map(({ id, subject, status, kind, lastMessageAt, unreadCount }) =>
        ({ conversationRef: id, subject, status, kind, lastMessageAt, unreadCount })) };
    }
    const thread = await getConversation(actor, conversationRef, db);
    if (!thread) throw new Error();
    return { conversationRef, subject: thread.subject, status: thread.status, kind: thread.kind,
      unreadCount: thread.unreadCount, messages: thread.messages.map(({ senderKind, createdAt, body, attachments }) =>
        ({ senderKind, createdAt, body, attachmentCount: attachments?.length ?? 0,
          attachments: (attachments ?? []).map(({ id, fileName, sizeBytes, mimeType }) =>
            ({ attachmentRef: id, fileName, sizeBytes, mimeType })) })) };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

async function personalPlan(db: Tx, id: string, role: string, change: Exclude<PersonalChange, TemplateChange | { operation: "signature" | "welcomeCall" | "personalTask" | "taskRequest" | "unfiledMail" | "syncInbox" | "disconnectInbox" | "stopSending" | "personalSender" }>): Promise<AccountPlan> {
  if (change.operation === "weatherPostcode" || change.operation === "markUpdatesSeen" || change.operation === "markBellRead") {
    return hubPlan(db, id, role === "sales_progressor", change);
  }
  const state = await personal(db, id);
  if (change.operation === "careFrequency") {
    if (!canUseClientCare(role) || change.workingDays === state.careWorkingDays) throw new Error();
    const input = changes.parse({ prior: state.careWorkingDays, interval: change.workingDays });
    if (!("interval" in input)) throw new Error();
    return { heading: "Change your Client Care reminder frequency", state: state.careWorkingDays,
      rows: [{ label: "Current working days", value: String(input.prior) },
        { label: "New working days", value: String(input.interval) },
        { label: "Applies to", value: "Your default only. Individual buyer and seller arrangements stay in place." }],
      apply: async () => {
        // The default arm needs no file. Pass an empty file set even if a future
        // change unexpectedly reaches the branch for an individual sale.
        await applyCareChange(db, { id: { in: [] } }, id, input);
        return { paths: [["/agent/focus"], ["/agent/hub"]] };
      } };
  }
  if (change.operation === "removeProfilePhoto") {
    const version = state.profilePhoto.version;
    if (!version || change.version !== version) throw new Error();
    return {
      heading: "Remove your profile photo", state:{ version },
      rows:[{ label:"Account", value:state.profile.name || "Your signed-in account" }],
      bodyLabel:"Effect",
      body:"Use the default avatar wherever TSP shows your profile photo. This clears the profile picture but leaves the stored file in place.",
      apply:async()=>{
        const row=await db.user.findUniqueOrThrow({ where:{ id }, select:{ image:true } });
        if (!row.image || hashPayload({id,image:row.image})!==version) throw new Error();
        const saved=await db.user.updateMany({ where:{ id, image:row.image }, data:{image:null} });
        if (saved.count!==1) throw new Error();
        return {paths:[["/agent","layout"]]};
      },
    };
  }
  if (role === "sales_progressor" && !progressionBusinessesEnabled() && change.operation !== "profile") throw new Error();
  if (change.operation === "resetWritingStyle") return resetStylePlan(db, id, role === "sales_progressor");
  if (change.operation === "emailAlert" || change.operation === "phoneAlert") {
    const labels = {
      morningDigest: "Morning digest", weeklyBrief: "Weekly brief", clientConfirmationEmails: "Client confirmations",
      chainEmails: "Chain updates", appointmentReminders: "Appointment reminders", clientConfirmation: "Client confirmations",
      clientChaseNote: "Client replies on Respond page", chaseEscalation: "Chase escalations",
      fileAssigned: "Files assigned to me", exchangeApproaching: "Exchange approaching",
      mortgageOfferExpiring: "Mortgage offer expiring", chainEvent: "Chain updates",
    };
    const email = change.operation === "emailAlert";
    const current = email ? state.alerts[change.key] : state.alerts.push[change.key];
    if (current === change.enabled) throw new Error();
    return { heading: email ? "Change your email alert" : "Change your phone alert",
      state: { operation: change.operation, key: change.key, current },
      rows: [{ label: "Alert", value: labels[change.key] },
        { label: "Current", value: current ? "On" : "Off" },
        { label: "Proposed", value: change.enabled ? "On" : "Off" },
        { label: "Effect", value: email ? "Only this email choice changes. Your phone alerts stay the same."
          : "Only this phone choice changes. Your email alerts stay the same. Enable your device separately in TSP." }],
      apply: async () => {
        await saveNotificationChoice(db, id, email
          ? { channel: "email", key: change.key, enabled: change.enabled }
          : { channel: "push", key: change.key, enabled: change.enabled });
        return { paths: [[role === "sales_progressor" ? "/agent/settings/notifications" : "/agent/account/notifications"]] };
      } };
  }
  if (change.operation === "retentionEmails") {
    if (change.enabled === state.alerts.retentionEmails) throw new Error();
    return { heading: "Change retention emails", state: state.alerts.retentionEmails,
      rows: [{ label: "Post-exchange follow-ups", value: change.enabled ? "Turn on" : "Turn off" }],
      apply: async () => {
        await db.user.update({ where: { id }, data: { retentionEmailOptOut: !change.enabled } });
        return { paths: [["/agent", "layout"]] };
      } };
  }
  const { field, value } = change;
  if (field === "name" && value.length < 2) throw new Error();
  const labels = { name: "Name", phone: "Phone", directMobile: "Direct mobile", jobTitle: "Job title" };
  const current = state.profile[field];
  if ((current ?? "") === value) throw new Error();
  return { heading: "Change your profile", state: state.profile,
    rows: [{ label: "Field", value: labels[field] }, { label: "Current", value: current || "Empty" },
      { label: "Proposed", value: value || "Remove this value" }],
    apply: async () => {
      await db.user.update({ where: { id }, data: { [field]: value || null } });
      return { paths: [["/agent", "layout"]] };
    } };
}

async function supportPlan(db: Tx, actor: SupportActor, change: Extract<SupportChange, { operation: "start" | "reply" | "markRead" }>): Promise<AccountPlan> {
  const audience = { label: "Shared with", value: "Your organisation and TSP support" };
  if (change.operation === "start") {
    return {
      heading: "Start a support conversation", state: { actor }, body: change.body,
      rows: [audience, { label: "Subject", value: change.subject }, { label: "Type", value: change.kind }],
      apply: async ref => {
        const thread = await startConversation(actor, { ...change, clientMsgId: ref }, db);
        return { conversationRef: thread.id, messageId: thread.messages[0].id };
      },
    };
  }
  const thread = await getConversation(actor, change.conversationRef, db);
  if (!thread) throw new Error();
  const reply = change.operation === "reply";
  if (!reply && !thread.unreadCount) throw new Error();
  const latest = thread.messages.at(-1);
  return {
    heading: reply ? "Send a support reply" : "Mark support conversation read for your team",
    state: { id: thread.id, subject: thread.subject, latest: latest?.id, status: thread.status, unread: thread.unreadCount },
    rows: [audience, { label: "Conversation", value: thread.subject || "Support" },
      { label: "Latest message", value: latest?.body || "Attachment" },
      { label: "Effect", value: !reply ? "Clear the shared unread count" :
        thread.status === "resolved" ? "Reopen and send to TSP" : "Send to TSP" }],
    body: reply ? change.body : undefined,
    apply: async ref => {
      if (!reply) {
        await markRead(actor, thread.id, db, latest?.id ?? null);
        return { conversationRef: thread.id };
      }
      const message = await sendMessage(actor, { conversationId: thread.id, body: change.body, clientMsgId: ref }, db);
      return { conversationRef: thread.id, messageId: message.id };
    },
  };
}

async function afterSupport(subject: Subject, actor: SupportActor, change: SupportChange, conversationRef: string, messageId: string) {
  if (change.operation === "markRead" || change.operation === "requestCrm") return;
  if (change.operation === "start") {
    await import("@/lib/help/enquiries").then(h =>
      h.recordEnquiry(actor.userId, null, change.subject, change.body)).catch(() => {});
    if (change.kind === "suggestion") await recordSuggestionFeedback(actor, conversationRef, {
      body: change.body, userEmail: subject.identity.email, userRole: subject.identity.role,
    }).catch(() => {});
  }
  await import("./support/drafts").then(s => s.invalidateSupportDraft(conversationRef, "new_customer_message")).catch(() => {});
  if (process.env.VERCEL_ENV === "production" && await isMcpDeliveryLive()) {
    const push = await import("./support/push");
    const sender = await push.createLiveWebPushSender();
    if (sender) await push.sendSupportPushForMessage(messageId, sender);
  }
}

export async function reviewAccountChange(subject: Subject, request: AccountChange, ref?: string) {
  if (!await isMcpEnabledForUser(subject.identity.id)) throw new Error();
  const result = await prisma.$transaction(async db => {
    const { me, org, actor, grantId, binding } = await account(db, subject, request.action, true);
    const plan = request.action === "change_sale_draft" ? await saleDraftPlan(db, me, request.change)
      : request.action === "manage_support" ? request.change.operation === "requestCrm"
        ? await crmInterestPlan(db, me, request.change)
        : request.change.operation === "rateGuide" || request.change.operation === "reportProblem" || request.change.operation === "suggestChange"
          ? await feedbackPlan(db, subject.identity, request.change) : await supportPlan(db, actor, request.change)
      : request.change.operation === "syncInbox" ? await syncPlan(db, subject.identity, request.change)
      : request.change.operation === "personalSender" ? await senderPlan(db, me, request.change)
      : request.change.operation === "disconnectInbox" ? await disconnectPlan(db, subject.identity, request.change)
      : request.change.operation === "stopSending" ? await stopSendingPlan(db, subject.identity, request.change)
      : request.change.operation === "unfiledMail" ? await unfiledMailPlan(db, subject.identity, request.change)
      : request.change.operation === "taskRequest" ? await requestPlan(db, subject.identity, request.change.handover, grantId)
      : request.change.operation === "personalTask" ? await personalTaskPlan(db, me, request.change, grantId)
      : request.change.operation === "signature" || request.change.operation === "clientSignature"
        ? await signaturePlan(db, me, request.change)
      : isTemplateChange(request.change)
        ? await templatePlan(db, sessionForIdentity(subject.identity),
          request.action === "change_personal_settings" ? "personal" : "company", request.change, subject.permissions.includes(PERSONAL))
      : request.change.operation === "welcomeCall"
        ? await welcomeCallPlan(db, me, request.action === "change_personal_settings" ? "personal" : "agency", request.change)
        : request.action === "change_personal_settings" ? await personalPlan(db, me.id, me.role, request.change)
        : await businessPlan(db, me, request.change);
    const display = {
      heading: plan.heading, kind: "account" as const, propertyAddress: org.name, rows: plan.rows,
      ...(request.action === "change_business_settings" && (request.change.operation === "progressionMember" || request.change.operation === "agencyMember" || request.change.operation === "cancelTeamInvitation" || request.change.operation === "teamInvitation")
        ? { agencyMemberReview:{change:request.change,snapshot:hashPayload(plan.state)} } : {}),
      ...(request.action === "change_business_settings" && (request.change.operation === "invoicePayment" || request.change.operation === "invoiceOption" || request.change.operation === "removeInvoiceLogo" || request.change.operation === "sendClientInvoice")
        ? { invoiceReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(request.action === "change_business_settings" && request.change.operation === "emailDesign"
        ? {designReview:{change:request.change,snapshot:hashPayload(plan.state)}} : {}),
      ...(request.action === "change_business_settings" && request.change.operation === "connectionResponse"
        ? { connectionReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(request.action === "manage_support" && (request.change.operation === "rateGuide" ||
          request.change.operation === "reportProblem" || request.change.operation === "suggestChange")
        ? { feedbackReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(request.action === "manage_support" && request.change.operation === "requestCrm"
        ? { crmReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(request.action === "change_personal_settings" && request.change.operation === "resetWritingStyle"
        ? { writingStyleReview: { snapshot: hashPayload(plan.state) } } : {}),
      ...(request.action === "change_personal_settings" && request.change.operation === "removeProfilePhoto"
        ? { photoReview: { version:request.change.version } } : {}),
      ...(request.action === "change_personal_settings" && (request.change.operation === "unfiledMail" || request.change.operation === "syncInbox" || request.change.operation === "disconnectInbox" || request.change.operation === "stopSending" || request.change.operation === "personalSender")
        ? { mailReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(request.action === "change_personal_settings" && request.change.operation === "taskRequest"
        ? { requestReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(request.action === "change_personal_settings" && request.change.operation === "personalTask"
        ? { taskReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(request.action === "change_sale_draft"
        ? { draftReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(request.action === "change_business_settings" && (request.change.operation === "portal" || request.change.operation === "invitationMode")
        ? { portalReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(request.action === "change_business_settings" && request.change.operation === "partner"
        ? { partnerReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(request.change.operation === "automatedWording"
        ? { wordingReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(request.change.operation === "signature" || request.change.operation === "clientSignature"
        ? { signatureReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(request.action === "change_business_settings" && request.change.operation !== "clientSignature" && (isClientOnboarding(request.change) || "clientRef" in request.change)
        ? { clientReview: { change: request.change, snapshot: hashPayload(plan.state) } } : {}),
      ...(plan.body ? { body: plan.body, bodyLabel: plan.bodyLabel ?? "Message to support" } : {}),
    };
    const expected = {
      action: request.action, agencyId: org.id, saleId: "account:" + request.action,
      payloadHash: hashPayload({ request, display }), stateVersion: hashPayload({ state: plan.state, binding, userId: me.id }),
    };
    if (!ref) return { binding: expected, display };
    const used = await consumeApprovalOnTx(db, {
      ref, actorUserId: me.id, expected, executingGrantId: grantId, idempotencyKey: "account:" + ref,
    }, () => plan.apply(ref));
    if ("replay" in used) throw new Error();
    return { actor, saved: used.result };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  if (!result.saved) return { binding: result.binding, display: result.display };
  if (request.action === "change_business_settings" && request.change.operation === "progressionMember" && result.saved.progressionTeam) {
    for (const [path, type] of result.saved.paths ?? []) {
      try { revalidatePath(path, type); } catch { /* Isolated tests do not have Next. */ }
    }
    const { finishProgressionTeam } = await import("./mcp-progression-team");
    const progressionTeam = await finishProgressionTeam(result.saved.progressionTeam, request.change.choice.kind,
      async db => (await account(db, subject, request.action, true)).me)
      .catch(() => ({ membership: "checkTeam", setupEmail: "unconfirmed", billing: "checkBilling" }));
    return { executed: true as const, progressionTeam };
  }
  if (result.saved.removedLogo) {
    const {path,live} = result.saved.removedLogo;
    let logoCleanup: "held" | "requested" | "unconfirmed" = "held";
    if (live && process.env.VERCEL_ENV === "production") {
      try {
        const { isMcpDeliveryLive } = await import("./mcp-controls");
        if (await isMcpDeliveryLive()) {
          const { deleteAgencyLogo } = await import("@/lib/supabase-storage");
          await deleteAgencyLogo(path);
          logoCleanup = "requested";
        }
      } catch { logoCleanup = "unconfirmed"; }
    }
    return {executed:true as const,logoCleanup};
  }
  if (request.action === "change_business_settings" && request.change.operation === "teamInvitation" && result.saved.teamMail) {
    const { finishTeamInvitation } = await import("./mcp-business-settings");
    const teamDelivery = await finishTeamInvitation(result.saved.teamMail, request.change.role,
      async db => (await account(db, subject, request.action, true)).me).catch(() => "unconfirmed" as const);
    return { executed: true as const, teamDelivery };
  }
  if (request.action === "change_personal_settings" && request.change.operation === "personalSender" && result.saved.senderTest) {
    const expected = result.saved.senderTest;
    const change = request.change;
    if (!expected.live) return { executed:true as const, senderDelivery:"held" as const };
    const senderDelivery = await testVerifiedAddress(subject.identity.id, change.addressRef, expected.name, async row => {
      if (change.choice !== "test" || !await isMcpEnabledForUser(subject.identity.id) ||
          senderVersion(subject.identity.id, row) !== change.version) return false;
      return prisma.$transaction(async db => {
        const {me} = await account(db, subject, request.action, true);
        const plan = await senderPlan(db, me, change);
        return hashPayload(plan.state) === expected.version;
      });
    }).catch(() => "unconfirmed" as const);
    return { executed:true as const, senderDelivery };
  }
  if (request.action === "change_personal_settings" && request.change.operation === "syncInbox" && result.saved.inboxCheck) {
    const mailboxSync = await finishSync(subject.identity,request.change,result.saved.inboxCheck,async()=>{
      if (!subject.permissions.includes(WRITE) || !await isMcpEnabledForUser(subject.identity.id)) throw new Error();
      await account(prisma,subject,"change_personal_settings",false);
    }).catch(()=>({status:"unconfirmed" as const}));
    return { executed:true as const, mailboxSync };
  }
  if (request.action==="change_sale_draft" && request.change.operation==="propertyInformation" && result.saved.draftLookup) {
    const { live,snapshot }=result.saved.draftLookup;
    if (!live) return {executed:true as const,lookup:"held" as const};
    const change=request.change;
    async function checkedPlace() {
      if (!await isMcpEnabledForUser(subject.identity.id)) throw new Error();
      return prisma.$transaction(async db=>{
        const {me}=await account(db,subject,"change_sale_draft",true);
        const plan=await saleDraftPlan(db,me,change);
        if (hashPayload(plan.state)!==snapshot) throw new Error();
        return (plan.state as {place:{building:string;postcode:string}}).place;
      },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    }
    try {
      const { draftInformation }=await import("./mcp-property-information");
      const property=await draftInformation(await checkedPlace());
      await checkedPlace();
      return {executed:true as const,lookup:"checked" as const,property};
    } catch {
      return {executed:true as const,lookup:"unconfirmed" as const};
    }
  }
  if (request.action === "change_business_settings" && request.change.operation === "sendClientInvoice" && result.saved.invoiceIssue) {
    const invoiceDelivery = await finishInvoiceIssue(request.change, subject.identity.id, result.saved.invoiceIssue, async db => {
      if (!await isMcpEnabledForUser(subject.identity.id)) throw new Error();
      return (await account(db, subject, request.action, true)).me;
    }).catch(() => "unconfirmed" as const);
    if (invoiceDelivery === "provider_accepted") {
      try {
        revalidatePath("/agent/settings/invoices");
        revalidatePath("/agent/clients/" + request.change.clientAgencyId);
      } catch { /* Standalone connector outside Next. */ }
    }
    return { executed: true as const, invoiceDelivery };
  }
  const { paths, conversationRef, messageId, templateRef, draft, personalTask } = result.saved;
  for (const [path, type] of paths ?? []) {
    try { revalidatePath(path, type); } catch { /* Outside Next in the isolated acceptance runner. */ }
  }
  if ((request.action === "change_business_settings" || request.action === "change_personal_settings") &&
      (request.change.operation === "signature" || request.change.operation === "clientSignature") && result.saved.signatureTest) {
    const signatureDelivery = await finishSignatureTest(request.change, result.saved.signatureTest, async () => {
      if (!await isMcpEnabledForUser(subject.identity.id)) throw new Error();
      return (await account(prisma, subject, request.action, false)).me;
    }).catch(() => "unconfirmed" as const);
    return { executed: true as const, signatureDelivery };
  }
  if (request.action==="change_business_settings" && request.change.operation==="emailDesign" && result.saved.designTest) {
    const designDelivery=await finishDesignTest(request.change,result.saved.designTest,async()=>{
      if (!subject.permissions.includes(WRITE) || !await isMcpEnabledForUser(subject.identity.id)) throw new Error();
      return (await account(prisma,subject,"change_business_settings",false)).me;
    }).catch(()=>"unconfirmed" as const);
    return {executed:true as const,designDelivery};
  }
  if (request.action === "change_business_settings" && request.change.operation === "networkResponse" && result.saved.networkReply) {
    await finishIntroduction(result.saved.networkReply, async () => {
      if (!await isMcpEnabledForUser(subject.identity.id)) throw new Error();
      return (await account(prisma, subject, "change_business_settings", false)).me;
    }).catch(() => {});
    return { executed: true as const, decision: request.change.decision };
  }
  if (request.action === "change_business_settings" && request.change.operation === "addClient" && result.saved.newClient) {
    const invitation = await finishClient(result.saved.newClient, request.change, async () => {
      if (!await isMcpEnabledForUser(subject.identity.id)) throw new Error();
      return (await account(prisma, subject, "change_business_settings", false)).me;
    }).catch(() => "unconfirmed" as const);
    return { executed: true as const, clientRef: result.saved.newClient.agencyId, invitation };
  }
  if (request.action === "manage_support" && result.saved.report) {
    await finishFeedback(result.saved.report, async () => {
      if (!await isMcpEnabledForUser(subject.identity.id)) throw new Error();
      await account(prisma, subject, "manage_support", false);
      return subject.identity;
    }).catch(() => {});
    return { executed: true as const, reportSaved: true as const };
  }
  if (request.action === "manage_support" && conversationRef && messageId) {
    await afterSupport(subject, result.actor, request.change, conversationRef, messageId).catch(() => {});
  }
  return { executed: true as const, ...(draft ? { draft } : {}), ...(personalTask ? { personalTask } : {}), ...(conversationRef ? { conversationRef } : {}), ...(templateRef ? { templateRef } : {}) };
}
