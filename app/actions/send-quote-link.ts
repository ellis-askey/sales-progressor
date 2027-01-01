"use server";

// Send the /quote/[token] link to the purchaser of a given transaction.
// Used from the AgentFileSidebar Quick links section so the agent can
// proactively nudge the buyer without them having to open the portal menu.
//
// Only a professional with file access and a current eligible buyer may send.
// The action re-verifies via getAccessScope + scopeOwnershipWhere.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAccessScope } from "@/lib/security/access-scope";
import { deliverSurveyQuote, planSurveyQuote } from "@/lib/services/survey-quote";

export type SendQuoteLinkResult =
  | { ok: true; recipientEmail: string }
  | { ok: false; error: string };

export async function sendQuoteLinkToBuyerAction(
  transactionId: string,
): Promise<SendQuoteLinkResult> {
  const session = await getServerSession(authOptions);
  if (!session?.user) return { ok: false, error: "Not signed in." };

  const scope = getAccessScope(session);
  const reload = () => planSurveyQuote(prisma, scope, session.user, transactionId, null, true);
  const plan = await reload().catch(() => null);
  if (!plan) return { ok: false, error: "Check this file has one eligible current buyer with a working email and portal link." };

  const result = await deliverSurveyQuote(plan, reload);
  if (result.delivery !== "provider_accepted") {
    return { ok: false, error: result.delivery === "unconfirmed"
      ? "Sending could not be confirmed. Check before retrying."
      : "The survey email was blocked. Check the current buyer and email settings." };
  }
  return { ok: true, recipientEmail: plan.route.to };
}
