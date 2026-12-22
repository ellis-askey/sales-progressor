// "Ready to exchange" email (audit #10).
//
// The single biggest moment before exchange: both sides have cleared the
// exchange gate (VM18 vendor-ready + PM25 purchaser-ready, confirmed by the
// solicitors or by us on their behalf). Today only a push notification fires,
// so an email-only client can miss it. This sends one clean, celebratory
// email to the buyer + seller.
//
// Send-once is guaranteed by the OutboundEmailQueue unique constraint
// (emailType + sourceId + recipientContactId): re-confirming a gate just hits
// the dedup and no second email goes out. Safe to call from every path that
// can complete VM18 / PM25 (agent confirm, solicitor-confirm flow) — it
// re-checks both gates itself and no-ops until both are done.

import { prisma } from "@/lib/prisma";
import { enqueueEmail } from "@/lib/email/outboundQueue";
import { greetingFirstName } from "@/lib/contacts/displayName";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { preheader } from "@/lib/email/preheader";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveEmailTheme, type EmailTheme } from "@/lib/email/brand-theme";
import { renderStudioEmail } from "@/lib/email/studio-render";
import type { StudioTheme } from "@/lib/email/email-theme-studio";

const GATE_CODES = ["VM18", "PM25"];

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function buildReadyToExchangeEmail({
  first, address, agencyName, theme, studioTheme, identityName, logoUrl, tileColor,
}: { first: string; address: string; agencyName: string; theme: EmailTheme; studioTheme?: StudioTheme; identityName?: string; logoUrl?: string | null; tileColor?: string | null }): { subject: string; text: string; html: string } {
  const short = address.split(",")[0];
  const subject = `Ready to exchange on ${short}`;

  const text =
    `Hi ${first},\n\n` +
    `Everything's ready for exchange on ${address}. This is the last big step before exchange itself, and both sides are now in place.\n\n` +
    `If an exchange date hasn't already been agreed, your solicitor will be in touch to arrange it.\n\n` +
    `${agencyName}\n`;

  if (studioTheme && identityName) {
    const html = renderStudioEmail(studioTheme, {
      eyebrow: address,
      headline: "Ready to exchange",
      greeting: `Hi ${first},`,
      blocks: [
        { html: `Everything's ready for exchange on <strong>${escapeHtml(address)}</strong>. This is the last big step before exchange itself, and both sides are now in place.` },
        { html: "If an exchange date hasn't already been agreed, your solicitor will be in touch to arrange it." },
      ],
      cta: null,
      preheaderText: "Both sides are ready. Here's what happens next.",
    }, { identityName, logoUrl: logoUrl ?? null, tileColor: tileColor ?? null });
    return { subject, text, html };
  }

  const html =
`<!DOCTYPE html><html><body style="font-family:-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#1a1d29;background:#fff">${preheader("Both sides are ready. Here's what happens next.")}
<p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:.08em;color:${theme.buttonBg};text-transform:uppercase">${escapeHtml(agencyName)}</p>
<h1 style="margin:0 0 16px;font-size:20px;font-weight:700">Ready to exchange</h1>
<p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6">Everything's ready for exchange on <strong>${escapeHtml(address)}</strong>. This is the last big step before exchange itself, and both sides are now in place.</p>
<p style="margin:0 0 20px;color:#374151;font-size:15px;line-height:1.6">If an exchange date hasn't already been agreed, your solicitor will be in touch to arrange it.</p>
<p style="margin:0;font-size:12px;color:#8b91a3">${escapeHtml(agencyName)}</p>
</body></html>`;

  return { subject, text, html };
}

export async function maybeSendReadyToExchangeEmail(transactionId: string): Promise<void> {
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      propertyAddress: true,
      activeBuyerRoundId: true,
      serviceType: true,
      agencyId: true,
      agency: { select: { name: true } },
      assignedUser: { select: { id: true, name: true, email: true, role: true } },
      agentUser:    { select: { id: true, name: true, email: true, role: true } },
      contacts: {
        where: { roleType: { in: ["vendor", "purchaser"] } },
        // unsubscribedAt so a client who opted out of everything doesn't get it.
        select: { id: true, name: true, email: true, roleType: true, buyerRoundId: true, unsubscribedAt: true },
      },
    },
  });
  if (!tx) return;

  const gateCompletions = await prisma.milestoneCompletion.findMany({
    where: {
      transactionId,
      state: "complete",
      milestoneDefinition: { code: { in: GATE_CODES } },
    },
    select: { buyerRoundId: true, milestoneDefinition: { select: { code: true } } },
  });

  const vm18Done = gateCompletions.some((c) => c.milestoneDefinition.code === "VM18");
  // Round-scope the purchaser gate so a fallen-through earlier round can't
  // count. Accept null (pre-round files) or the file's active round.
  const pm25Done = gateCompletions.some(
    (c) =>
      c.milestoneDefinition.code === "PM25" &&
      (tx.activeBuyerRoundId == null || c.buyerRoundId == null || c.buyerRoundId === tx.activeBuyerRoundId),
  );
  if (!vm18Done || !pm25Done) return;

  // Client-facing brand — never our "Sales Progressor" platform name.
  const agencyName = tx.agency?.name ?? "Your agent";

  // Send from the file's own agency authenticated address (branded with the
  // progressor/agent), with the file-type-aware fallback when the agency has
  // no address of its own.
  const { from, replyTo, theme, studioTheme, brandName, logoUrl, tileColor } = await resolveAgencySenderForTransaction(transactionId, { persona: "personal" });
  const emailTheme = theme ?? resolveEmailTheme(null);

  for (const c of tx.contacts) {
    if (!c.email || c.unsubscribedAt) continue;
    // Dead-round guard at source (the queue drain also backstops this, but we
    // never enqueue for a superseded previous-round buyer in the first place).
    if (!isActiveRoundContact(c, tx.activeBuyerRoundId)) continue;
    const first = greetingFirstName(c.name);
    const email = buildReadyToExchangeEmail({ first, address: tx.propertyAddress, agencyName, theme: emailTheme, studioTheme, identityName: brandName ?? agencyName, logoUrl, tileColor });
    await enqueueEmail({
      emailType: "READY_TO_EXCHANGE",
      sourceId: transactionId,
      recipientEmail: c.email,
      recipientContactId: c.id,
      payload: { subject: email.subject, text: email.text, html: email.html, from, replyTo },
    });
  }
}
