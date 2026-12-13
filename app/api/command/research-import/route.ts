// Dot research intake endpoint (Business OS Batch 3A). Superadmin-gated.
// GET  ?template=1          → the CSV template for Dot's research output
// POST { mode: "preview" }  → parse + screen, NO writes (counts + row errors)
// POST { mode: "commit" }   → idempotent import (content-hash batch +
//                             (batchId,rowIndex) skipDuplicates — safe retry).
// An API route (not a server action) because research files can exceed the
// server-action body ceiling; imports never send email or activate anything.

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { commandDb } from "@/lib/command/prisma";
import {
  researchCsvTemplate,
  previewResearchImport,
  commitResearchImport,
} from "@/lib/command/research-intake";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Vercel Functions cap request bodies at 4.5MB by default (§7 — the larger
// opt-in is deliberately NOT enabled). The client splits bigger files into
// row-complete parts under this ceiling; each part is its own idempotent
// batch, so retries/resume stay safe and history keeps accurate counts.
const MAX_BYTES = 3_500_000; // headroom under Vercel's 4.5MB ceiling

async function guard() {
  const session = await getServerSession(authOptions);
  if (!session || !hasSuperAdminPowers(session)) {
    return { session: null, res: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { session, res: null };
}

export async function GET(req: NextRequest) {
  const { res } = await guard();
  if (res) return res;
  if (req.nextUrl.searchParams.get("template")) {
    return new NextResponse(researchCsvTemplate(), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="tsp-research-template.csv"',
      },
    });
  }
  return NextResponse.json({ error: "Unknown request" }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const { session, res } = await guard();
  if (res) return res;

  const body = (await req.json().catch(() => null)) as { mode?: string; fileName?: string; text?: string } | null;
  if (!body?.text || typeof body.text !== "string") {
    return NextResponse.json({ error: "Missing file content" }, { status: 400 });
  }
  if (Buffer.byteLength(body.text, "utf8") > MAX_BYTES) {
    return NextResponse.json(
      { error: "Part too large (3.5MB max per request) — the uploader splits large files automatically; use it rather than posting directly." },
      { status: 413 },
    );
  }

  if (body.mode === "preview") {
    const { screened: _screened, ...preview } = await previewResearchImport(commandDb, body.text);
    return NextResponse.json(preview);
  }
  if (body.mode === "commit") {
    const result = await commitResearchImport(commandDb, {
      fileName: body.fileName ?? "research.csv",
      text: body.text,
      importedById: session!.user?.id ?? null,
    });
    return NextResponse.json(result);
  }
  return NextResponse.json({ error: "Unknown mode" }, { status: 400 });
}
