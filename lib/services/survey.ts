import { prisma } from "@/lib/prisma";
import { preheader } from "@/lib/email/preheader";
import { sendEmail } from "@/lib/email";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { renderStudioEmail } from "@/lib/email/studio-render";
import { resolveEmailTheme } from "@/lib/email/brand-theme";
import { buildGreeting } from "@/lib/portal-copy";
import { greetingFirstName } from "@/lib/contacts/displayName";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";

export async function sendCompletionSurveys(transactionId: string): Promise<void> {
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      propertyAddress: true,
      serviceType: true,
      agencyId: true,
      activeBuyerRoundId: true,
      agentUser: { select: { name: true } },
      assignedUser: { select: { name: true } },
      agency: { select: { name: true } },
      contacts: {
        where: { email: { not: null }, roleType: { in: ["purchaser", "vendor"] } },
        select: { id: true, name: true, email: true, portalToken: true, roleType: true, buyerRoundId: true },
      },
    },
  });

  if (!tx) return;

  const base = process.env.NEXTAUTH_URL ?? "";
  const { from: fromAddr, replyTo, theme, studioTheme, brandName, logoUrl, tileColor } = await resolveAgencySenderForTransaction(transactionId);
  const emailTheme = theme ?? resolveEmailTheme(null);

  for (const contact of tx.contacts) {
    if (!contact.email || !contact.portalToken) continue;
    // Dead-round guard: never send a "Congratulations on your purchase" survey to
    // a superseded (fallen-through) buyer from a previous round on a relisted file.
    if (!isActiveRoundContact(contact, tx.activeBuyerRoundId)) continue;

    const roleLabel = contact.roleType === "purchaser" ? "purchase" : "sale";
    const subject = `Congratulations on your ${roleLabel}. How was your experience?`;
    const surveyUrl = `${base}/feedback/${contact.portalToken}/survey`;

    const text = [
      buildGreeting(contact.name),
      ``,
      `Your ${roleLabel} at ${tx.propertyAddress} is officially complete. We hope it was as smooth as possible.`,
      ``,
      `If you've got a minute, we'd love to hear how it went. Your feedback helps us make the experience better for everyone who comes after you.`,
      ``,
      `${surveyUrl}`,
    ].join("\n");

    const html = (studioTheme && brandName) ? renderStudioEmail(studioTheme, {
      eyebrow: tx.propertyAddress,
      headline: `Congratulations, ${greetingFirstName(contact.name)}`,
      blocks: [
        { html: `Your ${roleLabel} at <strong>${tx.propertyAddress}</strong> is officially complete. We hope it was as smooth as possible.` },
        { html: "If you've got a minute, we'd love to hear how it went. Your feedback helps us make the experience better for everyone who comes after you." },
      ],
      cta: { label: "Rate your experience", url: surveyUrl },
      preheaderText: "A couple of minutes on how it went would mean a lot to us.",
    }, { identityName: brandName, logoUrl, tileColor }) : `<!DOCTYPE html><html><body style="font-family:-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#1a1d29;background:#fff">${preheader("A couple of minutes on how it went would mean a lot to us.")}
<h1 style="margin:0 0 16px;font-size:20px;font-weight:700">Congratulations, ${greetingFirstName(contact.name)}</h1>
<p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6">Your ${roleLabel} at <strong>${tx.propertyAddress}</strong> is officially complete. We hope it was as smooth as possible.</p>
<p style="margin:0 0 20px;color:#374151;font-size:15px;line-height:1.6">If you've got a minute, we'd love to hear how it went. Your feedback helps us make the experience better for everyone who comes after you.</p>
<p style="margin:0 0 24px"><a href="${surveyUrl}" style="display:inline-block;background:${emailTheme.buttonBg};color:${emailTheme.buttonText};padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px">Rate your experience →</a></p>
<p style="margin:0;font-size:12px;color:#8b91a3">${tx.agency.name}</p>
</body></html>`;

    await sendEmail({ to: contact.email, subject, text, html, from: fromAddr, replyTo }).catch(() => {});
  }
}
