// Shared context + helpers for the human-driven enquiry chase (the send-a-chase
// drawer + its AI "Generate"). Mirrors the auto-chase cron's resolution in
// lib/enquiries/chase.ts so a hand-sent chase is identical to an automatic one
// bar the edits: same recipient (the court's solicitor), same sender identity +
// signature, same tokenised /s/ update link. Used by app/actions/enquiries.ts
// (compose + send) and app/api/ai/generate-enquiry-chase (the draft writer).

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { buildEnquiryChaseEmail } from "@/lib/enquiries/chase-email";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveAgentSignatureForFile } from "@/lib/email/agent-signature-for-file";
import { resolveClientSignoff } from "@/lib/email/client-signoff";
import { signSolicitorToken } from "@/lib/solicitor-confirm/token";
import { extractFirstName } from "@/lib/contacts/displayName";
import type { EnquiryCourt } from "@/lib/enquiries/tracker";
import { sendChainEmail, buildOutboundMessageId, classifyChainSendError, type EmailAttachment } from "@/lib/email";
import { resolveSolicitorContactForAgency } from "@/lib/services/solicitor-cc";
import { resolveEmailSignature } from "@/lib/email/signature";
import { sanitizeChaseBodyHtml } from "@/lib/email/sanitize-signature";
import { markEnquiryChased } from "@/lib/enquiries/tracker";
import { logChaseSend, logEnquiryChaseComm, createEnquiryChaseRecord, markEnquiryChaseSent, markEnquiryChaseFailed } from "@/lib/enquiries/chase-log";

export type EnquiryChaseContext = {
  tx: { id: string; propertyAddress: string; agencyId: string | null };
  court: EnquiryCourt;
  seller: boolean;
  solContact: { id: string; email: string | null; name: string | null; secondaryEmail: string | null } | null;
  solFirm: { name: string } | null;
  clients: { contactId: string; name: string; email: string }[];
  clientNames: string[];
  agencyId: string | null;
  ownerId: string | null;
  from: string;
  replyTo?: string;
  senderName: string;
  agencyName: string;
  recipientFirstName?: string;
  chaseCount: number;
  updateUrl: string;
  signatureHtml: string | null;
  signatureText: string | null;
  mail: { subject: string; text: string; html: string };
};

// Resolve everything a manual enquiry chase needs — recipient, CC candidates,
// sender identity + signature, the /s/ update link, and the default (editable)
// draft. Returns null when the loop is gone (closed / no tracker).
export async function resolveEnquiryChaseContext(transactionId: string): Promise<EnquiryChaseContext | null> {
  const tracker = await prisma.enquiryTracker.findUnique({
    where: { transactionId },
    select: {
      currentlyWith: true,
      closedAt: true,
      chaseCount: true,
      transaction: {
        select: {
          id: true,
          propertyAddress: true,
          agencyId: true,
          progressionBusinessId: true,
          assignedUserId: true,
          agentUserId: true,
          serviceType: true,
          agency: { select: { name: true } },
          vendorSolicitorContact: { select: { id: true, email: true, name: true, secondaryEmail: true } },
          vendorSolicitorFirm: { select: { name: true } },
          purchaserSolicitorContact: { select: { id: true, email: true, name: true, secondaryEmail: true } },
          purchaserSolicitorFirm: { select: { name: true } },
          activeBuyerRoundId: true,
          contacts: { select: { id: true, name: true, email: true, roleType: true, buyerRoundId: true } },
        },
      },
    },
  });
  if (!tracker?.transaction) return null;
  const tx = tracker.transaction;
  const court = tracker.currentlyWith as EnquiryCourt;
  const seller = court === "seller_solicitor";
  const side: "vendor" | "purchaser" = seller ? "vendor" : "purchaser";
  const solContact = seller ? tx.vendorSolicitorContact : tx.purchaserSolicitorContact;
  const solFirm = seller ? tx.vendorSolicitorFirm : tx.purchaserSolicitorFirm;

  // Clients on the RECIPIENT's side — the ones we CC by default. Scoped to the
  // active round so a relisted file never CCs or names an archived buyer.
  const clients = tx.contacts
    .filter((c) => c.roleType === (seller ? "vendor" : "purchaser") && isActiveRoundContact(c, tx.activeBuyerRoundId) && !!c.email && !!c.name)
    .map((c) => ({ contactId: c.id, name: c.name as string, email: c.email as string }));
  const clientNames = tx.contacts
    .filter((c) => c.roleType === (seller ? "vendor" : "purchaser") && isActiveRoundContact(c, tx.activeBuyerRoundId))
    .map((c) => c.name)
    .filter((n): n is string => !!n);

  // Sender identity + signature (mirrors chase.ts).
  const ownerId = tx.assignedUserId ?? tx.agentUserId;
  const { from, replyTo } = await resolveAgencySenderForTransaction(tx.id, { persona: "personal" });
  let senderName = tx.agency?.name ?? "The Sales Progressor";
  const agencyName = tx.agency?.name ?? "The Sales Progressor";
  let ownerAgent: { name: string | null; agencyId: string | null; phone: string | null; directMobile: string | null } | null = null;
  if (ownerId) {
    ownerAgent = await prisma.user.findUnique({
      where: { id: ownerId },
      select: { name: true, agencyId: true, phone: true, directMobile: true },
    });
    if (ownerAgent?.name) senderName = ownerAgent.name;
  }
  const agentSig = await resolveAgentSignatureForFile({
    serviceType: tx.serviceType,
    agentUserId: tx.agentUserId,
    assignedUserId: tx.assignedUserId,
    agentName: senderName,
    agency: tx.agency,
  });
  const inHouseSig = !agentSig && ownerAgent && !ownerAgent.agencyId
    ? await resolveClientSignoff({
        businessId: tx.progressionBusinessId,
        agencyId: tx.agencyId,
        identity: { name: senderName, company: tx.agency?.name ?? "", phone: ownerAgent.directMobile ?? ownerAgent.phone ?? null },
      })
    : null;
  const signatureHtml = agentSig?.html ?? inHouseSig?.html ?? null;
  const signatureText = agentSig?.text ?? (inHouseSig ? inHouseSig.text.trim() : null);

  const token = signSolicitorToken(tx.id, side);
  const base = process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";
  const updateUrl = `${base}/s/${token}`;
  const recipientFirstName = solContact?.name ? extractFirstName(solContact.name) : undefined;

  const mail = buildEnquiryChaseEmail({
    court,
    address: tx.propertyAddress,
    clientNames,
    recipientFirstName,
    senderName,
    agencyName,
    provideUpdateUrl: updateUrl,
    agentSignatureHtml: signatureHtml,
    agentSignatureText: signatureText,
  });

  return {
    tx: { id: tx.id, propertyAddress: tx.propertyAddress, agencyId: tx.agencyId },
    court,
    seller,
    solContact,
    solFirm,
    clients,
    clientNames,
    agencyId: tx.agencyId,
    ownerId,
    from,
    replyTo,
    senderName,
    agencyName,
    recipientFirstName,
    chaseCount: tracker.chaseCount,
    updateUrl,
    signatureHtml,
    signatureText,
    mail,
  };
}

// Rebuild the sent HTML from the agent's edited plain text: paragraphs become
// <p>, a lone /s/ update link becomes the same dark "Provide an update" button the
// auto-chase uses (any other lone URL becomes a plain link). Keeps a hand-edited
// chase looking like the template even after edits.
export function enquiryChaseTextToHtml(text: string): string {
  const escH = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const WRAP = "font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#111;";
  const BTN = "display:inline-block;background:#111;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:600;";
  const paras = text
    .split(/\r?\n\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b) => {
      if (/^https?:\/\/\S+$/.test(b)) {
        return b.includes("/s/")
          ? `<p><a href="${escH(b)}" style="${BTN}">Provide an update</a></p>`
          : `<p><a href="${escH(b)}" style="color:#2563eb;word-break:break-all;">${escH(b)}</a></p>`;
      }
      return `<p>${b.split(/\r?\n/).map(escH).join("<br>")}</p>`;
    })
    .join("\n");
  return `<div style="${WRAP}">${paras}</div>`;
}

// The enquiry-tail button + reply line, appended to every manual chase (same as the
// cron). The tokenised /s/ update link is appended HERE at send time, never part of
// the agent-composed body — so a bound MCP approval (which hashes the agent's content,
// not the system tail) is stable across preview -> execute even though signSolicitorToken
// stamps a fresh timestamp each call.
const CHASE_BTN = "display:inline-block;background:#111;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:600;";
const CHASE_REPLY_LINE = "Alternatively, simply reply to this email and it will come directly to me.";

export type SendEnquiryChaseInput = {
  transactionId: string;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  ccContactIds: string[];
  attachments?: EmailAttachment[];
  logOnly?: boolean;
  // The court the composer opened against (audit 1.2). When provided and the live
  // tracker has since moved to the other solicitor, the send is refused rather than
  // redirected. Omitted by non-UI callers (e.g. MCP) that resolve freshly by design.
  intendedCourt?: EnquiryCourt;
};

export type SendEnquiryChaseResult = {
  ok: boolean;
  error?: string;
  mailto?: { to: string; cc: string[]; subject: string; body: string };
  // "uncertain": the send threw a 5xx/transport error with no definitive provider
  // answer — SendGrid MAY have accepted it, so we do NOT auto-resend and LEAVE the
  // pre-created record "queued" for the delivery webhook to resolve (§2.3).
  // "responsibility_changed": the enquiry moved to the other solicitor mid-compose
  // (audit 1.2) — nothing sent, the draft is preserved for the user to review.
  outcome?: "sent" | "held" | "logged" | "failed" | "uncertain" | "responsibility_changed";
};

// The canonical core of the manual enquiry chase send, shared by the UI server action
// (sendEnquiryChaseAction) and the MCP send_enquiry_chase execute path. The CALLER is
// responsible for access-scope ownership (the action via the session; MCP via the
// restricted-role check + the bound approval). `opts.deliver` governs the external send:
// the UI always delivers (default true); the MCP path passes deliver=false under the
// staging delivery intercept, which HOLDS the email (nothing sent) but still records the
// chase + resets the quiet clock, reported as held. The downstream (quiet-clock reset +
// ChaseSend + comm) runs ONLY after a successful send or a deliberate hold — NEVER after a
// failed send (so a failed delivery can't misleadingly advance the chase).
export async function sendEnquiryChase(
  input: SendEnquiryChaseInput,
  actor: { userId: string; name: string | null },
  opts?: { deliver?: boolean },
): Promise<SendEnquiryChaseResult> {
  const deliver = opts?.deliver ?? true;
  const ctx = await resolveEnquiryChaseContext(input.transactionId);
  if (!ctx) return { ok: false, error: "This enquiry loop is no longer open." };

  // Responsibility guard (audit 1.2): the composer records which court it opened
  // against. The tracker is re-resolved fresh above, so if a colleague has recorded
  // replies / moved the enquiry to the other solicitor while this chase was being
  // composed, the recipient has silently changed. Refuse the send and hand the draft
  // back with an explanation rather than deliver it to the newly responsible solicitor.
  if (input.intendedCourt && input.intendedCourt !== ctx.court) {
    return {
      ok: false,
      outcome: "responsibility_changed",
      error: `Responsibility has changed. The enquiries are now with the ${ctx.seller ? "seller's" : "buyer's"} solicitor, so this chase was not sent. Review the recipient before sending.`,
    };
  }

  // Resolve the agency's own copy of the solicitor contact (its private email / phone
  // variation) BEFORE validating (audit 1.1/1.3). A firm whose email lives only on the
  // agency override is reachable and the page already shows that address, so validating
  // the base shared record first wrongly rejected the send. Validate the EFFECTIVE email.
  const eff = await resolveSolicitorContactForAgency(ctx.solContact, ctx.agencyId);
  const toEmail = eff?.email ?? ctx.solContact?.email ?? null;
  if (!toEmail) return { ok: false, error: `No ${ctx.seller ? "seller's" : "buyer's"} solicitor email on file yet.` };
  const solCc = eff?.secondaryEmail ? [eff.secondaryEmail] : [];
  const subject = (input.subject || ctx.mail.subject).trim();
  const bodyText = (input.bodyText ?? "").trim();
  if (!bodyText) return { ok: false, error: "Add a message before sending." };

  // CC = chosen recipient-side clients (validated against the file) + the solicitor's
  // assistant / agency CC (always, as the cron does).
  const chosen = new Set(input.ccContactIds ?? []);
  const clientCc = ctx.clients.filter((c) => chosen.has(c.contactId)).map((c) => c.email);
  const cc = [...new Set([...clientCc, ...solCc])];

  const escUrl = (u: string) => u.replace(/"/g, "&quot;");
  const tailHtml = `<p style="margin:16px 0;"><a href="${escUrl(ctx.updateUrl)}" style="${CHASE_BTN}">Provide an update</a></p><p style="margin:0 0 16px;">${CHASE_REPLY_LINE}</p>`;
  const tailText = `\n\n${ctx.updateUrl}\n\n${CHASE_REPLY_LINE}`;

  // Log-only (UI "Open in my email"): log a faithful record + reset, hand back the mailto.
  if (input.logOnly) {
    const now = new Date();
    const loggedText = `${bodyText}${tailText}`;
    await markEnquiryChased({ transactionId: ctx.tx.id, recordMovement: false });
    await logChaseSend({ transactionId: ctx.tx.id, kind: "reply_loop", recipient: ctx.court, recipientName: ctx.solFirm?.name ?? null }).catch(() => {});
    await logEnquiryChaseComm({
      // audit 8.4: log the SAME address the draft opens to (the agency-corrected email),
      // not the base shared record, so history and the opened draft never disagree.
      transactionId: ctx.tx.id, agencyId: ctx.agencyId, subject, body: loggedText, html: enquiryChaseTextToHtml(loggedText),
      fromEmail: ctx.from, recipientEmail: toEmail, recipientName: ctx.solFirm?.name ?? ctx.solContact?.name ?? null,
      // audit 8.4: keep sentAt (so it stays in the timeline) but flag it as an external
      // handoff, so history reads "Opened in your email" / unconfirmed, not a sent chase.
      createdById: actor.userId, sentAt: now, externalHandoff: true,
    }).catch(() => {});
    return { ok: true, mailto: { to: toEmail, cc, subject, body: loggedText }, outcome: "logged" };
  }

  // Sender's own selected signature — same resolver + preview the chase drawer uses.
  const agency = ctx.agencyId
    ? await prisma.agency.findUnique({
        where: { id: ctx.agencyId },
        select: { name: true, logoPath: true, logoTileColor: true, logoScale: true, logoAlign: true },
      })
    : null;
  const sig = await resolveEmailSignature({ userId: actor.userId, agency, fallbackName: actor.name });

  const renderedBody = sanitizeChaseBodyHtml(input.bodyHtml ?? "");
  const html = `<div style="font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;color:#111827;line-height:1.6;">${renderedBody}${tailHtml}${sig.html}</div>`;
  const text = `${bodyText}${tailText}\n\n${sig.text}`;

  const now = new Date();
  // Deterministic RFC Message-ID (reply-matching) — kept SEPARATE from the
  // OutboundMessage row id (obmId) below. (§F) obmId is pre-generated so the send
  // can advertise it to SendGrid (customArgs.outboundMessageId) and the pre-created
  // row IS that id — the key the delivery/bounce webhook joins events back on.
  const rfcMessageId = buildOutboundMessageId(`enq-${ctx.tx.id}-${ctx.seller ? "v" : "p"}-${now.getTime()}`);
  const obmId = randomUUID();

  // PRE-CREATE the "queued" operation record BEFORE sending (§2.2/§2.3): a durable
  // record of the attempt, and a row a racing delivery/bounce webhook can match.
  // internetMessageId only when we actually deliver (a held MCP send never hits the
  // wire, so there is no RFC Message-ID to reconcile a reply against).
  await createEnquiryChaseRecord({
    id: obmId,
    transactionId: ctx.tx.id, agencyId: ctx.agencyId, subject, body: text, html,
    fromEmail: ctx.from, recipientEmail: toEmail, recipientName: ctx.solFirm?.name ?? ctx.solContact?.name ?? null,
    createdById: actor.userId, internetMessageId: deliver ? rfcMessageId : null,
  }).catch((e) => console.error(`[enquiry-chase] manual pre-create record failed for ${ctx.tx.id}:`, e));

  // External send — ONLY when delivering (the staging MCP intercept passes deliver=false,
  // holding it). NEVER inside a DB transaction. A failed/uncertain send returns early and
  // does NOT advance the chase (no quiet-clock reset, no ChaseSend).
  if (deliver) {
    try {
      await sendChainEmail({
        to: toEmail,
        cc: cc.length ? cc : undefined,
        subject,
        text,
        html,
        from: ctx.from,
        replyTo: ctx.replyTo,
        messageId: rfcMessageId,
        outboundMessageId: obmId,
        ...(input.attachments && input.attachments.length ? { attachments: input.attachments } : {}),
      });
    } catch (err) {
      console.error(`[enquiry-chase] manual send failed for ${ctx.tx.id}:`, err);
      if (classifyChainSendError(err) === "not_sent") {
        // 4xx — provider answered, the email did NOT go. Flip queued → failed.
        await markEnquiryChaseFailed(obmId, now).catch(() => {});
        return { ok: false, error: "Couldn't send. Try again.", outcome: "failed" };
      }
      // 5xx / transport — uncertain. LEAVE the record "queued" (the delivery webhook
      // may still resolve it); do NOT resend. The draft is preserved (ok:false).
      return { ok: false, error: "We couldn't confirm that send. Check the file before trying again.", outcome: "uncertain" };
    }
    // ACCEPTED → flip queued → sent.
    await markEnquiryChaseSent(obmId, now).catch(() => {});
  }
  // A held send (deliver=false) LEAVES the record "queued" — it never hit the wire,
  // so it is accurately unconfirmed until released, exactly as before.

  // Downstream (success or deliberate hold): quiet-clock reset + ChaseSend.
  await markEnquiryChased({ transactionId: ctx.tx.id, recordMovement: false });
  await logChaseSend({ transactionId: ctx.tx.id, kind: "reply_loop", recipient: ctx.court, recipientName: ctx.solFirm?.name ?? null }).catch(() => {});

  return { ok: true, outcome: deliver ? "sent" : "held" };
}
