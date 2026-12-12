// POST /api/webhooks/sendgrid-bounce
//
// SendGrid Event Webhook receiver. Route name is historical (pre-2026-05-29
// it only handled bounces); it now processes the full delivery-tracking
// event set: delivered / deferred / bounce / blocked / dropped.
//
// Two responsibilities:
//   1. Update OutboundEmailQueue rows with delivery status (deliveredAt /
//      deferredAt / bouncedAt / blockedAt + reasons + deferredCount) so
//      the UI shows what actually happened, not just what we handed to
//      SendGrid. Joins events to rows via customArgs.queueId set in
//      lib/email.ts:sendEmail/sendChainEmail.
//   2. Hard-bounce side effects on chain invite / operational emails —
//      handleBouncedInvite + global user suppression. Existing behaviour
//      preserved verbatim so nothing currently relying on this changes.
//
// Configure in SendGrid: Settings → Mail Settings → Event Webhook.
// Endpoint URL: https://portal.thesalesprogressor.co.uk/api/webhooks/sendgrid-bounce
// Enabled events: delivered, deferred, bounce, blocked, dropped, spamreport.
// (spamreport drives prospect complaint-suppression — enable it in the dashboard.)
// Signed Event Webhook: enabled. Public key in env as
// SENDGRID_WEBHOOK_PUBLIC_KEY.

import { type NextRequest, NextResponse } from "next/server";
import { createPublicKey, createVerify } from "node:crypto";
import { handleBouncedInvite } from "@/lib/chain/invite";
import { suppressContactByEmail, unsubscribeContactByEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { haltActiveFlows } from "@/lib/prospects/flow-ops";
import {
  classifyEvent,
  isOptOutDrop,
  extractQueueIds,
  extractOutboundMessageIds,
  type QueueUpdate,
  type SendGridEvent,
} from "@/lib/email/sendgrid-webhook";

const SIGNATURE_HEADER = "x-twilio-email-event-webhook-signature";
const TIMESTAMP_HEADER = "x-twilio-email-event-webhook-timestamp";

// Returns true when the signature is valid for (timestamp + raw body) under
// the SendGrid Signed Event Webhook public key. Returns false on any
// failure — malformed inputs, missing env var, crypto exceptions. Callers
// should treat false as unauthorized.
//
// SendGrid signs with ECDSA-P256 over the SHA-256 of (timestamp || body).
// The public key in the dashboard is base64-encoded DER (SubjectPublicKeyInfo).
function verifySignature(rawBody: string, signature: string, timestamp: string): boolean {
  const publicKeyB64 = process.env.SENDGRID_WEBHOOK_PUBLIC_KEY;
  if (!publicKeyB64 || !signature || !timestamp) return false;
  try {
    const publicKey = createPublicKey({
      key: Buffer.from(publicKeyB64, "base64"),
      format: "der",
      type: "spki",
    });
    const verifier = createVerify("sha256");
    verifier.update(timestamp + rawBody);
    verifier.end();
    return verifier.verify(publicKey, Buffer.from(signature, "base64"));
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  // Read the raw body once — we need it for both signature verification and
  // JSON parsing. NextRequest.text() returns the raw string before parsing.
  const rawBody = await req.text();

  // HMAC gate. Skipped when SENDGRID_WEBHOOK_PUBLIC_KEY isn't set so local
  // dev / one-off test posts still work; required in any env that has the
  // key configured. Production should always have it set.
  if (process.env.SENDGRID_WEBHOOK_PUBLIC_KEY) {
    const signature = req.headers.get(SIGNATURE_HEADER) ?? "";
    const timestamp = req.headers.get(TIMESTAMP_HEADER) ?? "";
    if (!verifySignature(rawBody, signature, timestamp)) {
      return NextResponse.json({ ok: false, error: "invalid_signature" }, { status: 401 });
    }
  }

  let events: SendGridEvent[];
  try {
    events = JSON.parse(rawBody);
    if (!Array.isArray(events)) return NextResponse.json({ ok: false }, { status: 400 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  let updated = 0;
  let bounceSideEffects = 0;

  for (const event of events) {
    // (1) Delivery-status writes — every event maps to at most one
    // QueueUpdate (or null for ignored events). Each event fans out to
    // every queue row id in customArgs.queueId (digest mode passes a
    // comma-joined list).
    const update = classifyEvent(event);
    if (update) {
      const queueIds = extractQueueIds(event);
      if (queueIds.length > 0) {
        try {
          updated += await applyUpdate(queueIds, update);
        } catch (err) {
          console.error("[sendgrid-webhook] update failed", err);
        }
        // Mirror delivery status onto the Command Centre Messages row (the
        // OutboundMessage created for CLIENT_CHASE sends), so its lifecycle
        // populates. Additive + best-effort: never affects the queue write
        // above or any client-facing behaviour.
        await mirrorToOutboundMessage(queueIds, update).catch((err) =>
          console.error("[sendgrid-webhook] message mirror failed", err),
        );
        // Broker call-back bounce bell (Ellis, 2026-08-21): a buyer who
        // requested a call is now waiting on an email that died. Tell the
        // file's owner so they can pass the request on by hand instead of
        // the client silently hearing nothing.
        if (update.kind === "bounced" || update.kind === "blocked") {
          await notifyBrokerCallbackFailure(queueIds).catch((err) =>
            console.error("[sendgrid-webhook] broker-callback bell failed", err),
          );
        }
      }
      // Direct (non-queued) sends — weekly updates, milestone confirms — carry
      // their activity-row id in customArgs.outboundMessageId. Stamp delivery
      // straight onto the OutboundMessage so the feed dot lights up for them too.
      const directMsgIds = extractOutboundMessageIds(event);
      if (directMsgIds.length > 0) {
        await stampOutboundMessages(directMsgIds, update).catch((err) =>
          console.error("[sendgrid-webhook] direct message stamp failed", err),
        );
      }
    }

    // (2) Existing bounce side-effects — preserved as-is. Hard bounces on
    // chain invites trigger invite-bounced notifications; bounces on
    // operational user emails suppress the user globally so we stop
    // sending to a dead address.
    // A consent opt-out (group unsubscribe) is recorded as an UNSUBSCRIBE on the
    // contact, never a bounce. The address is valid — there's nothing to "fix" —
    // so emailBouncedAt and the queue bounce mark are deliberately left unset
    // (chasing still stops via unsubscribedAt, and the file reads "opted out").
    if (isOptOutDrop(event) && typeof event.email === "string") {
      await unsubscribeContactByEmail(event.email).catch(console.error);
    }

    const isHardBounce =
      (event.event === "bounce" && event.type !== "blocked") ||
      (event.event === "dropped" && !isOptOutDrop(event));
    if (isHardBounce && typeof event.email === "string") {
      await handleBouncedInvite(event.email).catch(console.error);
      await suppressUserByEmail(event.email).catch(console.error);
      // Also flag client Contacts on this address as bounced, so the client-chase
      // cron stops re-sending to a dead inbox and hands the reminder back to the
      // agent as a "fix the email" task instead of looping silently.
      await suppressContactByEmail(event.email).catch(console.error);
      bounceSideEffects++;
    }

    // (3) Prospect outreach tracking — events for prospect emails carry
    // customArgs.prospectEmailId. Stamp delivered / opened / clicked / bounced
    // on the ProspectEmail; a bounce also flags the prospect so we stop emailing.
    const prospectEmailId = typeof event.prospectEmailId === "string" ? event.prospectEmailId : null;
    if (prospectEmailId) {
      await applyProspectEmailEvent(prospectEmailId, event).catch((err) =>
        console.error("[sendgrid-webhook] prospect-email update failed", err),
      );
    }
  }

  return NextResponse.json({ ok: true, eventsProcessed: events.length, updated, bounceSideEffects });
}

// Apply a single classified update to N queue rows. Returns the number of
// rows actually updated (the unique ids may not all match — e.g. a queue
// row was deleted between send and event).
async function applyUpdate(queueIds: string[], update: QueueUpdate): Promise<number> {
  switch (update.kind) {
    case "delivered": {
      const res = await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: queueIds } },
        data: { deliveredAt: update.deliveredAt },
      });
      return res.count;
    }
    case "opened": {
      // Stamp FIRST open only (SendGrid fires "open" on every open, and Apple
      // Mail Privacy can fire it immediately) — only rows not already opened.
      const res = await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: queueIds }, openedAt: null },
        data: { openedAt: update.openedAt },
      });
      return res.count;
    }
    case "deferred": {
      // Increment deferredCount on every matching row, stamp deferredAt
      // + reason. updateMany doesn't support per-row increments
      // alongside a where-in, so we do it via raw SQL for a single
      // round-trip. Falls back to a loop on any unexpected error.
      try {
        const ids = queueIds.map((id) => `'${id.replace(/'/g, "''")}'`).join(",");
        await prisma.$executeRawUnsafe(
          `UPDATE "OutboundEmailQueue" SET "deferredAt" = $1, "deferredReason" = $2, "deferredCount" = "deferredCount" + 1 WHERE "id" IN (${ids})`,
          update.deferredAt,
          update.deferredReason,
        );
        return queueIds.length;
      } catch {
        let count = 0;
        for (const id of queueIds) {
          try {
            await prisma.outboundEmailQueue.update({
              where: { id },
              data: {
                deferredAt: update.deferredAt,
                deferredReason: update.deferredReason,
                deferredCount: { increment: 1 },
              },
            });
            count++;
          } catch {
            // row vanished — ignore
          }
        }
        return count;
      }
    }
    case "bounced": {
      const res = await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: queueIds } },
        data: { bouncedAt: update.bouncedAt, bouncedReason: update.bouncedReason },
      });
      return res.count;
    }
    case "blocked": {
      const res = await prisma.outboundEmailQueue.updateMany({
        where: { id: { in: queueIds } },
        data: { blockedAt: update.blockedAt, blockedReason: update.blockedReason },
      });
      return res.count;
    }
  }
}

// Mirror a delivery update onto the linked Command Centre Messages row. Only
// queue rows that carry an outboundMessageId (the CLIENT_CHASE mirror) are
// touched; everything else is a no-op. Status now moves WITH the truth
// (2026-10-13, WhatsApp-rebuild P3 indicator repair): a bounced/blocked send
// demotes to bounced/failed so "last contacted" readers (which filter on the
// sent/delivered/opened set, lib/services/comms.ts getLastContactedByContact)
// stop counting a dead send as a real contact — previously a bounced chase
// still showed "Contacted today". Delivered/opened advance the status too,
// guarded so a late webhook never regresses a further-along state.
async function mirrorToOutboundMessage(queueIds: string[], update: QueueUpdate): Promise<void> {
  const rows = await prisma.outboundEmailQueue.findMany({
    where: { id: { in: queueIds }, outboundMessageId: { not: null } },
    select: { outboundMessageId: true },
  });
  const msgIds = rows.map((r) => r.outboundMessageId).filter((v): v is string => !!v);
  await stampOutboundMessages(msgIds, update);
}

// Direct delivery-status write onto OutboundMessage (activity-feed) rows. Shared
// by the queue mirror above AND the direct-send path (customArgs.outboundMessageId)
// for client emails that never hit the queue — weekly updates, milestone confirms.
// Guarded so a late webhook never regresses a further-along state.
async function stampOutboundMessages(msgIds: string[], update: QueueUpdate): Promise<void> {
  if (msgIds.length === 0) return;

  switch (update.kind) {
    case "delivered":
      await prisma.outboundMessage.updateMany({
        where: { id: { in: msgIds }, deliveredAt: null },
        data: { deliveredAt: update.deliveredAt },
      });
      await prisma.outboundMessage.updateMany({
        // "queued" included for the chase send-claim: a delivered event can land
        // across processes before the route's success-update flips queued→sent.
        // Excludes bounced/failed so a late delivered never regresses those.
        where: { id: { in: msgIds }, status: { in: ["queued", "sent"] } },
        data: { status: "delivered" },
      });
      return;
    case "opened":
      // First open only, mirroring the queue-side first-open rule.
      await prisma.outboundMessage.updateMany({
        where: { id: { in: msgIds }, openedAt: null },
        data: { openedAt: update.openedAt },
      });
      await prisma.outboundMessage.updateMany({
        where: { id: { in: msgIds }, status: { in: ["queued", "sent", "delivered"] } },
        data: { status: "opened" },
      });
      return;
    case "bounced":
      await prisma.outboundMessage.updateMany({
        where: { id: { in: msgIds }, failedAt: null },
        data: { failedAt: update.bouncedAt, failureReason: update.bouncedReason },
      });
      await prisma.outboundMessage.updateMany({
        where: { id: { in: msgIds } },
        data: { status: "bounced" },
      });
      return;
    case "blocked":
      await prisma.outboundMessage.updateMany({
        where: { id: { in: msgIds }, failedAt: null },
        data: { failedAt: update.blockedAt, failureReason: update.blockedReason },
      });
      await prisma.outboundMessage.updateMany({
        where: { id: { in: msgIds } },
        data: { status: "failed" },
      });
      return;
    case "deferred":
      // No matching field on OutboundMessage; the queue row tracks deferrals.
      return;
  }
}

// Stamp a ProspectEmail from its SendGrid event (open/click first-only; a bounce
// also flags the prospect so future sends are blocked).
async function applyProspectEmailEvent(id: string, event: SendGridEvent): Promise<void> {
  const at = typeof event.timestamp === "number" && Number.isFinite(event.timestamp) ? new Date(event.timestamp * 1000) : new Date();
  // Any SendGrid event proves the message was accepted. If our experiment send was
  // left `uncertain` (crash/timeout after dispatch) or still `sending`, this is the
  // evidence that resolves it to `accepted` (Build Order H). Never overrides a
  // terminal state that isn't one of these.
  await prisma.prospectEmail.updateMany({
    where: { id, sendState: { in: ["uncertain", "sending"] } },
    data: { sendState: "accepted", acceptedAt: at },
  });
  switch (event.event) {
    case "delivered":
      await prisma.prospectEmail.updateMany({ where: { id }, data: { deliveredAt: at } });
      return;
    case "open":
      await prisma.prospectEmail.updateMany({ where: { id, openedAt: null }, data: { openedAt: at } });
      return;
    case "click":
      await prisma.prospectEmail.updateMany({ where: { id, clickedAt: null }, data: { clickedAt: at } });
      return;
    case "bounce":
    case "dropped":
    case "blocked": {
      await prisma.prospectEmail.updateMany({ where: { id }, data: { bouncedAt: at, bouncedReason: event.reason ?? event.status ?? null } });
      const pe = await prisma.prospectEmail.findUnique({ where: { id }, select: { prospectId: true } });
      if (pe) {
        await prisma.prospect.update({ where: { id: pe.prospectId }, data: { bouncedAt: at } }).catch(() => {});
        // A bounce halts any running outreach flow — the address is dead.
        await haltActiveFlows(pe.prospectId, "bounced").catch(() => {});
      }
      return;
    }
    case "spamreport": {
      // A spam complaint is the strongest negative signal there is. Suppress the
      // prospect (opt-out) and halt any running flow immediately, so we never
      // send another cold email to someone who reported us.
      await prisma.prospectEmail.updateMany({ where: { id }, data: { failReason: "spam complaint" } });
      const pe = await prisma.prospectEmail.findUnique({ where: { id }, select: { prospectId: true } });
      if (pe) {
        await prisma.prospect.updateMany({ where: { id: pe.prospectId, optedOutAt: null }, data: { optedOutAt: at } }).catch(() => {});
        await haltActiveFlows(pe.prospectId, "complained").catch(() => {});
        await prisma.prospectActivity
          .create({ data: { prospectId: pe.prospectId, type: "opted_out", summary: "Marked a message as spam. Suppressed." } })
          .catch(() => {});
      }
      return;
    }
  }
}

// Hard bounce on an operational email — suppress the account globally.
// Sets emailUnsubscribedAt if the user exists and hasn't already opted out.
async function suppressUserByEmail(email: string): Promise<void> {
  await prisma.user.updateMany({
    where: { email, emailUnsubscribedAt: null },
    data: { emailUnsubscribedAt: new Date() },
  });
}

// A bounced/blocked BROKER_CALLBACK send means a buyer is waiting for a call
// that will never come. Bell the file's assigned progressor (falling back to
// the agent) so a human passes the request on. sourceId format from
// app/actions/broker-callback.ts is `{transactionId}:broker-callback`.
async function notifyBrokerCallbackFailure(queueIds: string[]): Promise<void> {
  const rows = await prisma.outboundEmailQueue.findMany({
    where: { id: { in: queueIds }, emailType: "BROKER_CALLBACK" },
    select: { id: true, sourceId: true, recipientEmail: true },
  });
  for (const row of rows) {
    const transactionId = row.sourceId.split(":")[0];
    if (!transactionId) continue;
    const tx = await prisma.propertyTransaction.findUnique({
      where: { id: transactionId },
      select: {
        propertyAddress: true,
        assignedUserId: true,
        agentUserId: true,
      },
    });
    const userId = tx?.assignedUserId ?? tx?.agentUserId;
    if (!tx || !userId) continue;
    await prisma.notification.create({
      data: {
        userId,
        type: "broker_callback_bounced",
        transactionId,
        payload: {
          recipientEmail: row.recipientEmail,
          propertyAddress: tx.propertyAddress,
          title: "Broker call-back email didn't arrive",
          body: `The call-back request for ${tx.propertyAddress} couldn't be delivered to ${row.recipientEmail}. The buyer is expecting a call, so please pass it on another way.`,
        },
      },
    });
  }
}
