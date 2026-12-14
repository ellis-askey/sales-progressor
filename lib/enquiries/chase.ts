// The enquiries chase engine (enquiries rework, Stage 1.4b).
//
// For every OPEN enquiries tracker it works out who holds the ball (the
// tracker's whose-court state), how long it's been silent, and:
//   - sends the matching chase email (first after 6 working days, then every 5),
//     via the per-agency / EXP replyable sender (a reply lands in the right inbox), and
//   - escalates after 13 working days (about 2.5 weeks) of silence: it sets the amber
//     "stalled" flag on the tracker (surfaced on the file and in the hub
//     attention list) and drops a bell notification to the file's owner, so a
//     human steps in instead of the robot emailing into the void.
//
// Silence is measured from the last logged movement, or from when the loop
// opened if nothing's moved. Logging a movement resets both clocks.
//
// Reuses the existing solicitor-chase infrastructure: the working-day
// calendar, the replyable sender resolver, the tokenised /s/<token> update
// page, and the same master on/off switch (SolicitorChaseSettings), which is
// OFF by default. See docs/active/enquiries-stage-rework-SPEC.md.

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { loadBusinessChaseGate, businessChaseAllows } from "@/lib/services/progressor-chase-prefs";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { sendChainEmail, buildOutboundMessageId, classifyChainSendError } from "@/lib/email";
import { resolveSolicitorContactForAgency } from "@/lib/services/solicitor-cc";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveAgentSignatureForFile } from "@/lib/email/agent-signature-for-file";
import { resolveClientSignoff } from "@/lib/email/client-signoff";
import { addWorkingDays, isHolidayOrClosureDay } from "@/lib/emails/working-hours";
import { extractFirstName } from "@/lib/contacts/displayName";
import { signSolicitorToken } from "@/lib/solicitor-confirm/token";
import { buildEnquiryChaseEmail } from "./chase-email";
import { logChaseSend, createEnquiryChaseRecord, markEnquiryChaseSent, markEnquiryChaseFailed, notifyUncertainEnquirySend } from "./chase-log";
import { getEnquiryOverride, consumeEnquirySkip } from "@/lib/services/chase-overrides";
import { wrapEditedBody } from "@/lib/email/wrap-edited-body";
import { ENQUIRY_FIRST_CHASE_WORKING_DAYS as FIRST_CHASE_DAYS, ENQUIRY_REPEAT_CHASE_WORKING_DAYS as REPEAT_CHASE_DAYS, ENQUIRY_ESCALATE_WORKING_DAYS as ESCALATE_WORKING_DAYS, ENQUIRY_TOUCH_FOLLOWUP_WORKING_DAYS as TOUCH_FOLLOWUP_DAYS } from "./cadence";

// Pure decision: given a tracker's timestamps and "now", is a chase or an
// escalation due? Extracted so the cadence logic is unit-testable without a
// database. Snooze suppresses both.
export function enquiryChaseDecision(
  t: {
    openedAt: Date;
    lastMovementAt: Date | null;
    lastChasedAt: Date | null;
    // Soft positive signal (still with them / solicitors spoken): a short
    // breather for the next chase that never resets the escalation clock. (#282)
    lastTouchAt: Date | null;
    escalatedAt: Date | null;
    snoozedUntil: Date | null;
    // Open-ended "waiting on the management pack" hold. The agent-facing model
    // (enquiryNextChaseAt / enquiryNeedsAttention in tracker.ts) treats this as
    // fully resting, so the cron must too — chases AND escalation pause until
    // PM12 auto-wakes it or the agent clears it (audit ENQ-001).
    awaitingPackAt: Date | null;
  },
  now: Date,
): { chaseDue: boolean; escalateDue: boolean } {
  if (t.snoozedUntil && t.snoozedUntil > now) return { chaseDue: false, escalateDue: false };
  if (t.awaitingPackAt) return { chaseDue: false, escalateDue: false };
  // Escalation anchors ONLY on the last genuine movement (or the open) — a touch
  // or a chase never resets it, so a stalling file escalates on schedule. (#282)
  const anchor = t.lastMovementAt ?? t.openedAt;
  const escalated = !!t.escalatedAt;
  const escalateDue = !escalated && now >= addWorkingDays(anchor, ESCALATE_WORKING_DAYS);
  // Next chase: the SHORT touch breather when a touch is the most recent signal,
  // the repeat cadence after a chase, else the first-chase window from the last
  // movement. Mirrors nextChaseFromSignals in tracker.ts so the cron and the
  // panel/timeline can never disagree. Once escalated we STOP the auto-chases.
  let nextDue: Date;
  if (t.lastTouchAt && t.lastChasedAt) {
    nextDue = t.lastTouchAt >= t.lastChasedAt
      ? addWorkingDays(t.lastTouchAt, TOUCH_FOLLOWUP_DAYS)
      : addWorkingDays(t.lastChasedAt, REPEAT_CHASE_DAYS);
  } else if (t.lastTouchAt) {
    nextDue = addWorkingDays(t.lastTouchAt, TOUCH_FOLLOWUP_DAYS);
  } else if (t.lastChasedAt) {
    nextDue = addWorkingDays(t.lastChasedAt, REPEAT_CHASE_DAYS);
  } else {
    nextDue = addWorkingDays(anchor, FIRST_CHASE_DAYS);
  }
  const chaseDue = !escalated && now >= nextDue;
  return { chaseDue, escalateDue };
}

export function isWeekdayLondon(d: Date): boolean {
  const wd = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "long" }).format(d);
  return wd !== "Saturday" && wd !== "Sunday";
}

export function baseUrl(): string {
  return process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";
}

// The single master switch for ALL enquiries chasing (reply-loop chase AND the
// raise chase). OFF by default.
export async function isChaseEnabled(): Promise<boolean> {
  const row = await prisma.solicitorChaseSettings.findUnique({ where: { id: "singleton" } });
  return row?.enabledByDefault ?? false;
}

export async function runEnquiryChaseCron(now: Date): Promise<{
  enabled: boolean;
  considered: number;
  sent: number;
  escalated: number;
  skippedWeekend?: boolean;
}> {
  if (!(await isChaseEnabled())) return { enabled: false, considered: 0, sent: 0, escalated: 0 };
  // Solicitors don't work weekends; the cron schedule is 1-5 but this covers
  // manual / ad-hoc triggers too.
  if (!isWeekdayLondon(now) || isHolidayOrClosureDay(now)) return { enabled: true, considered: 0, sent: 0, escalated: 0, skippedWeekend: true };

  const trackers = await prisma.enquiryTracker.findMany({
    // Only chase live files. A withdrawn / on-hold / completed sale keeps its
    // open tracker (nothing closes it on a status change), but we must not
    // email its solicitors or escalate to its owner. (The tracker is also
    // closed/snoozed on status change — see the status-change handler — but
    // this filter is the belt-and-braces guard the chase itself owns.)
    where: { closedAt: null, transaction: { is: { status: "active", enquiryChasePaused: false } } },
    select: {
      id: true,
      currentlyWith: true,
      openedAt: true,
      lastMovementAt: true,
      lastChasedAt: true,
      lastTouchAt: true,
      escalatedAt: true,
      snoozedUntil: true,
      awaitingPackAt: true,
      transaction: {
        select: {
          id: true,
          propertyAddress: true,
          agencyId: true,
          progressionBusinessId: true, // business can switch enquiry chases off (escalation still fires)
          assignedUserId: true,
          agentUserId: true,
          serviceType: true,
          agency: { select: { name: true, logoPath: true, logoTileColor: true, logoScale: true, logoAlign: true, enquiryReplyChaseEnabled: true } },
          vendorSolicitorContact: { select: { id: true, email: true, name: true, secondaryEmail: true } },
          vendorSolicitorFirm: { select: { name: true } },
          vendorSolicitorEmailsPaused: true,
          vendorSolicitorEmailsPausedUntil: true,
          purchaserSolicitorContact: { select: { id: true, email: true, name: true, secondaryEmail: true } },
          purchaserSolicitorFirm: { select: { name: true } },
          purchaserSolicitorEmailsPaused: true,
          purchaserSolicitorEmailsPausedUntil: true,
          activeBuyerRoundId: true,
          contacts: { select: { name: true, roleType: true, buyerRoundId: true } },
        },
      },
    },
  });

  // A non-TSP business can switch enquiry CHASES off. Escalation still fires (the
  // owner is still raised to on a stall); only the email-the-solicitor send is gated.
  const businessGate = await loadBusinessChaseGate(trackers.map((t) => t.transaction?.progressionBusinessId));

  let sent = 0;
  let escalated = 0;

  for (const t of trackers) {
    const tx = t.transaction;
    if (!tx) continue;

    // Responsible-party gate: a self-progressed / TSP file obeys the agency's
    // enquiry switch; a file run by an external business ignores the agency
    // switch and obeys only that business's pref (applied below, after
    // escalation). Mirrors the weekly-update and client-chase model.
    const bg = tx.progressionBusinessId ? businessGate.get(tx.progressionBusinessId) : null;
    const externallyProgressed = !!bg && !bg.isTsp;
    if (!externallyProgressed && tx.agency?.enquiryReplyChaseEnabled === false) continue;

    const { chaseDue, escalateDue } = enquiryChaseDecision(t, now);
    const seller = t.currentlyWith === "seller_solicitor";
    const ownerId = tx.assignedUserId ?? tx.agentUserId;

    // Escalate first — this fires even when we can't email (the whole point is
    // that silence gets a human's attention).
    if (escalateDue) {
      const flip = await prisma.enquiryTracker.updateMany({
        where: { id: t.id, escalatedAt: null },
        data: { escalatedAt: now },
      });
      if (flip.count > 0) {
        if (ownerId) {
          try {
            await prisma.notification.create({
              data: {
                userId: ownerId,
                type: "enquiries_stalled",
                transactionId: tx.id,
                payload: {
                  address: tx.propertyAddress,
                  side: seller ? "seller" : "buyer",
                  message: `Enquiries on ${tx.propertyAddress} have had no movement in 3 weeks. Worth a direct call.`,
                },
              },
            });
          } catch (err) {
            console.error(`[enquiry-chase] escalation notify failed for ${t.id}:`, err);
          }
        }
        escalated++;
      }
    }

    // Enquiry CHASES (emails to solicitors) off for a non-TSP business → don't send;
    // escalation above has already fired, so a stall is still raised to the owner.
    if (!businessChaseAllows(businessGate, tx.progressionBusinessId, "enquiries")) continue;

    if (!chaseDue) continue;

    // Agent override from the chase timeline (edit the copy / skip the next send).
    const override = await getEnquiryOverride(tx.id, "reply");
    if (override?.skipNext) {
      // Skip-semantics A: advance the clock one interval without sending or
      // counting, then consume the one-shot skip. Cadence resumes next cycle.
      await prisma.enquiryTracker.update({ where: { id: t.id }, data: { lastChasedAt: now, lastTouchAt: null } });
      await consumeEnquirySkip(tx.id, "reply");
      continue;
    }

    const solicitorContact = seller ? tx.vendorSolicitorContact : tx.purchaserSolicitorContact;
    const effSol = await resolveSolicitorContactForAgency(solicitorContact, tx.agencyId);
    const email = effSol?.email ?? solicitorContact?.email;
    const pausedFlag = seller ? tx.vendorSolicitorEmailsPaused : tx.purchaserSolicitorEmailsPaused;
    const pausedUntil = seller ? tx.vendorSolicitorEmailsPausedUntil : tx.purchaserSolicitorEmailsPausedUntil;
    const paused = pausedFlag || (pausedUntil != null && pausedUntil > new Date());
    if (!email || paused) continue; // no one to chase on this side yet

    // Sending address = the file's agency authenticated address (Reply-To
    // matching), SP fallback when the agency has none (e.g. EXP). The body
    // signature identity (senderName / agencyName) is resolved separately below.
    // White label: the sign-off always carries the file's agency name, even
    // when an internal Sales Progressor person runs the file.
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

    const token = signSolicitorToken(tx.id, seller ? "vendor" : "purchaser");
    // Clients on the recipient's side name the subject: seller's solicitor sees
    // the sellers, buyer's solicitor sees the buyers.
    const clientNames = tx.contacts
      .filter((c) => c.roleType === (seller ? "vendor" : "purchaser") && isActiveRoundContact(c, tx.activeBuyerRoundId))
      .map((c) => c.name);
    const handlerName = effSol?.name ?? solicitorContact?.name ?? undefined;
    // Self-managed → the agent's own signature; outsourced (internal owner) →
    // the standardised in-house block (bold name, agency, phone), matching
    // manual internal sends. Never "The Sales Progressor" — we're white label.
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
    const mail = buildEnquiryChaseEmail({
      court: seller ? "seller_solicitor" : "buyer_solicitor",
      address: tx.propertyAddress,
      clientNames,
      recipientFirstName: handlerName ? extractFirstName(handlerName) : undefined,
      senderName,
      agencyName,
      provideUpdateUrl: `${baseUrl()}/s/${token}`,
      now,
      agentSignatureHtml: agentSig?.html ?? inHouseSig?.html ?? null,
      agentSignatureText: agentSig?.text ?? (inHouseSig ? inHouseSig.text.trim() : null),
    });

    // Apply any staged edit: an edited body sends as a plain note (wrapEditedBody),
    // mirroring the milestone chase editor; an edited subject replaces the default.
    const finalSubject = override?.subjectOverride ?? mail.subject;
    const editedBody = override?.bodyOverride?.trim() || null;
    const finalText = editedBody ?? mail.text;
    const finalHtml = editedBody ? wrapEditedBody(editedBody) : mail.html;

    // CLAIM FIRST (concurrency guard, Audit B+D). Atomically mark THIS run as the
    // owner of the in-flight chase before sending. A second concurrent run — or a
    // retained/stale claim left by an earlier UNCERTAIN send awaiting a human's
    // verification — loses the race (count 0) and is skipped, so we never
    // double-send and never blindly retry an uncertain send. A human chase or a
    // logged movement nulls the claim (tracker.ts), which both re-arms the loop
    // and makes the finalise below yield to that real action. No auto-reclaim of
    // stale claims: a non-null claim is resolved by a human, never by the cron.
    const claim = await prisma.enquiryTracker.updateMany({
      where: { id: t.id, chaseClaimedAt: null },
      data: { chaseClaimedAt: now },
    });
    if (claim.count === 0) continue;

    // Deterministic RFC Message-ID, stored on the OutboundMessage record below so
    // an inbound reply can be matched to this enquiry chase. Kept SEPARATE from
    // the OutboundMessage row id (obmId) — different keys, different purposes.
    const rfcMessageId = buildOutboundMessageId(
      `enq-${tx.id}-${seller ? "v" : "p"}-${now.getTime()}`,
    );
    // Pre-generate the OutboundMessage id so the send can advertise it to SendGrid
    // (customArgs.outboundMessageId) and the activity-feed row IS that id — the
    // key the delivery/bounce webhook joins events back on (§F).
    const obmId = randomUUID();
    const recipientLabel = (seller ? tx.vendorSolicitorFirm?.name : tx.purchaserSolicitorFirm?.name) ?? handlerName ?? null;

    // PRE-CREATE the operation record BEFORE sending (§2.2/§2.3): a durable
    // "queued" (sentAt null) OutboundMessage so this attempt is recorded even if
    // the process dies mid-send, and so a delivery/bounce webhook that races in
    // before we finalise still finds a row. Awaited (so the row exists before the
    // send) but its failure never breaks the send.
    await createEnquiryChaseRecord({
      id: obmId,
      transactionId: tx.id,
      agencyId: tx.agencyId,
      subject: finalSubject,
      body: finalText,
      html: finalHtml,
      fromEmail: from,
      recipientEmail: email,
      recipientName: recipientLabel,
      createdById: ownerId ?? null,
      internetMessageId: rfcMessageId,
    }).catch((e) => console.error(`[enquiry-chase] pre-create record failed for ${t.id}:`, e));

    let accepted = false;
    try {
      await sendChainEmail({ to: email, cc: effSol?.secondaryEmail ? [effSol.secondaryEmail] : undefined, subject: finalSubject, text: finalText, html: finalHtml, from, replyTo, messageId: rfcMessageId, outboundMessageId: obmId });
      accepted = true;
    } catch (err) {
      console.error(`[enquiry-chase] send failed for tracker ${t.id}:`, err);
      if (classifyChainSendError(err) === "not_sent") {
        // Provider ANSWERED non-2xx (4xx) → the email did NOT go out. Flip the
        // record queued → failed, release the claim so the next scheduled run
        // retries; this attempt is NOT counted.
        await markEnquiryChaseFailed(obmId, now).catch(() => {});
        await prisma.enquiryTracker.updateMany({ where: { id: t.id, chaseClaimedAt: now }, data: { chaseClaimedAt: null } });
      } else {
        // UNCERTAIN (5xx / transport error, no definitive provider answer):
        // SendGrid MAY have accepted it. LEAVE the record "queued" (it IS the
        // durable unconfirmed record the delivery webhook can still resolve, §F),
        // RETAIN the claim (do NOT clear, do NOT resend), and raise the owner to
        // verify before it retries.
        await notifyUncertainEnquirySend({
          transactionId: tx.id,
          ownerId,
          address: tx.propertyAddress,
          solicitorLabel: recipientLabel,
          side: seller ? "seller" : "buyer",
        });
      }
      continue;
    }

    // ACCEPTED — flip the record queued → sent (sentAt stamped; §F's webhook then
    // advances it delivered/bounced), then finalise with a NO-CLOBBER conditional
    // write guarded on OUR claim, clearing the claim in the same statement. If a
    // concurrent human chase or a logged movement cleared the claim first
    // (tracker.ts nulls it), this matches 0 rows and no-ops: the automated send
    // yields to that real action and is not counted, never overwriting a human
    // chase / buyer-round change / completed stage. The email went out either way,
    // so the record stays "sent".
    await markEnquiryChaseSent(obmId, now).catch(() => {});
    const advanced = await prisma.enquiryTracker.updateMany({
      where: { id: t.id, chaseClaimedAt: now },
      data: { lastChasedAt: now, lastTouchAt: null, chaseCount: { increment: 1 }, chaseClaimedAt: null },
    });
    await logChaseSend({
      transactionId: tx.id,
      kind: "reply_loop",
      recipient: seller ? "seller_solicitor" : "buyer_solicitor",
      recipientName: (seller ? tx.vendorSolicitorFirm?.name : tx.purchaserSolicitorFirm?.name) ?? null,
    }).catch(() => {});
    if (advanced.count > 0) sent++;
  }

  return { enabled: true, considered: trackers.length, sent, escalated };
}

// Stale-claim surfacing (Audit B+D, safe reconciliation — NO blind retry).
// Returns the reply-loop trackers and raise-chases whose claim marker has been
// held longer than `windowMinutes`. A lingering claim means an interrupted run
// or an UNCERTAIN send that is still awaiting a human's verification — it is
// NEVER auto-cleared or auto-retried here. The cron deliberately skips any
// claimed row (claim-first `updateMany` returns count 0), so this exists only
// so a monitoring surface or the file owner can investigate. Clearing a claim —
// a human chase via markEnquiryChased, or a logged movement, both of which now
// null the marker (tracker.ts) — re-arms the loop for the next scheduled run.
export async function getStaleEnquiryClaims(windowMinutes = 20): Promise<{
  windowMinutes: number;
  trackers: { id: string; transactionId: string; chaseClaimedAt: Date }[];
  raiseChases: { id: string; transactionId: string; nudgeClaimedAt: Date }[];
}> {
  const cutoff = new Date(Date.now() - windowMinutes * 60_000);
  const [trackerRows, raiseRows] = await Promise.all([
    prisma.enquiryTracker.findMany({
      where: { chaseClaimedAt: { not: null, lt: cutoff } },
      select: { id: true, transactionId: true, chaseClaimedAt: true },
    }),
    prisma.enquiryRaiseChase.findMany({
      where: { nudgeClaimedAt: { not: null, lt: cutoff } },
      select: { id: true, transactionId: true, nudgeClaimedAt: true },
    }),
  ]);
  return {
    windowMinutes,
    trackers: trackerRows
      .filter((r): r is { id: string; transactionId: string; chaseClaimedAt: Date } => r.chaseClaimedAt != null),
    raiseChases: raiseRows
      .filter((r): r is { id: string; transactionId: string; nudgeClaimedAt: Date } => r.nudgeClaimedAt != null),
  };
}
