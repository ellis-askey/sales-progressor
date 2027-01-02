import { prisma } from "@/lib/prisma";
import { stepConfirmFileEmailsAllowed } from "@/lib/email/step-confirm-emails";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { getProviderLogoUrl } from "@/lib/supabase-storage";
import { bookingAudience, type BookingAudience } from "@/lib/services/booking-details";
import { getBookedSurveyorName, applySurveyBooking, type SurveyBookingChoice } from "@/lib/services/survey-booking";
import { preheader } from "@/lib/email/preheader";
import { extractPostcode } from "@/lib/services/property-intel";
import { sendEmail, isSuppressed } from "@/lib/email";
import { resolveFileBucketByTransaction } from "@/lib/email/bucket-toggles";
import { resolveSolicitorContactForAgency } from "@/lib/services/solicitor-cc";
import { sendAgentEmail } from "@/lib/email/agent-log";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { clientFacingIdentity, whatsappLink } from "@/lib/progression/identity";
import { resolveOutsourcedWhiteLabelSender } from "@/lib/progression/sender";
import { agencyLogoHeaderHtml } from "@/lib/email/logo-header";
import { resolveEmailTheme, tone, type EmailTheme } from "@/lib/email/brand-theme";
import { renderStudioEmail } from "@/lib/email/studio-render";
import type { StudioTheme } from "@/lib/email/email-theme-studio";
import type { LogoScale, LogoAlign } from "@/lib/image/logo";
import { getChainForTransactionV2 } from "@/lib/services/chains";
import { pushToContact, pushToTransaction, pushToUser } from "@/lib/services/push";
import { getMilestoneCopy, buildGreeting, PM6_DESKTOP_PURCHASER, PM6_DESKTOP_VENDOR, CONTRACT_SIGNED_IN_PERSON, type MilestoneEmailCopy, type RecipientEmailCopy } from "@/lib/portal-copy";
import {
  getOverridesForCode,
  applyOverridesToEmailCopy,
  normalizeMethod,
  normalizeTenure,
} from "@/lib/services/milestone-copy-overrides";
import {
  resolveCompletionPackContent,
  type CompletionPackContent,
} from "@/lib/agency-email/templates";
import { RETIRED_ENQUIRY_CODES } from "@/lib/milestone-prerequisites";
// Every milestone email is rendered from the single live copy store
// (lib/portal-copy.ts → getMilestoneCopy), with per-scenario overrides layered
// on by the Command Centre. ConfirmerRoute / HandoffDirection type the
// bilateral hand-off plumbing below (who acted, which direction) — used for
// digest routing and first-actor suppression on paired milestones.
import { type ConfirmerRoute, type HandoffDirection } from "@/lib/email-assembler";
import { BILATERAL_PAIR_OF, HANDOFF_DEFAULT_ACTOR, computeBilateralSuppressedRecipient } from "@/lib/email-skeletons/journey-order";
import { enqueueEmail } from "@/lib/email/outboundQueue";
import type { MilestoneDigestPayload } from "@/lib/email/milestone-digest";
import {
  EXCHANGE_COMPLETION_CODES,
  AUTO_COUNTERPART_OF,
  isExchangeCompletionStale,
  decideCompletionPackTiming,
} from "@/lib/services/exchange-completion-rules";
import { extractFirstName, greetingFirstName } from "@/lib/contacts/displayName";
import { rollToWorkingDay, rollPastHolidayOrClosure } from "@/lib/emails/working-hours";
import { completeMilestone } from "@/lib/services/milestones";
import { applyMilestoneTransition, type MilestoneAuthorityState } from "@/lib/services/milestone-transition";
import { decisionsActive } from "@/lib/mcp/repo/evidence-decisions";
import { notifyPortalMilestoneConfirmed, notifyOutsourcedMilestoneConfirmed } from "@/lib/services/notifications";
import { maybeSendBookingDiaryEmail } from "@/lib/services/booking-reminders";
import { maybeFireFirstExchangeEmail } from "@/lib/services/retention";
import { trackServerEvent } from "@/lib/analytics/posthog-server";
import { ANALYTICS_EVENTS } from "@/lib/analytics/events";
import { PORTAL_AGENT_ONLY_CODES } from "@/lib/chase/portal-agent-only-codes";
import { getNotificationPrefsForUsers } from "@/lib/agent/notification-prefs";
import { forRound, vendorOnly, milestoneScopeWhere, type MilestoneScope } from "@/lib/services/milestone-scope";

// ─── Phase 1 commit 5 — portal privacy scoping helpers ───────────────────────
//
// Contact-roleType drives the portal's effective round:
//   - Purchaser contact: their own buyerRoundId. If !== tx.activeBuyerRoundId,
//     the token is treated as DEAD (belt-and-braces, regardless of token
//     null/rotate state). Returns from getPortalData as { deadRound: true }
//     so the portal layout can render a friendly notice instead of 404.
//   - Vendor contact: file-level. Their effective milestone scope is
//     vendor file-level VMs + the ACTIVE round's PMs (the vendor sees the
//     CURRENT buyer's progress alongside their own).
//
// The forRound helper handles the cross-side prereq read; here we use it
// to pick the correct round's PM partition based on the caller's role.

type PortalRoundContext = {
  // Effective round id for THIS portal session — purchaser's own round, or
  // the file's active round for vendor.
  roundIdForMilestones: string | null;
  // True only for purchaser contacts whose buyerRoundId !== activeBuyerRoundId.
  // Belt-and-braces dead-token guard: even if the token was somehow not
  // rotated, the round mismatch makes it inert.
  deadRound: boolean;
};

// Page-side convenience: given the layout's contact + tx, return the scope
// for the CALLER'S OWN side (purchaser PM view = own round; vendor VM view
// = file-level) and the OTHER side (purchaser viewing vendor = file-level;
// vendor viewing purchaser = active round's PMs). Pages use these to drive
// getPortalMilestones; the scoping for each call falls out of one rule:
// purchaser sees only their own round; vendor sees the file + the active
// round's PMs.
export function portalOwnSideScope(
  contact: { roleType: string; buyerRoundId: string | null },
  tx: { id: string; activeBuyerRoundId: string | null },
): MilestoneScope {
  if (contact.roleType === "purchaser") {
    return forRound(contact.buyerRoundId, tx.id);
  }
  return vendorOnly();
}

export function portalOtherSideScope(
  contact: { roleType: string; buyerRoundId: string | null },
  tx: { id: string; activeBuyerRoundId: string | null },
): MilestoneScope {
  if (contact.roleType === "purchaser") {
    // Purchaser viewing the vendor's side — file-level VMs only.
    return vendorOnly();
  }
  // Vendor viewing the purchaser side — the ACTIVE round's PMs (mirror of
  // the current buyer's progress, not an archived round's).
  return forRound(tx.activeBuyerRoundId, tx.id);
}

function resolvePortalRoundContext(
  contact: { roleType: string; buyerRoundId: string | null },
  tx: { activeBuyerRoundId: string | null },
): PortalRoundContext {
  if (contact.roleType === "purchaser") {
    // Purchaser: their own round. If it doesn't match the file's active
    // round, the token is dead.
    if (contact.buyerRoundId == null) {
      // Edge: pre-Phase-0 backfill purchaser without a stamped round.
      // Treat as the file's active round (degraded, but the file's
      // round-1 backfill catches this).
      return { roundIdForMilestones: tx.activeBuyerRoundId, deadRound: false };
    }
    if (contact.buyerRoundId !== tx.activeBuyerRoundId) {
      return { roundIdForMilestones: contact.buyerRoundId, deadRound: true };
    }
    return { roundIdForMilestones: contact.buyerRoundId, deadRound: false };
  }
  // Vendor (or any non-purchaser surface): file-level + active round PM mirror.
  return { roundIdForMilestones: tx.activeBuyerRoundId, deadRound: false };
}

// Who confirmed a completed step — drives the updates-feed actor treatment
// (photo / branded art) on the portal steps list (founder, 2026-11-10). Null =
// no attribution on the row (migrated / backfilled / system-reconciled), so
// callers keep the plain green tick. contactId is set when a CLIENT confirmed,
// letting the page render "You" for the viewer's own confirms.
export type PortalMilestoneConfirmer = {
  name: string;
  image: string | null;
  role: "buyer" | "seller" | "agent" | "progressor" | "solicitor" | "broker";
  contactId: string | null;
};

export type PortalMilestone = {
  id: string;
  code: string;
  name: string;
  side: string;
  orderIndex: number;
  blocksExchange: boolean;
  weight: number;
  isComplete: boolean;
  isNotRequired: boolean;
  isAvailable: boolean;
  eventDate: Date | null;
  completedAt: Date | null;
  // Critique #23: an expected date for a step still in progress (e.g. "searches
  // due back"), set by the solicitor or agent. Shown to clients as reassurance.
  expectedDate: Date | null;
  confirmedByPortal: boolean;
  eventDateRequired: boolean;
  confirmer: PortalMilestoneConfirmer | null;
};

// Send a client email, returning whether it ACTUALLY went out (audit P1-5).
// Before this, synchronous client sends used `sendEmail(...).catch(() => {})` and
// then recorded a "sent" comms row unconditionally, so a SendGrid rejection (or a
// malformed address) was shown in the activity feed / "last contacted" as a
// successful send. This helper awaits the send and, on failure, logs to the
// console (observable via Vercel logs / Sentry) and returns false — callers MUST
// only write the logAutomatedEmail / sideLog record when this returns true.
// Exported for regression testing of the send-truthfulness guarantee.
export async function trySendClientEmail(
  args: Parameters<typeof sendEmail>[0],
  ctx?: { transactionId?: string; subject?: string },
): Promise<boolean> {
  try {
    // Client-facing emails are file-driven: resolve their audience bucket from
    // the transaction so the platform kill switch (free_agency / tsp_outsourced /
    // external_progression) applies. A suppressed send returns false, so the
    // caller never records it as delivered.
    const audienceBucket = ctx?.transactionId ? await resolveFileBucketByTransaction(ctx.transactionId) : undefined;
    const r = await sendEmail({ ...args, audienceBucket });
    if (isSuppressed(r)) return false;
    return true;
  } catch (err) {
    console.error(
      `[portal] client email send failed` +
        (ctx?.transactionId ? ` tx=${ctx.transactionId}` : "") +
        (ctx?.subject ? ` subject="${ctx.subject}"` : ""),
      err,
    );
    return false;
  }
}

export async function logAutomatedEmail(
  transactionId: string,
  contactIds: string[],
  subject: string,
  bodyPlain: string,
  // The exact rendered HTML + From we handed to SendGrid, captured so "view
  // email" shows this automated send true-to-inbox instead of reconstructing
  // it from the plain text through today's brand. Optional + forward-only:
  // callers that have the rendered body pass it; older rows stay reconstructed.
  // Where a row covers several contacts, pass the representative body (same
  // contact whose subject/text is logged).
  sentHtml?: string | null,
  fromEmail?: string | null,
): Promise<string | null> {
  const stripped = bodyPlain
    .split("\n")
    .filter((line) => !line.includes("/portal/"))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Phase-2 PR 3 (OutboundMessage write-path gap fix): stamp buyerRoundId
  // at create. Pre-PR-3 this write site was the known gap on the audit —
  // every other OutboundMessage create stamps via decideBuyerSideStamp /
  // contact.buyerRoundId, but logAutomatedEmail was committing rows with
  // buyerRoundId NULL, leaving downstream read-path filters unable to
  // discriminate active-round automated emails from fall-through ones.
  //
  // Same attribution rule the queue drain mirror uses (PR 1.5): if ALL
  // contactIds resolve to purchaser-role Contacts on the same
  // buyerRoundId, stamp the OutboundMessage with that buyerRoundId. Any
  // mixed set (or vendor / solicitor / broker contacts) → file-level NULL.
  let stampRoundId: string | null = null;
  // Representative recipient (the contact whose subject/text/html is logged —
  // contactIds[0]) so "view email" shows a real "To". Stored alongside the HTML
  // for the same true-to-inbox reason; null if the contact can't be resolved.
  let recipientEmail: string | null = null;
  let recipientName: string | null = null;
  if (contactIds.length > 0) {
    const contacts = await prisma.contact.findMany({
      where: { id: { in: contactIds } },
      select: { id: true, roleType: true, buyerRoundId: true, email: true, name: true },
    });
    if (
      contacts.length === contactIds.length &&
      contacts.every((c) => c.roleType === "purchaser") &&
      contacts.every((c) => c.buyerRoundId !== null) &&
      new Set(contacts.map((c) => c.buyerRoundId)).size === 1
    ) {
      stampRoundId = contacts[0].buyerRoundId;
    }
    const rep = contacts.find((c) => c.id === contactIds[0]) ?? contacts[0];
    recipientEmail = rep?.email ?? null;
    recipientName = rep?.name ?? null;
  }

  const created = await prisma.outboundMessage.create({
    data: {
      transactionId,
      type: "outbound",
      method: "email",
      isAutomated: true,
      contactIds,
      content: `Subject: ${subject}\n\n${stripped}`,
      subject,
      sentEmailHtml: sentHtml ?? null,
      sentFromEmail: fromEmail ?? null,
      recipientEmail,
      recipientName,
      createdById: null,
      buyerRoundId: stampRoundId,
    },
    select: { id: true },
  });
  return created.id;
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 0; i < attempts; i++) {
    try {
      if (i > 0) await prisma.$connect();
      return await fn();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const isConnErr = msg.includes("Can't reach database") || msg.includes("Connection refused") || msg.includes("ECONNREFUSED") || msg.includes("ConnectionReset") || msg.includes("forcibly closed") || msg.includes("10054");
      if (!isConnErr || i === attempts - 1) throw err;
      await new Promise((r) => setTimeout(r, 500 * (i + 1)));
    }
  }
  throw new Error("unreachable");
}

// Phase 1 commit 5 — dead-round marker. The portal layout (app/portal/[token]/page.tsx)
// branches on this to render a friendly "this link is no longer active" notice
// instead of treating it as a 404, so an old buyer's bookmarked link explains
// itself rather than disappearing.
export type PortalDataResult =
  | { kind: "ok"; data: NonNullable<Awaited<ReturnType<typeof getPortalDataInner>>> }
  | { kind: "deadRound"; contactName: string; agencyName: string; address: string }
  | null;

async function getPortalDataInner(token: string) {
  // portalEligible gate: a helper who wasn't given portal access is denied even
  // with a token (findFirst, since the where is no longer a single unique key).
  const contact = await prisma.contact.findFirst({
    where: { portalToken: token, portalEligible: true },
    select: {
      id: true,
      name: true,
      roleType: true,
      buyerRoundId: true,
      propertyTransactionId: true,
      // Drives the "new since your last visit" markers on the timeline. Read
      // before the layout's fire-and-forget visit-stamp updates it (5-min
      // debounced), so it reflects the PREVIOUS visit in practice.
      lastVisitedPortalAt: true,
      // First-visit welcome sheet gate — null until the client dismisses it.
      welcomeSeenAt: true,
      // Client-chosen overview card order + hidden set ("Customize overview").
      overviewLayout: true,
      // Client-chosen appearance + accessibility settings (Batch 4).
      portalSettings: true,
    },
  });
  if (!contact) return null;

  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: contact.propertyTransactionId },
    select: {
      id: true,
      propertyAddress: true,
      status: true,
      purchasePrice: true,
      clientDepositGBP: true,
      clientMortgageGBP: true,
      clientFirstTimeBuyer: true,
      clientAdditionalProperty: true,
      clientCompletionFundsSent: true,
      clientOtherFundsSentGBP: true,
      tenure: true,
      purchaseType: true,
      exchangedAt: true,
      expectedExchangeDate: true,
      twelveWeekTarget: true,
      completionDate: true,
      createdAt: true,
      overridePredictedDate: true,
      activeBuyerRoundId: true,
      photoStoragePath: true,
      photoUploadedAt: true,
      bookedSurveyorName: true,
      portalKeyDatesOverrideVendor: true,
      portalKeyDatesOverridePurchaser: true,
      agency: {
        select: {
          name: true,
          showPortalKeyDates: true,
          showPortalCosts: true,
          showPortalProgressPercent: true,
          showPortalWelcomeSheet: true,
          aiExplainEmailEnabled: true,
        },
      },
      // Portal display resolves off the RESPONSIBLE party (same rule as email
      // wording, chase prefs and sender): a sale run by an external progression
      // business shows that business's portal defaults; a self-progressed / TSP
      // sale shows the agency's. Keyed by progressionBusinessId below.
      progressionBusinessId: true,
      progressionBusiness: {
        select: {
          showPortalKeyDates: true,
          showPortalCosts: true,
          showPortalProgressPercent: true,
          showPortalWelcomeSheet: true,
          aiExplainEmailEnabled: true,
        },
      },
    },
  });
  if (!tx) return null;

  // "What the client sees" display settings. Agency-wide defaults, with a
  // per-file, PER-SIDE override for key dates (null = follow the agency default).
  // Resolved against THIS viewing contact's side. All fall back to true.
  const viewerSide = contact.roleType === "vendor" ? "vendor" : "purchaser";
  const keyDatesOverride = viewerSide === "vendor"
    ? tx.portalKeyDatesOverrideVendor
    : tx.portalKeyDatesOverridePurchaser;
  // A sale run by an external progression business shows that business's portal
  // defaults; a self-progressed / TSP sale shows the agency's. The per-side
  // key-dates override (set per sale) still wins first.
  const displayOwner = tx.progressionBusinessId ? tx.progressionBusiness : tx.agency;
  const portalDisplay = {
    keyDates: keyDatesOverride ?? displayOwner?.showPortalKeyDates ?? true,
    costs: displayOwner?.showPortalCosts ?? true,
    progressPercent: displayOwner?.showPortalProgressPercent ?? true,
    welcomeSheet: displayOwner?.showPortalWelcomeSheet ?? true,
    aiExplainEmail: displayOwner?.aiExplainEmailEnabled ?? true,
  };

  const postcode = extractPostcode(tx.propertyAddress);

  // Sign a fresh URL for the hero photo if one is set. Signed URLs expire
  // after an hour; we mint on read so the page always ships a fresh one.
  let photoUrl: string | null = null;
  if (tx.photoStoragePath) {
    try {
      const { getSignedUrl } = await import("@/lib/supabase-storage");
      photoUrl = await getSignedUrl(tx.photoStoragePath, 3600);
    } catch (err) {
      console.warn("[portal] failed to sign property-photo URL", err);
    }
  }

  return {
    contact,
    transaction: {
      id: tx.id,
      propertyAddress: tx.propertyAddress,
      status: tx.status,
      purchasePrice: tx.purchasePrice,
      clientDepositGBP: tx.clientDepositGBP,
      clientMortgageGBP: tx.clientMortgageGBP,
      clientFirstTimeBuyer: tx.clientFirstTimeBuyer,
      clientAdditionalProperty: tx.clientAdditionalProperty,
      clientCompletionFundsSent: tx.clientCompletionFundsSent,
      clientOtherFundsSentGBP: tx.clientOtherFundsSentGBP,
      tenure: tx.tenure,
      purchaseType: tx.purchaseType,
      exchangedAt: tx.exchangedAt,
      expectedExchangeDate: tx.expectedExchangeDate,
      twelveWeekTarget: tx.twelveWeekTarget,
      completionDate: tx.completionDate,
      agencyName: tx.agency?.name ?? "",
      postcode,
      createdAt: tx.createdAt,
      overridePredictedDate: tx.overridePredictedDate,
      activeBuyerRoundId: tx.activeBuyerRoundId,
      bookedSurveyorName: tx.bookedSurveyorName,
      photoUrl,
      portalDisplay,
    },
  };
}

export async function getPortalData(token: string): Promise<PortalDataResult> {
  return withRetry(async () => {
    const inner = await getPortalDataInner(token);
    if (!inner) return null;
    const roundCtx = resolvePortalRoundContext(inner.contact, inner.transaction);
    if (roundCtx.deadRound) {
      // Phase 1 commit 5 belt-and-braces — surface as deadRound EVEN if the
      // token wasn't rotated. Either condition is sufficient to inhibit the
      // portal; both is the production case post-relist.
      return {
        kind: "deadRound" as const,
        contactName: inner.contact.name,
        agencyName: inner.transaction.agencyName,
        address: inner.transaction.propertyAddress,
      };
    }
    return { kind: "ok" as const, data: inner };
  });
}

// ── "Your team" card (audit #16) ────────────────────────────────────────────
// The people looking after this file, for the portal overview:
//   - The person managing it: the assigned progressor on an outsourced file,
//     or the agency's own agent on a self-managed one. Name, photo, and the
//     email that file actually sends from (verified-domain address, or the
//     fallback for agencies without one) so "Email" reaches the right inbox.
//   - The solicitor firm on the viewer's own side (name only; no contact
//     details, per the deliberate decision not to route clients straight to
//     the solicitor).
// WhatsApp is currently the single progressor line (+447508862929, same number
// the intro email uses), so it only surfaces on outsourced files; when
// per-user WhatsApp numbers land this reads from the managing user instead.
export type PortalTeam = {
  managing: {
    // email: the person's own inbox on self-managed (agency sender fallback);
    // the white-label sender on outsourced. Null when unset (button hidden).
    name: string;
    image: string | null;
    email: string | null;
    roleLabel: string;
    whatsappUrl: string | null;
  } | null;
  // The Client Manager as a second team entry — present only on a self-managed
  // file where a DIFFERENT in-house progressor is assigned (in-house
  // progression, founder 2026-11-10): the progressor is `managing` ("Your
  // progressor", day-to-day), and the CM stays on the card as "Your agent".
  // Null everywhere else, so the card renders exactly as before.
  oversight: {
    name: string;
    image: string | null;
    email: string | null;
    roleLabel: string;
  } | null;
  solicitorFirmName: string | null;
  // Pre-built mailto for the client to email their own-side conveyancer: To =
  // the solicitor contact's email, CC = the agency's assigned address (falling
  // back to ellis@thesalesprogressor.co.uk), subject = "Purchase/Sale of
  // {address} - {client name(s)}". Null when no solicitor email is on file, so
  // the card shows the firm name only. (Founder, 2026-08-16.)
  solicitorMailto: string | null;
  // The mortgage broker, shown only once the business is CONFIRMED (2026-08-21):
  // for an agent's broker, when purchaserBrokerReferral is ticked on the file;
  // for the TSP broker, when a mortgage_broker QuoteRequest is marked "won" in
  // the Command Centre. Null otherwise (incl. all vendor-side views).
  broker: { firmName: string; contactName: string | null; logoUrl: string | null } | null;
  // The client's OWN mortgage broker, when they've named one (shown only when no
  // in-house/TSP broker resolved above). Separate from `broker`.
  ownBroker: { name: string; contactName: string | null; contact: string | null } | null;
  // True when we should offer the "add your broker" card: a mortgage buyer, or a
  // seller buying onward, with no broker resolved and none of their own yet.
  brokerAdd: boolean;
  // The client's neighbouring chain agent (phase 3) — drives the buyer's
  // "add your selling agent" row on the card.
  chainAgent: PortalChainAgent;
  // "Purchase|Sale of {address}" — subject for the client emailing their team.
  emailSubject: string;
};

// ── The client's neighbouring chain agent (audit #16, phase 3) ──────────────
// The agent on the other side of the client's own move:
//   - Seller (vendor) is buying onward → the agent selling the place they're
//     BUYING = the chain link ABOVE them (position - 1).
//   - Buyer (purchaser) is selling their current home → the agent selling
//     THAT = the chain link BELOW them (position + 1).
// Pre-filled from whatever the managing agent already entered as a stub. Once
// that agent has actually joined (link.transactionId set) it's read-only.
export type PortalChainAgent = {
  label: string;                 // client-facing label for this neighbour
  direction: "above" | "below";
  present: boolean;              // is there a neighbour link at all?
  // Is this neighbour relevant at all? A pure cash buyer (cash_buyer) has no
  // related sale, so no selling agent — the row is hidden. Sellers buying onward
  // and cash-from-proceeds buyers (who ARE selling) keep it.
  applicable: boolean;
  editable: boolean;             // convenience: editState === "editable"
  // Editability lifecycle (2026-08-17): a stub is editable until we send the
  // agent an invite; while that invite is live it's read-only ("invited");
  // once it expires / declines / bounces it's editable again; once the agent
  // joins it's read-only ("claimed"). Same rule for buyers and sellers.
  editState: "editable" | "invited" | "claimed";
  // "Email us to correct" mailto for the read-only states (invited / claimed).
  correctionMailto: string | null;
  linkId: string | null;
  agentName: string | null;
  agencyName: string | null;
  agentEmail: string | null;
  agentPhone: string | null;
  propertyAddress: string | null;
  canManage: boolean;            // is there a managing user to attribute writes to?
};

export async function getPortalChainAgent(
  transactionId: string,
  side: "vendor" | "purchaser",
): Promise<PortalChainAgent> {
  const direction: "above" | "below" = side === "vendor" ? "above" : "below";
  const label = side === "vendor" ? "Your onward-purchase agent" : "Your selling agent";

  // A managing user is required to attribute any chain write (createdByUserId).
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { serviceType: true, agencyId: true, progressionBusinessId: true, assignedUserId: true, agentUserId: true, assignedUser: { select: { email: true } }, agentUser: { select: { email: true } }, purchaseType: true, propertyAddress: true },
  });
  // Day-to-day rule (founder, 2026-11-10): the assigned progressor when set —
  // including an in-house progressor on a self-managed file — else the agent.
  const managingUserId = tx ? (tx.assignedUserId ?? tx.agentUserId) : null;
  // A pure cash buyer has no related sale, so their "selling agent" is n/a.
  const applicable = !(side === "purchaser" && tx?.purchaseType === "cash_buyer");

  const base: PortalChainAgent = {
    label, direction, present: false, applicable, editable: true, editState: "editable", correctionMailto: null,
    linkId: null, agentName: null, agencyName: null, agentEmail: null, agentPhone: null,
    propertyAddress: null, canManage: !!managingUserId,
  };

  const chain = await getChainForTransactionV2(transactionId).catch(() => null);
  if (!chain) return base; // no chain yet — adding one is allowed (creates it)

  const own = chain.links.find((l) => l.transactionId === transactionId);
  if (!own) return base;
  const targetPos = direction === "above" ? own.position - 1 : own.position + 1;
  const neighbour = chain.links.find((l) => l.position === targetPos);
  if (!neighbour) return base; // no neighbour link yet — client can add one

  const claimed = neighbour.transactionId !== null;
  let editState: "editable" | "invited" | "claimed";
  if (claimed) {
    editState = "claimed";
  } else {
    const link = await prisma.chainLink.findUnique({
      where: { id: neighbour.id },
      select: { inviteStatus: true, inviteTokenExpiresAt: true },
    });
    const invitePending = link?.inviteStatus === "SENT" && link.inviteTokenExpiresAt != null && link.inviteTokenExpiresAt > new Date();
    editState = invitePending ? "invited" : "editable";
  }
  let correctionMailto: string | null = null;
  if (editState !== "editable") {
    // Correction request goes to whoever manages the file — the assigned progressor
    // on a 2+-progressor agency, the agency's own address otherwise.
    const chainOutsourced = tx?.serviceType !== "self_managed";
    const managingEmail = await resolveManagingEmail({
      isOutsourced: !!chainOutsourced,
      agencyId: tx?.agencyId ?? null,
      progressionBusinessId: tx?.progressionBusinessId ?? null,
      // Self-managed: the assigned (in-house) progressor's inbox first, else the agent's.
      personEmail: chainOutsourced ? tx?.assignedUser?.email : (tx?.assignedUser?.email ?? tx?.agentUser?.email),
    });
    // Addressed to whoever manages the file (assigned progressor / agency verified
    // sender). No clean address resolves → no correction link, rather than surfacing
    // our platform updates@ address or an unverified raw business email to a client.
    if (managingEmail) {
      const dealWord = side === "vendor" ? "onward-purchase" : "selling";
      const subject = `Correction to my ${dealWord} agent details${tx?.propertyAddress ? ` - ${tx.propertyAddress}` : ""}`;
      correctionMailto = `mailto:${managingEmail}?subject=${encodeURIComponent(subject)}`;
    }
  }
  return {
    ...base,
    present: true,
    editable: editState === "editable",
    editState,
    correctionMailto,
    linkId: neighbour.id,
    agentName:   claimed ? (neighbour.claimedBy?.name ?? null)    : neighbour.stubAgentName,
    agencyName:  claimed ? (neighbour.claimedBy?.firmName ?? null) : neighbour.stubAgencyName,
    // A joined agent's contact details aren't exposed here (they're on the
    // platform now); only unclaimed stub details are shown back to the client.
    agentEmail:  claimed ? null : neighbour.stubAgentEmail,
    agentPhone:  claimed ? null : neighbour.stubAgentPhone,
    propertyAddress: claimed ? (neighbour.transaction?.propertyAddress ?? null) : neighbour.stubPropertyAddress,
  };
}

/**
 * The client-facing contact email for whoever manages a file — resolved through the
 * SAME per-(company, agency) white-label logic the outbound emails use
 * (resolveOutsourcedWhiteLabelSender), so the portal contact and the email Reply-To
 * always match. On an outsourced file: the progression company's verified sender for
 * THIS agency (per-link, or the agency's own sender when the agency has a single
 * progressor, or the company's own domain sender), else the assigned progressor's own
 * inbox — never our platform updates@. Self-managed stays the agency's own address.
 * Self-sufficient (queries the agency/business it needs) so callers pass only ids.
 */
async function resolveManagingEmail(opts: {
  isOutsourced: boolean;
  agencyId: string | null;
  progressionBusinessId: string | null;
  personEmail: string | null | undefined;
}): Promise<string | null> {
  const { isOutsourced, agencyId, progressionBusinessId, personEmail } = opts;
  if (!agencyId) return null;
  const agency = await prisma.agency.findUnique({
    where: { id: agencyId },
    select: { quoteSenderEmail: true, quoteSenderVerified: true },
  });
  // Self-managed: the person's OWN inbox first (clients should reach the agent
  // at their real address, not the agency's sending address — founder,
  // 2026-11-10), falling back to the agency's verified sender when the person
  // has no email on file.
  if (!isOutsourced) return personEmail?.trim() || agency?.quoteSenderEmail?.trim() || null;
  const business = progressionBusinessId
    ? await prisma.progressionBusiness.findUnique({
        where: { id: progressionBusinessId },
        select: { senderEmail: true, senderVerified: true, isTsp: true },
      })
    : null;
  // TSP-run files: the agency's own address (internal staff run it; our updates@ is ours).
  if (business?.isTsp) return agency?.quoteSenderEmail?.trim() || personEmail?.trim() || null;
  const whiteLabel = await resolveOutsourcedWhiteLabelSender({
    agencyId,
    progressionBusinessId,
    agencyQuoteSenderEmail: agency?.quoteSenderEmail ?? null,
    agencyQuoteSenderVerified: !!agency?.quoteSenderVerified,
    business: business ?? null,
  });
  // The white-label sender, else the assigned progressor's own inbox. Never updates@.
  return whiteLabel ?? personEmail?.trim() ?? null;
}

export async function getPortalTeam(
  transactionId: string,
  side: "vendor" | "purchaser",
): Promise<PortalTeam> {
  return withRetry(async () => {
    const tx = await prisma.propertyTransaction.findUnique({
      where: { id: transactionId },
      select: {
        serviceType: true,
        propertyAddress: true,
        assignedUser: { select: { id: true, name: true, email: true, image: true, role: true } },
        agentUser:    { select: { id: true, name: true, email: true, image: true, role: true } },
        vendorSolicitorFirm:    { select: { name: true } },
        purchaserSolicitorFirm: { select: { name: true } },
        vendorSolicitorContact:    { select: { id: true, email: true, secondaryEmail: true } },
        purchaserSolicitorContact: { select: { id: true, email: true, secondaryEmail: true } },
        agency: { select: { quoteSenderEmail: true } },
        agencyId: true,
        progressionBusinessId: true,
        progressionBusiness: { select: { name: true, contactWhatsapp: true, senderEmail: true, senderDomain: true, senderVerified: true, isTsp: true } },
        // buyerRoundId selected so the mailto-subject names can be filtered to the
        // active round below — otherwise a relisted file leaks the previous
        // buyer's name into the conveyancer email subject.
        contacts: { where: { roleType: side }, select: { name: true, roleType: true, buyerRoundId: true } },
        activeBuyerRoundId: true,
        purchaseType: true,
        purchaserBrokerReferral: true,
        brokerFirm: { select: { name: true } },
        brokerContact: { select: { name: true } },
      },
    });
    if (!tx) {
      return {
        managing: null,
        oversight: null,
        solicitorFirmName: null,
        solicitorMailto: null,
        broker: null,
        ownBroker: null,
        brokerAdd: false,
        chainAgent: {
          label: side === "vendor" ? "Your onward-purchase agent" : "Your selling agent",
          direction: side === "vendor" ? "above" : "below",
          present: false, applicable: true, editable: false, editState: "editable", correctionMailto: null, linkId: null,
          agentName: null, agencyName: null, agentEmail: null, agentPhone: null,
          propertyAddress: null, canManage: false,
        },
        emailSubject: "",
      };
    }

    const isOutsourced = tx.serviceType !== "self_managed";
    // Who looks after the file day-to-day (founder rule, 2026-11-10): the
    // assigned progressor when one is set — including an in-house progressor on
    // a self-managed file — else the agent who owns the file.
    const person = isOutsourced ? tx.assignedUser : (tx.assignedUser ?? tx.agentUser);
    // In-house progression: a self-managed file with a DISTINCT progressor keeps
    // the CM on the card too, as a second entry ("Your agent").
    const cm = !isOutsourced && tx.assignedUser && tx.agentUser && tx.assignedUser.id !== tx.agentUser.id
      ? tx.agentUser
      : null;

    // The email shown to the client for "their progressor" — the per-(company, agency)
    // white-label sender (see resolveManagingEmail → resolveOutsourcedWhiteLabelSender),
    // else the person's own inbox. Never our platform updates@: null hides
    // the Email button rather than leaking it.
    const managingEmail = await resolveManagingEmail({ isOutsourced, agencyId: tx.agencyId, progressionBusinessId: tx.progressionBusinessId, personEmail: person?.email });

    let managing: PortalTeam["managing"] = null;
    if (person) {
      // WhatsApp resolves from the responsible progression business (null = TSP,
      // giving the same +447508862929 link as before). An external business with
      // no number set shows no WhatsApp button rather than leaking TSP's line.
      const identity = clientFacingIdentity(tx.progressionBusiness);
      managing = {
        name: person.name ?? "Your progressor",
        image: person.image ?? null,
        email: managingEmail,
        // Self-managed: the day-to-day person is "Your progressor" only when a
        // distinct in-house progressor is assigned; otherwise the agent reads
        // "Your agent" exactly as before.
        roleLabel: isOutsourced || cm ? "Your progressor" : "Your agent",
        whatsappUrl: isOutsourced ? whatsappLink(identity.contactWhatsapp) : null,
      };
    }

    let oversight: PortalTeam["oversight"] = null;
    if (cm) {
      const cmEmail = await resolveManagingEmail({ isOutsourced: false, agencyId: tx.agencyId, progressionBusinessId: tx.progressionBusinessId, personEmail: cm.email });
      oversight = {
        name: cm.name ?? "Your agent",
        image: cm.image ?? null,
        email: cmEmail,
        roleLabel: "Your agent",
      };
    }

    const solicitorFirmName =
      side === "vendor"
        ? tx.vendorSolicitorFirm?.name ?? null
        : tx.purchaserSolicitorFirm?.name ?? null;

    // Email-your-conveyancer mailto. Only built when the solicitor's email is on
    // file; otherwise the card shows the firm name alone.
    const solicitorContact = side === "vendor" ? tx.vendorSolicitorContact : tx.purchaserSolicitorContact;
    const effSol = await resolveSolicitorContactForAgency(solicitorContact, tx.agencyId);
    const solicitorEmail = effSol?.email?.trim() || solicitorContact?.email?.trim() || null;
    let solicitorMailto: string | null = null;
    if (solicitorEmail) {
      // CC whoever manages the file so solicitor replies reach them — the assigned
      // progressor (2+-progressor agency) or the agency's verified sender — plus the
      // solicitor's assistant when on file. No clean managing address → no agency CC,
      // rather than surfacing our platform updates@ or an unverified raw business email.
      const assistant = effSol?.secondaryEmail ?? null;
      const ccList = [managingEmail, assistant].filter((e): e is string => !!e);
      const dealWord = side === "purchaser" ? "Purchase" : "Sale";
      const names = tx.contacts
        .filter((c) => isActiveRoundContact(c, tx.activeBuyerRoundId))
        .map((c) => c.name.trim())
        .filter(Boolean)
        .join(" & ");
      const subject = `${dealWord} of ${tx.propertyAddress}${names ? ` - ${names}` : ""}`;
      const ccParam = ccList.length ? `cc=${encodeURIComponent(ccList.join(","))}&` : "";
      solicitorMailto = `mailto:${solicitorEmail}?${ccParam}subject=${encodeURIComponent(subject)}`;
    }

    // Confirmed mortgage broker (purchaser side only). Two confirmation paths:
    // the agent's own broker once the referral is ticked on the file; the TSP
    // broker once a mortgage_broker QuoteRequest is marked "won".
    let broker: PortalTeam["broker"] = null;
    if (side === "purchaser") {
      if (tx.purchaserBrokerReferral && tx.brokerFirm) {
        broker = { firmName: tx.brokerFirm.name, contactName: tx.brokerContact?.name ?? null, logoUrl: null };
      } else {
        const won = await prisma.quoteRequest.findFirst({
          where: { transactionId, kind: "mortgage_broker", status: "won" },
          select: { provider: { select: { name: true, logoPath: true } } },
        });
        if (won?.provider) broker = { firmName: won.provider.name, contactName: null, logoUrl: getProviderLogoUrl(won.provider.logoPath) };
      }
    }

    // The client's own broker + whether to offer the add-card. Only when NO
    // in-house/TSP broker resolved above: mortgage buyers, and sellers buying
    // onward (their onward broker). Reads the side's move-info row.
    const moveInfo = await prisma.clientMoveInfo.findUnique({
      where: { transactionId_side: { transactionId, side } },
      select: { ownBrokerName: true, ownBrokerContactName: true, ownBrokerContact: true, buyingOnward: true },
    });
    let ownBroker: PortalTeam["ownBroker"] = null;
    if (moveInfo?.ownBrokerName) {
      ownBroker = { name: moveInfo.ownBrokerName, contactName: moveInfo.ownBrokerContactName, contact: moveInfo.ownBrokerContact };
    }
    const brokerRelevant =
      (side === "purchaser" && tx.purchaseType === "mortgage") ||
      (side === "vendor" && moveInfo?.buyingOnward === true);
    const brokerAdd = brokerRelevant && !broker && !ownBroker;

    const chainAgent = await getPortalChainAgent(transactionId, side);

    // Shared subject for the client emailing their team about this file.
    const emailSubject = `${side === "purchaser" ? "Purchase" : "Sale"} of ${tx.propertyAddress}`;

    return { managing, oversight, solicitorFirmName, solicitorMailto, broker, ownBroker, brokerAdd, chainAgent, emailSubject };
  });
}

// ── "Save contact" vCard data (2026-08-17) ──────────────────────────────────
// Backs the download-to-phone buttons on the "Your team" card: the person
// managing the file and the client's own-side conveyancer, in vCard shape.
// Token-scoped (the client's own file); the route turns these into .vcf.
export type PortalVCard = { fn: string; org: string | null; email: string | null; tel: string | null };

export async function getPortalVCardData(
  token: string,
): Promise<{ progressor: PortalVCard | null; solicitor: PortalVCard | null; agent: PortalVCard | null; cm: PortalVCard | null }> {
  const contact = await prisma.contact.findUnique({
    where: { portalToken: token },
    select: { roleType: true, propertyTransactionId: true },
  });
  if (!contact) return { progressor: null, solicitor: null, agent: null, cm: null };
  const side = contact.roleType === "vendor" ? "vendor" : "purchaser";

  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: contact.propertyTransactionId },
    select: {
      serviceType: true,
      agencyId: true,
      assignedUser: { select: { id: true, name: true, phone: true, email: true } },
      agentUser:    { select: { id: true, name: true, phone: true, email: true } },
      agency: { select: { name: true, quoteSenderEmail: true } },
      progressionBusinessId: true,
      progressionBusiness: { select: { name: true, contactWhatsapp: true, senderEmail: true, senderDomain: true, senderVerified: true, isTsp: true } },
      vendorSolicitorFirm:    { select: { name: true } },
      purchaserSolicitorFirm: { select: { name: true } },
      vendorSolicitorContact:    { select: { name: true, email: true, phone: true } },
      purchaserSolicitorContact: { select: { name: true, email: true, phone: true } },
    },
  });
  if (!tx) return { progressor: null, solicitor: null, agent: null, cm: null };

  const isOutsourced = tx.serviceType !== "self_managed";
  // Same day-to-day rule as the team card: assigned progressor first (including
  // in-house), else the owning agent.
  const person = isOutsourced ? tx.assignedUser : (tx.assignedUser ?? tx.agentUser);
  const cmUser = !isOutsourced && tx.assignedUser && tx.agentUser && tx.assignedUser.id !== tx.agentUser.id
    ? tx.agentUser
    : null;
  // Same per-(company, agency) white-label resolution as the portal contact card.
  const managingEmail = await resolveManagingEmail({ isOutsourced, agencyId: tx.agencyId, progressionBusinessId: tx.progressionBusinessId, personEmail: person?.email });
  // WhatsApp on an outsourced file comes from the responsible progression business
  // (null = TSP → +447508862929, unchanged). The vCard the buyer/seller SAVES is
  // the person (the progressor's name) under the AGENCY's name — the progression
  // business stays behind the scenes; the client knows their agency (founder,
  // 2026-10-03), so org is always the agency, never the progression business.
  const identity = clientFacingIdentity(tx.progressionBusiness);

  const progressor: PortalVCard | null = person
    ? {
        fn: person.name,
        org: tx.agency?.name ?? null,
        email: managingEmail,
        // The progression business's WhatsApp line on outsourced files, else the
        // agent's own number if they've entered one.
        tel: isOutsourced ? identity.contactWhatsapp : (person.phone?.trim() || null),
      }
    : null;

  const firmName = side === "vendor" ? tx.vendorSolicitorFirm?.name : tx.purchaserSolicitorFirm?.name;
  const solContact = side === "vendor" ? tx.vendorSolicitorContact : tx.purchaserSolicitorContact;
  const solicitor: PortalVCard | null = firmName
    ? {
        fn: solContact?.name?.trim() || firmName,
        org: firmName,
        email: solContact?.email?.trim() || null,
        tel: solContact?.phone?.trim() || null,
      }
    : null;

  // The client's neighbouring chain agent (their onward / selling agent).
  const ca = await getPortalChainAgent(contact.propertyTransactionId, side).catch(() => null);
  const agent: PortalVCard | null =
    ca && ca.present && (ca.agentName || ca.agencyName)
      ? {
          fn: ca.agentName || ca.agencyName || "",
          org: ca.agencyName,
          email: ca.agentEmail,
          tel: ca.agentPhone,
        }
      : null;

  // The Client Manager's card — mirrors the team card's second entry (in-house
  // progression: distinct CM alongside the assigned progressor).
  const cm: PortalVCard | null = cmUser
    ? {
        fn: cmUser.name,
        org: tx.agency?.name ?? null,
        email: cmUser.email?.trim() || tx.agency?.quoteSenderEmail?.trim() || null,
        tel: cmUser.phone?.trim() || null,
      }
    : null;

  return { progressor, solicitor, agent, cm };
}

// Phase 1 commit 5 — round-scoped read.
//
// `scope` decides which MilestoneCompletion rows are visible:
//   - Purchaser viewer asking for THEIR PMs:    forRound(contact.buyerRoundId, txId)
//   - Purchaser viewer asking for vendor VMs:    vendorOnly()       (or forRound — VMs file-level)
//   - Vendor viewer asking for vendor VMs:       vendorOnly()
//   - Vendor viewer asking for current PMs:     forRound(activeBuyerRoundId, txId)
//
// `side` filters MilestoneDefinition — so a vendor scope + purchaser side
// returns nothing (definitions don't match). The two parameters are
// orthogonal and the caller composes them.
export async function getPortalMilestones(
  transactionId: string,
  side: "vendor" | "purchaser",
  scope: MilestoneScope,
): Promise<PortalMilestone[]> {
  return withRetry(async () => {
    // Retired enquiry sub-steps are hidden from the client portal too
    // (enquiries rework).
    const defs = (await prisma.milestoneDefinition.findMany({
      where: { side },
      orderBy: { orderIndex: "asc" },
    })).filter((d) => !RETIRED_ENQUIRY_CODES.has(d.code));

    const completions = await prisma.milestoneCompletion.findMany({
      where: { transactionId, ...milestoneScopeWhere(scope) },
      include: {
        completedBy: { select: { name: true, image: true, agencyId: true } },
        confirmedBySolicitorContact: { select: { name: true } },
        confirmedBySolicitorFirm: { select: { name: true } },
        confirmedByBrokerContact: { select: { name: true } },
        confirmedByBrokerFirm: { select: { name: true } },
      },
    });

    // confirmedByContactId is a scalar (no relation) — batch-resolve the client
    // confirmers' names/photos/sides in one query.
    const confirmerContactIds = [...new Set(completions.map((c) => c.confirmedByContactId).filter((x): x is string => !!x))];
    const confirmerContacts = confirmerContactIds.length
      ? await prisma.contact.findMany({
          where: { id: { in: confirmerContactIds } },
          select: { id: true, name: true, image: true, roleType: true },
        })
      : [];
    const contactById = new Map(confirmerContacts.map((c) => [c.id, c]));

    // Attribution → the actor shown on a completed step (founder, 2026-11-10):
    // client via portal, else solicitor, else broker, else the staff user who
    // confirmed (agency user = agent; TSP / progression-business = progressor).
    // Null when the row carries no attribution (migrated / backfilled / system).
    const resolveConfirmer = (comp: (typeof completions)[number]): PortalMilestoneConfirmer | null => {
      if (comp.confirmedByContactId) {
        const c = contactById.get(comp.confirmedByContactId);
        if (c) {
          return {
            name: c.name,
            image: c.image ?? null,
            role: c.roleType === "vendor" ? "seller" : "buyer",
            contactId: c.id,
          };
        }
      }
      if (comp.confirmedBySolicitorContact || comp.confirmedBySolicitorFirm) {
        const name = comp.confirmedBySolicitorContact?.name?.trim() || comp.confirmedBySolicitorFirm?.name?.trim();
        if (name) return { name, image: null, role: "solicitor", contactId: null };
      }
      if (comp.confirmedByBrokerContact || comp.confirmedByBrokerFirm) {
        const name = comp.confirmedByBrokerContact?.name?.trim() || comp.confirmedByBrokerFirm?.name?.trim();
        if (name) return { name, image: null, role: "broker", contactId: null };
      }
      if (comp.completedBy?.name) {
        return {
          name: comp.completedBy.name,
          image: comp.completedBy.image ?? null,
          role: comp.completedBy.agencyId ? "agent" : "progressor",
          contactId: null,
        };
      }
      return null;
    };

    const completionMap = new Map(completions.map((c) => [c.milestoneDefinitionId, c]));

    return defs.map((def) => {
      const comp = completionMap.get(def.id) ?? null;
      const state = comp?.state ?? "locked";
      const isComplete = state === "complete";
      const isNotRequired = state === "not_required";
      const isAvailable = state === "available" || isComplete || isNotRequired;

      return {
        id: def.id,
        code: def.code,
        name: def.name,
        side: def.side,
        orderIndex: def.orderIndex,
        blocksExchange: def.blocksExchange,
        weight: Number(def.weight),
        isComplete,
        isNotRequired,
        isAvailable,
        eventDate: comp?.eventDate ?? null,
        completedAt: comp?.completedAt ?? null,
        expectedDate: comp?.expectedDate ?? null,
        confirmedByPortal: comp?.confirmedByPortal ?? false,
        eventDateRequired: def.eventDateRequired,
        confirmer: comp && isComplete ? resolveConfirmer(comp) : null,
      };
    });
  });
}

export async function logPortalView(token: string): Promise<void> {
  const contact = await prisma.contact.findUnique({
    where: { portalToken: token },
    select: {
      id: true,
      name: true,
      roleType: true,
      buyerRoundId: true,
      propertyTransactionId: true,
      transaction: {
        select: {
          propertyAddress: true,
          activeBuyerRoundId: true,
          assignedUser: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });
  if (!contact) return;

  // Phase 1 commit 5 — silent skip on dead-round tokens. A stale purchaser
  // hitting their old portal link should NOT generate an internal note on
  // the new buyer's file ("Jane viewed her portal for ..." when Jane is no
  // longer the buyer). The DeadRoundNotice renders client-side; nothing
  // gets logged server-side.
  if (
    contact.roleType === "purchaser" &&
    contact.buyerRoundId != null &&
    contact.buyerRoundId !== contact.transaction.activeBuyerRoundId
  ) {
    return;
  }

  const tx = contact.transaction;
  // No "(vendor)"/"(purchaser)" here — the side is shown by the actor's coloured
  // avatar in the activity feed. (Existing rows are cleaned on display too, see
  // stripPortalViewSide in lib/services/comms.ts.)
  const content = `${contact.name} viewed their client portal for ${tx.propertyAddress}`;

  // Log as internal note — use system user id or assigned user id
  const userId = tx.assignedUser?.id;
  if (!userId) return;

  await prisma.outboundMessage.create({
    data: {
      transactionId: contact.propertyTransactionId,
      type: "internal_note",
      // A portal view is a notification, not a chase. Without this it inherited
      // OutboundMessage.purpose's default (chase) and read as a sent chase in the
      // Command Centre Messages view.
      purpose: "notification",
      contactIds: [contact.id],
      content,
      createdById: userId,
    },
  });
  // No email — the portal bell on the dashboard handles this notification
}

// B1 of the client-chase arc (Sub-arc B) — hard-block on client portal
// confirmation of the six bilateral / agent-only milestone codes. The codes
// themselves live in lib/chase/portal-agent-only-codes.ts (imported above)
// so the same set drives both this server enforcement and the client-side
// button stripping in PortalMilestoneList.tsx.
//
// Sentinel error message: the action wrapper (portalConfirmMilestoneAction)
// intercepts this string and returns a structured response to the UI so the
// bottom-sheet renders graceful explanatory copy instead of a generic 500.
export const PORTAL_AGENT_ONLY_ERROR = "AGENT_ONLY_MILESTONE";

// A provisional booking (survey PM9 / lender valuation PM6) requires the booked
// date — the whole point of the step is to capture WHEN it's happening so our
// side can confirm access. The in-portal confirm sheets enforce this, but the
// chase "respond" page historically let a client tap "Yes, this is already
// done" with the date left blank, landing a dateless booking in the hold pile.
// This is the server backstop so no confirm path (current, future, or crafted)
// can complete a provisional booking without a date. Thrown to the action
// wrappers, which surface it as a structured { reason: "date_required" } result.
export const PORTAL_DATE_REQUIRED_ERROR = "BOOKING_DATE_REQUIRED";

// Terminal/dead transaction states. A client must not be able to drive live
// milestone actions (confirm / mark-not-required / unmark) on a sale that has
// been withdrawn or has already completed: doing so fires client emails and the
// full milestone side-effect cascade on a dead file. READS stay unrestricted
// (getPortalData is untouched) so the client keeps read-only/historical access
// to their portal — only the write paths refuse. Thrown to the action wrappers,
// which surface it to the UI's existing generic error path.
export const PORTAL_WRITE_BLOCKED_STATUSES = new Set<string>(["withdrawn", "completed"]);
export const PORTAL_TRANSACTION_INACTIVE_ERROR = "TRANSACTION_INACTIVE";

// Client portal milestone confirmation — A1 of the client-chase arc.
//
// Delegates to completeMilestone() with a Contact confirmer so the full
// in-service cascade fires uniformly (touchLastActivity, summaryText,
// outOfOrderCompletion self-resolve, chain-mate notifications, celebration,
// dependent unlocks, reminder auto-resolve, exchange-gate check).
// The whole write is atomic via $transaction, matching the agent path.
//
// B1 of Sub-arc B added a hard-block at the top of this function for the
// six bilateral / agent-only milestone codes (VM18/PM25, VM19/PM26,
// VM20/PM27). See PORTAL_AGENT_ONLY_CODES above.
//
// Post-transaction this function then fires:
//   - bilateral counterpart (VM19↔PM26, VM20↔PM27) — exchange/completion
//     are single real-world events that mark both sides simultaneously
//   - expectedExchangeDate / completionDate sync on the transaction row
//   - PostHog MILESTONE_CONFIRMED event (tagged confirmedBy: "client")
//   - pushToTransaction (other portal contacts get a web-push)
//   - maybeFireFirstExchangeEmail (keyed to file's agentUserId, not the
//     confirming contact)
//   - notifyOutsourcedMilestoneConfirmed (SP gets pinged on outsourced files)
//   - logPortalMilestoneConfirm (PRESERVED — internal note + rich emails to
//     the other contacts on the file)
//   - sendExchangeCompletionPack (PRESERVED — for VM19/PM26 only)
//
// confirmedByPortal: true is set inside completeMilestone (driven by the
// Contact confirmer). completedById remains null (the FK targets User).
export async function portalCompleteMilestone(input: {
  token: string;
  milestoneDefinitionId: string;
  eventDate?: string | null;
  surveyBooking?: { choice: SurveyBookingChoice; quoteIds: string[] };
}) {
  const contact = await prisma.contact.findUnique({
    where: { portalToken: input.token },
    select: { id: true, portalEligible: true, name: true, roleType: true, buyerRoundId: true, propertyTransactionId: true },
  });
  if (!contact) throw new Error("Invalid token");

  // Dead-round guard. A purchaser whose round no longer matches the file's
  // active round cannot confirm. NOTE: relist does NOT rotate the superseded
  // buyer's token (their page shows a DeadRoundNotice instead of a 404), so this
  // server-side check is the real protection — not a redundant second line. The
  // same guard is applied to the other portal write actions via
  // lib/portal/round-guard.ts (assertLivePortalRound).
  const txForGuard = await prisma.propertyTransaction.findUnique({
    where: { id: contact.propertyTransactionId },
    select: { activeBuyerRoundId: true, status: true, isDemo: true },
  });
  if (!txForGuard) throw new Error("Invalid transaction");
  // Transaction-status guard (audit P1-1). A withdrawn or completed sale is no
  // longer live — block the confirm so it can't fire the milestone cascade and
  // client emails on a dead file.
  if (PORTAL_WRITE_BLOCKED_STATUSES.has(txForGuard.status)) {
    throw new Error(PORTAL_TRANSACTION_INACTIVE_ERROR);
  }
  if (
    contact.roleType === "purchaser" &&
    contact.buyerRoundId != null &&
    contact.buyerRoundId !== txForGuard.activeBuyerRoundId
  ) {
    throw new Error("Invalid token");
  }

  const side = contact.roleType === "vendor" ? "vendor" : "purchaser";

  const def = await prisma.milestoneDefinition.findFirst({
    where: { id: input.milestoneDefinitionId, side },
  });
  if (!def) throw new Error("Milestone not found");
  if (input.surveyBooking && (def.code !== "PM9" || contact.roleType !== "purchaser" ||
      !contact.portalEligible || !contact.buyerRoundId || !Array.isArray(input.surveyBooking.quoteIds))) {
    throw new Error("Check the current survey booking.");
  }

  // B1 hard-block: clients cannot self-confirm the six bilateral / agent-
  // only codes. Defence in depth — even if the portal UI fails to strip the
  // Confirm button, a crafted POST to portalConfirmMilestoneAction still
  // can't push these codes to complete. The action wrapper catches this
  // exact error string and returns a structured response so the UI renders
  // a graceful message rather than a generic 500.
  if (PORTAL_AGENT_ONLY_CODES.has(def.code)) {
    throw new Error(PORTAL_AGENT_ONLY_ERROR);
  }

  // Phase 1 commit 5 — scope to the contact's effective round so a
  // purchaser can't read or act on a previous round's PM row of the same
  // definition. Vendor side stays file-level (VMs are file-level rows).
  const roundScope = contact.roleType === "purchaser"
    ? forRound(contact.buyerRoundId, contact.propertyTransactionId)
    : vendorOnly();

  // Milestone must be in available state to be confirmed via portal.
  // findFirst by (tx, def) — the compound unique was replaced by partial
  // indexes in Phase 1 commit 1; for a pre-relist file the single row
  // is matched the same way.
  const current = await prisma.milestoneCompletion.findFirst({
    where: {
      transactionId: contact.propertyTransactionId,
      milestoneDefinitionId: input.milestoneDefinitionId,
      ...milestoneScopeWhere(roundScope),
    },
    select: { state: true },
  });
  if (!current || (current.state !== "available" && current.state !== "complete")) {
    throw new Error("Milestone not yet available for confirmation");
  }
  // Idempotency (P1-6): if the step is ALREADY complete, a double-tap / network
  // retry / re-submit must NOT re-run the completion cascade and re-fire the
  // client email fan-out. Treat it as a graceful no-op. (The first confirm did
  // all the work; the row is already complete.)
  if (current.state === "complete") {
    return;
  }

  // Resolve bilateral counterpart before opening the transaction (read-only lookup).
  const BILATERAL_PAIRS: Record<string, string> = {
    VM19: "PM26", PM26: "VM19",
    VM20: "PM27", PM27: "VM20",
    // NB: PM20→VM21 (enquiries satisfied) now lives inside completeMilestone, so
    // it fires on every confirm path — see the reflection in lib/services/milestones.ts.
  };
  const counterCode = BILATERAL_PAIRS[def.code];
  let counterDefId: string | undefined;
  if (counterCode) {
    const counterDef = await prisma.milestoneDefinition.findFirst({
      where: { code: counterCode },
      select: { id: true },
    });
    counterDefId = counterDef?.id;
  }

  const confirmer = { kind: "contact" as const, id: contact.id, name: contact.name };

  // A buyer logging a survey (PM9) or lender valuation (PM6) is PROVISIONAL:
  // the step shows complete to them (progress ticks), but the booking is held
  // for our side to confirm the date + access with the seller. While held, we
  // suppress every outbound notification below — the client emails, the push
  // to other portal contacts, and the outsourced-progressor ping. The booking
  // surfaces on the hub "Surveys & valuations to confirm" pile; confirming it
  // there (releaseProvisionalBooking) releases these. See the booking reminders
  // plan (docs/active/booking-reminders/00-plan.md).
  const isProvisionalBooking = def.code === "PM6" || def.code === "PM9";

  // Server backstop: a provisional booking cannot be confirmed without its date.
  // def.eventDateRequired is true for PM6/PM9; the in-portal sheets block an
  // empty date client-side, but the chase respond page did not — so enforce it
  // here too. Surfaced to the UI as a structured "date_required" result.
  if (isProvisionalBooking && def.eventDateRequired && !input.eventDate) {
    throw new Error(PORTAL_DATE_REQUIRED_ERROR);
  }

  // Atomic primary + bilateral counterpart + exchange-date sync
  const completion = await prisma.$transaction(async (ptx) => {
    const primary = await completeMilestone({
      transactionId: contact.propertyTransactionId,
      milestoneDefinitionId: input.milestoneDefinitionId,
      confirmer,
      eventDate: input.eventDate ? new Date(input.eventDate) : null,
      awaitingBookingConfirmation: isProvisionalBooking,
    }, ptx);
    if (input.surveyBooking) {
      const saved = await applySurveyBooking(contact.propertyTransactionId, input.surveyBooking.choice,
        null, contact.buyerRoundId, ptx, input.surveyBooking.quoteIds);
      if (!saved.ok) throw new Error(saved.error);
    }

    if (counterDefId) {
      // Phase 1 commit 5 — counterpart sits on the OPPOSITE side of the
      // confirming role. Vendor confirming VM19 looks up PM26 on the
      // ACTIVE round; purchaser confirming PM26 looks up VM19 file-level.
      // forRound(activeBuyerRoundId, txId) covers both (vendor file-level
      // rows are always returned; only the active round's PMs are).
      const alreadyDone = await ptx.milestoneCompletion.findFirst({
        where: {
          transactionId: contact.propertyTransactionId,
          milestoneDefinitionId: counterDefId,
          state: "complete",
          ...milestoneScopeWhere(forRound(txForGuard.activeBuyerRoundId, contact.propertyTransactionId)),
        },
      });
      if (!alreadyDone) {
        await completeMilestone({
          transactionId: contact.propertyTransactionId,
          milestoneDefinitionId: counterDefId,
          confirmer,
          eventDate: input.eventDate ? new Date(input.eventDate) : null,
        }, ptx);
      }
    }

    // Exchange Forecast sync — lock in the confirmed exchange date
    if ((def.code === "VM19" || def.code === "PM26") && input.eventDate) {
      await ptx.propertyTransaction.update({
        where: { id: contact.propertyTransactionId },
        data: { expectedExchangeDate: new Date(input.eventDate) },
      });
    }

    return primary;
  }, {
    // Default 5s is too tight: completeMilestone fans out 6-10 queries and the
    // bilateral counterpart doubles that, so a portal confirm was hitting P2028
    // ("Transaction already closed") after ~8s. Mirrors the same bump on the
    // agent path in app/actions/milestones.ts (confirmMilestoneAction).
    timeout: 30000,
    maxWait: 10000,
  });

  // Demo / portal-preview files: the completion is persisted (so the portal UI
  // ticks for whoever is exploring the example), but skip EVERY downstream
  // side-effect below — client emails, push, PostHog, the outsourced-SP ping,
  // the retention email and the activity log. A sealed-off example must never
  // send or emit. The agent confirm path guards the same way (app/actions/
  // milestones.ts). Belt-and-braces on top of the reserved @example.com drop.
  if (txForGuard.isDemo) return completion;

  // Completion-date sync (matches agent action, post-transaction)
  if ((def.code === "VM20" || def.code === "PM27") && input.eventDate) {
    const actualDate = new Date(input.eventDate);
    const txData = await prisma.propertyTransaction.findFirst({
      where: { id: contact.propertyTransactionId },
      select: { completionDate: true },
    });
    const existingDate = txData?.completionDate;
    const dateMismatch = !existingDate ||
      Math.abs(actualDate.getTime() - existingDate.getTime()) > 12 * 3600 * 1000;
    if (dateMismatch) {
      await prisma.propertyTransaction.update({
        where: { id: contact.propertyTransactionId },
        data: { completionDate: actualDate },
      });
    }
  }

  // Lookup the file's agent / SP / serviceType for the post-cascade dispatchers.
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: contact.propertyTransactionId },
    select: { agentUserId: true, assignedUserId: true, serviceType: true, agencyId: true },
  });

  // PostHog event (tagged confirmedBy: "client"). Keyed to the file's agent,
  // not the confirming contact — Contact.id wouldn't make sense as a PostHog
  // distinct_id.
  if (tx?.agentUserId) {
    void trackServerEvent(tx.agentUserId, ANALYTICS_EVENTS.MILESTONE_CONFIRMED, {
      transactionId: contact.propertyTransactionId,
      milestoneId: input.milestoneDefinitionId,
      milestoneCode: def.code,
      agencyId: tx.agencyId || undefined,
      confirmedBy: "client",
      confirmerContactId: contact.id,
    });
  }

  // Web push to other portal contacts subscribed to this transaction.
  // Same title/body logic as the agent action.
  const label = getMilestoneCopy(def.code).label;
  const short = (await prisma.propertyTransaction.findUnique({
    where: { id: contact.propertyTransactionId },
    select: { propertyAddress: true },
  }))?.propertyAddress.split(",")[0] ?? "Your file";
  // Unified exchange / completion / ready-to-exchange strings — matches
  // confirmMilestoneAction and confirmExchangeReconciliationAction.
  let pushTitle = "Milestone completed";
  let pushBody: string | ((role: string | null) => string) = `${label} confirmed for ${short}.`;
  if (def.code === "VM19" || def.code === "PM26") {
    pushTitle = "Contracts exchanged!";
    pushBody = `Contracts have been exchanged on ${short}. Congratulations!`;
  } else if (def.code === "VM20" || def.code === "PM27") {
    pushTitle = "Completion confirmed!";
    pushBody = (role) => `Your ${role === "vendor" ? "sale" : "purchase"} of ${short} is complete. Congratulations!`;
  } else if (def.code === "VM18" || def.code === "PM25") {
    pushTitle = "Ready to exchange";
    pushBody = `${short} is ready for exchange. Contracts haven't been exchanged yet.`;
  } else if (input.eventDate) {
    const fmtDate = new Date(input.eventDate).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
    pushTitle = `${label} confirmed`;
    pushBody = `${short} · Scheduled for ${fmtDate}`;
  }
  if (!isProvisionalBooking) {
    pushToTransaction(contact.propertyTransactionId, {
      title: pushTitle,
      body: pushBody,
      urlPath: "/progress",
    }).catch(() => {});
  }

  // First-exchange retention email — fires for the file's agent, not the
  // confirming contact (the retention reward goes to the agent for whom this
  // is their first exchange in the system).
  if ((def.code === "VM19" || def.code === "PM26") && tx?.agentUserId) {
    maybeFireFirstExchangeEmail(tx.agentUserId, contact.propertyTransactionId).catch(() => {});
  }

  // Outsourced-SP notification — clients are never the SP, so any client
  // confirm on an outsourced file pings the assigned progressor. Held for a
  // provisional booking (the hub pile is the progressor's signal instead).
  if (!isProvisionalBooking && tx?.serviceType === "outsourced" && tx.assignedUserId) {
    notifyOutsourcedMilestoneConfirmed({
      spUserId: tx.assignedUserId,
      transactionId: contact.propertyTransactionId,
      confirmerName: contact.name,
      milestoneLabel: label,
      milestoneCode: def.code,
    }).catch(() => {});
  }

  // Existing portal-specific notifications preserved exactly as before —
  // EXCEPT held for a provisional booking, which releases them on our confirm.
  if (!isProvisionalBooking) {
    logPortalMilestoneConfirm(
      contact.propertyTransactionId,
      contact.id,
      contact.name,
      def.name,
      def.code,
      input.eventDate ?? null
    ).catch(() => {});
  }

  // Auto-counterpart fan-out for the four exchange/completion codes
  // (VM19↔PM26, VM20↔PM27). The DB row for the counterpart was already
  // completed inside the prisma.$transaction above; this fires its
  // customer-facing email so the non-confirming side is notified.
  // confirmerRoute is "client_portal" on this path (clients reach
  // logPortalMilestoneConfirm from their portal). Non-counterpart codes
  // are a no-op inside the helper.
  fireAutoCounterpartEmails(contact.propertyTransactionId, def.code, undefined, "client_portal").catch(() => {});

  // Completion-pack scheduling for exchange confirmations only. Fires
  // now (E2/E3), schedules for completionDate - 3 days (E1), or skips
  // if completion is in the past. See decideCompletionPackTiming.
  if (def.code === "VM19" || def.code === "PM26") {
    scheduleOrSendCompletionPack(contact.propertyTransactionId, def.code).catch(() => {});
  }

  return completion;
}

/**
 * Confirm a provisional buyer-logged booking (PM6 / PM9) from our side.
 *
 * The milestone is already `state: "complete"` (the buyer saw it tick over);
 * this flips off the hold, records the access answer + any corrected date, and
 * releases the notifications that were suppressed at provisional time — the
 * buyer + seller confirmation emails, the outsourced-progressor ping, and the
 * portal push. Returns { ok:false } if the row is no longer awaiting (e.g. a
 * second confirmer got there first). Called by confirmProvisionalBookingAction.
 * See docs/active/booking-reminders/00-plan.md.
 */
// A PM6 desktop valuation reads differently to both sides — swap the buyer's
// banner + opening + body, and the seller's banner + body. No-op unless PM6 +
// desktop.
// Shared by both render paths (portal-confirm + agent-confirm) so they stay in
// step. Caller decides isDesktop (PM6 with no event date).
function applyPm6Desktop<T extends { opening?: string; whatHappened?: string; heroLabel?: string }>(
  copy: T,
  milestoneCode: string | undefined,
  recipientKey: "vendor" | "purchaser",
  isDesktop: boolean,
): T {
  if (milestoneCode !== "PM6" || !isDesktop) return copy;
  return recipientKey === "purchaser"
    ? { ...copy, heroLabel: PM6_DESKTOP_PURCHASER.heroLabel, opening: PM6_DESKTOP_PURCHASER.opening, whatHappened: PM6_DESKTOP_PURCHASER.whatHappened }
    : { ...copy, heroLabel: PM6_DESKTOP_VENDOR.heroLabel, whatHappened: PM6_DESKTOP_VENDOR.whatHappened };
}

// Is the mortgage offer (PM11) already confirmed on this file? Used to suppress a
// valuation email that would otherwise land AFTER the offer email and contradict
// it. State-based (not time-based), so it's correct however the two were clicked.
async function isMortgageOfferConfirmed(transactionId: string, buyerRoundId?: string | null): Promise<boolean> {
  const offerDef = await prisma.milestoneDefinition.findFirst({ where: { code: "PM11" }, select: { id: true } });
  if (!offerDef) return false;
  const done = await prisma.milestoneCompletion.findFirst({
    where: { transactionId, buyerRoundId, milestoneDefinitionId: offerDef.id, state: "complete" },
    select: { id: true },
  });
  return !!done;
}

export async function releaseProvisionalBooking(input: {
  transactionId: string;
  milestoneDefinitionId: string;
  keyCollectionRequired: boolean;
  eventDate?: string | null;
  // What the confirmer chose:
  //  - "confirm" (default): real booking → notify buyer + seller with the date.
  //  - "desktop": a lender desktop valuation, no physical visit → the buyer gets
  //    the desktop wording and the seller gets no "access arranged" line (PM6).
  //  - "silent": log it for the record, send NO client emails (already happened,
  //    or a low-key one the client shouldn't be re-notified about).
  outcome?: "confirm" | "desktop" | "silent";
  actingUserId?: string | null;
  actingUserName?: string | null;
},
// Phase 4 Batch 4C (MCP bridge): when `approvalHook` is supplied, the authoritative
// flip (awaitingBookingConfirmation:false + keyCollectionRequired/eventDate) co-commits
// with the bound-approval consume in ONE transaction, so an approval is never spent
// without the release landing (and vice-versa). The ordinary app passes no opts and is
// completely unchanged (same single update, same comms). On an already-executed approval
// the hook returns {replay:true}; we then skip the mutation AND the comms (idempotent
// no-op) and report replay. No new decision is appended either way — release flips a hold,
// it does not change authority state (the decision was written when the buyer logged it).
opts?: {
  approvalHook?: (tx: import("@prisma/client").Prisma.TransactionClient, completionId: string) => Promise<{ replay: boolean }>;
  holdNotifications?: boolean;
}): Promise<{ ok: boolean; replay?: boolean }> {
  const outcome = input.outcome ?? "confirm";
  const def = await prisma.milestoneDefinition.findUnique({
    where: { id: input.milestoneDefinitionId },
    select: { code: true, name: true },
  });
  if (!def) throw new Error("Milestone definition not found");

  const bookingFile = await prisma.propertyTransaction.findUniqueOrThrow({
    where: { id: input.transactionId }, select: { activeBuyerRoundId: true },
  });
  const row = await prisma.milestoneCompletion.findFirst({
    where: {
      transactionId: input.transactionId,
      milestoneDefinitionId: input.milestoneDefinitionId,
      awaitingBookingConfirmation: true,
      buyerRoundId: bookingFile.activeBuyerRoundId,
    },
    select: { id: true, eventDate: true, confirmedByContactId: true },
  });
  // Already released (or never provisional) — nothing to do.
  if (!row) return { ok: false };

  // A desktop valuation has no visit date — clearing it flips the copy to the
  // desktop wording (buyer) and drops the seller "access arranged" line.
  const desktop = outcome === "desktop";
  const effectiveEventDate = desktop ? null : input.eventDate ? new Date(input.eventDate) : row.eventDate;

  const releaseData = {
    awaitingBookingConfirmation: false,
    keyCollectionRequired: desktop ? false : input.keyCollectionRequired,
    ...(desktop ? { eventDate: null } : input.eventDate ? { eventDate: new Date(input.eventDate) } : {}),
  };
  if (opts?.approvalHook) {
    const hookResult = await prisma.$transaction(async (tx) => {
      const r = await opts.approvalHook!(tx, row.id);
      if (r.replay) return { replay: true as const };
      await tx.milestoneCompletion.update({ where: { id: row.id }, data: releaseData });
      return { replay: false as const };
    });
    // Replay of an already-executed approval: the flip already happened on the first run and
    // its comms already fired. Do nothing again (no duplicate client emails).
    if (hookResult.replay) return { ok: true, replay: true };
  } else {
    await prisma.milestoneCompletion.update({ where: { id: row.id }, data: releaseData });
  }

  // "Log it, don't email": the step is now confirmed for the record, but no
  // client comms go out. Leave a single internal note so the file shows why.
  if (outcome === "silent") {
    await prisma.outboundMessage.create({
      data: {
        transactionId: input.transactionId,
        type: "internal_note",
        contactIds: [],
        content: `${getMilestoneCopy(def.code).label} completed. No client update sent.`,
        createdById: input.actingUserId ?? null,
      },
    }).catch(() => {});
    return { ok: true };
  }

  // Out-of-order guard (PM6): the mortgage-offer email sends immediately when the
  // buyer confirms the offer, but a valuation is HELD until we confirm it. If the
  // offer is already confirmed, a valuation email now would land AFTER the offer
  // email and contradict it ("your offer should follow in 1 to 3 weeks"). So
  // record the step but send nothing to clients — one internal note explains why.
  // State-based, not time-based: correct for any gap between the two.
  if (def.code === "PM6") {
    const offerDone = await isMortgageOfferConfirmed(input.transactionId, bookingFile.activeBuyerRoundId);
    if (offerDone) {
      await prisma.outboundMessage.create({
        data: {
          transactionId: input.transactionId,
          type: "internal_note",
          contactIds: [],
          content: `Lender valuation recorded. No client update sent, as the mortgage offer was already confirmed.`,
          createdById: input.actingUserId ?? null,
        },
      }).catch(() => {});
      return { ok: true };
    }
  }

  // Past-date guard: the appointment is already behind us, so a "booked for
  // {date}" email would announce a visit that's gone. Record the step (the
  // desktop/date handling above still applies) but send NO client comms. Checked
  // on the booking's intended date, so a desktop confirm (which clears the visit
  // date) is still caught. The Hub card routes a past booking to a silent "Log
  // it" flow; this is the belt-and-braces so the standard Confirm panel is safe
  // too (2026-11-06).
  const bookingDate = input.eventDate ? new Date(input.eventDate) : row.eventDate;
  if (bookingDate && bookingDate.toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10)) {
    await prisma.outboundMessage.create({
      data: {
        transactionId: input.transactionId,
        type: "internal_note",
        contactIds: [],
        content: `${getMilestoneCopy(def.code).label} recorded as completed. No client update sent because the completion date was in the past.`,
        createdById: input.actingUserId ?? null,
      },
    }).catch(() => {});
    return { ok: true };
  }

  // Attribution for the released client emails — the client who logged it.
  let contactName = "your client";
  if (opts?.holdNotifications) return { ok: true };
  const audience = await bookingAudience(prisma, input.transactionId, bookingFile.activeBuyerRoundId);
  if (!audience || (row.confirmedByContactId && !audience.recipientIds.includes(row.confirmedByContactId))) return { ok: true };
  if (row.confirmedByContactId) {
    const c = await prisma.contact.findUnique({
      where: { id: row.confirmedByContactId },
      select: { name: true },
    });
    if (c?.name) contactName = c.name;
  }

  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: input.transactionId },
    select: { serviceType: true, assignedUserId: true, propertyAddress: true },
  });

  const label = getMilestoneCopy(def.code).label;
  const eventDateStr = effectiveEventDate ? effectiveEventDate.toISOString().slice(0, 10) : null;

  // Release the held buyer + seller confirmation emails, now carrying the
  // confirmed date.
  logPortalMilestoneConfirm(
    input.transactionId,
    row.confirmedByContactId ?? "",
    contactName,
    def.name,
    def.code,
    eventDateStr,
    audience,
  ).catch(() => {});

  // Outsourced-progressor ping held at provisional time.
  if (tx?.serviceType === "outsourced" && tx.assignedUserId) {
    notifyOutsourcedMilestoneConfirmed({
      spUserId: tx.assignedUserId,
      transactionId: input.transactionId,
      confirmerName: contactName,
      milestoneLabel: label,
      milestoneCode: def.code,
    }).catch(() => {});
  }

  // Portal push to the other contacts, now that the date is confirmed.
  const short = tx?.propertyAddress?.split(",")[0] ?? "Your file";
  const pushBody = effectiveEventDate
    ? `${short} · Scheduled for ${effectiveEventDate.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`
    : `${short} · Confirmation received`;
  if (audience.recipientIds.length) {
    pushToTransaction(input.transactionId, {
      title: `${label} confirmed`,
      body: pushBody,
      urlPath: "/progress",
    }, audience.recipientIds).catch(() => {});
  }

  // Booking-day "diary" email to the agency agent (outsourced + keys-from-us
  // only — the helper enforces it). This is the buyer-provisional path: the
  // client logged it, we've now confirmed, so the agent gets their heads-up.
  if (def.code === "PM6" || def.code === "PM9") {
    maybeSendBookingDiaryEmail({
      transactionId: input.transactionId,
      code: def.code,
      eventDate: effectiveEventDate,
      keyCollectionRequired: input.keyCollectionRequired,
    }).catch(() => {});
  }

  return { ok: true };
}

export async function logPortalMilestoneConfirm(
  transactionId: string,
  contactId: string,
  contactName: string,
  milestoneLabel: string,
  milestoneCode?: string,
  eventDate?: string | null,
  booking?: BookingAudience,
): Promise<void> {
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId, ...(booking && { AND: { activeBuyerRoundId: booking.buyerRoundId } }) },
    select: {
      propertyAddress: true,
      serviceType: true,
      agencyId: true,
      // Phase 1 commit 5 — required for round-scoping the bilateral
      // counterpart lookup so the wrong round's PM26/PM27 state can't
      // influence email direction picking.
      activeBuyerRoundId: true,
      // tenure + purchaseType drive the per-scenario copy overrides
      // (normalizeTenure/normalizeMethod below) and the mortgage-only
      // valuation notes on PM9. Nullable on the schema.
      tenure: true,
      purchaseType: true,
      // Picks the email-copy override layer: an external business's own copy on
      // the files they progress, else the agency/SP-default layer.
      progressionBusinessId: true,
      // Added 2026-06-17: VM19.vendorAgent ("Completion is set for
      // {completionDate}.") references the recorded completion date.
      // Without this select the var is undefined and the placeholder
      // renders literally — see comment on completionDateVar below.
      completionDate: true,
      assignedUser: { select: { id: true, name: true, email: true } },
      agentUser: { select: { id: true, name: true, email: true } },
      contacts: {
        ...(booking && { where: { id: { in: booking.recipientIds } } }),
        select: { id: true, name: true, email: true, roleType: true, portalToken: true, portalEligible: true, stepConfirmPausedAt: true, buyerRoundId: true },
      },
    },
  });
  if (!tx) return;

  // Use client-facing portal copy label for all client communications
  const portalLabel = milestoneCode ? (getMilestoneCopy(milestoneCode).label ?? milestoneLabel) : milestoneLabel;


  // NOTE (2026-09-16): we no longer write an internal_note for a portal
  // confirmation. The milestone completion itself already renders in the
  // activity timeline as a "Confirmed by client" entry (naming the client),
  // so the note was a duplicate — and worse, it was stamped with the file
  // agent's id, so it wore the agent's photo. The bell + emails below are the
  // agent-facing signal; the timeline shows the completion directly.

  // Structured notification for the file's bells. Rings for BOTH the assigned
  // progressor AND the agent/CM when distinct (founder Rule B, 2026-11-10: a
  // client confirm is a thing happening on the file, so neither person is left
  // out), deduped to one ring when they're the same person.
  const bellUserIds = [...new Set([tx.assignedUser?.id, tx.agentUser?.id].filter((x): x is string => !!x))];
  for (const ringUserId of bellUserIds) {
    const contact = tx.contacts.find((c) => c.id === contactId);
    notifyPortalMilestoneConfirmed({
      userId: ringUserId,
      transactionId,
      contactName,
      contactRole: contact?.roleType ?? "contact",
      milestoneLabel,
      milestoneCode: milestoneCode ?? "",
    }).catch(() => {});
  }

  const base = process.env.NEXTAUTH_URL ?? "";
  const address = tx.propertyAddress;
  const serviceType     = tx.serviceType ?? undefined;
  // Day-to-day rule (founder, 2026-11-10): assigned progressor, else the agent.
  const progressorName  = tx.assignedUser?.name  ?? tx.agentUser?.name  ?? "Your sales progressor";
  const progressorEmail = tx.assignedUser?.email ?? tx.agentUser?.email ?? "";
  // Send from the agency's authenticated address, Reply-To matching (founder
  // decision 2026-08-17). Was the SP default with a personal progressor Reply-To.
  const { from: agencyEmailFrom, replyTo, canReply: agencyCanReply, logoUrl: agencyLogoUrl, tileColor: agencyTileColor, scale: agencyLogoScale, align: agencyLogoAlign, theme: agencyTheme, studioTheme: agencyStudioTheme, brandName: agencyBrandName } = await resolveAgencySenderForTransaction(transactionId);
  const dashUrl = `${base}/agent/transactions/${transactionId}`;

  // Per-user opt-outs for both EMAIL (default ON) and PUSH (default OFF) on
  // client milestone confirmations. Bell still fires unconditionally above.
  const agentRecipientIds = [tx.assignedUser?.id, tx.agentUser?.id].filter((x): x is string => !!x);
  const prefsByUser = agentRecipientIds.length > 0
    ? await getNotificationPrefsForUsers(agentRecipientIds)
    : new Map();
  const wantsEmail = (userId: string | undefined) =>
    userId ? prefsByUser.get(userId)?.clientConfirmationEmails !== false : false;

  // Push to both the file's people (Rule B), each gated by their own opt-in.
  // Default OFF — agents opt in from settings. The bell entries above run
  // unconditionally so opt-out users still see it on their next SP visit.
  for (const ringUserId of bellUserIds) {
    if (prefsByUser.get(ringUserId)?.push?.clientConfirmation !== true) continue;
    const shortAddress = address.split(",")[0];
    // portalLabel is the shorter portal-copy label computed earlier from
    // getMilestoneCopy(milestoneCode).label; falls back to milestoneLabel
    // (MilestoneDefinition.name) when no portal copy exists for the code.
    pushToUser(ringUserId, {
      title: `${contactName} confirmed ${portalLabel}`,
      body:  shortAddress,
      url:   dashUrl,
    }).catch(() => {});
  }

  // Notify the assigned progressor (outsourced only — self-managed has no assignedUser).
  // Routine step notifications were inbox flood trash (a client confirming a batch of
  // steps fired one per step) and are now suppressed — the bell + notification centre
  // cover them. Only exchange + completion still email (2026-10-17, Ellis).
  if (tx.assignedUser?.email && wantsEmail(tx.assignedUser.id) && !!milestoneCode && EXCHANGE_COMPLETION_CODES.has(milestoneCode)) {
    sendAgentEmail({
      to: tx.assignedUser.email,
      kind: "milestone_progressor",
      userId: tx.assignedUser.id,
      agencyId: tx.agencyId,
      transactionId,
      subject: `Client confirmed: "${milestoneLabel}" at ${tx.propertyAddress}`,
      // Internal notification to the progressor — from Sales Progressor, not the
      // agency (the agency sender is reserved for client-facing mail).
      text: [
        `Hi ${extractFirstName(tx.assignedUser.name)},`,
        "",
        `${contactName} has just confirmed "${milestoneLabel}" on ${tx.propertyAddress} via their portal.`,
        "",
        `View file: ${dashUrl}`,
      ].join("\n"),
      html: `<!DOCTYPE html><html><body style="font-family:-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#1a1d29;background:#fff">
<p style="margin:0 0 20px;font-size:15px">Hi ${extractFirstName(tx.assignedUser.name)},</p>
<div style="margin:0 0 24px;padding:16px 20px;background:#F8F9FB;border-radius:12px">
  <p style="margin:0 0 4px;font-size:13px;color:#8b91a3">${tx.propertyAddress}</p>
  <p style="margin:0;font-size:15px;font-weight:600;color:#1a1d29">${contactName} confirmed "${milestoneLabel}"</p>
</div>
<p><a href="${dashUrl}" style="display:inline-block;background:#3B82F6;color:#fff;padding:12px 28px;border-radius:12px;text-decoration:none;font-weight:700;font-size:14px">View file</a></p>
</body></html>`,
    }).catch(() => {});
  }

  const confirmingContact = tx.contacts.find((c) => c.id === contactId);
  const confirmingRole = confirmingContact?.roleType;

  // Dead-round recipient gate. Mirrors the queue-drain guard in
  // lib/email/outboundQueue.ts (reason "recipient_round_archived") and the
  // milestone-digest drain. A purchaser contact whose buyerRoundId no longer
  // matches the file's active round is a superseded (fallen-through) buyer
  // after a relist: their contact row is deliberately LEFT INTACT so their old
  // link renders a friendly DeadRoundNotice, but they must NOT receive live
  // milestone emails about the new buyer's transaction. Before this guard the
  // synchronous portal-confirm fan-out (unlike the queued paths) had no round
  // filter, so a relisted file's old buyer was still emailed. Vendor and other
  // file-level contacts are unaffected — they survive across rounds by design.
  const isDeadRoundRecipient = (c: { roleType: string; buyerRoundId: string | null }) =>
    c.roleType === "purchaser" &&
    c.buyerRoundId !== null &&
    c.buyerRoundId !== tx.activeBuyerRoundId;

  const baseRichCopy = milestoneCode ? getMilestoneCopy(milestoneCode).emailCopy : null;
  // Command Centre copy overrides — merge saved scenario-scoped edits over the
  // code default, using the file's real tenure + purchase type.
  const richCopy =
    baseRichCopy && milestoneCode
      ? applyOverridesToEmailCopy(
          baseRichCopy,
          { tenure: normalizeTenure(tx.tenure), method: normalizeMethod(tx.purchaseType) },
          await getOverridesForCode(milestoneCode, tx.progressionBusinessId ? { progressionBusinessId: tx.progressionBusinessId } : { agencyId: tx.agencyId ?? null })
        )
      : baseRichCopy;

  if (richCopy) {
    // Compute event-date vars for portal-confirmed milestones (same logic as sendRichMilestoneEmails)
    const formattedPortalEventDate = eventDate
      ? new Date(eventDate).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : null;
    const portalEventDateVar = formattedPortalEventDate ? `, ${formattedPortalEventDate}` : "";
    const portalEventDateClause = formattedPortalEventDate
      ? `booked for ${formattedPortalEventDate}`
      : milestoneCode === "PM6" ? "a desktop valuation (no physical visit required)" : "";
    const isPortalDesktop = milestoneCode === "PM6" && !formattedPortalEventDate;
    const purchaserPhysicalNote = (milestoneCode === "PM6" && !isPortalDesktop)
      ? " Their primary concern is that it's worth enough to secure their loan. It's not a structural survey and won't flag problems with the condition of the property."
      : "";
    const vendorVisitNote = milestoneCode === "PM6"
      ? isPortalDesktop
        ? " No physical visit to the property is needed. The assessment is conducted remotely."
        : " A surveyor acting for the lender will visit to value the property. Access has been arranged, so nothing else for you to do right now."
      : "";
    // Mirrors the {completionDate} handling in sendRichMilestoneEmails —
    // see the comment there. Same fallback string so the portal-confirmed
    // and admin-confirmed exchange emails render identically when no
    // completion date is on record.
    const portalCompletionDateVar = tx.completionDate
      ? new Date(tx.completionDate).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : "a date to be confirmed";
    // {surveyorClause} — " with <firm>" on the survey-booked email when we know
    // who was booked (our quoted firm or a client-typed outside firm), else "".
    let surveyorClause = "";
    if (milestoneCode === "PM9") {
      const n = await getBookedSurveyorName(transactionId, tx.activeBuyerRoundId);
      if (n) surveyorClause = ` with ${n}`;
    }
    // {valuationNote} — mortgage-only paragraph on the buyer's survey-booked
    // email (cash buyers have no lender valuation to distinguish it from).
    const valuationNote = (milestoneCode === "PM9" && tx.purchaseType === "mortgage")
      ? " This is your own survey and is separate from your lender's valuation. The lender's valuation is primarily for their benefit, whereas your survey gives you a much more detailed picture of the property's condition."
      : "";
    // {attendClause} = " for <date>" on the PM6 buyer email (physical valuation).
    // Empty for desktop (which swaps in different sentences below). This var was
    // previously missing from this render path, leaving a literal "{attendClause}".
    const portalAttendClause = formattedPortalEventDate ? ` for ${formattedPortalEventDate}` : "";
    const portalVars = { address, eventDate: portalEventDateVar, eventDateClause: portalEventDateClause, attendClause: portalAttendClause, purchaserPhysicalNote, vendorVisitNote, completionDate: portalCompletionDateVar, surveyorClause, valuationNote };

    // Use the same per-recipient rich emails as the admin-confirmation flow.
    // This sends the correct copy to both sides — vendor gets their copy, purchaser gets theirs.
    const sideLog = new Map<"vendor" | "purchaser", { ids: string[]; subject: string; text: string; html: string }>();
    for (const c of tx.contacts) {
      if (!c.email || !c.portalToken) continue;
      // Superseded (fallen-through) buyer after a relist — never email them
      // about the live buyer's transaction.
      if (isDeadRoundRecipient(c)) continue;
      // Per-person step-confirmation pause (agent-set in Email settings). The
      // file-wide master (suppressPortalConfirmEmails) is checked by callers;
      // this skips just this contact when they're individually paused.
      if (c.stepConfirmPausedAt) continue;
      const recipientKey = c.roleType as "vendor" | "purchaser";
      const copy0 = richCopy[recipientKey];
      if (!copy0) continue;
      // Desktop valuation reads differently to buyer + seller (see helper).
      const copy = applyPm6Desktop(copy0, milestoneCode, recipientKey, isPortalDesktop);
      const greeting  = buildGreeting(c.name);
      const portalUrl = `${base}/portal/${c.portalToken}/progress`;
      const html      = richMilestoneEmailHtml({ greeting, copy, address, ctaUrl: portalUrl, progressorName, progressorEmail, serviceType, canReply: agencyCanReply, logo: { logoUrl: agencyLogoUrl, tileColor: agencyTileColor, scale: agencyLogoScale, align: agencyLogoAlign }, theme: agencyTheme, extraVars: { eventDate: portalEventDateVar, eventDateClause: portalEventDateClause, attendClause: portalAttendClause, purchaserPhysicalNote, vendorVisitNote, completionDate: portalCompletionDateVar, surveyorClause, valuationNote } });
      const subject   = interpolate(copy.subject, portalVars);
      const text      = [greeting, "", interpolate(copy.opening, portalVars), "", interpolate(copy.whatHappened, portalVars), ...(copy.whatNext ? ["", interpolate(copy.whatNext, portalVars)] : []), "", `${copy.action ?? "View your portal"}: ${portalUrl}`].join("\n");
      const sent = await trySendClientEmail({ to: c.email, subject, html, text, from: agencyEmailFrom, replyTo }, { transactionId, subject });
      if (!sent) continue; // don't record a "sent" row for a failed send
      const existing = sideLog.get(recipientKey);
      if (existing) { existing.ids.push(c.id); } else { sideLog.set(recipientKey, { ids: [c.id], subject, text, html }); }
    }
    for (const { ids, subject, text, html } of sideLog.values()) {
      logAutomatedEmail(transactionId, ids, subject, text, html, agencyEmailFrom).catch(() => {});
    }

    // Agent notification for portal-confirmed milestones — exchange + completion
    // only; routine steps are suppressed as inbox noise (2026-10-17, Ellis).
    const agentCopy = richCopy.vendorAgentPortal ?? richCopy.vendorAgent;
    if (tx.agentUser?.email && agentCopy && wantsEmail(tx.agentUser.id) && !!milestoneCode && EXCHANGE_COMPLETION_CODES.has(milestoneCode)) {
      const greeting = buildGreeting(tx.agentUser.name);
      const subject  = interpolate(agentCopy.subject, portalVars);
      const text     = [greeting, "", interpolate(agentCopy.whatHappened, portalVars)].join("\n");
      const html     = richMilestoneEmailHtml({ greeting, copy: agentCopy, address, ctaUrl: dashUrl, progressorName, progressorEmail, isProgressor: false, serviceType, extraVars: { eventDate: portalEventDateVar, eventDateClause: portalEventDateClause, purchaserPhysicalNote, vendorVisitNote, completionDate: portalCompletionDateVar, surveyorClause, valuationNote } });
      sendAgentEmail({ to: tx.agentUser.email, kind: "milestone_agent", userId: tx.agentUser.id, agencyId: tx.agencyId, transactionId, subject, html, text }).catch(() => {});
    }
  } else {
    // Fallback for milestones without structured emailCopy: generic thank-you to confirming
    // contact and generic progress update to the other side.
    if (confirmingContact?.email && confirmingContact.portalToken) {
      const portalUrl = `${base}/portal/${confirmingContact.portalToken}`;
      const confirmSubject = `Step confirmed: ${address}`;
      const confirmText = [
        buildGreeting(confirmingContact.name),
        ``,
        `Thanks for confirming the following step on your ${confirmingRole === "vendor" ? "sale" : "purchase"} at ${address}:`,
        ``,
        `  ✓ ${portalLabel}`,
        ``,
        `Your conveyancing is moving forward. We'll be in touch when there's something new to update you on.`,
        ``,
        `View your portal: ${portalUrl}`,
      ].join("\n");
      const confirmHtml = portalStepConfirmedHtml({
        firstName: greetingFirstName(confirmingContact.name),
        address,
        saleWord: confirmingRole === "vendor" ? "sale" : "purchase",
        stepLabel: portalLabel,
        portalUrl,
        logoBand: agencyLogoHeaderHtml({ logoUrl: agencyLogoUrl, tileColor: agencyTileColor, scale: agencyLogoScale, align: agencyLogoAlign }),
        theme: agencyTheme,
        studioTheme: agencyStudioTheme, identityName: agencyBrandName ?? undefined, logoUrl: agencyLogoUrl, tileColor: agencyTileColor,
      });
      const confirmSent = await trySendClientEmail({
        to: confirmingContact.email,
        subject: confirmSubject,
        text: confirmText,
        from: agencyEmailFrom,
        replyTo,
        html: confirmHtml,
      }, { transactionId, subject: confirmSubject });
      if (confirmSent) {
        logAutomatedEmail(transactionId, [confirmingContact.id], confirmSubject, confirmText, confirmHtml, agencyEmailFrom).catch(() => {});
      }
    }

    const otherSideRole = confirmingRole === "vendor" ? "purchaser" : "vendor";
    const otherSaleWord = otherSideRole === "vendor" ? "sale" : "purchase";
    // Name the step that was confirmed, using its ready-made other-side label
    // ("Seller instructed their solicitor" → "the seller instructed their
    // solicitor"), so the email says WHAT changed instead of a vague "there's
    // been a progress update". Falls back to the generic line for the few
    // steps with no other-side label. (Audit #9.)
    const otherLabelRaw = milestoneCode ? getMilestoneCopy(milestoneCode).labelOther : undefined;
    const otherStep = otherLabelRaw ? `the ${otherLabelRaw.charAt(0).toLowerCase()}${otherLabelRaw.slice(1)}` : null;
    const otherUpdateText = otherStep
      ? `There's an update on your ${otherSaleWord} at ${address}: ${otherStep}. Log in to see the latest.`
      : `There's been a progress update on your ${otherSaleWord} at ${address}. Log in to see the latest.`;
    const otherUpdateHtml = otherStep
      ? `There's an update on your ${otherSaleWord} at <strong>${address}</strong>: ${otherStep}. Log in to see the latest.`
      : `There's been a progress update on your ${otherSaleWord} at <strong>${address}</strong>. Log in to your portal to see the latest.`;
    const otherContacts = tx.contacts.filter(
      (c) => c.id !== contactId && c.roleType === otherSideRole && c.email && c.portalToken && c.portalEligible && !isDeadRoundRecipient(c)
    );
    const otherIds: string[] = [];
    let otherHtmlForLog = ""; // representative body (first contact) for the log row
    for (const other of otherContacts) {
      const portalUrl = `${base}/portal/${other.portalToken!}`;
      const otherText = [
        buildGreeting(other.name),
        ``,
        otherUpdateText,
        ``,
        `View your portal: ${portalUrl}`,
      ].join("\n");
      const otherHtml = portalEmailHtml({
        greeting: buildGreeting(other.name),
        body: otherUpdateHtml,
        ctaText: "View your portal",
        ctaUrl: portalUrl,
        theme: agencyTheme,
        eyebrow: address, headline: "Progress update",
        studioTheme: agencyStudioTheme, identityName: agencyBrandName ?? undefined, logoUrl: agencyLogoUrl, tileColor: agencyTileColor,
      });
      const otherSent = await trySendClientEmail({
        to: other.email!,
        subject: `Progress update: ${address}`,
        text: otherText,
        from: agencyEmailFrom,
        replyTo,
        html: otherHtml,
      }, { transactionId, subject: `Progress update: ${address}` });
      if (otherSent) { otherIds.push(other.id); if (!otherHtmlForLog) otherHtmlForLog = otherHtml; }
    }
    if (otherIds.length > 0) {
      logAutomatedEmail(transactionId, otherIds, `Progress update: ${address}`, otherUpdateText, otherHtmlForLog, agencyEmailFrom).catch(() => {});
    }
  }

  // Push notifications — build milestone-specific messages
  const short = tx.propertyAddress.split(",")[0];
  const isExchange   = milestoneCode === "VM19" || milestoneCode === "PM26";
  const isCompletion = milestoneCode === "VM20" || milestoneCode === "PM27";
  const isReadyToExchange = milestoneCode === "VM18" || milestoneCode === "PM25";

  // Confirming-contact fallback keeps a personal "thanks" voice; other-
  // contacts fallback uses the more neutral "one step closer" frame. The
  // exchange / completion / ready-to-exchange / date-confirmed branches all
  // unify with the agent-flow strings per Flag 2 of the voice-check doc.
  let confirmTitle = "Thanks for confirming!";
  let confirmBody  = `We've recorded your update for ${short}.`;
  let otherTitle   = "Milestone completed";
  let otherBody    = `${milestoneLabel} confirmed for ${short}.`;

  if (isExchange) {
    confirmTitle = "Contracts exchanged!";
    confirmBody  = `Contracts have been exchanged on ${short}. Congratulations!`;
    otherTitle   = "Contracts exchanged!";
    otherBody    = `Contracts have been exchanged on ${short}. Congratulations!`;
  } else if (isCompletion) {
    confirmTitle = "Completion confirmed!";
    confirmBody  = `Your ${confirmingRole === "vendor" ? "sale" : "purchase"} of ${short} is complete. Congratulations!`;
    otherTitle   = "Completion confirmed!";
    otherBody    = confirmBody; // per-recipient below for completion (each side gets its own word)
  } else if (isReadyToExchange) {
    confirmTitle = "Ready to exchange";
    confirmBody  = `${short} is ready for exchange. Contracts haven't been exchanged yet.`;
    otherTitle   = "Ready to exchange";
    otherBody    = `${short} is ready for exchange. Contracts haven't been exchanged yet.`;
  } else if (eventDate) {
    const fmtDate = new Date(eventDate).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
    confirmTitle = `${milestoneLabel} confirmed`;
    confirmBody  = `${short} · Scheduled for ${fmtDate}`;
    otherTitle   = `${milestoneLabel} confirmed`;
    otherBody    = `${short} · Scheduled for ${fmtDate}`;
  }

  if (confirmingContact?.portalToken) {
    pushToContact(contactId, {
      title: confirmTitle,
      body:  confirmBody,
      url: `${base}/portal/${confirmingContact.portalToken}/progress`,
    }).catch(() => {});
  }

  const otherPushContacts = tx.contacts.filter(
    (c) => c.id !== contactId && (c.roleType === "vendor" || c.roleType === "purchaser") && c.portalToken && !isDeadRoundRecipient(c)
  );
  for (const other of otherPushContacts) {
    pushToContact(other.id, {
      title: otherTitle,
      body:  isCompletion
        ? `Your ${other.roleType === "vendor" ? "sale" : "purchase"} of ${short} is complete. Congratulations!`
        : otherBody,
      url: `${base}/portal/${other.portalToken!}/progress`,
    }).catch(() => {});
  }
}

// Called from confirmMilestoneAction — emails all vendor/purchaser contacts when
// the progressor/agent confirms any milestone, regardless of which side it's on.
//
// ── Bilateral hand-off parameters ────────────────────────────────────────
// confirmerRoute    — derived from session.user.role at the caller via
//                     roleToConfirmerRoute(). Feeds the source-aware digest
//                     heading (who confirmed this step). Undefined for
//                     non-bilateral codes.
// handoffDirection  — computed by the caller via computeHandoffDirection()
//                     + isBilateralCounterpartComplete(). Drives first-actor
//                     suppression on paired milestones (so the side that just
//                     acted isn't emailed twice). Undefined for non-bilateral
//                     codes.
export async function sendAdminMilestoneNotificationToPortal(
  transactionId: string,
  milestoneCode: string,
  eventDate?: string | null,
  confirmerId?: string,
  confirmerRoute?: ConfirmerRoute,
  handoffDirection?: HandoffDirection,
  signedInPerson?: boolean,
  // Slice 3: per-recipient skip set, threaded to sendRichMilestoneEmails. Default
  // undefined => unchanged for every existing (agent + portal) caller.
  skipRecipientContactIds?: string[],
  reviewedBooking?: BookingAudience,
): Promise<void> {
  const booking = reviewedBooking ?? ((milestoneCode === "PM6" || milestoneCode === "PM9")
    ? await bookingAudience(prisma, transactionId) : undefined);
  if (booking === null) return;
  // 2026-05-29: delegation to sendExchangeCompletionPack removed. The
  // FINAL VM19/PM26 skeletons were dead code under the old delegation.
  // Now VM19/PM26 take the normal sendRichMilestoneEmails path (which
  // applies the queue-bypass + staleness rules in
  // exchange-completion-rules.ts). The completion-pack ("what to expect
  // on completion day") is scheduled separately via
  // scheduleOrSendCompletionPack from the agent and portal call sites.

  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId, ...(booking && { AND: { activeBuyerRoundId: booking.buyerRoundId } }) },
    select: {
      propertyAddress: true,
      completionDate: true,
      agencyId: true,
      serviceType: true,
      activeBuyerRoundId: true,
      assignedUser: { select: { name: true } },
      agentUser: { select: { name: true } },
      contacts: {
        where: { roleType: { in: ["vendor", "purchaser"] }, portalEligible: true,
          ...(booking && { id: { in: booking.recipientIds } }) },
        select: { id: true, name: true, email: true, roleType: true, buyerRoundId: true, portalToken: true, portalEligible: true },
      },
    },
  });
  if (!tx) return;

  // Send from the agency's authenticated address, Reply-To matching (founder
  // decision 2026-08-17).
  const { from: agencyEmailFrom, replyTo, canReply: agencyCanReply, logoUrl: agencyLogoUrl, tileColor: agencyTileColor, scale: agencyLogoScale, align: agencyLogoAlign, theme: agencyTheme, studioTheme: agencyStudioTheme, brandName: agencyBrandName } = await resolveAgencySenderForTransaction(transactionId);
  const logoBand = agencyLogoHeaderHtml({ logoUrl: agencyLogoUrl, tileColor: agencyTileColor, scale: agencyLogoScale, align: agencyLogoAlign });

  // Use per-recipient rich email when available
  const milestoneCopy = getMilestoneCopy(milestoneCode);
  if (milestoneCopy.emailCopy) {
    // Signed-in-person variant (critique #3): on the returned step (VM17/PM23), swap
    // the client (vendor/purchaser) copy for the "signed and held on file" bodies;
    // the agent/progressor copies are left as-is. Normal flow untouched.
    let effectiveCopy = milestoneCopy.emailCopy;
    if (signedInPerson && (milestoneCode === "VM17" || milestoneCode === "PM23")) {
      const v = CONTRACT_SIGNED_IN_PERSON[milestoneCode];
      effectiveCopy = { ...milestoneCopy.emailCopy, vendor: v.vendor, purchaser: v.purchaser };
    }
    await sendRichMilestoneEmails(transactionId, milestoneCode, effectiveCopy, confirmerId, eventDate, confirmerRoute, handoffDirection, skipRecipientContactIds, booking);
    return;
  }

  const base = process.env.NEXTAUTH_URL ?? "";
  const address = tx.propertyAddress;
  const portalLabel = milestoneCopy.label;
  const isCompletion = milestoneCode === "VM20" || milestoneCode === "PM27";
  const isReadyToExchange = milestoneCode === "VM18" || milestoneCode === "PM25";

  const dateStr = eventDate
    ? new Date(eventDate).toLocaleDateString("en-GB", {
        weekday: "long", day: "numeric", month: "long", year: "numeric",
      })
    : null;

  const sideLog = new Map<string, { ids: string[]; subject: string; text: string; html: string }>();

  for (const c of tx.contacts) {
    if (booking && skipRecipientContactIds?.includes(c.id)) continue;
    if (!c.email || !c.portalToken) continue;
    // Dead-round guard: don't send this synchronous milestone fallback to a
    // superseded previous-round buyer. (This branch is currently unreachable —
    // every live code has emailCopy and takes the rich path — but guard it so a
    // future code shipped without emailCopy can't leak.)
    if (!isActiveRoundContact(c, tx.activeBuyerRoundId)) continue;

    const saleWord = c.roleType === "vendor" ? "sale" : "purchase";
    const firstName = greetingFirstName(c.name);
    const portalUrl = `${base}/portal/${c.portalToken}/progress`;

    let subject: string;
    let headline: string;
    let intro: string;
    let stepLabel: string | null = null;
    let stepDate: string | null = null;

    if (isCompletion) {
      const completionDateStr = tx.completionDate
        ? new Date(tx.completionDate).toLocaleDateString("en-GB", {
            weekday: "long", day: "numeric", month: "long", year: "numeric",
          })
        : null;
      subject = `Your ${saleWord} has completed: ${address}`;
      headline = saleWord === "sale" ? "Sale complete!" : "Purchase complete!";
      intro = `Congratulations. Your ${saleWord} at <strong>${address}</strong> has completed${completionDateStr ? ` on <strong>${completionDateStr}</strong>` : ""}. The keys have been handed over and funds transferred.`;
    } else if (isReadyToExchange) {
      subject = `Ready to exchange: ${address}`;
      headline = "Ready to exchange";
      intro = `Your solicitor has confirmed everything is in place for your ${saleWord} at <strong>${address}</strong>. Exchange of contracts is imminent.`;
    } else if (dateStr) {
      subject = `Date confirmed: ${address}`;
      headline = "Date confirmed";
      intro = `A date has been confirmed for your ${saleWord} at <strong>${address}</strong>.`;
      stepLabel = portalLabel;
      stepDate = dateStr;
    } else {
      subject = `Progress update: ${address}`;
      headline = "Progress update";
      intro = `Your ${saleWord} at <strong>${address}</strong> is moving forward.`;
      stepLabel = portalLabel;
    }

    const html = portalProgressEmailHtml({ firstName, address, headline, intro, stepLabel, stepDate, portalUrl, logoBand, theme: agencyTheme, studioTheme: agencyStudioTheme, identityName: agencyBrandName ?? undefined, logoUrl: agencyLogoUrl, tileColor: agencyTileColor });
    const lines = [`Hi ${firstName},`, "", intro.replace(/<[^>]+>/g, ""), ""];
    if (stepLabel) lines.push(`  ✓ ${stepLabel}${stepDate ? `: ${stepDate}` : ""}`, "");
    lines.push(`View your portal: ${portalUrl}`);

    const sent = await trySendClientEmail({ to: c.email, subject, text: lines.join("\n"), html, from: agencyEmailFrom, replyTo }, { transactionId, subject });
    if (!sent) continue; // don't record a "sent" row for a failed send

    // Track per-role for activity log (first contact per role provides the representative body)
    const roleKey = c.roleType === "vendor" ? "vendor" : "purchaser";
    const existing = sideLog.get(roleKey);
    if (existing) {
      existing.ids.push(c.id);
    } else {
      sideLog.set(roleKey, { ids: [c.id], subject, text: lines.join("\n"), html });
    }
  }

  for (const { ids, subject, text, html } of sideLog.values()) {
    logAutomatedEmail(transactionId, ids, subject, text, html, agencyEmailFrom).catch(() => {});
  }
}

export function portalProgressEmailHtml({ firstName, address, headline, intro, stepLabel, stepDate, portalUrl, logoBand = "", theme = resolveEmailTheme(null), studioTheme, identityName, logoUrl, tileColor }: {
  firstName: string; address: string; headline: string; intro: string;
  stepLabel: string | null; stepDate: string | null; portalUrl: string; logoBand?: string; theme?: EmailTheme;
  studioTheme?: StudioTheme; identityName?: string; logoUrl?: string | null; tileColor?: string | null;
}) {
  // Customised agency/business → full studio render (preview == received). Default
  // (no studioTheme) keeps the legacy hand-rolled email below, byte-for-byte.
  if (studioTheme && identityName) {
    const blocks: Array<{ label?: string | null; html: string }> = [{ html: intro }];
    if (stepLabel) blocks.push({ label: "Step completed", html: stepDate ? `${stepLabel} &middot; ${stepDate}` : stepLabel });
    return renderStudioEmail(studioTheme, {
      eyebrow: address, headline, greeting: `Hi ${firstName},`, blocks,
      cta: { label: "View your portal", url: portalUrl },
      trailingHtml: `<p style="margin:0;font-size:13px;color:#6b7280">If you have any questions, please contact your sales progressor.</p>`,
    }, { identityName, logoUrl: logoUrl ?? null, tileColor: tileColor ?? null });
  }
  const stepBlock = stepLabel ? `
  <div style="margin:0 0 24px;padding:14px 18px;background:#F0FDF4;border-left:3px solid #10B981;border-radius:8px">
    <p style="margin:0 0 3px;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#10B981">Step completed</p>
    <p style="margin:0;font-size:14px;font-weight:600;color:#1a1d29">${stepLabel}</p>
    ${stepDate ? `<p style="margin:4px 0 0;font-size:13px;color:#4a5162">${stepDate}</p>` : ""}
  </div>` : "";

  return `<!DOCTYPE html><html><body style="font-family:-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:0;color:#1a1d29;background:#fff">${logoBand}
<div style="background:${theme.headerBg};padding:32px 32px 28px;border-radius:${theme.bandRadius}">
  <p style="margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${tone(theme.headerText, "rgba(255,255,255,0.75)", "rgba(0,0,0,0.55)")}">${address}</p>
  <h1 style="margin:0;font-size:20px;font-weight:700;color:${theme.headerText};line-height:1.3">${headline}</h1>
</div>
<div style="padding:28px 32px">
  <p style="margin:0 0 20px;font-size:15px">Hi ${firstName},</p>
  <p style="margin:0 0 ${stepLabel ? "20px" : "28px"};font-size:14px;line-height:1.6;color:#4a5162">${intro}</p>
  ${stepBlock}
  <p style="margin:0 0 24px">
    <a href="${portalUrl}" style="display:inline-block;background:${theme.buttonBg};color:${theme.buttonText};padding:13px 28px;border-radius:12px;text-decoration:none;font-weight:700;font-size:14px">View your portal</a>
  </p>
  <p style="margin:0;font-size:12px;color:#8b91a3">If you have any questions, please contact your sales progressor.</p>
</div>
</body></html>`;
}

export function portalStepConfirmedHtml({ firstName, address, saleWord, stepLabel, portalUrl, logoBand = "", theme = resolveEmailTheme(null), studioTheme, identityName, logoUrl, tileColor }: {
  firstName: string; address: string; saleWord: string; stepLabel: string; portalUrl: string; logoBand?: string; theme?: EmailTheme;
  studioTheme?: StudioTheme; identityName?: string; logoUrl?: string | null; tileColor?: string | null;
}) {
  // Customised agency/business → full studio render; default keeps legacy below.
  if (studioTheme && identityName) {
    return renderStudioEmail(studioTheme, {
      eyebrow: address, headline: "Step confirmed", greeting: `Hi ${firstName},`,
      blocks: [
        { html: `Thanks for confirming the following step on your ${saleWord}:` },
        { label: "Confirmed", html: stepLabel },
        { html: "Your conveyancing is moving forward. We'll be in touch when there's something new to update you on." },
      ],
      cta: { label: "View your portal", url: portalUrl },
      trailingHtml: `<p style="margin:0;font-size:13px;color:#6b7280">If you have any questions, please contact your sales progressor.</p>`,
    }, { identityName, logoUrl: logoUrl ?? null, tileColor: tileColor ?? null });
  }
  return `<!DOCTYPE html><html><body style="font-family:-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:0;color:#1a1d29;background:#fff">${logoBand}
<div style="background:${theme.headerBg};padding:32px 32px 28px;border-radius:${theme.bandRadius}">
  <p style="margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${tone(theme.headerText, "rgba(255,255,255,0.75)", "rgba(0,0,0,0.55)")}">${address}</p>
  <h1 style="margin:0;font-size:20px;font-weight:700;color:${theme.headerText};line-height:1.3">Step confirmed</h1>
</div>
<div style="padding:28px 32px">
  <p style="margin:0 0 20px;font-size:15px">Hi ${firstName},</p>
  <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#4a5162">Thanks for confirming the following step on your ${saleWord}:</p>
  <div style="margin:0 0 24px;padding:14px 18px;background:#F0FDF4;border-left:3px solid #10B981;border-radius:8px;display:flex;align-items:center;gap:12px">
    <span style="font-size:16px;color:#10B981;flex-shrink:0">✓</span>
    <span style="font-size:14px;font-weight:600;color:#1a1d29">${stepLabel}</span>
  </div>
  <p style="margin:0 0 28px;font-size:14px;line-height:1.6;color:#4a5162">Your conveyancing is moving forward. We'll be in touch when there's something new to update you on.</p>
  <p style="margin:0 0 24px">
    <a href="${portalUrl}" style="display:inline-block;background:${theme.buttonBg};color:${theme.buttonText};padding:13px 28px;border-radius:12px;text-decoration:none;font-weight:700;font-size:14px">View your portal</a>
  </p>
  <p style="margin:0;font-size:12px;color:#8b91a3">If you have any questions, please contact your sales progressor.</p>
</div>
</body></html>`;
}

export function portalEmailHtml({ greeting, body, ctaText, ctaUrl, theme = resolveEmailTheme(null), eyebrow, headline, studioTheme, identityName, logoUrl, tileColor, richBody }: {
  greeting: string; body: string; ctaText: string; ctaUrl: string; theme?: EmailTheme;
  eyebrow?: string | null; headline?: string; studioTheme?: StudioTheme; identityName?: string; logoUrl?: string | null; tileColor?: string | null;
  // richBody: the body already contains block markup (<p>, <ul>) — inject it raw
  // via the renderer's escape hatch instead of wrapping a single styled block.
  richBody?: boolean;
}) {
  // Customised agency/business → full studio render; default keeps legacy below.
  if (studioTheme && identityName) {
    return renderStudioEmail(studioTheme, {
      eyebrow: eyebrow ?? null,
      headline: headline ?? "Update",
      greeting,
      blocks: richBody ? [] : [{ html: body }],
      bodyHtml: richBody ? body : undefined,
      cta: { label: ctaText, url: ctaUrl },
    }, { identityName, logoUrl: logoUrl ?? null, tileColor: tileColor ?? null });
  }
  return `<!DOCTYPE html><html><body style="font-family:-apple-system,sans-serif;max-width:560px;margin:0 auto;padding:32px 24px;color:#1a1d29;background:#fff">
<p style="margin:0 0 16px">${greeting}</p>
<p style="margin:0 0 24px;line-height:1.6;color:#4a5162">${body}</p>
<p><a href="${ctaUrl}" style="display:inline-block;background:${theme.buttonBg};color:${theme.buttonText};padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">${ctaText}</a></p>
<p style="margin:24px 0 0;font-size:12px;color:#8b91a3">If you have any questions, just reply to this email.</p>
</body></html>`;
}

// ─── Rich per-recipient milestone email renderer ─────────────────────────────
// Used when a milestone has emailCopy defined. Falls back to the generic
// portalProgressEmailHtml path when emailCopy is absent.

function interpolate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`);
}

// "Thursday 13th August 2026" — warmer for customer copy than the clinical
// "Thursday, 13 August 2026" that toLocaleDateString spits out. Only used
// by attendClause so far (PM6 buyer email).
function formatWeekdayOrdinal(date: Date): string {
  const weekday = date.toLocaleDateString("en-GB", { weekday: "long" });
  const day = date.getDate();
  const month = date.toLocaleDateString("en-GB", { month: "long" });
  const year = date.getFullYear();
  const suffix =
    day % 100 >= 11 && day % 100 <= 13
      ? "th"
      : day % 10 === 1
        ? "st"
        : day % 10 === 2
          ? "nd"
          : day % 10 === 3
            ? "rd"
            : "th";
  return `${weekday} ${day}${suffix} ${month} ${year}`;
}

export function richMilestoneEmailHtml({
  greeting,
  copy,
  address,
  ctaUrl,
  progressorName,
  progressorEmail,
  isProgressor = false,
  serviceType,
  canReply = true,
  whatsappNumber,
  extraVars,
  logo,
  theme = resolveEmailTheme(null),
  studioTheme,
  identityName,
}: {
  greeting: string;
  copy: RecipientEmailCopy;
  address: string;
  ctaUrl: string;
  progressorName: string;
  progressorEmail: string;
  isProgressor?: boolean;
  serviceType?: string;
  canReply?: boolean;
  whatsappNumber?: string;
  extraVars?: Record<string, string>;
  logo?: { logoUrl?: string | null; tileColor?: string | null; scale?: LogoScale | null; align?: LogoAlign | null };
  theme?: EmailTheme;
  studioTheme?: StudioTheme;
  identityName?: string;
}): string {
  const vars = { address, ...extraVars };
  // Client sends use the agency's brand button; the internal progressor copy keeps its blue.
  const ctaBg    = isProgressor ? "#3B82F6" : theme.buttonBg;
  const ctaText  = isProgressor ? "#fff" : theme.buttonText;
  const ctaLabel = copy.action ?? "View portal";

  // ── Client send (vendor/purchaser): render through the studio renderer so the
  // full theme (fonts, header style, layout, accent button, footer) is applied —
  // "preview == what's received". Internal progressor + agent-dashboard copies
  // (no studioTheme passed) keep the legacy hand-rolled path below, unchanged.
  if (!isProgressor && studioTheme && identityName) {
    const blocks: Array<{ label?: string | null; html: string }> = [
      { html: `<strong style="font-weight:600">${interpolate(copy.opening, vars)}</strong>` },
      { html: interpolate(copy.whatHappened, vars) },
    ];
    if (copy.whatNext) blocks.push({ html: interpolate(copy.whatNext, vars) });
    const clientSig = serviceType === "self_managed"
      ? (canReply ? `<p style="margin:0;font-size:13px;color:#6b7280">Questions? Just reply to this email.</p>` : "")
      : whatsappNumber
        ? `<p style="margin:0 0 10px;font-size:13px;color:#6b7280">Questions? Your progressor is <strong>${progressorName}</strong>.</p><a href="https://wa.me/${whatsappNumber}" style="display:inline-block;background:#25D366;color:#fff;padding:10px 20px;border-radius:10px;text-decoration:none;font-weight:700;font-size:13px">Message me on WhatsApp</a>`
        : `<p style="margin:0;font-size:13px;color:#6b7280">Questions? Your progressor is <strong>${progressorName}</strong>.</p>`;
    return renderStudioEmail(studioTheme, {
      eyebrow: address,
      headline: interpolate(copy.heroLabel, vars),
      greeting,
      blocks,
      cta: copy.action ? { label: ctaLabel, url: ctaUrl } : null,
      trailingHtml: clientSig || null,
      preheaderText: "A step just moved forward. Here's where things are up to.",
    }, { identityName, logoUrl: logo?.logoUrl ?? null, tileColor: logo?.tileColor ?? null });
  }

  // Agency logo band (Option B: colour-matched full-width band above the coral
  // hero). Client sends only; progressor sends stay unbranded.
  const logoBand = isProgressor || !logo?.logoUrl
    ? ""
    : agencyLogoHeaderHtml({ logoUrl: logo.logoUrl, tileColor: logo.tileColor, scale: logo.scale, align: logo.align });

  const whatNextBlock = copy.whatNext
    ? `<p style="margin:0 0 24px;font-size:14px;line-height:1.7;color:#4a5162">${interpolate(copy.whatNext, vars)}</p>`
    : "";

  const signatureBlock = isProgressor
    ? `<p style="margin:0;font-size:12px;color:#8b91a3">Sales Progressor system: ${address}</p>`
    : serviceType === "self_managed"
      ? (canReply ? `<p style="margin:0;font-size:13px;color:#4a5162">Questions? Just reply to this email.</p>` : "")
      : whatsappNumber
        ? `<p style="margin:0 0 12px;font-size:13px;color:#4a5162">Questions? Your progressor is <strong>${progressorName}</strong>.</p>
           <a href="https://wa.me/${whatsappNumber}" style="display:inline-flex;align-items:center;gap:8px;background:#25D366;color:#fff;padding:10px 20px;border-radius:10px;text-decoration:none;font-weight:700;font-size:13px">
             <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="#fff"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
             Message me on WhatsApp
           </a>`
        : `<p style="margin:0;font-size:13px;color:#4a5162">Questions? Your progressor is <strong>${progressorName}</strong>.</p>`;

  return `<!DOCTYPE html><html><body style="font-family:-apple-system,BlinkMacSystemFont,sans-serif;max-width:560px;margin:0 auto;padding:0;color:#1a1d29;background:#fff">${preheader("A step just moved forward. Here's where things are up to.")}${logoBand}
<div style="background:${theme.headerBg};padding:32px 32px 28px;border-radius:${theme.bandRadius}">
  <p style="margin:0 0 4px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${tone(theme.headerText, "rgba(255,255,255,0.75)", "rgba(0,0,0,0.55)")}">${address}</p>
  <h1 style="margin:0;font-size:20px;font-weight:700;color:${theme.headerText};line-height:1.3">${interpolate(copy.heroLabel, vars)}</h1>
</div>
<div style="padding:28px 32px">
  <p style="margin:0 0 16px;font-size:15px">${greeting}</p>
  <p style="margin:0 0 16px;font-size:14px;font-weight:600;color:#1a1d29;line-height:1.5">${interpolate(copy.opening, vars)}</p>
  <p style="margin:0 0 ${copy.whatNext ? "20px" : "28px"};font-size:14px;line-height:1.7;color:#4a5162">${interpolate(copy.whatHappened, vars)}</p>
  ${whatNextBlock}
  ${copy.action ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 28px"><tr><td bgcolor="${ctaBg}" style="border-radius:12px;background:${ctaBg}"><a href="${ctaUrl}" style="display:inline-block;color:${ctaText};padding:13px 28px;border-radius:12px;text-decoration:none;font-weight:700;font-size:14px">${ctaLabel}</a></td></tr></table>` : ""}
  ${signatureBlock}
</div>
</body></html>`;
}

// ── Bilateral hand-off direction computation ────────────────────────────
//
// Given a bilateral milestone code being confirmed now, determine whether
// the pair is firing in NATURAL order (first-actor first → "default") or
// REVERSED order (second-actor first → "inverse"). Returns undefined for
// non-bilateral codes — the assembler treats undefined as "no direction
// gating applies to this body".
//
// The rule:
//   - currentIsNaturalFirst = HANDOFF_DEFAULT_ACTOR[code] matches code's V/P prefix
//   - If currentIsNaturalFirst AND counterpart NOT complete: default (we're first, natural)
//   - If currentIsNaturalFirst AND counterpart IS complete:    inverse (we're catching up)
//   - If !currentIsNaturalFirst AND counterpart NOT complete: inverse (we went first)
//   - If !currentIsNaturalFirst AND counterpart IS complete:    default (natural completion)
//
// counterpartComplete is passed in by the caller (which already has the
// MilestoneCompletion row state for the file).
export function computeHandoffDirection(
  currentCode: string,
  counterpartComplete: boolean,
): HandoffDirection | undefined {
  const pairFirstActor = HANDOFF_DEFAULT_ACTOR[currentCode];
  if (!pairFirstActor) return undefined; // not a bilateral code
  const currentActedSide: "vendor" | "purchaser" =
    currentCode.startsWith("V") ? "vendor" : "purchaser";
  const currentIsNaturalFirst = pairFirstActor === currentActedSide;
  if (currentIsNaturalFirst) {
    return counterpartComplete ? "inverse" : "default";
  }
  return counterpartComplete ? "default" : "inverse";
}

// Look up whether a bilateral milestone's counterpart is already complete.
// Returns false for non-bilateral codes (the value is unused but the call
// shape is preserved for the caller).
export async function isBilateralCounterpartComplete(
  transactionId: string,
  currentCode: string,
  // Phase 1 commit 5 — when provided, scopes the counterpart lookup so a
  // previous round's completed PM doesn't get mistaken for the CURRENT
  // round's state. Required for any portal call where multiple rounds may
  // exist on the same tx. Optional for legacy agent-action callers — for
  // pre-relist tx state (one round, single row per def) the unscoped read
  // returns the same row, so behaviour is unchanged.
  scope?: MilestoneScope,
): Promise<boolean> {
  const counterCode = BILATERAL_PAIR_OF[currentCode];
  if (!counterCode) return false;
  const counterDef = await prisma.milestoneDefinition.findFirst({
    where: { code: counterCode },
    select: { id: true },
  });
  if (!counterDef) return false;
  const completion = await prisma.milestoneCompletion.findFirst({
    where: {
      transactionId,
      milestoneDefinitionId: counterDef.id,
      ...(scope ? milestoneScopeWhere(scope) : {}),
    },
    select: { state: true },
  });
  return completion?.state === "complete";
}

// Map session.user.role → ConfirmerRoute. Used by callers of
// sendAdminMilestoneNotificationToPortal to derive the route that the
// assembler needs. The portal-confirm path passes "client_portal"
// directly (no role lookup needed — only clients reach that path).
//
// Role taxonomy (from CLAUDE.md):
//   director / negotiator / viewer       → customer agency staff → "agent"
//   sales_progressor / admin / superadmin → internal staff      → "sales_progressor"
export function roleToConfirmerRoute(
  role: string | undefined,
): ConfirmerRoute | undefined {
  if (!role) return undefined;
  if (role === "director" || role === "negotiator" || role === "viewer") {
    return "agent";
  }
  if (role === "sales_progressor" || role === "admin" || role === "superadmin") {
    return "sales_progressor";
  }
  return undefined;
}

// Builds and sends all per-recipient emails for a milestone that has emailCopy defined.
// Returns true if emails were sent, false if emailCopy is absent (caller uses fallback).
async function sendRichMilestoneEmails(
  transactionId: string,
  milestoneCode: string,
  emailCopy: MilestoneEmailCopy,
  confirmerId?: string,
  eventDate?: string | null,
  // ── Bilateral hand-off plumbing (optional) ───────────────────────────
  // confirmerRoute    — bilateral acted-side route (client_portal / agent / SP);
  //                     feeds the source-aware digest heading.
  // handoffDirection  — bilateral hand-off direction ("default" / "inverse");
  //                     drives first-actor suppression on paired milestones.
  // Callers (confirmMilestoneAction) leave them undefined for non-bilateral
  // milestones.
  confirmerRoute?: ConfirmerRoute,
  handoffDirection?: HandoffDirection,
  // Completion-package slice 3: contacts the caller has ALREADY covered another way
  // (the MCP per-recipient matrix sends them a SHORT notice / holds / suppresses), so
  // they must NOT receive the full template. Default undefined => no skip => every
  // existing caller (agent + portal + Reminders) is unchanged.
  skipRecipientContactIds?: string[],
  booking?: BookingAudience,
): Promise<boolean> {
  // Out-of-order guard (agent-direct confirm path — mirrors releaseProvisionalBooking
  // for the tray path): if the mortgage offer (PM11) is already confirmed, a lender
  // valuation (PM6) email now would land AFTER the offer email and contradict it, so
  // record the step (done by completeMilestone) but send NO client emails.
  if (milestoneCode === "PM6" && (await isMortgageOfferConfirmed(transactionId, booking?.buyerRoundId))) {
    await prisma.outboundMessage.create({
      data: {
        transactionId,
        type: "internal_note",
        contactIds: [],
        content: "Lender valuation recorded. No client update sent, as the mortgage offer was already confirmed.",
        createdById: confirmerId ?? null,
      },
    }).catch(() => {});
    return false;
  }

  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId, ...(booking && { AND: { activeBuyerRoundId: booking.buyerRoundId } }) },
    select: {
      propertyAddress: true,
      serviceType: true,
      agencyId: true,
      // tenure + purchaseType drive the per-scenario copy overrides and the
      // mortgage-only valuation notes. Nullable on the schema.
      tenure: true,
      purchaseType: true,
      // Picks the email-copy override layer (business vs agency/SP-default).
      progressionBusinessId: true,
      // Added 2026-05-29: needed for the staleness check on the four
      // exchange/completion codes (VM19/PM26/VM20/PM27) — see
      // isExchangeCompletionStale in exchange-completion-rules.ts.
      expectedExchangeDate: true,
      completionDate: true,
      // Step-confirmation email controls (Email settings drawer). Honoured
      // here on the agent-confirm path exactly as on the portal-confirm path —
      // previously only the portal path checked them, so an agent ticking a
      // step emailed clients whose toggles were off. (Founder-approved fix,
      // 2026-09-23.)
      suppressPortalConfirmEmails: true,
      activeBuyerRoundId: true,
      agency: { select: { stepConfirmEmailsEnabled: true } },
      assignedUser: { select: { id: true, name: true, email: true } },
      agentUser: { select: { id: true, name: true, email: true } },
      contacts: {
        where: { roleType: { in: ["vendor", "purchaser"] }, portalEligible: true,
          ...(booking && { id: { in: booking.recipientIds } }) },
        select: { id: true, name: true, email: true, roleType: true, buyerRoundId: true, portalToken: true, portalEligible: true, stepConfirmPausedAt: true },
      },
    },
  });
  if (!tx) return false;

  // Command Centre copy overrides — merge any saved, scenario-scoped edits over
  // the code default before anything is interpolated/enqueued. Uses the file's
  // real tenure + purchase type to pick the most-specific saved version.
  const overrideRows = await getOverridesForCode(milestoneCode, tx.progressionBusinessId ? { progressionBusinessId: tx.progressionBusinessId } : { agencyId: tx.agencyId ?? null });
  const effectiveEmailCopy = applyOverridesToEmailCopy(
    emailCopy,
    { tenure: normalizeTenure(tx.tenure), method: normalizeMethod(tx.purchaseType) },
    overrideRows
  );

  // Contract-pack pair (VM7↔PM7): unlike the sequential reply/enquiry handoff
  // pairs, these auto-complete BOTH sides atomically (the completeMilestone
  // reflection), so there is never a separate second confirmation. The single
  // confirm must reach both sides from this code's own copy (which carries
  // both the vendor and purchaser blocks), and the sequential-handoff
  // direction + suppression — which assume the counterpart was already emailed
  // on an earlier confirm — must not apply here, or the second side is silently
  // dropped (the bug: a seller confirming "contract pack issued" never emailed
  // the buyer). The pair is deliberately NOT in AUTO_COUNTERPART_OF, so no
  // counterpart email fires to double anyone up.
  const isAtomicContractPack = milestoneCode === "VM7" || milestoneCode === "PM7";
  const effectiveHandoffDirection = isAtomicContractPack ? undefined : handoffDirection;

  const base             = process.env.NEXTAUTH_URL ?? "";
  const address          = tx.propertyAddress;
  const serviceType      = tx.serviceType ?? undefined;
  // Day-to-day rule (founder, 2026-11-10): assigned progressor, else the agent.
  const progressorName   = tx.assignedUser?.name  ?? tx.agentUser?.name  ?? "Your sales progressor";
  const progressorEmail  = tx.assignedUser?.email ?? tx.agentUser?.email ?? "";
  // Send from the agency's authenticated address, Reply-To matching (founder
  // decision 2026-08-17). Was the SP default with a personal progressor Reply-To.
  const { from: agencyEmailFrom, replyTo, canReply: agencyCanReply, logoUrl: agencyLogoUrl, tileColor: agencyTileColor, scale: agencyLogoScale, align: agencyLogoAlign, theme: agencyTheme, studioTheme: agencyStudioTheme, brandName: agencyBrandName } = await resolveAgencySenderForTransaction(transactionId);
  const dashUrl          = `${base}/agent/transactions/${transactionId}`;

  // Compute event-date interpolation vars for milestones that capture a date (PM6, PM9)
  const formattedEventDate = eventDate
    ? new Date(eventDate).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    : null;
  // Ordinal form ("Thursday 13th August 2026") for customer-facing sentences
  // where "on Thursday, 13 August 2026" reads clinical. Used by {attendClause}.
  const formattedEventDateOrdinal = eventDate
    ? formatWeekdayOrdinal(new Date(eventDate))
    : null;
  // {eventDate} — " on Monday, 7 May 2026" prefix or "" (used in PM9 opening/whatHappened)
  const eventDateVar = formattedEventDate ? `, ${formattedEventDate}` : "";
  // {eventDateClause} — full descriptive clause for PM6 (physical vs desktop valuation)
  const eventDateClause = formattedEventDate
    ? `booked for ${formattedEventDate}`
    : milestoneCode === "PM6" ? "a desktop valuation (no physical visit required)" : "";
  // {attendClause} — " for <date>" on the PM6 buyer email (physical valuation);
  // "" for desktop (which swaps in different sentences below).
  void formattedEventDateOrdinal;
  const attendClause = formattedEventDate
    ? ` for ${formattedEventDate}`
    : "";
  // {surveyorClause} — " with <firm>" on the survey-booked email, else "".
  let surveyorClause = "";
  if (milestoneCode === "PM9") {
    const n = await getBookedSurveyorName(transactionId, booking?.buyerRoundId);
    if (n) surveyorClause = ` with ${n}`;
  }
  // {valuationNote} — mortgage-only paragraph on the buyer's survey-booked email.
  const valuationNote = (milestoneCode === "PM9" && tx.purchaseType === "mortgage")
    ? " This is your own survey and is separate from your lender's valuation. The lender's valuation is primarily for their benefit, whereas your survey gives you a much more detailed picture of the property's condition."
    : "";
  const isDesktop = milestoneCode === "PM6" && !formattedEventDate;
  const purchaserPhysicalNote = (milestoneCode === "PM6" && !isDesktop)
    ? " Their primary concern is that it's worth enough to secure their loan. It's not a structural survey and won't flag problems with the condition of the property."
    : "";
  const vendorVisitNote = milestoneCode === "PM6"
    ? isDesktop
      ? " No physical visit to the property is needed. The assessment is conducted remotely."
      : " A surveyor acting for the lender will visit to value the property. Access has been arranged, so nothing else for you to do right now."
    : "";
  // {completionDate} — referenced by VM19.vendorAgent ("Completion is set
  // for {completionDate}.") and any future exchange/completion copy that
  // needs the recorded completion date. tx.completionDate is loaded above
  // and is nullable: if unset, we render a soft fallback so the sentence
  // still scans. Without this var the interpolate() helper falls through
  // to the literal "{completionDate}" placeholder in the email body
  // (regression surfaced 2026-06-17 on the VM19 exchange-confirmed email).
  const completionDateVar = tx.completionDate
    ? new Date(tx.completionDate).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    : "a date to be confirmed";

  // Bilateral pair-complete suppression. See computeBilateralSuppressedRecipient
  // for the rule. When a bilateral milestone fires in INVERSE direction,
  // the side that acted on the counterpart is suppressed — they were
  // emailed when they confirmed and must not be re-notified now. Runs
  // BEFORE the enqueue so suppressed sides never get a queue row, exactly
  // as suppression ran before the send call pre-batching.
  const suppressedRecipient = computeBilateralSuppressedRecipient(milestoneCode, effectiveHandoffDirection);

  // Exchange/completion handling. The four codes VM19/PM26/VM20/PM27
  // use the shorter 60s delay through the queue (still feel discrete,
  // customer emails) AND respect a staleness rule: if the agent is
  // catching up well after the recorded date, the customer-facing email
  // is suppressed. Internal-audience emails (vendorAgent, progressor)
  // are never suppressed by either rule.
  const isExchangeCompletion = EXCHANGE_COMPLETION_CODES.has(milestoneCode);
  const customerSuppressedByStaleness = isExchangeCompletion && isExchangeCompletionStale(
    milestoneCode,
    { expectedExchangeDate: tx.expectedExchangeDate, completionDate: tx.completionDate },
  );

  // Vendor and purchaser contacts — enqueued for the 5-minute batching
  // window rather than sent synchronously, EXCEPT for the four exchange/
  // completion codes which always send immediately as discrete emails.
  // /api/cron/send-milestone-digests drains every 5 minutes: N=1 sends
  // the row's payload as-is (today's locked single-event copy); N>=2
  // assembles a digest (see lib/email/milestone-digest.ts). vendorAgent
  // + progressor sends below remain synchronous — those are internal-
  // audience and would change the working contract if deferred.
  for (const c of tx.contacts) {
    if (!c.email || !c.portalToken) continue;
    // Dead-round guard at source: never enqueue a milestone confirmation for a
    // superseded (fallen-through) buyer from a previous round. The queue drain
    // also rejects these (recipient_round_archived), but filtering here means we
    // never create the dead row at all.
    if (!isActiveRoundContact(c, tx.activeBuyerRoundId)) continue;
    // Slice 3: a recipient the caller has already covered a different way (MCP SHORT /
    // held / suppressed) is skipped here so they never also get the full template.
    if (skipRecipientContactIds?.includes(c.id)) continue;
    // Step-confirmation email toggles: the agency-wide master (director switch),
    // the file-wide master (Email settings drawer) and the per-person switch each
    // stop this contact's confirmation emails, same as the portal-confirm path.
    if (!stepConfirmFileEmailsAllowed(tx) || c.stepConfirmPausedAt) continue;
    const recipientKey = c.roleType as "vendor" | "purchaser";
    // Skip the first-actor side on inverse-direction bilateral completions.
    if (suppressedRecipient && recipientKey === suppressedRecipient) continue;
    const copy0 = effectiveEmailCopy[recipientKey];
    if (!copy0) continue;
    // Desktop valuation reads differently to buyer + seller (see helper).
    const copy = applyPm6Desktop(copy0, milestoneCode, recipientKey, isDesktop);

    const greeting = buildGreeting(c.name);
    const vars     = { address, eventDate: eventDateVar, eventDateClause, attendClause, purchaserPhysicalNote, vendorVisitNote, completionDate: completionDateVar, surveyorClause, valuationNote };
    const portalUrl = `${base}/portal/${c.portalToken}/progress`;

    const html = richMilestoneEmailHtml({ greeting, copy, address, ctaUrl: portalUrl, progressorName, progressorEmail, serviceType, canReply: agencyCanReply, logo: { logoUrl: agencyLogoUrl, tileColor: agencyTileColor, scale: agencyLogoScale, align: agencyLogoAlign }, theme: agencyTheme, studioTheme: agencyStudioTheme, identityName: agencyBrandName ?? undefined, extraVars: { eventDate: eventDateVar, eventDateClause, attendClause, purchaserPhysicalNote, vendorVisitNote, completionDate: completionDateVar, surveyorClause, valuationNote } });
    const subject = interpolate(copy.subject, vars);
    const text = [greeting, "", interpolate(copy.opening, vars), "", interpolate(copy.whatHappened, vars), ...(copy.whatNext ? ["", interpolate(copy.whatNext, vars)] : []), "", `${copy.action ?? "View your portal"}: ${portalUrl}`].join("\n");

    // Empty-body guard — belt-and-braces: if a copy entry somehow resolves to
    // an empty subject + opening + body, skip it rather than enqueue/send a
    // blank email.
    if (!subject.trim() && !interpolate(copy.opening, vars).trim() && !interpolate(copy.whatHappened, vars).trim()) {
      continue;
    }

    // 2026-08-09 review-tray change: exchange/completion no longer
    // bypass the queue — they enqueue like every other step. 2026-12-04
    // (critique #239): they now also share the SAME 5-minute review
    // window as every other step, rather than the old shorter 60-second
    // delay. The 60s window was too short to review in practice — the
    // full-screen exchange celebration covered the pill and the email
    // fired before the agent could open the review modal. Unifying the
    // window gives confirming exchange / completed the identical review
    // flow (pill → byte-for-byte modal → edit → hold-then-send) as any
    // routine step. Staleness suppression preserved — if suppressed, we
    // skip enqueue entirely.
    if (customerSuppressedByStaleness) {
      // Backfill (the recorded date is already in the past): the celebratory
      // client email is suppressed AND we no longer write a comms-log entry for
      // it, so the activity feed never implies a send that didn't happen (Berwick
      // Way, 2026-11-03). The MilestoneCompletion row still surfaces "{who}
      // confirmed …" via getActivityTimeline — the honest record of the action.
    } else {
      // Enqueue path — used for every code now. Source key
      // (transactionId, milestoneCode) is unique per confirmation and
      // stable under retry. The unique index on (emailType, sourceId,
      // recipientContactId) makes the enqueue idempotent; a re-confirm
      // within the window silently no-ops. Every code — including
      // exchange/completion — shares the same 5-minute batching window
      // so the review tray can intercept it (critique #239).
      const sourceId = `${transactionId}:${milestoneCode}`;
      const payload: MilestoneDigestPayload = {
        subject,
        text,
        html,
        milestoneCode,
        recipientSide: recipientKey,
        address,
        firstName: greetingFirstName(c.name),
        portalUrl,
        // Who confirmed this step → source-aware digest heading (critique #161).
        confirmerRoute,
      };
      const delayMs = 5 * 60 * 1000;
      enqueueEmail({
        emailType: "MILESTONE_CONFIRMATION",
        sourceId,
        recipientEmail: c.email,
        recipientContactId: c.id,
        payload: payload as unknown as Record<string, unknown>,
        // NOT routed through scheduleForBusinessHours — transactional client
        // emails fire 24/7 within the batching window, INCLUDING weekends. But
        // they must not land on a bank holiday or over the Christmas close-down,
        // so roll the send date past those days only (weekends stay). Rolling
        // the date keeps the queue's retry age-out correct across the shutdown.
        scheduledFor: rollPastHolidayOrClosure(new Date(Date.now() + delayMs)),
      }).catch(() => {});
      // Queue path does NOT write to sideLog. The comms-log entry is
      // written by drainMilestoneDigests at send-time so the activity
      // feed records the actual body that landed (single or digest)
      // rather than the per-event intent at confirm-time.
    }
  }

  // Agent notification — only on outsourced files; self-managed agents manage their own files.
  // Routine step notifications suppressed as inbox flood; exchange + completion still
  // email (isExchangeCompletion, computed above) — 2026-10-17, Ellis.
  const skipAgentEmail = serviceType === "self_managed";
  const vendorAgentCopy = effectiveEmailCopy["vendorAgent"];
  if (tx.agentUser?.email && vendorAgentCopy && !skipAgentEmail && isExchangeCompletion) {
    const copy    = vendorAgentCopy;
    const vars    = { address, eventDate: eventDateVar, eventDateClause, purchaserPhysicalNote, vendorVisitNote, completionDate: completionDateVar, surveyorClause, valuationNote };
    const greeting = buildGreeting(tx.agentUser.name);
    const html    = richMilestoneEmailHtml({ greeting, copy, address, ctaUrl: dashUrl, progressorName, progressorEmail, isProgressor: false, serviceType, extraVars: { eventDate: eventDateVar, eventDateClause, purchaserPhysicalNote, vendorVisitNote, completionDate: completionDateVar, surveyorClause, valuationNote } });
    const subject = interpolate(copy.subject, vars);
    const text    = [greeting, "", interpolate(copy.whatHappened, vars)].join("\n");
    sendAgentEmail({ to: tx.agentUser.email, kind: "milestone_agent", userId: tx.agentUser.id, agencyId: tx.agencyId, transactionId, subject, text, html }).catch(() => {});
  }

  // Progressor notification — BUG2: suppress self-notification on outsourced when SP is the
  // confirmer. Routine step notifications also suppressed as inbox flood; exchange +
  // completion still email (2026-10-17, Ellis).
  const skipProgressorEmail = serviceType === "outsourced" && tx.assignedUser?.id === confirmerId;
  const progressorCopy = effectiveEmailCopy["progressor"];
  if (tx.assignedUser?.email && progressorCopy && !skipProgressorEmail && isExchangeCompletion) {
    const copy    = progressorCopy;
    const vars    = { address, eventDate: eventDateVar, eventDateClause, purchaserPhysicalNote, vendorVisitNote, completionDate: completionDateVar, surveyorClause, valuationNote };
    const greeting = buildGreeting(tx.assignedUser.name);
    const html    = richMilestoneEmailHtml({ greeting, copy, address, ctaUrl: dashUrl, progressorName, progressorEmail, isProgressor: true, serviceType, extraVars: { eventDate: eventDateVar, eventDateClause, purchaserPhysicalNote, vendorVisitNote, completionDate: completionDateVar, surveyorClause, valuationNote } });
    const subject = interpolate(copy.subject, vars);
    const text    = [greeting, "", interpolate(copy.whatHappened, vars), `View: ${dashUrl}`].join("\n");
    sendAgentEmail({ to: tx.assignedUser.email, kind: "milestone_progressor", userId: tx.assignedUser.id, agencyId: tx.agencyId, transactionId, subject, text, html }).catch(() => {});
  }

  return true;
}

// ── Completion-pack timing + scheduling ───────────────────────────────────
//
// The "what to expect on completion day" pack (practicals: meters, keys,
// insurance handover) fires on EXCHANGE confirmation (VM19/PM26) but is
// timed to land 3 days before the recorded completion date — so the
// prep content arrives when it's actually useful.
//
// Per decideCompletionPackTiming in lib/services/exchange-completion-rules.ts:
//   completion in past         → skip entirely
//   completion ≤ 3 days        → send now (E2)
//   no completion date         → send now (E3 — tick is source of truth)
//   completion > 3 days away   → schedule for completionDate - 3 days (E1)
//
// Agent operational email is NOT in this function — it fires from the
// normal sendRichMilestoneEmails fan-out via VM19.vendorAgent (the
// pre-existing delegation in sendAdminMilestoneNotificationToPortal
// was removed on 2026-05-29; the FINAL VM19 skeleton + legacy fallback
// now reach the agent through the standard path).

type CompletionPackContact = {
  id: string;
  name: string;
  email: string;
  portalToken: string | null;
};

export function renderCompletionPackBody(args: {
  side: "vendor" | "purchaser";
  contact: CompletionPackContact;
  address: string;
  completionDate: Date | null;
  // null when no specific agent name is known. Templates use a "{name} or
  // a member of our team" lead when the name is set, and "a member of our
  // team" alone when it isn't, so the fallback never produces the
  // "a member of our team or a member of our team" redundancy the old
  // string fallback used to render.
  agentName: string | null;
  // Effective copy for this side — our default, or the agency's own version.
  // Resolved once per side in loadCompletionPackContext.
  content: CompletionPackContent;
  // Agency brand theme — only its button colour is applied (coral default).
  theme?: EmailTheme;
  // Full studio theme + identity for customised agencies/businesses.
  studioTheme?: StudioTheme;
  identityName?: string;
  logoUrl?: string | null;
  tileColor?: string | null;
}): { subject: string; text: string; html: string; recipientEmail: string } {
  const { contact, address, completionDate, agentName, content, studioTheme, identityName, logoUrl, tileColor } = args;
  const emailTheme = args.theme ?? resolveEmailTheme(null);
  const base = process.env.NEXTAUTH_URL ?? "";
  const completionStr = completionDate
    ? new Date(completionDate).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    : null;
  // Completion is a SEPARATE sentence — never glued to "exchanged on", or the
  // completion date reads as the exchange date. (Bug fix 2026-08-11.)
  const completionSentenceHtml = completionStr ? ` Completion is set for <strong>${completionStr}</strong>.` : "";
  const completionSentencePlain = completionStr ? ` Completion is set for ${completionStr}.` : "";
  const portalUrl = contact.portalToken ? `${base}/portal/${contact.portalToken}` : base;

  // Concrete-agent prefix ("Emily or ") only when we have a real name;
  // otherwise we just say "a member of our team" on its own.
  const teamRef = agentName ? `${agentName} or a member of our team` : "a member of our team";

  // Token fill. Copy prose is escaped for HTML (it may be agency-authored);
  // {address} keeps its bold, matching the original hardcoded output.
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const htmlVars: Record<string, string> = { address: `<strong>${esc(address)}</strong>`, teamRef: esc(teamRef) };
  const plainVars: Record<string, string> = { address, teamRef };
  const interpHtml = (t: string) => esc(t).replace(/\{(\w+)\}/g, (_, k) => htmlVars[k] ?? `{${k}}`);
  const interpPlain = (t: string) => t.replace(/\{(\w+)\}/g, (_, k) => plainVars[k] ?? `{${k}}`);

  const bulletsHtml = content.bullets.map((b) => `<li>${interpHtml(b)}</li>`).join("\n      ");
  const bulletsPlain = content.bullets.map((b) => `- ${interpPlain(b)}`).join("\n");

  const bodyHtml = `
    <p>${interpHtml(content.opening)}${completionSentenceHtml}</p>
    <p style="margin-top:16px"><strong>What to expect on completion day:</strong></p>
    <ul style="padding-left:20px;line-height:2">
      ${bulletsHtml}
    </ul>`;

  const bodyPlain = `${interpPlain(content.opening)}${completionSentencePlain}\n\nWhat to expect on completion day:\n${bulletsPlain}`;

  const subject = content.subject;

  const greeting = buildGreeting(contact.name);
  const text = `${greeting}\n\n${bodyPlain}\n\nView your portal: ${portalUrl}`;
  const html = portalEmailHtml({
    greeting,
    body: bodyHtml,
    ctaText: "View your portal",
    ctaUrl: portalUrl,
    theme: emailTheme,
    eyebrow: address, headline: "Completion day",
    studioTheme, identityName, logoUrl, tileColor, richBody: true,
  });

  return { subject, text, html, recipientEmail: contact.email };
}

async function loadCompletionPackContext(transactionId: string): Promise<{
  address: string;
  completionDate: Date | null;
  agentName: string | null;
  vendors: CompletionPackContact[];
  purchasers: CompletionPackContact[];
  vendorContent: CompletionPackContent;
  purchaserContent: CompletionPackContent;
} | null> {
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      propertyAddress: true,
      completionDate: true,
      agencyId: true,
      progressionBusinessId: true,
      activeBuyerRoundId: true,
      agentUser: { select: { name: true } },
      contacts: {
        select: { id: true, name: true, email: true, roleType: true, portalToken: true, portalEligible: true, buyerRoundId: true },
      },
    },
  });
  if (!tx) return null;
  const narrow = (c: typeof tx.contacts[number]): CompletionPackContact | null =>
    c.email ? { id: c.id, name: c.name, email: c.email, portalToken: c.portalToken } : null;
  // Scope purchasers to the active round so a relisted file never emails or names
  // an archived previous buyer in the completion pack.
  const vendors    = tx.contacts.filter((c) => c.roleType === "vendor" && c.portalEligible)   .map(narrow).filter((c): c is CompletionPackContact => c !== null);
  const purchasers = tx.contacts.filter((c) => c.roleType === "purchaser" && c.portalEligible && isActiveRoundContact(c, tx.activeBuyerRoundId)).map(narrow).filter((c): c is CompletionPackContact => c !== null);
  // Effective copy for each side — the business's own version on an outsourced
  // file, else the agency's, else our default.
  const [vendorContent, purchaserContent] = await Promise.all([
    resolveCompletionPackContent(tx.agencyId, "vendor", tx.progressionBusinessId),
    resolveCompletionPackContent(tx.agencyId, "purchaser", tx.progressionBusinessId),
  ]);
  return {
    address: tx.propertyAddress,
    completionDate: tx.completionDate,
    agentName: tx.agentUser?.name ?? null,
    vendors,
    purchasers,
    vendorContent,
    purchaserContent,
  };
}

// Sends the completion-pack to vendor + purchaser contacts NOW. Used by
// scheduleOrSendCompletionPack for E2 (completion ≤3 days away) and E3
// (no completion date). Comms-log entries written per side.
async function sendCustomerCompletionPackNow(transactionId: string): Promise<void> {
  const ctx = await loadCompletionPackContext(transactionId);
  if (!ctx) return;

  // Client-facing pack — send from the agency (Option C), not Sales Progressor.
  const { from: agencyEmailFrom, replyTo, theme, studioTheme, brandName, logoUrl, tileColor } = await resolveAgencySenderForTransaction(transactionId);

  const vendorIds: string[] = [];
  let vendorPlainForLog = "";
  let vendorHtmlForLog = "";
  for (const c of ctx.vendors) {
    const body = renderCompletionPackBody({ side: "vendor", contact: c, address: ctx.address, completionDate: ctx.completionDate, agentName: ctx.agentName, content: ctx.vendorContent, theme, studioTheme, identityName: brandName ?? undefined, logoUrl, tileColor });
    const sent = await trySendClientEmail({ to: body.recipientEmail, subject: body.subject, text: body.text, html: body.html, from: agencyEmailFrom, replyTo }, { transactionId, subject: body.subject });
    if (!sent) continue; // don't record a "sent" row for a failed send
    vendorIds.push(c.id);
    if (!vendorPlainForLog) { vendorPlainForLog = body.text; vendorHtmlForLog = body.html; }
  }
  if (vendorIds.length > 0) {
    logAutomatedEmail(transactionId, vendorIds, `Contracts exchanged: what happens next for your sale`, vendorPlainForLog, vendorHtmlForLog, agencyEmailFrom).catch(() => {});
  }

  const purchaserIds: string[] = [];
  let purchaserPlainForLog = "";
  let purchaserHtmlForLog = "";
  for (const c of ctx.purchasers) {
    const body = renderCompletionPackBody({ side: "purchaser", contact: c, address: ctx.address, completionDate: ctx.completionDate, agentName: ctx.agentName, content: ctx.purchaserContent, theme, studioTheme, identityName: brandName ?? undefined, logoUrl, tileColor });
    const sent = await trySendClientEmail({ to: body.recipientEmail, subject: body.subject, text: body.text, html: body.html, from: agencyEmailFrom, replyTo }, { transactionId, subject: body.subject });
    if (!sent) continue; // don't record a "sent" row for a failed send
    purchaserIds.push(c.id);
    if (!purchaserPlainForLog) { purchaserPlainForLog = body.text; purchaserHtmlForLog = body.html; }
  }
  if (purchaserIds.length > 0) {
    logAutomatedEmail(transactionId, purchaserIds, `Contracts exchanged: what happens next for your purchase`, purchaserPlainForLog, purchaserHtmlForLog, agencyEmailFrom).catch(() => {});
  }
}

// Enqueues the completion-pack for delivery at scheduledFor. Used by
// scheduleOrSendCompletionPack for E1 (completion > 3 days away). Each
// contact gets its own OutboundEmailQueue row with the pre-rendered
// payload; the existing hourly /api/cron/drain-outbound-email cron
// picks them up at scheduledFor and sends via sendChainEmail.
async function enqueueCustomerCompletionPack(transactionId: string, milestoneCode: string, scheduledFor: Date): Promise<void> {
  const ctx = await loadCompletionPackContext(transactionId);
  if (!ctx) return;

  // Client-facing pack — carry the agency sender through to the drain so the
  // scheduled send goes out as the agency (Option C), not Sales Progressor.
  const { from: agencyEmailFrom, replyTo, theme, studioTheme, brandName, logoUrl, tileColor } = await resolveAgencySenderForTransaction(transactionId);

  const sourceIdBase = `${transactionId}:${milestoneCode}`;
  for (const c of ctx.vendors) {
    const body = renderCompletionPackBody({ side: "vendor", contact: c, address: ctx.address, completionDate: ctx.completionDate, agentName: ctx.agentName, content: ctx.vendorContent, theme, studioTheme, identityName: brandName ?? undefined, logoUrl, tileColor });
    await enqueueEmail({
      emailType: "COMPLETION_PACK",
      sourceId: sourceIdBase,
      recipientEmail: body.recipientEmail,
      recipientContactId: c.id,
      payload: { subject: body.subject, text: body.text, html: body.html, from: agencyEmailFrom, replyTo },
      scheduledFor,
    }).catch(() => {});
  }
  for (const c of ctx.purchasers) {
    const body = renderCompletionPackBody({ side: "purchaser", contact: c, address: ctx.address, completionDate: ctx.completionDate, agentName: ctx.agentName, content: ctx.purchaserContent, theme, studioTheme, identityName: brandName ?? undefined, logoUrl, tileColor });
    await enqueueEmail({
      emailType: "COMPLETION_PACK",
      sourceId: sourceIdBase,
      recipientEmail: body.recipientEmail,
      recipientContactId: c.id,
      payload: { subject: body.subject, text: body.text, html: body.html, from: agencyEmailFrom, replyTo },
      scheduledFor,
    }).catch(() => {});
  }

  // Comms-log entry written at enqueue time. The drain will actually
  // send at scheduledFor; the timeline shows the intent immediately.
  // (Same convention as MILESTONE_CONFIRMATION enqueue logging.)
  const vendorIds = ctx.vendors.map((c) => c.id);
  const purchaserIds = ctx.purchasers.map((c) => c.id);
  if (vendorIds.length > 0) {
    const sampleBody = renderCompletionPackBody({ side: "vendor", contact: ctx.vendors[0], address: ctx.address, completionDate: ctx.completionDate, agentName: ctx.agentName, content: ctx.vendorContent });
    logAutomatedEmail(transactionId, vendorIds, `Contracts exchanged: what happens next for your sale`, sampleBody.text).catch(() => {});
  }
  if (purchaserIds.length > 0) {
    const sampleBody = renderCompletionPackBody({ side: "purchaser", contact: ctx.purchasers[0], address: ctx.address, completionDate: ctx.completionDate, agentName: ctx.agentName, content: ctx.purchaserContent });
    logAutomatedEmail(transactionId, purchaserIds, `Contracts exchanged: what happens next for your purchase`, sampleBody.text).catch(() => {});
  }
}

// Public entry-point: from the agent or portal exchange-confirm path,
// schedule (E1), send-now (E2/E3), or skip (past completion).
export async function scheduleOrSendCompletionPack(transactionId: string, milestoneCode: string): Promise<void> {
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { completionDate: true },
  });
  if (!tx) return;
  const decision = decideCompletionPackTiming(tx.completionDate);
  switch (decision.action) {
    case "skip":
      return;
    case "send-now":
      return sendCustomerCompletionPackNow(transactionId);
    case "schedule":
      // The pack is timed for completion minus 3 days; if that lands on a
      // weekend, bank holiday or over the Christmas close-down, roll it to the
      // next working day so it never delivers while the office is shut.
      return enqueueCustomerCompletionPack(transactionId, milestoneCode, rollToWorkingDay(decision.scheduledFor));
  }
}

// Public entry-point: for the four auto-completing exchange/completion
// codes (VM19, PM26, VM20, PM27), the auto-counterpart's DB row is
// completed in the same prisma.$transaction as the primary, but the
// counterpart's email never fired before 2026-05-29. This helper runs
// the standard fan-out for the counterpart, so the other side gets
// their customer-facing email exactly once.
//
// For non-auto-counterpart codes, returns immediately — safe to call
// unconditionally from the confirm paths.
export async function fireAutoCounterpartEmails(
  transactionId: string,
  primaryCode: string,
  confirmerId?: string,
  confirmerRoute?: ConfirmerRoute,
  // Slice 3: per-recipient skip set (default undefined => unchanged for existing callers).
  skipRecipientContactIds?: string[],
): Promise<void> {
  const counterCode = AUTO_COUNTERPART_OF[primaryCode];
  if (!counterCode) return;
  const counterCopy = getMilestoneCopy(counterCode).emailCopy;
  if (!counterCopy) return;
  // handoffDirection undefined: these four codes aren't in BILATERAL_PAIR_OF
  // so they're not subject to PR 2 hand-off direction or its suppression.
  await sendRichMilestoneEmails(transactionId, counterCode, counterCopy, confirmerId, null, confirmerRoute, undefined, skipRecipientContactIds);
}

export type TimelineEntry =
  | {
      type: "milestone";
      id: string;
      code: string;
      label: string;
      side: "vendor" | "purchaser";
      completedByName: string | null;
      completedByImage: string | null;
      confirmedByContactImage: string | null;
      confirmedBySolicitorFirmName: string | null;
      confirmedByClient: boolean;
      // Set to the helper's name when a helper confirmed the step on this side;
      // drives the "X confirmed on your behalf" portal wording. Null otherwise.
      helperName: string | null;
      eventDate: Date | null;
      createdAt: Date | null;
      // Critique #20: counterpart solicitor firm for the enquiries line (PM14/VM10).
      counterpartFirm?: string | null;
      // #278/#279: the auto-closed mirror half of a dual-linked pair. When this is
      // the viewer's own side, the honest sentence states the CONFIRMED sibling's
      // fact ("the seller's solicitor has issued…") rather than claiming the
      // viewer's own solicitor acted. Drives the restate in portalConfirmationSentence.
      reflected?: boolean;
    }
  | {
      type: "update";
      id: string;
      content: string;
      method: string | null;
      createdAt: Date;
      // Signed updates (chase / enquiry echoes) carry the person who did it, so
      // the portal shows their photo + name instead of the anonymous "Your team".
      // Null on unattributed agency updates (e.g. the exchange-date change).
      actorName?: string | null;
      actorImage?: string | null;
    }
  | {
      type: "document";
      id: string;
      filename: string;
      mimeType: string;
      url: string | null;
      createdAt: Date;
    };

// Milestone codes that always appear in the timeline regardless of timeSensitive
const KEY_MILESTONE_CODES = new Set(["VM12", "PM16", "VM13", "PM17"]);

// Phase 1 commit 5 — round-scoped portal timeline.
//
// Vendor timeline:
//   - completions: ALL rounds (full file history)        → allRoundsForAudit()
//   - messages:    named audience per contact, legacy seller entries by side
//
// Purchaser timeline:
//   - completions: vendor file-level VMs + OWN round PMs → forRound(ownRound, txId)
//   - messages:    addressed to this contact AND (file-level OR own round)
//                  — never the previous buyer's messages, never broadcasts
//                  scoped to a different round.
//
// The previous `_contactId` parameter was unused (headline relist privacy
// bug — a purchaser saw the file's full message log). It's now load-bearing.
/**
 * Post a client-visible timeline entry when an agent moves the expected
 * exchange date. It surfaces on the portal Overview "Latest updates" card and
 * the Updates page as an unattributed agency update (orange icon, no author
 * name or photo), and is flagged "New since your last visit". Targets every
 * client contact on the file — all sellers plus the active buyer — so both
 * sides see it. A mixed vendor + purchaser recipient set means the row stays
 * file-level (buyerRoundId null), per the OutboundMessage attribution
 * invariant. Callers decide WHEN to post (only on a real date change); this
 * just writes the entry.
 */
export async function postExchangeDateUpdateToClients(
  transactionId: string,
  newDate: Date,
  actorId: string,
  client: import("@prisma/client").Prisma.TransactionClient = prisma,
): Promise<void> {
  const data = await exchangeDatePortalNote(client, transactionId, newDate, actorId);
  if (data) await client.outboundMessage.create({ data });
}

// A review must show the same portal audience and message that would be saved.
export async function exchangeDatePortalNote(
  client: import("@prisma/client").Prisma.TransactionClient,
  transactionId: string,
  newDate: Date,
  actorId: string,
) {
  const tx = await client.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      agencyId: true,
      activeBuyerRoundId: true,
      portalKeyDatesOverrideVendor: true,
      portalKeyDatesOverridePurchaser: true,
      progressionBusinessId: true,
      agency: { select: { showPortalKeyDates: true } },
      progressionBusiness: { select: { showPortalKeyDates: true } },
    },
  });
  if (!tx) return;

  // Key dates can be hidden per side. Only post a date update to a side that can
  // actually see key dates — resolved off the RESPONSIBLE party, same rule as the
  // portal display (displayOwner): an external progression business's own default,
  // else the agency's. A per-file, per-side override still wins.
  const displayDefault = (tx.progressionBusinessId ? tx.progressionBusiness?.showPortalKeyDates : tx.agency?.showPortalKeyDates) ?? true;
  const showVendor = tx.portalKeyDatesOverrideVendor ?? displayDefault;
  const showPurchaser = tx.portalKeyDatesOverridePurchaser ?? displayDefault;
  if (!showVendor && !showPurchaser) return;

  const allContacts = await client.contact.findMany({
    where: {
      propertyTransactionId: transactionId,
      OR: [
        { roleType: "vendor" },
        { roleType: "purchaser", buyerRoundId: tx.activeBuyerRoundId },
      ],
    },
    select: { id: true, roleType: true },
  });
  const contacts = allContacts.filter((c) => (c.roleType === "vendor" ? showVendor : showPurchaser));
  if (contacts.length === 0) return;

  const dateStr = newDate.toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });

  return {
    agencyId: tx.agencyId,
    transactionId,
    channel: "in_app",
    purpose: "notification",
    status: "sent",
    type: "outbound",
    contactIds: contacts.map((c) => c.id),
    visibleToClient: true,
    isAutomated: true,
    createdById: actorId,
    content:
      `We've updated the estimated exchange date to ${dateStr}.\n\n` +
      `This is our best estimate based on where things have got to so far. It can still shift as the sale moves forward, and we'll let you know if it does.`,
  } satisfies import("@prisma/client").Prisma.OutboundMessageUncheckedCreateInput;
}

export async function getPortalTimeline(
  transactionId: string,
  side: "vendor" | "purchaser",
  contactId: string,
  opts: { buyerRoundId: string | null; activeBuyerRoundId: string | null } = { buyerRoundId: null, activeBuyerRoundId: null },
): Promise<TimelineEntry[]> {
  return withRetry(async () => {
    // Audit P1-3: the vendor's feed must reflect the ACTIVE buyer round, not
    // every round's purchaser milestones. Before this fix the vendor branch was
    // `{}` (no round filter), so after a relist the seller saw the previous
    // (fallen-through) buyer's PM progress interleaved with the new buyer's, and
    // it contradicted the round-scoped Overview/Progress tiles. forRound(active)
    // returns vendor file-level VM rows + the active round's PM rows only.
    const completionScope = side === "purchaser"
      ? milestoneScopeWhere(forRound(opts.buyerRoundId, transactionId))
      : milestoneScopeWhere(forRound(opts.activeBuyerRoundId, transactionId));
    // A purchaser only sees messages addressed to them (already scoped). A
    // vendor's feed historically showed EVERY visibleToClient message on the
    // file — which would leak a buyer's own self-note ("You changed your
    // solicitor…") to the seller. So a vendor now sees file-wide broadcasts
    // (no contactIds) plus anything addressed to a vendor contact, and never a
    // note addressed only to the buyer.
    const vendorContactIds = side === "vendor"
      ? (await prisma.contact.findMany({
          where: { propertyTransactionId: transactionId, roleType: "vendor" },
          select: { id: true },
        })).map((c) => c.id)
      : [];
    // Visibility model (Phase 6c): a comm shared via the "Who sees this" control
    // carries an explicit sharedWithContactIds audience. New rows are scoped by
    // that audience; rows with an empty audience (legacy + pre-6c) fall back to
    // the old contactIds + side scoping, so existing shared comms are unchanged.
    const messageWhere = side === "purchaser"
      ? {
          transactionId,
          visibleToClient: true,
          // Defence in depth (note threading, Phase 2): replies are internal
          // notes (visibleToClient false, so already excluded), but pin the
          // feed to top-level rows so a reply can never reach a client.
          parentNoteId: null,
          OR: [
            // New model — explicitly shared with this buyer contact.
            { sharedWithContactIds: { has: contactId } },
            // Legacy fallback — addressed to me, within my round.
            {
              AND: [
                { sharedWithContactIds: { isEmpty: true } },
                { contactIds: { has: contactId } },
                { OR: [{ buyerRoundId: null }, { buyerRoundId: opts.buyerRoundId }] },
              ],
            },
          ],
        }
      : {
          transactionId,
          visibleToClient: true,
          // Defence in depth (note threading, Phase 2): same as the purchaser
          // branch — replies are internal, this keeps the feed top-level only.
          parentNoteId: null,
          OR: [
            // A named update is personal, including on a joint sale. Keep
            // the historic side-wide rule only for an empty audience below.
            { sharedWithContactIds: { hasSome: vendorContactIds.filter(id => id === contactId) } },
            // Legacy fallback — file-wide broadcast or addressed to a seller.
            {
              AND: [
                { sharedWithContactIds: { isEmpty: true } },
                { OR: [{ contactIds: { isEmpty: true } }, { contactIds: { hasSome: vendorContactIds } }] },
              ],
            },
          ],
        };
    // Documents: a client only ever sees uploads from their OWN side, never the
    // other party's. A purchaser is further scoped to their own buyer round so a
    // previous buyer's uploads can't leak. Agent / file-level uploads (no
    // contact) stay internal — they never carry a client-role contact, so the
    // roleType filter excludes them.
    const documentWhere = side === "purchaser"
      ? { transactionId, contact: { roleType: "purchaser" as const }, buyerRoundId: opts.buyerRoundId }
      : { transactionId, contact: { roleType: "vendor" as const } };
    const [completions, directUpdates, updates, documents] = await Promise.all([
      prisma.milestoneCompletion.findMany({
        // Enquiries rework: never surface the retired granular enquiry steps to a
        // client. Migrated in-flight files still carry completed rows for them,
        // so filter here (the definition-driven reads filter already; this is a
        // raw-completion feed and must too).
        where: {
          transactionId,
          state: "complete",
          milestoneDefinition: { code: { notIn: [...RETIRED_ENQUIRY_CODES] } },
          ...completionScope,
        },
        include: {
          milestoneDefinition: { select: { code: true, side: true } },
          completedBy: { select: { name: true, image: true } },
          confirmedBySolicitorFirm: { select: { name: true } },
        },
        orderBy: { completedAt: "desc" },
      }),
      // PortalMessage is separate from a log shared in Activity. The final
      // text belongs to one client on one file. Never surface a draft,
      // incoming client text or a previous buyer's update.
      prisma.portalMessage.findMany({
        where: { transactionId, contactId, fromClient: false,
          buyerRoundId: side === "vendor" ? null : opts.buyerRoundId,
          contact: {
            propertyTransactionId: transactionId, roleType: side, portalEligible: true,
            ...(side === "purchaser" ? { buyerRoundId: opts.buyerRoundId, transaction: {
              activeBuyerRoundId: opts.buyerRoundId,
              ...(opts.buyerRoundId ? { activeBuyerRound: { transactionId, status: "active" as const } }
                : { buyerRounds: { none: {} } }),
            } } : {}),
          },
        },
        select: { id: true, content: true, createdAt: true },
      }),
      prisma.outboundMessage.findMany({
        where: messageWhere,
        orderBy: { createdAt: "desc" },
        select: { id: true, content: true, method: true, createdAt: true, selfNoteActorContactId: true, selfNoteSelfText: true, channel: true, isAutomated: true, createdById: true },
      }),
      prisma.transactionDocument.findMany({
        where: documentWhere,
        orderBy: { createdAt: "desc" },
        select: { id: true, filename: true, mimeType: true, storagePath: true, createdAt: true },
      }),
    ]);

    // Resolve the display picture of the CONTACT who confirmed each step via
    // their own portal link (confirmedByContactId is a plain scalar — no
    // relation — so we batch-resolve the images here). Lets a client see their
    // own face on the steps they confirmed. completedBy.image only covers agent
    // confirms; without this, client-confirmed steps never show the client's photo.
    const confirmerContactIds = [
      ...new Set(completions.map((c) => c.confirmedByContactId).filter((x): x is string => !!x)),
    ];
    const confirmerById = confirmerContactIds.length
      ? new Map(
          (
            await prisma.contact.findMany({
              where: { id: { in: confirmerContactIds } },
              select: { id: true, image: true, name: true, isPrincipal: true },
            })
          ).map((c) => [c.id, c] as const),
        )
      : new Map<string, { image: string | null; name: string; isPrincipal: boolean }>();

    // Dual-linked pairs auto-complete both sides together, so the raw feed would
    // carry both halves. Each party only needs their OWN side's entry, never the
    // mirror from the other side — so we drop the other-side half here and keep
    // the viewer's own. For the asymmetric pairs (pack issued/received, enquiries
    // raised/received) the surviving own entry, if it's the auto-closed mirror, is
    // then restated honestly by portalConfirmationSentence (the reflected flag).
    // Covers: contract pack (VM7/PM7), enquiries raised (PM14/VM10), enquiries
    // satisfied (PM20/VM21), exchange (VM19/PM26), completion (VM20/PM27).
    const BILATERAL_DUP_CODES = new Set([
      "VM7", "PM7", "PM14", "VM10", "PM20", "VM21", "VM19", "PM26", "VM20", "PM27",
    ]);

    // Critique #20: the enquiries line names the COUNTERPART solicitor firm
    // (buyer hears the seller's firm on PM14; seller hears the buyer's on VM10).
    const solFirms = await prisma.propertyTransaction.findUnique({
      where: { id: transactionId },
      select: { vendorSolicitorFirm: { select: { name: true } }, purchaserSolicitorFirm: { select: { name: true } } },
    });
    const vendorFirmName = solFirms?.vendorSolicitorFirm?.name ?? null;
    const purchaserFirmName = solFirms?.purchaserSolicitorFirm?.name ?? null;

    const milestoneEntries: TimelineEntry[] = completions
      .filter((c) => !(c.milestoneDefinition.side !== side && BILATERAL_DUP_CODES.has(c.milestoneDefinition.code)))
      .map((c) => {
        const copy = getMilestoneCopy(c.milestoneDefinition.code);
        const isOtherSide = c.milestoneDefinition.side !== side;
        const label = isOtherSide ? (copy.labelOther ?? copy.label) : copy.label;
        return {
          type: "milestone" as const,
          id: c.id,
          code: c.milestoneDefinition.code,
          label,
          side: c.milestoneDefinition.side as "vendor" | "purchaser",
          completedByName: c.completedBy?.name ?? null,
          completedByImage: c.completedBy?.image ?? null,
          confirmedByContactImage: c.confirmedByContactId ? (confirmerById.get(c.confirmedByContactId)?.image ?? null) : null,
          confirmedBySolicitorFirmName: c.confirmedBySolicitorFirm?.name ?? null,
          confirmedByClient: c.confirmedByPortal,
          reflected: c.reflected,
          // A helper confirmed this step → the portal reads "X on your behalf".
          helperName: (() => {
            const cc = c.confirmedByContactId ? confirmerById.get(c.confirmedByContactId) : null;
            return cc && !cc.isPrincipal ? cc.name : null;
          })(),
          eventDate: c.eventDate ?? null,
          createdAt: c.completedAt,
          // Critique #20: counterpart firm for the enquiries line (PM14 → seller's
          // firm, VM10 → buyer's firm); null for every other code.
          counterpartFirm: c.milestoneDefinition.code === "PM14" ? vendorFirmName
            : c.milestoneDefinition.code === "VM10" ? purchaserFirmName
            : null,
        };
      });

    // Signed updates (chase / enquiry echoes) attribute to the person who did
    // it. A signed row is a passive in_app agency update that isn't automated
    // and isn't a client self-note — resolve those actors' name + photo in one
    // batch so the portal shows their face instead of the anonymous "Your team".
    const isSignedUpdate = (u: (typeof updates)[number]): boolean =>
      u.channel === "in_app" && !u.isAutomated && !u.selfNoteActorContactId && !!u.createdById;
    const actorUserIds = [...new Set(updates.filter(isSignedUpdate).map((u) => u.createdById).filter((x): x is string => !!x))];
    const actorById = actorUserIds.length
      ? new Map(
          (
            await prisma.user.findMany({ where: { id: { in: actorUserIds } }, select: { id: true, name: true, image: true } })
          ).map((u) => [u.id, u] as const),
        )
      : new Map<string, { name: string | null; image: string | null }>();

    const updateEntries: TimelineEntry[] = updates.map((u) => {
      const actor = isSignedUpdate(u) && u.createdById ? actorById.get(u.createdById) : null;
      return {
        type: "update" as const,
        id: u.id,
        // Self-note swap: the actor reads "You updated…"; everyone else reads the
        // name-led form stored in `content`.
        content: u.selfNoteActorContactId === contactId && u.selfNoteSelfText ? u.selfNoteSelfText : u.content,
        method: u.method,
        createdAt: u.createdAt,
        actorName: actor?.name ?? null,
        actorImage: actor?.image ?? null,
      };
    });

    const { getSignedUrl } = await import("@/lib/supabase-storage");
    const documentEntries: TimelineEntry[] = await Promise.all(
      documents.map(async (d) => ({
        type: "document" as const,
        id: d.id,
        filename: d.filename,
        mimeType: d.mimeType,
        url: await getSignedUrl(d.storagePath, 3600).catch(() => null),
        createdAt: d.createdAt,
      })),
    );

    const clientEntries: TimelineEntry[] = directUpdates.map(row => ({
      type: "update", id: "pm_" + row.id, content: row.content, method: null, createdAt: row.createdAt,
    }));
    const all = [...milestoneEntries, ...updateEntries, ...clientEntries, ...documentEntries];
    all.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
    return all;
  });
}

// Only these codes may be marked not-required by the client, with their cascades
const PORTAL_NOT_REQUIRED_WHITELIST: Record<string, string[]> = {
  PM9: ["PM10"],
};

// Survey quotes this buyer has already requested. Distinct firm names (a buyer
// can request from several firms in one go) + the most recent submit, so the
// portal can acknowledge the request instead of re-offering it. Scoped to the
// contact's own id — token already resolved upstream.
export async function getPortalSurveyQuotes(
  contactId: string,
): Promise<{
  firmNames: string[];
  lastQuotedAt: Date | null;
  bookedFirmName: string | null;
  bookedAt: Date | null;
}> {
  const rows = await prisma.quoteRequest.findMany({
    where: { contactId },
    select: { submittedAt: true, status: true, bookedAt: true, provider: { select: { name: true } } },
    orderBy: { submittedAt: "desc" },
  });
  // The firm the buyer actually booked (still "booked" or already "won").
  const booked = rows.find((r) => r.status === "booked" || r.status === "won");
  return {
    firmNames: [...new Set(rows.map((r) => r.provider.name))],
    lastQuotedAt: rows[0]?.submittedAt ?? null,
    bookedFirmName: booked?.provider.name ?? null,
    bookedAt: booked?.bookedAt ?? null,
  };
}

export async function portalMarkNotRequired(input: {
  token: string;
  milestoneDefinitionId: string;
}) {
  const contact = await prisma.contact.findUnique({
    where: { portalToken: input.token },
    select: { id: true, name: true, roleType: true, buyerRoundId: true, propertyTransactionId: true },
  });
  if (!contact) throw new Error("Invalid token");

  // Phase 1 commit 5 — dead-round guard. Mirrors portalCompleteMilestone.
  const txForGuard = await prisma.propertyTransaction.findUnique({
    where: { id: contact.propertyTransactionId },
    select: { activeBuyerRoundId: true, status: true },
  });
  if (!txForGuard) throw new Error("Invalid transaction");
  // Transaction-status guard (audit P1-1). Mirrors portalCompleteMilestone.
  if (PORTAL_WRITE_BLOCKED_STATUSES.has(txForGuard.status)) {
    throw new Error(PORTAL_TRANSACTION_INACTIVE_ERROR);
  }
  if (
    contact.roleType === "purchaser" &&
    contact.buyerRoundId != null &&
    contact.buyerRoundId !== txForGuard.activeBuyerRoundId
  ) {
    throw new Error("Invalid token");
  }

  const side = contact.roleType === "vendor" ? "vendor" : "purchaser";

  const def = await prisma.milestoneDefinition.findFirst({
    where: { id: input.milestoneDefinitionId, side },
    select: { id: true, code: true },
  });
  if (!def) throw new Error("Milestone not found");

  const cascadeCodes = PORTAL_NOT_REQUIRED_WHITELIST[def.code];
  if (!cascadeCodes) throw new Error("Cannot mark this milestone as not required from the portal");

  // Decision context: the primary NR is a CLIENT decision via the portal (mechanism 'portal'); a cascaded
  // sibling (e.g. PM10 when PM9 is skipped) is an AUTOMATED consequence. Agency + feature gate resolved once.
  const portalNrAgencyId = (await prisma.propertyTransaction.findUnique({ where: { id: contact.propertyTransactionId }, select: { agencyId: true } }))?.agencyId ?? null;
  const portalNrDecisionsEnabled = await decisionsActive(prisma);

  const now = new Date();
  const txId = contact.propertyTransactionId;

  // Phase 1 commit 5 — round attribution for find + create branches.
  //
  // PORTAL_NOT_REQUIRED_WHITELIST today only carries PM9 (cascading PM10),
  // both purchaser-side. The roundForStamp is the contact's buyerRoundId;
  // future entries on the vendor side would stamp null (vendor file-level).
  // The find query uses milestoneScopeWhere(roundScope) so a purchaser
  // can't update or read the previous round's PM9/PM10 row.
  const roundScope = contact.roleType === "purchaser"
    ? forRound(contact.buyerRoundId, txId)
    : vendorOnly();
  const roundForStamp = contact.roleType === "purchaser" ? contact.buyerRoundId : null;

  // Primary + cascade in one $transaction so the find→(update|create)
  // for every row is atomic; the partial unique index catches concurrent
  // races. Replaces two prisma.milestoneCompletion.upsert calls whose
  // compound key was dropped in Phase 1 commit 1.
  await prisma.$transaction(async (ptx) => {
    const primaryExisting = await ptx.milestoneCompletion.findFirst({
      where: {
        transactionId: txId,
        milestoneDefinitionId: def.id,
        ...milestoneScopeWhere(roundScope),
      },
      select: { id: true, state: true },
    });
    const primaryCtx = { agencyId: portalNrAgencyId, side: side as "vendor" | "purchaser", code: def.code, transactionId: txId, mechanism: "portal" as const, actorUserId: null, reason: "Marked not required by client via portal" };
    if (primaryExisting) {
      await applyMilestoneTransition(
        ptx,
        { update: { id: primaryExisting.id, data: { state: "not_required", notRequiredReason: "Marked not required by client via portal", completedAt: null } } },
        "not_required",
        primaryCtx,
        { decisionsEnabled: portalNrDecisionsEnabled, priorState: primaryExisting.state as MilestoneAuthorityState | "locked" },
      );
    } else {
      await applyMilestoneTransition(
        ptx,
        {
          create: {
            data: {
              transactionId: txId,
              milestoneDefinitionId: def.id,
              state: "not_required",
              notRequiredReason: "Marked not required by client via portal",
              // Phase 1 commit 5 Pin 1 — stamp the round so newly-created
              // not-required rows are attributable to the right buyer.
              buyerRoundId: roundForStamp,
            },
          },
        },
        "not_required",
        primaryCtx,
        { decisionsEnabled: portalNrDecisionsEnabled },
      );
    }

    if (cascadeCodes.length > 0) {
      const cascadeDefs = await ptx.milestoneDefinition.findMany({
        where: { code: { in: cascadeCodes }, side },
        select: { id: true, code: true },
      });
      for (const cd of cascadeDefs) {
        const cascadeExisting = await ptx.milestoneCompletion.findFirst({
          where: {
            transactionId: txId,
            milestoneDefinitionId: cd.id,
            ...milestoneScopeWhere(roundScope),
          },
          select: { id: true, state: true },
        });
        const cascadeCtx = { agencyId: portalNrAgencyId, side: side as "vendor" | "purchaser", code: cd.code, transactionId: txId, mechanism: "automated" as const, automatedTrigger: "portal-cascade-not-required", actorUserId: null, reason: "Cascade: not required (survey skipped via portal)" };
        if (cascadeExisting) {
          await applyMilestoneTransition(
            ptx,
            { update: { id: cascadeExisting.id, data: { state: "not_required", notRequiredReason: "Cascade: not required (survey skipped via portal)", completedAt: null } } },
            "not_required",
            cascadeCtx,
            { decisionsEnabled: portalNrDecisionsEnabled, priorState: cascadeExisting.state as MilestoneAuthorityState | "locked" },
          );
        } else {
          await applyMilestoneTransition(
            ptx,
            {
              create: {
                data: {
                  transactionId: txId,
                  milestoneDefinitionId: cd.id,
                  state: "not_required",
                  notRequiredReason: "Cascade: not required (survey skipped via portal)",
                  // Phase 1 commit 5 Pin 1 — cascade rows inherit the same round.
                  buyerRoundId: roundForStamp,
                },
              },
            },
            "not_required",
            cascadeCtx,
            { decisionsEnabled: portalNrDecisionsEnabled },
          );
        }
      }
    }
  });
}

// Undo a portal "not required" (today: the survey, PM9 cascading PM10). Deletes
// only the not_required completion rows so the steps return to their natural
// available state — the client changed their mind. Mirrors the guards +
// round-scoping of portalMarkNotRequired.
export async function portalUnmarkNotRequired(input: {
  token: string;
  milestoneDefinitionId: string;
}) {
  const contact = await prisma.contact.findUnique({
    where: { portalToken: input.token },
    select: { id: true, roleType: true, buyerRoundId: true, propertyTransactionId: true },
  });
  if (!contact) throw new Error("Invalid token");

  const txForGuard = await prisma.propertyTransaction.findUnique({
    where: { id: contact.propertyTransactionId },
    select: { activeBuyerRoundId: true, status: true },
  });
  if (!txForGuard) throw new Error("Invalid transaction");
  // Transaction-status guard (audit P1-1). Mirrors portalCompleteMilestone.
  if (PORTAL_WRITE_BLOCKED_STATUSES.has(txForGuard.status)) {
    throw new Error(PORTAL_TRANSACTION_INACTIVE_ERROR);
  }
  if (
    contact.roleType === "purchaser" &&
    contact.buyerRoundId != null &&
    contact.buyerRoundId !== txForGuard.activeBuyerRoundId
  ) {
    throw new Error("Invalid token");
  }

  const side = contact.roleType === "vendor" ? "vendor" : "purchaser";
  const def = await prisma.milestoneDefinition.findFirst({
    where: { id: input.milestoneDefinitionId, side },
    select: { id: true, code: true },
  });
  if (!def) throw new Error("Milestone not found");

  const cascadeCodes = PORTAL_NOT_REQUIRED_WHITELIST[def.code];
  if (!cascadeCodes) throw new Error("Cannot change this milestone from the portal");

  const txId = contact.propertyTransactionId;
  const roundScope = contact.roleType === "purchaser" ? forRound(contact.buyerRoundId, txId) : vendorOnly();

  await prisma.$transaction(async (ptx) => {
    await ptx.milestoneCompletion.deleteMany({
      where: { transactionId: txId, milestoneDefinitionId: def.id, state: "not_required", ...milestoneScopeWhere(roundScope) },
    });
    if (cascadeCodes.length > 0) {
      const cascadeDefs = await ptx.milestoneDefinition.findMany({
        where: { code: { in: cascadeCodes }, side },
        select: { id: true },
      });
      for (const cd of cascadeDefs) {
        await ptx.milestoneCompletion.deleteMany({
          where: { transactionId: txId, milestoneDefinitionId: cd.id, state: "not_required", ...milestoneScopeWhere(roundScope) },
        });
      }
    }
  });
}

// Survey skip state for the menu's "Getting a survey" toggle. Buyers only —
// PM9 is the single client-skippable step.
//   skipped     — PM9 is currently marked not_required for this buyer's round
//   canReenable — enquiries NOT yet satisfied (PM20 incomplete); past that, a
//                 buyer can't quietly re-add a survey and must email the
//                 progressor instead
//   progressor* — who to email for the late "add a survey" request
export type PortalSurveyState = {
  applicable: boolean;
  skipped: boolean;
  definitionId: string | null;
  canReenable: boolean;
  progressorName: string | null;
  progressorEmail: string | null;
};

export async function getPortalSurveyState(token: string): Promise<PortalSurveyState> {
  const empty: PortalSurveyState = { applicable: false, skipped: false, definitionId: null, canReenable: false, progressorName: null, progressorEmail: null };
  const contact = await prisma.contact.findUnique({
    where: { portalToken: token },
    select: { roleType: true, buyerRoundId: true, propertyTransactionId: true },
  });
  if (!contact || contact.roleType !== "purchaser") return empty;

  const pm9 = await prisma.milestoneDefinition.findFirst({ where: { code: "PM9", side: "purchaser" }, select: { id: true } });
  if (!pm9) return empty;

  const txId = contact.propertyTransactionId;
  const roundScope = forRound(contact.buyerRoundId, txId);

  const [pm9comp, pm20def, tx] = await Promise.all([
    prisma.milestoneCompletion.findFirst({ where: { transactionId: txId, milestoneDefinitionId: pm9.id, ...milestoneScopeWhere(roundScope) }, select: { state: true } }),
    prisma.milestoneDefinition.findFirst({ where: { code: "PM20", side: "purchaser" }, select: { id: true } }),
    prisma.propertyTransaction.findUnique({
      where: { id: txId },
      select: {
        serviceType: true,
        agencyId: true,
        progressionBusinessId: true,
        assignedUser: { select: { name: true, email: true } },
        agentUser: { select: { name: true, email: true } },
      },
    }),
  ]);

  // Enquiries satisfied = PM20 complete. Past that, no self re-enable.
  let enquiriesSatisfied = false;
  if (pm20def) {
    const pm20comp = await prisma.milestoneCompletion.findFirst({
      where: { transactionId: txId, milestoneDefinitionId: pm20def.id, ...milestoneScopeWhere(roundScope) },
      select: { state: true },
    });
    enquiriesSatisfied = pm20comp?.state === "complete";
  }

  const isOutsourced = tx ? tx.serviceType !== "self_managed" : false;
  const managing = isOutsourced ? tx?.assignedUser : tx?.agentUser;
  // Buyer/seller-facing "email your progressor" address — the per-(company, agency)
  // white-label sender (see resolveManagingEmail), else the assigned progressor's own
  // inbox. Self-managed falls back to the agency's / the agent's own address.
  const managingEmail = await resolveManagingEmail({ isOutsourced, agencyId: tx?.agencyId ?? null, progressionBusinessId: tx?.progressionBusinessId ?? null, personEmail: managing?.email });
  const progressorEmail = managingEmail || (!isOutsourced ? managing?.email ?? null : null);

  return {
    applicable: true,
    skipped: pm9comp?.state === "not_required",
    definitionId: pm9.id,
    canReenable: !enquiriesSatisfied,
    progressorName: managing?.name ?? null,
    progressorEmail,
  };
}

export async function getPortalViewDates(transactionId: string): Promise<Record<string, Date>> {
  const records = await prisma.outboundMessage.findMany({
    where: {
      transactionId,
      type: "internal_note",
      content: { contains: "viewed their client portal" },
    },
    select: { contactIds: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });

  const result: Record<string, Date> = {};
  for (const r of records) {
    for (const cid of r.contactIds) {
      if (!result[cid]) result[cid] = r.createdAt;
    }
  }
  return result;
}

