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
  setConversationKind,
  linkFeedbackToConversation,
  unlinkFeedbackFromConversation,
  linkExceptionToConversation,
  unlinkExceptionFromConversation,
  listOrgFeedbackForConversation,
  listOrgConversationHistory,
  type SupportActor,
  type SupportConversationDetail,
  type SupportMessageRow,
} from "@/lib/services/support/service";
import { verifySupportAttachmentsUploaded } from "@/lib/services/support/attachments";
import type { SupportAttachmentInput } from "@/lib/services/support/attachment-rules";
import {
  listCurrentSupportLinkableExceptions,
  type SupportLinkableException,
} from "@/lib/command/support-exceptions";
import {
  prepareSupportDraftIfDue,
  invalidateSupportDraft,
  type SupportDraftState,
} from "@/lib/services/support/drafts";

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
  kind: string;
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
        kind: r.kind,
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

/** The draft state as the workspace renders it (M3). Dates as ISO strings,
 *  matching the rest of the admin payloads. */
export interface AdminSupportDraftView {
  status: "none" | "preparing" | "ready" | "stale" | "failed";
  body: string;
  basedOnMessageId: string | null;
  preparedAt: string | null;
  error: string | null;
}

/** M4: context-panel payloads (dates as ISO strings like the inbox rows). */
export interface AdminSupportFeedbackRow {
  id: string;
  category: string;
  summary: string;
  status: string;
  createdAt: string;
  linked: boolean;
}

export interface AdminSupportHistoryRow {
  id: string;
  subject: string | null;
  kind: string;
  status: string;
  lastMessageAt: string;
  lastPreview: string | null;
}

export interface AdminSupportConversationDetail extends SupportConversationDetail {
  draft: AdminSupportDraftView;
  /** The org's existing feedback, newest 5, read-only (M4 — doc 07 §7). */
  orgFeedback: AdminSupportFeedbackRow[];
  /** The org's other recent conversations with status chips (M4 history). */
  orgHistory: AdminSupportHistoryRow[];
}

const NO_DRAFT: AdminSupportDraftView = {
  status: "none",
  body: "",
  basedOnMessageId: null,
  preparedAt: null,
  error: null,
};

function toDraftView(state: SupportDraftState): AdminSupportDraftView {
  return {
    status: state.status,
    body: state.body,
    basedOnMessageId: state.basedOnMessageId,
    preparedAt: state.preparedAt ? state.preparedAt.toISOString() : null,
    error: state.error,
  };
}

export async function getSupportConversationAdminAction(
  conversationId: string,
): Promise<Result<AdminSupportConversationDetail | null>> {
  const actor = await requireSuperAdminActor();
  try {
    const detail = await getConversation(actor, conversationId);
    if (!detail) return { ok: true, data: null };
    await markRead(actor, conversationId, undefined, detail.messages.at(-1)?.id ?? null);
    // M3: every fetch/poll also makes sure a suggested reply is prepared (or
    // being prepared) once the debounce has passed — so the draft is usually
    // WAITING by the time the founder opens the thread. Awaited-with-catch:
    // drafting can never block or break reading the conversation.
    const draft = await prepareSupportDraftIfDue(conversationId, { force: false }).catch(() => null);
    // M4 context panel: the org's existing feedback + its other recent
    // conversations. Each degrades independently to empty — context can never
    // block reading the thread.
    const [orgFeedback, orgHistory] = await Promise.all([
      listOrgFeedbackForConversation(actor, conversationId).catch(
        () => [] as Awaited<ReturnType<typeof listOrgFeedbackForConversation>>,
      ),
      listOrgConversationHistory(actor, conversationId).catch(
        () => [] as Awaited<ReturnType<typeof listOrgConversationHistory>>,
      ),
    ]);
    return {
      ok: true,
      data: {
        ...detail,
        draft: draft ? toDraftView(draft) : NO_DRAFT,
        orgFeedback: orgFeedback.map((f) => ({
          id: f.id,
          category: f.category,
          summary: f.summary,
          status: f.status,
          createdAt: f.createdAt.toISOString(),
          linked: f.linked,
        })),
        orgHistory: orgHistory.map((h) => ({
          id: h.id,
          subject: h.subject,
          kind: h.kind,
          status: h.status,
          lastMessageAt: h.lastMessageAt.toISOString(),
          lastPreview: h.lastPreview,
        })),
      },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't load the conversation." };
  }
}

/** Manual regeneration (M3): explicitly re-claims even a fresh ready draft and
 *  skips the debounce wait. Superadmin-gated like every action in this file. */
export async function regenerateSupportDraftAction(
  conversationId: string,
): Promise<Result<AdminSupportDraftView>> {
  await requireSuperAdminActor();
  try {
    const draft = await prepareSupportDraftIfDue(conversationId, { force: true, regenerate: true });
    return { ok: true, data: toDraftView(draft) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't prepare a draft." };
  }
}

export async function sendSupportReplyAction(input: {
  conversationId: string;
  body: string;
  clientMsgId?: string;
  attachments?: SupportAttachmentInput[];
}): Promise<Result<SupportMessageRow>> {
  const actor = await requireSuperAdminActor();
  try {
    // M4: attachments on replies ride the same message path as the customer
    // side — confirm the claimed objects landed before recording rows.
    if (input.attachments?.length) {
      const uploadProblem = await verifySupportAttachmentsUploaded(input.attachments);
      if (uploadProblem) return { ok: false, error: uploadProblem };
    }
    const message = await sendMessage(actor, {
      conversationId: input.conversationId,
      body: input.body,
      clientMsgId: input.clientMsgId ?? null,
      attachments: input.attachments ?? [],
    });
    // M3: the reply consumed (or superseded) any prepared draft. Never blocks
    // or breaks the send itself.
    await invalidateSupportDraft(input.conversationId, "tsp_reply").catch(() => {});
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

// ── M4: classification + feedback/incident linking + incident picker ──────────

export async function setSupportKindAction(
  conversationId: string,
  kind: string,
): Promise<Result<null>> {
  const actor = await requireSuperAdminActor();
  try {
    await setConversationKind(actor, conversationId, kind);
    await recordAdminActionSafe({
      adminUserId: actor.userId,
      action: "support_conversation_set_kind",
      targetType: "SupportConversation",
      targetId: conversationId,
      afterValue: { kind },
    });
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't change the kind." };
  }
}

export async function linkSupportFeedbackAction(
  conversationId: string,
  feedbackId: string,
): Promise<Result<null>> {
  const actor = await requireSuperAdminActor();
  try {
    await linkFeedbackToConversation(actor, conversationId, feedbackId);
    await recordAdminActionSafe({
      adminUserId: actor.userId,
      action: "support_feedback_link",
      targetType: "SupportConversation",
      targetId: conversationId,
      afterValue: { feedbackId },
    });
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't link that feedback." };
  }
}

export async function unlinkSupportFeedbackAction(
  conversationId: string,
  feedbackId: string,
): Promise<Result<null>> {
  const actor = await requireSuperAdminActor();
  try {
    await unlinkFeedbackFromConversation(actor, conversationId, feedbackId);
    await recordAdminActionSafe({
      adminUserId: actor.userId,
      action: "support_feedback_unlink",
      targetType: "SupportConversation",
      targetId: conversationId,
      afterValue: { feedbackId },
    });
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't unlink that feedback." };
  }
}

/** Attach an operational-exception id to the conversation. Writes ONLY the
 *  Support tables (the id array + a TSP-side system note) — the incident
 *  itself stays owned by Monitoring, and resolving this conversation never
 *  touches it (doc 07 §7). */
export async function linkSupportExceptionAction(
  conversationId: string,
  exceptionId: string,
): Promise<Result<null>> {
  const actor = await requireSuperAdminActor();
  try {
    await linkExceptionToConversation(actor, conversationId, exceptionId);
    await recordAdminActionSafe({
      adminUserId: actor.userId,
      action: "support_exception_link",
      targetType: "SupportConversation",
      targetId: conversationId,
      afterValue: { exceptionId },
    });
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't link that incident." };
  }
}

export async function unlinkSupportExceptionAction(
  conversationId: string,
  exceptionId: string,
): Promise<Result<null>> {
  const actor = await requireSuperAdminActor();
  try {
    await unlinkExceptionFromConversation(actor, conversationId, exceptionId);
    await recordAdminActionSafe({
      adminUserId: actor.userId,
      action: "support_exception_unlink",
      targetType: "SupportConversation",
      targetId: conversationId,
      afterValue: { exceptionId },
    });
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't unlink that incident." };
  }
}

/** Current open operational exceptions (bounded, Monitoring collectors'
 *  output) for the link picker. Fetched once per conversation open — not on
 *  the poll. Degrades honestly: a failure returns ok:false and the panel
 *  falls back to the already-linked ids. */
export async function getSupportLinkableExceptionsAction(): Promise<
  Result<SupportLinkableException[]>
> {
  await requireSuperAdminActor();
  try {
    return { ok: true, data: await listCurrentSupportLinkableExceptions() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't load current incidents." };
  }
}
