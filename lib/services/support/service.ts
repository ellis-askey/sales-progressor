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

/** Session-derived identity. Built by the caller from the NextAuth session —
 *  never from client-supplied input. */
export interface SupportActor {
  userId: string;
  agencyId: string | null;
  businessId: string | null;
  isSuperadmin: boolean;
}

export type SupportSide = "customer" | "tsp";

export interface SupportConversationSummary {
  id: string;
  agencyId: string | null;
  businessId: string | null;
  openedById: string;
  subject: string | null;
  status: string;
  lastMessageAt: Date;
  lastPreview: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  /** Messages from the OTHER side after this side's lastReadAt. */
  unreadCount: number;
}

export interface SupportMessageRow {
  id: string;
  conversationId: string;
  senderKind: string;
  senderUserId: string;
  body: string;
  clientMsgId: string | null;
  createdAt: Date;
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
 *  Customer: only their own org's conversations (cross-tenant refused). */
function actorOwnsConversation(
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
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (conversationIds.length === 0) return out;
  const otherSide: SupportSide = side === "customer" ? "tsp" : "customer";
  const readStates = await prisma.supportReadState.findMany({
    where: { conversationId: { in: conversationIds }, side },
    select: { conversationId: true, lastReadAt: true },
  });
  const readAt = new Map(readStates.map((r) => [r.conversationId, r.lastReadAt]));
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
        where: { conversationId: g.conversationId, senderKind: otherSide, createdAt: { gt: last } },
      });
      if (n > 0) out.set(g.conversationId, n);
    }
  }
  return out;
}

/** List the conversations this actor may see. Customer: their org's, newest
 *  activity first. Superadmin: ALL conversations in triage order —
 *  waiting_tsp first, then unread, then lastMessageAt desc. */
export async function listMyConversations(actor: SupportActor): Promise<SupportConversationSummary[]> {
  const where: Prisma.SupportConversationWhereInput = actor.isSuperadmin ? {} : customerOrgWhere(actor);
  const rows = await prisma.supportConversation.findMany({
    where,
    orderBy: { lastMessageAt: "desc" },
  });
  const side = sideFor(actor);
  const unread = await unreadCounts(rows.map((r) => r.id), side);
  const summaries: SupportConversationSummary[] = rows.map((r) => ({
    id: r.id,
    agencyId: r.agencyId,
    businessId: r.businessId,
    openedById: r.openedById,
    subject: r.subject,
    status: r.status,
    lastMessageAt: r.lastMessageAt,
    lastPreview: r.lastPreview,
    resolvedAt: r.resolvedAt,
    createdAt: r.createdAt,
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
): Promise<SupportConversationDetail | null> {
  const convo = await prisma.supportConversation.findUnique({
    where: { id: conversationId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!convo) return null;
  if (!actorOwnsConversation(actor, convo)) return null;
  const side = sideFor(actor);
  const unread = await unreadCounts([convo.id], side);
  return {
    id: convo.id,
    agencyId: convo.agencyId,
    businessId: convo.businessId,
    openedById: convo.openedById,
    subject: convo.subject,
    status: convo.status,
    lastMessageAt: convo.lastMessageAt,
    lastPreview: convo.lastPreview,
    resolvedAt: convo.resolvedAt,
    createdAt: convo.createdAt,
    unreadCount: unread.get(convo.id) ?? 0,
    messages: convo.messages.map((m) => ({
      id: m.id,
      conversationId: m.conversationId,
      senderKind: m.senderKind,
      senderUserId: m.senderUserId,
      body: m.body,
      clientMsgId: m.clientMsgId,
      createdAt: m.createdAt,
    })),
  };
}

/** Start a conversation for the ACTOR's org (agencyId XOR businessId from the
 *  session — never from client input). Customer-side only: an actor with no
 *  org is refused (superadmin included — TSP replies into existing threads,
 *  it doesn't open customer conversations in M1). */
export async function startConversation(
  actor: SupportActor,
  input: { subject?: string | null; body: string; clientMsgId?: string | null },
): Promise<SupportConversationDetail> {
  const body = input.body.trim();
  if (!body) throw new Error("A message is required");
  // XOR: exactly one org identity. Session-derived — agency staff carry
  // agencyId, progression-business members carry businessId, never both.
  const agencyId = actor.agencyId && !actor.businessId ? actor.agencyId : null;
  const businessId = actor.businessId && !actor.agencyId ? actor.businessId : null;
  if (!agencyId && !businessId) {
    throw new Error("Support conversations can only be started by an agency or progression-business member");
  }
  const convo = await prisma.supportConversation.create({
    data: {
      agencyId,
      businessId,
      openedById: actor.userId,
      subject: input.subject?.trim() || null,
      status: "waiting_tsp",
      lastPreview: preview(body),
      messages: {
        create: {
          senderKind: "customer",
          senderUserId: actor.userId,
          body,
          clientMsgId: input.clientMsgId ?? null,
        },
      },
      // The opener has read their own first message.
      readStates: { create: { side: "customer" } },
    },
  });
  const detail = await getConversation(actor, convo.id);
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
  input: { conversationId: string; body: string; clientMsgId?: string | null },
): Promise<SupportMessageRow> {
  const body = input.body.trim();
  if (!body) throw new Error("A message is required");
  const convo = await prisma.supportConversation.findUnique({
    where: { id: input.conversationId },
    select: { id: true, agencyId: true, businessId: true },
  });
  if (!convo || !actorOwnsConversation(actor, convo)) {
    throw new Error("Conversation not found");
  }
  const senderKind = sideFor(actor);
  let message;
  try {
    message = await prisma.supportMessage.create({
      data: {
        conversationId: convo.id,
        senderKind,
        senderUserId: actor.userId,
        body,
        clientMsgId: input.clientMsgId ?? null,
      },
    });
  } catch (err) {
    // Idempotency: the (conversationId, clientMsgId) unique hit means this
    // exact send already landed (a retry). Return the existing row unchanged.
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002" &&
      input.clientMsgId
    ) {
      const existing = await prisma.supportMessage.findUnique({
        where: {
          conversationId_clientMsgId: {
            conversationId: convo.id,
            clientMsgId: input.clientMsgId,
          },
        },
      });
      if (existing) return existing;
    }
    throw err;
  }
  await prisma.supportConversation.update({
    where: { id: convo.id },
    data: {
      status: senderKind === "customer" ? "waiting_tsp" : "waiting_customer",
      lastMessageAt: message.createdAt,
      lastPreview: preview(body),
      // A message into a resolved thread reopens it (design §3) — clearing
      // the resolution stamp keeps the state machine honest.
      resolvedAt: null,
      resolvedById: null,
    },
  });
  return message;
}

/** Mark the conversation read for the actor's side (upsert). Cross-tenant
 *  refused the same as every other access. */
export async function markRead(actor: SupportActor, conversationId: string): Promise<void> {
  const convo = await prisma.supportConversation.findUnique({
    where: { id: conversationId },
    select: { id: true, agencyId: true, businessId: true },
  });
  if (!convo || !actorOwnsConversation(actor, convo)) {
    throw new Error("Conversation not found");
  }
  const side = sideFor(actor);
  const latest = await prisma.supportMessage.findFirst({
    where: { conversationId },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  await prisma.supportReadState.upsert({
    where: { conversationId_side: { conversationId, side } },
    create: { conversationId, side, lastReadMessageId: latest?.id ?? null },
    update: { lastReadAt: new Date(), lastReadMessageId: latest?.id ?? null },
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

/** Total unread messages for this actor across every conversation they may
 *  see (the nav badge number). */
export async function unreadCountFor(actor: SupportActor): Promise<number> {
  const where: Prisma.SupportConversationWhereInput = actor.isSuperadmin ? {} : customerOrgWhere(actor);
  const rows = await prisma.supportConversation.findMany({ where, select: { id: true } });
  const unread = await unreadCounts(rows.map((r) => r.id), sideFor(actor));
  let total = 0;
  for (const n of unread.values()) total += n;
  return total;
}
