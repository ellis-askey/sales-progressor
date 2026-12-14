import { NextRequest, NextResponse } from "next/server";
import { aiEnabled } from "@/lib/ai/enabled";
import { runJob } from "@/lib/cron/run-job";
import { sweepSupportDraftsDue } from "@/lib/services/support/drafts";

// Support messenger (Business OS Batch 7 §2.1) — TRUE background draft
// preparation. Founder requirement: a suggested reply must be waiting WITHOUT
// anyone visiting an admin page first, so this cron (every 2 minutes,
// vercel.json) drives prepareSupportDraftIfDue over the conversations where
// the ball is in our court. All safety lives in the service — debounce (a
// burst of messages yields one draft), freshness re-use (polling never
// regenerates), atomic claims (no double-generation) and the daily cap — the
// cron only finds work and reports honest counts
// { scanned, prepared, skippedFresh, failed }. Protected by CRON_SECRET;
// skips cleanly when the AI master switch (#291) is off, like outreach-send.
export async function GET(req: NextRequest) {
  const secret = req.headers.get("authorization");
  if (secret !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // AI master switch (#291): skip cleanly when AI is off.
  if (!(await aiEnabled())) return NextResponse.json({ ok: true, skipped: "ai_disabled" });

  return runJob("support-drafts", async () => {
    const counts = await sweepSupportDraftsDue();
    return NextResponse.json({ ok: true, ...counts });
  });
}
