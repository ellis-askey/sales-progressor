import "server-only";
import type { Prisma } from "@prisma/client";

// Overdue is a display state. Its stored status is still sent. A void
// invoice is retained for history and cannot participate in either change.
export function paymentTransition(paid: boolean) {
  if (typeof paid !== "boolean") throw new Error("Choose a payment status.");
  return paid ? "sent" : "paid";
}

// Both callers establish a current owner first. Check the business and the
// expected status in the write itself so a stale request cannot revive a void.
export async function recordClientInvoicePayment(db: Prisma.TransactionClient, businessId: string,
  invoiceId: string, paid: boolean, reviewedAt?: Date) {
  if (!businessId || typeof invoiceId !== "string" || !invoiceId.trim() || typeof paid !== "boolean") return false;
  const result = await db.clientInvoice.updateMany({
    where: { id: invoiceId, progressionBusinessId: businessId, status: paymentTransition(paid),
      ...(reviewedAt ? { updatedAt: reviewedAt } : {}) },
    data: paid ? { status: "paid", paidAt: new Date() } : { status: "sent", paidAt: null },
  });
  return result.count === 1;
}
