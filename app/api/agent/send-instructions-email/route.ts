import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { sendEmail, isSuppressed } from "@/lib/email";
import { checkInviteLimit, rateLimitJson } from "@/lib/ratelimit";

export async function POST(req: NextRequest) {
  const session = await requireSession();

  const rl = await checkInviteLimit(session.user.id).catch(() => ({ success: true, reset: 0, remaining: 999 }));
  if (!rl.success) {
    return NextResponse.json(rateLimitJson(rl), { status: 429 });
  }

  const { to, domain, records } = await req.json();

  if (!to || !domain || !records) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  const sent = await sendEmail({
    to,
    subject: `DNS setup required for ${domain} — Sales Progressor`,
    text: [
      `Hi,`,
      ``,
      `${session.user.name} needs the following DNS records added to ${domain} so that Sales Progressor can send emails on their behalf.`,
      ``,
      `Please add these CNAME records in your DNS settings:`,
      ``,
      records,
      ``,
      `Once added, the records typically propagate within 30 minutes (up to 48 hours in some cases).`,
      ``,
      `If you have any questions, please reply to this email.`,
    ].join("\n"),
  });

  if (!sent || isSuppressed(sent)) return NextResponse.json({ok:false},{status:502});
  return NextResponse.json({ ok: true });
}
