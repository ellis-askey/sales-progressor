"use server";

// D-8 Slice B — AGENCY-facing (customer) actions on their own BillingAdjustmentRequest rows.
// These are the counterpart to the superadmin Command Centre actions in billing-adjustments.ts: an
// agency user can VIEW the status/decision of requests raised on their sales and RESPOND when TSP has
// asked for more information. They run on the ordinary app `prisma` client and are scoped to the acting
// user's own agencyId — never commandDb, never another agency's request. They cannot approve, decline,
// credit, or clear anything; only supply information, which re-enters the request into the TSP queue.

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { getAccessScope } from "@/lib/security/access-scope";
import { respondToInfoRequest, getBillingAdjustmentsForAgency } from "@/lib/services/billing-adjustment";
import type { ActionResult } from "./provider-firms";

/** The agency whose book the acting user belongs to. Only an agency-scoped session has one; internal
 *  staff (agencyId null) use the Command Centre, not this customer surface. */
async function requireAgency() {
  const session = await requireSession();
  const scope = getAccessScope(session);
  if (scope.kind !== "agency" || !session.user.agencyId) return null;
  return { userId: session.user.id, agencyId: session.user.agencyId };
}

export async function respondToBillingAdjustmentAction(id: string, input: { response: string }): Promise<ActionResult> {
  const actor = await requireAgency();
  if (!actor) return { ok: false, error: "Only the agency this charge belongs to can respond to this request." };
  const res = await respondToInfoRequest(prisma, { requestId: id, agencyId: actor.agencyId, userId: actor.userId, response: input.response });
  if (!res.ok) {
    return { ok: false, error: res.reason === "not_found" ? "We couldn't find that request on your account." : "This request isn't awaiting information from you." };
  }
  revalidatePath("/agent/transactions");
  return { ok: true };
}

/** Agency-scoped read for a customer-facing surface (a sale's billing panel). Returns [] for any
 *  non-agency session, so an internal/other-tenant caller never sees a thing. */
export async function getMyBillingAdjustments(transactionId?: string) {
  const actor = await requireAgency();
  if (!actor) return [];
  return getBillingAdjustmentsForAgency(prisma, actor.agencyId, transactionId);
}
