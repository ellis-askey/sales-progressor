"use server";

// Builds the pre-filled "email the surveyor" draft (critique #211): addressed to
// the surveyor, the buyer Cc'd, with the access details written straight from the
// file so the agent doesn't have to WhatsApp both sides. Opened in the composer
// for a final read + edit before send or schedule.

import { requireSession } from "@/lib/session";
import { getAccessScope } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { surveyorDraftFor, type SurveyAccessChoice, type SurveyEmailDraftResult } from "@/lib/services/survey-email";
export type { SurveyAccessChoice, SurveyEmailDraft, SurveyEmailDraftResult } from "@/lib/services/survey-email";

export async function buildSurveyorEmailDraft(
  transactionId: string,
  access: SurveyAccessChoice,
  otherNote?: string | null,
): Promise<SurveyEmailDraftResult> {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const result = await surveyorDraftFor(prisma, scope, transactionId, access, otherNote);
  if (!result.ok) return result;
  return { ok: true, surveyorName: result.surveyorName, draft: result.draft };
}
