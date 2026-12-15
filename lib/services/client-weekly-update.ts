import { prisma } from "@/lib/prisma";
import { loadBusinessChaseGate, businessChaseAllows } from "@/lib/services/progressor-chase-prefs";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { greetingFirstName } from "@/lib/contacts/displayName";
import { preheader } from "@/lib/email/preheader";
import { sendEmail } from "@/lib/email";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { renderStudioEmail } from "@/lib/email/studio-render";
import { resolveEmailTheme } from "@/lib/email/brand-theme";
import { buildGreeting } from "@/lib/portal-copy";
import { buildClientNarrative } from "@/lib/services/client-narrative";
import { resolveWeeklyUpdateContent, type WeeklyUpdateContent } from "@/lib/agency-email/templates";
import { isClosureDay } from "@/lib/emails/working-hours";

function escWeekly(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Fills the agency-editable weekly-update slots (subject / intro / closing).
function interpWeekly(t: string, vars: { firstName: string; address: string; roleLabel: string }): string {
  return t.replace(/\{(\w+)\}/g, (_, k) => {
    switch (k) {
      case "firstName": return vars.firstName;
      case "address": return vars.address;
      case "roleLabel": return vars.roleLabel;
      default: return `{${k}}`;
    }
  });
}

// Shared with the welcome preview. A missing narrative uses the live fallback.
export function renderWeeklyUpdate(tx: { propertyAddress: string; agency: { name: string } },
  contact: { name: string; roleType: string; portalToken: string | null },
  wu: WeeklyUpdateContent, sender: Awaited<ReturnType<typeof resolveAgencySenderForTransaction>>,
  base: string, narrative: string | null) {
  const { canReply, theme, studioTheme, brandName, logoUrl, tileColor } = sender;
  const emailTheme = theme ?? resolveEmailTheme(null);
  const roleLabel = contact.roleType === "purchaser" ? "purchase" : "sale";
  const firstName = greetingFirstName(contact.name);
  const interpVars = { firstName, address: tx.propertyAddress, roleLabel };
  const subject = wu.subject ? interpWeekly(wu.subject, interpVars) : `An update on your ${roleLabel} at ${tx.propertyAddress}`;

  const portalLink = contact.portalToken
    ? `\n\nYou can view your progress at any time here:\n${base}/portal/${contact.portalToken}`
    : "";

  const bodyParas = narrative
    ? narrative.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
    : [
        `Quick check-in on your ${roleLabel} at ${tx.propertyAddress}. Everything is progressing as it should.`,
        `No news at this stage is genuinely good news. It means nothing unexpected is holding things up. Behind the scenes we're chasing solicitors, watching the process, and keeping everything moving.`,
      ];

  const closing = wu.closing
    ? interpWeekly(wu.closing, interpVars)
    : `If anything needs your attention we'll be in touch right away.${canReply !== false ? " Otherwise, just reply to this email if you have questions." : ""}`;
  const introText = wu.intro ? interpWeekly(wu.intro, interpVars) : "";

  const text = [buildGreeting(contact.name), ``, ...(introText ? [introText, ``] : []), ...bodyParas.flatMap((p) => [p, ``]), closing + portalLink].join("\n");

  const portalSection = contact.portalToken
    ? `<p style="margin:0 0 20px"><a href="${base}/portal/${contact.portalToken}" style="display:inline-block;background:${emailTheme.buttonBg};color:${emailTheme.buttonText};padding:10px 22px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">View your progress →</a></p>`
    : "";

  const html = (studioTheme && brandName) ? renderStudioEmail(studioTheme, {
    eyebrow: tx.propertyAddress,
    headline: "Your weekly update",
    greeting: buildGreeting(contact.name),
    blocks: [
      ...(introText ? [{ html: escWeekly(introText) }] : []),
      ...bodyParas.map((p) => ({ html: p })),
      { html: escWeekly(closing) },
    ],
    cta: contact.portalToken ? { label: "View your progress", url: `${base}/portal/${contact.portalToken}` } : null,
    preheaderText: "A quick update on where your move is up to.",
  }, { identityName: brandName, logoUrl, tileColor }) : `<!DOCTYPE html><html><body style="font-family:-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#1a1d29;background:#fff">${preheader("A quick update on where your move is up to.")}
<p style="margin:0 0 4px;color:#6b7280;font-size:13px">${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
<h1 style="margin:0 0 16px;font-size:20px;font-weight:700">${buildGreeting(contact.name)}</h1>
${introText ? `<p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6">${escWeekly(introText)}</p>\n` : ""}${bodyParas.map((p) => `<p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6">${p}</p>`).join("\n")}
<p style="margin:0 0 20px;color:#374151;font-size:15px;line-height:1.6">${escWeekly(closing)}</p>
${portalSection}
<p style="margin:0;font-size:12px;color:#8b91a3">${tx.agency.name}</p>
</body></html>`;
  return { subject, html, text };
}

export async function sendClientWeeklyUpdates(agencyId: string): Promise<number> {
  // The weekly update is the one send that deliberately runs on a Saturday, so
  // it can't use the working-day check. But it must still fall silent over the
  // Christmas close-down — otherwise it would email clients on 26 Dec / 2 Jan.
  if (isClosureDay(new Date())) return 0;

  const sevenDaysAgo = new Date(Date.now() - 7 * 86400000);

  // Agency-level opt-out governs the agency's OWN files (self-progressed / TSP).
  // A file outsourced to an external (non-TSP) progression company is governed
  // solely by THAT company's weekly pref (applied per file below), so an agency
  // switching its own weekly updates off must NOT silence an external
  // progressor's client updates. Resolved per file in the loop, mirroring
  // client-chase-cron's agencyOff logic — not a whole-agency early return.
  const agencyPref = await prisma.agency.findUnique({
    where: { id: agencyId },
    select: { weeklyClientUpdatesEnabled: true },
  });
  const agencyWeeklyOff = agencyPref?.weeklyClientUpdatesEnabled === false;

  // Weekly-update personalisation (subject / intro / AI tone steer / closing).
  // Resolved per file's scope below: a business-progressed file uses the business's
  // own version, else the client agency's. Cached by scope, since one agency's
  // files can span several businesses. Empty everywhere = unchanged default.
  const wuCache = new Map<string, WeeklyUpdateContent>();
  const weeklyCopyFor = async (progressionBusinessId: string | null): Promise<WeeklyUpdateContent> => {
    const key = progressionBusinessId ?? `agency:${agencyId}`;
    const hit = wuCache.get(key);
    if (hit) return hit;
    const c = await resolveWeeklyUpdateContent(agencyId, progressionBusinessId);
    wuCache.set(key, c);
    return c;
  };

  // Active transactions for this agency
  const transactions = await prisma.propertyTransaction.findMany({
    where: { agencyId, status: "active", clientEmailsPaused: false },
    select: {
      id: true,
      propertyAddress: true,
      serviceType: true,
      expectedExchangeDate: true,
      overridePredictedDate: true,
      completionDate: true,
      activeBuyerRoundId: true,
      progressionBusinessId: true, // business can switch weekly updates off (business automation)
      agentUser: { select: { name: true } },
      assignedUser: { select: { name: true } },
      agency: { select: { name: true } },
      communications: {
        where: { type: "outbound", createdAt: { gte: sevenDaysAgo } },
        select: { id: true },
        take: 1,
      },
      contacts: {
        // Never email a client who has unsubscribed (compliance) or whose emails
        // an agent has paused indefinitely (emailsPausedAt). A timed pause
        // (chasesPausedUntil) is checked against "now" in the loop below.
        where: { email: { not: null }, unsubscribedAt: null, emailsPausedAt: null, roleType: { in: ["purchaser", "vendor"] }, portalEligible: true },
        select: { id: true, name: true, email: true, portalToken: true, roleType: true, buyerRoundId: true, chasesPausedUntil: true },
      },
    },
  });

  // A non-TSP business can switch weekly client updates off for its own files, even
  // though this cron runs per client agency (future-only; agency-level toggle above).
  const businessGate = await loadBusinessChaseGate(transactions.map((t) => t.progressionBusinessId));

  let sent = 0;
  const base = process.env.NEXTAUTH_URL ?? "";

  for (const tx of transactions) {
    // Self-progressed / TSP files obey the agency toggle; externally-progressed
    // files obey only the external company's weekly pref (businessChaseAllows).
    const bg = tx.progressionBusinessId ? businessGate.get(tx.progressionBusinessId) : null;
    const externallyProgressed = !!bg && !bg.isTsp;
    if (!externallyProgressed && agencyWeeklyOff) continue;
    if (!businessChaseAllows(businessGate, tx.progressionBusinessId, "weekly")) continue;
    // Skip if there was recent outbound communication — they've already heard from us
    if (tx.communications.length > 0) continue;
    // Skip if no eligible contacts with email
    if (tx.contacts.length === 0) continue;

    const wu = await weeklyCopyFor(tx.progressionBusinessId);

    for (const contact of tx.contacts) {
      if (!contact.email) continue;
      // Never email an archived previous buyer — scope purchasers to the active round.
      if (!isActiveRoundContact(contact, tx.activeBuyerRoundId)) continue;
      // Respect a client's timed pause (an indefinite pause is filtered above).
      if (contact.chasesPausedUntil && contact.chasesPausedUntil > new Date()) continue;

      const firstName = greetingFirstName(contact.name);
      const sender = await resolveAgencySenderForTransaction(tx.id);
      const { from: fromAddr, replyTo } = sender;

      // Piece 1: a real per-file narrative drafted from the file's actual state.
      // Falls back to the safe generic reassurance if the draft can't be built.
      const narrative = await buildClientNarrative({
        transactionId: tx.id,
        agencyId,
        side: contact.roleType === "purchaser" ? "purchaser" : "vendor",
        address: tx.propertyAddress,
        clientFirstName: firstName,
        expectedExchangeDate: tx.expectedExchangeDate ?? null,
        overridePredictedDate: tx.overridePredictedDate ?? null,
        completionDate: tx.completionDate ?? null,
        toneGuidance: wu.toneGuidance || null,
      }).catch(() => null);

      const { subject, html, text } = renderWeeklyUpdate(tx, contact, wu, sender, base, narrative);

      // Log the send FIRST so we can tag the email with this row's id — the
      // SendGrid webhook then stamps delivery/bounce straight onto this activity
      // card (sendEmail.outboundMessageId). Best-effort: a failed log still sends
      // (untracked, as before). A client should never be emailed without a record.
      let loggedMsgId: string | null = null;
      try {
        const logged = await prisma.outboundMessage.create({
          data: {
            transactionId: tx.id,
            agencyId,
            type: "outbound",
            method: "email",
            channel: "email",
            purpose: "notification",
            status: "sent",
            subject,
            content: text,
            contactIds: [contact.id],
            recipientEmail: contact.email,
            sentEmailHtml: html,
            sentFromEmail: fromAddr,
            isAutomated: true,
            visibleToClient: true,
            sentAt: new Date(),
          },
        });
        loggedMsgId = logged.id;
      } catch { /* logging failed — still send, just untracked */ }

      await sendEmail({ to: contact.email, subject, text, html, from: fromAddr, replyTo, ...(loggedMsgId ? { outboundMessageId: loggedMsgId } : {}) }).catch(() => {});
      sent++;
    }
  }

  return sent;
}
