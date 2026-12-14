// POST /api/support/attachments/upload-url (Business OS Batch 7B, M4)
// Mints a one-time signed URL so a support attachment goes straight to
// storage (same direct-upload pattern as /api/transactions/[id]/documents/
// upload-url, bypassing the ~4.5 MB serverless body cap). The storage path is
// derived ENTIRELY from the session actor's org (support/agency-<id>/ etc.,
// Law 7 — never from client input), so an upload can only ever land under the
// caller's own prefix; the message send later refuses any path outside it.
// Superadmin-safe: the TSP side mints under support/tsp/ for reply
// attachments. The rows are recorded by the send actions, not here.

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { forbidViewer } from "@/lib/session";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { mintSupportAttachmentUploadUrl } from "@/lib/services/support/attachments";
import type { SupportActor } from "@/lib/services/support/service";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const viewerBlock = forbidViewer(session);
  if (viewerBlock) return viewerBlock;

  const actor: SupportActor = {
    userId: session.user.id,
    agencyId: session.user.agencyId || null,
    businessId: session.user.progressionBusinessId || null,
    isSuperadmin: hasSuperAdminPowers(session),
  };
  if (!actor.agencyId && !actor.businessId && !actor.isSuperadmin) {
    return NextResponse.json(
      { error: "Support messaging is for agency and progression-business accounts." },
      { status: 403 },
    );
  }

  let body: { fileName?: string; mimeType?: string; sizeBytes?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  try {
    const result = await mintSupportAttachmentUploadUrl(actor, {
      fileName: typeof body.fileName === "string" ? body.fileName : "",
      mimeType: typeof body.mimeType === "string" ? body.mimeType : "",
      sizeBytes: Number(body.sizeBytes),
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json(result);
  } catch {
    // Storage unconfigured or unreachable — honest failure, never a fake URL.
    return NextResponse.json(
      { error: "We couldn't start the upload. Please try again." },
      { status: 500 },
    );
  }
}
