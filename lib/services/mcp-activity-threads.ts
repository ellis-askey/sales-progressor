import "server-only";
import { activityCopy, safeActivityInput } from "@/lib/mcp/secure-copy";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { activityChange, reactions, type ActivityChange } from "@/lib/mcp/actions/activity-entry";
import { hashPayload } from "@/lib/mcp/actions/approval";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { liveContacts } from "@/lib/mcp/repo/current-buyer";
import { activityAlertOptions, planActivityAlerts } from "./mcp-activity-alerts";
import { clientChoices, reviewSharedActivity } from "./mcp-activity-sharing";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import {
  addNoteReply, deleteCommunicationRecord, isAuthorEditableComm, parseReactions,
  toggleCommReaction, toggleMilestoneReaction, updateCommunicationRecord,
  privateNoteBusiness, visibleCommsWhere, writeInternalActivity,
} from "./comms";
import { forRound, milestoneScopeWhere } from "./milestone-scope";
import { currentSale, reviewedState, reviewSaleChange, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";

const unavailable = () => new FileRefusal("Check the current Activity entry and your access in TSP.");
const refFor = (id: string) => "message:" + id;
const person = { id: true, name: true, firmId: true, isDemo: true, firm: { select: { isDemo: true } } };
const select = {
  id: true, type: true, method: true, content: true, contactIds: true, createdById: true, createdAt: true,
  editedAt: true, updatedAt: true, parentNoteId: true, parentMilestoneId: true, reactions: true,
  businessOnly: true, visibleToClient: true, isAuditNote: true, isAutomated: true, chaseTaskId: true,
  providerMessageId: true, sentEmailHtml: true, sentAt: true, recipientEmail: true, deliveredAt: true,
  failedAt: true, openedAt: true, scheduledFor: true, status: true, conversationId: true, importBatchId: true,
} as const satisfies Prisma.OutboundMessageSelect;
type Message = Prisma.OutboundMessageGetPayload<{ select: typeof select }>;

async function context(db: SaleDb, ctx: SaleClient, saleRef: string) {
  const { sale, who } = await currentSale(db, ctx, saleRef);
  if ((sale.activeBuyerRoundId && sale.activeBuyerRound?.transactionId !== sale.id) ||
      (ctx.scope.kind === "agency" && (!sale.agencyId || who.agencyId !== sale.agencyId))) throw unavailable();
  const messages: Prisma.OutboundMessageWhereInput = {
    ...visibleCommsWhere({ transactionId: sale.id, agencyId: ctx.scope.kind === "agency" ? sale.agencyId : null,
      activeBuyerRoundId: sale.activeBuyerRoundId, activeRoundCreatedAt: sale.activeBuyerRound?.createdAt ?? null }),
    channel: { not: "whatsapp" },
  };
  const privateNotes = progressionBusinessesEnabled() && privateNoteBusiness(ctx.scope, who.id) === sale.progressionBusinessId &&
    !!who.progressionBusinessId && who.progressionBusinessId === sale.progressionBusinessId;
  return { sale, who, messages, privateNotes, scope: ctx.scope };
}
type Context = Awaited<ReturnType<typeof context>>;

async function noteOptions(db: SaleDb, { sale, scope, privateNotes }: Context) {
  const file = await db.propertyTransaction.findFirst({
    where: { AND: [scopeOwnershipWhere(scope, sale.id), { activeBuyerRoundId: sale.activeBuyerRoundId }] },
    select: {
      contacts: { where: liveContacts(sale.activeBuyerRoundId), select: { id: true, name: true, roleType: true },
        orderBy: { id: "asc" } },
      vendorSolicitorFirmId: true, purchaserSolicitorFirmId: true,
      vendorSolicitorContact: { select: person }, purchaserSolicitorContact: { select: person },
    },
  });
  if (!file) throw unavailable();
  const people = file.contacts.map(p => ({ contactRef: p.id, name: p.name, role: String(p.roleType ?? "contact") }));
  for (const side of ["vendor", "purchaser"] as const) {
    const solicitor = file[`${side}SolicitorContact`];
    if (!solicitor || solicitor.isDemo || solicitor.firm.isDemo || solicitor.firmId !== file[`${side}SolicitorFirmId`]) continue;
    people.push({ contactRef: solicitor.id, name: solicitor.name, role: side + " solicitor" });
  }
  return { people, noteAudiences: privateNotes ? ["file", "business"] : ["file"] };
}

function ownManual(m: Message, userId: string) {
  return m.createdById === userId && isAuthorEditableComm(m) && !m.isAuditNote && !m.visibleToClient &&
    !m.chaseTaskId && !m.importBatchId && !m.conversationId && !m.sentAt && !m.scheduledFor &&
    !m.recipientEmail && !m.deliveredAt && !m.openedAt && !m.failedAt && m.status === "sent";
}

// A discussion needs a recognisable anchor, never a copy of an email body,
// a bearer link, a delivery payload or the identities behind other reactions.
function excerpt(m: Message) {
  if (m.providerMessageId || m.sentEmailHtml || m.conversationId || m.isAutomated || m.recipientEmail || m.sentAt) {
    return "Recorded communication. Check correspondence in TSP.";
  }
  return activityCopy(m.content).slice(0, 4000);
}
function reactionSummary(value: unknown, id: string) {
  const stored = parseReactions(value);
  return reactions.flatMap(emoji => {
    const entry = stored.find(e => e.emoji === emoji);
    return entry ? [{ emoji, count: entry.users.length, mine: entry.users.includes(id) }] : [];
  });
}
function describe(m: Message, c: Context) {
  const mine = c.who.id === m.createdById;
  const editable = ownManual(m, c.who.id) && excerpt(m) === m.content;
  return {
    activityRef: refFor(m.id), version: hashPayload(m), type: m.type, method: m.method,
    at: m.createdAt.toISOString(), editedAt: m.editedAt?.toISOString() ?? null,
    mine, editable, businessOnly: m.businessOnly, visibleToClient: m.visibleToClient,
    content: excerpt(m), reactions: reactionSummary(m.reactions, c.who.id),
  };
}

async function target(db: SaleDb, c: Context, ref: string) {
  const getMessage = (id: string) => db.outboundMessage.findFirst({ where: { ...c.messages, id }, select });
  const selected = ref.startsWith("message:") ? await getMessage(ref.slice(8)) : null;
  if (selected?.parentMilestoneId && selected.parentNoteId) throw unavailable();
  const milestoneId = selected ? selected.parentMilestoneId : ref.startsWith("milestone:") ? ref.slice(10) : null;
  if (milestoneId) {
    const m = await db.milestoneCompletion.findFirst({
      where: { id: milestoneId, transactionId: c.sale.id, state: "complete", completedAt: { not: null },
        AND: [milestoneScopeWhere(forRound(c.sale.activeBuyerRoundId, c.sale.id))] },
      select: { id: true, completedAt: true, reactions: true, milestoneDefinition: { select: { name: true } } },
    });
    if (!m?.completedAt || selected?.businessOnly) throw unavailable();
    const root = { activityRef: "milestone:" + m.id, version: hashPayload(m), type: "milestone", method: null,
      at: m.completedAt.toISOString(), content: m.milestoneDefinition.name + " confirmed",
      businessOnly: false, visibleToClient: false, editable: false, reactions: reactionSummary(m.reactions, c.who.id) };
    return { root, selected, entry: selected ? describe(selected, c) : root, authorId: null, anchor: { parentMilestoneId: m.id } };
  }
  if (!selected) throw unavailable();
  const parent = selected.parentNoteId ? await getMessage(selected.parentNoteId) : selected;
  if (!parent || parent.parentNoteId || parent.parentMilestoneId || selected.businessOnly !== parent.businessOnly) throw unavailable();
  return { root: describe(parent, c), selected, entry: describe(selected, c), authorId: parent.createdById,
    anchor: { parentNoteId: parent.id } };
}

export async function readActivityThread(ctx: SaleClient, saleRef: string, activityRef?: string, offset = 0, alertOptions = false) {
  try {
    return await prisma.$transaction(async db => {
      const c = await context(db, ctx, saleRef);
      if (!activityRef) return { ...await noteOptions(db, c), portalChoices: await clientChoices(db, c.sale) };
      const { entry, root, anchor, authorId } = await target(db, c, activityRef);
      if (alertOptions) return activityAlertOptions(db, c, { authorId, businessOnly: root.businessOnly });
      const rows = await db.outboundMessage.findMany({
        where: { ...c.messages, parentNoteId: null, parentMilestoneId: null, ...anchor, type: "internal_note",
          businessOnly: root.businessOnly, visibleToClient: false },
        select, orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip: offset, take: 11,
      });
      return { entry, root, replies: rows.slice(0, 10).map(row => describe(row, c)), nextOffset: rows.length > 10 ? offset + 10 : null };
    }, { isolationLevel: "RepeatableRead" });
  } catch (e) {
    if (e instanceof FileRefusal) return null;
    throw e;
  }
}

async function prepare(db: SaleDb, ctx: SaleClient, request: ActivityChange): Promise<SaleReview> {
  if (request.change.type === "fileMessage" || request.change.type === "fileMessagesRead") {
    const { reviewFileMessage } = await import("./mcp-file-messages");
    return reviewFileMessage(db, ctx, request);
  }
  if (request.change.type === "surveyQuote") {
    const { reviewSurveyQuote } = await import("./mcp-survey-quote");
    return reviewSurveyQuote(db, ctx, request);
  }
  if (request.change.type === "claimHistory") {
    const { reviewClaimHistory } = await import("./mcp-claimed-sale");
    return reviewClaimHistory(db, ctx, request);
  }
  if (request.change.type === "relistSetup") {
    const { reviewRestartSetup } = await import("./mcp-sale-setup");
    return reviewRestartSetup(db, ctx, request);
  }
  if (request.change.type === "areaSales" || request.change.type === "propertyInformation") {
    const { reviewInformation } = await import("./mcp-property-information");
    return reviewInformation(db,ctx,request);
  }
  if (request.change.type === "chainJourneys") {
    const { reviewChainJourneys } = await import("./mcp-chain-journeys");
    return reviewChainJourneys(db, ctx, request);
  }
  if (request.change.type === "chainResponse" || request.change.type === "dismissChainDecline") {
    const { reviewChainResponse } = await import("./mcp-chain-responses");
    return reviewChainResponse(db, ctx, request);
  }
  if (request.change.type === "savedChainAgent") {
    const { reviewSavedAgent } = await import("./mcp-chain-choices");
    return reviewSavedAgent(db, ctx, request);
  }
  if (request.change.type === "chainTags" || request.change.type === "chainSearch" || request.change.type === "removeSolicitorNote") {
    const { reviewChainDetails } = await import("./mcp-chain-details");
    return reviewChainDetails(db, ctx, request);
  }
  if (request.change.type === "hubItem") {
    const { reviewHubItem } = await import("./mcp-hub-follow-up");
    return reviewHubItem(db, ctx, request);
  }
  if (request.change.type === "refreshSummary") {
    const { reviewFileSummary } = await import("./mcp-file-summary");
    return reviewFileSummary(db, ctx, request);
  }
  const c = await context(db, ctx, request.saleRef);
  const { sale, who, scope } = c;
  const userId = who.id;
  const transactionId = sale.id;
  const a = request.change;
  if ("content" in a && !safeActivityInput(a.content)) throw new FileRefusal("Keep links, credentials and payment details in TSP.");
  if (a.type === "clientUpdate") return reviewSharedActivity(db, ctx, sale, request, a, [], who.role);
  const rows = [{ label: "Property", value: sale.propertyAddress }];
  const audience = (privateNote: boolean) => rows.push({ label: "Audience", value: privateNote
    ? "Progression team and authorised administrators only" : "Professionals with file access, including the agency" });
  const base = { activityChange: request, rows };
  const result = (activityRef: string) => ({ note: "Activity updated. No message or alert sent.", result: { activityRef, change: a.type } });
  if (a.type === "note" || a.type === "log" || a.type === "shareLog") {
    const businessOnly = a.type === "note" && a.audience === "business";
    if (businessOnly && !c.privateNotes) throw new FileRefusal("A private team note is unavailable here. No note was shared.");
    const ids = a.type === "note" ? [] : a.contactRefs;
    if (new Set(ids).size !== ids.length) throw unavailable();
    const current = ids.length ? (await noteOptions(db, c)).people : [];
    const people = ids.map(id => {
      const matches = current.filter(p => p.contactRef === id);
      if (matches.length !== 1) throw new FileRefusal("Choose a current, unambiguous contact on this sale.");
      return matches[0];
    });
    if (a.type === "shareLog") return reviewSharedActivity(db, ctx, sale, request, a, people, who.role);
    if (a.type === "log") {
      rows.push({ label: "Record only", value: a.direction + " " + a.method },
        { label: "With", value: people.map(p => p.name + " (" + p.role + ")").join(", ") });
    }
    audience(businessOnly);
    rows.push({ label: "Effect", value: "No client access, alerts, email or change to reminders." });
    return { ...base, heading: a.type === "log" ? "Log a conversation in Activity" : "Add an internal Activity note",
      state: { sale, people, userId }, bodyLabel: "Words to save", body: a.content,
      save: async () => {
        const record = await writeInternalActivity({ transactionId, scope, createdById: userId, createdByRole: who.role,
          type: a.type === "note" ? "internal_note" : a.direction, method: a.type === "note" ? null : a.method,
          businessOnly, contactIds: ids, content: a.content }, db);
        if (record.businessOnly !== businessOnly || record.visibleToClient) throw unavailable();
        return result(refFor(record.id));
      } };
  }

  const { entry, root, selected, anchor, authorId } = await target(db, c, a.activityRef);
  if (entry.version !== a.version || entry.activityRef !== a.activityRef) throw unavailable();
  const state = { sale, userId, entry, root };
  audience(root.businessOnly);
  rows.push({ label: "Entry", value: [entry.at, entry.type, entry.method].filter(Boolean).join(" · ") });
  if (entry.activityRef !== root.activityRef) rows.push({ label: "Thread", value: root.content });
  rows.push({ label: "Current entry", value: entry.content });
  if (a.type === "reply") {
    if (root.businessOnly && !c.privateNotes) throw unavailable();
    const alerts = await planActivityAlerts(db, c, { authorId, businessOnly: root.businessOnly }, a);
    const count = alerts.state.recipients.length;
    rows.push({ label: "Effect", value: count ? "Internal reply on the original thread. No client access." :
      "Internal reply on the original thread. No client access or alerts." }, ...alerts.rows);
    return { ...base, heading: "Reply in Activity", bodyLabel: "Reply", body: a.content,
      state: { ...state, alerts: alerts.state },
      save: async () => {
        const added = await addNoteReply({ transactionId, userId, scope, userRole: who.role, ...anchor, content: a.content }, db);
        const activityRef = refFor(added.reply.id);
        if (!count) return result(activityRef);
        await alerts.record();
        return { note: "Reply saved and bell alerts recorded. Check device alert status separately. No email sent.",
          result: { activityRef, change: a.type, bellAlerts: count }, afterCommit: alerts.afterCommit };
      } };
  }
  if (a.type === "reaction") {
    const mine = entry.reactions.some(r => r.emoji === a.emoji && r.mine);
    if (mine === a.selected) throw new FileRefusal("Your reaction already matches this choice.");
    return { ...base, heading: a.selected ? "Add your reaction" : "Remove your reaction",
      bodyLabel: "Reaction", body: a.emoji, state, save: async () => {
        const after = selected ? await toggleCommReaction(selected.id, a.emoji, userId, scope, db)
          : await toggleMilestoneReaction(anchor.parentMilestoneId!, a.emoji, userId, scope, db);
        if (after.some(r => r.emoji === a.emoji && r.users.includes(userId)) !== a.selected) throw unavailable();
        return result(a.activityRef);
      } };
  }
  if (!selected || !entry.editable) throw new FileRefusal("Choose your own unshared manual note or outgoing log in Activity.");
  if (a.type === "edit") {
    if (a.content === selected.content) throw new FileRefusal("These words are already saved.");
    return { ...base, heading: "Edit your Activity entry", bodyLabel: "Replacement text", body: a.content, state,
      save: async () => {
        await updateCommunicationRecord({ id: selected.id, content: a.content, contactIds: selected.contactIds,
          visibleToClient: false, userId, scope }, db);
        return result(a.activityRef);
      } };
  }
  if (selected.type !== "internal_note" ||
      await db.outboundMessage.count({ where: { parentNoteId: selected.id, transactionId } })) {
    throw new FileRefusal("Only your own internal notes without replies can be removed.");
  }
  return { ...base, heading: "Permanently remove your Activity note", state,
    body: "Delete this entry and its reactions from the file for everyone. You cannot undo this.",
    save: async () => {
      await deleteCommunicationRecord(selected.id, scope, userId, db);
      return result(a.activityRef);
    } };
}

export async function currentActivityReview(ctx: SaleClient, request: unknown) {
  return reviewedState(await prepare(prisma, ctx, activityChange.parse(request))).display;
}

export function manageSaleActivity(ctx: SaleClient, input: ActivityChange, approvalRef?: string) {
  const request = activityChange.parse(input);
  return reviewSaleChange(ctx, "manage_sale_activity", request, approvalRef, (db, fresh) => prepare(db, fresh, request));
}
