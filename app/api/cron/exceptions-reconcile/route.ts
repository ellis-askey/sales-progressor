import { NextRequest, NextResponse } from "next/server";
import { runJob } from "@/lib/cron/run-job";
import { gatherOperationalExceptions, reconcileExceptions } from "@/lib/command/exception-lifecycle";

// Operational exceptions reconciler (Business OS Batch 8D). Every 5 minutes
// (vercel.json) this gathers the SAME collector facts the System status page
// reads and upserts them into the persistent lifecycle records
// (OperationalExceptionRecord/-Event) by stable exception key — so the page
// render NEVER writes rows (a serverless render writing on every view would
// be wrong), persistence happens here instead. Source-derived recovery stays
// distinct from operator resolution, and a resolved problem that recurs is
// reopened, never suppressed. Protected by CRON_SECRET (auth BEFORE the run
// record, like every cron). Reads Sentry/Better Stack via the read-only
// modules; writes only our own tables.
export async function GET(req: NextRequest) {
  const secret = req.headers.get("authorization");
  if (secret !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return runJob("exceptions-reconcile", async () => {
    try {
      const { exceptions, readableSources } = await gatherOperationalExceptions();
      const counts = await reconcileExceptions(exceptions, readableSources);
      return NextResponse.json({ ok: true, collected: exceptions.length, ...counts });
    } catch (err) {
      // Migration-resilient (the StatusView `safe()` precedent): if this code
      // reaches an environment before the 20261214110000 migration does, the
      // tables don't exist (Prisma P2021). Skip honestly instead of failing
      // every 5 minutes until the migration lands.
      const code = (err as { code?: string } | null)?.code;
      if (code === "P2021" || code === "P2022") {
        return NextResponse.json({ ok: true, skipped: "tables_not_migrated" });
      }
      throw err;
    }
  });
}
