import type { Prisma } from "@prisma/client";

// The drain stamps sentAt to retire a suppressed row. Preserve the original
// timestamp for history and never put that row back on the delivery queue.
// Include SQL NULL explicitly. A successful send may also retain a retry note.
export const excludeSuppressed = {
  OR: [{ errorMessage: null }, { NOT: { errorMessage: { startsWith: "suppressed:" } } }],
} satisfies Prisma.OutboundEmailQueueWhereInput;

export function withheldReason(message: string | null | undefined) {
  if (!message?.startsWith("suppressed:")) return null;
  switch (message) {
    case "suppressed:unsubscribed": return "Recipient opted out or email unavailable";
    case "suppressed:step_confirm_paused": return "Milestone emails paused";
    case "suppressed:paused": return "Emails paused";
    default: return "Delivery withheld";
  }
}

export const deliveryFields = {
  sentAt: true, deliveredAt: true, bouncedAt: true, blockedAt: true, errorAt: true, errorMessage: true,
} as const;

export function queueDelivery(row: Prisma.OutboundEmailQueueGetPayload<{ select: typeof deliveryFields }>) {
  const reason = withheldReason(row.errorMessage);
  if (reason) return { status: "Not sent", reason };
  if (row.errorAt && row.errorMessage?.startsWith("Cancelled")) return { status: "Cancelled", reason: null };
  const status = row.errorAt ? "Errored" : row.bouncedAt ? "Bounced" : row.blockedAt ? "Blocked"
    : row.deliveredAt ? "Delivered" : row.sentAt ? "Sent" : "Pending";
  return { status, reason: null };
}
