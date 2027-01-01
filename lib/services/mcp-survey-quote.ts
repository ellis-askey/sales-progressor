import "server-only";
import type { ActivityChange } from "@/lib/mcp/actions/activity-entry";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { prisma } from "@/lib/prisma";
import { deliverSurveyQuote, planSurveyQuote } from "./survey-quote";

export { deliverSurveyQuote } from "./survey-quote";
import { isMcpDeliveryLive, isMcpEnabledForUser } from "./mcp-controls";
import { currentSale, liveWriter, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";

const refused = () => new FileRefusal("Check the survey quote option, current buyer and their email settings in TSP.");

async function plan(db: SaleDb, ctx: SaleClient, input: ActivityChange) {
  if (input.change.type !== "surveyQuote") throw refused();
  const { sale, who } = await currentSale(db, ctx, input.saleRef);
  return planSurveyQuote(db, ctx.scope, who, sale.id, input.change.contactRef, await isMcpDeliveryLive())
    .catch(() => { throw refused(); });
}

export async function reviewSurveyQuote(db: SaleDb, ctx: SaleClient, input: ActivityChange): Promise<SaleReview> {
  const quote = await plan(db, ctx, input);
  return {
    heading: "Send the survey quote link to the buyer", activityChange: input,
    rows: [
      { label: "Property", value: quote.property },
      { label: "Buyer", value: quote.name },
      { label: "To", value: quote.route.to },
      { label: "From", value: quote.route.from },
      { label: "Reply to", value: quote.route.replyTo },
      { label: "Subject", value: quote.preview.subject },
      { label: "Delivery", value: quote.live
        ? "One email now. The private link opens the buyer’s quote form. The email cannot be recalled."
        : "Testing only. No email will be sent or queued." },
    ],
    body: quote.preview.text, bodyLabel: "Email", state: { version: quote.version },
    save: async () => ({
      note: quote.live ? "Approval used. Check delivery separately before asking for a new email." : "Testing only. No email sent or queued.",
      result: { saleRef: quote.transactionId },
      afterCommit: () => deliverSurveyQuote(quote, async () => {
        const { userId, grantId } = ctx.actor;
        if (!grantId || !await isMcpEnabledForUser(userId)) throw refused();
        const current = await liveWriter(ctx.mcp, userId, grantId);
        return plan(prisma, current, input);
      }),
    }),
  };
}
