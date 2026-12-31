import "server-only";
import { revalidatePath } from "next/cache";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { currentSale, reviewSaleChange, type SaleClient } from "./mcp-reviewed-sale";

type Edit = {
  saleRef: string;
  operation: "edit_hold";
  reason?: string;
  returnDate?: string;
  clear?: "returnDate" | "reason";
  withdrawalReason?: string;
};
const dateText = (time: Date | null) => time?.toISOString().slice(0, 10) ?? "No date set";

// Mirrors extendHoldAction and updateHoldReasonAction. Only the open
// period changes. A hold review date has no automatic resumption effect.
export async function editHold(ctx: SaleClient, input: Edit, approvalRef?: string) {
  const { saleRef, reason, returnDate, clear } = input;
  const reply = await reviewSaleChange(ctx, "change_status", input, approvalRef, async (db, fresh) => {
    if (input.withdrawalReason || [reason, returnDate, clear].filter(v => v !== undefined).length !== 1) {
      throw new FileRefusal("Review one change at a time. Choose the return date or the reason.");
    }
    const { sale } = await currentSale(db, fresh, saleRef);
    if (sale.status !== "on_hold") throw new FileRefusal("The sale is not on hold.");
    const periods = await db.transactionHoldPeriod.findMany({
      where: { transactionId: sale.id, endedAt: null }, orderBy: [{ startedAt: "desc" }, { id: "asc" }],
      select: { id: true, reason: true, startedAt: true, plannedEndAt: true },
    });
    if (!periods.length) throw new FileRefusal("Check the open hold on the sale in TSP.");
    const date = returnDate === undefined ? null : new Date(returnDate);
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(returnDate!) || !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== returnDate || date.getTime() <= Date.now())) {
      throw new FileRefusal("Choose a valid future date in YYYY-MM-DD format.");
    }
    const changingDate = !!date || clear === "returnDate";
    const note = reason?.trim().slice(0, 500) || null;
    if (periods.every(p => changingDate ? p.plannedEndAt?.getTime() === date?.getTime() : p.reason === note)) {
      throw new FileRefusal("That value is already on the hold.");
    }
    const data = changingDate ? { plannedEndAt: date } : { reason: note };
    return {
      heading: changingDate ? "Change the hold review date" : "Change the hold reason",
      rows: [
        { label: "Property", value: sale.propertyAddress },
        ...periods.map(p => ({ label: "Hold from " + dateText(p.startedAt),
          value: [dateText(p.plannedEndAt), p.reason || "No reason recorded"].join(" · ") })),
        changingDate ? { label: "New review date", value: dateText(date) } :
          { label: "New reason", value: note ?? "Clear the reason" },
      ],
      state: { sale, periods },
      body: "The sale stays on hold. This updates all open hold periods. The review date is a prompt to check the sale. It does not restart chasing or contact anyone.",
      async save() {
        const changed = await db.transactionHoldPeriod.updateMany({ where: {
          transactionId: sale.id, endedAt: null, id: { in: periods.map(p => p.id) },
        }, data });
        if (changed.count !== periods.length) throw new FileRefusal("Check the current hold in TSP before trying again.");
        return { note: "The sale stays on hold. Check the review date and reason in get_automation_state.",
          result: { status: sale.status, openHolds: periods.map(p => ({
            returnDate: changingDate ? returnDate ?? null : p.plannedEndAt?.toISOString().slice(0, 10) ?? null,
            reason: changingDate ? p.reason : note,
          })) } };
      },
    };
  });
  if (approvalRef && JSON.parse(reply.content[1].text).executed === true) {
    try {
      revalidatePath("/agent/transactions/" + saleRef);
      revalidatePath("/transactions/" + saleRef);
      revalidatePath("/agent/hub");
      revalidatePath("/agent", "layout");
    } catch { /* No Next cache in local checks. */ }
  }
  return reply;
}
