import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { fileReply, FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { currentSale, reviewSaleChange, type SaleClient } from "./mcp-reviewed-sale";
import { forRound, milestoneScopeWhere } from "./milestone-scope";
import { evaluateTransactionReminders } from "./reminders";

const base = z.object({ saleRef: z.string().min(1), milestoneCode: z.literal("PM13") });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s => {
  const d = new Date(s);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s && d.getUTCFullYear() > 0;
});
const change = z.discriminatedUnion("operation", [
  base.extend({ operation: z.literal("expect_searches"), newDate: day }).strict(),
  base.extend({ operation: z.literal("clear_searches") }).strict(),
]);
const unavailable = () => new FileRefusal("Check the current buyer and the open search results step in TSP.");

// Mirrors the PM13 control on the agent milestone row. Only the expected date
// can be changed. No milestone, email, diary appointment or notification is created.
export async function reviewSearchDate(ctx: SaleClient, args: Record<string, unknown>, execute: boolean) {
  const { approvalRef, ...input } = args;
  const parsed = change.safeParse(input);
  if (!parsed.success || (execute && (typeof approvalRef !== "string" || !approvalRef))) {
    return fileReply("Choose PM13 and either a valid expected date (YYYY-MM-DD) or a separate clear request. Approve each in TSP.",
      execute ? { executed: false } : { applicable: false });
  }
  const request = parsed.data;
  const next = request.operation === "expect_searches" ? request.newDate : null;
  const result = await reviewSaleChange(ctx, "manage_booking", request, execute ? String(approvalRef) : undefined, async (db, fresh) => {
    const { sale } = await currentSale(db, fresh, request.saleRef);
    if (sale.status !== "active" && sale.status !== "on_hold") throw unavailable();
    const scope = forRound(sale.activeBuyerRoundId, sale.id);
    const rows = await db.milestoneCompletion.findMany({
      where: { transactionId: sale.id, AND: [milestoneScopeWhere(scope),
        { milestoneDefinition: { code: "PM13", side: "purchaser" } }] },
      select: { id: true, buyerRoundId: true, expectedDate: true, state: true, updatedAt: true }, take: 2,
    });
    const current = rows[0];
    if (rows.length !== 1 || current.state !== "available" || current.buyerRoundId !== sale.activeBuyerRoundId) throw unavailable();
    const previous = current.expectedDate?.toISOString().slice(0, 10) ?? null;
    if (previous === next) throw new FileRefusal("The expected date is already set that way. No change needed.");
    return {
      heading: next ? "Set when searches are expected back" : "Clear when searches are expected back",
      rows: [{ label: "Sale", value: sale.propertyAddress }, { label: "Step", value: "Buyer’s search results" },
        { label: "Currently expected", value: previous ?? "No date" }, { label: "New expectation", value: next ?? "No date" }],
      body: "This changes the date shown in the client portal. TSP will recheck reminders using its normal rules. A snooze or earlier chase can keep the existing follow-up. This does not confirm that searches have arrived or send a message.",
      state: { sale, current },
      save: async () => {
        const changed = await db.milestoneCompletion.updateMany({
          where: { id: current.id, transactionId: sale.id, buyerRoundId: sale.activeBuyerRoundId, state: "available",
            updatedAt: current.updatedAt, expectedDate: current.expectedDate },
          data: { expectedDate: next ? new Date(next) : null },
        });
        if (changed.count !== 1) throw unavailable();
        return { note: next ? "Expected search results date saved." : "Expected search results date cleared.",
          result: { expectedDate: next, confirmed: false } };
      },
    };
  });
  if (execute) {
    const outcome = JSON.parse(result.content[1].text);
    if (outcome.executed) {
      let refreshed = true;
      try { await evaluateTransactionReminders(request.saleRef); } catch { refreshed = false; }
      try {
        revalidatePath("/agent/transactions/" + request.saleRef, "page");
        revalidatePath("/agent/transactions/" + request.saleRef + "/milestones", "page");
        revalidatePath("/transactions/" + request.saleRef, "page");
      } catch { /* No Next cache in the standalone harness. */ }
      return fileReply(result.content[0].text + (refreshed ? " TSP checked the reminder rules." :
        " Check the reminder in TSP. The date was saved but the reminder check failed."), { ...outcome, refreshed });
    }
  }
  return result;
}
