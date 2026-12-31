import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { currentSale, reviewedState, reviewSaleChange, type SaleDb, type SaleClient, type SaleReview } from "./mcp-reviewed-sale";
import { getBillingAdjustmentsForAgency, respondToInfoRequestOnTx } from "./billing-adjustment";

// Only the exchange fee panel in Steps. No access to other sales, an
// agency ledger, payment information or the Command decision functions.
type Entry = Awaited<ReturnType<typeof getBillingAdjustmentsForAgency>>[number];
const unavailable = () => new FileRefusal("Reopen the sale and check the exchange fee request in Steps.");
const token = (entry: Entry) => hashPayload({ ...entry, createdAt: entry.createdAt.toISOString(),
  statusChangedAt: entry.statusChangedAt?.toISOString() ?? null });
async function panel(db: SaleDb, ctx: SaleClient, saleRef: string) {
  if (ctx.scope.kind !== "agency") throw unavailable();
  const { sale, who } = await currentSale(db, ctx, saleRef);
  if (!who.agencyId || who.agencyId !== sale.agencyId || !ctx.scope.agencyIds.includes(who.agencyId) ||
      who.progressionBusinessId || !["director", "negotiator"].includes(who.role)) throw unavailable();
  const entries = await getBillingAdjustmentsForAgency(db, who.agencyId, sale.id);
  return { entries, sale, who, agencyId: who.agencyId };
}
export async function readExchangeFees(ctx: SaleClient, saleRef: string, offset: number) {
  try {
    const { entries, sale } = await panel(prisma, ctx, saleRef);
    const fresh = await currentSale(prisma, ctx, saleRef);
    if (hashPayload(fresh.sale) !== hashPayload(sale) || fresh.who.agencyId !== sale.agencyId ||
        !["director", "negotiator"].includes(fresh.who.role)) return null;
    const rows = entries.slice(offset, offset + 10).map(e => ({
      status: e.status, amountAtRequestPence: e.snapshotFeeAmountPence, reason: e.reason,
      reply: e.requesterResponse, tspMessage: e.decisionReason, requestedAt: e.createdAt.toISOString(),
      ...(e.status === "approved" ? { outcome: e.resultCreditNoteId ? "credited" : "cleared" } : {}),
      ...(e.status === "info_requested" ? { reviewRef: token(e) } : {}),
    }));
    return { rows, nextOffset: entries.length > offset + rows.length ? offset + rows.length : null };
  } catch (error) {
    if (error instanceof FileRefusal) return null;
    throw error;
  }
}

export const replyDetails = z.object({
  saleRef: z.string().trim().min(1).max(200),
  reviewRef: z.string().min(1).max(150),
  response: z.string().trim().min(1).max(4000),
}).strict();
export type FeeReply = z.infer<typeof replyDetails>;

async function prepare(db: SaleDb, ctx: SaleClient, request: FeeReply): Promise<SaleReview> {
  const { entries, sale, who, agencyId } = await panel(db, ctx, request.saleRef);
  const row = entries.find(e => e.status === "info_requested" && token(e) === request.reviewRef);
  if (!row) throw unavailable();
  return {
    heading: "Reply to TSP about the exchange fee",
    rows: [
      { label: "Property", value: sale.propertyAddress },
      { label: "Fee when requested", value: "£" + (row.snapshotFeeAmountPence/100).toFixed(2) },
      { label: "Original reason", value: row.reason },
      { label: "TSP asked", value: row.decisionReason ?? "Please supply more information." },
      ...(row.requesterResponse ? [{ label: "Previous reply", value: row.requesterResponse }] : []),
      { label: "Effect", value: "Send this reply to TSP and return the request to review. The charge stays unchanged." },
    ],
    body: request.response, bodyLabel: "Your reply to TSP",
    state: { version: request.reviewRef, agencyId, role: who.role, sale },
    feeReply: request,
    save: async () => {
      const result = await respondToInfoRequestOnTx(db, { requestId: row.id, agencyId, userId: who.id, response: request.response });
      if (!result.ok) throw unavailable();
      return { note: "Your reply is with TSP for review. The charge is unchanged.", result: { status: "pending" } };
    },
  };
}

export async function currentFeeReply(ctx: SaleClient, request: FeeReply) {
  return reviewedState(await prepare(prisma, ctx, replyDetails.parse(request))).display;
}
export async function replyToFeeRequest(ctx: SaleClient, request: FeeReply, approvalRef?: string) {
  const input = replyDetails.parse(request);
  const result = await reviewSaleChange(ctx, "reply_to_exchange_fee", input, approvalRef, (db, fresh) => prepare(db, fresh, input));
  if (approvalRef && JSON.parse(result.content[1].text).executed === true) {
    try { revalidatePath("/agent/transactions"); } catch { /* No request cache in standalone checks. */ }
  }
  return result;
}
