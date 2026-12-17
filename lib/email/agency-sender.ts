// Central resolver for the outbound sender of an agency's correspondence.
//
// Every email we send on an agency's behalf (to solicitors, agents, or
// buyers/sellers) should go out FROM that agency's authenticated sending
// address, with Reply-To matching it — so replies land with the agency and the
// email is recognisably theirs. The authenticated address lives on
// Agency.quoteSenderEmail (verified in SendGrid). When an agency has no
// authenticated address, we fall back to the Sales Progressor default.
//
// This is the single source of truth for "who does this email come from".
// Prefer it over ad-hoc agencyFrom(name) (which only relabels the SP address)
// and over resolveSenderForTransaction (per-user verified email) for anything
// that represents agency correspondence.

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { findSendMailboxForAddress } from "@/lib/integrations/smtp/mailbox-lookup";
import { buildFrom, stripAgencyLegalSuffix } from "@/lib/email/from-name";
import { extractFirstName } from "@/lib/contacts/displayName";
import { getAgencyLogoUrl } from "@/lib/supabase-storage";
import { resolveEmailTheme, type EmailTheme, type EmailThemeInput } from "@/lib/email/brand-theme";
import { resolveStudioTheme, type StudioTheme } from "@/lib/email/email-theme-studio";
import { effectiveLogoMode } from "@/lib/email/studio-render";
import type { LogoScale, LogoAlign } from "@/lib/image/logo";
import { clientFacingIdentity, progressorSenderAddress } from "@/lib/progression/identity";
import { resolveOutsourcedClientSender } from "@/lib/progression/sender";
import { resolveReplyCaptureAddress } from "@/lib/email/reply-capture";

const SP_FROM = "Sales Progressor <updates@thesalesprogressor.co.uk>";
const SP_REPLY_TO = "updates@thesalesprogressor.co.uk";
// Unmonitored reply target for self-managed files with no agent inbox — so a
// client reply never lands with us. We never invite a reply to this address
// (canReply is false when it's used).
const SP_NOREPLY = "noreply@thesalesprogressor.co.uk";

// The outsourced-file progressor fallback address now resolves from the
// responsible progression business (null = TSP → the assigned progressor's own
// @thesalesprogressor.co.uk address, else ellis@ — unchanged). See
// progressorSenderAddress in lib/progression/identity.ts.

// Persona for a per-file client email. "personal" sends from the agent's OWN
// address (self-managed + authenticated domain only) so chases/replies/invites
// feel human; "automated" sends from the agency's verified sender for
// system-generated status updates. Callers pass the persona; the default is
// "automated". See lib/command/email-senders.ts for the per-email mapping.
export type SenderPersona = "personal" | "automated";

// logoUrl + tileColor/scale/align: the agency's own logo and how it's presented
// in the email header, when they've set one. Only populated by the
// per-transaction resolver.
// canReply: whether a client reply reaches a real, intended inbox — false only
// when a self-managed file has no agent email and we fall back to noreply. The
// "just reply to this email" line is suppressed when this is false.
export type ResolvedSender = {
  from: string;
  replyTo: string;
  // The address footers/contact lines may PRINT. Set on the outsourced ladder,
  // where Reply-To can be a capture alias that must never render; when absent,
  // footers keep their legacy replyTo fallback.
  visibleEmail?: string;
  canReply?: boolean;
  logoUrl?: string | null;
  tileColor?: string | null;
  scale?: LogoScale | null;
  align?: LogoAlign | null;
  // Resolved client-email brand theme (agency colours; coral default). Only
  // populated by the per-transaction resolver.
  theme?: EmailTheme;
  // Full studio theme (fonts, header style, layout, button, accent) for the
  // studio-rendered client emails, + the agency display name for the brand mark.
  // Only populated by the per-transaction resolver.
  studioTheme?: StudioTheme;
  brandName?: string | null;
};

/**
 * Resolve the From/Reply-To for an agency's outbound email.
 *
 * @param agencyId the agency the email is sent on behalf of (null → SP fallback)
 * @param opts.personFirstName when set, brands the display name as
 *   "{first} at {Agency}" (client-facing tone) instead of just "{Agency}"
 * @param opts.fromPlatformAddress for AGENCY-INTERNAL notifications (morning
 *   digest, weekly brief, team invites, chain-bounce) that go to the agency's
 *   OWN staff: keep the agency's name in the display but send from our own
 *   updates@thesalesprogressor.co.uk address — never the agency's outsourced
 *   sender (quoteSenderEmail), which is only for progressing their files.
 */
export async function resolveAgencySender(
  agencyId: string | null | undefined,
  opts?: { personFirstName?: string; fromPlatformAddress?: boolean },
): Promise<ResolvedSender> {
  const agency = agencyId
    ? await prisma.agency.findUnique({
        where: { id: agencyId },
        select: { name: true, quoteSenderEmail: true, quoteSenderVerified: true },
      })
    : null;
  const brand = agency ? stripAgencyLegalSuffix(agency.name) : null;
  const display = brand ? (opts?.personFirstName ? `${opts.personFirstName} at ${brand}` : brand) : null;

  // Agency-internal notification: keep the agency's name (when we have it) but
  // send from our own address, never their outsourced sender.
  if (opts?.fromPlatformAddress) {
    return display
      ? { from: buildFrom(display, SP_REPLY_TO), replyTo: SP_REPLY_TO, canReply: true }
      : { from: SP_FROM, replyTo: SP_REPLY_TO, canReply: true };
  }

  // Otherwise (e.g. chain invite): the agency's verified sender if it can
  // actually send, else the Sales Progressor fallback.
  if (agency?.quoteSenderEmail && agency.quoteSenderVerified && display) {
    return { from: buildFrom(display, agency.quoteSenderEmail), replyTo: agency.quoteSenderEmail, canReply: true };
  }
  return { from: SP_FROM, replyTo: SP_REPLY_TO, canReply: true };
}

/**
 * The canonical per-file outbound sender, keyed by transaction.
 *
 * Display name is ALWAYS the agency's ("{agent first name} at {Agency}"), so a
 * client never sees "Sales Progressor" as the sender. The sending address is
 * chosen so it NEVER leaves from an address SendGrid can't send (which silently
 * fails); it always lands on a verified address or a Sales Progressor fallback.
 *
 * OUTSOURCED (we run it): the agency's verified sender, else our progressor
 * address. Never a specific agent's personal inbox — you're the one running it.
 *
 * SELF-MANAGED (the agent runs it):
 *  - persona "personal" (chases, replies, invites): the agent's OWN address,
 *    but only when their whole domain is authenticated (so SendGrid will send
 *    it); otherwise it falls through to the agency sender.
 *  - persona "automated" (milestone/status updates) or the fall-through above:
 *    the agency's verified sender, reply-to preferring the agent so a client
 *    reply still reaches a human.
 *  - nothing verified: our shared updates@, agent as reply-to (else noreply so a
 *    reply never lands with us).
 *
 * "Verified" means Agency.quoteSenderVerified — stamped nightly from SendGrid
 * (authenticated domain OR verified single sender). Persona defaults to
 * "automated"; callers opt into "personal".
 */
export async function resolveAgencySenderForTransaction(
  transactionId: string,
  opts?: { persona?: SenderPersona },
  // Optional injected client (default: app singleton) so the sender/branding read can
  // run on an alternative connection (e.g. the restricted MCP transaction). Existing
  // callers pass nothing and are unchanged.
  db: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<ResolvedSender> {
  const persona = opts?.persona ?? "automated";
  const tx = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      agencyId: true,
      progressionBusinessId: true,
      serviceType: true,
      agency: {
        select: {
          name: true, quoteSenderEmail: true, quoteSenderVerified: true,
          logoPath: true, logoTileColor: true, logoScale: true, logoAlign: true,
          emailTheme: true,
        },
      },
      agentUser: { select: { name: true, email: true, preferredSenderEmail: true } },
      assignedUser: { select: { email: true, name: true, preferredSenderEmail: true } },
      progressionBusiness: { select: { name: true, contactWhatsapp: true, senderEmail: true, senderDomain: true, senderVerified: true, isTsp: true, emailTheme: true } },
    },
  });
  if (!tx) return resolveAgencySender(null);

  // Who the email speaks as — the person looking after the file day-to-day
  // (founder rule, 2026-11-10): the assigned progressor when one is set
  // (outsourced files AND in-house progression on self-managed), else the
  // agent who owns the file. Drives the self-managed from/reply-to decision
  // below, so Ruby's clients reply to Ruby, not the CM.
  const acting = tx.assignedUser ?? tx.agentUser;
  // Whose name brands the email ("{first} at {Agency}"): the same day-to-day
  // person. (Also retires the old `=== "outsourced"` check that disagreed with
  // the portal's `!== "self_managed"` reading of serviceType.)
  const brandPerson = tx.assignedUser ?? tx.agentUser;
  const firstName = brandPerson?.name?.trim() ? extractFirstName(brandPerson.name) : undefined;
  const brand = tx.agency?.name ? stripAgencyLegalSuffix(tx.agency.name) : null;
  const display = brand ? (firstName ? `${firstName} at ${brand}` : brand) : "Sales Progressor";
  // Theme resolver order: the client agency's own theme (if they've customised),
  // else the responsible progression business's house style, else the Sales
  // Progressor coral default. The TSP business row leaves emailTheme null, so our
  // own files are unchanged. Applies to every client-facing email this resolver
  // themes (hero band, button, links, footer colours).
  const rawTheme = ((tx.agency?.emailTheme ?? tx.progressionBusiness?.emailTheme) ?? null) as EmailThemeInput | null;
  const theme = resolveEmailTheme(rawTheme);
  // Full studio theme for the studio-rendered client emails. The brand mark
  // defaults to the uploaded logo when one exists (today's behaviour), unless the
  // theme explicitly chose wordmark/monogram.
  const studioTheme = resolveStudioTheme(rawTheme);
  studioTheme.logoMode = effectiveLogoMode(rawTheme, !!tx.agency?.logoPath);
  const logo = {
    logoUrl: getAgencyLogoUrl(tx.agency?.logoPath),
    tileColor: tx.agency?.logoTileColor ?? null,
    scale: (tx.agency?.logoScale as LogoScale | null) ?? null,
    align: (tx.agency?.logoAlign as LogoAlign | null) ?? null,
    theme,
    // Only hand the studio renderer the theme when the agency/business actually
    // customised (non-null blob). Uncustomised files keep the existing hand-rolled
    // email byte-for-byte — the new render only reaches those who opted in by
    // designing a look. Big safety win: zero change for everyone who never touched it.
    studioTheme: rawTheme ? studioTheme : undefined,
    brandName: brand,
  };

  const agencyAddr = tx.agency?.quoteSenderEmail ?? null;
  const agencyVerified = !!tx.agency?.quoteSenderVerified;
  // The agent's chosen SENDING address (self-serve, Connections screen), falling
  // back to their login address when unset — so existing files are unchanged. The
  // self-managed branch below keys the whole from/reply-to decision on this.
  const actingEmail = (acting?.preferredSenderEmail ?? acting?.email) ?? null;

  // ── Outsourced: the client sees the agency (display name "{progressor} at
  // {Agency}"), but WE / the external progression company run the file.
  if (tx.serviceType === "outsourced") {
    const identity = clientFacingIdentity(tx.progressionBusiness);
    const prog = progressorSenderAddress(identity, tx.assignedUser?.email);
    // TSP-run / legacy files: the progressor IS internal staff, so the updates@/ellis@
    // fallback is correctly ours. Reply-To must MATCH the From address: when the agency
    // has a verified single sender we send FROM it, so replies have to route back TO it
    // (else a solicitor's reply lands in our platform inbox, not the agency's). Only when
    // there's no verified single sender does Reply-To fall to the progressor's own inbox.
    if (identity.isTsp) {
      const useAgencySender = !!(agencyAddr && agencyVerified);
      const from = useAgencySender ? agencyAddr! : prog;
      const replyTo = useAgencySender ? agencyAddr! : prog;
      // No assigned TSP progressor → the file isn't being progressed by a named
      // person yet, so don't speak as the agency's own agent (never pretend to be
      // whoever added the file). Brand neutrally as the agency. The channel stays
      // as From — it's still TSP's white-label address for this agency.
      const speakAs = tx.assignedUser ? display : (brand ?? "Sales Progressor");
      return { from: buildFrom(speakAs, from), replyTo, canReply: true, ...logo };
    }
    // External progression business: the full client-facing sender ladder
    // (docs/active/progression-sender-ladder/PLAN.md). The business's own
    // domain never faces clients; below the provisioned tiers, Reply-To is the
    // per-file capture alias (filed on the sale + forwarded to the progressor
    // by the sendgrid-inbound webhook) — never the progressor's login email.
    if (tx.agencyId) {
      const ladder = await resolveOutsourcedClientSender({
        transactionId,
        agencyId: tx.agencyId,
        progressionBusinessId: tx.progressionBusinessId ?? null,
        agencyQuoteSenderEmail: agencyAddr,
        agencyQuoteSenderVerified: agencyVerified,
        assignedUser: tx.assignedUser ?? null,
      });
      return {
        from: buildFrom(display, ladder.from),
        replyTo: ladder.replyTo,
        visibleEmail: ladder.visibleEmail,
        canReply: true,
        ...logo,
      };
    }
    return { from: buildFrom(display, SP_REPLY_TO), replyTo: SP_REPLY_TO, canReply: true, ...logo };
  }

  // ── Self-managed: the agent runs their own file, so the sender is THEIR own
  // identity — NEVER the agency's outsourced sender. quoteSenderEmail (e.g.
  // ellis@viavia.co.uk) is the address the agency gave us to progress on their
  // behalf; it has no place on a file they run themselves. When their own domain
  // is authenticated in SendGrid:
  //   personal  → their own login address           (e.g. danny@dannybaileyproperty.co.uk)
  //   automated → the generic mailbox on their domain (e.g. updates@dannybaileyproperty.co.uk)
  // Reply-to is always their own login address.
  return selfManagedSender(tx.agencyId, actingEmail, display, persona, logo, transactionId);
}

// Previews have no transaction and must never provision a reply-capture token.
export async function selfManagedSender(agencyId: string | null, actingEmail: string | null,
  display: string, persona: SenderPersona, logo: Partial<ResolvedSender>, transactionId?: string): Promise<ResolvedSender> {
  const actingDomain = actingEmail?.split("@")[1]?.toLowerCase();
  if (actingEmail && actingDomain) {
    const authed = await prisma.verifiedDomain.findFirst({
      where: { agencyId: agencyId ?? undefined, domain: actingDomain, status: "verified" },
      select: { id: true },
    });
    if (authed) {
      const from = persona === "personal" ? actingEmail : `updates@${actingDomain}`;
      return { from: buildFrom(display, from), replyTo: actingEmail, canReply: true, ...logo };
    }

    // ── Mailbox tier: no SendGrid-verified domain, but the agent's own login
    // address is a connected mailbox that can SEND (ImapConnection.sendEnabled —
    // e.g. an eXp UK agent whose domain can never be DNS-verified). Their real
    // address for BOTH personas: there is no updates@ mailbox on a domain we
    // don't control, and mail that is genuinely theirs is the whole point.
    // lib/email.ts routes the actual send through the mailbox's own SMTP server
    // when From matches it, falling back to our shared address on any failure.
    // Deliberately BELOW the verified-domain tier so agencies with SendGrid
    // authentication keep today's behaviour unchanged.
    const mailbox = await findSendMailboxForAddress(actingEmail);
    if (mailbox) {
      // Reply-capture: a connected-mailbox agent (e.g. eXp UK) sends as their own
      // address, but we can't reliably READ their inbox over IMAP — so a reply to
      // their own address wouldn't get filed. When reply-capture is configured,
      // point Reply-To at our capture webhook (which files the reply onto this
      // file) instead; otherwise keep their own address. See lib/email/reply-capture.ts.
      const capture = transactionId ? await resolveReplyCaptureAddress(transactionId) : null;
      return { from: buildFrom(display, actingEmail), replyTo: capture ?? actingEmail, canReply: true, ...logo };
    }
  }

  // ── Their domain isn't authenticated — everything sends from our shared
  // updates@thesalesprogressor.co.uk, reply-to their own login address so
  // replies reach them (noreply only if there's somehow no agent email on file).
  const replyTo = actingEmail ?? SP_NOREPLY;
  return {
    from: buildFrom(display, SP_REPLY_TO),
    replyTo,
    canReply: replyTo !== SP_NOREPLY,
    ...logo,
  };
}
