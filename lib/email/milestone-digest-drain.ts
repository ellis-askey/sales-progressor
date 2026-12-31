// Drain logic for MILESTONE_CONFIRMATION rows. Called by
// /api/cron/send-milestone-digests every 5 minutes (was 3 minutes
// before 2026-08-09; changed alongside the review-tray to give agents
// more time to intercept a mis-timed send).
//
// Behaviour per recipient group (recipientContactId):
//   • N = 1 pending row  → send the row's stored payload verbatim. This
//                          is the locked single-event copy from the
//                          FINAL email matrix; no "digest of one" routing.
//   • N >= 2 pending rows → assemble a digest via assembleMilestoneDigest
//                          and send once, then mark every row in the group
//                          as sent.
//
// Suppression: PR 2 bilateral pair-complete suppression runs at enqueue
// time (sendRichMilestoneEmails) so the drain never sees a row for a
// suppressed recipient. No re-evaluation here.

import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { releasableMessages } from "@/lib/email/reviewed-retry";
import { stepConfirmFileEmailsAllowed } from "@/lib/email/step-confirm-emails";
import { sendEmail } from "@/lib/email";
import { isContactEmailSuppressed, isTransientSendError, MAX_SEND_RETRY_MS } from "@/lib/email";
import { logAutomatedEmail } from "@/lib/services/portal";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveEmailTheme, type EmailTheme } from "@/lib/email/brand-theme";
import { agencyLogoHeaderHtml } from "@/lib/email/logo-header";
import {
  assembleMilestoneDigest,
  renderEditedEmailHtml,
  type MilestoneDigestPayload,
} from "@/lib/email/milestone-digest";

// The agency logo band (Option B) for a file's client emails, keyed on the
// transaction the queued rows belong to. Same source as the single-event
// sender, so digests match single sends in the inbox.
async function brandForTx(txId: string | null): Promise<{ logoBand: string; theme: EmailTheme }> {
  if (!txId) return { logoBand: "", theme: resolveEmailTheme(null) };
  const s = await resolveAgencySenderForTransaction(txId);
  return {
    logoBand: agencyLogoHeaderHtml({ logoUrl: s.logoUrl, tileColor: s.tileColor, scale: s.scale, align: s.align }),
    theme: s.theme ?? resolveEmailTheme(null),
  };
}

// sourceId for MILESTONE_CONFIRMATION rows is `${transactionId}:${milestoneCode}`.
// All rows in a per-contact group share the same transactionId.
function transactionIdFromSourceId(sourceId: string): string | null {
  const idx = sourceId.indexOf(":");
  return idx > 0 ? sourceId.slice(0, idx) : null;
}

const RUN_CAP = 200; // upper bound per drain run to prevent runaway cost

export type DrainResult = {
  groupsSeen: number;
  singleSends: number;
  digestSends: number;
  suppressed: number;
  failed: number;
};

// Group an iterable of rows by recipientContactId. Rows without a
// recipientContactId (defensive — shouldn't reach the queue for this
// emailType) are skipped.
export function groupByRecipient<T extends { recipientContactId: string | null }>(
  rows: T[],
): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    if (!r.recipientContactId) continue;
    const existing = out.get(r.recipientContactId);
    if (existing) existing.push(r);
    else out.set(r.recipientContactId, [r]);
  }
  return out;
}

// Pure decision function: given the rows in a recipient's group, what
// should the drain send? Either:
//   { mode: "single", row, payload } — fire payload.subject/text/html verbatim
//   { mode: "digest", rows, assembled } — fire the assembled digest
//
// Extracted from drainMilestoneDigests so the decision can be unit-tested
// without DB or SendGrid.
export type SendDecision<T> =
  | { mode: "single"; row: T; payload: MilestoneDigestPayload }
  | { mode: "digest"; rows: T[]; assembled: ReturnType<typeof assembleMilestoneDigest> };

export function decideSendForGroup<T extends { payload: unknown }>(
  rows: T[],
  logoBand = "",
  theme: EmailTheme = resolveEmailTheme(null),
): SendDecision<T> {
  if (rows.length === 0) {
    throw new Error("[milestone-digest-drain] empty group passed to decideSendForGroup");
  }
  if (rows.length === 1) {
    const row = rows[0];
    const payload = row.payload as MilestoneDigestPayload;
    return { mode: "single", row, payload };
  }
  const payloads = rows.map((r) => r.payload as MilestoneDigestPayload);

  // Agent-edited digest (review tray, 2026-08-11): the override is stamped
  // identically onto every row in the group at save time, so any row's copy
  // is authoritative. When present, send the agent's words verbatim instead
  // of re-assembling from DIGEST_LINES — that's the "what you saved is what
  // sends" contract. The HTML part is rendered fresh from the edited text.
  const override = payloads.map((p) => p.digestOverride).find(Boolean);
  if (override && override.subject.trim() && override.text.trim()) {
    const first = payloads[0];
    const assembled = {
      subject: override.subject,
      text: override.text,
      html: renderEditedEmailHtml({
        address: first.address,
        heading: override.subject,
        text: override.text,
        portalUrl: first.portalUrl,
        logoBand,
        theme,
      }),
      acted: { heading: "", items: [] },
      counterpart: { heading: "", items: [] },
    };
    return { mode: "digest", rows, assembled };
  }

  const assembled = assembleMilestoneDigest(payloads, logoBand, theme);
  return { mode: "digest", rows, assembled };
}

// ── Drain runner ────────────────────────────────────────────────────────

export async function drainMilestoneDigests(): Promise<DrainResult> {
  const now = new Date();
  // Bank-holiday / Christmas close-down handling is done at ENQUEUE time: the
  // row's scheduledFor is rolled past those days (see sendRichMilestoneEmails in
  // lib/services/portal.ts), so nothing is ever due here on a closed day. The
  // drain is deliberately NOT gated — gating it would hold rows whose age-out
  // clock then dead-letters them when the drain resumes. Weekends still send.
  const candidates = await prisma.outboundEmailQueue.findMany({
    where: {
      emailType: "MILESTONE_CONFIRMATION",
      sentAt: null,
      errorAt: null,
      scheduledFor: { lte: now },
    },
    take: RUN_CAP,
    orderBy: { scheduledFor: "asc" },
  });

  // Retry age-out (P3). Rows that have been retrying transient failures for
  // longer than MAX_SEND_RETRY_MS are dead-lettered (a visible errorAt) rather
  // than retried forever. Split them off before grouping.
  //
  // The clock runs from scheduledFor (when the row became due), NOT createdAt
  // (when it was enqueued). A row deferred into the future — e.g. a confirmation
  // held out-of-hours to the next working morning, ~58h out over a weekend —
  // would otherwise be older than a createdAt-based cutoff the instant it became
  // due and be dead-lettered without a single send attempt. Measuring from
  // scheduledFor gives every row a full MAX_SEND_RETRY_MS of real retries from
  // when it was actually due. (2026-10-19)
  const due = await releasableMessages(candidates);
  const ageCutoff = now.getTime() - MAX_SEND_RETRY_MS;
  const aged = due.filter((r) => r.scheduledFor.getTime() < ageCutoff);
  const fresh = due.filter((r) => r.scheduledFor.getTime() >= ageCutoff);
  let failed = 0;
  if (aged.length > 0) {
    await prisma.outboundEmailQueue.updateMany({
      where: { id: { in: aged.map((r) => r.id) } },
      data: { errorAt: now, errorMessage: "retry_age_exceeded" },
    });
    failed += aged.length;
  }

  const grouped = groupByRecipient(fresh);

  let singleSends = 0;
  let digestSends = 0;
  let suppressed = 0;

  for (const [contactId, rows] of grouped) {
    // Suppression check (e.g. recipient hit Unsubscribe). Mark every
    // row in the group as sentAt + errorMessage="suppressed:unsubscribed"
    // so the digest semantics never produce a half-sent group.
    let isSuppressed = false;
    try {
      isSuppressed = await isContactEmailSuppressed(contactId);
    } catch {
      // Defensive: treat suppression-check failure as not suppressed
      // (better to send than to silently drop).
      isSuppressed = false;
    }
    if (isSuppressed) {
      await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { sentAt: now, errorMessage: "suppressed:unsubscribed" },
      });
      suppressed += rows.length;
      continue;
    }

    // Phase-2 PR 3 (dead-round gate, mirrors PR 1.5 outboundQueue gate):
    // if the recipient contact is a purchaser whose BuyerRound has been
    // archived (sale fell through), skip the whole group's send. The
    // milestone-confirmation digest is buyer-facing and shouldn't reach
    // a dead buyer's inbox post-relist any more than the chase drain
    // should. Mark every row in the group with errorAt + a structured
    // errorMessage so the audit trail preserves them while preventing
    // retry.
    const recipientContact = await prisma.contact.findUnique({
      where: { id: contactId },
      select: {
        roleType: true,
        buyerRoundId: true,
        stepConfirmPausedAt: true,
        transaction: { select: { activeBuyerRoundId: true, suppressPortalConfirmEmails: true, agency: { select: { stepConfirmEmailsEnabled: true } } } },
      },
    });
    // Step-confirmation toggles re-checked at send time (belt-and-braces —
    // enqueue already skips paused recipients). Catches rows that were already
    // queued when the agent flipped the switch inside the batching window.
    // sentAt is stamped (not errorAt) so the row never retries; the structured
    // errorMessage keeps the suppression auditable, same as unsubscribes.
    if (recipientContact && (recipientContact.stepConfirmPausedAt || !stepConfirmFileEmailsAllowed(recipientContact.transaction))) {
      await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { sentAt: now, errorMessage: "suppressed:step_confirm_paused" },
      });
      continue;
    }
    if (
      recipientContact &&
      recipientContact.roleType === "purchaser" &&
      recipientContact.buyerRoundId !== null &&
      recipientContact.buyerRoundId !== recipientContact.transaction.activeBuyerRoundId
    ) {
      await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { errorAt: now, errorMessage: "recipient_round_archived" },
      });
      failed += rows.length;
      continue;
    }

    const { logoBand: groupLogoBand, theme: groupTheme } = await brandForTx(transactionIdFromSourceId(rows[0].sourceId));
    let decision: SendDecision<typeof rows[number]>;
    try {
      decision = decideSendForGroup(rows, groupLogoBand, groupTheme);
    } catch (err) {
      // Assembler threw (e.g. unknown milestone code). Mark group as
      // errored — don't crash the whole drain.
      const message = err instanceof Error ? err.message : "decide error";
      await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { errorAt: now, errorMessage: message },
      });
      failed += rows.length;
      continue;
    }

    const recipientEmail = rows[0].recipientEmail;

    // Atomic claim (P1-6): flip sentAt null→now for the whole group in a single
    // conditional write BEFORE sending. Only the run that wins the claim sends;
    // an overlapping cron run or the "Send now" button that races it matches 0
    // rows and skips — so the recipient can't receive the same confirmation
    // twice. On send failure the catch releases the claim (sentAt→null).
    const claim = await prisma.outboundEmailQueue.updateMany({
      where: { id: { in: rows.map((r) => r.id) }, sentAt: null, errorAt: null },
      data: { sentAt: now },
    });
    if (claim.count === 0) continue; // lost the race — another drain owns this group

    try {
      if (decision.mode === "single") {
        const senderTxId = transactionIdFromSourceId(decision.row.sourceId);
        const sender = senderTxId ? await resolveAgencySenderForTransaction(senderTxId) : null;
        await sendEmail({
          to: recipientEmail,
          subject: decision.payload.subject,
          text: decision.payload.text,
          html: decision.payload.html,
          from: sender?.from,
          replyTo: sender?.replyTo,
          queueId: decision.row.id,
          emailType: "MILESTONE_CONFIRMATION", // audit #17 analytics tag
        });
        // sentAt was already set by the atomic claim before the send.
        // Write the comms-log entry now that the email has actually been
        // handed to SendGrid. The activity feed shows the real body that
        // the recipient received (single-event matrix copy).
        const txId = transactionIdFromSourceId(decision.row.sourceId);
        if (txId) {
          const loggedId = await logAutomatedEmail(
            txId,
            [contactId],
            decision.payload.subject,
            decision.payload.text,
            decision.payload.html,
            sender?.from ?? null,
          ).catch(() => null);
          // Link the queue row to the activity card so the SendGrid webhook's
          // mirror stamps delivery/bounce onto it (queueId already carries the
          // delivery truth). Best-effort; a missed link just leaves the card untracked.
          if (loggedId) {
            await prisma.outboundEmailQueue
              .update({ where: { id: decision.row.id }, data: { outboundMessageId: loggedId } })
              .catch(() => {});
          }
        }
        singleSends++;
      } else {
        // Digest mode: one SendGrid send covers N queue rows. Pass all row
        // ids as a comma-joined customArg so the webhook can fan delivery
        // events out to every bundled row (bounce on the digest =
        // bounce on every row in the bundle).
        const senderTxId = transactionIdFromSourceId(decision.rows[0].sourceId);
        const sender = senderTxId ? await resolveAgencySenderForTransaction(senderTxId) : null;
        await sendEmail({
          to: recipientEmail,
          subject: decision.assembled.subject,
          text: decision.assembled.text,
          html: decision.assembled.html,
          from: sender?.from,
          replyTo: sender?.replyTo,
          queueId: decision.rows.map((r) => r.id).join(","),
          emailType: "MILESTONE_CONFIRMATION", // audit #17 analytics tag
        });
        // sentAt was already set by the atomic claim before the send.
        // Activity feed gets the digest body — one row per recipient
        // contact, matching exactly what landed in their inbox.
        const txId = transactionIdFromSourceId(decision.rows[0].sourceId);
        if (txId) {
          const loggedId = await logAutomatedEmail(
            txId,
            [contactId],
            decision.assembled.subject,
            decision.assembled.text,
            decision.assembled.html,
            sender?.from ?? null,
          ).catch(() => null);
          // Link every bundled queue row to the one activity card, so a delivery/
          // bounce event on the digest stamps the card via the webhook mirror.
          if (loggedId) {
            await prisma.outboundEmailQueue
              .updateMany({ where: { id: { in: decision.rows.map((r) => r.id) } }, data: { outboundMessageId: loggedId } })
              .catch(() => {});
          }
        }
        digestSends++;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "send error";
      const transient = isTransientSendError(err);
      // Release the claim (sentAt → null) so a failed send is never left marked
      // as sent. A TRANSIENT failure leaves errorAt null so the next drain
      // retries it (bounded by the age-out above); a PERMANENT failure is
      // dead-lettered immediately with errorAt.
      await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: transient
          ? { sentAt: null, errorMessage: message }
          : { sentAt: null, errorAt: now, errorMessage: message },
      });
      failed += rows.length;
    }
  }

  // Proactive alert (P3): surface failed / dead-lettered confirmation sends in
  // Sentry so they're noticed without anyone watching the internal health page.
  if (failed > 0) {
    Sentry.captureMessage(`[send-milestone-digests] ${failed} send(s) failed or dead-lettered`, "warning");
  }

  return {
    groupsSeen: grouped.size,
    singleSends,
    digestSends,
    suppressed,
    failed,
  };
}

// Flush every pending row for ONE file immediately. Bypasses the
// scheduledFor gate so it works even when the agent hits "Send now"
// before the 5-min countdown expires. Reuses the same per-recipient
// suppression / dead-round / decide-send / SendGrid path as the cron
// drain so behaviour is identical — just scoped to a single tx and
// unbounded by scheduledFor.
//
// Returns the number of rows that were successfully handed to SendGrid.
// Added 2026-08-09 for the review-tray "Send now" button.
export async function drainMilestoneDigestsForFile(transactionId: string): Promise<number> {
  const now = new Date();
  const due = await prisma.outboundEmailQueue.findMany({
    where: {
      emailType: "MILESTONE_CONFIRMATION",
      sentAt: null,
      errorAt: null,
      // Deliberately NO scheduledFor gate — "send now" overrides the
      // countdown. Row still has to be for THIS file.
      recipientContact: { propertyTransactionId: transactionId },
    },
    orderBy: { scheduledFor: "asc" },
  });

  const grouped = groupByRecipient(await releasableMessages(due));
  let handedOff = 0;

  for (const [contactId, rows] of grouped) {
    // Same suppression + dead-round gates as the cron path.
    let isSuppressed = false;
    try {
      isSuppressed = await isContactEmailSuppressed(contactId);
    } catch {
      isSuppressed = false;
    }
    if (isSuppressed) {
      await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { sentAt: now, errorMessage: "suppressed:unsubscribed" },
      });
      continue;
    }

    const recipientContact = await prisma.contact.findUnique({
      where: { id: contactId },
      select: {
        roleType: true,
        buyerRoundId: true,
        stepConfirmPausedAt: true,
        transaction: { select: { activeBuyerRoundId: true, suppressPortalConfirmEmails: true, agency: { select: { stepConfirmEmailsEnabled: true } } } },
      },
    });
    // Step-confirmation toggles re-checked at send time (belt-and-braces —
    // enqueue already skips paused recipients). Catches rows that were already
    // queued when the agent flipped the switch inside the batching window.
    // sentAt is stamped (not errorAt) so the row never retries; the structured
    // errorMessage keeps the suppression auditable, same as unsubscribes.
    if (recipientContact && (recipientContact.stepConfirmPausedAt || !stepConfirmFileEmailsAllowed(recipientContact.transaction))) {
      await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { sentAt: now, errorMessage: "suppressed:step_confirm_paused" },
      });
      continue;
    }
    if (
      recipientContact &&
      recipientContact.roleType === "purchaser" &&
      recipientContact.buyerRoundId !== null &&
      recipientContact.buyerRoundId !== recipientContact.transaction.activeBuyerRoundId
    ) {
      await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { errorAt: now, errorMessage: "recipient_round_archived" },
      });
      continue;
    }

    const { logoBand: groupLogoBand, theme: groupTheme } = await brandForTx(transactionIdFromSourceId(rows[0].sourceId));
    let decision: SendDecision<typeof rows[number]>;
    try {
      decision = decideSendForGroup(rows, groupLogoBand, groupTheme);
    } catch (err) {
      const message = err instanceof Error ? err.message : "decide error";
      await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { errorAt: now, errorMessage: message },
      });
      continue;
    }

    const recipientEmail = rows[0].recipientEmail;

    // Atomic claim (P1-6): see drainMilestoneDigests. Wins the group or skips, so
    // "Send now" can't double-send a group the cron is already draining.
    const claim = await prisma.outboundEmailQueue.updateMany({
      where: { id: { in: rows.map((r) => r.id) }, sentAt: null, errorAt: null },
      data: { sentAt: now },
    });
    if (claim.count === 0) continue; // lost the race — another drain owns this group

    try {
      if (decision.mode === "single") {
        const senderTxId = transactionIdFromSourceId(decision.row.sourceId);
        const sender = senderTxId ? await resolveAgencySenderForTransaction(senderTxId) : null;
        await sendEmail({
          to: recipientEmail,
          subject: decision.payload.subject,
          text: decision.payload.text,
          html: decision.payload.html,
          from: sender?.from,
          replyTo: sender?.replyTo,
          queueId: decision.row.id,
          emailType: "MILESTONE_CONFIRMATION", // audit #17 analytics tag
        });
        // sentAt was already set by the atomic claim before the send.
        const txId = transactionIdFromSourceId(decision.row.sourceId);
        if (txId) {
          await logAutomatedEmail(txId, [contactId], decision.payload.subject, decision.payload.text).catch(() => {});
        }
        handedOff += 1;
      } else {
        const senderTxId = transactionIdFromSourceId(decision.rows[0].sourceId);
        const sender = senderTxId ? await resolveAgencySenderForTransaction(senderTxId) : null;
        await sendEmail({
          to: recipientEmail,
          subject: decision.assembled.subject,
          text: decision.assembled.text,
          html: decision.assembled.html,
          from: sender?.from,
          replyTo: sender?.replyTo,
          queueId: decision.rows.map((r) => r.id).join(","),
          emailType: "MILESTONE_CONFIRMATION", // audit #17 analytics tag
        });
        // sentAt was already set by the atomic claim before the send.
        const txId = transactionIdFromSourceId(decision.rows[0].sourceId);
        if (txId) {
          await logAutomatedEmail(txId, [contactId], decision.assembled.subject, decision.assembled.text).catch(() => {});
        }
        handedOff += decision.rows.length;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "send error";
      // Release the claim (sentAt → null) and record the error, so a failed send
      // is never left marked as sent.
      await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { sentAt: null, errorAt: now, errorMessage: message },
      });
    }
  }

  return handedOff;
}
