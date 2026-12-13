import { NextRequest, NextResponse } from "next/server";
import { aiEnabled } from "@/lib/ai/enabled";
import { refreshInbox } from "@/lib/command/content/inbox";
import { runJob } from "@/lib/cron/run-job";

// Content inbox refresh (docs/active/content-brand/SPEC.md, Phase 1.3). Pulls
// fresh candidates from the signal engine + topic queue + saved thoughts,
// enriches them, and files them in the inbox. Guarded by CRON_SECRET.
//
// NOTE: not yet registered in vercel.json — the account is on the Vercel Hobby
// plan (daily-cron limit) and the inbox also refreshes on demand from the UI, so
// scheduling is a coordinated follow-up (see docs/active/ELLIS_MANUAL_TODO.md).

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Run-record only (Batch 1); route is on-demand (not in vercel.json).
  return runJob("content-inbox", async () => {
  // AI master switch (#291): skip cleanly when AI is off.
  if (!(await aiEnabled())) return NextResponse.json({ ok: true, skipped: "ai_disabled" });

  const result = await refreshInbox(new Date());
  return NextResponse.json({ ok: true, ...result });
  });
}
