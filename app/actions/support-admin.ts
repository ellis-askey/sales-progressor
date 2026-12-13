"use server";

// Support messenger (Business OS Batch 4C, M1) — TSP-side (Command Centre)
// server actions. Every action is superadmin-gated (same house pattern as
// app/actions/prospects.ts); resolve/reopen are audited via
// recordAdminActionSafe. Reads go through the same tenancy-first service as
// the customer side — the superadmin actor reads all orgs by design.

import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { prisma } from "@/lib/prisma";
import { recordAdminActionSafe } from "@/lib/command/audit/write";
import {
  listMyConversations,
  getConversation,
  sendMessage,
  markRead,
  resolveConversation,
  reopenConversation,
  type SupportActor,
  type SupportConversationDetail,
  type SupportMessageRow,
} from "@/lib/services/support/service";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function requireSuperAdminActor(): Promise<SupportActor> {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) redirect("/dashboard");
  return {
    userId: session.user.id,
    agencyId: null,
    businessId: null,
    isSuperadmin: true,
  };
}

export interface AdminSupportInboxRow {
  id: string;
  orgKind: "agency" | "business";
  orgId: string;
  orgName: string;
  subject: string | null;
  status: string;
  lastMessageAt: string;
  lastPreview: string | null;
  unreadCount: number;
  openedById: string;
  openedByName: string;
  createdAt: string;
}

/** Inbox in triage order (waiting_tsp → unread → recent) with org + opener
 *  names resolved for the list and context panel. */
export async function listSupportInboxAction(): Promise<Result<AdminSupportInboxRow[]>> {
  const actor = await requireSuperAdminActor();
  try {
    const rows = await listMyConversations(actor);
    const agencyIds = [...new Set(rows.map((r) => r.agencyId).filter((v): v is string => !!v))];
    const businessIds = [...new Set(rows.map((r) => r.businessId).filter((v): v is string => !!v))];
    const userIds = [...new Set(rows.map((r) => r.openedById))];
    const [agencies, businesses, users] = await Promise.all([
      agencyIds.length ? prisma.agency.findMany({ where: { id: { in: agencyIds } }, select: { id: true, name: true } }) : [],
      businessIds.length ? prisma.progressionBusiness.findMany({ where: { id: { in: businessIds } }, select: { id: true, name: true } }) : [],
      userIds.length ? prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } }) : [],
    ]);
    const agencyName = new Map(agencies.map((a) => [a.id, a.name]));
    const businessName = new Map(businesses.map((b) => [b.id, b.name]));
    const userName = new Map(users.map((u) => [u.id, u.name]));
    return {
      ok: true,
      data: rows.map((r) => ({
        id: r.id,
        orgKind: r.agencyId ? ("agency" as const) : ("business" as const),
        orgId: r.agencyId ?? r.businessId ?? "",
        orgName: r.agencyId
          ? agencyName.get(r.agencyId) ?? "Unknown agency"
          : businessName.get(r.businessId ?? "") ?? "Unknown business",
        subject: r.subject,
        status: r.status,
        lastMessageAt: r.lastMessageAt.toISOString(),
        lastPreview: r.lastPreview,
        unreadCount: r.unreadCount,
        openedById: r.openedById,
        openedByName: userName.get(r.openedById) ?? "Unknown user",
        createdAt: r.createdAt.toISOString(),
      })),
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't load the inbox." };
  }
}

export async function getSupportConversationAdminAction(
  conversationId: string,
): Promise<Result<SupportConversationDetail | null>> {
  const actor = await requireSuperAdminActor();
  try {
    const detail = await getConversation(actor, conversationId);
    if (detail) await markRead(actor, conversationId);
    return { ok: true, data: detail };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't load the conversation." };
  }
}

export async function sendSupportReplyAction(input: {
  conversationId: string;
  body: string;
  clientMsgId?: string;
}): Promise<Result<SupportMessageRow>> {
  const actor = await requireSuperAdminActor();
  try {
    const message = await sendMessage(actor, {
      conversationId: input.conversationId,
      body: input.body,
      clientMsgId: input.clientMsgId ?? null,
    });
    return { ok: true, data: message };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't send — try again." };
  }
}

export async function resolveSupportConversationAction(conversationId: string): Promise<Result<null>> {
  const actor = await requireSuperAdminActor();
  try {
    await resolveConversation(actor, conversationId);
    await recordAdminActionSafe({
      adminUserId: actor.userId,
      action: "support_conversation_resolve",
      targetType: "SupportConversation",
      targetId: conversationId,
    });
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't resolve the conversation." };
  }
}

export async function reopenSupportConversationAction(conversationId: string): Promise<Result<null>> {
  const actor = await requireSuperAdminActor();
  try {
    await reopenConversation(actor, conversationId);
    await recordAdminActionSafe({
      adminUserId: actor.userId,
      action: "support_conversation_reopen",
      targetType: "SupportConversation",
      targetId: conversationId,
    });
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't reopen the conversation." };
  }
}
