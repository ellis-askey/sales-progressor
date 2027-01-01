import "server-only";
import { z } from "zod";
import { extractFirstName } from "@/lib/contacts/displayName";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { isNonDeliverableRecipient, isSuppressed, sendEmail } from "@/lib/email";
import { fileBucket } from "@/lib/email/audience-buckets";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { surveyQuoteMessage } from "@/lib/email/survey-quote-link";
import type { ActivityChange } from "@/lib/mcp/actions/activity-entry";
import { hashPayload } from "@/lib/mcp/actions/approval";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { prisma } from "@/lib/prisma";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { fileOffersTspProviders } from "./survey-providers";
import { isMcpDeliveryLive, isMcpEnabledForUser } from "./mcp-controls";
import { currentSale, liveWriter, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";

const refused = () => new FileRefusal("Check the survey quote option, current buyer and their email settings in TSP.");
const addressKey = (s: string | null) => s?.trim().toLowerCase();
const mail = z.string().email();
const unsafe = (v: string) => !safeActivityInput(v) || /[<>\r\n]|\/quote\//i.test(v);

// The sidebar and the provider service both have to offer the action.
// If the native first-match picker is ambiguous, never guess a buyer.
async function plan(db: SaleDb, ctx: SaleClient, input: ActivityChange) {
  const change = input.change;
  if (change.type !== "surveyQuote") throw refused();
  const { sale, who } = await currentSale(db, ctx, input.saleRef);
  const { activeBuyerRoundId: round, progressionBusinessId } = sale;
  if (!round || sale.activeBuyerRound?.transactionId !== sale.id || !progressionBusinessId ||
      !sale.agencyId || sale.status !== "active" || sale.serviceType !== "outsourced") throw refused();
  const file = await db.propertyTransaction.findFirst({
    where: { AND: [scopeOwnershipWhere(ctx.scope, sale.id), { isDemo: false, status: "active", exchangedAt: null,
      progressionBusinessId, activeBuyerRoundId: round, activeBuyerRound: { archivedAt: null, status: "active" },
      clientEmailsPaused: false, purchaserEmailsPaused: false }] },
    select: { progressionBusiness: { select: { isTsp: true } }, contacts: {
      select: { id: true, name: true, roleType: true, email: true, portalToken: true, portalEligible: true, buyerRoundId: true,
        emailsPausedAt: true, unsubscribedAt: true, emailBouncedAt: true, chasesPausedUntil: true },
    } },
  });
  const isTsp = !!file?.progressionBusiness?.isTsp;
  const bucket = fileBucket({ progressionBusinessId, isTsp });
  if (!file || bucket !== "tsp_outsourced" || !fileOffersTspProviders({ serviceType: sale.serviceType, progressionBusinessId, isTsp }))
    throw refused();
  const eligible = file.contacts.filter(c => c.roleType === "purchaser" && c.email && c.portalToken &&
    !c.unsubscribedAt && isActiveRoundContact(c, round));
  const buyer = eligible[0];
  const live = await isMcpDeliveryLive();
  if (eligible.length !== 1 || buyer?.id !== change.contactRef || buyer.buyerRoundId !== round ||
      !buyer.email || !buyer.portalToken || !buyer.portalEligible || buyer.emailsPausedAt || buyer.emailBouncedAt ||
      (buyer.chasesPausedUntil && buyer.chasesPausedUntil > new Date()) ||
      !mail.safeParse(buyer.email).success || !mail.safeParse(who.email).success ||
      file.contacts.some(p => p.id !== buyer.id && addressKey(p.email) === addressKey(buyer.email)) ||
      (live && isNonDeliverableRecipient(buyer.email)) || [buyer.name, sale.propertyAddress, who.name ?? ""].some(unsafe))
    throw refused();
  if ((await db.emailBucketToggle.findUnique({ where: { bucket }, select: { enabled: true } }))?.enabled === false)
    throw refused();
  const { from } = await resolveAgencySenderForTransaction(sale.id, { persona: "personal" }, db);
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? "https://portal.thesalesprogressor.co.uk";
  if (live && (!origin.startsWith("https://") || new URL(origin).origin !== origin.replace(/\/$/, ""))) throw refused();
  if (!/^[a-z0-9_-]+$/i.test(buyer.portalToken) || /[\r\n]/.test(from)) throw refused();
  const firstName = extractFirstName(buyer.name);
  const render = (url: string) => surveyQuoteMessage(sale.propertyAddress, firstName, url, who.name);
  const preview = render("[Private quote link added by TSP]");
  const route = { from, replyTo: who.email, to: buyer.email, audienceBucket: bucket };
  const version = hashPayload({ sale, actor: who.id, role: who.role, buyer, origin, preview, route, live });
  return { transactionId: sale.id, property: sale.propertyAddress, actorUserId: who.id, buyerId: buyer.id,
    name: buyer.name, preview, live, version, route,
    message: () => render(origin.replace(/\/$/, "") + "/quote/" + buyer.portalToken) };
}

type Quote = Awaited<ReturnType<typeof plan>>;

// Post-commit only. A consumed approval is never retried, even if the
// provider acknowledgement or the audit write is lost.
export async function deliverSurveyQuote(expected: Quote, reload: () => Promise<Quote>) {
  if (!expected.live) return { delivery: "intercepted_held" };
  const fresh = await reload().catch(() => null);
  if (!fresh?.live || fresh.version !== expected.version) return { delivery: "blocked" };
  let sent;
  try {
    sent = await sendEmail({ ...fresh.route, ...fresh.message() });
  } catch { return { delivery: "unconfirmed" }; }
  if (isSuppressed(sent)) return { delivery: "suppressed" };
  if (!sent) return { delivery: "unconfirmed" };
  // No bearer URL, token or private contact details in the timeline.
  const audit = await prisma.outboundMessage.create({
    data: { transactionId: fresh.transactionId, contactIds: [fresh.buyerId], type: "internal_note", method: "email",
      subject: "Sent survey quote link", content: "Survey quote email accepted for " + fresh.name + ".",
      createdById: fresh.actorUserId, isAuditNote: true },
    select: { id: true },
  }).catch(() => null);
  return { delivery: "provider_accepted", recorded: !!audit };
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
