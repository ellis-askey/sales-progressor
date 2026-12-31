import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { decisionsActive } from "@/lib/mcp/repo/evidence-decisions";
import { fileReply, FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { reviewSaleChange, currentSale, type SaleClient } from "./mcp-reviewed-sale";
import { applyMortgagePlan, mortgagePlan, refreshMortgageFile } from "./mortgage-steps";

const change = z.object({
  saleRef: z.string().min(1), milestoneCode: z.enum(["PM5", "PM6", "PM11"]),
  mortgage: z.object({ offerAlreadyReceived: z.boolean() }).strict(),
}).strict();

export async function reviewMortgage(ctx: SaleClient, args: Record<string, unknown>, execute: boolean) {
  const { approvalRef, ...input } = args;
  const parsed = change.safeParse(input);
  if (!parsed.success || (execute && (typeof approvalRef !== "string" || !approvalRef))) {
    return fileReply("Choose a skipped mortgage step and explicitly confirm whether the offer is already in. Approve the change in TSP.",
      execute ? { executed: false } : { applicable: false });
  }
  const request = parsed.data;
  const offer = request.mortgage.offerAlreadyReceived;
  const result = await reviewSaleChange(ctx, "reverse_milestone", request, execute ? String(approvalRef) : undefined, async (db, fresh) => {
    const { sale, who } = await currentSale(db, fresh, request.saleRef);
    if (!await decisionsActive(db)) throw new FileRefusal("The decision history is unavailable. This change cannot be recorded.");
    const data = await mortgagePlan(db, fresh.scope, sale.id, { code: request.milestoneCode }, offer)
      .catch(() => { throw new FileRefusal("Check the cash buyer, mortgage steps and exchange status in TSP."); });
    const rows = data.plan.map(p => ({ label: p.label, value: p.row.state === "complete" ? "Already recorded. Keep the original confirmation." :
      p.next === "complete" ? "Record as already complete" : p.next === "locked" ? "Wait for the previous step" : "Ready to confirm" }));
    return {
      heading: "Change this buyer from cash to mortgage funding",
      rows: [{ label: "Sale", value: sale.propertyAddress },
        { label: "Current funding", value: data.sale.purchaseType === "cash_buyer" ? "Cash" : "Cash from proceeds" },
        { label: "Offer already received", value: offer ? "Yes" : "No" }, ...rows],
      body: (offer ? "Only approve if the mortgage offer has already arrived. Newly recorded steps are excluded from time estimates. " :
        "The mortgage steps will apply to exchange readiness. ") +
        (data.lockDeposit ? "The deposit step will wait for the offer. " : "") +
        "TSP checks exchange readiness and reminders again. It cancels pending step notices for the changed steps. " +
        (data.selectedCode === "PM5" ? "An earned, unpaid buyer broker referral returns to pending. " : "") +
        "TSP adds an internal history entry and sends no client email for this change.",
      state: data,
      save: async (ref: string) => {
        await applyMortgagePlan(db, data, { id: who.id, name: who.name, role: who.role }, ref);
        return { note: offer ? "Mortgage funding recorded with the application, valuation and offer complete." :
          "Mortgage funding recorded. Follow the application, valuation and offer in order.",
          result: { purchaseType: "mortgage", offerAlreadyReceived: offer, clientEmailSent: false,
            steps: data.plan.map(p => ({ code: p.code, status: p.next })) } };
      },
    };
  });
  if (execute) {
    const outcome = JSON.parse(result.content[1].text);
    if (outcome.executed) {
      const refreshed = await refreshMortgageFile(request.saleRef, false, ctx.actor.userId, request.milestoneCode).catch(() => false);
      try {
        revalidatePath("/agent/transactions/" + request.saleRef, "layout");
        revalidatePath("/transactions/" + request.saleRef, "layout");
        revalidatePath("/agent/transactions");
        revalidatePath("/agent/hub");
      } catch { /* No Next cache in the standalone harness. */ }
      return fileReply(result.content[0].text + (refreshed ? " No client email sent." :
        " Saved. Check the reminders and forecast in TSP before continuing."), { ...outcome, refreshed });
    }
  }
  return result;
}
