// lib/services/mcp-confirm/client-notification.ts
// (privileged system service — see system-effects-runner.ts header)
//
// Slice 3 (#4) — the CLIENT milestone notification for an MCP confirmation, applying
// the I-6 matrix PER RECIPIENT and INDEPENDENTLY for vendor and purchaser, run by the
// privileged confirmation-effects runner. It REUSES the shipped notification service
// for the FULL template (no parallel rich rendering) and the I-6 short/held shapes for
// the rest. Prefs + transaction state are REVALIDATED here, immediately before the
// (possibly deferred) notification executes.
//
//   none / failed bespoke   -> FULL  (shipped sendMilestoneConfirmationNotifications,
//                                      with the short/held/suppressed recipients in its
//                                      per-recipient skip set)
//   confirmed bespoke        -> SHORT (a brief queued email; reuses the I-6 copy)
//   accepted (unconfirmed)   -> HELD  (a durable queued row resolved by the hourly
//                                      drain: SHORT once the bespoke confirms, else FULL
//                                      on bounce / window expiry — bounded fallback)
//   opted-out / suppressed   -> nothing

import { hashPayload } from "@/lib/mcp/actions/approval";
import { liveContacts } from "@/lib/mcp/repo/current-buyer";
import { withheldReason } from "@/lib/email/queue-delivery";
import type { Prisma, PrismaClient } from "@prisma/client";
import { extractFirstName } from "@/lib/contacts/displayName";
import { stepConfirmFileEmailsAllowed } from "@/lib/email/step-confirm-emails";
import { decideFromCoverage, suppressionReasonFor, NOTIFY_EMAIL_TYPE, NOTIFY_DEFER_MS, type NotifyDecision } from "@/lib/mcp/comms/canonical-notify";
import { commSourceId, commEmailType } from "@/lib/mcp/comms/canonical-send";

type Side = "vendor" | "purchaser";
export interface PlanRecipient { contactId: string; side: Side; email: string; name: string; decision: NotifyDecision; suppressionReason: string | null }
export interface ClientNotificationPlan {
  recipients: PlanRecipient[];
  /** Contacts that must NOT receive the shipped FULL template (short/held/suppressed). */
  skipFullContactIds: string[];
  anyFull: boolean;
}

// Privileged coverage read — mirrors lib/mcp/comms/canonical-coverage.ts but on the
// app client (the runner is privileged + confirmation-specific; no isolation concern).
// Only a webhook `deliveredAt` is "confirmed"; a bounce/block is "failed"; otherwise
// (queued / handed to the provider) "accepted"; no row => "none".
async function privilegedCoverageState(db: PrismaClient | Prisma.TransactionClient, saleId: string, contactId: string, code: string): Promise<"none" | "accepted" | "confirmed" | "failed"> {
  const row = await db.outboundEmailQueue.findFirst({
    // Coverage identity (recipient + milestone), separate from a communication's dedup identity:
    // match the legacy/automatic `${saleId}:${code}` sourceId OR a user send that tags the
    // milestone in its payload (now identified per-approval). recipientContactId pins the sale +
    // recipient — preserving recipient isolation and historical compatibility.
    where: {
      emailType: commEmailType(code),
      recipientContactId: contactId,
      OR: [
        { sourceId: commSourceId(saleId, code) },
        { payload: { path: ["milestoneCode"], equals: code } },
      ],
    },
    orderBy: { createdAt: "desc" },
    select: { errorMessage: true, deliveredAt: true, bouncedAt: true, blockedAt: true },
  });
  if (!row || withheldReason(row.errorMessage)) return "none";
  if (row.deliveredAt) return "confirmed";
  if (row.bouncedAt || row.blockedAt) return "failed";
  return "accepted";
}

// A delayed appointment effect is valid only for this buyer, this
// confirmation and these recipients. The key stores a digest only.
export async function bookingNotice(db: Prisma.TransactionClient, saleId: string, code: string) {
  if (code !== "PM6" && code !== "PM9") return null;
  const sale = await db.propertyTransaction.findUnique({
    where: { id: saleId }, select: { activeBuyerRoundId: true, status: true, isDemo: true },
  });
  if (!sale || sale.isDemo || !["active", "on_hold"].includes(sale.status)) return null;
  const row = await db.milestoneCompletion.findFirst({
    where: { transactionId: saleId, milestoneDefinition: { code }, buyerRoundId: sale.activeBuyerRoundId,
      state: "complete", awaitingBookingConfirmation: false },
    select: { id: true, completedAt: true, eventDate: true, keyCollectionRequired: true, buyerRoundId: true },
  });
  if (!row || (code === "PM9" && !row.eventDate)) return null;
  const recipients = await db.contact.findMany({
    where: { propertyTransactionId: saleId, roleType: { in: ["vendor", "purchaser"] }, portalEligible: true,
      ...liveContacts(sale.activeBuyerRoundId) }, orderBy: { id: "asc" }, select: { id: true, email: true },
  });
  return { eventDate: row.eventDate?.toISOString().slice(0, 10) ?? null, buyerRoundId: row.buyerRoundId,
    recipientIds: recipients.map(c => c.id), fingerprint: hashPayload({ row, recipients }) };
}

const isAppointment = (code: string) => code === "PM6" || code === "PM9";
export async function offerAlreadyConfirmed(db: Prisma.TransactionClient, transactionId: string, buyerRoundId: string | null) {
  return !!await db.milestoneCompletion.findFirst({
    where: { transactionId, buyerRoundId, state: "complete", milestoneDefinition: { code: "PM11" } },
    select: { id: true },
  });
}

/** Decide the per-recipient plan, revalidating recipient prefs + transaction state. */
export async function resolveClientNotificationPlan(db: PrismaClient, transactionId: string, code: string): Promise<ClientNotificationPlan> {
  const tx = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { activeBuyerRoundId: true, isDemo: true, suppressPortalConfirmEmails: true, agency: { select: { stepConfirmEmailsEnabled: true } } },
  });
  if (!tx || tx.isDemo) return { recipients: [], skipFullContactIds: [], anyFull: false };

  const contacts = await db.contact.findMany({
    where: { propertyTransactionId: transactionId, roleType: { in: ["vendor", "purchaser"] }, portalEligible: true },
    select: { id: true, name: true, email: true, roleType: true, buyerRoundId: true, unsubscribedAt: true, emailBouncedAt: true, stepConfirmPausedAt: true },
  });

  const recipients: PlanRecipient[] = [];
  const skipFullContactIds: string[] = [];
  const hasOffer = code === "PM6" && await offerAlreadyConfirmed(db, transactionId, tx.activeBuyerRoundId);
  for (const c of contacts) {
    if (c.roleType === "purchaser" && c.buyerRoundId !== tx.activeBuyerRoundId) {
      skipFullContactIds.push(c.id);
      continue;
    }
    const side: Side = c.roleType === "vendor" ? "vendor" : "purchaser";
    // Revalidated opt-out / pause state (file-wide OR per-contact) => suppressed. Reason via the SHARED
    // precedence helper so it matches the preview (buildConsequences) wording exactly.
    const suppressionReason = hasOffer ? "Mortgage offer already confirmed" : suppressionReasonFor(c, !stepConfirmFileEmailsAllowed(tx));
    const suppressed = suppressionReason !== null;
    const cov = suppressed ? "none" : await privilegedCoverageState(db, transactionId, c.id, code);
    const decision = decideFromCoverage(cov, suppressed);
    recipients.push({ contactId: c.id, side, email: c.email ?? "", name: c.name, decision, suppressionReason });
    if (decision !== "full") skipFullContactIds.push(c.id); // short / held / suppressed are not full-emailed
  }
  return { recipients, skipFullContactIds, anyFull: recipients.some((r) => r.decision === "full") };
}

type EffectRowLite = { confirmation_key?: string; transaction_id: string; milestone_code: string; side: string; actor_user_id: string };

/** Execute the plan: FULL via the shipped service (skip set) + SHORT/HELD queued. */
export async function applyClientNotificationPlan(db: PrismaClient, row: EffectRowLite, plan: ClientNotificationPlan): Promise<void> {
  if (plan.recipients.length === 0) return;
  const booking = await bookingNotice(db, row.transaction_id, row.milestone_code);
  if (isAppointment(row.milestone_code) && (!booking || (row.confirmation_key &&
      !row.confirmation_key.endsWith(":visit:" + booking.fingerprint)))) return;

  // FULL template + the rest of the shipped "tell people" set (push / SP bell /
  // retention / completion pack), with the non-full recipients skipped so they are
  // never full-emailed. Fired even when every recipient is short/held, so the
  // non-email side effects still happen, matching a UI confirm.
  const { sendMilestoneConfirmationNotifications } = await import("@/lib/services/milestone-confirm-notify");
  const actor = await db.user.findUnique({ where: { id: row.actor_user_id }, select: { name: true, role: true } });
  // The bilateral counterpart's client email is handled by the shipped service when
  // the counterpart is complete; pass includeCounterpartEmail accordingly.
  const counterpartComplete = await isBilateralCounterpartComplete(db, row.transaction_id, row.milestone_code);
  await sendMilestoneConfirmationNotifications({
    transactionId: row.transaction_id,
    milestoneCode: row.milestone_code,
    eventDate: booking?.eventDate ?? null,
    booking,
    confirmerUserId: row.actor_user_id,
    confirmerName: actor?.name ?? null,
    confirmerRole: actor?.role ?? "director",
    includeCounterpartEmail: counterpartComplete,
    skipRecipientContactIds: plan.skipFullContactIds,
  });

  // SHORT + HELD recipients: the I-6 canonical queued shapes (same OutboundEmailQueue +
  // webhook; no rich rendering). SHORT sends now; HELD parks at the fallback window for
  // the drain resolver.
  for (const r of plan.recipients) {
    if (r.decision === "short") await enqueueShort(db, row.transaction_id, row.milestone_code, r);
    else if (r.decision === "deferred") await enqueueHeld(db, row.transaction_id, row.milestone_code, r, booking?.fingerprint);
  }
}

function shortSubject(side: Side): string {
  return `Your ${side === "vendor" ? "sale" : "purchase"} has an update`;
}
function shortBody(name: string): string {
  const hi = name ? `Hi ${extractFirstName(name)},` : "Hi,";
  return `${hi}\n\nThere's a new update on your property timeline.`;
}

// Idempotent on retry two ways: the existence guard, AND the queue's deterministic
// (emailType, sourceId, recipientContactId) unique — a racing/retried create conflicts
// (P2002) and is swallowed, so recovery never produces a duplicate notice.
async function idempotentCreate(db: PrismaClient, data: Prisma.OutboundEmailQueueUncheckedCreateInput): Promise<void> {
  const existing = await db.outboundEmailQueue.findFirst({ where: { emailType: data.emailType, sourceId: data.sourceId, recipientContactId: data.recipientContactId }, select: { id: true } });
  if (existing) return;
  try {
    await db.outboundEmailQueue.create({ data });
  } catch (e) {
    if ((e as { code?: string }).code !== "P2002") throw e; // already enqueued — safe no-op
  }
}

async function enqueueShort(db: PrismaClient, saleId: string, code: string, r: PlanRecipient): Promise<void> {
  await idempotentCreate(db, {
    emailType: NOTIFY_EMAIL_TYPE, sourceId: `${saleId}:${code}`, recipientEmail: r.email, recipientContactId: r.contactId,
    payload: { mcp: true, notify: true, held: false, variant: "short", side: r.side, milestoneCode: code, saleId, subject: shortSubject(r.side), text: shortBody(r.name) } as Prisma.InputJsonValue,
    scheduledFor: new Date(),
  });
}

async function enqueueHeld(db: PrismaClient, saleId: string, code: string, r: PlanRecipient, bookingFingerprint?: string): Promise<void> {
  const heldUntil = Date.now() + NOTIFY_DEFER_MS;
  await idempotentCreate(db, {
    emailType: NOTIFY_EMAIL_TYPE, sourceId: `${saleId}:${code}`, recipientEmail: r.email, recipientContactId: r.contactId,
    payload: { mcp: true, notify: true, held: true, heldUntil, ...(bookingFingerprint && { bookingFingerprint }), side: r.side, milestoneCode: code, saleId, contactId: r.contactId } as Prisma.InputJsonValue,
    scheduledFor: new Date(heldUntil),
  });
}

const BILATERAL_PAIR: Record<string, string> = { VM19: "PM26", PM26: "VM19", VM20: "PM27", PM27: "VM20" };
async function isBilateralCounterpartComplete(db: PrismaClient, transactionId: string, code: string): Promise<boolean> {
  const counter = BILATERAL_PAIR[code];
  if (!counter) return false;
  const row = await db.milestoneCompletion.findFirst({ where: { transactionId, milestoneDefinition: { code: counter }, state: "complete" }, select: { id: true } });
  return !!row;
}

/**
 * Bounded-fallback resolver for HELD client notifications — driven by the EXISTING
 * hourly drain (privileged), revalidating current coverage before acting:
 *   bespoke CONFIRMED -> finalize the held row to a SHORT send;
 *   bespoke FAILED, or the held window has passed -> finalize to FULL via the shipped
 *     service for that one recipient (so a notification is never lost or prematurely
 *     shortened). Idempotent + bounded.
 */
export async function resolveHeldMilestoneNotifications(db: PrismaClient, limit = 50): Promise<{ shortened: number; fullDelegated: number; stillHeld: number }> {
  const held = await db.outboundEmailQueue.findMany({
    where: { emailType: NOTIFY_EMAIL_TYPE, sentAt: null, errorAt: null },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true, payload: true, recipientContactId: true, sourceId: true, recipientEmail: true },
  });
  const out = { shortened: 0, fullDelegated: 0, stillHeld: 0 };
  for (const rowH of held) {
    const p = (rowH.payload ?? {}) as Record<string, unknown>;
    if (p.held !== true) continue;
    const saleId = String(p.saleId ?? rowH.sourceId.split(":")[0]);
    const code = String(p.milestoneCode ?? rowH.sourceId.split(":")[1] ?? "");
    const contactId = rowH.recipientContactId ?? String(p.contactId ?? "");
    const side: Side = p.side === "vendor" ? "vendor" : "purchaser";
    if (!contactId) continue;
    // Recheck before both the short and full paths. A retired buyer, a
    // changed address or a different appointment invalidates this notice.
    const [contact, txNow, booking] = await Promise.all([
      db.contact.findUnique({ where: { id: contactId }, select: { propertyTransactionId: true, roleType: true,
        buyerRoundId: true, portalEligible: true, unsubscribedAt: true, emailBouncedAt: true, stepConfirmPausedAt: true, email: true } }),
      db.propertyTransaction.findUnique({ where: { id: saleId }, select: { activeBuyerRoundId: true,
        isDemo: true, suppressPortalConfirmEmails: true, status: true, agency: { select: { stepConfirmEmailsEnabled: true } } } }),
      bookingNotice(db, saleId, code),
    ]);
    if (!contact?.email || contact.propertyTransactionId !== saleId || !contact.portalEligible || contact.roleType !== side ||
        contact.email.trim().toLowerCase() !== rowH.recipientEmail.trim().toLowerCase() ||
        contact.unsubscribedAt || contact.emailBouncedAt || contact.stepConfirmPausedAt ||
        !txNow || txNow.isDemo || !stepConfirmFileEmailsAllowed(txNow) || txNow.status === "withdrawn" || txNow.status === "completed" ||
        (side === "purchaser" && contact.buyerRoundId !== txNow.activeBuyerRoundId) ||
        (isAppointment(code) && (!booking || booking.fingerprint !== p.bookingFingerprint)) ||
        (code === "PM6" && await offerAlreadyConfirmed(db, saleId, txNow.activeBuyerRoundId))) {
      await db.outboundEmailQueue.update({ where: { id: rowH.id }, data: { errorAt: new Date(), errorMessage: "notify:suppressed-on-revalidation" } });
      out.fullDelegated++;
      continue;
    }
    const cov = await privilegedCoverageState(db, saleId, contactId, code);
    const heldUntil = typeof p.heldUntil === "number" ? p.heldUntil : 0;

    if (cov === "confirmed") {
      await db.outboundEmailQueue.update({ where: { id: rowH.id }, data: { payload: { ...p, held: false, variant: "short", subject: shortSubject(side), text: shortBody("") } as Prisma.InputJsonValue, scheduledFor: new Date() } });
      out.shortened++;
    } else if (cov === "failed" || Date.now() >= heldUntil) {
      // Consume the held placeholder + delegate the FULL notification for this one recipient.
      await db.outboundEmailQueue.update({ where: { id: rowH.id }, data: { errorAt: new Date(), errorMessage: cov === "failed" ? "notify:bespoke-failed->full" : "notify:window-expired->full" } });
      const { sendMilestoneConfirmationNotifications } = await import("@/lib/services/milestone-confirm-notify");
      const otherContacts = await db.contact.findMany({ where: { propertyTransactionId: saleId, roleType: { in: ["vendor", "purchaser"] } }, select: { id: true } });
      await sendMilestoneConfirmationNotifications({
        transactionId: saleId, milestoneCode: code, eventDate: booking?.eventDate ?? null, booking, confirmerUserId: "", confirmerName: null, confirmerRole: "director",
        includeCounterpartEmail: false,
        // Full to ONLY this recipient: skip every other contact.
        skipRecipientContactIds: otherContacts.map((c) => c.id).filter((id) => id !== contactId),
      }).catch(() => {});
      out.fullDelegated++;
    } else {
      out.stillHeld++;
    }
  }
  return out;
}
