"use server";

// Server actions for the Automated-emails detail drawer.
//
// Scope is always re-derived from the session here (never trusted from the
// client): every action verifies the target transaction is inside the caller's
// access scope before returning anything about it.

import { deliveryFields, queueDelivery } from "@/lib/email/queue-delivery";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { releaseReviewedRetry } from "@/lib/email/reviewed-retry";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { editedDigest, pendingSnapshot, waitingMail, PARKED } from "@/lib/email/pending-claim";
import { claimNow, dispatchNow } from "@/lib/services/pending-email";
import { movedMailTime } from "@/lib/email/business-hours";
import { toUKDateStr } from "@/lib/utils";

export type PendingActionResult = { ok: true; message: string } | { ok: false; error: string };

// A queued email's transaction, resolved from the recipient contact, checked
// against the caller's scope. Returns the transactionId or null (not allowed).
async function scopedTransactionIdForEmail(emailId: string, scope: ReturnType<typeof getAccessScope>): Promise<string | null> {
  const email = await prisma.outboundEmailQueue.findUnique({
    where: { id: emailId },
    select: { recipientContact: { select: { propertyTransactionId: true } } },
  });
  const txId = email?.recipientContact?.propertyTransactionId;
  if (!txId) return null;
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, txId),
    select: { id: true },
  });
  return tx ? txId : null;
}


export type FileEmailActivityItem = {
  id: string;
  kind: "Chase" | "Notification";
  label: string;        // e.g. "Chase sent" / "Notification sent"
  at: Date;
  deliveryStatus: string;
};

// Recent automated-email activity for one transaction, for the drawer's
// "Activity on this transaction" section. Scoped: returns [] if the caller
// can't see the file.
export async function getFileEmailTimeline(transactionId: string): Promise<FileEmailActivityItem[]> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!tx) return [];

  const [queueRows, messageRows] = await Promise.all([
    prisma.outboundEmailQueue.findMany({
      where: { sentAt: { not: null }, recipientContact: { propertyTransactionId: transactionId } },
      select: { id: true, emailType: true, ...deliveryFields },
      orderBy: { sentAt: "desc" },
      take: 8,
    }),
    prisma.outboundMessage.findMany({
      where: { transactionId, channel: "email", purpose: "chase", isAutomated: true, createdByRole: "director", sentAt: { not: null } },
      select: { id: true, sentAt: true, status: true, deliveredAt: true, failedAt: true },
      orderBy: { sentAt: "desc" },
      take: 8,
    }),
  ]);

  const items: FileEmailActivityItem[] = [];
  for (const r of queueRows) {
    const kind = r.emailType === "CLIENT_CHASE" ? "Chase" : "Notification";
    const { status, reason } = queueDelivery(r);
    items.push({
      id: r.id, kind, at: r.sentAt as Date,
      label: reason ? `${kind} withheld` : `${kind} sent`,
      deliveryStatus: reason ? `${status}. ${reason}` : status,
    });
  }
  for (const m of messageRows) {
    let status = "Sent";
    if (m.status === "failed" || m.failedAt) status = "Failed";
    else if (m.status === "bounced") status = "Bounced";
    else if (m.status === "delivered" || m.deliveredAt) status = "Delivered";
    items.push({ id: m.id, kind: "Chase", label: "Chase sent", at: m.sentAt as Date, deliveryStatus: status });
  }

  items.sort((a, b) => b.at.getTime() - a.at.getTime());
  return items.slice(0, 6);
}

// ── Solicitor (OutboundMessage) preview ─────────────────────────────────────
//
// Message rows are solicitor chases sent directly (never queued), so there's no
// OutboundEmailQueue payload. We do NOT store the sent email for these — only
// the subject, and a one-line internal summary in OutboundMessage.content of the
// form: "Automated confirmation request sent to <firm> for: <step>, <step>."
// (see lib/solicitor-confirm/chase.ts). So we can honestly show the subject, the
// recipient, and WHICH steps were requested (parsed from that summary) — but not
// the exact email body, which isn't kept. The preview says so plainly rather
// than dressing the summary up as the email. Not editable (already sent).

function escapeMessageHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Pull the step labels out of the internal summary line. Stable format, our own
// string. Returns [] if the shape ever changes (caller falls back gracefully).
function parseSolicitorSummarySteps(summary: string): string[] {
  const m = summary.match(/\bfor:\s*(.+?)\.?\s*$/i);
  if (!m) return [];
  return m[1].split(",").map((s) => s.trim()).filter(Boolean);
}

// Honest preview: names the steps we asked the solicitor to confirm, and is
// explicit that the exact sent email isn't archived. Rendered white + full
// width so it sits in the same card the client preview uses.
function solicitorRequestHtml(firm: string, steps: string[]): string {
  const items = steps.length
    ? `<ul style="margin:0 0 18px;padding-left:22px;">${steps.map((s) => `<li style="margin:0 0 8px;">${escapeMessageHtml(s)}</li>`).join("")}</ul>`
    : `<p style="margin:0 0 18px;color:#6b7280;">The requested steps weren't recorded on this row.</p>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;background:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1f2937;">
  <div style="padding:22px 24px;font-size:15px;line-height:1.65;">
      <p style="margin:0 0 14px;">We emailed <strong>${escapeMessageHtml(firm)}</strong> asking them to confirm where things stand with:</p>
      ${items}
      <p style="margin:0;color:#6b7280;font-size:13px;line-height:1.55;">The exact email we sent isn't stored on our side. Open the file to see it on the timeline.</p>
  </div>
</body></html>`;
}

export async function getMessageForPreview(messageId: string): Promise<
  | { ok: true; data: {
      id: string; emailType: string; subject: string; text: string; html: string;
      recipientName: string; recipientEmail: string; recipientRole: string;
      scheduledFor: Date; sentAt: Date | null; errorAt: Date | null;
      editedAt: Date | null; editedByName: string | null;
      canEdit: boolean; transactionId: string;
      contextLabel: string | null; chaseNumber: number | null;
      canOpenInNewWindow: boolean;
    } }
  | { ok: false; error: string }
> {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const msg = await prisma.outboundMessage.findUnique({
    where: { id: messageId },
    select: {
      id: true, transactionId: true, subject: true, content: true, sentEmailHtml: true,
      recipientName: true, recipientEmail: true,
      scheduledFor: true, sentAt: true, failedAt: true, createdAt: true,
    },
  });
  if (!msg || !msg.transactionId) return { ok: false, error: "Message not found." };

  // Multi-tenant guard: caller must be able to see the file this message is on.
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, msg.transactionId),
    select: { id: true },
  });
  if (!tx) return { ok: false, error: "Not found." };

  const firm = msg.recipientName ?? "the solicitor";
  const steps = parseSolicitorSummarySteps(msg.content ?? "");
  // Rows sent from 2026-09-10 carry the real email HTML → show it exactly as the
  // solicitor received it. Older rows have none → fall back to a summary that
  // names the steps and says the body isn't stored.
  const hasRealEmail = !!msg.sentEmailHtml;
  return {
    ok: true,
    data: {
      id: msg.id,
      emailType: "SOLICITOR_CHASE",
      subject: msg.subject ?? "(no subject)",
      text: msg.content ?? "",
      html: hasRealEmail ? msg.sentEmailHtml! : solicitorRequestHtml(firm, steps),
      recipientName: msg.recipientName ?? "(solicitor)",
      recipientEmail: msg.recipientEmail ?? "",
      recipientRole: "solicitor",
      scheduledFor: msg.scheduledFor ?? msg.createdAt,
      sentAt: msg.sentAt,
      errorAt: msg.failedAt,
      editedAt: null,
      editedByName: null,
      canEdit: false,
      transactionId: msg.transactionId,
      // What it is: the step(s) chased, so the drawer names them instead of the
      // generic "Solicitor chase".
      contextLabel: steps.length ? steps.join(", ") : null,
      chaseNumber: null,
      // Only offer "open in a new window" when it's the real email, not the
      // summary fallback.
      canOpenInNewWindow: hasRealEmail,
    },
  };
}

// ── Pending-email controls (race-safe) ──────────────────────────────────────

// Cancel a still-pending email. Atomic compare-and-swap on (sentAt null,
// errorAt null): the drain skips any row with errorAt set, so stamping it here
// removes the row from the send path without a chance of it also sending. If
// the row already sent (or was already cancelled) the updateMany matches 0
// rows and we report that truthfully — no false "cancelled".
// Move a still-pending queued email to a chosen day (upgrade phase 3). Atomic
// on (sentAt null, errorAt null) so a row the drain has already sent or a
// teammate has cancelled can't be moved. Weekend picks roll forward — the
// drain only sends in working hours, so the stored date matches the real send
// day. Start at 08:00 London time on the next open day.

export async function movePendingEmail(emailId: string, dateISO: string): Promise<PendingActionResult> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const txId = await scopedTransactionIdForEmail(emailId, scope);
  if (!txId) return { ok: false, error: "You don't have permission to change this email." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return { ok: false, error: "Pick a date." };
  if (dateISO <= toUKDateStr(new Date())) return { ok: false, error: "Pick a date from tomorrow onwards." };

  const when = movedMailTime(dateISO);
  if (!when || when >= PARKED) return { ok: false, error: "Pick a valid date." };
  const row = await prisma.outboundEmailQueue.findFirst({
    where: { id: emailId, ...waitingMail, recipientContact: { propertyTransactionId: txId } },
  });
  if (!row) return { ok: false, error: "This email is being sent or is no longer pending." };
  if (editedDigest(row)) return { ok: false, error: "Review the combined email on the file to change these updates." };
  const res = await prisma.outboundEmailQueue.updateMany({
    where: { ...pendingSnapshot(row), recipientContact: { propertyTransactionId: txId } },
    data: { scheduledFor: when },
  });
  if (res.count === 0) return { ok: false, error: "This email is being sent or is no longer pending." };
  revalidatePath("/agent/automated-emails");
  revalidatePath(`/agent/transactions/${txId}`);
  return { ok: true, message: `Moved to ${when.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" })}` };
}

export async function cancelPendingEmail(emailId: string): Promise<PendingActionResult> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const txId = await scopedTransactionIdForEmail(emailId, scope);
  if (!txId) return { ok: false, error: "You don't have permission to change this email." };

  const who = session.user.name || session.user.email || "an agent";
  const row = await prisma.outboundEmailQueue.findFirst({
    where: { id: emailId, ...waitingMail, recipientContact: { propertyTransactionId: txId } },
  });
  if (!row) return { ok: false, error: "This email is being sent or is no longer pending." };
  if (editedDigest(row)) return { ok: false, error: "Review the combined email on the file to change these updates." };
  const res = await prisma.outboundEmailQueue.updateMany({
    where: { ...pendingSnapshot(row), recipientContact: { propertyTransactionId: txId } },
    data: { errorAt: new Date(), errorMessage: `Cancelled by ${who}` },
  });
  if (res.count === 0) return { ok: false, error: "This email is being sent or is no longer pending." };
  revalidatePath("/agent/automated-emails");
  revalidatePath(`/agent/transactions/${txId}`); // the file's email card shows this too
  return { ok: true, message: "Email cancelled" };
}

// Immediate and scheduled sends compete for the same unchanged queue row.
export async function sendPendingEmailNow(emailId: string): Promise<PendingActionResult> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const txId = await scopedTransactionIdForEmail(emailId, scope);
  if (!txId) return { ok: false, error: "You don't have permission to send this email." };

  const queued = await prisma.outboundEmailQueue.findFirst({
    where: { id: emailId, ...waitingMail, recipientContact: { propertyTransactionId: txId } },
  });
  if (queued && !await releaseReviewedRetry(queued)) {
    return { ok: false, error: "Check the approved retry, recipient and connection in TSP. Nothing was sent." };
  }
  if (!queued || !await claimNow(prisma, queued)) {
    return { ok: false, error: "This email is being sent or is no longer available. Refresh Auto emails." };
  }
  return dispatchNow(queued, txId, async () => await scopedTransactionIdForEmail(emailId, scope) === txId);
}
