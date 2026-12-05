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
      transactionId: args.transactionId,
      agencyId: args.agencyId ?? null,
      type: "outbound",
      method: "email",
      channel: "email",
      purpose: "chase",
      status,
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
