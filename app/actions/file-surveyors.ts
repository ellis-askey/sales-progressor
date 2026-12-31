"use server";

// Agent-facing read of the surveyor directory for the survey confirm (critique
// #211, phase 5). ProviderFirm is a shared, non-tenant directory, but the
// DROPDOWN is scoped by relationship (2026-10-13): an agency or external
// progression business only sees firms that have featured on one of THEIR sales
// — either typed in on a survey confirm (PropertyTransaction.bookedSurveyorEmail)
// or booked through the quote flow (QuoteRequest.bookedAt). TSP internal staff
// keep the full directory. Visibility is DERIVED from booking history at read
// time — no ownership column on ProviderFirm, so past bookings count from day
// one and the same firm row serves every party that has used it.
// The write side is a quiet upsert inside confirmMilestoneAction (unlisted firm,
// so it never appears on the buyer quote picker). No commandDb / admin audit
// here; that path is for the Command Centre directory CRUD.

import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getAccessScope } from "@/lib/security/access-scope";
import { savedSurveyorsFor, type SavedSurveyor } from "@/lib/services/booking-details";

export type { SavedSurveyor };

export async function getSavedSurveyors(): Promise<SavedSurveyor[]> {
  const session = await requireSession();
  return savedSurveyorsFor(prisma, getAccessScope(session), session.user.progressionBusinessId ?? null);
}
