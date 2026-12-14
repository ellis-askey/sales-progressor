// Conversational reply engine for the Growth inbox (Business OS Batch 6C,
// state machine corrected in Batch 7 §2.2 correction B).
//
// Sends a founder-approved reply to an inbound prospect message, FROM the
// dedicated shared outreach mailbox, IN the same conversation thread, via the
// draft-first Graph pattern (createReplyDraft → sendDraft). This is a
// CONVERSATION, not campaign dispatch:
//
// - SEPARATE ACTIVATION: OUTREACH_REPLIES_ENABLED gates replies and NOTHING
//   else. The campaign kill-switch (OUTREACH_DISPATCH_ENABLED) is deliberately
//   never read here — enabling replies for a live-pilot conversation can never
//   activate campaign dispatch, and vice versa.
// - NO SENDGRID, NO OTHER MAILBOX: the only transport is the injected
//   GraphMailClient, and every call targets OUTREACH_MAILBOX_ADDRESS.
// - SUPPRESSION IS NEVER BYPASSED: an opted-out or bounced prospect cannot be
//   replied to, even by explicit founder approval.
//
// THE STATE MODEL (correction B — "an attempted, failed or uncertain reply
// must not incorrectly mark a prospect's correspondence as successfully
// answered"):
// - The ATOMIC duplicate-prevention claim is respondedByEmailId, set-if-null
//   (updateMany where respondedByEmailId: null) BEFORE the send attempt,
//   linking the reply's ProspectEmail row the moment it exists. Two sessions
//   approving the same message race here; exactly one proceeds.
// - respondedAt means "a reply was ACCEPTED by the provider". It is stamped
//   ONLY on sendDraft success (or later, by the existing reconciliation /
//   manual-resolution machinery when an uncertain reply resolves to accepted).
//   It is NEVER stamped at claim time.
// - createReplyDraft throws → provably nothing was sent: the ProspectEmail is
//   failed_before_acceptance (failReason carries a [ledger:<id>] marker so the
//   attempt stays findable) and the claim is RELEASED — retry is possible.
// - sendDraft throws → AMBIGUOUS: the ProspectEmail is `uncertain` with the
//   engine's exact UNCERTAIN_SEND:<draftId>:… convention; the claim is KEPT
//   (we may have sent — a second attempt is the duplicate-email path) and
//   respondedAt stays NULL. The EXISTING reconcileUncertainSends /
//   resolveUncertainSend machinery resolves it and stamps respondedAt when it
//   resolves to accepted.
// - deriveReplyState (below) is the single derivation of what a reply row
//   MEANS for display; the UI never re-infers it.
//
// NOTE on gates: connection health is required (exists, !needsReconnect,
// !lastError — paralleling gateDispatchCycle) but there is NO sync-freshness
// requirement and NO warm-up allowance consumption: a conversational reply to
// a prospect who has already written to us is not campaign volume, and the
// human has the thread in front of them — the freshness gate exists to catch
// unseen opt-outs before COLD sends, which this is not.

import { randomUUID } from "crypto";
import type { PrismaClient } from "@prisma/client";
import { outreachMailboxAddress, type GraphMailClient } from "@/lib/outreach/graph-dispatch";

export type ReplySendDb = Pick<
  PrismaClient,
  "outlookConnection" | "outreachMailboxMessage" | "prospectEmail" | "prospect" | "prospectActivity"
>;

/** Reply activation switch — default (unset/anything-else) is OFF. SEPARATE from the campaign kill-switch. */
export function repliesEnabled(): boolean {
  return process.env.OUTREACH_REPLIES_ENABLED === "true";
}

export const REPLY_TEMPLATE_KEY = "growth-inbox-reply";

/**
 * Marker written into a failed reply attempt's failReason so the attempt stays
 * findable AFTER its ledger claim is released (the claim is the only FK-like
 * link, and a released claim is null by design). Placed FIRST in the reason so
 * it survives the 200-char slice.
 */
export function failedReplyLedgerMarker(ledgerMessageId: string): string {
  return `[ledger:${ledgerMessageId}]`;
}

// ---------------------------------------------------------------------------
// Derived display state — the ONE place reply rows are interpreted
// ---------------------------------------------------------------------------

export type ReplyDisplayState =
  | "awaiting_response" // no claim, no failed attempt — nothing has been tried (or a prior attempt was fully released with no trace)
  | "failed" // a known attempt failed BEFORE anything could send — retry available
  | "response_submitting" // claim held, send in flight
  | "uncertain" // claim held, outcome ambiguous — do NOT retry; awaiting evidence or manual resolution
  | "provider_accepted" // provider accepted (202) — NOT yet seen in Sent Items
  | "mailbox_confirmed" // the reply's id was seen in the Sent Items ledger — the sending fact we stand behind
  | "responded_unverified"; // claim held but the linked reply record is missing — do not retry; verify in the mailbox

export type ReplyLedgerLike = { respondedAt: Date | null; respondedByEmailId: string | null };
// sendState is nullable on ProspectEmail (legacy rows) — a null state with a
// held claim is treated as responded_unverified, never as retryable.
export type ReplyEmailLike = { sendState: string | null };

/**
 * Pure derivation of a reply's display state.
 * `linkedProspectEmail` is the row the ledger claim points at, or — when the
 * claim is released — the latest failed attempt found via its
 * [ledger:<id>] failReason marker. `mailboxConfirmed` is "a Sent Items ledger
 * row matching the reply's provider id exists".
 */
export function deriveReplyState(
  ledger: ReplyLedgerLike,
  linkedProspectEmail: ReplyEmailLike | null,
  mailboxConfirmed: boolean,
): ReplyDisplayState {
  if (ledger.respondedByEmailId) {
    if (!linkedProspectEmail) return "responded_unverified";
    // Sent Items presence is the strongest evidence we hold — it wins even if
    // the row's own state hasn't been reconciled yet.
    if (mailboxConfirmed) return "mailbox_confirmed";
    switch (linkedProspectEmail.sendState) {
      case "sending":
        return "response_submitting";
      case "uncertain":
        return "uncertain";
      case "accepted":
        return "provider_accepted";
      case "failed_before_acceptance":
        // Defensive: a failure normally releases the claim; a claim still
        // pointing at a failed row reads as failed (retry needs the release).
        return "failed";
      default:
        return "responded_unverified";
    }
  }
  if (linkedProspectEmail?.sendState === "failed_before_acceptance") return "failed";
  return "awaiting_response";
}

// ---------------------------------------------------------------------------
// The send path
// ---------------------------------------------------------------------------

export type ReplySendResult =
  | { ok: true; prospectEmailId: string; providerMessageId: string }
  | { ok: false; blocked: string };

export type ReplySendArgs = {
  ledgerMessageId: string;
  body: string;
  /** Optional: schedule the prospect's next follow-up this many days out. */
  followUpInDays?: number;
  now?: Date;
};

export async function sendProspectReply(
  db: ReplySendDb,
  client: GraphMailClient,
  args: ReplySendArgs,
): Promise<ReplySendResult> {
  const now = args.now ?? new Date();
  const body = args.body?.trim() ?? "";

  // (a) Replies activation — its own switch; fail closed by default.
  if (!repliesEnabled()) return { ok: false, blocked: "replies_disabled (OUTREACH_REPLIES_ENABLED !== 'true')" };
  if (!body) return { ok: false, blocked: "empty_body" };

  // (b) Explicit mailbox identity — no fallback sender of any kind.
  const mailbox = outreachMailboxAddress();
  if (!mailbox) return { ok: false, blocked: "mailbox_not_configured (OUTREACH_MAILBOX_ADDRESS)" };

  // (c) Connection health (parallel to gateDispatchCycle's checks). No
  // freshness requirement and no allowance consumption — see module docstring.
  const conn = await db.outlookConnection.findFirst({
    where: { purpose: "outreach" },
    select: { id: true, needsReconnect: true, lastError: true },
  });
  if (!conn) return { ok: false, blocked: `no_outreach_connection (member credential for ${mailbox} not connected)` };
  if (conn.needsReconnect) return { ok: false, blocked: "connection_needs_reconnect (auth revoked/expired — fail closed)" };
  if (conn.lastError) return { ok: false, blocked: `connection_error: ${conn.lastError.slice(0, 120)}` };

  // (d) The inbound message being answered.
  const ledger = await db.outreachMailboxMessage.findFirst({
    where: { id: args.ledgerMessageId },
    select: {
      id: true,
      direction: true,
      classification: true,
      providerMessageId: true,
      fromEmail: true,
      subject: true,
      matchedProspectId: true,
      respondedByEmailId: true,
    },
  });
  if (!ledger) return { ok: false, blocked: "ledger_message_not_found" };
  if (ledger.direction !== "inbound") return { ok: false, blocked: "not_inbound (only incoming messages can be replied to)" };
  if (ledger.classification !== "reply") return { ok: false, blocked: `not_a_reply (classification: ${ledger.classification})` };
  if (!ledger.fromEmail) return { ok: false, blocked: "no_sender_address" };
  // Fast path (the atomic claim below is the real guard): a held claim means a
  // reply is in flight, parked uncertain, or already accepted — never retry.
  if (ledger.respondedByEmailId) return { ok: false, blocked: "already_responded (a reply attempt is recorded for this message)" };

  // (e) The prospect — suppression is NEVER bypassed, approval or not.
  if (!ledger.matchedProspectId) return { ok: false, blocked: "prospect_not_matched (triage the message first)" };
  const prospect = await db.prospect.findFirst({
    where: { id: ledger.matchedProspectId },
    select: { id: true, optedOutAt: true, bouncedAt: true },
  });
  if (!prospect) return { ok: false, blocked: "prospect_not_found" };
  if (prospect.optedOutAt) return { ok: false, blocked: "prospect_opted_out" };
  if (prospect.bouncedAt) return { ok: false, blocked: "prospect_bounced" };

  const subject = ledger.subject?.replace(/^(re:\s*)+/i, "").trim() || "(no subject)";

  // (f) Record the reply as a ProspectEmail FIRST, so the claim can link it the
  // moment it exists and every attempt has an auditable row. NO sendDedupeKey —
  // replies are not campaign steps and never collide with the per-step dedupe
  // space. respondedAt is NOT touched here (it means provider acceptance).
  let emailRowId: string;
  try {
    const row = await db.prospectEmail.create({
      data: {
        prospectId: prospect.id,
        toEmail: ledger.fromEmail,
        subject: `Re: ${subject}`,
        body,
        templateKey: REPLY_TEMPLATE_KEY,
        replyToken: randomUUID().replace(/-/g, ""),
        sendState: "sending",
        dispatchStartedAt: now,
      },
      select: { id: true },
    });
    emailRowId = row.id;
  } catch (e) {
    // No ProspectEmail row exists → nothing was attempted → retryable.
    return { ok: false, blocked: `email_record_failed: ${e instanceof Error ? e.message.slice(0, 120) : "unknown"}` };
  }

  // (g) ATOMIC duplicate-prevention claim — respondedByEmailId set-if-null,
  // BEFORE any Graph call. Two sessions racing both created rows above;
  // exactly one links its row here, the other's row is closed out honestly.
  const claim = await db.outreachMailboxMessage.updateMany({
    where: { id: ledger.id, respondedByEmailId: null },
    data: { respondedByEmailId: emailRowId },
  });
  if (claim.count === 0) {
    await db.prospectEmail
      .update({
        where: { id: emailRowId },
        data: {
          sendState: "failed_before_acceptance",
          failReason: `${failedReplyLedgerMarker(ledger.id)} claim lost: another session is answering this message`.slice(0, 200),
        },
      })
      .catch(() => {});
    return { ok: false, blocked: "already_responded" };
  }

  // Release the claim — ONLY valid on failures that provably happened BEFORE
  // the send call (no Graph submission could have occurred). Conditioned on
  // OUR email row id so it can never erase a different session's claim.
  async function releaseClaim(): Promise<void> {
    await db.outreachMailboxMessage
      .updateMany({ where: { id: ledger!.id, respondedByEmailId: emailRowId }, data: { respondedByEmailId: null } })
      .catch(() => {});
  }

  // Draft-first: the reply draft reserves a provider identity (immutable id)
  // in the SAME conversation, before anything can leave the mailbox.
  let draftId: string;
  try {
    const draft = await client.createReplyDraft(mailbox, ledger.providerMessageId, { text: body });
    draftId = draft.id;
  } catch (e) {
    // Failed BEFORE any send attempt — known-not-sent, safe to retry later.
    // The [ledger:<id>] marker keeps the attempt findable after the release.
    await db.prospectEmail
      .update({
        where: { id: emailRowId },
        data: {
          sendState: "failed_before_acceptance",
          failReason: `${failedReplyLedgerMarker(ledger.id)} reply draft failed: ${e instanceof Error ? e.message.slice(0, 150) : "unknown"}`.slice(0, 200),
        },
      })
      .catch(() => {});
    await releaseClaim();
    return { ok: false, blocked: `reply_draft_failed: ${e instanceof Error ? e.message.slice(0, 120) : "unknown"}` };
  }

  try {
    await client.sendDraft(mailbox, draftId);
  } catch (e) {
    // AMBIGUOUS: the provider may have dispatched it. Park as `uncertain` with
    // the engine's EXACT failReason convention (UNCERTAIN_SEND:<draftId>:…) and
    // the draft's immutable id as the provider id, so the existing
    // reconcileUncertainSends + Sent Items matching resolve it unchanged.
    // The claim is KEPT (we may have sent — a second reply is the duplicate
    // path) but respondedAt stays NULL: this message is NOT answered until
    // evidence says so. When reconciliation resolves to accepted it stamps
    // respondedAt (graph-dispatch.ts).
    await db.prospectEmail
      .update({
        where: { id: emailRowId },
        data: {
          sendState: "uncertain",
          sgMessageId: draftId,
          failReason: `UNCERTAIN_SEND:${draftId}:${e instanceof Error ? e.message : String(e)}`.slice(0, 200),
        },
      })
      .catch(() => {});
    return { ok: false, blocked: `uncertain_send (parked for reconciliation; draft ${draftId})` };
  }

  // Provider accepted (202) — the ONLY place the send path stamps respondedAt.
  // NOT recipient delivery; "contacted"/mailbox-confirmed stamping stays a
  // Sent-Items fact via processOutreachInbox.
  const acceptedAt = new Date();
  await db.prospectEmail.update({
    where: { id: emailRowId },
    data: { sendState: "accepted", acceptedAt, sgMessageId: draftId },
  });
  await db.outreachMailboxMessage.update({
    where: { id: ledger.id },
    data: { respondedAt: acceptedAt },
  });
  await db.prospectActivity
    .create({
      data: {
        prospectId: prospect.id,
        type: "reply_sent",
        summary: `Reply sent: Re: ${subject.slice(0, 80)}`,
        metadata: { ledgerMessageId: ledger.id, prospectEmailId: emailRowId },
      },
    })
    .catch(() => {});
  if (typeof args.followUpInDays === "number" && args.followUpInDays > 0) {
    await db.prospect
      .update({
        where: { id: prospect.id },
        data: { nextFollowUpAt: new Date(now.getTime() + args.followUpInDays * 24 * 60 * 60 * 1000) },
      })
      .catch(() => {});
  }

  return { ok: true, prospectEmailId: emailRowId, providerMessageId: draftId };
}
