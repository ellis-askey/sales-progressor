import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recordEvent } from "@/lib/command/events/write";
import sgMail from "@sendgrid/mail";
import { createClient } from "@supabase/supabase-js";

import { sendFeedbackEmail, VALID_CATEGORIES, MIME_MAP, type Category } from "@/lib/services/feedback-submission";

export async function POST(req: NextRequest) {
  try {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY!);

  const body = await req.json();
  const {
    category, field1, field2,
    screenshotBase64, screenshotFilename,
    url, browser, viewportSize, userAgent,
    portalToken,
  } = body;

  // ── Validate ──────────────────────────────────────────────────────────────
  if (!VALID_CATEGORIES.includes(category)) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }
  if (!field1?.trim()) {
    return NextResponse.json({ error: "field1 is required" }, { status: 400 });
  }

  // ── Auth ──────────────────────────────────────────────────────────────────
  let userId: string | null = null;
  let userRole: string | null = null;
  let userEmail: string | null = null;
  let userName: string | null = null;
  let agencyId: string | null = null;
  let agencyName: string | null = null;

  const session = await getServerSession(authOptions);
  if (session) {
    userId    = session.user.id;
    userRole  = session.user.role;
    userEmail = session.user.email ?? null;
    userName  = session.user.name ?? null;
    agencyId  = session.user.agencyId ?? null;
    if (agencyId) {
      const ag = await prisma.agency.findUnique({ where: { id: agencyId }, select: { name: true } });
      agencyName = ag?.name ?? null;
    }
  } else if (portalToken) {
    const contact = await prisma.contact.findFirst({
      where: { portalToken },
      select: { name: true, email: true, roleType: true, propertyTransactionId: true },
    });
    if (!contact) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
    userRole  = contact.roleType;
    userEmail = contact.email ?? null;
    userName  = contact.name;
    if (contact.propertyTransactionId) {
      const tx = await prisma.propertyTransaction.findUnique({
        where: { id: contact.propertyTransactionId },
        select: { agencyId: true, agency: { select: { name: true } } },
      });
      agencyId   = tx?.agencyId ?? null;
      agencyName = tx?.agency?.name ?? null;
    }
  } else {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  // ── Screenshot upload ─────────────────────────────────────────────────────
  let screenshotUrl: string | null = null;
  let uploadedPath: string | null = null;

  if (screenshotBase64 && screenshotFilename) {
    const ext = screenshotFilename.split(".").pop()?.toLowerCase() ?? "";
    const mimeType = MIME_MAP[ext];
    if (!mimeType) {
      return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
    }
    // ~5 MB limit: base64 inflates ~33%, so 5MB → ≤6.8M chars
    if (screenshotBase64.length > 6_800_000) {
      return NextResponse.json({ error: "File too large (max 5 MB)" }, { status: 400 });
    }
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
    );
    const buffer = Buffer.from(screenshotBase64, "base64");
    const path   = `${Date.now()}-${Math.random().toString(36).slice(2)}-${screenshotFilename}`;
    const { error: upErr } = await supabase.storage
      .from("feedback-screenshots")
      .upload(path, buffer, { contentType: mimeType });
    if (!upErr) {
      uploadedPath = path;
      const { data: signed } = await supabase.storage
        .from("feedback-screenshots")
        .createSignedUrl(path, 60 * 60 * 24 * 7);
      screenshotUrl = signed?.signedUrl ?? null;
    }
    if (!portalToken && !screenshotUrl) {
      if (uploadedPath) await supabase.storage.from("feedback-screenshots").remove([uploadedPath]);
      return NextResponse.json({error:"Attachment failed"},{status:422});
    }
  }

  // ── Persist ───────────────────────────────────────────────────────────────
  const submission = await prisma.feedbackSubmission.create({
    data: {
      category,
      userId,
      userRole,
      userEmail,
      agencyId,
      field1: field1.trim(),
      field2: field2?.trim() || null,
      url:          url ?? null,
      browser:      browser ?? null,
      viewportSize: viewportSize ?? null,
      userAgent:    userAgent ?? null,
      screenshotUrl,
      screenshotFilename: screenshotFilename ?? null,
    },
  });

  // Command Centre event log.
  await recordEvent({
    type: "feedback_submitted",
    agencyId: agencyId ?? undefined,
    userId: userId ?? undefined,
    isInternalUser: userRole === "admin" || userRole === "superadmin" || userRole === "sales_progressor",
    entityType: "FeedbackSubmission",
    entityId: submission.id,
    metadata: { category },
  });

  // ── Email (fire-and-forget — never block the response) ────────────────────
  sendFeedbackEmail({
    id:         submission.id,
    category:   category as Category,
    field1:     submission.field1 ?? "",
    field2:     submission.field2,
    url:        submission.url,
    browser:    submission.browser,
    viewportSize: submission.viewportSize,
    userName,
    userRole,
    userEmail,
    agencyName,
    screenshotBase64: uploadedPath ? screenshotBase64 : null,
    screenshotFilename: uploadedPath ? screenshotFilename : null,
  }).catch(console.error);

  console.log(`[AUDIT] feedback_submitted feedbackId=${submission.id} category=${category} userId=${userId ?? "portal"} agencyId=${agencyId ?? "unknown"}`);
  return NextResponse.json({ success: true, id: submission.id });
  } catch (err) {
    console.error("[feedback] POST error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
