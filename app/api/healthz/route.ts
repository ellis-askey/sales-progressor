// GET /api/healthz — public.
//
// Returns the deployed commit SHA and build timestamp so the prod
// release runbook's MANDATORY HASH CHECK is executable:
//
//   git rev-parse HEAD                        # approved release SHA
//   curl <prod-url>/api/healthz | jq .commitSha   # deployed SHA
//   # the two MUST match
//
// Filed against the runbook after Vercel was observed silently
// skipping the auto-build for commit fbea564 on 2026-06-04
// (docs/active/TODO.md → "Vercel silently skipping auto-builds for
// some pushes"). A deploy pipeline that drops a commit is a runbook
// risk; this endpoint is the cheap detector.
//
// Implementation notes:
//   - VERCEL_GIT_COMMIT_SHA is set automatically by Vercel at build
//     time. Falls back to "unknown" for local dev / non-Vercel hosts.
//   - builtAt is the moment this build was packaged; computed at
//     build by reading the current Date inside Next's build-time
//     codepath (the route is a server component, evaluated at build
//     for static export OR at request time for dynamic). We force
//     dynamic with `revalidate = 0` to ensure builtAt reflects the
//     server's notion of "now this build started serving", not a
//     stale static prerender.
//   - Public by design. The endpoint exposes no secret state; the
//     SHA and the build time are already implied by what Vercel
//     surfaces in its UI for the same deploy.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const BUILT_AT = new Date().toISOString();

// Batch 4A (§4.3): the public Better Stack monitors prove entry-point
// availability only. `?depth=db` adds a BOUNDED database-readiness probe
// (SELECT 1, 3s budget) so one authorised uptime monitor can distinguish
// "app serving" from "app serving AND database ready" — 200 when ready,
// 503 when the app is up but the DB isn't. No schema/table/infra details
// are exposed; db state is a single word. The default (no param) response
// is unchanged and does zero DB work, so the existing 3-minute monitors
// add no database load.
async function dbReady(): Promise<boolean> {
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function GET(req: Request) {
  const base = {
    commitSha: process.env.VERCEL_GIT_COMMIT_SHA ?? "unknown",
    builtAt: BUILT_AT,
    // Echo Vercel deployment metadata that's already public via the
    // dashboard, useful for hash-match operators.
    deployment: {
      environment: process.env.VERCEL_ENV ?? "local",
      region: process.env.VERCEL_REGION ?? null,
    },
  };
  const depth = new URL(req.url).searchParams.get("depth");
  if (depth === "db") {
    const ready = await dbReady();
    return NextResponse.json({ ...base, db: ready ? "ready" : "unavailable" }, { status: ready ? 200 : 503 });
  }
  return NextResponse.json(base);
}
