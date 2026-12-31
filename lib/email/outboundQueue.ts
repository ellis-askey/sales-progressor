// lib/email/outboundQueue.ts
// Quiet-hours scheduling for exchange, completion, and celebration emails.
// Business window: Mon–Fri 08:00–19:00 Europe/London (BST-aware via Intl).

import type { Prisma } from "@prisma/client";
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { PARKED, pendingSnapshot } from "@/lib/email/pending-claim";
import { sendChainEmail, sendEmail, isUserEmailSuppressed, isContactEmailSuppressed, buildOutboundMessageId, isTransientSendError, isSenderIdentityError, MAX_SEND_RETRY_MS } from "@/lib/email";
import { recordEvent } from "@/lib/command/events/write";
import { AGENT_COMPOSE_TYPE, type ComposeQueuePayload } from "@/lib/email/compose-queue";
import { releaseReviewedRetry } from "@/lib/email/reviewed-retry";
import { isMcpDeliveryLive } from "@/lib/services/mcp-controls";
import { storeOutboundEmailAttachments } from "@/lib/integrations/mail/outbound-attachments";
import { isHolidayOrClosureKey } from "@/lib/dates/closed-days";

// ─── Business-hours scheduling ─────────────────────────────────────────────────

function getLondonParts(d: Date) {
  const dateFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const hourFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    hour: "2-digit",
    hour12: false,
  });
  const weekdayFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
  });
  const [yearStr, monthStr, dayStr] = dateFmt.format(d).split("-");
  return {
    year: parseInt(yearStr),
    month: parseInt(monthStr) - 1, // 0-indexed for Date.UTC
    day: parseInt(dayStr),
    hour: parseInt(hourFmt.format(d)),
    weekday: weekdayFmt.format(d), // "Mon"–"Sun"
  };
}

// London "YYYY-MM-DD" key for the shared closed-day lookup.
function londonKeyOf(parts: { year: number; month: number; day: number }): string {
  return `${parts.year}-${String(parts.month + 1).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

// Is the business open on the London day these parts describe — Mon–Fri, not a
// bank holiday, not inside a closure window (the Christmas shutdown)?
function isOpenLondonDay(parts: { year: number; month: number; day: number; weekday: string }): boolean {
  if (["Sat", "Sun"].includes(parts.weekday)) return false;
  return !isHolidayOrClosureKey(londonKeyOf(parts));
}

// The next open business day strictly after `d`: skips weekends, bank holidays
// AND closure windows. Bounded generously to clear the longest shutdown.
function nextOpenDayAfter(d: Date): { year: number; month: number; day: number } {
  let candidate = new Date(d.getTime() + 24 * 60 * 60 * 1000);
  for (let i = 0; i < 20; i++) {
    const parts = getLondonParts(candidate);
    if (isOpenLondonDay(parts)) {
      return { year: parts.year, month: parts.month, day: parts.day };
    }
    candidate = new Date(candidate.getTime() + 24 * 60 * 60 * 1000);
  }
  const parts = getLondonParts(candidate);
  return { year: parts.year, month: parts.month, day: parts.day };
}

function getLondon8amUTC(year: number, month: number, day: number): Date {
  // London is UTC+0 (GMT) or UTC+1 (BST) — 08:00 London = 07:00 or 08:00 UTC
  for (const utcHour of [6, 7, 8]) {
    const candidate = new Date(Date.UTC(year, month, day, utcHour, 0, 0));
    const londonHour = parseInt(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/London",
        hour: "2-digit",
        hour12: false,
      }).format(candidate),
    );
    if (londonHour === 8) return candidate;
  }
  return new Date(Date.UTC(year, month, day, 8, 0, 0));
}

export function scheduleForBusinessHours(now: Date): Date {
  const OPEN = 8;
  const CLOSE = 19;
  const parts = getLondonParts(now);
  const openToday = isOpenLondonDay(parts); // Mon–Fri, not a bank holiday, not a closure day

  if (openToday && parts.hour >= OPEN && parts.hour < CLOSE) return now;

  let target: { year: number; month: number; day: number };
  if (!openToday || parts.hour >= CLOSE) {
    target = nextOpenDayAfter(now);
  } else {
    // Open day, before 08:00 — use today at 08:00
    target = { year: parts.year, month: parts.month, day: parts.day };
  }
  return getLondon8amUTC(target.year, target.month, target.day);
}

// ─── Enqueue ───────────────────────────────────────────────────────────────────

// Enqueue an outbound email for business-hours delivery. Caller must supply
// EXACTLY ONE of recipientUserId / recipientContactId — the DB CHECK
// constraint enforces this, but the runtime assertion fails fast at the
// call site (clearer error than a P2002 unique-violation later).
//
// recipientUserId path is the existing one (claimed agents, chain
// notifications). recipientContactId path is new in A5 of the client-chase
// arc — used by Sub-arc B's digest sender when targeting vendor / purchaser
// / solicitor / broker contacts.
//
// scheduledFor override: callers that want to bypass the business-hours
// window can pass an explicit Date. Used by the milestone-confirmation
// batching layer — transactional client emails should fire 24/7 within
// a short batching window rather than waiting for next business hours.
// Pass undefined (default) for the existing business-hours behaviour.
export async function enqueueEmail({
  emailType,
  sourceId,
  recipientEmail,
  recipientUserId,
  recipientContactId,
  payload,
  scheduledFor,
  db = prisma,
}: {
  emailType: string;
  sourceId: string;
  recipientEmail: string;
  recipientUserId?: string;
  recipientContactId?: string;
  payload: Record<string, unknown>;
  scheduledFor?: Date;
  // Optional injected client (default: app singleton) so the row can be enqueued on
  // an alternative transaction — e.g. the restricted MCP connection, atomically with
  // the approved action. Existing callers pass nothing and are unchanged.
  db?: Prisma.TransactionClient | typeof prisma;
}): Promise<void> {
  // Exactly-one-recipient invariant — catches developer error before the DB
  // CHECK constraint would. The constraint is the source of truth; this is
  // the friendlier surface for misuse.
  const hasUser = !!recipientUserId;
  const hasContact = !!recipientContactId;
  if (hasUser === hasContact) {
    throw new Error(
      `[enqueueEmail] exactly one of recipientUserId / recipientContactId must be set ` +
      `(got userId=${hasUser ? "set" : "null"}, contactId=${hasContact ? "set" : "null"})`,
    );
  }

  const resolvedScheduledFor = scheduledFor ?? scheduleForBusinessHours(new Date());
  try {
    await db.outboundEmailQueue.create({
      data: {
        emailType,
        sourceId,
        recipientEmail,
        recipientUserId: recipientUserId ?? null,
        recipientContactId: recipientContactId ?? null,
        payload: payload as Prisma.InputJsonValue,
        scheduledFor: resolvedScheduledFor,
      },
    });
  } catch (e: unknown) {
    if ((e as { code?: string }).code !== "P2002") throw e;
    // P2002 = unique constraint — already queued or already sent, skip silently
  }
}

// ─── Undo cancellation ──────────────────────────────────────────────────────────

// Email types whose sourceId is `${transactionId}:${code}` (one source per
// milestone): the client confirmation digests and the scheduled completion pack.
const PER_MILESTONE_EMAIL_TYPES = ["MILESTONE_CONFIRMATION", "COMPLETION_PACK"];
// Chain-mate notifications are keyed on the sender's chainLinkId (EXCHANGE /
// COMPLETION) or the chainId (CELEBRATION). Codes mirror maybeStampExchange /
// enqueueChainMilestoneNotifications call sites in lib/services/milestones.ts —
// not imported from there to keep this module free of a milestones dependency.
const EXCHANGE_CODES = ["VM19", "PM26"];
const COMPLETION_CODES = ["VM20", "PM27"];

type QueueDb = Prisma.TransactionClient | typeof prisma;

// Tears up queued-but-unsent emails that announce milestones which have just
// been undone (audit full-audit-2026-10, MILE-002). Without this, an exchange
// marked by mistake and undone inside the quiet-hours window still emails the
// clients and the chain "contracts exchanged" when the drain runs.
//
// Only rows with sentAt IS NULL are deleted — already-sent email cannot be
// recalled, and keeping sent rows preserves the enqueue dedup (a redo re-sends
// to nobody who already received it, and re-enqueues cleanly for everyone
// whose unsent row was torn up here).
export async function cancelQueuedEmailsForReversedMilestones(
  transactionId: string,
  codes: string[],
  db: QueueDb = prisma,
): Promise<void> {
  if (codes.length === 0) return;

  // 1. Per-milestone client emails (portal confirmations, completion pack).
  const sourceIds = codes.map((c) => `${transactionId}:${c}`);
  // A Send now handoff may still be waiting for the provider receipt.
  await db.outboundEmailQueue.deleteMany({
    where: { emailType: { in: PER_MILESTONE_EMAIL_TYPES }, sourceId: { in: sourceIds }, sentAt: null, scheduledFor: { not: PARKED } },
  });

  // 2. Onward-neighbour chain updates batched for the undone steps.
  await db.chainNeighbourUpdate.deleteMany({
    where: { transactionId, milestoneCode: { in: codes }, sentAt: null },
  });

  // 3. Chain-mate exchange/completion notifications + whole-chain celebration.
  const undoesExchange = codes.some((c) => EXCHANGE_CODES.includes(c));
  const undoesCompletion = codes.some((c) => COMPLETION_CODES.includes(c));
  if (!undoesExchange && !undoesCompletion) return;

  const tx = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { chainLinkId: true },
  });
  if (!tx?.chainLinkId) return;

  const mateTypes = [
    ...(undoesExchange ? ["EXCHANGE"] : []),
    ...(undoesCompletion ? ["COMPLETION"] : []),
  ];
  await db.outboundEmailQueue.deleteMany({
    where: { emailType: { in: mateTypes }, sourceId: tx.chainLinkId, sentAt: null },
  });

  if (undoesCompletion) {
    const link = await db.chainLink.findUnique({
      where: { id: tx.chainLinkId },
      select: { chainId: true },
    });
    if (link) {
      await db.outboundEmailQueue.deleteMany({
        where: { emailType: "CELEBRATION", sourceId: link.chainId, sentAt: null },
      });
      // The chain is no longer fully complete, so release the once-only
      // celebration guard. Safe against partial sends: recipients whose
      // celebration already went out keep their sent queue row, and the
      // (emailType, sourceId, recipient) unique constraint swallows their
      // re-enqueue if the completion is later redone.
      await db.propertyChain.updateMany({
        where: { id: link.chainId, celebrationSentAt: { not: null } },
        data: { celebrationSentAt: null },
      });
    }
  }
}

// ─── Drain (called by hourly cron) ─────────────────────────────────────────────

export async function drainOutboundQueue(): Promise<{
  sent: number;
  skipped: number;
  failed: number;
}> {
  const now = new Date();
  const due = await prisma.outboundEmailQueue.findMany({
    where: {
      sentAt: null,
      errorAt: null,
      scheduledFor: { lte: now },
      // MILESTONE_CONFIRMATION rows are drained by the dedicated 3-minute
      // /api/cron/send-milestone-digests cron (digest assembly + send).
      // Excluded here to avoid double-processing under the hourly drain.
      emailType: { not: "MILESTONE_CONFIRMATION" },
    },
    // Oldest-scheduled first, so a backlog drains in order and a rotating set of
    // rows can't starve the queue (the batch was previously unordered).
    orderBy: { scheduledFor: "asc" },
    take: 50,
  });

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  // ADR-021: MCP-originated rows (emailType MCP_*) are HELD at this delivery boundary when
  // MCP delivery mode isn't live (fail-closed). Read once per drain. Non-MCP rows unaffected.
  const mcpDeliveryLive = await isMcpDeliveryLive();

  for (const record of due) {
   // Canonical correspondence RECOVERY: ensure an MCP-originated row is recorded on the file
   // (via the privileged canonical recorder) even if the inline recorder at execution didn't
   // run (crash). Done BEFORE the hold, so a held/intercepted email is still on the timeline
   // (recorded, NOT delivered). Idempotent via OutboundEmailQueue.outboundMessageId.
   if (record.emailType.startsWith("MCP_")) {
     try { const { ensureMcpCorrespondence } = await import("@/lib/services/mcp-comm-record"); await ensureMcpCorrespondence(record.id); } catch { /* best-effort recovery; delivery intent preserved */ }
   }
   // MCP delivery interception — placed FIRST, before the retry age-out, so a held MCP row
   // is never dead-lettered; it simply waits (sentAt stays null) until delivery goes live.
   // Keep MCP-scheduled mail in the sender's ordinary composer list without
   // letting the composer bypass the MCP delivery hold.
   const assistantCompose = record.emailType === AGENT_COMPOSE_TYPE && record.sourceId.startsWith("mcp-compose:");
   if (!mcpDeliveryLive && (record.emailType.startsWith("MCP_") || assistantCompose)) {
     console.log(`[EMAIL_HELD] type=${record.emailType} id=${record.id} reason=mcp_delivery_intercept`);
     skipped++;
     continue;
   }
   // Fix 5: a throw anywhere in this row's work (DB read/update, suppression
   // check, atomic claim, send) now fails ONLY this row — a "poison" row can no
   // longer abort the whole batch and block every email queued behind it.
   try {
    if (!await releaseReviewedRetry(record)) {
      skipped++;
      continue;
    }
    // Retry age-out (P3). A row that has been retrying transient failures for
    // longer than MAX_SEND_RETRY_MS is dead-lettered (a visible errorAt) rather
    // than retried forever or dropped silently. The daily alert surfaces these.
    //
    // The clock runs from scheduledFor (when the row became due to send), NOT
    // createdAt (when it was enqueued). A row deliberately deferred into the
    // future — e.g. an out-of-hours send held to the next working morning by
    // deliverAtInsideWorkingWindow, which over a weekend is ~58h out — would
    // otherwise be born past a createdAt-based cutoff and dead-lettered on the
    // very first drain tick that picks it up, without a single send attempt.
    // Measuring from scheduledFor gives every row a full MAX_SEND_RETRY_MS of
    // real retries from the moment it was actually due. (2026-10-19)
    if (record.scheduledFor.getTime() < now.getTime() - MAX_SEND_RETRY_MS) {
      await prisma.outboundEmailQueue.updateMany({
        where: pendingSnapshot(record),
        data: { errorAt: now, errorMessage: "retry_age_exceeded" },
      });
      failed++;
      continue;
    }

    // Agent email composer (critique 2026-10-05, phase 2): a scheduled compose
    // email. The real recipients (To / Cc / Bcc) + attachments live in the
    // payload; recipientUserId is the sender. Send via sendEmail (multi-
    // recipient) and log to the file timeline, skipping the chase-specific
    // recipient/suppression logic below.
    if (record.emailType === AGENT_COMPOSE_TYPE) {
      const isNudge = assistantCompose && record.sourceId.startsWith("mcp-compose:nudge:");
      let reminder: { text: string; html: string; audienceBucket: import("./audience-buckets").AudienceBucket } | null = null;
      if (assistantCompose) {
        const { isNonDeliverableRecipient } = await import("@/lib/email");
        const mail = record.payload as unknown as ComposeQueuePayload;
        if (isNudge) {
          const { resolveNudgeDelivery } = await import("@/lib/services/mcp-onward-mail");
          reminder = await resolveNudgeDelivery(record);
        }
        const verified = isNudge ? !!reminder :
          await (await import("@/lib/services/mcp-composed-mail")).matchesReviewedCompose(record);
        if (!verified || [...mail.to, ...mail.cc, ...mail.bcc].some(isNonDeliverableRecipient)) {
          await prisma.outboundEmailQueue.updateMany({
            where: { id: record.id, sentAt: null, errorAt: null },
            data: { errorAt: now, errorMessage: "Withheld. Review the current sale, connection and recipients in TSP." },
          });
          skipped++;
          continue;
        }
      }
      const claim = await prisma.outboundEmailQueue.updateMany({
        where: { id: record.id, sentAt: null, errorAt: null, ...(assistantCompose ? {
          scheduledFor: record.scheduledFor, sourceId: record.sourceId, recipientUserId: record.recipientUserId,
          payload: { equals: record.payload as Prisma.InputJsonValue },
        } : {}) },
        data: { sentAt: now },
      });
      if (claim.count === 0) { skipped++; continue; }
      const p = record.payload as unknown as ComposeQueuePayload;
      try {
        const composeSendRes = await sendEmail({
          // Never mirror the personalised portal link into chat-readable history.
          to: p.to, cc: p.cc, bcc: p.bcc, subject: p.subject, text: reminder?.text ?? p.text, html: reminder?.html ?? p.html,
          from: p.from, replyTo: p.replyTo,
          attachments: p.attachments?.map((a) => ({ content: a.content, filename: a.filename, type: a.type, disposition: "attachment" })),
          emailType: isNudge ? "onward_nudge" : "agent_compose",
          ...(reminder ? { audienceBucket: reminder.audienceBucket } : {}),
          // Threading resolved at schedule time (Stage 2+): thread the delayed send.
          messageId: p.outboundMessageId, inReplyTo: p.inReplyTo, references: p.references,
          replyToConversationId: p.replyToConversationId,
        });
        if (assistantCompose && composeSendRes && typeof composeSendRes === "object" && "suppressedBucket" in composeSendRes) {
          await prisma.outboundEmailQueue.update({ where: { id: record.id },
            data: { sentAt: null, errorAt: now, errorMessage: "Withheld by the email audience setting." } });
          skipped++;
          continue;
        }
        const composeConversationId =
          composeSendRes && typeof composeSendRes === "object" && "outlookConversationId" in composeSendRes
            ? (composeSendRes as { outlookConversationId?: string | null }).outlookConversationId ?? (p.replyToConversationId ?? null)
            : (p.replyToConversationId ?? null);
        const composeSendRoute =
          composeSendRes && typeof composeSendRes === "object" && "sendRoute" in composeSendRes && (composeSendRes as { sendRoute?: string | null }).sendRoute
            ? (composeSendRes as { sendRoute?: string | null }).sendRoute!
            : (p.outboundMessageId ? "standard" : null);
        const sentAtNow = new Date();
        await prisma.outboundEmailQueue.update({ where: { id: record.id }, data: { sentAt: sentAtNow } });
        // File the sent attachments onto the property (same as send-now), and
        // keep metadata to mark the email on the timeline.
        const composeAttachmentMeta = await storeOutboundEmailAttachments(
          p.transactionId,
          p.attachments?.map((a) => ({ filename: a.filename, type: a.type, contentBase64: a.content })),
          p.createdById ?? null,
        ).catch((e: unknown) => { console.error(`[compose mirror] attachment filing failed id=${record.id}`, e); return []; });
        await prisma.outboundMessage.create({
          data: {
            transactionId: p.transactionId, type: "outbound", method: "email", channel: "email", purpose: isNudge ? "notification" : "other",
            status: "sent", contactIds: p.contactIds ?? [],
            content: `Email sent to ${p.to.join(", ")}${p.cc.length ? `\nCc: ${p.cc.join(", ")}` : ""}\n\nSubject: ${p.subject}\n\n${p.text}`,
            subject: p.subject, bodyFormat: "html", sentEmailHtml: p.html, sentFromEmail: p.from,
            recipientEmail: p.to[0], recipientName: p.recipientName, ccEmails: p.ccEmails,
            createdById: p.createdById, createdByRole: p.createdByRole, visibleToClient: isNudge, sentAt: sentAtNow,
            providerWebhookData: composeAttachmentMeta.length ? { attachments: composeAttachmentMeta } : undefined,
            // Threading (Stage 2+): remember the Message-ID + To set + any link so
            // this delayed send can be continued later, exactly like a send-now.
            internetMessageId: p.outboundMessageId ?? null,
            recipientEmails: p.recipientEmails ?? [],
            inReplyTo: p.inReplyTo ?? null,
            emailReferences: p.references ?? null,
            conversationId: p.outboundMessageId ? composeConversationId : null, // Stage 3 (Outlook sends only)
            threadSendRoute: composeSendRoute, // diagnostic: which route this send took
          },
        }).catch((e: unknown) => console.error(`[compose mirror] failed id=${record.id}`, e));
        console.log(`[EMAIL_SENT] type=AGENT_COMPOSE to=${p.to.join(",")}`);
        sent++;
      } catch (err: unknown) {
        const message = isNudge ? "Reminder delivery failed." : err instanceof Error ? err.message : "send error";
        const transient = isTransientSendError(err);
        await prisma.outboundEmailQueue.update({
          where: { id: record.id },
          data: transient ? { sentAt: null, errorMessage: message } : { sentAt: null, errorAt: new Date(), errorMessage: message },
        });
        console.error(`[EMAIL_FAIL] type=AGENT_COMPOSE transient=${transient} err=${message}`);
        failed++;
      }
      continue;
    }

    // Dispatch the suppression check to the right helper based on which
    // recipient column is set. CHECK constraint guarantees exactly one is
    // non-null; defensively skip records that somehow violate it (e.g.
    // direct SQL inserts pre-A5 wouldn't have either, though such rows
    // can't exist because the constraint was added BEFORE this code path).
    let suppressed = false;
    let recipientLogId = "";
    if (record.recipientUserId) {
      suppressed = await isUserEmailSuppressed(record.recipientUserId);
      recipientLogId = `userId=${record.recipientUserId}`;
    } else if (record.recipientContactId) {
      suppressed = await isContactEmailSuppressed(record.recipientContactId);
      recipientLogId = `contactId=${record.recipientContactId}`;
    } else {
      // Should never happen — CHECK constraint blocks this. Log loudly and
      // skip rather than crash the drain loop.
      console.error(
        `[EMAIL_FAIL] type=${record.emailType} id=${record.id} reason=no_recipient_columns_set`,
      );
      await prisma.outboundEmailQueue.updateMany({
        where: pendingSnapshot(record),
        data: { errorAt: new Date(), errorMessage: "no_recipient_columns_set" },
      });
      failed++;
      continue;
    }

    if (suppressed) {
      await prisma.outboundEmailQueue.updateMany({
        where: pendingSnapshot(record),
        data: { sentAt: new Date(), errorMessage: "suppressed:unsubscribed" },
      });
      console.log(
        `[EMAIL_SKIP] type=${record.emailType} ${recipientLogId} reason=unsubscribed`,
      );
      skipped++;
      continue;
    }

    // Phase-2 PR 1.5 (GAP-2): dead-round recipient gate.
    //
    // If the queued email is targeted at a purchaser-role Contact whose
    // BuyerRound has been archived (sale fell through), skip the send.
    // The fall-through ledger audit ranked this the worst remaining leak
    // — a chase queued before withdraw was otherwise sending to the dead
    // buyer's inbox after relist, and the OutboundMessage mirror was
    // mis-attributing to the new active round.
    //
    // Mark errorAt + a structured errorMessage so the row stays in the
    // audit trail rather than being silently consumed, but doesn't retry.
    // Vendor / solicitor / broker contacts pass through unchanged — they
    // are file-level by design and survive across rounds.
    //
    // Fetch the contact-with-tx once here; the CLIENT_CHASE mirror below
    // reuses it to stamp buyerRoundId from the contact's actual round
    // (rather than tx.activeBuyerRoundId) — belt-and-braces against any
    // future regression of this gate.
    let recipientContact: {
      roleType: string;
      buyerRoundId: string | null;
      emailsPausedAt: Date | null;
      chasesPausedUntil: Date | null;
      transaction: { activeBuyerRoundId: string | null; clientEmailsPaused: boolean };
    } | null = null;
    if (record.recipientContactId) {
      recipientContact = await prisma.contact.findUnique({
        where: { id: record.recipientContactId },
        select: {
          roleType: true,
          buyerRoundId: true,
          emailsPausedAt: true,
          chasesPausedUntil: true,
          transaction: { select: { activeBuyerRoundId: true, clientEmailsPaused: true } },
        },
      });
      if (
        recipientContact &&
        recipientContact.roleType === "purchaser" &&
        recipientContact.buyerRoundId !== null &&
        recipientContact.buyerRoundId !== recipientContact.transaction.activeBuyerRoundId
      ) {
        await prisma.outboundEmailQueue.updateMany({
          where: pendingSnapshot(record),
          data: { errorAt: new Date(), errorMessage: "recipient_round_archived" },
        });
        console.log(
          `[EMAIL_SKIP] type=${record.emailType} ${recipientLogId} reason=recipient_round_archived buyerRoundId=${recipientContact.buyerRoundId}`,
        );
        skipped++;
        continue;
      }
    }

    // Pause re-check at send time (client chase only). The chase is enqueued by
    // the morning cron but drained up to an hour later; if the file or the client
    // was paused in that window, honour it now rather than send a chase the agent
    // just stopped. Mirrors the milestone-digest drain's step-confirm re-check.
    if (
      record.emailType === "CLIENT_CHASE" &&
      recipientContact &&
      (recipientContact.transaction.clientEmailsPaused ||
        recipientContact.emailsPausedAt !== null ||
        (recipientContact.chasesPausedUntil !== null && recipientContact.chasesPausedUntil > new Date()))
    ) {
      await prisma.outboundEmailQueue.updateMany({
        where: pendingSnapshot(record),
        data: { sentAt: new Date(), errorMessage: "suppressed:paused" },
      });
      console.log(`[EMAIL_SKIP] type=${record.emailType} ${recipientLogId} reason=paused`);
      skipped++;
      continue;
    }

    const payload = record.payload as Record<string, unknown>;
    // Deterministic outbound Message-ID for the client-chase lane (the only
    // outbound path with no /s/-link response record). Derived from the stable
    // queue id and stored on the mirror OutboundMessage below, so a future
    // inbound reply can be matched by In-Reply-To. Set only for the case that
    // writes a mirror row — every other queued send is unchanged (no header).
    const willMirrorClientChase =
      record.emailType === "CLIENT_CHASE" && Boolean(record.recipientContactId);
    const outboundMessageId = willMirrorClientChase
      ? buildOutboundMessageId(record.id)
      : undefined;

    // Atomic claim (P2): flip sentAt null→now BEFORE sending. An overlapping
    // drain run (Vercel cron is at-least-once) or a re-invocation that reads
    // the same row loses the race — it matches 0 rows here and skips — so the
    // recipient can't receive the same email twice. Released back to sentAt=null
    // in the catch below if the send fails.
    const claim = await prisma.outboundEmailQueue.updateMany({
      where: pendingSnapshot(record),
      data: { sentAt: now },
    });
    if (claim.count === 0) {
      skipped++;
      continue;
    }

    try {
      await sendChainEmail({
        to: record.recipientEmail,
        subject: payload.subject as string,
        text: payload.text as string,
        html: payload.html as string | undefined,
        queueId: record.id,
        messageId: outboundMessageId,
        // Client chase is the only tab with no /s/ link, so open-tracking is
        // the only "did they read it" signal available for it. Scoped here
        // rather than enabled account-wide. The webhook stamps openedAt.
        trackOpens: record.emailType === "CLIENT_CHASE",
        // Analytics tags (audit #17): every queued email carries its type
        // (CLIENT_CHASE / EXCHANGE / COMPLETION / …) so SendGrid can break
        // opens down by type. A template that stamps `templateVersion` on its
        // payload (e.g. a chase subject variant, audit #12) also gets a
        // version category for A/B comparison.
        emailType: record.emailType,
        templateVersion: typeof payload.templateVersion === "string" ? payload.templateVersion : undefined,
        // White-labelled senders (e.g. the outsource-intro email) put their
        // own From/Reply-To on the payload at enqueue time. When absent
        // the chain defaults apply, preserving every existing call site's
        // behaviour.
        from:    typeof payload.from    === "string" ? payload.from    : undefined,
        replyTo: typeof payload.replyTo === "string" ? payload.replyTo : undefined,
      });
      const sentAtNow = new Date();
      await prisma.outboundEmailQueue.update({
        where: { id: record.id },
        data: { sentAt: sentAtNow },
      });
      console.log(`[EMAIL_SENT] type=${record.emailType} to=${record.recipientEmail}`);

      // Activity-timeline mirror for client chases. The Activity tab reads
      // OutboundMessage; without this row the automated send is invisible
      // there even though the "Contacted today" pill (which also queries
      // OutboundEmailQueue) does see it. Forward-only — historical sends
      // before this commit won't appear on Activity. Best-effort write:
      // the email is already delivered and the queue row is already stamped,
      // so a mirror failure must not break the drain. (See same gap in
      // lib/email/milestone-digest-drain.ts — separate cron, handled in a
      // follow-up.)
      if (record.emailType === "CLIENT_CHASE" && record.recipientContactId && recipientContact) {
        // sourceId format from client-chase-digest.ts:387 is
        // `{transactionId}:{contactId}:{yyyy-mm-dd}`.
        const transactionId = record.sourceId.split(":")[0];
        if (transactionId) {
          // Phase-2 PR 1.5 (GAP-2 mirror attribution fix): stamp the
          // mirror to the CONTACT's actual buyerRoundId, not
          // tx.activeBuyerRoundId. For active-round contacts these are
          // the same value, so for the common case nothing changes. The
          // dead-round gate above has already skipped contacts whose
          // round is archived — the contact-keyed stamp here is
          // defence-in-depth against any future gate regression: if a
          // dead-round chase somehow leaked through, its mirror would
          // at least attribute to the right round.
          //
          // Same Phase 0 attribution rule: vendor / solicitor / broker
          // contacts stay file-level (NULL).
          const stampRoundId =
            recipientContact.roleType === "purchaser" ? recipientContact.buyerRoundId : null;

          const mirror = await prisma.outboundMessage.create({
            data: {
              transactionId,
              type: "outbound",
              channel: "email",
              purpose: "chase",
              method: "email",
              status: "sent",
              contactIds: [record.recipientContactId],
              recipientEmail: record.recipientEmail,
              subject: payload.subject as string,
              content: payload.text as string,
              // Capture the exact bytes + From we just sent, so "view email"
              // shows this chase true-to-inbox instead of reconstructing it
              // from the text through today's brand. Forward-only.
              sentEmailHtml: typeof payload.html === "string" ? payload.html : null,
              sentFromEmail: typeof payload.from === "string" ? payload.from : null,
              sentAt: sentAtNow,
              isAutomated: true,
              visibleToClient: true,
              createdByRole: "system",
              buyerRoundId: stampRoundId,
              // Same value set as the send's Message-ID header above; lets an
              // inbound reply be matched to this chase. Capture-only.
              internetMessageId: outboundMessageId,
            },
          }).catch((mirrorErr: unknown) => {
            console.error(
              `[OutboundMessage mirror] failed for queue id=${record.id}:`,
              mirrorErr,
            );
            return null;
          });

          // Link the queue row to its mirror so the SendGrid webhook can stamp
          // deliveredAt / openedAt onto the Messages row too. Best-effort: the
          // email is already sent, so a link failure never breaks the drain.
          if (mirror) {
            await prisma.outboundEmailQueue
              .update({ where: { id: record.id }, data: { outboundMessageId: mirror.id } })
              .catch((linkErr: unknown) =>
                console.error(`[OutboundMessage link] failed for queue id=${record.id}:`, linkErr),
              );
          }

          // Send-time chase bookkeeping (D1, 2026-09-02): count the chase +
          // advance the cadence ONLY now the email has actually left. A chase
          // that was edited-skipped or errored never reaches here, so it's
          // never counted. milestoneCodes ride on the payload from enqueue.
          // Best-effort — the email is already sent, so a bookkeeping failure
          // must not break the drain (worst case the next cron re-chases; logged
          // loudly for triage). Dynamic import avoids a static import cycle.
          const chaseCodes = Array.isArray(payload.milestoneCodes)
            ? (payload.milestoneCodes as unknown[]).filter((c): c is string => typeof c === "string")
            : [];
          if (chaseCodes.length > 0 && recipientContact) {
            try {
              const { commitClientChaseSend } = await import("./client-chase-digest");
              await commitClientChaseSend({
                transactionId,
                contactId: record.recipientContactId,
                recipientRole: recipientContact.roleType,
                contactRoundId: recipientContact.buyerRoundId,
                milestoneCodes: chaseCodes,
              });
            } catch (bookErr: unknown) {
              console.error(`[client-chase commit] failed for queue id=${record.id}:`, bookErr);
            }
          }
        }
      }

      // Command Centre event log. Only CLIENT_CHASE rows emit chase_sent — the
      // queue drain handles many email types but only chases map to the
      // chase_sent EventType.
      if (record.emailType === "CLIENT_CHASE") {
        await recordEvent({
          type: "chase_sent",
          userId: record.recipientUserId ?? undefined,
          entityType: "OutboundEmailQueue",
          entityId: record.id,
          metadata: {
            recipientContactId: record.recipientContactId,
            recipientEmail: record.recipientEmail,
          },
        });
      }
      sent++;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "send error";

      // Fix 6: a verified-sender lapse (403) shouldn't strand the message. If a
      // custom From/Reply-To was used, clear it and retry next drain from the
      // guaranteed-good shared address rather than dead-lettering. Only fires
      // while a custom sender is set, so it can't loop on the shared address.
      if (isSenderIdentityError(err) && (payload.from || payload.replyTo)) {
        await prisma.outboundEmailQueue.update({
          where: { id: record.id },
          data: { sentAt: null, payload: { ...payload, from: null, replyTo: null }, errorMessage: "sender_unverified: retrying from shared address" },
        });
        console.error(`[EMAIL_SENDER_FALLBACK] type=${record.emailType} to=${record.recipientEmail} err=${message}`);
        failed++;
        continue;
      }

      const transient = isTransientSendError(err);
      // Release the claim (sentAt→null) either way so a failed send is never
      // left marked as sent (P2). A TRANSIENT failure leaves errorAt null so
      // the next drain retries it, bounded by the age-out above (P3). A
      // PERMANENT failure (bad address, rejected payload) is dead-lettered
      // immediately with errorAt, exactly as before.
      await prisma.outboundEmailQueue.update({
        where: { id: record.id },
        data: transient
          ? { sentAt: null, errorMessage: message }
          : { sentAt: null, errorAt: new Date(), errorMessage: message },
      });

      // Fix 4: a PERMANENT failure on a client chase means the chase never sent
      // and would otherwise silently dead-letter (and re-fail daily) with the
      // step invisible. Hand it to a person to fix the address / reach out.
      if (!transient && record.emailType === "CLIENT_CHASE" && record.recipientContactId) {
        const transactionId = record.sourceId.split(":")[0];
        const chaseCodes = Array.isArray(payload.milestoneCodes)
          ? (payload.milestoneCodes as unknown[]).filter((c): c is string => typeof c === "string")
          : [];
        if (transactionId && chaseCodes.length > 0) {
          try {
            const { createAgentChaseTaskForMilestone } = await import("@/lib/services/reminders");
            const contact = await prisma.contact.findUnique({ where: { id: record.recipientContactId }, select: { name: true } });
            const contactName = contact?.name ?? "the client";
            for (const code of chaseCodes) {
              await createAgentChaseTaskForMilestone({ transactionId, milestoneCode: code, kind: "chase_send_failed", contactName })
                .catch((e: unknown) => console.error(`[chase_send_failed handoff] ${code}:`, e));
            }
          } catch (handoffErr: unknown) {
            console.error(`[chase_send_failed handoff] failed for queue id=${record.id}:`, handoffErr);
          }
        }
      }

      console.error(
        `[EMAIL_FAIL] type=${record.emailType} to=${record.recipientEmail} transient=${transient} err=${message}`,
      );
      failed++;
    }
   } catch (recordErr: unknown) {
     // Pre-send work threw (DB error/timeout on this row). Isolate it: the row
     // stays pending and retries next drain (bounded by the 24h age-out), while
     // the rest of the batch still sends.
     console.error(`[EMAIL_ROW_ERROR] id=${record.id} type=${record.emailType}:`, recordErr);
     failed++;
     continue;
   }
  }

  // Proactive alert (P3): a failed/dead-lettered send would otherwise only be
  // visible as a red row on the internal health page. Surface it in Sentry so a
  // SendGrid outage or a run of dead-letters is noticed without anyone looking.
  if (failed > 0) {
    Sentry.captureMessage(`[drain-outbound-email] ${failed} send(s) failed or dead-lettered`, "warning");
  }

  // ─── MCP confirmation-effects RECOVERY sweep (completion-package slice 3) ─────────
  // RECOVERY ONLY — the normal path runs these effects inline immediately after each
  // MCP confirm commits. This reuses the EXISTING hourly drain tick (no new cron) to
  // pick up any effect left pending/stale by an interrupted inline run, plus resolve
  // held client notifications. It runs LAST (after every email send above), is bounded
  // (small batches), uses indexed + FOR UPDATE SKIP LOCKED claims (concurrency-safe),
  // and is fully best-effort — a failure here is logged and retried next tick and can
  // never block, delay or break ordinary outbound email processing.
  try {
    const { processConfirmationEffects } = await import("@/lib/services/mcp-confirm/system-effects-runner");
    const swept = await processConfirmationEffects({ limit: 25 });
    const { resolveHeldMilestoneNotifications } = await import("@/lib/services/mcp-confirm/client-notification");
    const heldResolved = await resolveHeldMilestoneNotifications(prisma, 25);
    if (swept.claimed > 0 || heldResolved.shortened + heldResolved.fullDelegated > 0) {
      console.log(`[drain] MCP recovery sweep: effects ${JSON.stringify(swept)}; held ${JSON.stringify(heldResolved)}`);
    }
  } catch (err) {
    console.error("[drain] MCP confirmation-effects sweep failed (recovered next tick):", err);
  }

  return { sent, skipped, failed };
}
