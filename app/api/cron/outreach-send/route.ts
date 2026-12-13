import { NextRequest, NextResponse } from "next/server";
import { aiEnabled } from "@/lib/ai/enabled";
import { runJob } from "@/lib/cron/run-job";
import { commandDb } from "@/lib/command/prisma";
import { OUTREACH_SEND_LIMITS } from "@/lib/outreach/send-limits";
import { runGraphDispatchCycle, reconcileUncertainSends, processOutreachInbox } from "@/lib/outreach/graph-dispatch";
import { createLiveGraphMailClient } from "@/lib/integrations/outlook/graph-mail-client";

// Recurring cold-outreach dispatch tick (Business OS Batch 4B — Option D).
// REWIRED from the retired SendGrid loop to the TSP-controlled Graph engine:
// every cycle is gated by the global kill-switch (OUTREACH_DISPATCH_ENABLED,
// default OFF), the explicit dedicated-mailbox config, connection health and
// the ≤5-minute sync-freshness rule — so in the default configuration this
// cron runs, reports "blocked", and sends NOTHING. When dispatch is live it
// also reconciles any uncertain submissions and processes the inbox ledger
// (replies / opt-outs / NDRs) every tick. Protected by CRON_SECRET.
export async function GET(req: NextRequest) {
  const secret = req.headers.get("authorization");
  if (secret !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  // AI master switch (#291): skip cleanly when AI is off.
  if (!(await aiEnabled())) return NextResponse.json({ ok: true, skipped: "ai_disabled" });

  return runJob("outreach-send", async () => {
    const client = createLiveGraphMailClient();
    if (!client) {
      // No authorised Graph credentials for the outreach mailbox → fail closed.
      return NextResponse.json({ ok: true, blocked: "graph_client_not_configured" });
    }
    // Ledger backlog first (replies/opt-outs/NDRs process even when dispatch
    // is blocked), then uncertain-send reconciliation, then the cycle — which
    // itself performs the MANDATORY sync-before-batch (§3.4), folds the fresh
    // ledger into prospect truth, and re-gates before any send.
    const inbox = await processOutreachInbox(commandDb);
    const reconciled = await reconcileUncertainSends(commandDb, client);
    const cycle = await runGraphDispatchCycle(commandDb, client, {
      perRunCap: OUTREACH_SEND_LIMITS.CRON_PER_RUN_CAP,
    });
    return NextResponse.json({ ok: true, inbox, reconciled, cycle });
  });
}
