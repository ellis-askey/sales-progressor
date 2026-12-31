"use server";

// Support messenger (Business OS Batch 4C, M1) — customer-side server actions.
// Agents (director/negotiator) + progression-business members only; viewers are
// blocked (forbidViewer) and buyers/sellers have no path here at all (/agent/*
// never serves them). The actor is built ENTIRELY from the session — agencyId /
// progressionBusinessId are never accepted from client input (Law 7).

import { requireSession, forbidViewer } from "@/lib/session";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import {
  listMyConversations,
  getConversation,
  startConversation,
  sendMessage,
  markRead,
  unreadCountFor,
  recordSuggestionFeedback,
  type SupportActor,
  type SupportConversationSummary,
  type SupportConversationDetail,
  type SupportMessageRow,
} from "@/lib/services/support/service";
import { verifySupportAttachmentsUploaded } from "@/lib/services/support/attachments";
import type { SupportAttachmentInput } from "@/lib/services/support/attachment-rules";
import {
  createLiveWebPushSender,
  sendSupportPushForMessage,
} from "@/lib/services/support/push";
import { invalidateSupportDraft } from "@/lib/services/support/drafts";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** M2: notify the TSP admin's devices about a customer message. Awaited (so
 *  serverless doesn't kill it mid-flight) but fully swallowed — a push
 *  failure must NEVER break the message send. The service itself only pushes
 *  customer-originated messages and dedupes atomically, so calling this for
 *  any message id is safe. */
async function dispatchSupportPushSafe(messageId: string): Promise<void> {
  try {
    const sender = await createLiveWebPushSender();
    if (sender) await sendSupportPushForMessage(messageId, sender);
  } catch {
    // Swallowed by design: message delivery is the product, push is best-effort.
  }
}

/** Session → actor. Rejects users with no customer org unless superadmin
 *  (internal staff are not customers; superadmin may read for oversight). */
async function requireSupportActor(): Promise<
  | { ok: true; actor: SupportActor; userEmail: string | null; userRole: string | null }
  | { ok: false; error: string }
> {
  const session = await requireSession();
  if (forbidViewer(session)) return { ok: false, error: "Viewers can't use support messaging." };
  const actor: SupportActor = {
    userId: session.user.id,
    agencyId: session.user.agencyId || null,
    businessId: session.user.progressionBusinessId || null,
    isSuperadmin: hasSuperAdminPowers(session),
  };
  if (!actor.agencyId && !actor.businessId && !actor.isSuperadmin) {
    return { ok: false, error: "Support messaging is for agency and progression-business accounts." };
  }
  return {
    ok: true,
    actor,
    userEmail: session.user.email ?? null,
    userRole: session.user.role ?? null,
  };
}

/** M4: attachments ride on a message. The service refuses cross-tenant paths;
 *  here we additionally confirm the claimed objects actually landed in
 *  storage before any rows are recorded (same finalize guard as the document
 *  uploader). Returns a human-facing error or null. */
async function checkAttachmentsUploaded(
  attachments: SupportAttachmentInput[] | undefined,
): Promise<string | null> {
  if (!attachments || attachments.length === 0) return null;
  return verifySupportAttachmentsUploaded(attachments);
}

export async function listSupportConversationsAction(): Promise<Result<SupportConversationSummary[]>> {
  const gate = await requireSupportActor();
  if (!gate.ok) return gate;
  try {
    return { ok: true, data: await listMyConversations(gate.actor) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't load conversations." };
  }
}

export async function getSupportConversationAction(
  conversationId: string,
): Promise<Result<SupportConversationDetail | null>> {
  const gate = await requireSupportActor();
  if (!gate.ok) return gate;
  try {
    return { ok: true, data: await getConversation(gate.actor, conversationId) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't load the conversation." };
  }
}

export async function startSupportConversationAction(input: {
  helpReferral?:string|null;
  subject?: string;
  body: string;
  clientMsgId?: string;
  kind?: string;
  attachments?: SupportAttachmentInput[];
}): Promise<Result<SupportConversationDetail>> {
  const gate = await requireSupportActor();
  if (!gate.ok) return gate;
  try {
    const uploadProblem = await checkAttachmentsUploaded(input.attachments);
    if (uploadProblem) return { ok: false, error: uploadProblem };
    const detail = await startConversation(gate.actor, {
      subject: input.subject ?? null,
      body: input.body,
      clientMsgId: input.clientMsgId ?? null,
      kind: input.kind ?? null,
      attachments: input.attachments ?? [],
    });
    try{
      const {recordEnquiry}=await import("@/lib/help/enquiries");
      await recordEnquiry(gate.actor.userId,input.helpReferral,input.subject??"",input.body);
    }catch{ /* A saved conversation always takes priority over aggregate counts. */ }
    // The opening message is a customer message — notify the admin's devices.
    const firstMessage = detail.messages[0];
    if (firstMessage) await dispatchSupportPushSafe(firstMessage.id);
    // M3: a new customer message supersedes any existing draft (no-op on a
    // brand-new conversation). Generation happens on the admin side only.
    await invalidateSupportDraft(detail.id, "new_customer_message").catch(() => {});
    // M4: a suggestion ALSO lands in the one product-feedback stream (linked
    // both ways via linkedFeedbackIds). Awaited-with-catch — feedback
    // bookkeeping can never break the conversation start.
    if (detail.kind === "suggestion") {
      await recordSuggestionFeedback(gate.actor, detail.id, {
        body: input.body,
        userEmail: gate.userEmail,
        userRole: gate.userRole,
      }).catch(() => {});
    }
    return { ok: true, data: detail };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't start the conversation." };
  }
}

export async function sendSupportMessageAction(input: {
  conversationId: string;
  body: string;
  clientMsgId?: string;
  attachments?: SupportAttachmentInput[];
}): Promise<Result<SupportMessageRow>> {
  const gate = await requireSupportActor();
  if (!gate.ok) return gate;
  try {
    const uploadProblem = await checkAttachmentsUploaded(input.attachments);
    if (uploadProblem) return { ok: false, error: uploadProblem };
    const message = await sendMessage(gate.actor, {
      conversationId: input.conversationId,
      body: input.body,
      clientMsgId: input.clientMsgId ?? null,
      attachments: input.attachments ?? [],
    });
    // Customer messages notify the admin's devices; the push service itself
    // skips TSP-originated sends, so a superadmin using this action is inert.
    await dispatchSupportPushSafe(message.id);
    // M3: any new message supersedes the prepared draft — a customer message
    // means the draft answers stale content; a TSP send means it was consumed.
    // Generation itself happens on the admin side only; never here.
    await invalidateSupportDraft(input.conversationId, "new_customer_message").catch(() => {});
    return { ok: true, data: message };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't send — try again." };
  }
}

export async function markSupportReadAction(conversationId: string, throughMessageId: string): Promise<Result<null>> {
  const gate = await requireSupportActor();
  if (!gate.ok) return gate;
  try {
    if (typeof throughMessageId !== "string" || !throughMessageId) return { ok: false, error: "Message not found" };
    await markRead(gate.actor, conversationId, undefined, throughMessageId);
    return { ok: true, data: null };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't mark as read." };
  }
}

export async function supportUnreadCountAction(): Promise<Result<number>> {
  const gate = await requireSupportActor();
  if (!gate.ok) return gate;
  try {
    return { ok: true, data: await unreadCountFor(gate.actor) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't load unread count." };
  }
}
