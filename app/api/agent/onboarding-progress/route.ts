import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { onboardingProgress } from "@/lib/services/onboarding-progress";

export async function GET() {
  const session = await requireSession();
  const { progress, firstTxId } = await onboardingProgress(session.user.id, session.user.agencyId);
  return NextResponse.json({ progress, firstTxId });
}
