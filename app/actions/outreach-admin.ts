"use server";

// Growth → Inbox superadmin actions (Business OS Batch 6 §3.2). The ONLY
// write path out of a parked `uncertain` outreach submission: the founder
// attests to what the mailbox actually shows, with a recorded note. No
// automatic timeout may do this — see reconcileUncertainSends.

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { redirect } from "next/navigation";
import { commandDb } from "@/lib/command/prisma";
import { resolveUncertainSend, outreachMailboxAddress, syncOutreachMailbox, type UncertainResolution } from "@/lib/outreach/graph-dispatch";
import { createLiveGraphMailClient } from "@/lib/integrations/outlook/graph-mail-client";
import {
  sendProspectReply,
  repliesEnabled,
  deriveReplyState,
  failedReplyLedgerMarker,
  REPLY_TEMPLATE_KEY,
  type ReplyDisplayState,
} from "@/lib/outreach/reply-send";
import { getLedgerMessageContent } from "@/lib/outreach/message-content";
import {
  buildReplySuggestionContext,
  suggestReply,
  createLiveReplyGenerator,
  type ReplySuggestionContext,
  type ReplySuggestionBasis,
} from "@/lib/outreach/reply-suggest";

async function requireSuperAdmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) redirect("/dashboard");
  return session;
}

export async function resolveUncertainSendAction(
  prospectEmailId: string,
  outcome: UncertainResolution["outcome"],
  note: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSuperAdmin();
  if (outcome !== "confirmed_sent" && outcome !== "confirmed_not_sent") {
    return { ok: false, error: "Unknown resolution." };
  }
  const res = await resolveUncertainSend(commandDb, prospectEmailId, { outcome, note });
  if (!res.ok) return res;
  revalidatePath("/command/growth");
  return { ok: true };
}

// ─── Outreach connection workflow (Business OS Batch 8E) ─────────────────────
// Self-serve connection management from Growth → Inbox. Connect/reconnect go
// through /api/integrations/outlook/connect-outreach (OAuth redirect); these
// actions cover the two non-OAuth affordances: disconnect and the manual
// first sync. Neither touches campaign dispatch or reply sending — the
// activation switches (OUTREACH_DISPATCH_ENABLED / OUTREACH_REPLIES_ENABLED)
// are untouched and the sync path sends nothing by construction.

/**
 * Removes the outreach connection (stored member credential + tokens).
 * Scoped to purpose:"outreach" ONLY — filing connections are structurally out
 * of reach of this filter. NOTE (honest consequence, restated in the UI
 * confirm): OutreachMailboxMessage rows cascade with the connection, so the
 * reconciliation ledger for this mailbox is removed too; facts already folded
 * into prospects (contacted/replied/opted-out stamps) are kept.
 */
export async function disconnectOutreachMailboxAction(): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSuperAdmin();
  const res = await commandDb.outlookConnection.deleteMany({ where: { purpose: "outreach" } });
  revalidatePath("/command/growth");
  if (res.count === 0) return { ok: false, error: "No outreach connection to disconnect." };
  return { ok: true };
}

/**
 * Manual first sync (and manual re-sync when stale). The mailbox sync normally
 * runs inside the gated dispatch cycle, which the kill-switch blocks while
 * dispatch is off — so a freshly connected mailbox would otherwise sit at
 * "never synced" with no honest way forward. syncOutreachMailbox is read-only
 * mailbox ingestion (folder deltas → reconciliation ledger): it NEVER creates
 * or sends drafts, so running it with dispatch off changes nothing about
 * sending. It is deliberately NOT runGraphDispatchCycle.
 */
export async function runOutreachFirstSyncAction(): Promise<
  { ok: true; ingestedInbox: number; ingestedSent: number } | { ok: false; error: string }
> {
  await requireSuperAdmin();
  const client = createLiveGraphMailClient();
  if (!client) {
    return { ok: false, error: "blocked: graph_client_not_configured (outreach mailbox or credential missing)" };
  }
  const res = await syncOutreachMailbox(commandDb, client);
  revalidatePath("/command/growth");
  if (!res.ok) return { ok: false, error: `sync failed: ${res.error}` };
  return { ok: true, ingestedInbox: res.ingestedInbox, ingestedSent: res.ingestedSent };
}

// ─── Growth inbox response workflow (Business OS Batch 6C) ───────────────────
// Conversational replies from the Command Centre: open the thread, optionally
// pre-fill an AI suggestion, then EXPLICITLY approve and send through the
// shared outreach mailbox. Gated to superadmin; the engine (reply-send.ts)
// enforces its own fail-closed gates on top — the activation switch
// (OUTREACH_REPLIES_ENABLED), suppression, duplicate claim, connection health.

// Fill in actual inbound message content for a built context: cache-or-fetch
// per inbound message (sanitised server-side by message-content.ts; the live
// Graph client is null locally → honest unavailable). Mutates and returns the
// context's thread content states.
async function hydrateThreadContent(context: ReplySuggestionContext): Promise<ReplySuggestionContext> {
  const client = createLiveGraphMailClient();
  for (const m of context.thread) {
    if (m.direction !== "inbound") continue;
    if (m.content?.state === "available") continue; // already cached
    const res = await getLedgerMessageContent(commandDb, client, m.ledgerMessageId);
    m.content = res.available
      ? { state: "available", text: res.bodyText, htmlSanitised: res.bodyHtmlSanitised }
      : { state: "unavailable", reason: res.reason };
  }
  return context;
}

// The reply row this ledger message is linked to: the held claim's row, or —
// when a failed attempt released its claim — the latest attempt found via its
// [ledger:<id>] failReason marker (reply-send.ts). Plus the Sent Items
// confirmation fact for deriveReplyState.
async function lookupReplyEvidence(ledger: { id: string; respondedAt: Date | null; respondedByEmailId: string | null }) {
  const select = { id: true, sendState: true, sgMessageId: true, acceptedAt: true, failReason: true } as const;
  let linked = ledger.respondedByEmailId
    ? await commandDb.prospectEmail.findFirst({ where: { id: ledger.respondedByEmailId }, select })
    : null;
  if (!linked) {
    linked = await commandDb.prospectEmail.findFirst({
      where: {
        templateKey: REPLY_TEMPLATE_KEY,
        sendState: "failed_before_acceptance",
        failReason: { contains: failedReplyLedgerMarker(ledger.id) },
      },
      orderBy: { dispatchStartedAt: "desc" },
      select,
    });
  }
  const mailboxConfirmed = linked?.sgMessageId
    ? !!(await commandDb.outreachMailboxMessage.findFirst({
        where: { folder: "sentitems", providerMessageId: linked.sgMessageId },
        select: { id: true },
      }))
    : false;
  const state: ReplyDisplayState = deriveReplyState(ledger, linked, mailboxConfirmed);
  return { linked, mailboxConfirmed, state };
}

export type InboxThread = {
  ok: true;
  context: ReplySuggestionContext;
  /** The single derived truth about this message's reply status (reply-send.ts). */
  state: ReplyDisplayState;
  respondedAt: Date | null;
  /** The linked (or latest failed) reply attempt, when one exists. */
  reply: { prospectEmailId: string; sendState: string | null; failReason: string | null; acceptedAt: Date | null } | null;
  repliesEnabled: boolean;
  suggestionAvailable: boolean;
  mailbox: string | null;
};

export async function getInboxThreadAction(
  ledgerMessageId: string,
): Promise<InboxThread | { ok: false; error: string }> {
  await requireSuperAdmin();
  const context = await buildReplySuggestionContext(commandDb, ledgerMessageId);
  if (!context) return { ok: false, error: "Message not found or not an incoming message." };
  await hydrateThreadContent(context);
  const ledger = await commandDb.outreachMailboxMessage.findFirst({
    where: { id: ledgerMessageId },
    select: { id: true, respondedAt: true, respondedByEmailId: true },
  });
  if (!ledger) return { ok: false, error: "Message not found." };
  const { linked, state } = await lookupReplyEvidence(ledger);
  return {
    ok: true,
    context,
    state,
    respondedAt: ledger.respondedAt,
    reply: linked
      ? { prospectEmailId: linked.id, sendState: linked.sendState, failReason: linked.failReason, acceptedAt: linked.acceptedAt }
      : null,
    repliesEnabled: repliesEnabled(),
    suggestionAvailable: createLiveReplyGenerator() !== null,
    mailbox: outreachMailboxAddress(),
  };
}

export async function suggestInboxReplyAction(
  ledgerMessageId: string,
): Promise<{ ok: true; text: string; basis: ReplySuggestionBasis } | { ok: false; error: string }> {
  await requireSuperAdmin();
  const context = await buildReplySuggestionContext(commandDb, ledgerMessageId);
  if (!context) return { ok: false, error: "Message not found or not an incoming message." };
  // Use the prospect's ACTUAL words when they can be had (cache-or-fetch);
  // otherwise the context says subjects-only and the result's basis labels it.
  await hydrateThreadContent(context);
  // The suggestion is only a composer pre-fill — it is never stored and never
  // sent; sending happens solely through sendInboxReplyAction's explicit
  // approval path.
  const res = await suggestReply(createLiveReplyGenerator(), context);
  if (!res.ok) return { ok: false, error: res.reason };
  return { ok: true, text: res.text, basis: res.basis };
}

export async function sendInboxReplyAction(
  ledgerMessageId: string,
  body: string,
  followUpInDays?: number,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSuperAdmin();
  // Activation first: the dedicated replies switch is the clearest honest
  // refusal, and it must win even when the Graph client is also unconfigured.
  if (!repliesEnabled()) {
    return { ok: false, error: "blocked: replies_disabled (OUTREACH_REPLIES_ENABLED !== 'true')" };
  }
  const client = createLiveGraphMailClient();
  if (!client) {
    return { ok: false, error: "blocked: graph_client_not_configured (outreach mailbox or credential missing)" };
  }
  const res = await sendProspectReply(commandDb, client, { ledgerMessageId, body, followUpInDays });
  revalidatePath("/command/growth");
  if (!res.ok) return { ok: false, error: `blocked: ${res.blocked}` };
  return { ok: true };
}
