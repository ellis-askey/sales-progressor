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

import { prisma } from "@/lib/prisma";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { sendChainEmail } from "@/lib/email";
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
import { logChaseSend, logEnquiryChaseComm } from "./chase-log";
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

    let didSend = false;
    try {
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
            await sendChainEmail({ to: b.email as string, subject: outSubject, text: outText, html: outHtml, from, replyTo });
            await logChaseSend({ transactionId: tx.id, kind: "raise", recipient: "buyer", recipientName: b.name }).catch(() => {});
            await logEnquiryChaseComm({
              transactionId: tx.id,
              agencyId: tx.agencyId,
              subject: outSubject,
              body: outText,
              html: outHtml,
              fromEmail: from,
              recipientEmail: b.email as string,
              recipientName: b.name,
              createdById: ownerId ?? null,
              sentAt: now,
            }).catch(() => {});
            didSend = true;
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
          await sendChainEmail({ to: email, cc: eff?.secondaryEmail ? [eff.secondaryEmail] : undefined, subject: outSubject, text: outText, html: outHtml, from, replyTo });
          await logChaseSend({ transactionId: tx.id, kind: "raise", recipient: "buyer_solicitor", recipientName: tx.purchaserSolicitorFirm?.name ?? null }).catch(() => {});
          await logEnquiryChaseComm({
            transactionId: tx.id,
            agencyId: tx.agencyId,
            subject: outSubject,
            body: outText,
            html: outHtml,
            fromEmail: from,
            recipientEmail: email,
            recipientName: tx.purchaserSolicitorFirm?.name ?? null,
            createdById: ownerId ?? null,
            sentAt: now,
          }).catch(() => {});
          didSend = true;
        }
      }
    } catch (err) {
      console.error(`[raise-chase] send failed for chase ${ch.id}:`, err);
    }

    // Advance the schedule whether or not the email went (an unreachable party
    // shouldn't stall the cadence — the time-based escalation still protects the
    // file). Only count a real send.
    await prisma.enquiryRaiseChase.update({
      where: { id: ch.id },
      data: { lastNudgedAt: now, lastTarget: decision.target, nudgeCount: { increment: 1 } },
    }).catch(() => {});
    if (didSend) sent++;
  }

  return { enabled: true, considered: chases.length, sent, escalated };
}
