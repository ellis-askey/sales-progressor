// Chase-send logging for the enquiries-chase experiment (Command Centre board).
// One row per chase email sent, later stamped with whether the recipient opened
// their link and what they did. Kept tiny and fire-and-forget so it can never
// break a send or a page render.

import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient, OutboundStatus } from "@prisma/client";

type Db = Prisma.TransactionClient | PrismaClient;
type Kind = "raise" | "reply_loop" | "milestone";
type Recipient = "buyer" | "seller_solicitor" | "buyer_solicitor";
type SolicitorRecipient = "seller_solicitor" | "buyer_solicitor";
type ResponseType = "update" | "date" | "confirm";

// Map a solicitor-page side to the recipient enum.
export function recipientForSide(side: "vendor" | "purchaser"): SolicitorRecipient {
  return side === "vendor" ? "seller_solicitor" : "buyer_solicitor";
}

export async function logChaseSend(
  args: { transactionId: string; kind: Kind; recipient: Recipient; recipientName?: string | null },
  db: Db = prisma,
): Promise<void> {
  await db.chaseSend.create({
    data: {
      transactionId: args.transactionId,
      kind: args.kind,
      recipient: args.recipient,
      recipientName: args.recipientName ?? null,
    },
  });
}

// Log a sent chase email to the file's INTERNAL activity timeline — the same
// OutboundMessage feed the manual "log an email" writes to, so a chase shows on
// the file exactly like an email we typed ourselves. Internal only:
// visibleToClient stays false, so it never surfaces on the client portal. This
// mirrors how the solicitor-confirm chase records its sends. Fire-and-forget:
// callers wrap it in .catch() so it can never break a send.
export async function logEnquiryChaseComm(
  args: {
    // Pre-generated OutboundMessage id. Passed so the row's id matches the
    // `outboundMessageId` the send advertised to SendGrid (customArgs), which is
    // the key the delivery/bounce webhook joins events back on (§F). Omit → a
    // fresh cuid is generated as before.
    id?: string;
    transactionId: string;
    agencyId?: string | null;
    subject: string;
    body: string;
    // The exact rendered HTML that was sent, stored so the enquiries chase-history
    // timeline can show a true-to-inbox preview of the chase. Optional — falls
    // back to a plain-text render of `body` when absent.
    html?: string | null;
    // The real From used at send time ("Name <email>"), stored so "view email"
    // shows who it actually came from rather than today's brand (critique #298B).
    fromEmail?: string | null;
    recipientEmail: string;
    recipientName?: string | null;
    createdById?: string | null;
    sentAt?: Date;
    // Deterministic outbound Message-ID set as the send's Message-ID header, so an
    // inbound reply can be matched to this chase. Capture-only; null when absent.
    internetMessageId?: string | null;
    // Delivery status to record. Defaults to "sent" (the ordinary live send). The MCP path passes
    // "queued" when a staging-intercepted send was HELD (nothing left for SendGrid), so correspondence
    // + chase history represent it accurately without claiming an external delivery that never happened.
    status?: OutboundStatus;
    // audit 8.4: true when this is a mailto handoff ("Open in my email"), so the
    // timeline can label it "Opened in your email" / delivery unconfirmed instead
    // of a confirmed send, while still keeping the record visible.
    externalHandoff?: boolean;
  },
  db: Db = prisma,
): Promise<void> {
  const at = args.sentAt ?? new Date();
  const status = args.status ?? "sent";
  // A HELD / queued chase (status "queued" — e.g. the MCP staging delivery intercept) never left the
  // pipeline, so it has NO send timestamp. Stamping sentAt on it would make the activity feed — which
  // derives delivery state from sentAt — report an intercepted email as "sent" (Phase 2 defect 3).
  // Keep createdAt (the record genuinely exists now) but leave sentAt null for anything not actually
  // sent, so an intercepted send is never represented as sent / accepted / delivered. An ordinary live
  // send (status "sent", the UI default) is unchanged.
  const sentAt = status === "sent" ? at : null;
  await db.outboundMessage.create({
    data: {
      id: args.id ?? undefined,
      transactionId: args.transactionId,
      agencyId: args.agencyId ?? null,
      type: "outbound",
      method: "email",
      channel: "email",
      purpose: "chase",
      status,
      externalHandoff: args.externalHandoff ?? false,
      isAutomated: true,
      visibleToClient: false, // internal record only — never on the client portal
      recipientEmail: args.recipientEmail,
      recipientName: args.recipientName ?? undefined,
      subject: args.subject,
      content: args.body,
      sentEmailHtml: args.html ?? null,
      sentFromEmail: args.fromEmail ?? null,
      contactIds: [],
      createdById: args.createdById ?? undefined,
      createdByRole: "system",
      sentAt,
      createdAt: at,
      internetMessageId: args.internetMessageId ?? null,
      // This helper is called only from the enquiry chase paths (raise + reply
      // loop), so every row it writes is an enquiry chase.
      isEnquiryChase: true,
    },
  });
}

// Audit §2 — the PRE-SEND operation record (claim-first reliability). Written
// BEFORE sendChainEmail so that (a) EVERY attempt — including a manual uncertain
// send and each uncertain message in a mixed-recipient batch — is durably
// recorded, and (b) a SendGrid delivery/bounce webhook arriving before we
// finalise still matches an existing row (§2.2/§2.3). id = the obmId the send
// advertises to SendGrid (customArgs.outboundMessageId), so the webhook joins
// delivery events to THIS row. status "queued" with sentAt null (see
// logEnquiryChaseComm) — never read as a confirmed send until marked "sent".
// Internal only (contactIds [], visibleToClient false). Thin wrapper over
// logEnquiryChaseComm so the row shape stays in one place.
export async function createEnquiryChaseRecord(
  args: {
    id: string;
    transactionId: string;
    agencyId?: string | null;
    subject: string;
    body: string;
    html?: string | null;
    fromEmail?: string | null;
    recipientEmail: string;
    recipientName?: string | null;
    createdById?: string | null;
    internetMessageId?: string | null;
  },
  db: Db = prisma,
): Promise<void> {
  await logEnquiryChaseComm({ ...args, status: "queued" }, db);
}

// Flip a pre-created "queued" chase record to "sent" once the provider accepts
// the send (2xx): queued → sent, stamping sentAt so the activity feed reads it
// as a real send. §F's delivery webhook then advances it delivered/bounced.
// Guarded on `status: "queued"` so if the webhook already raced the row forward
// to delivered/bounced/opened we never clobber it back to "sent"; and updateMany
// (not update) so a missing row — e.g. the pre-create failed — no-ops instead of
// throwing and breaking the send flow. Matched by the obmId.
export async function markEnquiryChaseSent(id: string, sentAt: Date, db: Db = prisma): Promise<void> {
  await db.outboundMessage.updateMany({ where: { id, status: "queued" }, data: { status: "sent", sentAt } });
}

// Flip a pre-created "queued" chase record to "failed" when the provider ANSWERED
// non-2xx (classifyChainSendError "not_sent", i.e. a 4xx): the email did NOT go
// out. queued → failed, stamping failedAt. Guarded on `status: "queued"` (same
// no-clobber reasoning) and matched by the obmId. An UNCERTAIN outcome (5xx /
// transport) deliberately does NOT call this — the row is LEFT "queued" as the
// durable unconfirmed record the webhook may still resolve.
export async function markEnquiryChaseFailed(id: string, failedAt: Date, reason?: string | null, db: Db = prisma): Promise<void> {
  await db.outboundMessage.updateMany({ where: { id, status: "queued" }, data: { status: "failed", failedAt, failureReason: reason ?? null } });
}

// Audit §2.3 — raise the file owner to verify an UNCERTAIN enquiry send. The
// durable OutboundMessage is created BEFORE the send (createEnquiryChaseRecord)
// and LEFT "queued" on an uncertain outcome, so this does NOT create a row — it
// only raises the owner bell (the cron retains its claim, blocking a resend
// until a human resolves it). No-op when ownerId is null (no one to raise to).
// Never throws. Defaults the bell type to the reply-loop stalled type; the raise
// cron passes "enquiries_raise_stalled".
export async function notifyUncertainEnquirySend(
  args: {
    transactionId: string;
    ownerId?: string | null;
    address: string;
    // Human-readable "who the chase was to" (firm/handler) for the bell copy.
    solicitorLabel?: string | null;
    side?: "seller" | "buyer";
    notificationType?: string;
  },
  db: Db = prisma,
): Promise<void> {
  if (!args.ownerId) return;
  try {
    await db.notification.create({
      data: {
        userId: args.ownerId,
        type: args.notificationType ?? "enquiries_stalled",
        transactionId: args.transactionId,
        payload: {
          address: args.address,
          ...(args.side ? { side: args.side } : {}),
          message: `A chase to ${args.solicitorLabel ?? "the solicitor"} for ${args.address} may not have sent. Worth checking before we try it again.`,
          // Lets a surface distinguish this from an ordinary stall without
          // changing the shared payload the existing renderer reads.
          uncertainSend: true,
        },
      },
    });
  } catch (err) {
    console.error(`[enquiry-chase] uncertain notify failed for ${args.transactionId}:`, err);
  }
}

// Stamp the most recent still-unopened send to this recipient as opened.
export async function markChaseOpened(transactionId: string, recipient: SolicitorRecipient): Promise<void> {
  const latest = await prisma.chaseSend.findFirst({
    where: { transactionId, recipient, openedAt: null },
    orderBy: { sentAt: "desc" },
    select: { id: true },
  });
  if (latest) await prisma.chaseSend.update({ where: { id: latest.id }, data: { openedAt: new Date() } });
}

// Stamp the most recent un-responded send to this recipient with the action
// taken (also records the open, since acting implies opening).
export async function markChaseResponded(
  transactionId: string,
  recipient: SolicitorRecipient,
  responseType: ResponseType,
): Promise<void> {
  const latest = await prisma.chaseSend.findFirst({
    where: { transactionId, recipient, respondedAt: null },
    orderBy: { sentAt: "desc" },
    select: { id: true, openedAt: true },
  });
  if (latest) {
    await prisma.chaseSend.update({
      where: { id: latest.id },
      data: { respondedAt: new Date(), responseType, openedAt: latest.openedAt ?? new Date() },
    });
  }
}
