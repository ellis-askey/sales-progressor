import "server-only";
import { prisma } from "@/lib/prisma";
import sgMail from "@sendgrid/mail";

const FEEDBACK_TO   = "inbox@thesalesprogressor.co.uk";
const FEEDBACK_FROM = "Sales Progressor <updates@thesalesprogressor.co.uk>";

export const VALID_CATEGORIES = ["bug", "suggestion", "question"] as const;
export type Category = (typeof VALID_CATEGORIES)[number];

export const MIME_MAP: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  gif: "image/gif", webp: "image/webp",
};

// ── Email sender ──────────────────────────────────────────────────────────────

interface EmailPayload {
  id: string;
  category: Category;
  field1: string;
  field2?: string | null;
  url?: string | null;
  browser?: string | null;
  viewportSize?: string | null;
  userName: string | null;
  userRole: string | null;
  userEmail: string | null;
  agencyName: string | null;
  screenshotBase64?: string | null;
  screenshotFilename?: string | null;
}

export async function sendFeedbackEmail(p: EmailPayload) {
  const LABELS: Record<Category, string> = {
    bug:        "Bug Report",
    suggestion: "Suggestion",
    question:   "Question",
  };
  const BADGE_COLORS: Record<Category, string> = {
    bug:        "#fee2e2",
    suggestion: "#fef3c7",
    question:   "#e0f2fe",
  };
  const BADGE_TEXT: Record<Category, string> = {
    bug:        "#991b1b",
    suggestion: "#92400e",
    question:   "#075985",
  };

  const label = LABELS[p.category];
  const truncated = p.field1.length > 50 ? p.field1.slice(0, 50) + "…" : p.field1;
  const subject = `[${label}] ${truncated}`;

  function esc(s: string | null | undefined) {
    return (s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  let fieldsHtml = "";
  if (p.category === "bug") {
    fieldsHtml = `
      <p style="font-size:12px;color:#6b7280;font-weight:600;text-transform:uppercase;letter-spacing:.06em;margin:0 0 6px">What they were trying to do</p>
      <p style="font-size:14px;color:#111827;white-space:pre-wrap;margin:0 0 20px">${esc(p.field1)}</p>
      <p style="font-size:12px;color:#6b7280;font-weight:600;text-transform:uppercase;letter-spacing:.06em;margin:0 0 6px">What happened instead</p>
      <p style="font-size:14px;color:#111827;white-space:pre-wrap;margin:0">${esc(p.field2 ?? "Not specified")}</p>`;
  } else if (p.category === "suggestion") {
    fieldsHtml = `
      <p style="font-size:12px;color:#6b7280;font-weight:600;text-transform:uppercase;letter-spacing:.06em;margin:0 0 6px">The suggestion</p>
      <p style="font-size:14px;color:#111827;white-space:pre-wrap;margin:0 0 20px">${esc(p.field1)}</p>
      <p style="font-size:12px;color:#6b7280;font-weight:600;text-transform:uppercase;letter-spacing:.06em;margin:0 0 6px">Why it would help</p>
      <p style="font-size:14px;color:#111827;white-space:pre-wrap;margin:0">${esc(p.field2 ?? "Not specified")}</p>`;
  } else {
    fieldsHtml = `
      <p style="font-size:12px;color:#6b7280;font-weight:600;text-transform:uppercase;letter-spacing:.06em;margin:0 0 6px">The question</p>
      <p style="font-size:14px;color:#111827;white-space:pre-wrap;margin:0">${esc(p.field1)}</p>`;
  }

  const roleLabel: Record<string, string> = {
    director: "Director", negotiator: "Negotiator", sales_progressor: "Sales Progressor",
    admin: "Admin", vendor: "Vendor (portal)", purchaser: "Purchaser (portal)",
  };

  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
<div style="max-width:560px;margin:32px auto;padding:0 16px">
  <div style="background:#fff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden">
    <div style="padding:24px 28px;border-bottom:1px solid #f3f4f6">
      <span style="display:inline-block;padding:4px 10px;border-radius:99px;background:${BADGE_COLORS[p.category]};color:${BADGE_TEXT[p.category]};font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">${label}</span>
      <p style="margin:12px 0 4px;font-size:13px;color:#374151">
        <strong>${esc(p.userName ?? "Unknown user")}</strong>
        ${p.userRole ? ` · ${esc(roleLabel[p.userRole] ?? p.userRole)}` : ""}
        ${p.agencyName ? ` · ${esc(p.agencyName)}` : ""}
      </p>
      ${p.userEmail ? `<p style="margin:0;font-size:12px;color:#6b7280">${esc(p.userEmail)}</p>` : ""}
    </div>
    <div style="padding:24px 28px;border-bottom:1px solid #f3f4f6">
      ${fieldsHtml}
    </div>
    <div style="padding:20px 28px;background:#f9fafb">
      <p style="font-size:11px;color:#9ca3af;font-weight:600;text-transform:uppercase;letter-spacing:.06em;margin:0 0 8px">Context</p>
      ${p.url ? `<p style="font-size:12px;color:#6b7280;margin:0 0 4px"><strong>URL:</strong> ${esc(p.url)}</p>` : ""}
      ${p.browser ? `<p style="font-size:12px;color:#6b7280;margin:0 0 4px"><strong>Browser:</strong> ${esc(p.browser)}</p>` : ""}
      ${p.viewportSize ? `<p style="font-size:12px;color:#6b7280;margin:0 0 4px"><strong>Viewport:</strong> ${esc(p.viewportSize)}</p>` : ""}
      ${p.screenshotFilename ? `<p style="font-size:12px;color:#6b7280;margin:4px 0 0"><strong>Screenshot:</strong> attached (${esc(p.screenshotFilename)})</p>` : ""}
      <p style="font-size:11px;color:#d1d5db;margin:12px 0 0">ID: ${p.id} · Reply to this email to respond directly to the user</p>
    </div>
  </div>
</div>
</body></html>`;

  const text = [
    `[${label}]`,
    `From: ${p.userName ?? "Unknown"} (${roleLabel[p.userRole ?? ""] ?? p.userRole ?? "unknown"})${p.agencyName ? ` at ${p.agencyName}` : ""}`,
    p.userEmail ? `Email: ${p.userEmail}` : "",
    "",
    p.category === "bug"
      ? `What they were trying to do:\n${p.field1}\n\nWhat happened instead:\n${p.field2 ?? "Not specified"}`
      : p.category === "suggestion"
      ? `Suggestion:\n${p.field1}\n\nWhy it would help:\n${p.field2 ?? "Not specified"}`
      : `Question:\n${p.field1}`,
    "",
    p.url ? `URL: ${p.url}` : "",
    p.browser ? `Browser: ${p.browser}` : "",
    p.viewportSize ? `Viewport: ${p.viewportSize}` : "",
    `ID: ${p.id}`,
  ].filter(Boolean).join("\n");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const msg: any = {
    to:      FEEDBACK_TO,
    from:    FEEDBACK_FROM,
    subject,
    text,
    html,
    ...(p.userEmail ? { replyTo: p.userEmail } : {}),
  };

  if (p.screenshotBase64 && p.screenshotFilename) {
    const ext  = p.screenshotFilename.split(".").pop()?.toLowerCase() ?? "png";
    const mime = MIME_MAP[ext] ?? "image/png";
    msg.attachments = [{ content: p.screenshotBase64, filename: p.screenshotFilename, type: mime, disposition: "attachment" }];
  }

  await sgMail.send(msg);

  await prisma.feedbackSubmission.update({
    where: { id: p.id },
    data: { emailSent: true, emailSentAt: new Date() },
  });
}
