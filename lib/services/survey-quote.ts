import "server-only";
import { z } from "zod";
import { extractFirstName } from "@/lib/contacts/displayName";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { isNonDeliverableRecipient, isSuppressed, sendEmail } from "@/lib/email";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { surveyQuoteMessage } from "@/lib/email/survey-quote-link";
import type { Prisma } from "@prisma/client";
import { canAgentAccessFile } from "@/lib/security/agent-file-access";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { hashPayload } from "@/lib/mcp/actions/approval";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { prisma } from "@/lib/prisma";
import { fileOffersTspProviders } from "./survey-providers";

const refused = () => new Error("Check the current buyer, survey quote availability and email settings.");
const addressKey = (s: string | null) => s?.trim().toLowerCase();
const mail = z.string().email();
const unsafe = (v: string) => !safeActivityInput(v) || /[<>\r\n]|\/quote\//i.test(v);

type Professional = { id: string; name: string | null; email: string; role: string; agencyId: string | null };

// Never guess between joint buyers. A named request must match exactly the
// same sole eligible buyer as the signed-in sidebar action.
export async function planSurveyQuote(
  db: Prisma.TransactionClient, scope: AccessScope, who: Professional,
  transactionId: string, contactRef: string | null, live: boolean,
) {
  if (typeof transactionId !== "string" || !transactionId.trim() || who.role === "viewer") throw refused();
  const sale = await db.propertyTransaction.findFirst({
    where: { AND: [scopeOwnershipWhere(scope, transactionId), { isDemo: false, status: "active",
      exchangedAt: null, clientEmailsPaused: false, purchaserEmailsPaused: false, serviceType: "outsourced",
      activeBuyerRound: { transactionId, archivedAt: null, status: "active" } }] },
    select: { id: true, propertyAddress: true, agencyId: true, agentUserId: true, assignedUserId: true,
      serviceType: true, progressionBusinessId: true, activeBuyerRoundId: true,
      progressionBusiness: { select: { isTsp: true } }, contacts: {
      select: { id: true, name: true, roleType: true, email: true, portalToken: true, portalEligible: true, buyerRoundId: true,
        emailsPausedAt: true, unsubscribedAt: true, emailBouncedAt: true, chasesPausedUntil: true },
    } },
  });
  if (!sale?.agencyId || !sale.activeBuyerRoundId || !await canAgentAccessFile({ user: who }, sale)) throw refused();
  const { activeBuyerRoundId: round, progressionBusinessId } = sale;
  if (!fileOffersTspProviders({ serviceType: sale.serviceType, progressionBusinessId, isTsp: !!sale.progressionBusiness?.isTsp }))
    throw refused();
  // The provider gate above admits only TSP-managed sales, including the
  // legacy representation with no business id. Use the same email switch.
  const bucket = "tsp_outsourced" as const;
  const eligible = sale.contacts.filter(c => c.roleType === "purchaser" && c.email && c.portalToken &&
    !c.unsubscribedAt && isActiveRoundContact(c, round));
  const buyer = eligible[0];
  if (eligible.length !== 1 || (contactRef !== null && buyer?.id !== contactRef) || buyer.buyerRoundId !== round ||
      !buyer.email || !buyer.portalToken || !buyer.portalEligible || buyer.emailsPausedAt || buyer.emailBouncedAt ||
      (buyer.chasesPausedUntil && buyer.chasesPausedUntil > new Date()) ||
      !mail.safeParse(buyer.email).success || !mail.safeParse(who.email).success ||
      sale.contacts.some(p => p.id !== buyer.id && addressKey(p.email) === addressKey(buyer.email)) ||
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
  const version = hashPayload({ transactionId, property: sale.propertyAddress, round, progressionBusinessId,
    agency: sale.agencyId, owner: sale.agentUserId, assigned: sale.assignedUserId, actor: who.id, role: who.role, buyer, origin, preview, route, live });
  return { transactionId: sale.id, property: sale.propertyAddress, actorUserId: who.id, buyerId: buyer.id,
    name: buyer.name, preview, live, version, route,
    message: () => render(origin.replace(/\/$/, "") + "/quote/" + buyer.portalToken) };
}

type Quote = Awaited<ReturnType<typeof planSurveyQuote>>;

// Recheck immediately before handing over. An uncertain result is never retried.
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
