import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { agencyLogoHeaderHtml } from "@/lib/email/logo-header";
import { resolveEmailTheme, type EmailThemeInput } from "@/lib/email/brand-theme";
import { buildPortalInviteEmail } from "@/lib/email/portal-invite";
import { resolvePortalInviteContent } from "@/lib/agency-email/templates";
import type { LogoScale, LogoAlign } from "@/lib/image/logo";
import { getAgencyLogoUrl } from "@/lib/supabase-storage";
import { buildGreeting } from "@/lib/portal-copy";
import { trackServerEvent } from "@/lib/analytics/posthog-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics/events";
import { greetingFirstName } from "@/lib/contacts/displayName";

type Db = Prisma.TransactionClient | PrismaClient;

// The contact + its transaction, as every portal-invite path needs it.
const PORTAL_INVITE_CONTACT_SELECT = {
  id: true,
  name: true,
  email: true,
  roleType: true,
  propertyTransactionId: true,
  transaction: {
    select: {
      id: true,
      propertyAddress: true,
      serviceType: true,
      agencyId: true,
      progressionBusinessId: true,
      agentUser: { select: { name: true } },
      assignedUser: { select: { name: true } },
      agency: { select: { name: true, emailTheme: true, logoPath: true, logoTileColor: true, logoScale: true, logoAlign: true } },
    },
  },
} as const;

export type PortalInviteContact = Prisma.ContactGetPayload<{ select: typeof PORTAL_INVITE_CONTACT_SELECT }>;

export interface RenderedPortalInvite {
  contact: PortalInviteContact;
  subject: string;
  html: string;
  text: string;
  fromAddr: string;
  replyTo: string | undefined;
  firstName: string;
}

/**
 * Resolve + render the exact agency-branded portal-invite email for the contact that owns
 * `token`. Pure of side effects (no send, no DB write) — the SINGLE render both the UI send
 * path and the MCP bridge use, so the two can never drift. Returns `{ error }` when the token
 * is invalid or the contact has no email.
 */
export async function renderPortalInviteByToken(token: string, origin: string, db: Db = prisma, override?: Awaited<ReturnType<typeof resolvePortalInviteContent>>): Promise<RenderedPortalInvite | { error: string }> {
  const contact = await db.contact.findUnique({ where: { portalToken: token }, select: PORTAL_INVITE_CONTACT_SELECT });
  if (!contact) return { error: "Invalid token" };
  if (!contact.email) return { error: "Contact has no email" };

  const saleWord = contact.roleType === "vendor" ? "sale" : "purchase";
  const portalUrl = `${origin}/portal/${token}`;
  const agencyName = contact.transaction.agency.name;
  const address = contact.transaction.propertyAddress;

  const { from: fromAddr, replyTo, studioTheme, brandName, logoUrl: resolvedLogoUrl, tileColor: resolvedTileColor } = await resolveAgencySenderForTransaction(contact.transaction.id, { persona: "personal" }, db);

  const greeting = buildGreeting(contact.name);
  const theme = resolveEmailTheme((contact.transaction.agency.emailTheme ?? null) as EmailThemeInput | null);

  const logoBand = agencyLogoHeaderHtml({
    logoUrl: getAgencyLogoUrl(contact.transaction.agency.logoPath),
    tileColor: contact.transaction.agency.logoTileColor,
    scale: contact.transaction.agency.logoScale as LogoScale | null,
    align: contact.transaction.agency.logoAlign as LogoAlign | null,
  });
  // Editable copy — the business's own version on an outsourced file, else the
  // agency's, else our default wording.
  const inviteContent = override ?? await resolvePortalInviteContent(contact.transaction.agencyId, contact.transaction.progressionBusinessId, db);
  const invite = buildPortalInviteEmail({ agencyName, address, saleWord, greeting, portalUrl, theme, logoBand, studioTheme, identityName: brandName ?? agencyName, logoUrl: resolvedLogoUrl, tileColor: resolvedTileColor, content: inviteContent });
  return { contact, subject: invite.subject, html: invite.html, text: invite.text, fromAddr, replyTo, firstName: greetingFirstName(contact.name) };
}

/**
 * Record the portal-invite OutboundMessage on the file — the "Portal invite" marker the
 * link-sent signal reads. Three truthful states, so read-back never misrepresents delivery:
 *   - "sent"   — the email was handed to the mail system (sentAt stamped); accepted, not yet
 *                confirmed delivered. The real UI/MCP-live send records this.
 *   - "held"   — the invitation was RECORDED + the credential is live, but delivery was
 *                INTERCEPTED (staging / non-production MCP). Status 'queued', NO sentAt, so the
 *                canonical delivery reader (deliveryOf in canonical-detail.ts) reports it as
 *                HELD, never "sent"/"accepted"/"delivered", and getLastContactedByContact
 *                (which counts only sent/delivered/opened/clicked) does NOT read it as contacted.
 *   - "failed" — the send threw (surfaced as "Couldn't send").
 * Shared by the UI send path and the MCP bridge (which writes it inside the approval-consume
 * transaction). The hidden subject "Portal invite" is load-bearing; don't change it.
 */
export async function recordPortalInviteOutbound(
  db: Db,
  r: RenderedPortalInvite,
  opts: { status: "sent" | "held" | "failed"; actingUserId: string | null; actingUserRole: string | null },
): Promise<void> {
  const { contact } = r;
  const dbStatus = opts.status === "held" ? "queued" : opts.status; // 'queued' + no sentAt => reads HELD
  const content =
    opts.status === "sent" ? `Portal invitation sent to ${r.firstName} (${contact.email}).`
    : opts.status === "held" ? `Portal invitation to ${r.firstName} (${contact.email}) recorded; delivery held on this environment (not sent).`
    : `Portal invitation to ${r.firstName} (${contact.email}) could not be sent.`;
  await db.outboundMessage.create({
    data: {
      transactionId: contact.transaction.id,
      agencyId: contact.transaction.agencyId,
      type: "outbound",
      channel: "email",
      method: "email",
      purpose: "notification",
      status: dbStatus,
      isAutomated: false,
      subject: "Portal invite",
      content,
      contactIds: [contact.id],
      recipientName: contact.name,
      recipientEmail: contact.email,
      // Keep the rendered HTML on the record for held + sent (the content IS known); only a
      // genuine send stamps sentAt (the "accepted by the mail system" signal).
      ...(opts.status !== "failed" ? { sentEmailHtml: r.html } : {}),
      ...(opts.status === "sent" ? { sentAt: new Date() } : {}),
      sentFromEmail: r.fromAddr,
      createdById: opts.actingUserId,
      createdByRole: opts.actingUserRole,
    },
  });
}

// Sends a contact their portal-invite email (agency-branded), logs the send as
// an agent-attributed OutboundMessage, and fires the analytics event. Shared by
// POST /api/portal/invite and the Client-portal tab's one-shot invite card so
// the two can never drift. Rate-limiting stays at the route; the invite card
// gates on its own server action. Returns a plain result (no HTTP coupling).
export async function sendPortalInviteByToken(
  token: string,
  opts: { origin: string; copy?: Awaited<ReturnType<typeof resolvePortalInviteContent>>; actingUserId: string | null; actingUserRole: string | null;
    matchesReview?: (message: RenderedPortalInvite) => boolean; onRecorded?: () => void },
): Promise<{ ok: true; transactionId: string } | { ok: false; error: string; transactionId?: string }> {
  const rendered = await renderPortalInviteByToken(token, opts.origin, prisma, opts.copy);
  if ("error" in rendered) return { ok: false, error: rendered.error };
  // A connector review covers the exact rendered email. Never substitute a new recipient or link.
  if (opts.matchesReview && !opts.matchesReview(rendered)) return { ok: false, error: "Invitation changed" };
  const contact = rendered.contact;

  try {
    await sendEmail({ to: contact.email!, subject: rendered.subject, from: rendered.fromAddr, replyTo: rendered.replyTo, text: rendered.text, html: rendered.html });
  } catch (err) {
    // Record the FAILED attempt so the status reads a truthful "Couldn't send"
    // (and the agent knows to retry) instead of the failure vanishing. The
    // link-sent signal ignores "failed" rows, so this never reads as invited.
    await recordPortalInviteOutbound(prisma, rendered, { status: "failed", actingUserId: opts.actingUserId, actingUserRole: opts.actingUserRole })
      .catch((e) => console.error("[portal-invite] failed to log FAILED invite OutboundMessage", e));
    return { ok: false, error: err instanceof Error ? err.message : "Email send failed", transactionId: contact.transaction.id };
  }

  // Record the send so the contacts card can show a truthful "Invite sent",
  // attributed to whoever pressed the button (their avatar in the activity feed).
  await recordPortalInviteOutbound(prisma, rendered, { status: "sent", actingUserId: opts.actingUserId, actingUserRole: opts.actingUserRole })
    .then(() => opts.onRecorded?.())
    .catch((err) => console.error("[portal-invite] failed to log invite OutboundMessage", err));

  void trackServerEvent(`portal-${contact.id}`, ANALYTICS_EVENTS.PORTAL_LINK_SENT, {
    contactId: contact.id,
    roleType: contact.roleType,
  });
  // Return the file id so the calling action can refresh the file (the invite's
  // "sent" activity line is written just above, after createContactAction's own
  // refresh has already run).
  return { ok: true, transactionId: contact.transaction.id };
}
