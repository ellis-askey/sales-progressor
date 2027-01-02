import "server-only";
import { clientMailPaused } from "@/lib/email/client-mail-paused";

import type { OutboundEmailQueue, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sendChainEmail, isNonDeliverableRecipient } from "@/lib/email";
import { PARKED, pendingSnapshot } from "@/lib/email/pending-claim";
import { stepConfirmFileEmailsAllowed } from "@/lib/email/step-confirm-emails";
import { recordEvent } from "@/lib/command/events/write";
import { revalidatePath } from "next/cache";

type Db = Prisma.TransactionClient;
type Row = OutboundEmailQueue;
type Outcome = { ok: true; message: string } | { ok: false; error: string };
const rejected = (code: string, error: string) => ({ ok: false as const, code, error });

export function canClaimNow(row: Row) {
  return !(row.emailType === "MILESTONE_CONFIRMATION" && row.payload && typeof row.payload === "object" && "digestOverride" in row.payload) &&
    !row.sentAt && !row.errorAt && !row.deliveredAt && !row.openedAt && !row.bouncedAt && !row.blockedAt &&
    !row.deferredAt && !row.deferredCount && !row.outboundMessageId && !row.recipientUserId && !!row.recipientContactId &&
    row.scheduledFor < PARKED && !row.emailType.startsWith("MCP_") && !row.sourceId.startsWith("mcp-compose:") &&
    !/^(?:cancel|suppressed|recipient_round_archived|no_recipient|withheld)/i.test(row.errorMessage ?? "");
}

export async function claimNow(db: Db, row: Row): Promise<boolean> {
  if (!canClaimNow(row)) return false;
  const changed = await db.outboundEmailQueue.updateMany({
    where: { ...pendingSnapshot(row), errorMessage: row.errorMessage, deliveredAt: null, openedAt: null,
      bouncedAt: null, blockedAt: null, deferredAt: null, deferredCount: 0, outboundMessageId: null },
    data: { scheduledFor: PARKED },
  });
  return changed.count === 1;
}

export async function checkNow(db: Db, row: Row, saleId: string, rehearsal = false) {
  const contact = row.recipientContactId && await db.contact.findFirst({
    where: { id: row.recipientContactId, propertyTransactionId: saleId },
    select: { id: true, name: true, roleType: true, email: true, buyerRoundId: true, unsubscribedAt: true, emailBouncedAt: true,
      emailsPausedAt: true, chasesPausedUntil: true, stepConfirmPausedAt: true,
      transaction: { select: { isDemo: true, status: true, clientEmailsPaused: true, vendorEmailsPaused: true, purchaserEmailsPaused: true, activeBuyerRoundId: true,
        activeBuyerRound: { select: { createdAt: true, roundNumber: true } }, suppressPortalConfirmEmails: true,
        agency: { select: { stepConfirmEmailsEnabled: true } } } } },
  });
  if (!contact || contact.transaction.isDemo || !z.string().email().safeParse(row.recipientEmail).success ||
      !contact.email || contact.email.trim().toLowerCase() !== row.recipientEmail.toLowerCase() ||
      (!rehearsal && isNonDeliverableRecipient(row.recipientEmail))) {
    return rejected("suppressed:recipient_changed", "Check the current recipient and email address. Nothing was sent.");
  }
  const [source, target] = row.sourceId.split(":");
  const round = contact.transaction.activeBuyerRound;
  const clientUpdate = ["CLIENT_CHASE", "MILESTONE_CONFIRMATION", "READY_TO_EXCHANGE", "COMPLETION_PACK", "OUTSOURCE_INTRO"].includes(row.emailType);
  if (row.emailType === "CLIENT_CHASE" && contact.transaction.status !== "active") {
    return rejected("withheld:sale_inactive", "This sale is no longer active. Nothing was sent.");
  }
  if ((clientUpdate && source !== saleId) || (row.emailType === "CLIENT_CHASE" && target !== contact.id) ||
      (contact.roleType === "purchaser" && contact.buyerRoundId !== contact.transaction.activeBuyerRoundId) ||
      (round && round.roundNumber > 1 && row.createdAt < round.createdAt)) {
    return rejected("recipient_round_archived", "Check the current buyer and file. Nothing was sent.");
  }
  if (contact.unsubscribedAt || contact.emailBouncedAt) {
    return rejected("suppressed:unsubscribed", "The recipient opted out or their address is unavailable. Nothing was sent.");
  }
  if (contact.emailsPausedAt || clientMailPaused(contact.transaction, contact.roleType) ||
      (row.emailType === "CLIENT_CHASE" && contact.chasesPausedUntil && contact.chasesPausedUntil > new Date())) {
    return rejected("suppressed:paused", "Emails are paused. Nothing was sent.");
  }
  if (row.emailType === "MILESTONE_CONFIRMATION" &&
      (contact.stepConfirmPausedAt || !stepConfirmFileEmailsAllowed(contact.transaction))) {
    return rejected("suppressed:step_confirm_paused", "Step updates are paused. Nothing was sent.");
  }
  const payload = row.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload) || typeof payload.subject !== "string" ||
      !payload.subject.trim() || /[\r\n]/.test(payload.subject) || typeof payload.text !== "string" || !payload.text.trim()) {
    return rejected("invalid_content", "The queued message is incomplete. Nothing was sent.");
  }
  return { ok: true as const, contact, payload };
}

function refresh(saleId: string) {
  try {
    revalidatePath("/agent/automated-emails");
    revalidatePath("/agent/transactions/" + saleId);
  } catch { /* No Next cache on the isolated server. */ }
}

// The caller must win claimNow first. Transport only starts after commit.
// Separate a provider error from a later database failure. An uncertain
// handoff must never be released for an automatic second attempt.
export async function dispatchNow(record: Row, saleId: string, stillApproved?: () => Promise<boolean>): Promise<Outcome> {
  const where = { id: record.id, scheduledFor: PARKED, sentAt: null, errorAt: null };
  async function withhold(code: string, error: string): Promise<Outcome> {
    await prisma.outboundEmailQueue.updateMany({ where,
      data: { scheduledFor: record.scheduledFor, errorAt: new Date(), errorMessage: code } });
    refresh(saleId);
    return { ok: false, error };
  }
  const current = await prisma.outboundEmailQueue.findFirst({ where: { ...pendingSnapshot(record), ...where } });
  if (!current || (stillApproved && !await stillApproved())) {
    return withhold("suppressed:review_changed", "Check the message and your access again. Nothing was sent.");
  }
  const result = await checkNow(prisma, current, saleId);
  if (!result.ok) return withhold(result.code, result.error);
  const { contact: recipientContact, payload } = result;
  try {
    await sendChainEmail({
      to: record.recipientEmail, subject: payload.subject as string, text: payload.text as string,
      html: typeof payload.html === "string" ? payload.html : undefined, queueId: record.id,
      from: typeof payload.from === "string" ? payload.from : undefined,
      replyTo: typeof payload.replyTo === "string" ? payload.replyTo : undefined,
    });
  } catch (error) {
    return withhold(error instanceof Error ? error.message : "send error", "Sending failed. The email is marked as errored.");
  }
  const sentAtNow = new Date();
  const receipt = { scheduledFor: record.scheduledFor, sentAt: sentAtNow };
  let followUpRecorded = false;
  // Only retry database writes after provider acceptance. Keep the receipt,
  // timeline link and chase counters together even for two recipients of a
  // shared task. The scheduled sender enforces the same once-per-UK-day rule.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await prisma.$transaction(async db => {
        const saved = await db.outboundEmailQueue.updateMany({ where, data: receipt });
        if (!saved.count) throw new Error("Receipt no longer pending");
        if (record.emailType !== "CLIENT_CHASE") return;
        const { roleType, id: contactId, buyerRoundId, transaction } = recipientContact;
        const message = await db.outboundMessage.create({
          data: {
            transactionId: saleId, type: "outbound", channel: "email", purpose: "chase", method: "email", status: "sent",
            contactIds: [contactId], recipientEmail: record.recipientEmail,
            subject: payload.subject as string, content: payload.text as string, sentAt: sentAtNow,
            isAutomated: true, visibleToClient: true, createdByRole: "system",
            buyerRoundId: roleType === "purchaser" ? buyerRoundId : null,
          },
          select: { id: true },
        });
        await db.outboundEmailQueue.update({ where: { id: record.id }, data: { outboundMessageId: message.id } });
        const milestoneCodes = Array.isArray(payload.milestoneCodes)
          ? [...new Set(payload.milestoneCodes.filter((c): c is string => typeof c === "string" && !!c))] : [];
        if (!milestoneCodes.length) return;
        const currentFile = await db.propertyTransaction.findFirst({
          where: { id: saleId, activeBuyerRoundId: transaction.activeBuyerRoundId, contacts: { some: { id: contactId } } },
          select: { id: true },
        });
        if (!currentFile) throw new Error("File changed during handoff");
        const { commitClientChaseSend } = await import("@/lib/email/client-chase-digest");
        await commitClientChaseSend({ transactionId: saleId, contactId, recipientRole: roleType, contactRoundId: buyerRoundId,
          milestoneCodes, transaction: db, activeBuyerRoundId: transaction.activeBuyerRoundId });
      }, { isolationLevel: "Serializable", timeout: 15_000 });
      followUpRecorded = true;
      break;
    } catch (error) {
      if ((error as { code?: string })?.code === "P2034" && attempt < 2) continue;
      // The provider has it. Never return this row to the pending queue.
      await prisma.outboundEmailQueue.updateMany({ where, data: receipt });
      console.error("[Send now] Check the follow-up for queue entry", record.id);
      break;
    }
  }
  if (record.emailType === "CLIENT_CHASE") {
    await recordEvent({
      type: "chase_sent",
      userId: record.recipientUserId ?? undefined,
      entityType: "OutboundEmailQueue",
      entityId: record.id,
      metadata: { recipientContactId: record.recipientContactId, recipientEmail: record.recipientEmail, sentVia: "send_now" },
    }).catch(() => {});
  }
  refresh(saleId);
  return { ok: true, message: followUpRecorded ? "Email sent" : "Email sent. Check the timeline and next reminder before following up." };
}
