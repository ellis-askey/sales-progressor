// Exchange-day CLIENT email sender. Runs off the SAME cron and the SAME
// active-state derivation as the solicitor emails (lib/exchange-day/send.ts),
// so it is fully part of exchange-day activation: while a file is in exchange
// state, each buyer/seller gets two client-facing slots, individually:
//   - 09:00 morning   — informational + authority ask (no button)
//   - 11:00 authority — short nudge with the "I've given authority" button,
//                       ONLY to contacts who haven't confirmed authority this
//                       activation.
//
// Same timing rules as the solicitor slots: a slot only fires at/after its UK
// time, is skipped if exchange day was started AFTER it (activate at 10:00 ->
// the 09:00 email never goes), fires once per activation (guard columns), and
// won't fire more than 2h late. Honours the client email pause flags. Added
// alongside the portal card (not replacing it). See docs/active/exchange-day-SPEC.md.

import { prisma } from "@/lib/prisma";
import { sendEmail, isSuppressed, isNonDeliverableRecipient } from "@/lib/email";
import { activationWhere, claimExchangeSlot } from "./slot";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { greetingFirstName } from "@/lib/contacts/displayName";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveEmailTheme } from "@/lib/email/brand-theme";
import { isExchangeDayActive } from "@/lib/services/exchange-day";
import {
  buildExchangeDayClientMorningEmail,
  buildExchangeDayClientAuthorityEmail,
} from "@/lib/exchange-day/emails";
import { resolveExchangeDayClientContent } from "@/lib/agency-email/templates";

const SLOT_WINDOW_MIN = 120;
const PORTAL_BASE = process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";

type ClientSlot = "morning" | "authority";

const SLOTS: {
  slot: ClientSlot;
  minutes: number;
  field: "exchangeDayClientMorningEmailAt" | "exchangeDayClientAuthorityEmailAt";
  purpose: "notification" | "chase";
}[] = [
  { slot: "morning",   minutes: 9 * 60,  field: "exchangeDayClientMorningEmailAt",   purpose: "notification" },
  { slot: "authority", minutes: 11 * 60, field: "exchangeDayClientAuthorityEmailAt", purpose: "chase" },
];

function ukMinutes(d: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour")!.value) % 24;
  const m = Number(parts.find((p) => p.type === "minute")!.value);
  return h * 60 + m;
}
function firstName(name: string): string { return greetingFirstName(name); }
function longDate(d: Date): string { return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }

type SlotFields = {
  exchangeDayStartedAt: Date | null;
  exchangeDayCancelledAt: Date | null;
  exchangedAt: Date | null;
  exchangeDayClientMorningEmailAt: Date | null;
  exchangeDayClientAuthorityEmailAt: Date | null;
};

// Pure: which client slots are due right now for this file. Same rules as the
// solicitor computeDueExchangeSlots — extracted so they're testable.
export function computeDueClientSlots(tx: SlotFields, now: Date): typeof SLOTS {
  if (!isExchangeDayActive(tx, now)) return [];
  const startMin = ukMinutes(tx.exchangeDayStartedAt!);
  const nowMin = ukMinutes(now);
  return SLOTS.filter((s) => {
    if (nowMin < s.minutes) return false;
    if (nowMin > s.minutes + SLOT_WINDOW_MIN) return false;
    if (startMin > s.minutes) return false;
    const stamp = tx[s.field];
    if (stamp && stamp >= tx.exchangeDayStartedAt!) return false;
    return true;
  });
}

export async function sendDueExchangeDayClientEmails(now: Date = new Date()): Promise<{ files: number; emails: number }> {
  const candidates = await prisma.propertyTransaction.findMany({
    where: { isDemo: false, exchangeDayStartedAt: { not: null }, exchangedAt: null, status: "active" },
    select: {
      id: true, propertyAddress: true, completionDate: true, exchangedAt: true,
      exchangeDayStartedAt: true, exchangeDayCancelledAt: true,
      exchangeDayClientMorningEmailAt: true, exchangeDayClientAuthorityEmailAt: true,
      clientEmailsPaused: true, activeBuyerRoundId: true, vendorEmailsPaused: true, purchaserEmailsPaused: true,
      agencyId: true,
      activeBuyerRoundId: true,
      progressionBusinessId: true,
      agentUserId: true, assignedUserId: true,
      agency: { select: { name: true } },
      assignedUser: { select: { name: true } },
      agentUser: { select: { name: true } },
      contacts: {
        where: { roleType: { in: ["vendor", "purchaser"] } },
        select: {
          id: true, name: true, email: true, roleType: true, portalToken: true, buyerRoundId: true, emailBouncedAt: true, portalEligible: true,
          exchangeAuthorityGivenAt: true, unsubscribedAt: true, emailsPausedAt: true, chasesPausedUntil: true,
        },
      },
    },
  });

  let files = 0;
  let emails = 0;

  for (const tx of candidates) {
    const due = computeDueClientSlots(tx, now);
    if (due.length === 0) continue;

    // Resolve the sender up front; if it genuinely can't resolve, SKIP this file
    // rather than fail open to "Sales Progressor <updates@thesalesprogressor.co.uk>".
    let sender;
    try {
      sender = await resolveAgencySenderForTransaction(tx.id);
    } catch (err) {
      console.error(`[exchange-day] sender resolve failed for tx ${tx.id} — skipping (no fail-open to the platform identity)`, err);
      continue;
    }
    const { from, replyTo, theme, studioTheme, brandName, logoUrl, tileColor } = sender;
    const emailTheme = theme ?? resolveEmailTheme(null);
    // Effective client copy — the business's own version on an outsourced file,
    // else the agency's, else our default.
    const edContent = await resolveExchangeDayClientContent(tx.agencyId, tx.progressionBusinessId);
    // Client-facing sign-off + brand: the assigned progressor, else the agent, else
    // the agency name — never our "Sales Progressor" platform brand.
    const senderName = tx.assignedUser?.name ?? tx.agentUser?.name ?? tx.agency?.name ?? "Your progressor";
    const agencyName = tx.agency?.name ?? "Your agent";
    const addressShort = tx.propertyAddress.split(",")[0]?.trim() || tx.propertyAddress;
    const completionDate = tx.completionDate ? longDate(tx.completionDate) : "a date to be confirmed";
    const createdById = tx.assignedUserId ?? tx.agentUserId ?? null;
    const fileOff = tx.clientEmailsPaused;

    let touchedFile = false;
    for (const s of due) {
      if (!await claimExchangeSlot(tx, s.field, now)) continue;
      touchedFile = true;
      for (const c of tx.contacts) {
        if (!c.email || isNonDeliverableRecipient(c.email) || !c.portalEligible || c.emailBouncedAt) continue;
        const buyer = c.roleType === "purchaser";
        if (!isActiveRoundContact(c, tx.activeBuyerRoundId) || (buyer && c.buyerRoundId !== tx.activeBuyerRoundId)) continue;
        if (buyer ? tx.purchaserEmailsPaused : tx.vendorEmailsPaused) continue;
        // Pause gates — "if they turned off" rules, most-specific respected.
        if (c.unsubscribedAt) continue;
        if (fileOff) continue;
        if (c.emailsPausedAt) continue;
        if (c.chasesPausedUntil && c.chasesPausedUntil > now) continue;

        const saleWord: "sale" | "purchase" = c.roleType === "vendor" ? "sale" : "purchase";
        const vars = { firstName: firstName(c.name), address: tx.propertyAddress, addressShort, completionDate, senderName, agencyName, saleWord, studioTheme, identityName: brandName ?? agencyName, logoUrl, tileColor };

        let built: { subject: string; text: string; html: string };
        if (s.slot === "authority") {
          // Skip anyone who has already given authority this activation.
          const given = !!c.exchangeAuthorityGivenAt && !!tx.exchangeDayStartedAt && c.exchangeAuthorityGivenAt >= tx.exchangeDayStartedAt;
          if (given || !c.portalToken) continue;
          built = buildExchangeDayClientAuthorityEmail({ ...vars, authorityUrl: `${PORTAL_BASE}/portal/${c.portalToken}?authority=1`, theme: emailTheme }, edContent.authority);
        } else {
          built = buildExchangeDayClientMorningEmail(vars, edContent.morning);
        }

        try {
          // A previous handoff can take time. A cancellation, replacement,
          // pause, new address or authority response must take effect now.
          const eligible = await prisma.contact.findFirst({
            where: {
              id: c.id, propertyTransactionId: tx.id, roleType: c.roleType, buyerRoundId: c.buyerRoundId,
              email: c.email, name: c.name, portalEligible: true, unsubscribedAt: null, emailBouncedAt: null,
              emailsPausedAt: null, OR: [{ chasesPausedUntil: null }, { chasesPausedUntil: { lte: now } }],
              ...(s.slot === "authority" ? { portalToken: c.portalToken, exchangeAuthorityGivenAt: c.exchangeAuthorityGivenAt } : {}),
              transaction: {
                ...activationWhere(tx), [s.field]: now, clientEmailsPaused: false,
                ...(buyer ? { purchaserEmailsPaused: false, ...(tx.activeBuyerRoundId
                  ? { activeBuyerRound: { transactionId: tx.id, status: "active" as const } }
                  : { buyerRounds: { none: {} } }) } : { vendorEmailsPaused: false }),
              },
            }, select: { id: true },
          });
          if (!eligible) continue;
          const result = await sendEmail({ to: c.email, from, replyTo, subject: built.subject, text: built.text, html: built.html, emailType: "EXCHANGE_DAY_CLIENT" });
          if (result == null || isSuppressed(result)) continue;
          emails++;
          await prisma.outboundMessage.create({
            data: {
              transactionId: tx.id, type: "outbound", channel: "email", method: "email",
              purpose: s.purpose, status: "sent", isAutomated: true,
              recipientName: c.name, recipientEmail: c.email, subject: built.subject, content: built.text,
              sentEmailHtml: built.html, sentFromEmail: from,
              contactIds: [c.id], createdById, createdByRole: "director",
            },
          }).catch(() => {});
        } catch (err) {
          console.error("[exchange-day-client] Could not send slot", tx.id, s.slot);
        }
      }
    }
    if (touchedFile) files++;
  }

  return { files, emails };
}
