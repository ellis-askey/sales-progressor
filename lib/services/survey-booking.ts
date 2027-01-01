// Shared survey-booking logic, called by both the agent action
// (app/actions/survey-booking.ts, session-scoped) and the portal action
// (app/actions/portal.ts, token-scoped). Keeps the status rules in one place.

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { titleCaseKeepAcronyms, normalizePhone, cleanEmail } from "@/lib/utils";

export type SurveyBookingOption = {
  quoteRequestId: string;
  firmName: string;
  status: string;
  submittedAt: string;
};

export type SurveyBookingChoice =
  | { kind: "our_firm"; quoteRequestId: string }
  // email/phone are optional on the type (the agent modal captures them via a
  // separate confirm path and leaves them undefined here), but the client portal
  // now requires a name + at least one contact (critique #295) and passes them in.
  | { kind: "someone_else"; firmName?: string; email?: string | null; phone?: string | null }
  | { kind: "unknown" };

// Non-terminal statuses we're allowed to move. Never touch a `won` (fee settled)
// or `expired` quote.
const MOVABLE = new Set(["pending", "booked", "not_chosen", "lost"]);
export const canChooseSurveyQuote = (status: string) => MOVABLE.has(status);

// "cameron   surveyors ltd" → "Cameron Surveyors Ltd". Tidies a typed firm name
// so it reads cleanly in the portal, the file and the email. Preserves acronyms
// the agent typed in caps (e.g. "AVB", "RICS") rather than mangling them to
// "Avb" — uses the canonical acronym-safe title-caser. Collapses whitespace.
export function titleCaseFirm(raw: string): string {
  return titleCaseKeepAcronyms(raw.replace(/\s+/g, " ").trim());
}

// Quotes belong to a contact. The sale id alone spans every buyer, and
// bookedAt alone cannot establish whose booking this is.
export function currentSurveyQuotes(transactionId: string, buyerRoundId: string | null): Prisma.QuoteRequestWhereInput {
  if (!buyerRoundId) return { transactionId, id: { in: [] } };
  return {
    transactionId, kind: "surveyor", anonymisedAt: null,
    transaction: { activeBuyerRoundId: buyerRoundId,
      activeBuyerRound: { transactionId, archivedAt: null, status: "active" } },
    contact: { propertyTransactionId: transactionId, roleType: "purchaser", buyerRoundId },
  };
}

export function openSurveyQuotes(transactionId: string, buyerRoundId: string | null): Prisma.QuoteRequestWhereInput {
  return {
    ...currentSurveyQuotes(transactionId, buyerRoundId),
    status: { in: ["pending", "booked", "not_chosen", "lost"] },
    referralFeeCollected: false, referralFeeCollectedAt: null,
  };
}

export function quotesToReopen(transactionId: string, buyerRoundId: string): Prisma.QuoteRequestWhereInput {
  return {
    ...openSurveyQuotes(transactionId, buyerRoundId),
    OR: [
      { status: { in: ["booked", "not_chosen"] } },
      { status: "lost", statusReason: "Booked outside our network" },
    ],
  };
}

// Called inside the milestone reversal. The completion row, not a fresh
// unscoped sale lookup, supplies the round that is actually being undone.
export async function reopenSurveyBooking(
  db: Prisma.TransactionClient, transactionId: string, buyerRoundId: string | null, actorUserId: string,
) {
  if (!buyerRoundId) return;
  await db.quoteRequest.updateMany({
    where: quotesToReopen(transactionId, buyerRoundId),
    data: { status: "pending", bookedAt: null, statusReason: null, statusChangedAt: new Date(), statusChangedById: actorUserId },
  });
}

// Only a current buyer with a live portal can see these firms or change a booking.
export async function surveyBuyerForPortal(token: string) {
  if (typeof token !== "string" || !token) return null;
  const buyer = await prisma.contact.findFirst({
    where: { portalToken: token, portalEligible: true, roleType: "purchaser" },
    select: { propertyTransactionId: true, buyerRoundId: true, transaction: { select: { activeBuyerRoundId: true } } },
  });
  if (!buyer?.buyerRoundId || buyer.buyerRoundId !== buyer.transaction.activeBuyerRoundId) return null;
  return { transactionId: buyer.propertyTransactionId, buyerRoundId: buyer.buyerRoundId };
}

// Keep the firm on a settled quote visible on its own current file.
export async function getBookedSurveyorName(transactionId: string, buyerRoundId?: string | null): Promise<string | null> {
  if (buyerRoundId === null) return null;
  const sale = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { bookedSurveyorName: true, activeBuyerRoundId: true },
  });
  if (!sale?.activeBuyerRoundId || (buyerRoundId !== undefined && buyerRoundId !== sale.activeBuyerRoundId)) return null;
  const booked = await prisma.quoteRequest.findFirst({
    where: { ...currentSurveyQuotes(transactionId, sale.activeBuyerRoundId), status: { in: ["booked", "won"] } },
    orderBy: { bookedAt: "desc" },
    select: { provider: { select: { name: true } } },
  });
  return booked?.provider.name ?? sale.bookedSurveyorName ?? null;
}

export async function getSurveyBookingOptionsForTx(
  transactionId: string, buyerRoundId: string | null,
): Promise<SurveyBookingOption[]> {
  const quotes = await prisma.quoteRequest.findMany({
    where: openSurveyQuotes(transactionId, buyerRoundId),
    orderBy: { submittedAt: "desc" },
    select: { id: true, status: true, submittedAt: true, provider: { select: { name: true } } },
  });
  return quotes.map((q) => ({
    quoteRequestId: q.id,
    firmName: q.provider.name,
    status: q.status,
    submittedAt: q.submittedAt.toISOString(),
  }));
}

type BookingResult = { ok: true } | { ok: false; error: string };

export async function applySurveyBooking(
  transactionId: string,
  choice: SurveyBookingChoice,
  actorUserId: string | null,
  buyerRoundId: string | null,
  client?: Prisma.TransactionClient,
  reviewedQuoteIds?: string[],
): Promise<BookingResult> {
  const changed = { ok: false, error: "Check the current buyer and survey quotes again." } as const;
  if (!buyerRoundId) return changed;
  const save = async (db: Prisma.TransactionClient): Promise<BookingResult> => {
    const live = { id: transactionId, activeBuyerRoundId: buyerRoundId,
      activeBuyerRound: { transactionId, archivedAt: null, status: "active" as const } };
    if (!await db.propertyTransaction.findFirst({ where: live, select: { id: true } })) return changed;
    const scope = openSurveyQuotes(transactionId, buyerRoundId);
    const movable = await db.quoteRequest.findMany({
      where: scope, select: { id: true, status: true, updatedAt: true },
    });
    if (reviewedQuoteIds && (!Array.isArray(reviewedQuoteIds) || movable.length !== reviewedQuoteIds.length ||
        movable.some(q => !reviewedQuoteIds.includes(q.id)))) return changed;
    if (choice.kind === "unknown") return { ok: true };
    if (choice.kind !== "someone_else" && (choice.kind !== "our_firm" ||
        !movable.some(q => q.id === choice.quoteRequestId))) return changed;
    const now = new Date();
    const outside = choice.kind === "someone_else";
    // These conditional writes run in one transaction. A changed buyer, a
    // newly settled quote or a simultaneous edit rolls back the whole choice.
    await db.propertyTransaction.update({
      where: live,
      data: outside ? {
        bookedSurveyorName: choice.firmName?.trim() ? titleCaseFirm(choice.firmName) : null,
        // The portal supplies contact details. The agent captures them on confirm.
        ...(choice.email !== undefined ? { bookedSurveyorEmail: cleanEmail(choice.email) } : {}),
        ...(choice.phone !== undefined ? { bookedSurveyorPhone: choice.phone?.trim() ? normalizePhone(choice.phone) : null } : {}),
      } : { bookedSurveyorName: null },
    });
    for (const q of movable) {
      await db.quoteRequest.update({
        where: { id: q.id, updatedAt: q.updatedAt, status: q.status, AND: scope },
        data: {
          statusChangedAt: now, statusChangedById: actorUserId,
          ...(outside ? { status: "lost" as const, statusReason: "Booked outside our network" } :
            q.id === choice.quoteRequestId ? { status: "booked" as const, bookedAt: now, statusReason: null } :
              { status: "not_chosen" as const, statusReason: "Buyer booked another of our firms" }),
        },
      });
    }
    return { ok: true };
  };
  if (client) return save(client);
  try {
    return await prisma.$transaction(save);
  } catch (error) {
    if ((error as { code?: string })?.code === "P2025") return changed;
    throw error;
  }
}
