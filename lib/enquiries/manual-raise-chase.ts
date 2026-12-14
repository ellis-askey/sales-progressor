// Manual "get enquiries raised" chase — the drawer behind the Chase button on
// the escalated enquiries reminder (founder plan 2026-10-21).
//
// Mirrors the autopilot's solicitor branch in raise-chase.ts exactly: same
// email builder, same replyable sender, same signature rules, same per-agency
// solicitor CC, same logging — and, crucially, the SAME EnquiryRaiseChase
// ledger (lastNudgedAt / lastTarget / nudgeCount), so the card shows one
// honest count and the autopilot's cadence clock resets on a manual send
// (no morning-after double nudge). After sending (or marking chased) the
// reminder re-arms via the lane's own hold: PM14 expectedDate pushed 3
// working days out, exactly like a snooze.

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { sendChainEmail, classifyChainSendError } from "@/lib/email";
import { solicitorCcForAgency, resolveSolicitorContactForAgency } from "@/lib/services/solicitor-cc";
import { extractFirstName } from "@/lib/contacts/displayName";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveAgentSignatureForFile } from "@/lib/email/agent-signature-for-file";
import { resolveClientSignoff } from "@/lib/email/client-signoff";
import { signSolicitorToken } from "@/lib/solicitor-confirm/token";
import { baseUrl } from "./chase";
import { buildRaiseSolicitorEmail } from "./raise-chase-email";
import { logChaseSend, createEnquiryChaseRecord, markEnquiryChaseSent, markEnquiryChaseFailed } from "./chase-log";
import { wrapEditedBody } from "@/lib/email/wrap-edited-body";

const TX_SELECT = {
  id: true,
  propertyAddress: true,
  agencyId: true,
  progressionBusinessId: true,
  assignedUserId: true,
  agentUserId: true,
  serviceType: true,
  activeBuyerRoundId: true,
  agency: { select: { name: true, logoPath: true } },
  purchaserSolicitorContact: { select: { id: true, email: true, name: true, secondaryEmail: true } },
  purchaserSolicitorFirm: { select: { name: true } },
  vendorSolicitorFirm: { select: { name: true } },
  contacts: { select: { name: true, roleType: true, buyerRoundId: true } },
} as const;

async function assemble(transactionId: string) {
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: TX_SELECT,
  });
  if (!tx) return null;

  const ownerId = tx.assignedUserId ?? tx.agentUserId;
  let senderName = tx.agency?.name ?? "The Sales Progressor";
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
        identity: {
          name: senderName,
          company: tx.agency?.name ?? "",
          phone: ownerAgent.directMobile ?? ownerAgent.phone ?? null,
        },
      })
    : null;

  const clientNames = tx.contacts
    .filter((c) => c.roleType === "purchaser" && isActiveRoundContact(c, tx.activeBuyerRoundId))
    .map((c) => c.name);

  const mail = buildRaiseSolicitorEmail({
    address: tx.propertyAddress,
    clientNames,
    sellerFirmName: tx.vendorSolicitorFirm?.name ?? undefined,
    recipientFirstName: tx.purchaserSolicitorContact?.name?.trim()
      ? extractFirstName(tx.purchaserSolicitorContact.name)
      : undefined,
    senderName,
    agencyName: tx.agency?.name ?? "The Sales Progressor",
    provideUpdateUrl: `${baseUrl()}/s/${signSolicitorToken(tx.id, "purchaser")}`,
    now: new Date(),
    agentSignatureHtml: agentSig?.html ?? inHouseSig?.html ?? null,
    agentSignatureText: agentSig?.text ?? (inHouseSig ? inHouseSig.text.trim() : null),
  });

  return { tx, ownerId, mail };
}

export type ManualRaiseChaseDraft =
  | {
      ok: true;
      recipientName: string | null;
      recipientEmail: string;
      firmName: string | null;
      cc: string[];
      subject: string;
      bodyText: string;
      nudgeCount: number;
      lastNudgedAt: string | null;
    }
  | { ok: false; reason: "no_solicitor_email" | "not_found" };

// The drawer's opening payload: the exact email the autopilot would send,
// editable, plus the shared history line.
export async function loadManualRaiseChaseDraft(transactionId: string): Promise<ManualRaiseChaseDraft> {
  const a = await assemble(transactionId);
  if (!a) return { ok: false, reason: "not_found" };
  const eff = await resolveSolicitorContactForAgency(a.tx.purchaserSolicitorContact, a.tx.agencyId);
  const email = eff?.email ?? a.tx.purchaserSolicitorContact?.email;
  if (!email) return { ok: false, reason: "no_solicitor_email" };

  const [cc, chase] = await Promise.all([
    solicitorCcForAgency(a.tx.purchaserSolicitorContact, a.tx.agencyId),
    prisma.enquiryRaiseChase.findFirst({
      where: { transactionId, closedAt: null },
      select: { nudgeCount: true, lastNudgedAt: true },
    }),
  ]);

  return {
    ok: true,
    recipientName: eff?.name ?? a.tx.purchaserSolicitorContact?.name ?? null,
    recipientEmail: email,
    firmName: a.tx.purchaserSolicitorFirm?.name ?? null,
    cc: cc ?? [],
    subject: a.mail.subject,
    bodyText: a.mail.text,
    nudgeCount: chase?.nudgeCount ?? 0,
    lastNudgedAt: chase?.lastNudgedAt?.toISOString() ?? null,
  };
}

// Stamp the shared ledger (one honest count; autopilot clock resets).
async function stampLedger(transactionId: string) {
  await prisma.enquiryRaiseChase.updateMany({
    where: { transactionId, closedAt: null },
    // Audit §4 (safe resolution): a human raise chase also RESOLVES any retained
    // uncertain automated claim (nudgeClaimedAt → null) so the loop isn't blocked
    // until PM14-complete. Safe: lastNudgedAt advances in the same write, so the
    // cadence gate prevents the automated cron from re-firing early — no duplicate.
    data: { lastNudgedAt: new Date(), lastTarget: "buyer_solicitor", nudgeCount: { increment: 1 }, nudgeClaimedAt: null },
  }).catch(() => {});
}

export type SendManualRaiseChaseResult =
  | { ok: true; outcome: "sent" }
  | { ok: false; reason: string; outcome?: "failed" | "uncertain" };

export async function sendManualRaiseChase(
  transactionId: string,
  input: { subject?: string | null; bodyText?: string | null },
  sentByUserId: string | null,
): Promise<SendManualRaiseChaseResult> {
  const a = await assemble(transactionId);
  if (!a) return { ok: false, reason: "not_found" };
  const eff = await resolveSolicitorContactForAgency(a.tx.purchaserSolicitorContact, a.tx.agencyId);
  const email = eff?.email ?? a.tx.purchaserSolicitorContact?.email;
  if (!email) return { ok: false, reason: "no_solicitor_email" };

  const { from, replyTo } = await resolveAgencySenderForTransaction(transactionId, { persona: "personal" });
  const edited = input.bodyText?.trim() || null;
  const subject = input.subject?.trim() || a.mail.subject;
  const text = edited ?? a.mail.text;
  const html = edited ? wrapEditedBody(edited) : a.mail.html;
  const now = new Date();
  // Pre-generated OutboundMessage id so the send advertises it to SendGrid
  // (customArgs.outboundMessageId) and the pre-created row IS that id (§F delivery
  // tracking). Manual chases are human-initiated with no cadence gate, so they
  // do NOT take the chaseClaimedAt/nudgeClaimedAt claim — only correct failure
  // handling + the pre-create/update record apply here.
  const obmId = randomUUID();

  // PRE-CREATE the "queued" operation record BEFORE sending (§2.2/§2.3): every
  // attempt — including an uncertain one — is durably recorded, and a racing
  // delivery/bounce webhook finds a row.
  await createEnquiryChaseRecord({
    id: obmId,
    transactionId,
    agencyId: a.tx.agencyId,
    subject,
    body: text,
    html,
    fromEmail: from,
    recipientEmail: email,
    recipientName: a.tx.purchaserSolicitorFirm?.name ?? null,
    createdById: sentByUserId,
  }).catch((e) => console.error(`[raise-chase] manual pre-create record failed for ${transactionId}:`, e));

  // Audit §E — failure recovery. The send is NOT inside any DB write, and NOTHING
  // downstream (ChaseSend, ledger stamp) runs unless the send is accepted. A thrown
  // error no longer propagates to the client; we classify it and return an outcome
  // so the drawer can keep the draft and tell the user what happened.
  //   • "failed"    — provider answered non-2xx (classifyChainSendError "not_sent"):
  //                   the email did not go. Flip the record queued → failed; do NOT
  //                   stamp the ledger; the draft is preserved; the user may retry.
  //   • "uncertain" — 5xx / transport error: SendGrid MAY have accepted it, so LEAVE
  //                   the record "queued" (the delivery webhook may resolve it), do
  //                   NOT stamp the ledger and do NOT auto-resend. Surfaced to verify.
  try {
    await sendChainEmail({
      to: email,
      cc: await solicitorCcForAgency(a.tx.purchaserSolicitorContact, a.tx.agencyId),
      subject,
      text,
      html,
      from,
      replyTo,
      outboundMessageId: obmId,
    });
  } catch (err) {
    console.error(`[raise-chase] manual send failed for ${transactionId}:`, err);
    if (classifyChainSendError(err) === "uncertain") {
      return { ok: false, reason: "send_uncertain", outcome: "uncertain" };
    }
    await markEnquiryChaseFailed(obmId, now).catch(() => {});
    return { ok: false, reason: "send_failed", outcome: "failed" };
  }

  // ACCEPTED → flip the record queued → sent, then the ledger stamp + ChaseSend.
  await markEnquiryChaseSent(obmId, now).catch(() => {});
  await logChaseSend({
    transactionId,
    kind: "raise",
    recipient: "buyer_solicitor",
    recipientName: a.tx.purchaserSolicitorFirm?.name ?? null,
  }).catch(() => {});
  await stampLedger(transactionId);
  return { ok: true, outcome: "sent" };
}

// "Mark chased" (no email): same ledger stamp, so the count stays honest and
// the autopilot clock still resets.
export async function markRaiseChased(transactionId: string): Promise<void> {
  await stampLedger(transactionId);
}
