import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recordEvent } from "@/lib/command/events/write";
import { sendEmail, parseEmailMessage, resolveSenderForTransaction, buildOutboundMessageId, isTransientSendError } from "@/lib/email";
import { checkEmailLimit, rateLimitJson } from "@/lib/ratelimit";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { scopedChaseTask, chaseSendId, commitChaseLog } from "@/lib/services/chase-log";
import { resolveEmailSignature } from "@/lib/email/signature";
import { resolveClientSignoff } from "@/lib/email/client-signoff";
import { sanitizeChaseBodyHtml } from "@/lib/email/sanitize-signature";
import { shouldAddSignOff } from "@/lib/email/sign-off";
import { agencyLogoHeaderHtml } from "@/lib/email/logo-header";
import { getAgencyLogoUrl } from "@/lib/supabase-storage";
import type { LogoScale, LogoAlign } from "@/lib/image/logo";
import type { EmailAttachment } from "@/lib/email";

// SendGrid caps a message at ~30MB; keep the base64 total well under that.
const MAX_ATTACHMENT_CHARS = 28 * 1024 * 1024;

// Keep only well-formed attachments and enforce the total size ceiling.
function sanitizeAttachments(input: unknown): EmailAttachment[] {
  if (!Array.isArray(input)) return [];
  const out: EmailAttachment[] = [];
  let total = 0;
  for (const a of input) {
    if (!a || typeof a !== "object") continue;
    const { content, filename, type } = a as Record<string, unknown>;
    if (typeof content !== "string" || typeof filename !== "string" || typeof type !== "string") continue;
    total += content.length;
    if (total > MAX_ATTACHMENT_CHARS) break;
    out.push({ content, filename, type, disposition: "attachment" });
  }
  return out;
}

function escapeHtmlBody(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });

  const { chaseTaskId, chaseTaskIds, chaseOperationId, transactionId, toEmail, toName, messageText, ccEmails, bodyHtml, attachments, signatureStyle, signOff, signOffInBody, signatureInBody } = await req.json();
  if (!transactionId || !toEmail || !messageText) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }
  const validCcEmails: string[] = Array.isArray(ccEmails) ? ccEmails.filter(Boolean) : [];
  const validAttachments = sanitizeAttachments(attachments);

  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      propertyAddress: true,
      activeBuyerRoundId: true,
      agencyId: true,
      progressionBusinessId: true,
      agency: { select: { name: true, logoPath: true, logoTileColor: true, logoScale: true, logoAlign: true } },
    },
  });
  if (!tx) return NextResponse.json({ error: "Transaction not found" }, { status: 404 });

  // Dead-round guard: this route sends to a free-chosen To/Cc address, so even a
  // hand-picked or pre-filled recipient must be checked. A superseded
  // (fallen-through) buyer from a previous round stays on the file as a purchaser
  // Contact with a live email; they must never receive client comms about the new
  // buyer's sale. Block the send if any To/Cc matches such a contact.
  const purchaserEmails = await prisma.contact.findMany({
    where: { propertyTransactionId: transactionId, roleType: "purchaser", email: { not: null } },
    select: { email: true, buyerRoundId: true },
  });
  const deadRoundEmails = new Set(
    purchaserEmails
      .filter((c) => !isActiveRoundContact({ roleType: "purchaser", buyerRoundId: c.buyerRoundId }, tx.activeBuyerRoundId))
      .map((c) => c.email!.toLowerCase()),
  );
  // A returning buyer can be on both rounds with one address: the live round wins.
  for (const c of purchaserEmails) {
    if (isActiveRoundContact({ roleType: "purchaser", buyerRoundId: c.buyerRoundId }, tx.activeBuyerRoundId)) deadRoundEmails.delete(c.email!.toLowerCase());
  }
  const targeted = [toEmail, ...validCcEmails].map((e) => String(e).toLowerCase());
  if (targeted.some((e) => deadRoundEmails.has(e))) {
    return NextResponse.json(
      { error: "That recipient is a buyer from a previous, fallen-through sale on this file, so we didn't send. Choose the current buyer." },
      { status: 409 },
    );
  }

  if ((chaseTaskId != null && typeof chaseTaskId !== "string") ||
      (chaseTaskIds != null && (!Array.isArray(chaseTaskIds) || chaseTaskIds.some((id) => typeof id !== "string" || !id)))) {
    return NextResponse.json({ error: "Invalid chase tasks" }, { status: 400 });
  }
  const linkedIds = [...new Set([...(chaseTaskId ? [chaseTaskId] : []), ...(chaseTaskIds ?? [])])] as string[];
  const tasks = await Promise.all(linkedIds.map((id) => scopedChaseTask(transactionId, id, scope)));
  if (tasks.some((task) => !task)) {
    return NextResponse.json({ error: "Chase task not found for this property" }, { status: 404 });
  }
  // Idempotency identity. A linked chase (one or more chase tasks) MUST carry a
  // uuid operation id so the send can be claimed server-side — this guarantees
  // no linked chase-email caller is left without duplicate protection. Unlinked
  // sends (e.g. the Tasks reach-out modal, which passes no chase tasks) are exempt
  // and keep their own in-flight guard.
  const UUID_RE = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  if (linkedIds.length && (typeof chaseOperationId !== "string" || !UUID_RE.test(chaseOperationId))) {
    return NextResponse.json({ error: "A valid chaseOperationId is required for a linked chase" }, { status: 400 });
  }

  const chaseCode = tasks[0]?.reminderLog.reminderRule.targetMilestoneCode;

  const rateLimit = await checkEmailLimit(session.user.id).catch(() => ({ success: true, reset: 0, remaining: 50 }));
  if (!rateLimit.success) {
    return NextResponse.json(rateLimitJson(rateLimit), { status: 429 });
  }

  const { subject, body } = parseEmailMessage(messageText);
  const fullSubject = subject.includes(tx.propertyAddress)
    ? subject
    : `${subject} — ${tx.propertyAddress}`;

  const { from, replyTo } = await resolveSenderForTransaction(transactionId, session.user);

  // Signature — resolved once by the single resolver (BASIC / IMAGE / CUSTOM),
  // following the sending agent. The AI no longer writes a closing sign-off in
  // the body; the app owns it now. Body stays the agent's text; then the chosen
  // sign-off phrase (BASIC-family only — an image/custom signature carries its
  // own), then the signature. The preview (/api/chase/signature-preview) mirrors
  // this so what the agent sees is what goes out.
  const resolvedStyle =
    signatureStyle === "basic" || signatureStyle === "logo" || signatureStyle === "image" || signatureStyle === "custom"
      ? signatureStyle
      : "default";
  // On an external progression business's file, follow the sender's PER-CLIENT
  // sign-off for this client agency (falling back to the generic in-house block),
  // honouring the chosen style (incl. the client agency's logo); otherwise the
  // sender's own per-user signature, exactly as before.
  let sig: { html: string; text: string };
  if (tx.progressionBusinessId) {
    const me = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { name: true, phone: true, directMobile: true },
    });
    sig = await resolveClientSignoff({
      businessId: tx.progressionBusinessId,
      agencyId: tx.agencyId,
      identity: {
        name: me?.name ?? session.user.name ?? "",
        company: tx.agency?.name ?? "",
        phone: me?.directMobile ?? me?.phone ?? null,
      },
      style: resolvedStyle,
      logoBandHtml: agencyLogoHeaderHtml({
        logoUrl: getAgencyLogoUrl(tx.agency?.logoPath),
        tileColor: tx.agency?.logoTileColor,
        scale: (tx.agency?.logoScale ?? null) as LogoScale | null,
        align: (tx.agency?.logoAlign ?? null) as LogoAlign | null,
      }),
    });
  } else {
    sig = await resolveEmailSignature({
      userId: session.user.id,
      agency: tx.agency,
      fallbackName: session.user.name,
      signatureStyle: resolvedStyle,
    });
  }
  // Rich-text body from the composer (sanitised) when provided; otherwise the
  // legacy plain-text-to-HTML path. The plain-text part is always the plain body.
  const renderedBody = typeof bodyHtml === "string" && bodyHtml.trim()
    ? sanitizeChaseBodyHtml(bodyHtml)
    : escapeHtmlBody(body).replace(/\r?\n/g, "<br>");
  // Sign-off phrase sits above the signature block — added only when the
  // signature doesn't already carry one (built-in and block-only pasted
  // signatures need ours; a pasted signature that opens with "Best regards," or
  // an image signature already has it). One sign-off, never two, never none.
  // See lib/email/sign-off.ts.
  const signOffPhrase = typeof signOff === "string" && signOff.trim() ? signOff.trim() : "Kind regards,";
  // When the caller already seeded the sign-off into the body (the chase drawer
  // does, editable, matching New email), don't add a second one — just append the
  // signature. Callers that don't set the flag (e.g. the Tasks reach-out modal)
  // keep the original behaviour: the app adds the phrase when the signature has none.
  const addSignOff = !signOffInBody && shouldAddSignOff(sig.html);
  const signOffHtml = addSignOff
    ? `<p style="margin:22px 0 0;font-size:13px;color:#111827;line-height:1.6;">${escapeHtmlBody(signOffPhrase)}</p>`
    : "";
  const signOffText = addSignOff ? `\n\n${signOffPhrase}` : "";
  // signatureInBody: the composer already seeded the signature into the editable
  // body (New email + chase drawer), so DON'T append it again — sending it twice
  // would double-sign. Callers without the flag keep the server-appended block.
  const appendedSig = signatureInBody ? "" : sig.html;
  const html = `<div style="font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;color:#111827;line-height:1.6;">${renderedBody}${signOffHtml}${appendedSig}</div>`;

  // ── Server-side send idempotency (claim-before-send) ──────────────────────
  // A linked chase derives a deterministic send id from (actor, sale, sorted
  // task ids, operation id). The OutboundMessage PK is the uniqueness constraint:
  // we claim the row BEFORE dispatch, so a retry / lost response / concurrent
  // submit / second tab resolves to the SAME row and never sends a duplicate.
  // Unlinked sends keep the prior behaviour (random-id mirror, created post-send).
  const sendId = linkedIds.length ? chaseSendId(session.user.id, transactionId, linkedIds, chaseOperationId) : undefined;
  // Deterministic RFC Message-ID per operation when claiming (stable across the
  // claim and the success update); time-seeded only on the unlinked fallback.
  const outboundMessageId = sendId
    ? buildOutboundMessageId(sendId)
    : buildOutboundMessageId(`chase-${transactionId}-${Date.now()}`);
  const sentAt = new Date();
  const ccSuffix = validCcEmails.length ? ` · CC: ${validCcEmails.join(", ")}` : "";
  // Phase 1 commit 4d — buyerRoundId stamping: the drawer passes chaseTaskId; a
  // PM-side rule maps to the active buyer round. contactIds is always [] here (the
  // email-mirror row, not the comm-log row /api/comms writes).
  const stampBuyerRoundId = chaseCode?.startsWith("PM") ? tx.activeBuyerRoundId : null;
  const mirrorData = {
    transactionId,
    type: "outbound" as const,
    method: "email" as const,
    contactIds: [] as string[],
    content: `Email to ${toName ? `${toName} (${toEmail})` : toEmail}${ccSuffix}: ${messageText}`,
    subject: fullSubject,
    recipientEmail: toEmail,
    sentEmailHtml: html,
    sentFromEmail: from,
    internetMessageId: outboundMessageId,
    createdById: session.user.id,
    buyerRoundId: stampBuyerRoundId,
  };

  if (sendId) {
    // find-then-create inside a Serializable txn (commitChaseLog retries P2002),
    // so a concurrent duplicate resolves to the SAME row (replay) and never sends.
    const claim = await commitChaseLog(async (db) => {
      const existing = await db.outboundMessage.findUnique({ where: { id: sendId } });
      if (existing) return { row: existing, replay: true as const };
      const row = await db.outboundMessage.create({ data: { ...mirrorData, id: sendId, status: "queued" } });
      return { row, replay: false as const };
    });
    if (claim.replay) {
      // A prior claim exists — NEVER send again. "queued" = a prior attempt whose
      // provider acceptance is unconfirmed (do not auto-resend); any further-along
      // status means the email already left, so report success. Confirmed failures
      // are rolled back (deleted) below, so they never reach this replay branch.
      const st = claim.row.status;
      if (st === "queued") {
        return NextResponse.json({ ok: false, unconfirmed: true, status: st, subject: fullSubject }, { status: 200 });
      }
      return NextResponse.json({ ok: true, replay: true, status: st, subject: fullSubject, historyRecorded: true });
    }
  }

  // ── Dispatch ──────────────────────────────────────────────────────────────
  try {
    await sendEmail({ to: toEmail, cc: validCcEmails, subject: fullSubject, text: body + signOffText + (signatureInBody ? "" : sig.text), html, from, replyTo, messageId: outboundMessageId, outboundMessageId: sendId ?? undefined, ...(validAttachments.length ? { attachments: validAttachments } : {}) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Email send failed";
    console.error("[send-email]", message);
    if (sendId) {
      if (isTransientSendError(err)) {
        // Uncertain acceptance (network/timeout/429/5xx) — the message MAY have
        // gone. Keep the claim "queued" so a resend is blocked, and report
        // unconfirmed. NEVER auto-resend; the SendGrid webhook resolves the queued
        // row's true delivery state asynchronously.
        return NextResponse.json({ ok: false, unconfirmed: true, status: "queued", error: message }, { status: 502 });
      }
      // Confirmed rejection (4xx) — the message did NOT leave. Roll the claim back
      // so the SAME operation can retry cleanly.
      await prisma.outboundMessage.delete({ where: { id: sendId } }).catch(() => {});
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }

  // ── Post-send bookkeeping (email already accepted for sending) ─────────────
  try {
    if (sendId) {
      await prisma.outboundMessage.update({ where: { id: sendId }, data: { status: "sent", sentAt } });
    } else {
      await prisma.outboundMessage.create({ data: { ...mirrorData, sentAt } });
    }
  } catch {
    // The send happened but the mirror write/flip failed; the webhook will still
    // advance the (queued) row on delivery. Report sent, history uncertain.
    await recordEvent({ type: "chase_sent", agencyId: session.user.agencyId || undefined, userId: session.user.id, entityType: "PropertyTransaction", entityId: transactionId, metadata: { via: "manual", toEmail, ccCount: validCcEmails.length, chaseTaskId: chaseTaskId ?? null } }).catch(() => {});
    return NextResponse.json({ ok: true, subject: fullSubject, historyRecorded: false, status: "sent" });
  }

  // Command Centre event log — manual chase send from the agent surface.
  await recordEvent({
    type: "chase_sent",
    agencyId: session.user.agencyId || undefined,
    userId: session.user.id,
    entityType: "PropertyTransaction",
    entityId: transactionId,
    metadata: { via: "manual", toEmail, ccCount: validCcEmails.length, chaseTaskId: chaseTaskId ?? null },
  });

  return NextResponse.json({ ok: true, subject: fullSubject, status: "sent" });
}
