import "server-only";
import type { Prisma } from "@prisma/client";
import { type AccessScope, scopeTransactionWhere } from "@/lib/security/access-scope";
import { normalizePhone, cleanEmail } from "@/lib/utils";

export type BookingAudience = { buyerRoundId: string | null; recipientIds: string[] };

// Relisting deliberately retains archived portal contacts. Resolve the current
// round before preparing an appointment email or choosing a push audience.
// The optional expected round prevents a delayed action crossing a relist.
export async function bookingAudience(db: Prisma.TransactionClient, saleId: string, expected?: string | null): Promise<BookingAudience | null> {
  const file = await db.propertyTransaction.findUnique({
    where: { id: saleId }, select: { activeBuyerRoundId: true,
      contacts: { select: { id: true, roleType: true, buyerRoundId: true } } },
  });
  if (!file || (expected !== undefined && expected !== file.activeBuyerRoundId)) return null;
  return { buyerRoundId: file.activeBuyerRoundId,
    recipientIds: file.contacts.filter(c => c.roleType !== "purchaser" || c.buyerRoundId === file.activeBuyerRoundId).map(c => c.id) };
}

export type SavedSurveyor = { id: string; name: string; email: string; phone: string | null };

export async function savedSurveyorsFor(db: Prisma.TransactionClient, scope: AccessScope, businessId: string | null): Promise<SavedSurveyor[]> {
  // TSP internal staff (admin/superadmin = "all"; internal progressor =
  // "assigned" with no business) see the whole directory. An external
  // progression-business member resolves to "business" or "assigned" with a
  // progressionBusinessId — never full-directory.
  const isTspInternal =
    scope.kind === "all" || scope.kind === "platform" || (scope.kind === "assigned" && !businessId);
  if (isTspInternal) {
    return db.providerFirm.findMany({
      where: { kind: "surveyor", active: true },
      select: { id: true, name: true, email: true, phone: true },
      orderBy: { name: "asc" },
    });
  }

  // Which sales count as "theirs": the agency's own book (self-progressed AND
  // outsourced — both carry their agencyId), or the external business's book.
  // Surveyor reuse is a business-level memory, so a see-own business member
  // still gets the whole business's history, not just their assigned files.
  const txWhere: Prisma.PropertyTransactionWhereInput = businessId
    ? { progressionBusinessId: businessId, isDemo: false }
    : scopeTransactionWhere(scope);

  const [typedIn, quoteBooked] = await Promise.all([
    db.propertyTransaction.findMany({
      where: { ...txWhere, bookedSurveyorEmail: { not: null } },
      select: { bookedSurveyorEmail: true },
    }),
    db.quoteRequest.findMany({
      where: { kind: "surveyor", bookedAt: { not: null }, transaction: txWhere },
      select: { providerId: true },
    }),
  ]);

  // bookedSurveyorEmail is stored as typed (not lowercased) while the firm
  // upsert lowercases, so match case-insensitively.
  const emails = [
    ...new Set(typedIn.map((t) => t.bookedSurveyorEmail!.trim().toLowerCase()).filter(Boolean)),
  ];
  const firmIds = [...new Set(quoteBooked.map((q) => q.providerId))];
  if (emails.length === 0 && firmIds.length === 0) return [];

  return db.providerFirm.findMany({
    where: {
      kind: "surveyor",
      active: true,
      OR: [
        ...(firmIds.length ? [{ id: { in: firmIds } }] : []),
        ...(emails.length ? [{ email: { in: emails, mode: "insensitive" as const } }] : []),
      ],
    },
    select: { id: true, name: true, email: true, phone: true },
    orderBy: { name: "asc" },
  });
}

export type InlineBooking = {
  transactionId: string;
  valuerName?: string | null;
  surveyorName?: string | null;
  surveyLevel?: "level_2" | "level_3" | null;
  surveyorPhone?: string | null;
  surveyorEmail?: string | null;
};

// Run after the primary confirmation in its transaction. TSP and the
// assistant use the same contact normalisation and unlisted firm policy.
export async function saveBookingDetails(ptx: Prisma.TransactionClient, code: string | undefined, input: InlineBooking) {
  // PM9: persist the inline survey details so the completed panel shows them
  // and the surveyor email can pre-fill. bookedSurveyorName is the "booked
  // outside our network" slot; surveyLevel + bookedSurveyorEmail are new
  // (critiques #211/#212).
  if (code === "PM9" && (input.surveyorName || input.surveyLevel || input.surveyorEmail !== undefined || input.surveyorPhone !== undefined)) {
    await ptx.propertyTransaction.update({
      where: { id: input.transactionId },
      data: {
        ...(input.surveyorName ? { bookedSurveyorName: input.surveyorName } : {}),
        ...(input.surveyLevel ? { surveyLevel: input.surveyLevel } : {}),
        ...(input.surveyorEmail !== undefined ? { bookedSurveyorEmail: cleanEmail(input.surveyorEmail) } : {}),
        ...(input.surveyorPhone !== undefined ? { bookedSurveyorPhone: input.surveyorPhone?.trim() ? normalizePhone(input.surveyorPhone) : null } : {}),
      },
    });

    // Save the surveyor as a reusable company kept off referrals (critique
    // #211, phase 5). ProviderFirm is a shared directory (also read by the
    // public quote route via `prisma`), so this agent-side write is
    // legitimate — the normal client, not commandDb — and the firm is
    // `listed: false` so it never surfaces on the buyer quote picker. Deduped
    // by email so repeat confirms don't pile up rows.
    const sEmail = input.surveyorEmail?.trim().toLowerCase();
    const sPhone = input.surveyorPhone?.trim() || null;
    if (input.surveyorName?.trim() && sEmail) {
      const existing = await ptx.providerFirm.findFirst({
        where: { kind: "surveyor", email: sEmail },
        select: { id: true, phone: true },
      });
      if (!existing) {
        await ptx.providerFirm.create({
          data: { kind: "surveyor", name: input.surveyorName.trim(), email: sEmail, phone: sPhone, listed: false, active: true },
        });
      } else if (sPhone && !existing.phone) {
        // A later booking supplied a number the saved firm was missing —
        // quietly fill the gap so the next pick carries it.
        await ptx.providerFirm.update({ where: { id: existing.id }, data: { phone: sPhone } });
      }
    }
  }
  if (code === "PM6" && input.valuerName) {
    await ptx.propertyTransaction.update({
      where: { id: input.transactionId },
      data: { bookedValuerName: input.valuerName },
    });
  }
}
