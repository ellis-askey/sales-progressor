// The "get enquiries raised" chase — orchestration (enquiries rework).
//
// For every OPEN raise-chase on a LIVE file it works out whether a nudge or an
// escalation is due (raiseChaseDecision), then:
//   - nudges the buyer (client email) or the buyer's solicitor (solicitor
//     email), alternating, on the founder-approved cadence, and
//   - escalates to the file owner (bell notification) at the 2-week + 3-day
//     ceiling if nobody has confirmed enquiries raised.
//
// Reuses the reply-loop chase's master switch, weekday guard, base URL and the
// replyable per-agency / EXP sender. Gated OFF until the switch is flipped.

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { sendChainEmail, classifyChainSendError } from "@/lib/email";
import { resolveSolicitorContactForAgency } from "@/lib/services/solicitor-cc";
import { extractFirstName } from "@/lib/contacts/displayName";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveAgentSignatureForFile } from "@/lib/email/agent-signature-for-file";
import { resolveClientSignoff } from "@/lib/email/client-signoff";
import { resolveEmailTheme, type EmailThemeInput } from "@/lib/email/brand-theme";
import { signSolicitorToken } from "@/lib/solicitor-confirm/token";
import { loadBusinessChaseGate, businessChaseAllows } from "@/lib/services/progressor-chase-prefs";
import { isChaseEnabled, isWeekdayLondon, baseUrl } from "./chase";
import { isHolidayOrClosureDay } from "@/lib/emails/working-hours";
import { raiseChaseDecision } from "./raise-chase-decision";
import { buildRaiseBuyerEmail, buildRaiseSolicitorEmail } from "./raise-chase-email";
import { logChaseSend, createEnquiryChaseRecord, markEnquiryChaseSent, markEnquiryChaseFailed, notifyUncertainEnquirySend } from "./chase-log";
import { getEnquiryOverride, consumeEnquirySkip } from "@/lib/services/chase-overrides";
import { wrapEditedBody } from "@/lib/email/wrap-edited-body";

function firstNameOf(full: string): string {
  return full.trim() ? extractFirstName(full) : "there";
}

export async function runRaiseChaseCron(now: Date): Promise<{
  enabled: boolean;
  considered: number;
  sent: number;
  escalated: number;
  skippedWeekend?: boolean;
}> {
  if (!(await isChaseEnabled())) return { enabled: false, considered: 0, sent: 0, escalated: 0 };
  if (!isWeekdayLondon(now) || isHolidayOrClosureDay(now)) return { enabled: true, considered: 0, sent: 0, escalated: 0, skippedWeekend: true };

  const chases = await prisma.enquiryRaiseChase.findMany({
    // Live files only. A withdrawn / on-hold / completed sale keeps no live
    // chase (it's closed on status change), but this is the belt-and-braces guard.
    where: { closedAt: null, transaction: { is: { status: "active", enquiryChasePaused: false } } },
    select: {
      id: true,
      openedAt: true,
      lastNudgedAt: true,
      lastTarget: true,
      nudgeCount: true,
      escalatedAt: true,
      transaction: {
        select: {
          id: true,
          propertyAddress: true,
          clientEmailsPaused: true,
          agencyId: true,
          progressionBusinessId: true, // a non-TSP business can switch solicitor chases off (escalation still fires)
          assignedUserId: true,
          agentUserId: true,
          serviceType: true,
          activeBuyerRoundId: true,
          agency: { select: { name: true, emailTheme: true, logoPath: true, logoTileColor: true, logoScale: true, logoAlign: true, enquiryRaiseChaseEnabled: true } },
          purchaserSolicitorContact: { select: { id: true, email: true, name: true, secondaryEmail: true } },
          purchaserSolicitorFirm: { select: { name: true } },
          vendorSolicitorFirm: { select: { name: true } },
          purchaserSolicitorEmailsPaused: true,
          purchaserSolicitorEmailsPausedUntil: true,
          contacts: {
            select: {
              name: true, roleType: true, email: true, portalToken: true,
              unsubscribedAt: true, emailsPausedAt: true, chasesPausedUntil: true, buyerRoundId: true,
            },
          },
          // PM14 ("enquiries raised"): its state closes the chase, its
          // expectedDate holds it. Round-scoped below to the ACTIVE buyer so a
          // relisted file reads the CURRENT buyer's tick, not a previous one.
          milestoneCompletions: {
            where: { milestoneDefinition: { is: { code: "PM14" } } },
            select: { state: true, expectedDate: true, buyerRoundId: true },
          },
        },
      },
    },
  });

  // A non-TSP business can switch solicitor chases off (the "get enquiries raised"
  // nudge is part of solicitor chasing). Escalation still fires (the owner is
  // raised to on a stall); only the nudge emails are gated.
  const businessGate = await loadBusinessChaseGate(chases.map((c) => c.transaction?.progressionBusinessId));

  let sent = 0;
  let escalated = 0;

  for (const ch of chases) {
    const tx = ch.transaction;
    if (!tx) continue;

    // Responsible-party gate: self-progressed / TSP files obey the agency's
    // enquiry switch; files run by an external business obey only that business's
    // pref (applied below via businessChaseAllows). Mirrors weekly + client-chase.
    const bg = tx.progressionBusinessId ? businessGate.get(tx.progressionBusinessId) : null;
    const externallyProgressed = !!bg && !bg.isTsp;
    if (!externallyProgressed && tx.agency?.enquiryRaiseChaseEnabled === false) continue;

    // The ACTIVE buyer's "raised" row (round-scoped). A relisted file may carry
    // a previous buyer's complete PM14; we must only read the current round's.
    const activePm14 = tx.milestoneCompletions.find((m) => m.buyerRoundId === tx.activeBuyerRoundId);
    // If the current buyer's enquiries are already raised, the chase is done.
    if (activePm14?.state === "complete") {
      await prisma.enquiryRaiseChase.update({ where: { id: ch.id }, data: { closedAt: now } }).catch(() => {});
      continue;
    }
    const expectedDate = activePm14?.expectedDate ?? null;

    const decision = raiseChaseDecision(
      {
        openedAt: ch.openedAt,
        lastNudgedAt: ch.lastNudgedAt,
        lastTarget: ch.lastTarget,
        nudgeCount: ch.nudgeCount,
        escalatedAt: ch.escalatedAt,
        expectedDate,
      },
      now,
    );

    const ownerId = tx.assignedUserId ?? tx.agentUserId;

    // Escalation first — it fires even if we can't email anyone.
    if (decision.escalateDue) {
      const flip = await prisma.enquiryRaiseChase.updateMany({
        where: { id: ch.id, escalatedAt: null },
        data: { escalatedAt: now },
      });
      if (flip.count > 0) {
        if (ownerId) {
          await prisma.notification.create({
            data: {
              userId: ownerId,
              type: "enquiries_raise_stalled",
              transactionId: tx.id,
              payload: {
                address: tx.propertyAddress,
                message: `Enquiries on ${tx.propertyAddress} still aren't raised after two weeks. Worth a call to the buyer's solicitor.`,
              },
            },
          }).catch((err) => console.error(`[raise-chase] escalation notify failed for ${tx.id}:`, err));
        }
        escalated++;
      }
    }

    if (!decision.nudgeDue || !decision.target) continue;

    // Solicitor chases off for a non-TSP business → don't nudge. Escalation above
    // has already fired, so a stall is still raised to the owner.
    if (!businessChaseAllows(businessGate, tx.progressionBusinessId, "solicitor")) continue;

    // Agent override from the chase timeline (edit the copy / skip the next nudge).
    const override = await getEnquiryOverride(tx.id, "raise");
    if (override?.skipNext) {
      await consumeEnquirySkip(tx.id, "raise");
      // Skip-semantics A: advance the clock without counting or changing the
      // target, so the same nudge retries one cycle later.
      await prisma.enquiryRaiseChase.update({ where: { id: ch.id }, data: { lastNudgedAt: now } }).catch(() => {});
      continue;
    }
    const editedBody = override?.bodyOverride?.trim() || null;

    // Replyable per-agency / EXP sender + signature identity (same as the
    // reply-loop chase).
    // Sending address = the file's agency authenticated address (Reply-To
    // matching), SP fallback when the agency has none. Body signature identity
    // (senderName / agencyName) resolved separately below.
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
    const sigHtml = agentSig?.html ?? inHouseSig?.html ?? null;
    const sigText = agentSig?.text ?? (inHouseSig ? inHouseSig.text.trim() : null);
    // Brand theme for the client-styled buyer nudge (agency colours; coral default).
    const theme = resolveEmailTheme((tx.agency?.emailTheme ?? null) as EmailThemeInput | null);

    // CLAIM FIRST (concurrency guard, Audit B+D — the raise-chase sibling of the
    // reply-loop claim). Atomically mark THIS run as the owner of the in-flight
    // nudge before sending. A second concurrent run, or a retained/stale claim
    // from an earlier UNCERTAIN nudge awaiting a human's verification, loses the
    // race (count 0) and is skipped — so we never double-nudge and never blindly
    // retry an uncertain send. No auto-reclaim of stale claims.
    const claim = await prisma.enquiryRaiseChase.updateMany({
      where: { id: ch.id, nudgeClaimedAt: null },
      data: { nudgeClaimedAt: now },
    });
    if (claim.count === 0) continue;

    // Advance the ledger + clear the claim in ONE no-clobber write guarded on OUR
    // claim: a concurrent legitimate op that cleared the claim makes this no-op.
    const finaliseNudge = () =>
      prisma.enquiryRaiseChase.updateMany({
        where: { id: ch.id, nudgeClaimedAt: now },
        data: { lastNudgedAt: now, lastTarget: decision.target, nudgeCount: { increment: 1 }, nudgeClaimedAt: null },
      });
    // Release the claim WITHOUT advancing — a confirmed non-send retries next run.
    const releaseClaim = () =>
      prisma.enquiryRaiseChase.updateMany({
        where: { id: ch.id, nudgeClaimedAt: now },
        data: { nudgeClaimedAt: null },
      });

    let accepted = false;   // at least one recipient send returned 2xx
    let attempted = false;  // we actually tried to send to someone
    // EVERY uncertain recipient in the batch (not just the first). Each one gets a
    // durable "queued" record (pre-created, left queued) AND an owner bell below —
    // fired even when ANOTHER recipient's send accepted, so a partially-successful
    // batch never conceals an unresolved communication. Never auto-resent.
    const uncertainRecipients: { recipientName: string | null; side: "seller" | "buyer" }[] = [];

    if (decision.target === "buyer") {
      // Eligible buyer contacts only (mirrors the client-chase eligibility:
      // has email + portal access, not unsubscribed, not paused per-person or
      // per-file).
      if (!tx.clientEmailsPaused) {
        const buyers = tx.contacts.filter(
          (c) =>
            c.roleType === "purchaser" &&
            isActiveRoundContact(c, tx.activeBuyerRoundId) &&
            c.email &&
            c.portalToken &&
            !c.unsubscribedAt &&
            !c.emailsPausedAt &&
            !(c.chasesPausedUntil && c.chasesPausedUntil > now),
        );
        for (const b of buyers) {
          const mail = buildRaiseBuyerEmail({
            firstName: firstNameOf(b.name),
            address: tx.propertyAddress,
            senderName,
            // Client-facing: always the client's agency brand, never the SP substitution.
            agencyName: tx.agency?.name ?? agencyName,
            fileUrl: `${baseUrl()}/portal/${b.portalToken}`,
            theme,
            agentSignatureHtml: sigHtml,
            agentSignatureText: sigText,
          });
          const outSubject = override?.subjectOverride ?? mail.subject;
          const outText = editedBody ?? mail.text;
          const outHtml = editedBody ? wrapEditedBody(editedBody) : mail.html;
          // One obmId PER recipient (each is its own OutboundMessage row / §F key).
          const obmId = randomUUID();
          attempted = true;
          // PRE-CREATE this recipient's "queued" record BEFORE its send, so EACH
          // attempt in the batch (incl. each uncertain one) is durably recorded and
          // a racing webhook finds a row (§2.2/§2.3).
          await createEnquiryChaseRecord({
            id: obmId,
            transactionId: tx.id,
            agencyId: tx.agencyId,
            subject: outSubject,
            body: outText,
            html: outHtml,
            fromEmail: from,
            recipientEmail: b.email as string,
            recipientName: b.name,
            createdById: ownerId ?? null,
          }).catch((e) => console.error(`[raise-chase] pre-create record failed for chase ${ch.id}:`, e));
          try {
            await sendChainEmail({ to: b.email as string, subject: outSubject, text: outText, html: outHtml, from, replyTo, outboundMessageId: obmId });
            // ACCEPTED → flip THIS recipient's record queued → sent.
            await markEnquiryChaseSent(obmId, now).catch(() => {});
            accepted = true;
            await logChaseSend({ transactionId: tx.id, kind: "raise", recipient: "buyer", recipientName: b.name }).catch(() => {});
          } catch (err) {
            console.error(`[raise-chase] buyer send failed for chase ${ch.id}:`, err);
            if (classifyChainSendError(err) === "uncertain") {
              // UNCERTAIN → LEAVE this recipient's record "queued" (durable
              // unconfirmed record; §F may still resolve it). Collect it so the
              // owner is raised for THIS recipient below — even if another buyer in
              // the batch accepted — and so the claim is retained when none did.
              uncertainRecipients.push({ recipientName: b.name, side: "buyer" });
            } else {
              // "not_sent" (4xx) → flip THIS recipient's record queued → failed.
              await markEnquiryChaseFailed(obmId, now).catch(() => {});
            }
          }
        }
      }
    } else {
      const eff = await resolveSolicitorContactForAgency(tx.purchaserSolicitorContact, tx.agencyId);
      const email = eff?.email ?? tx.purchaserSolicitorContact?.email;
      const psPaused = tx.purchaserSolicitorEmailsPaused || (tx.purchaserSolicitorEmailsPausedUntil != null && tx.purchaserSolicitorEmailsPausedUntil > new Date());
      if (email && !psPaused) {
        const token = signSolicitorToken(tx.id, "purchaser");
        const clientNames = tx.contacts.filter((c) => c.roleType === "purchaser" && isActiveRoundContact(c, tx.activeBuyerRoundId)).map((c) => c.name);
        const mail = buildRaiseSolicitorEmail({
          address: tx.propertyAddress,
          clientNames,
          sellerFirmName: tx.vendorSolicitorFirm?.name ?? undefined,
          recipientFirstName: eff?.name ? firstNameOf(eff.name) : undefined,
          senderName,
          agencyName,
          provideUpdateUrl: `${baseUrl()}/s/${token}`,
          now,
          agentSignatureHtml: sigHtml,
          agentSignatureText: sigText,
        });
        const outSubject = override?.subjectOverride ?? mail.subject;
        const outText = editedBody ?? mail.text;
        const outHtml = editedBody ? wrapEditedBody(editedBody) : mail.html;
        const obmId = randomUUID();
        attempted = true;
        // PRE-CREATE the "queued" record BEFORE the send (§2.2/§2.3).
        await createEnquiryChaseRecord({
          id: obmId,
          transactionId: tx.id,
          agencyId: tx.agencyId,
          subject: outSubject,
          body: outText,
          html: outHtml,
          fromEmail: from,
          recipientEmail: email,
          recipientName: tx.purchaserSolicitorFirm?.name ?? null,
          createdById: ownerId ?? null,
        }).catch((e) => console.error(`[raise-chase] pre-create record failed for chase ${ch.id}:`, e));
        try {
          await sendChainEmail({ to: email, cc: eff?.secondaryEmail ? [eff.secondaryEmail] : undefined, subject: outSubject, text: outText, html: outHtml, from, replyTo, outboundMessageId: obmId });
          // ACCEPTED → flip queued → sent.
          await markEnquiryChaseSent(obmId, now).catch(() => {});
          accepted = true;
          await logChaseSend({ transactionId: tx.id, kind: "raise", recipient: "buyer_solicitor", recipientName: tx.purchaserSolicitorFirm?.name ?? null }).catch(() => {});
        } catch (err) {
          console.error(`[raise-chase] solicitor send failed for chase ${ch.id}:`, err);
          if (classifyChainSendError(err) === "uncertain") {
            // UNCERTAIN → LEAVE the record "queued" (durable; §F may resolve it).
            uncertainRecipients.push({ recipientName: tx.purchaserSolicitorFirm?.name ?? null, side: "buyer" });
          } else {
            // "not_sent" (4xx) → flip queued → failed.
            await markEnquiryChaseFailed(obmId, now).catch(() => {});
          }
        }
      }
    }

    // Resolve the CLAIM + cadence against the cases:
    //  • ACCEPTED (≥1 send 2xx): advance the ledger + clear the claim, count it.
    //  • NO RECIPIENT (nobody to email — paused / none eligible): preserve the
    //    existing "don't stall the cadence for an unreachable party" behaviour —
    //    advance + clear the claim, but do NOT count a send.
    //  • UNCERTAIN & NONE ACCEPTED (a transport error with no answer): RETAIN the
    //    claim (no advance, no release) so the cron never blindly resends.
    //  • NOT_SENT (none accepted, provider answered non-2xx): release the claim,
    //    retry next scheduled run, NOT counted.
    //  • CONCURRENT LEGIT OP cleared the claim: finaliseNudge no-ops (count 0).
    if (accepted) {
      await finaliseNudge().catch(() => {});
      sent++;
    } else if (!attempted) {
      await finaliseNudge().catch(() => {});
    } else if (uncertainRecipients.length > 0) {
      // None accepted, ≥1 uncertain → RETAIN the claim (leave it set; the owner
      // bell(s) below prompt a human to verify before the next scheduled run).
    } else {
      await releaseClaim().catch(() => {});
    }

    // Raise the owner for EVERY uncertain recipient — including in an otherwise-
    // ACCEPTED batch — so a partially-successful nudge never hides an unresolved
    // send. Each recipient's "queued" record was already pre-created + left queued
    // above (§F may still resolve it); this only adds the owner bell. We never
    // auto-resend an uncertain recipient (the claim is retained when none accepted;
    // when one accepted, the cadence has advanced, so the loop won't re-fire early).
    for (const u of uncertainRecipients) {
      await notifyUncertainEnquirySend({
        transactionId: tx.id,
        ownerId,
        address: tx.propertyAddress,
        solicitorLabel: u.recipientName,
        side: u.side,
        notificationType: "enquiries_raise_stalled",
      });
    }
  }

  return { enabled: true, considered: chases.length, sent, escalated };
}
