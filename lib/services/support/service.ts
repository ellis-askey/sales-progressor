// lib/services/support/service.ts
// Support messenger (Business OS Batch 4C, M1) — tenancy-first service layer.
//
// Customer ↔ TSP support conversations, deliberately SEPARATE from the
// transaction Conversation/Message system (doc 07 §1). Every function takes a
// session-derived SupportActor supplied by the CALLER (server actions) — this
// module is pure DB logic with NO auth imports, so it is testable against the
// isolated database and can never read the wrong session itself.
//
// Law 7: a customer actor can only ever touch conversations belonging to THEIR
// org (agencyId or progressionBusinessId from the session, never from client
// input). A superadmin (TSP side) reads and writes all. There is no path from
// one customer org to another's conversations by construction.

import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import {
  validateSupportAttachmentsForActor,
  type SupportAttachmentInput,
} from "./attachment-rules";

/** Session-derived identity. Built by the caller from the NextAuth session —
 *  never from client-supplied input. */
export interface SupportActor {
  userId: string;
  agencyId: string | null;
  businessId: string | null;
  isSuperadmin: boolean;
}

export type SupportSide = "customer" | "tsp";

// M4: customer-chosen classification. A chip + an inbox filter — never a
// separate queue (the admin side stays ONE messenger, not a ticket platform).
export const SUPPORT_KINDS = ["question", "bug", "suggestion"] as const;
export type SupportKind = (typeof SUPPORT_KINDS)[number];

export function normalizeSupportKind(kind: string | null | undefined): SupportKind {
  return SUPPORT_KINDS.includes(kind as SupportKind) ? (kind as SupportKind) : "question";
}

export interface SupportConversationSummary {
  id: string;
  agencyId: string | null;
  businessId: string | null;
  openedById: string;
  subject: string | null;
  kind: string;
  status: string;
  lastMessageAt: Date;
  lastPreview: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  linkedFeedbackIds: string[];
  linkedExceptionIds: string[];
  /** Messages from the OTHER side after this side's lastReadAt. */
  unreadCount: number;
}

export interface SupportAttachmentRow {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface SupportMessageRow {
  id: string;
  conversationId: string;
  senderKind: string;
  senderUserId: string;
  body: string;
  clientMsgId: string | null;
  createdAt: Date;
  attachments: SupportAttachmentRow[];
}

export interface SupportConversationDetail extends SupportConversationSummary {
  messages: SupportMessageRow[];
}

const PREVIEW_LENGTH = 120;

function preview(body: string): string {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > PREVIEW_LENGTH ? `${flat.slice(0, PREVIEW_LENGTH - 1)}…` : flat;
}

/** The org filter for a CUSTOMER actor — their agency's or business's
 *  conversations, nothing else. Throws for an actor with no org (internal
 *  staff who are not superadmin, viewers of nothing): fail closed. */
function customerOrgWhere(actor: SupportActor): Prisma.SupportConversationWhereInput {
  if (actor.agencyId) return { agencyId: actor.agencyId };
  if (actor.businessId) return { businessId: actor.businessId };
  throw new Error("Support access requires an agency or progression-business membership");
}

/** True when this actor may access this conversation. Superadmin: all.
 *  Customer: only their own org's conversations (cross-tenant refused).
 *  Exported for the attachment-serving path (M4), which re-verifies
 *  membership before minting every signed URL. */
export function actorOwnsConversation(
  actor: SupportActor,
  convo: { agencyId: string | null; businessId: string | null },
): boolean {
  if (actor.isSuperadmin) return true;
  if (actor.agencyId && convo.agencyId === actor.agencyId) return true;
  if (actor.businessId && convo.businessId === actor.businessId) return true;
  return false;
}

function sideFor(actor: SupportActor): SupportSide {
  return actor.isSuperadmin ? "tsp" : "customer";
}

async function unreadCounts(
  conversationIds: string[],
  side: SupportSide,
  prisma: Prisma.TransactionClient,
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (conversationIds.length === 0) return out;
  const otherSide: SupportSide = side === "customer" ? "tsp" : "customer";
  const readStates = await prisma.supportReadState.findMany({
    where: { conversationId: { in: conversationIds }, side },
    select: { conversationId: true, lastReadAt: true, lastReadMessageId: true },
  });
  const readAt = new Map(readStates.map((r) => [r.conversationId, r]));
  // Count per conversation: messages from the other side newer than lastReadAt
  // (no read state yet → everything from the other side is unread).
  const grouped = await prisma.supportMessage.groupBy({
    by: ["conversationId"],
    where: {
      conversationId: { in: conversationIds },
      senderKind: otherSide,
    },
    _count: { _all: true },
  });
  for (const g of grouped) {
    const last = readAt.get(g.conversationId);
    if (!last) {
      out.set(g.conversationId, g._count._all);
    } else {
      const n = await prisma.supportMessage.count({
        where: {
          conversationId: g.conversationId, senderKind: otherSide,
          // Same total order as the displayed conversation. Preserve the
          // previous timestamp boundary for older records without an ID.
          OR: [
            { createdAt: { gt: last.lastReadAt } },
            ...(last.lastReadMessageId
              ? [{ createdAt: last.lastReadAt, id: { gt: last.lastReadMessageId } }] : []),
          ],
        },
      });
      if (n > 0) out.set(g.conversationId, n);
    }
  }
  return out;
}

/** List the conversations this actor may see. Customer: their org's, newest
 *  activity first. Superadmin: ALL conversations in triage order —
 *  waiting_tsp first, then unread, then lastMessageAt desc. */
export async function listMyConversations(actor: SupportActor, db: Prisma.TransactionClient = prisma): Promise<SupportConversationSummary[]> {
  const where: Prisma.SupportConversationWhereInput = actor.isSuperadmin ? {} : customerOrgWhere(actor);
  const rows = await db.supportConversation.findMany({
    where,
    orderBy: { lastMessageAt: "desc" },
  });
  const side = sideFor(actor);
  const unread = await unreadCounts(rows.map((r) => r.id), side, db);
  const summaries: SupportConversationSummary[] = rows.map((r) => ({
    id: r.id,
    agencyId: r.agencyId,
    businessId: r.businessId,
    openedById: r.openedById,
    subject: r.subject,
    kind: r.kind,
    status: r.status,
    lastMessageAt: r.lastMessageAt,
    lastPreview: r.lastPreview,
    resolvedAt: r.resolvedAt,
    createdAt: r.createdAt,
    linkedFeedbackIds: r.linkedFeedbackIds,
    linkedExceptionIds: r.linkedExceptionIds,
    unreadCount: unread.get(r.id) ?? 0,
  }));
  if (actor.isSuperadmin) {
    // Triage order (doc 07 §4): outstanding (waiting_tsp) → unread → recent.
    summaries.sort((a, b) => {
      const aWaiting = a.status === "waiting_tsp" ? 0 : 1;
      const bWaiting = b.status === "waiting_tsp" ? 0 : 1;
      if (aWaiting !== bWaiting) return aWaiting - bWaiting;
      const aUnread = a.unreadCount > 0 ? 0 : 1;
      const bUnread = b.unreadCount > 0 ? 0 : 1;
      if (aUnread !== bUnread) return aUnread - bUnread;
      return b.lastMessageAt.getTime() - a.lastMessageAt.getTime();
    });
  }
  return summaries;
}

/** Read one conversation + its messages (oldest first). REFUSES cross-tenant:
 *  a customer actor only reads conversations belonging to their own org;
 *  superadmin reads all. Returns null when missing or not theirs (the caller
 *  can't distinguish — no existence oracle across tenants). */
export async function getConversation(
  actor: SupportActor,
  conversationId: string,
  db: Prisma.TransactionClient = prisma,
): Promise<SupportConversationDetail | null> {
  const convo = await db.supportConversation.findUnique({
    where: { id: conversationId },
    include: {
      messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], include: { attachments: true } },
    },
  });
  if (!convo) return null;
  if (!actorOwnsConversation(actor, convo)) return null;
  const side = sideFor(actor);
  const unread = await unreadCounts([convo.id], side, db);
  // M4: "system" notes (incident link/unlink trail) are TSP-side bookkeeping —
  // technical exception ids are never surfaced to customers (voice rule).
  const visibleMessages =
    side === "customer" ? convo.messages.filter((m) => m.senderKind !== "system") : convo.messages;
  return {
    id: convo.id,
    agencyId: convo.agencyId,
    businessId: convo.businessId,
    openedById: convo.openedById,
    subject: convo.subject,
    kind: convo.kind,
    status: convo.status,
    lastMessageAt: convo.lastMessageAt,
    lastPreview: convo.lastPreview,
    resolvedAt: convo.resolvedAt,
    createdAt: convo.createdAt,
    linkedFeedbackIds: convo.linkedFeedbackIds,
    linkedExceptionIds: convo.linkedExceptionIds,
    unreadCount: unread.get(convo.id) ?? 0,
    messages: visibleMessages.map((m) => ({
      id: m.id,
      conversationId: m.conversationId,
      senderKind: m.senderKind,
      senderUserId: m.senderUserId,
      body: m.body,
      clientMsgId: m.clientMsgId,
      createdAt: m.createdAt,
      attachments: (m.attachments ?? []).map((a) => ({
        id: a.id,
        fileName: a.fileName,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
      })),
    })),
  };
}

/** Start a conversation for the ACTOR's org (agencyId XOR businessId from the
 *  session — never from client input). Customer-side only: an actor with no
 *  org is refused (superadmin included — TSP replies into existing threads,
 *  it doesn't open customer conversations in M1). */
export async function startConversation(
  actor: SupportActor,
  input: {
    subject?: string | null;
    body: string;
    clientMsgId?: string | null;
    kind?: string | null;
    attachments?: SupportAttachmentInput[];
  },
  db: Prisma.TransactionClient = prisma,
): Promise<SupportConversationDetail> {
  const body = input.body.trim();
  const attachments = input.attachments ?? [];
  if (!body && attachments.length === 0) throw new Error("A message is required");
  // M4: every attachment must live under the SENDER's own org prefix —
  // cross-tenant storage paths are refused before anything is written.
  const attachmentRejection = validateSupportAttachmentsForActor(actor, attachments);
  if (attachmentRejection) throw new Error(attachmentRejection);
  // XOR: exactly one org identity. Session-derived — agency staff carry
  // agencyId, progression-business members carry businessId, never both.
  const agencyId = actor.agencyId && !actor.businessId ? actor.agencyId : null;
  const businessId = actor.businessId && !actor.agencyId ? actor.businessId : null;
  if (!agencyId && !businessId) {
    throw new Error("Support conversations can only be started by an agency or progression-business member");
  }
  const convo = await db.supportConversation.create({
    data: {
      agencyId,
      businessId,
      openedById: actor.userId,
      subject: input.subject?.trim() || null,
      kind: normalizeSupportKind(input.kind),
      status: "waiting_tsp",
      lastPreview: preview(body || attachments[0]?.fileName || ""),
      messages: {
        create: {
          senderKind: "customer",
          senderUserId: actor.userId,
          body,
          clientMsgId: input.clientMsgId ?? null,
          attachments: attachments.length
            ? {
                create: attachments.map((a) => ({
                  fileName: a.fileName,
                  mimeType: a.mimeType,
                  sizeBytes: a.sizeBytes,
                  storagePath: a.storagePath,
                })),
              }
            : undefined,
        },
      },
      // The opener has read their own first message.
      readStates: { create: { side: "customer" } },
    },
  });
  const detail = await getConversation(actor, convo.id, db);
  if (!detail) throw new Error("Conversation not readable after creation");
  return detail;
}

/** Send a message. Validates membership (cross-tenant refused); idempotent on
 *  clientMsgId (the unique index + catch — a duplicate send returns the
 *  existing message, nothing doubles). Sets status waiting_tsp when a
 *  customer sends, waiting_customer when TSP sends; updates lastMessageAt +
 *  lastPreview. A send into a resolved conversation reopens it. */
export async function sendMessage(
  actor: SupportActor,
  input: {
    conversationId: string;
    body: string;
    clientMsgId?: string | null;
    attachments?: SupportAttachmentInput[];
  },
  db: Prisma.TransactionClient = prisma,
): Promise<SupportMessageRow> {
  const body = input.body.trim();
  const attachments = input.attachments ?? [];
  if (!body && attachments.length === 0) throw new Error("A message is required");
  // M4: cross-tenant storage paths refused before anything is written.
  const attachmentRejection = validateSupportAttachmentsForActor(actor, attachments);
  if (attachmentRejection) throw new Error(attachmentRejection);
  const convo = await db.supportConversation.findUnique({
    where: { id: input.conversationId },
    select: { id: true, agencyId: true, businessId: true },
  });
  if (!convo || !actorOwnsConversation(actor, convo)) {
    throw new Error("Conversation not found");
  }
  const senderKind = sideFor(actor);
  let message;
  try {
    message = await db.supportMessage.create({
      data: {
        conversationId: convo.id,
        senderKind,
        senderUserId: actor.userId,
        body,
        clientMsgId: input.clientMsgId ?? null,
        attachments: attachments.length
          ? {
              create: attachments.map((a) => ({
                fileName: a.fileName,
                mimeType: a.mimeType,
                sizeBytes: a.sizeBytes,
                storagePath: a.storagePath,
              })),
            }
          : undefined,
      },
      include: { attachments: true },
    });
  } catch (err) {
    // Idempotency: the (conversationId, clientMsgId) unique hit means this
    // exact send already landed (a retry). Return the existing row unchanged.
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002" &&
      input.clientMsgId
    ) {
      const existing = await db.supportMessage.findUnique({
        where: {
          conversationId_clientMsgId: {
            conversationId: convo.id,
            clientMsgId: input.clientMsgId,
          },
        },
        include: { attachments: true },
      });
      if (existing) return toMessageRow(existing);
    }
    throw err;
  }
  await db.supportConversation.update({
    where: { id: convo.id },
    data: {
      status: senderKind === "customer" ? "waiting_tsp" : "waiting_customer",
      lastMessageAt: message.createdAt,
      lastPreview: preview(body || attachments[0]?.fileName || ""),
      // A message into a resolved thread reopens it (design §3) — clearing
      // the resolution stamp keeps the state machine honest.
      resolvedAt: null,
      resolvedById: null,
    },
  });
  return toMessageRow(message);
}

function toMessageRow(m: {
  id: string;
  conversationId: string;
  senderKind: string;
  senderUserId: string;
  body: string;
  clientMsgId: string | null;
  createdAt: Date;
  attachments?: Array<{ id: string; fileName: string; mimeType: string; sizeBytes: number }>;
}): SupportMessageRow {
  return {
    id: m.id,
    conversationId: m.conversationId,
    senderKind: m.senderKind,
    senderUserId: m.senderUserId,
    body: m.body,
    clientMsgId: m.clientMsgId,
    createdAt: m.createdAt,
    attachments: (m.attachments ?? []).map((a) => ({
      id: a.id,
      fileName: a.fileName,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
    })),
  };
}

/** Mark the conversation read for the actor's side (upsert). Cross-tenant
 *  refused the same as every other access. */
export async function markRead(
  actor: SupportActor, conversationId: string, db: Prisma.TransactionClient = prisma,
  throughMessageId?: string | null,
): Promise<void> {
  const convo = await db.supportConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, agencyId: true, businessId: true },
  });
  if (!convo || !actorOwnsConversation(actor, convo)) {
    throw new Error("Conversation not found");
  }
  const side = sideFor(actor);
  // An empty snapshot cannot acknowledge a reply that arrived later.
  if (throughMessageId === null) return;
  const last = await db.supportMessage.findFirst({
    where: {
      conversationId, id: throughMessageId,
      ...(side === "customer" ? { senderKind: { not: "system" } } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, createdAt: true },
  });
  if (!last) {
    if (throughMessageId !== undefined) throw new Error("Message not found");
    return;
  }
  // Use the saved message time on both insert and update. On shared inboxes
  // an older poll can finish after a newer one, so only advance the marker.
  const marker = { lastReadAt: last.createdAt, lastReadMessageId: last.id };
  const created = await db.supportReadState.createMany({
    data: [{ conversationId, side, ...marker }], skipDuplicates: true,
  });
  if (created.count) return;
  await db.supportReadState.updateMany({
    where: {
      conversationId, side,
      OR: [
        { lastReadMessageId: null },
        { lastReadAt: { lt: last.createdAt } },
        { lastReadAt: last.createdAt, lastReadMessageId: { lt: last.id } },
      ],
    },
    data: marker,
  });
}

/** Resolve a conversation — TSP (superadmin) only. */
export async function resolveConversation(actor: SupportActor, conversationId: string): Promise<void> {
  if (!actor.isSuperadmin) throw new Error("Only TSP can resolve a conversation");
  const convo = await prisma.supportConversation.findUnique({
    where: { id: conversationId },
    select: { id: true },
  });
  if (!convo) throw new Error("Conversation not found");
  await prisma.supportConversation.update({
    where: { id: conversationId },
    data: { status: "resolved", resolvedAt: new Date(), resolvedById: actor.userId },
  });
}

/** Reopen a resolved conversation — TSP (superadmin) only. */
export async function reopenConversation(actor: SupportActor, conversationId: string): Promise<void> {
  if (!actor.isSuperadmin) throw new Error("Only TSP can reopen a conversation");
  const convo = await prisma.supportConversation.findUnique({
    where: { id: conversationId },
    select: { id: true },
  });
  if (!convo) throw new Error("Conversation not found");
  await prisma.supportConversation.update({
    where: { id: conversationId },
    data: { status: "open", resolvedAt: null, resolvedById: null },
  });
}

// ── M4: classification, feedback + incident linking, history ─────────────────

/** Change a conversation's kind — TSP (superadmin) only. The customer sets it
 *  once at creation; the admin can reclassify as the thread develops. */
export async function setConversationKind(
  actor: SupportActor,
  conversationId: string,
  kind: string,
): Promise<void> {
  if (!actor.isSuperadmin) throw new Error("Only TSP can change the conversation kind");
  if (!SUPPORT_KINDS.includes(kind as SupportKind)) throw new Error("Unknown conversation kind");
  const convo = await prisma.supportConversation.findUnique({
    where: { id: conversationId },
    select: { id: true },
  });
  if (!convo) throw new Error("Conversation not found");
  await prisma.supportConversation.update({
    where: { id: conversationId },
    data: { kind },
  });
}

/** M4: a suggestion-kind conversation ALSO lands in the one product-feedback
 *  stream. Creates a FeedbackSubmission row matching the /api/feedback shape
 *  (the existing creation path is an HTTP route handler, not an importable
 *  function — so the row is created directly, same fields, same defaults) and
 *  links it both ways via linkedFeedbackIds. No email is sent — the feedback
 *  EMAIL belongs to the widget path; here the conversation itself is the
 *  notification channel (it already pushes/badges like any customer message).
 *  Never throws into the caller's send path — the action awaits-with-catch. */
export async function recordSuggestionFeedback(
  actor: SupportActor,
  conversationId: string,
  info: { body: string; userEmail: string | null; userRole: string | null },
): Promise<string | null> {
  const convo = await prisma.supportConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, agencyId: true, businessId: true, kind: true },
  });
  if (!convo || !actorOwnsConversation(actor, convo)) return null;
  if (convo.kind !== "suggestion") return null;
  const body = info.body.trim();
  if (!body) return null;
  const submission = await prisma.feedbackSubmission.create({
    data: {
      category: "suggestion",
      userId: actor.userId,
      userRole: info.userRole,
      userEmail: info.userEmail,
      agencyId: convo.agencyId,
      field1: body,
      url: "/agent/support",
    },
  });
  await prisma.supportConversation.update({
    where: { id: convo.id },
    data: { linkedFeedbackIds: { push: submission.id } },
  });
  return submission.id;
}

/** Link an EXISTING FeedbackSubmission to a conversation — TSP only, and only
 *  feedback belonging to the SAME org (cross-tenant feedback refused): links
 *  are ids, each domain keeps one authority (doc 07 §7). */
export async function linkFeedbackToConversation(
  actor: SupportActor,
  conversationId: string,
  feedbackId: string,
): Promise<void> {
  if (!actor.isSuperadmin) throw new Error("Only TSP can link feedback");
  const convo = await prisma.supportConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, agencyId: true, businessId: true, linkedFeedbackIds: true },
  });
  if (!convo) throw new Error("Conversation not found");
  const feedback = await prisma.feedbackSubmission.findUnique({
    where: { id: feedbackId },
    select: { id: true, agencyId: true, user: { select: { progressionBusinessId: true } } },
  });
  if (!feedback) throw new Error("Feedback not found");
  const sameOrg = convo.agencyId
    ? feedback.agencyId === convo.agencyId
    : feedback.user?.progressionBusinessId === convo.businessId;
  if (!sameOrg) throw new Error("That feedback belongs to a different account");
  if (convo.linkedFeedbackIds.includes(feedbackId)) return;
  await prisma.supportConversation.update({
    where: { id: convo.id },
    data: { linkedFeedbackIds: { push: feedbackId } },
  });
}

export async function unlinkFeedbackFromConversation(
  actor: SupportActor,
  conversationId: string,
  feedbackId: string,
): Promise<void> {
  if (!actor.isSuperadmin) throw new Error("Only TSP can unlink feedback");
  const convo = await prisma.supportConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, linkedFeedbackIds: true },
  });
  if (!convo) throw new Error("Conversation not found");
  await prisma.supportConversation.update({
    where: { id: convo.id },
    data: { linkedFeedbackIds: { set: convo.linkedFeedbackIds.filter((id) => id !== feedbackId) } },
  });
}

/** Attach an operational-exception id (stable collector id, e.g.
 *  "cron:x:failed" or "sentry:TSP-1") to a conversation — TSP only. Writes
 *  ONLY Support tables: the linkedExceptionIds array plus a "system" note in
 *  the thread (TSP-side only — getConversation filters system messages from
 *  the customer view). The exception itself is owned by Monitoring and is
 *  NEVER touched from here; resolving a conversation never resolves an
 *  incident (doc 07 §7 ownership). */
export async function linkExceptionToConversation(
  actor: SupportActor,
  conversationId: string,
  exceptionId: string,
): Promise<void> {
  if (!actor.isSuperadmin) throw new Error("Only TSP can link an incident");
  const id = exceptionId.trim();
  if (!id || id.length > 200) throw new Error("That incident reference doesn't look right");
  const convo = await prisma.supportConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, linkedExceptionIds: true },
  });
  if (!convo) throw new Error("Conversation not found");
  if (convo.linkedExceptionIds.includes(id)) return;
  await prisma.supportConversation.update({
    where: { id: convo.id },
    data: { linkedExceptionIds: { push: id } },
  });
  // System note: an in-thread audit trail for the TSP side. Deliberately does
  // NOT touch status / lastMessageAt / lastPreview — linking is bookkeeping,
  // not a message, so it never reorders the inbox or reopens a thread.
  await prisma.supportMessage.create({
    data: {
      conversationId: convo.id,
      senderKind: "system",
      senderUserId: actor.userId,
      body: `Linked incident ${id}`,
    },
  });
}

export async function unlinkExceptionFromConversation(
  actor: SupportActor,
  conversationId: string,
  exceptionId: string,
): Promise<void> {
  if (!actor.isSuperadmin) throw new Error("Only TSP can unlink an incident");
  const convo = await prisma.supportConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, linkedExceptionIds: true },
  });
  if (!convo) throw new Error("Conversation not found");
  if (!convo.linkedExceptionIds.includes(exceptionId)) return;
  await prisma.supportConversation.update({
    where: { id: convo.id },
    data: {
      linkedExceptionIds: { set: convo.linkedExceptionIds.filter((id) => id !== exceptionId) },
    },
  });
  await prisma.supportMessage.create({
    data: {
      conversationId: convo.id,
      senderKind: "system",
      senderUserId: actor.userId,
      body: `Unlinked incident ${exceptionId}`,
    },
  });
}

export interface SupportOrgFeedbackRow {
  id: string;
  category: string;
  summary: string;
  status: string;
  createdAt: Date;
  linked: boolean;
}

/** The org's EXISTING feedback (read-only, newest 5) for the admin context
 *  panel — the one feedback stream, surfaced next to the conversation.
 *  Agency orgs match on FeedbackSubmission.agencyId; progression businesses
 *  (which the feedback table has no column for) match via the submitting
 *  user's progressionBusinessId. */
export async function listOrgFeedbackForConversation(
  actor: SupportActor,
  conversationId: string,
): Promise<SupportOrgFeedbackRow[]> {
  if (!actor.isSuperadmin) throw new Error("Only TSP can read the feedback panel");
  const convo = await prisma.supportConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, agencyId: true, businessId: true, linkedFeedbackIds: true },
  });
  if (!convo) throw new Error("Conversation not found");
  const where = convo.agencyId
    ? { agencyId: convo.agencyId }
    : { user: { progressionBusinessId: convo.businessId } };
  const rows = await prisma.feedbackSubmission.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 5,
    select: { id: true, category: true, field1: true, status: true, createdAt: true },
  });
  return rows.map((r) => ({
    id: r.id,
    category: r.category,
    summary: (r.field1 ?? "").replace(/\s+/g, " ").trim().slice(0, 140),
    status: r.status,
    createdAt: r.createdAt,
    linked: convo.linkedFeedbackIds.includes(r.id),
  }));
}

export interface SupportOrgHistoryRow {
  id: string;
  subject: string | null;
  kind: string;
  status: string;
  lastMessageAt: Date;
  lastPreview: string | null;
}

/** The same org's other recent conversations (newest 5, excluding the open
 *  one) for the admin context panel — support history without a new surface. */
export async function listOrgConversationHistory(
  actor: SupportActor,
  conversationId: string,
): Promise<SupportOrgHistoryRow[]> {
  if (!actor.isSuperadmin) throw new Error("Only TSP can read the history panel");
  const convo = await prisma.supportConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, agencyId: true, businessId: true },
  });
  if (!convo) throw new Error("Conversation not found");
  const rows = await prisma.supportConversation.findMany({
    where: {
      id: { not: convo.id },
      ...(convo.agencyId ? { agencyId: convo.agencyId } : { businessId: convo.businessId }),
    },
    orderBy: { lastMessageAt: "desc" },
    take: 5,
    select: {
      id: true,
      subject: true,
      kind: true,
      status: true,
      lastMessageAt: true,
      lastPreview: true,
    },
  });
  return rows;
}

/** Total unread messages for this actor across every conversation they may
 *  see (the nav badge number). */
export async function unreadCountFor(actor: SupportActor): Promise<number> {
  const where: Prisma.SupportConversationWhereInput = actor.isSuperadmin ? {} : customerOrgWhere(actor);
  const rows = await prisma.supportConversation.findMany({ where, select: { id: true } });
  const unread = await unreadCounts(rows.map((r) => r.id), sideFor(actor), prisma);
  let total = 0;
  for (const n of unread.values()) total += n;
  return total;
}
