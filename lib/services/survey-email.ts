import "server-only";
import type { Prisma } from "@prisma/client";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { extractFirstName } from "@/lib/contacts/displayName";

export type SurveyAccessChoice = "seller" | "keys" | "buyer" | "other";

// Structurally the composer's ComposePrefill — kept here so this server file
// doesn't import from a client component.
export type SurveyEmailDraft = {
  transactionId: string;
  to: string[];
  cc: { email: string; name?: string }[];
  subject: string;
  bodyHtml: string;
};

export type SurveyEmailDraftResult =
  | { ok: true; draft: SurveyEmailDraft; surveyorName: string | null }
  | { ok: false; error: string };

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const LEVEL_LABEL: Record<string, string> = {
  level_2: "Level 2 (HomeBuyer)",
  level_3: "Level 3 (Building)",
};

export async function surveyorDraftFor(
  db: Prisma.TransactionClient, scope: AccessScope, transactionId: string,
  access: SurveyAccessChoice, otherNote?: string | null,
) {
  const tx = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      id: true,
      propertyAddress: true,
      activeBuyerRoundId: true,
      bookedSurveyorName: true,
      bookedSurveyorEmail: true,
      surveyLevel: true,
      contacts: { select: { id: true, name: true, email: true, phone: true, roleType: true, buyerRoundId: true, isPrincipal: true } },
    },
  });
  if (!tx) return { ok: false as const, error: "We couldn't find that sale." };

  // Surveyor email: the address captured inline on the survey step, else the
  // booked quote's firm inbox.
  let surveyorEmail = tx.bookedSurveyorEmail?.trim() || null;
  let surveyorName = tx.bookedSurveyorName?.trim() || null;
  let quote: { id: string; providerId: string; active: boolean } | null = null;
  if (!surveyorEmail) {
    const booked = await db.quoteRequest.findFirst({
      where: { transactionId, kind: "surveyor", status: { in: ["booked", "won"] },
        contact: { propertyTransactionId: transactionId, roleType: "purchaser", buyerRoundId: tx.activeBuyerRoundId } },
      orderBy: { bookedAt: "desc" },
      select: { id: true, provider: { select: { id: true, name: true, email: true, active: true } } },
    });
    if (booked?.provider.email) {
      quote = { id: booked.id, providerId: booked.provider.id, active: booked.provider.active };
      surveyorEmail = booked.provider.email;
      surveyorName = surveyorName ?? booked.provider.name;
    }
  }
  if (!surveyorEmail) return { ok: false as const, error: "Add the surveyor's email on the survey step first." };

  const sellers = tx.contacts.filter((c) => c.roleType === "vendor" && c.isPrincipal);
  // A legacy unassigned buyer is eligible only on a file with no active round.
  // Never include an earlier buyer's phone in the draft for a new purchase.
  const buyers = tx.contacts.filter((c) => c.roleType === "purchaser" && c.isPrincipal && c.buyerRoundId === tx.activeBuyerRoundId);
  const seller = sellers[0] ?? null;
  const buyerWithEmail = buyers.find((b) => b.email) ?? null;
  const anyBuyer = buyerWithEmail ?? buyers[0] ?? null;

  // Survey date from the PM9 completion (resolve the def id first — avoids a
  // relation-name assumption on the completion filter).
  const pm9def = await db.milestoneDefinition.findFirst({ where: { code: "PM9" }, select: { id: true } });
  const pm9 = pm9def
    ? await db.milestoneCompletion.findFirst({
        where: { transactionId, milestoneDefinitionId: pm9def.id, buyerRoundId: tx.activeBuyerRoundId },
        select: { id: true, state: true, eventDate: true, awaitingBookingConfirmation: true, keyCollectionRequired: true },
      })
    : null;
  const dateStr = pm9?.eventDate
    ? new Date(pm9.eventDate).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    : null;

  const address = esc(tx.propertyAddress);
  const levelLabel = tx.surveyLevel ? LEVEL_LABEL[tx.surveyLevel] : null;
  const sellerFirst = seller ? esc(extractFirstName(seller.name)) : null;
  const buyerFirst = anyBuyer ? esc(extractFirstName(anyBuyer.name)) : null;

  let accessLine: string;
  if (access === "keys") {
    accessLine = "Access: please collect the keys from our office. We'll have them ready for you.";
  } else if (access === "buyer") {
    accessLine = buyerFirst
      ? `Access: the buyer, ${buyerFirst}, will be at the property to let you in.${anyBuyer?.phone ? ` Their number is ${esc(anyBuyer.phone)} if you need to coordinate timing.` : ""}`
      : "Access: the buyer will be at the property to let you in.";
  } else if (access === "other") {
    accessLine = otherNote?.trim()
      ? `Access: ${esc(otherNote.trim())}`
      : "Access: we'll confirm the arrangements with you shortly.";
  } else {
    accessLine = sellerFirst
      ? `Access: our seller, ${sellerFirst}, will be at the property to let you in.${seller?.phone ? ` Their number is ${esc(seller.phone)} if you need to coordinate timing.` : ""}`
      : "Access: our seller will be at the property to let you in.";
  }

  const bodyHtml = [
    "<p>Hi there,</p>",
    `<p>Thanks for arranging the ${levelLabel ? `${levelLabel} ` : ""}survey at <strong>${address}</strong>${dateStr ? ` on <strong>${esc(dateStr)}</strong>` : ""}.</p>`,
    `<p>${accessLine}</p>`,
    buyerFirst
      ? `<p>${buyerFirst}, the buyer, is copied in. Any questions, just reply.</p>`
      : "<p>Any questions, just reply.</p>",
  ].join("");

  return {
    ok: true as const,
    booking: { buyerId: buyerWithEmail?.id, buyerRoundId: tx.activeBuyerRoundId, quote, pm9,
      accessContact: access === "seller" ? seller?.id : access === "buyer" ? anyBuyer?.id : null },
    surveyorName,
    draft: {
      transactionId,
      to: [surveyorEmail],
      cc: buyerWithEmail?.email ? [{ email: buyerWithEmail.email, name: buyerWithEmail.name }] : [],
      subject: `Survey access: ${tx.propertyAddress}`,
      bodyHtml,
    },
  };
}
