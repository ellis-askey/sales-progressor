"use server";

// Agent/progressor entry point for the survey-booking loop. Session-scoped:
// the caller must own the file. The status rules live in
// lib/services/survey-booking.ts so the portal (token-scoped) path shares them.

import { canAgentAccessFile } from "@/lib/security/agent-file-access";
import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import {
  getSurveyBookingOptionsForTx,
  type SurveyBookingOption,
} from "@/lib/services/survey-booking";

// NB: do NOT re-export these types from this "use server" file. Next 16's
// Turbopack mis-compiles a `export type { … }` in a server-actions module into
// a runtime value reference, throwing `ReferenceError: SurveyBookingOption is
// not defined` at module evaluation — which takes down EVERY server action on
// any page that imports from here (e.g. the whole /agent/transactions/[id]
// confirm flow). Import these types straight from @/lib/services/survey-booking.
// (Prod incident 2026-08-17.)

// The firms we sent quotes to for this file, so the confirm modal can list
// them. Empty = no quote requested → the picker is skipped.
export async function getSurveyBookingOptions(transactionId: string): Promise<SurveyBookingOption[]> {
  const session = await requireSession();
  if (typeof transactionId !== "string" || !transactionId.trim()) return [];
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { activeBuyerRoundId: true, agentUserId: true, assignedUserId: true },
  });
  if (!tx || session.user.role === "viewer" || !await canAgentAccessFile(session, tx)) return [];
  return getSurveyBookingOptionsForTx(transactionId, tx.activeBuyerRoundId);
}
