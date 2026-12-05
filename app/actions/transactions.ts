"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { randomUUID } from "crypto";
import { requireSession } from "@/lib/session";
import { hasAdminPowers } from "@/lib/agent-session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { signSolicitorToken } from "@/lib/solicitor-confirm/token";
import { prisma } from "@/lib/prisma";
import { recordEvent } from "@/lib/command/events/write";
import { createTransaction, checkOutsourcedHandoverReadiness, handoverReadinessMessage, buildChaseRuleSnapshot } from "@/lib/services/transactions";
import { wouldMixOutsourcing, alertOutsourcingMix, type OutsourcingKind } from "@/lib/progression/outsourcing-mix";
import { progressionBusinessesEnabled, outsourcedIntakeEnabled } from "@/lib/progression/flags";
import { agencyOutsourcesToTsp } from "@/lib/agency/default-progressed-by";
import { resolveBusinessOwner, resolveBusinessMember, getInvitingProgressor, getProgressorsForAgency } from "@/lib/services/progression-clients";
import { parseFeeModel } from "@/lib/progression/client-fees";
import { resolveSolicitorReferralVat, resolveBrokerReferralVat } from "@/lib/services/referral-vat";
import { syncReferralRow, isBrokerEarned, applyRelistReferralRules } from "@/lib/services/referrals";
import { nameWithoutTitle } from "@/lib/contacts/displayName";
import { solicitorPairViolation, solicitorHandlerRequiredMessage } from "@/lib/services/handover-readiness";
import { CURRENT_PRICING_VERSION } from "@/lib/billing/pricing-version";
import { createChainV2, getManagedChainSiblingIds, selfLinkOwnSale } from "@/lib/services/chains";
import { sendChainInvite } from "@/lib/chain/invite";
import { evaluateTransactionReminders, createInitialRemindersInline } from "@/lib/services/reminders";
import { completeMilestone, initializeMilestoneCompletions, maybeUnlockExchangeGate } from "@/lib/services/milestones";
import { applyMilestoneTransition, type MilestoneAuthorityState } from "@/lib/services/milestone-transition";
import { decisionsActive } from "@/lib/mcp/repo/evidence-decisions";
import { logActivity } from "@/lib/services/activity";
import { postExchangeDateUpdateToClients } from "@/lib/services/portal";
import { recordPredictionChangeIfMoved } from "@/lib/services/exchange-prediction-history";
import { refreshExpectedExchangeDate } from "@/lib/services/exchange-prediction";
import { rollToBusinessDay } from "@/lib/services/fees";
import { sendCompletionSurveys } from "@/lib/services/survey";
import { cascadeChainWithdrawal, cascadeChainBuyerFound } from "@/lib/chain/withdrawal";
import { splitChainAtBoundary } from "@/lib/chain/split";
import { fireChainCascadeNotifications } from "@/lib/email/chainNotifications";
import { DIRECT_PREREQUISITES, RETIRED_ENQUIRY_CODES } from "@/lib/milestone-prerequisites";
import { computeAutoNrCodes, PURCHASE_TYPE_NR_CODES, FREEHOLD_NR_CODES } from "@/lib/milestone-auto-nr";
import { pushFileAssigned } from "@/lib/agent/push-events";
import { normaliseAddressString } from "@/lib/utils/address";
import { findFirstPairwiseConflict } from "@/lib/contacts/dedupe";
import { forRound, milestoneScopeWhere } from "@/lib/services/milestone-scope";
import type { TransactionStatus, PurchaseType, Tenure, ContactRole, MilestoneSide, WithdrawalReason, ChainDirection } from "@prisma/client";
import { Prisma } from "@prisma/client";
import * as Sentry from "@sentry/nextjs";

type ContactInput = { name: string; companyName?: string; phone?: string; email?: string; roleType: ContactRole };

// A user-safe validation failure in createTransactionAction. Its `message` is
// always a complete, voice-clean sentence intended to be shown to the user.
// The action boundary RETURNS these as { error } rather than throwing, because
// Next.js redacts thrown server-action error messages in production — so a
// plain `throw` surfaced generic boilerplate instead of the real reason. Any
// error that is NOT a SaleCreateError is treated as unexpected: reported to
// Sentry with its full stack, and shown to the user as a generic message.
// NOT exported: a "use server" file may only export async functions, so this
// stays module-private (it's only thrown + caught inside this file anyway).
class SaleCreateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SaleCreateError";
  }
}

const CHAIN_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Closed-loop chain arc (2026-06-05) — direction-cascade rules locked in by
// the spec. Each WithdrawalReason picks which way the LOST_BUYER /
// LOST_PURCHASE cascade walks AND which side detaches as an orphan chain.
//
//   BUYER_WITHDREW       → upward cascade, downstream detaches
//   SELLER_WITHDREW      → downward cascade, upstream detaches
//   CHAIN_COLLAPSE_ABOVE → no cascade (upstream already cascading), downstream detaches
//   OTHER                → both directions cascade, neither side detaches
const CHAIN_CASCADE_RULES: Record<WithdrawalReason, {
  cascadeDirections: ChainDirection[];
  orphanDirection: ChainDirection | null;
}> = {
  BUYER_WITHDREW:       { cascadeDirections: ["UPWARD"],             orphanDirection: "DOWNWARD" },
  SELLER_WITHDREW:      { cascadeDirections: ["DOWNWARD"],           orphanDirection: "UPWARD"   },
  CHAIN_COLLAPSE_ABOVE: { cascadeDirections: [],                     orphanDirection: "DOWNWARD" },
  OTHER:                { cascadeDirections: ["UPWARD", "DOWNWARD"], orphanDirection: null       },
};

// Build the per-round chain snapshot persisted to BuyerRound.chainSnapshot
// at the moment of withdraw. Captures the chain shape as it stood when the
// agent clicked Confirm — neighbours, current withdrawal statuses, claim
// state. Open notifications are NOT captured here (the queue is the source
// of truth for those, and the drawer queries it directly at render time).
// The detachedSegment field is added later by the post-commit split path.
async function buildChainSnapshotForWithdrawal(
  chainLinkId: string,
  reason: WithdrawalReason | null,
): Promise<Prisma.InputJsonValue> {
  const link = await prisma.chainLink.findUnique({
    where: { id: chainLinkId },
    select: { id: true, chainId: true, position: true },
  });
  if (!link) return { error: "link_not_found" } as Prisma.InputJsonValue;

  const neighbours = await prisma.chainLink.findMany({
    where: { chainId: link.chainId },
    select: {
      id: true,
      position: true,
      withdrawalStatus: true,
      claimedByUserId: true,
      claimedBy: { select: { name: true, email: true, agency: { select: { name: true } } } },
      transactionId: true,
      transaction: { select: { propertyAddress: true } },
      stubPropertyAddress: true,
      stubAgencyName: true,
      stubAgentName: true,
    },
    orderBy: { position: "asc" },
  });

  return {
    chainId: link.chainId,
    ourLinkId: link.id,
    ourPosition: link.position,
    withdrawalReason: reason,
    capturedAt: new Date().toISOString(),
    neighbours: neighbours.map((n) => ({
      linkId: n.id,
      position: n.position,
      withdrawalStatus: n.withdrawalStatus,
      claimedByUserId: n.claimedByUserId,
      claimedAgentName: n.claimedBy?.name ?? null,
      claimedAgencyName: n.claimedBy?.agency?.name ?? null,
      claimedTransactionId: n.transactionId,
      claimedAddress: n.transaction?.propertyAddress ?? null,
      stubAddress: n.stubPropertyAddress,
      stubAgencyName: n.stubAgencyName,
      stubAgentName: n.stubAgentName,
    })),
    detachedSegment: null as { chainId: string; splitAt: string } | null,
  } as Prisma.InputJsonValue;
}

export async function createTransactionAction(
  input: Parameters<typeof createTransactionImpl>[0],
) {
  // Action boundary. Expected validation failures (SaleCreateError) are
  // RETURNED as { error } so the real reason reaches the user (Next.js redacts
  // thrown server-action messages in production). The normal non-error returns
  // from the impl ({ duplicate }, { id, ... }) pass straight through unchanged.
  // Any other (unexpected) error is captured in Sentry with its full stack and
  // the user sees a generic message — no raw internal detail is leaked.
  //
  // Note: createTransactionImpl does not call redirect()/notFound() (it returns
  // the new id and the client navigates), so there is no control-flow throw to
  // re-raise here.
  try {
    return await createTransactionImpl(input);
  } catch (err) {
    if (err instanceof SaleCreateError) {
      return { error: err.message };
    }
    Sentry.captureException(err);
    return {
      error: "Something went wrong and the file wasn't created. Try again or contact support.",
    };
  }
}

async function createTransactionImpl(input: {
  propertyAddress: string;
  purchasePrice: number | null;
  tenure: Tenure | null;
  isShareOfFreehold?: boolean;
  purchaseType: PurchaseType | null;
  notes: string | null;
  progressedBy: "progressor" | "agent";
  contacts: ContactInput[];
  vendorSolicitorFirmId: string | null;
  vendorSolicitorContactId: string | null;
  purchaserSolicitorFirmId: string | null;
  purchaserSolicitorContactId: string | null;
  agentFeeAmount?: number | null;
  agentFeePercent?: number | null;
  agentFeeIsVatInclusive?: boolean | null;
  referredFirmId?: string | null;
  referralFee?: number | null;
  brokerFirmId?: string | null;
  brokerContactId?: string | null;
  brokerReferralFee?: number | null;
  purchaserBrokerReferral?: boolean;
  onwardBrokerFirmId?: string | null;
  onwardBrokerContactId?: string | null;
  onwardBrokerReferralFee?: number | null;
  onwardBrokerReferral?: boolean;
  photoStoragePath?: string | null;
  mosUploaded?: boolean;
  mosStoragePath?: string;
  mosFileSize?: number;
  mosMimeType?: string;
  mosFilename?: string;
  forceCreate?: boolean;
  // Admin-only migration overrides. createdAt backdates the file; agencyId
  // + assignedUserId let admin create FOR a different agency / progressor;
  // agentUserId attributes the file to the real director/negotiator who owned
  // it in the old system. Action throws Forbidden if any is set by a non-admin.
  migrationCreatedAt?: Date;
  migrationAgencyId?: string;
  migrationAssignedUserId?: string;
  migrationAgentUserId?: string;
  // Director-only: when set, the new file is owned by this agency user
  // instead of the creating director. Validated server-side: must be a
  // director or negotiator in the SAME agency. Negotiators submitting
  // this field are rejected — a negotiator can only create files in their
  // own name. Ignored entirely on non-self-managed flows (the field has
  // no meaning when an internal progressor will own the file).
  assignToUserId?: string;
  // In-house progression: the chosen progressor (assignedUserId) for a self-managed
  // sale at an agency that runs the CM->progressor workflow. Validated to the pool.
  inHouseProgressorId?: string | null;
  // Progression-business create-for-client: the client agency this sale belongs
  // to. When set (and the actor is a business owner whose client it is), the
  // file is owned by that agency, attributed to its director, tagged to the
  // actor's business, and assigned to the actor. Validated server-side.
  clientAgencyId?: string;
  // Multi-progressor agency "Send to us": which of the agency's progressors was
  // chosen for this sale. Only honoured on the agency-send path (isAgent +
  // progressedBy=progressor); re-validated against the agency's non-removed
  // links. Undefined/null for a single-progressor agency (server resolves it).
  progressionBusinessId?: string | null;
  chain?: {
    stubs: Array<{
      direction: "above" | "below";
      stubPropertyAddress: string;
      stubAgencyName: string;
      stubAgentName: string;
      stubAgentEmail: string;
      stubAgentPhone: string;
      stubNotes: string;
      // Set when this entry is one of the caller's own files to self-link (not a
      // typed placeholder). Linked after the chain is created.
      linkTransactionId?: string | null;
    }>;
    sendInvites: boolean;
  };
}) {
  const session = await requireSession();
  const isAgent = session.user.role === "negotiator" || session.user.role === "director";
  const isAdmin = hasAdminPowers(session);
  const resolvedProgressedBy = isAgent ? input.progressedBy : "progressor";

  // Admin-only migration overrides. Block any non-admin from passing them.
  const hasMigrationOverride = !!(input.migrationCreatedAt || input.migrationAgencyId || input.migrationAssignedUserId || input.migrationAgentUserId);
  if (hasMigrationOverride && !isAdmin) {
    throw new Error("Forbidden: migration overrides require admin role");
  }

  // Progression-business create-for-client path. A business owner creates a file
  // for one of their client agencies: the file is owned by that agency, attributed
  // to its director (agentUserId), tagged to the actor's business
  // (progressionBusinessId), and assigned to the actor (the "else" branch below
  // already assigns a non-agent creator to themselves). Flag- and owner-gated;
  // the chosen agency MUST be one of the actor's clients.
  let clientCreate: { agencyId: string; agentUserId: string | null; progressionBusinessId: string } | null = null;
  if (input.clientAgencyId) {
    if (!progressionBusinessesEnabled()) {
      throw new SaleCreateError("Progression businesses are not enabled.");
    }
    const member = await resolveBusinessMember(session);
    if (!member) {
      throw new SaleCreateError("Only members of a progression business can add sales on behalf of clients.");
    }
    const link = await prisma.progressionBusinessClient.findUnique({
      where: { progressionBusinessId_agencyId: { progressionBusinessId: member.businessId, agencyId: input.clientAgencyId } },
      select: { id: true, feeModel: true, removedAt: true },
    });
    if (!link) {
      throw new SaleCreateError("This agency is not connected to your progression business.");
    }
    // A removed (archived) client is off the book — no new sales until reinstated.
    // The picker already hides them, so this catches a stale deep link or a crafted
    // request.
    if (link.removedAt) {
      throw new SaleCreateError("This client has been removed. Please reinstate them before adding a sale.");
    }
    // Server-side backstop for the add-sale fee gate (F3): the fee shows on the
    // agent's own file, so a sale can't be created for a client with no rate set
    // (the UI already blocks this; this catches a crafted request or a fee cleared
    // between page-load and submit).
    if (!parseFeeModel(link.feeModel)) {
      throw new SaleCreateError("Set a progression fee for this client before adding a sale.");
    }
    // Server-side card gate (go-live). A progression business can't add a sale for
    // a client until billing is set up (a card on file) — otherwise the £5-per-sale
    // charge is uncollectable. The createTransaction service throws
    // BillingSetupRequiredError as a backstop, but we gate explicitly here too, at
    // the create-for-client boundary with a clear message, so a crafted or stale
    // request can't slip past the add-a-card step the UI shows. Mirrors the
    // bring-in-a-sale gate in progression-migration.ts.
    const { progressionBillingCollectEnabled } = await import("@/lib/progression/flags");
    if (progressionBillingCollectEnabled()) {
      const { businessBillingActive } = await import("@/lib/progression/business-stripe");
      if (!(await businessBillingActive(member.businessId))) {
        throw new SaleCreateError("Add a payment card to your account before adding a sale for this client.");
      }
    }
    const director = await prisma.user.findFirst({
      where: { agencyId: input.clientAgencyId, role: "director" },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    // Fall back to any user of the client agency if there's no director yet, so the
    // file is always attributed on the agency side (and the agency-side update email
    // has a recipient). A newly-added client always has a pending director, so this
    // is a safety net for an edited/shell agency rather than the normal path.
    const agencyContact = director ?? await prisma.user.findFirst({
      where: { agencyId: input.clientAgencyId },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    clientCreate = { agencyId: input.clientAgencyId, agentUserId: agencyContact?.id ?? null, progressionBusinessId: member.businessId };
  }

  // Invited-agent "Send to us": an ordinary agent whose agency was set up by a
  // progression business routes this sale TO that progressor — tag it with their
  // progressionBusinessId (resolved server-side from the agency's own invite link,
  // never trusted from the client) and leave it unassigned, so it lands in the
  // progressor's "needs assigning" queue exactly like a TSP handover. Distinct
  // from clientCreate (which is the owner acting FOR a client).
  let invitingProgressorBusinessId: string | null = null;
  if (isAgent && resolvedProgressedBy === "progressor" && !clientCreate && progressionBusinessesEnabled()) {
    // An agency can now work with several progressors; the agent picks one per
    // sale. Resolve the full list (earliest-first; [0] is the legacy "primary").
    const progressors = await getProgressorsForAgency(session.user.agencyId);
    if (input.progressionBusinessId) {
      // Explicit per-sale choice: must be one of the agency's non-removed links.
      const chosen = progressors.find((p) => p.businessId === input.progressionBusinessId);
      if (!chosen) {
        throw new SaleCreateError("This progressor is not connected to your agency.");
      }
      invitingProgressorBusinessId = chosen.businessId;
    } else if (progressors.length > 1) {
      // Several progressors but none chosen — the UI requires a pick; this is the
      // server backstop for a crafted/stale submit.
      throw new SaleCreateError("Select a progressor to handle this sale.");
    } else {
      // Single (or zero) progressor — unchanged behaviour (the primary, or null).
      invitingProgressorBusinessId = progressors[0]?.businessId ?? null;
    }
  }

  // Agent->TSP intake gate. An agency agent (isAgent) sending a new file to be
  // progressed (progressedBy=progressor) with no external progressor resolved
  // (clientCreate and invitingProgressorBusinessId both absent → the destination is
  // TSP's own team, a null progressionBusinessId). That is allowed ONLY when the
  // outsourced-intake master switch is on AND this agency is one of the legacy
  // agencies that may send to us (agencyOutsourcesToTsp — the SAME gate the form
  // uses, so UI and server never disagree). Routing to an EXTERNAL progression
  // business stays open (the kept/grown model); admin migration imports are exempt.
  // This is the server backstop for a crafted or page-was-open-before-the-flip
  // submit, now also closing the handover-style bypass where a non-legacy agency
  // reached TSP that the form alone couldn't prevent.
  const agentToTspCreate =
    isAgent &&
    resolvedProgressedBy === "progressor" &&
    !clientCreate &&
    !invitingProgressorBusinessId &&
    !hasMigrationOverride;
  if (agentToTspCreate) {
    const agencyForGate = session.user.agencyId
      ? await prisma.agency.findUnique({ where: { id: session.user.agencyId }, select: { connectedToTsp: true } })
      : null;
    const tspIntakeAllowed = outsourcedIntakeEnabled() && agencyOutsourcesToTsp(agencyForGate);
    if (!tspIntakeAllowed) {
      throw new SaleCreateError(
        !outsourcedIntakeEnabled()
          ? "Handing sales to our progression team is no longer available. You can continue to progress sales yourself. Soon, you'll be able to connect with an independent progression partner directly through the platform."
          : "Handing sales to our team to progress isn't available for your agency. You can continue to progress sales yourself, or connect an independent progression partner.",
      );
    }
  }

  // Universal solicitor invariant (founder decision 2026-09-18): a firm may
  // never be attached without a named case handler, on ANY service type.
  // Migration imports stay exempt (historical records may be sparse).
  if (!hasMigrationOverride) {
    if (solicitorPairViolation(input.vendorSolicitorFirmId, input.vendorSolicitorContactId)) {
      throw new SaleCreateError(solicitorHandlerRequiredMessage("seller"));
    }
    if (solicitorPairViolation(input.purchaserSolicitorFirmId, input.purchaserSolicitorContactId)) {
      throw new SaleCreateError(solicitorHandlerRequiredMessage("buyer"));
    }
  }

  // Outsourced handover gate (Resilience audit II.4; solicitor rules added by
  // founder decision 2026-09-18). A file the SP team will progress must meet
  // the full information standard at creation — including BOTH solicitors
  // (firm + named case handler). Migration imports (admin, historical) are
  // exempt — they backfill historical records that legitimately may be
  // sparse. Self-progress files are never gated (they may start with no
  // solicitors at all; the pair invariant above still applies).
  // The outsourced-handover readiness gate is a checkpoint for an agency handing
  // a file to a progression team. When a progression business creates its OWN
  // file (clientCreate), it is the team from the start, so the gate is skipped
  // (like migration) — the solicitor pair invariant above still applies.
  if (resolvedProgressedBy === "progressor" && !hasMigrationOverride && !clientCreate && !invitingProgressorBusinessId) {
    const readiness = checkOutsourcedHandoverReadiness({
      tenure: input.tenure,
      purchaseType: input.purchaseType,
      contacts: input.contacts,
      vendorSolicitorFirmId: input.vendorSolicitorFirmId ?? null,
      vendorSolicitorContactId: input.vendorSolicitorContactId ?? null,
      purchaserSolicitorFirmId: input.purchaserSolicitorFirmId ?? null,
      purchaserSolicitorContactId: input.purchaserSolicitorContactId ?? null,
    });
    if (!readiness.ready) {
      throw new SaleCreateError(handoverReadinessMessage(readiness.missing));
    }
  }
  const effectiveAgencyId = clientCreate?.agencyId ?? input.migrationAgencyId ?? session.user.agencyId;
  if (!effectiveAgencyId) {
    throw new Error("Cannot create transaction without an agency");
  }

  // One progression route per agency (founder rule 2026-10-15): a new outsourced
  // sale must not mix TSP and an external company on the same agency. Migration
  // imports are exempt (admin, historical). Self-progress never counts. Block +
  // alert ellis@ — the edgest of edge cases.
  if (resolvedProgressedBy === "progressor" && !hasMigrationOverride) {
    const incomingKind: OutsourcingKind =
      (clientCreate?.progressionBusinessId ?? invitingProgressorBusinessId) ? "external" : "tsp";
    if (await wouldMixOutsourcing(effectiveAgencyId, incomingKind)) {
      await alertOutsourcingMix(effectiveAgencyId, incomingKind, "new sale");
      throw new SaleCreateError("This agency already has sales being progressed another way. An agency uses one progression route at a time, so this sale can't be added here.");
    }
  }
  let effectiveAssignedUserId = input.migrationAssignedUserId ?? (isAgent ? undefined : session.user.id);

  // In-house progression: does the effective agency run the CM -> progressor
  // workflow? If so, the owner picker is open to any agency user (not just a
  // director) and a progressor can be chosen at creation.
  let inHouseEnabled = false;
  if (isAgent && effectiveAgencyId) {
    const ag = await prisma.agency.findUnique({
      where: { id: effectiveAgencyId },
      select: { inHouseProgressionEnabled: true },
    });
    inHouseEnabled = !!ag?.inHouseProgressionEnabled;
  }

  // Owner (client manager) override: directors anywhere, OR any agency user when
  // the agency runs the in-house workflow. Validate the picked user is a director
  // or negotiator in the SAME agency. Silently ignored otherwise (the form won't
  // render the picker).
  let effectiveAgentUserId: string | null = clientCreate?.agentUserId ?? input.migrationAgentUserId ?? (isAgent ? session.user.id : null);
  if (input.assignToUserId && (session.user.role === "director" || inHouseEnabled)) {
    const target = await prisma.user.findUnique({
      where: { id: input.assignToUserId },
      select: { id: true, agencyId: true, role: true },
    });
    if (!target || target.agencyId !== effectiveAgencyId) {
      throw new SaleCreateError("Cannot assign to a user outside your agency");
    }
    if (target.role !== "director" && target.role !== "negotiator") {
      throw new SaleCreateError("Cannot assign to a non-agent user");
    }
    effectiveAgentUserId = target.id;
  }

  // In-house progression: the chosen progressor becomes the file's assignedUserId,
  // validated to this agency's isInHouseProgressor pool. Empty = decide later.
  if (inHouseEnabled && input.inHouseProgressorId) {
    const prog = await prisma.user.findUnique({
      where: { id: input.inHouseProgressorId },
      select: { id: true, agencyId: true, isInHouseProgressor: true },
    });
    if (!prog || prog.agencyId !== effectiveAgencyId || !prog.isInHouseProgressor) {
      throw new SaleCreateError("Cannot assign: that user is not an in-house progressor in your agency");
    }
    effectiveAssignedUserId = prog.id;
  } else if (inHouseEnabled && input.inHouseProgressorId === undefined && effectiveAssignedUserId === undefined) {
    // No picker value at all (non-form paths; the form itself preselects the
    // creator): a progressor ADDING a sale is taking it on, so default the file
    // to them (founder, 2026-11-10). An explicit "Decide later" arrives as
    // null and is respected; an ordinary agent's create stays unassigned and
    // lands on the needs-a-progressor pile.
    const creator = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { isInHouseProgressor: true, agencyId: true },
    });
    if (creator?.isInHouseProgressor && creator.agencyId === effectiveAgencyId) {
      effectiveAssignedUserId = session.user.id;
    }
  }

  // Progression-business assignment: a progressor creating a sale for a client may
  // assign it to a member of their OWN business (default is the creator, self-
  // assigned above). Validated to the file's business — never another business's
  // user. Distinct from the director branch (which sets the AGENCY-side owner).
  if (clientCreate && input.assignToUserId) {
    const target = await prisma.user.findUnique({
      where: { id: input.assignToUserId },
      select: { id: true, progressionBusinessId: true },
    });
    if (!target || target.progressionBusinessId !== clientCreate.progressionBusinessId) {
      throw new SaleCreateError("Cannot assign to a user outside your progression business");
    }
    effectiveAssignedUserId = target.id;
  }

  // Duplicate address guard: normalise and check within agency for active files.
  // Scope the check to the EFFECTIVE agency (admin migration may target a
  // different agency than the admin's own — admin's own agencyId is null anyway).
  if (effectiveAgencyId) {
    const normAddress = input.propertyAddress.toLowerCase().replace(/\s+/g, " ").trim();
    // Match active + on-hold + withdrawn files at the same address. An active
    // match is a genuine clash (the "already exists" notice). An on-hold /
    // withdrawn match is "relistable": the add-sale flow offers to add the new
    // buyer onto that file instead of creating a duplicate (critique #296
    // prevention — a fallen-through sale shouldn't spawn a second file).
    const existing = await prisma.propertyTransaction.findMany({
      where: { agencyId: effectiveAgencyId, status: { in: ["active", "on_hold", "withdrawn"] } },
      select: { id: true, propertyAddress: true, agentUser: { select: { name: true } } },
    });
    const duplicate = existing.find(
      (t) => t.propertyAddress.toLowerCase().replace(/\s+/g, " ").trim() === normAddress
    );
    if (duplicate && !input.forceCreate) {
      // Enrich the matched file so the client can decide how to route: an active
      // file → the "already exists" notice; an on-hold / withdrawn file that can
      // take a new buyer (not exchanged, has a buyer round + tenure + purchase
      // type) → the "add new buyer to this file" catch.
      const file = await prisma.propertyTransaction.findUnique({
        where: { id: duplicate.id },
        select: {
          status: true, exchangedAt: true, activeBuyerRoundId: true,
          tenure: true, isShareOfFreehold: true, purchaseType: true, chainLinkId: true, purchasePrice: true,
          photoStoragePath: true,
          contacts: { where: { roleType: { in: ["purchaser", "vendor"] } }, select: { name: true, roleType: true } },
        },
      });
      const relistable =
        !!file &&
        (file.status === "on_hold" || file.status === "withdrawn") &&
        file.exchangedAt === null &&
        file.activeBuyerRoundId !== null &&
        !!file.tenure &&
        !!file.purchaseType;
      const purchaserNames = (file?.contacts ?? []).filter((c) => c.roleType === "purchaser").map((c) => c.name);
      // Sorted so the seller-conflict compare is order-independent (two sellers
      // entered in a different order mustn't look like a change — audit 2026).
      const vendorNames = (file?.contacts ?? []).filter((c) => c.roleType === "vendor").map((c) => c.name).sort((a, b) => a.localeCompare(b));
      // Expected failure — RETURNED, not thrown. Production redacts thrown
      // server-action messages (and drops custom props), so the old throw
      // surfaced raw boilerplate to the user instead of the duplicate modal.
      // The file* fields let the catch flow show the tenure / seller keep-or-
      // replace cards only when what the agent entered differs from the file.
      return {
        duplicate: "address" as const,
        duplicateId: duplicate.id,
        assignedTo: duplicate.agentUser?.name ?? null,
        status: file?.status ?? null,
        relistable,
        previousPurchasePrice: file?.purchasePrice ?? null,
        inChain: file?.chainLinkId != null,
        previousBuyerName: purchaserNames.join(" and ") || null,
        fileTenure: file?.tenure ?? null,
        fileIsShareOfFreehold: file?.isShareOfFreehold ?? false,
        fileVendorName: vendorNames.join(" and ") || null,
        fileHasPhoto: file?.photoStoragePath != null,
      };
    }
  }

  // Contact pairwise-conflict guard — same returned-failure pattern. Checked
  // BEFORE the transaction is created: this previously ran after the insert,
  // so a conflicting batch left an orphaned file behind the error.
  if (input.contacts.length > 0) {
    const conflict = findFirstPairwiseConflict(input.contacts);
    if (conflict) {
      return {
        duplicate: "contact" as const,
        kind: conflict.kind,
        offenderIndex: conflict.offenderIndex,
        withName: conflict.withName,
      };
    }
  }

  // Normalise the postcode portion ("bs1 4pn" → "BS1 4PN") at the server
  // boundary so the DB, all downstream emails (chain invite etc.), and
  // the file sidebar all read canonical UK postcode form. Street + city
  // segments untouched. Same helper applied at the chain-link POST route
  // so every property-address write goes through identical normalisation.
  const normalisedAddress = normaliseAddressString(input.propertyAddress);

  const tx = await createTransaction({
    propertyAddress: normalisedAddress,
    agencyId: effectiveAgencyId,
    assignedUserId: effectiveAssignedUserId,
    agentUserId: effectiveAgentUserId,
    progressionBusinessId: clientCreate?.progressionBusinessId ?? invitingProgressorBusinessId ?? null,
    // Agent "Send to us" (not the owner's own create-for-client): never block the
    // agent for the progressor's billing state — accept the sale, the £5 collects
    // when the progressor adds a card (item 9).
    fromAgentIntake: !clientCreate && !!invitingProgressorBusinessId,
    createdAt: input.migrationCreatedAt,
    progressedBy: resolvedProgressedBy,
    purchasePrice: input.purchasePrice,
    tenure: input.tenure,
    isShareOfFreehold: input.tenure === "leasehold" ? (input.isShareOfFreehold ?? false) : false,
    purchaseType: input.purchaseType,
    notes: input.notes,
    vendorSolicitorFirmId: input.vendorSolicitorFirmId,
    vendorSolicitorContactId: input.vendorSolicitorContactId,
    purchaserSolicitorFirmId: input.purchaserSolicitorFirmId,
    purchaserSolicitorContactId: input.purchaserSolicitorContactId,
    agentFeeAmount: input.agentFeeAmount ?? null,
    agentFeePercent: input.agentFeePercent ?? null,
    agentFeeIsVatInclusive: input.agentFeeIsVatInclusive ?? null,
    referredFirmId: input.referredFirmId ?? null,
    referralFee: input.referralFee ?? null,
    brokerFirmId: input.brokerFirmId ?? null,
    brokerContactId: input.brokerContactId ?? null,
    brokerReferralFee: input.brokerReferralFee ?? null,
    purchaserBrokerReferral: input.purchaserBrokerReferral ?? false,
    onwardBrokerFirmId: input.onwardBrokerFirmId ?? null,
    onwardBrokerContactId: input.onwardBrokerContactId ?? null,
    onwardBrokerReferralFee: input.onwardBrokerReferralFee ?? null,
    onwardBrokerReferral: input.onwardBrokerReferral ?? false,
    photoStoragePath: input.photoStoragePath ?? null,
    isMigrated: hasMigrationOverride,
  });

  if (input.contacts.length > 0) {
    // Pairwise phone/email conflicts were already rejected before the
    // transaction was created (returned-failure guard above).
    await prisma.contact.createMany({
      data: input.contacts.map((c) => ({
        propertyTransactionId: tx.id,
        name: c.name.trim(),
        companyName: c.companyName?.trim() || null,
        isBusiness: !!c.companyName?.trim(),
        phone: c.phone?.trim() || null,
        email: c.email?.trim() || null,
        roleType: c.roleType,
        portalToken: randomUUID(),
        // Phase 1 commit 3: purchaser contacts are scoped to the active
        // round; vendor / solicitor / broker contacts stay file-level.
        // Same attribution rule as Phase 0 backfill.
        buyerRoundId: c.roleType === "purchaser" ? tx.activeBuyerRoundId : null,
      })),
    });
  }

  // Initialize all milestone completions (available/locked/not_required per tenure+purchaseType)
  if (input.tenure && input.purchaseType) {
    await initializeMilestoneCompletions(tx.id, input.tenure, input.purchaseType, session.user.id, tx.activeBuyerRoundId);
  }

  // If a MOS document was uploaded during form creation, auto-confirm MOS received for both sides.
  // Backstop: only when milestones were actually initialised (same tenure+purchaseType gate as
  // initializeMilestoneCompletions above). Without a purchase type the milestone set is never
  // created, and auto-confirming VM2/PM2 against that empty set crashed the whole create (the
  // real cause of Laura's "file didn't save"). The new-sale form now also blocks a purchaseType-
  // less save, but this guard means no path can hit that crash again.
  let mosAutoConfirmed = false;
  if (input.mosUploaded && input.tenure && input.purchaseType) {
    const mosDefs = await prisma.milestoneDefinition.findMany({
      where: { code: { in: ["VM2", "PM2"] } },
      select: { id: true },
    });
    const mosConfirmer = { kind: "user" as const, id: session.user.id, name: session.user.name ?? "" };
    await Promise.all(
      mosDefs.map((def) =>
        completeMilestone({
          transactionId: tx.id,
          milestoneDefinitionId: def.id,
          confirmer: mosConfirmer,
        })
      )
    );
    mosAutoConfirmed = true;
  }

  // Store MOS document if it was uploaded during form creation
  if (input.mosStoragePath && input.mosFileSize && input.mosMimeType) {
    await prisma.transactionDocument.create({
      data: {
        transactionId: tx.id,
        filename: input.mosFilename ?? "Memorandum of Sale",
        storagePath: input.mosStoragePath,
        fileSize: input.mosFileSize,
        mimeType: input.mosMimeType,
        source: "mos",
        uploadedById: session.user.id,
      },
    }).catch(console.error);
  }

  // Fast inline creation: batch creates logs + tasks synchronously (~3 queries).
  // Phase 1 commit 3: purchaser-side ReminderLog/ChaseTask rows get the
  // active round stamp; vendor-side stay file-level.
  const completedCodes = mosAutoConfirmed ? ["VM2", "PM2"] : [];
  // A sale HELD pending a card (item 9 — agent sent it while the business was at the
  // day-7 blocked stage) stays inert: no chasing and no client email until the owner
  // adds a card. releaseHeldSales runs these on card-add.
  if (!tx.heldPendingCardAt) {
    await createInitialRemindersInline(tx.id, tx.createdAt, tx.assignedUserId, completedCodes, tx.activeBuyerRoundId).catch(console.error);
    // Full engine handles anchor-based and exchange-gated rules asynchronously
    void evaluateTransactionReminders(tx.id).catch(console.error);
  }

  // White-labelled "Getting your sale moving" intro to buyer + seller —
  // fires once per contact on outsourced sales only. Fire-and-forget so a
  // queue / DB hiccup doesn't fail the new-sale response. The orchestrator
  // gates on serviceType internally too as a belt-and-braces check, but
  // the trigger guard here keeps the call path narrow.
  if (resolvedProgressedBy === "progressor" && !tx.heldPendingCardAt) {
    const { sendOutsourceIntroForTransaction } = await import("@/lib/emails/send-outsource-intro");
    void sendOutsourceIntroForTransaction(tx.id, session.user.id).catch(console.error);
  }

  // Chain creation — runs after transaction is fully committed; failure is non-fatal
  let chainFailed = false;
  // Split the builder entries: typed placeholders (created as stubs) vs the
  // caller's own files (self-linked into the chain after it exists).
  const placeholderStubs = input.chain?.stubs.filter((s) => !s.linkTransactionId) ?? [];
  const ownFileEntries = (input.chain?.stubs ?? []).filter(
    (s): s is (typeof s) & { linkTransactionId: string } => !!s.linkTransactionId,
  );
  if (input.chain && (placeholderStubs.length > 0 || ownFileEntries.length > 0)) {
    try {
      const createdChain = await createChainV2({
        transactionId: tx.id,
        // The chain belongs to the FILE's owning agency (effectiveAgencyId), NOT
        // the creator. A progressor has no agencyId of their own, so the old
        // session-based value became "" and failed the PropertyChain.agencyId
        // foreign key — the file saved but the chain never linked ("Chain setup
        // failed. Your file was saved, but we couldn't link the chain.").
        agencyId: effectiveAgencyId,
        userId: session.user.id,
        stubs: placeholderStubs.map((s) => ({
          direction: s.direction,
          stubPropertyAddress: normaliseAddressString(s.stubPropertyAddress),
          stubAgencyName: s.stubAgencyName,
          stubAgentEmail: s.stubAgentEmail || null,
          stubAgentName: s.stubAgentName || null,
          stubAgentPhone: s.stubAgentPhone || null,
          stubNotes: s.stubNotes || null,
        })),
      });

      // Chain invites: a file handled by a progression business uses THAT business's
      // auto-invite setting — the business controls it, not the sending agent
      // (critique #23). A pure self-progress file keeps the form's choice. TSP's row
      // defaults on, so TSP/agency behaviour is unchanged.
      const chainBusinessId = clientCreate?.progressionBusinessId ?? invitingProgressorBusinessId ?? null;
      let autoSendInvites = input.chain.sendInvites;
      if (chainBusinessId) {
        const invBiz = await prisma.progressionBusiness.findUnique({
          where: { id: chainBusinessId },
          select: { autoChainInvitesEnabled: true },
        });
        autoSendInvites = invBiz?.autoChainInvitesEnabled ?? true;
      }
      if (autoSendInvites) {
        const invitableLinks = createdChain.links.filter(
          (l) =>
            l.transactionId === null &&
            l.stubAgentEmail &&
            CHAIN_EMAIL_RE.test(l.stubAgentEmail),
        );
        for (const link of invitableLinks) {
          await sendChainInvite({
            link: {
              id: link.id,
              stubAgentEmail: link.stubAgentEmail,
              stubAgentName: link.stubAgentName,
              stubPropertyAddress: link.stubPropertyAddress,
              stubAgencyName: link.stubAgencyName,
              inviteStatus: link.inviteStatus,
              inviteResendCount: 0,
              chain: {
                createdByUserId: createdChain.createdByUserId,
                links: createdChain.links.map((l) => ({
                  position: l.position,
                  transactionId: l.transactionId,
                  transaction: l.transaction
                    ? { propertyAddress: l.transaction.propertyAddress }
                    : null,
                  stubPropertyAddress: l.stubPropertyAddress,
                })),
              },
            },
            sentByUserId: session.user.id,
            sentByName: session.user.name ?? "",
          });
        }
      }

      // Self-link the caller's own files into the chain now it exists. Each call
      // links the real file (and folds its own chain in, scope-checked) at the
      // matching end — the drawer already blocked files that couldn't join. Order
      // kept: above entries stack upward, below entries stack down. Best-effort:
      // a failure flags chainFailed but never unsaves the sale.
      const linkScope = getAccessScope(session);
      for (const own of ownFileEntries) {
        const linked = await selfLinkOwnSale({
          chainId: createdChain.id,
          userId: session.user.id,
          transactionId: own.linkTransactionId,
          context: { kind: "spine", direction: own.direction },
          scope: linkScope,
        });
        if (!linked.ok) chainFailed = true;
      }
    } catch (err) {
      console.error("Chain creation failed:", err);
      chainFailed = true;
    }
  }

  // Sale-setup notes → the file's Notes feed (2026-08-19). The new-sale
  // form's notes box stored into PropertyTransaction.notes, a column no
  // screen reads, so the agent's setup notes silently vanished (founder
  // report). Writing them as a normal internal note puts them in the
  // Overview Notes card for both the agency and the internal team, where
  // they can be managed like any other note. The column keeps its value
  // as the raw record.
  if (input.notes?.trim()) {
    await prisma.outboundMessage.create({
      data: {
        transactionId: tx.id,
        agencyId: effectiveAgencyId,
        type: "internal_note",
        // "Setup note" is the marker the Notes card pins on.
        subject: "Setup note",
        contactIds: [],
        content: input.notes.trim(),
        createdById: session.user.id,
        createdByRole: session.user.role,
      },
    }).catch((err) => console.error("Sale-setup note write failed:", err));
  }

  revalidatePath("/transactions");
  revalidatePath("/agent/transactions");
  revalidatePath("/dashboard");

  return { id: tx.id, mosAutoConfirmed, chainFailed };
}

function revalidateTx(id: string) {
  revalidatePath(`/transactions/${id}`, "page");
  revalidatePath(`/agent/transactions/${id}`, "page");
}

const STATUS_LABELS: Record<TransactionStatus, string> = {
  draft: "Draft",
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  withdrawn: "Withdrawn",
};

export async function saveCompletionDateAction(transactionId: string, completionDate: string | null) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    data: { completionDate: completionDate ? new Date(completionDate) : null },
  });

  const dateStr = completionDate
    ? new Date(completionDate).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : null;
  await logActivity(
    transactionId,
    dateStr
      ? `Completion date set to ${dateStr}.`
      : `Completion date removed.`,
    session.user.id
  );

  revalidateTx(transactionId);
}

export async function changeStatusAction(
  transactionId: string,
  status: TransactionStatus,
  fallThroughReason?: string | null,
  // When status === "on_hold", the optional return date the user expects
  // to come back to this file. NULL = indefinite (no auto-surface). Used
  // by the hub's expired-holds card.
  plannedEndAt?: Date | string | null,
  // Closed-loop chain arc (2026-06-05). Required when status === "withdrawn"
  // and the file has a chainLinkId — drives cascade direction in
  // cascadeChainWithdrawal and orphan-segment detachment in
  // splitChainAtBoundary. Caller (StatusControl) collects via the
  // structured radio picker in the withdraw modal.
  withdrawalReason: WithdrawalReason | null = null,
  // When status === "on_hold", the optional free-text "why" captured in the
  // hold modal. Stored on the TransactionHoldPeriod row and surfaced by the
  // hub's holds-needing-attention card.
  holdReason: string | null = null,
) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      id: true,
      status: true,
      chainLinkId: true,
      activeBuyerRoundId: true,
      agencyId: true,
      withdrawnAt: true,
    },
  });
  if (!tx) throw new Error("Transaction not found");
  if (tx.status === status) return;

  // Gate: completing a transaction requires exchange + legal completion milestones confirmed
  if (status === "completed") {
    const exchangeCodes = ["VM19", "PM26"];
    const completionCodes = ["VM20", "PM27"];
    const gateDefs = await prisma.milestoneDefinition.findMany({
      where: { code: { in: [...exchangeCodes, ...completionCodes] } },
      select: { id: true, code: true },
    });
    const gateDefIds = gateDefs.map((d) => d.id);
    // Round-scoped status-flip gate check — VM19/PM26/VM20/PM27 codes;
    // forRound's OR picks vendor file-level OR active-round purchaser.
    const statusGateTx = await prisma.propertyTransaction.findUnique({
      where: { id: transactionId },
      select: { activeBuyerRoundId: true },
    });
    const statusGateScope = forRound(statusGateTx?.activeBuyerRoundId ?? null, transactionId);
    const gateCompletions = await prisma.milestoneCompletion.findMany({
      where: {
        transactionId,
        milestoneDefinitionId: { in: gateDefIds },
        state: "complete",
        ...milestoneScopeWhere(statusGateScope),
      },
      select: { milestoneDefinitionId: true },
    });
    const completedDefIds = new Set(gateCompletions.map((c) => c.milestoneDefinitionId));
    const hasExchanged = gateDefs.some((d) => exchangeCodes.includes(d.code) && completedDefIds.has(d.id));
    const hasLegalCompletion = gateDefs.some((d) => completionCodes.includes(d.code) && completedDefIds.has(d.id));

    if (!hasExchanged || !hasLegalCompletion) {
      throw new Error(
        "Cannot mark as completed before confirming exchange and legal completion milestones. " +
        "Please confirm those milestones on the file first."
      );
    }
  }

  // Hold-period lifecycle:
  //   - When entering on_hold from any status: open a new TransactionHoldPeriod
  //     row with the optional plannedEndAt. The hold-duration helpers, the
  //     hub's expired-holds card, and the median-time calculations all need
  //     this row to exist while status=on_hold.
  //   - When leaving on_hold (to active/completed/withdrawn): close the
  //     currently-open period (endedAt = now). updateMany handles the
  //     defensive case of multiple open periods.
  const enteringHold = status === "on_hold" && tx.status !== "on_hold";
  const leavingHold  = tx.status === "on_hold" && status !== "on_hold";
  // Reactivation: a withdrawn sale comes back to life (the buyer recommitted).
  // Everything the withdrawal cancelled is resurrected and every paused clock is
  // shifted forward by how long it sat withdrawn, so it resumes where it left off
  // rather than reading as wildly overdue.
  const reactivating = tx.status === "withdrawn" && status === "active";
  const plannedEndAtDate: Date | null = plannedEndAt
    ? (plannedEndAt instanceof Date ? plannedEndAt : new Date(plannedEndAt))
    : null;

  // Phase-2 PR 1 (fall-through cancellation): when the status flips to
  // withdrawn, mirror what relistTransactionImpl already does at relist time
  // — cancel open buyer-side PM ReminderLogs + ChaseTasks for the active
  // round, AND close any open TransactionHoldPeriods. Mirrored here so the
  // withdraw-no-relist path is also covered (Ellis can withdraw and never
  // relist — open chases were previously firing at the dead buyer forever).
  // Idempotent via the status / endedAt guards: re-running on already-
  // cancelled / already-closed rows is a no-op.
  //
  // Semantics locked by the Phase-2 plan: status="cancelled",
  // statusReason="sale fell through".
  type CancellationSummary = {
    buyerRoundId: string;
    cancelledLogIds: string[];
    cancelledChaseIds: string[];
    cancelledClientChaseStateCount: number;
    holdsClosed: number;
  };

  // Closed-loop chain arc (2026-06-05): build the chainSnapshot BEFORE the
  // $transaction opens, so we capture the chain shape as it stood at the
  // moment of the withdraw click (before any link state mutates). The
  // snapshot is persisted onto the active BuyerRound inside the
  // transaction. Only built when status === "withdrawn" AND the file has
  // a chainLinkId — there's nothing chain-shaped to snapshot otherwise.
  let chainSnapshotForRound: Prisma.InputJsonValue | null = null;
  if (status === "withdrawn" && tx.chainLinkId) {
    chainSnapshotForRound = await buildChainSnapshotForWithdrawal(
      tx.chainLinkId,
      withdrawalReason,
    );
  }

  const cancellationSummary = await prisma.$transaction(async (ptx): Promise<CancellationSummary | null> => {
    await ptx.propertyTransaction.update({
      where: { id: transactionId },
      data: {
        status,
        fallThroughReason: status === "withdrawn" ? (fallThroughReason ?? null) : null,
        // Structured withdrawal classification (closed-loop arc 2026-06-05).
        // Nulled on any non-withdrawn status change so a previously-
        // withdrawn-then-relisted-then-paused file doesn't carry a stale
        // reason forward.
        withdrawalReason: status === "withdrawn" ? withdrawalReason : null,
        // Stamp the withdrawal moment so a later reactivation knows the paused
        // duration; clear it on the way back to active. Untouched by other
        // transitions (e.g. active -> on_hold) so the clock stays accurate.
        withdrawnAt: status === "withdrawn" ? new Date() : reactivating ? null : undefined,
      },
    });

    // Enquiries rework: keep the enquiries tracker honest across status changes.
    //   - Terminal (withdrawn / completed): close the loop for good, so its
    //     chase can never fire again and it stops counting as "open" anywhere.
    //   - Returning to active from a hold: restart the chase clock so the weeks
    //     paused don't trigger an instant "stalled" escalation on day one back.
    //   - Entering on_hold: no change needed — the chase cron already skips
    //     non-active files; the loop resumes cleanly when the file reactivates.
    if (status === "withdrawn" || status === "completed") {
      await ptx.enquiryTracker.updateMany({
        where: { transactionId, closedAt: null },
        data: { closedAt: new Date() },
      });
      await ptx.enquiryRaiseChase.updateMany({
        where: { transactionId, closedAt: null },
        data: { closedAt: new Date() },
      });
    } else if (leavingHold && status === "active") {
      await ptx.enquiryTracker.updateMany({
        where: { transactionId, closedAt: null },
        // Reset the movement anchor too, not just lastChasedAt: the escalation
        // clock measures silence from lastMovementAt, so without this the next
        // cron re-stalls the loop instantly on day one back (critique F3).
        data: { lastChasedAt: new Date(), lastMovementAt: new Date(), escalatedAt: null },
      });
      await ptx.enquiryRaiseChase.updateMany({
        where: { transactionId, closedAt: null },
        data: { lastNudgedAt: new Date(), escalatedAt: null },
      });
    }

    // Persist the chain snapshot to the active BuyerRound. The round
    // stays "active" until the file is relisted (at which point the
    // existing STEP 1 archive logic carries the snapshot into the drawer).
    // If the file is withdrawn but never relisted, the snapshot still
    // sits on the round for any future drawer / audit access.
    if (chainSnapshotForRound !== null && tx.activeBuyerRoundId) {
      await ptx.buyerRound.update({
        where: { id: tx.activeBuyerRoundId },
        data: { chainSnapshot: chainSnapshotForRound },
      });
    }
    if (enteringHold) {
      await ptx.transactionHoldPeriod.create({
        data: {
          transactionId,
          startedAt: new Date(),
          startedById: session.user.id,
          plannedEndAt: plannedEndAtDate,
          reason: holdReason?.trim() ? holdReason.trim().slice(0, 500) : null,
        },
      });
    }
    if (leavingHold) {
      await ptx.transactionHoldPeriod.updateMany({
        where: { transactionId, endedAt: null },
        data: { endedAt: new Date(), endedById: session.user.id },
      });
    }
    if (status === "withdrawn" && tx.activeBuyerRoundId) {
      // 1. Cancel PM-targeted active ReminderLogs for the active buyer round.
      const logs = await ptx.reminderLog.findMany({
        where: {
          transactionId,
          buyerRoundId: tx.activeBuyerRoundId,
          status: "active",
          reminderRule: { targetMilestoneCode: { startsWith: "PM" } },
        },
        select: { id: true },
      });
      const cancelledLogIds = logs.map((l) => l.id);
      if (cancelledLogIds.length > 0) {
        await ptx.reminderLog.updateMany({
          where: { id: { in: cancelledLogIds } },
          data: { status: "cancelled", statusReason: "sale fell through" },
        });
      }
      // 2. Cancel pending ChaseTasks under those logs.
      let cancelledChaseIds: string[] = [];
      if (cancelledLogIds.length > 0) {
        const tasks = await ptx.chaseTask.findMany({
          where: { reminderLogId: { in: cancelledLogIds }, status: "pending" },
          select: { id: true },
        });
        cancelledChaseIds = tasks.map((t) => t.id);
        if (cancelledChaseIds.length > 0) {
          await ptx.chaseTask.updateMany({
            where: { id: { in: cancelledChaseIds } },
            data: { status: "cancelled" },
          });
        }
      }
      // 3. Cancel active ClientChaseState rows on this transaction. The
      //    file is dead — no further client chases should fire, whether
      //    or not a relist follows. Without this, stale "active" rows
      //    survive and the agent's Reminders tab keeps surfacing them as
      //    "Upcoming (predicted)" with dates in the past (the prediction
      //    code in lib/services/automated-emails-preview.ts walks active
      //    CCS rows). Covers vendor + purchaser sides — vendor CCS gets
      //    cancelled too since the file as a whole is dead.
      //    Idempotent via status="active" precondition.
      const ccsResult = await ptx.clientChaseState.updateMany({
        // Cancel active AND escalated rows: an escalated row (handed to the
        // agent for no-reply) is just as dead as an active one once the file
        // falls through, and leaving it behind let a relisted file's previous
        // buyer surface in the new round (4 Old Oak, 2026-09-30 audit). The
        // relist path deletes these outright too; this covers the withdraw-
        // without-relist case.
        where: { transactionId, status: { in: ["active", "escalated"] } },
        // 2026-07-13 (Chunk 6f/7): stamp the SAME plain-English string
        // the ReminderLog statusReason on line 617 uses so the two models
        // read consistently in the chase-history panel.
        data: { status: "cancelled", statusReason: "sale fell through" },
      });

      // 4. Close any open TransactionHoldPeriods. Belt-and-braces beyond
      //    the existing leavingHold path — that path only fires when the
      //    PREVIOUS status was on_hold. A file that was active with a stale
      //    open hold row (defensive — shouldn't happen via the normal flow)
      //    still gets closed here. Idempotent via where endedAt IS NULL.
      const holdResult = await ptx.transactionHoldPeriod.updateMany({
        where: { transactionId, endedAt: null },
        data: { endedAt: new Date(), endedById: session.user.id },
      });
      return {
        buyerRoundId: tx.activeBuyerRoundId,
        cancelledLogIds,
        cancelledChaseIds,
        cancelledClientChaseStateCount: ccsResult.count,
        holdsClosed: holdResult.count,
      };
    }

    // Reactivation (withdrawn -> active): resume where it left off.
    if (reactivating) {
      const now = new Date();
      // How long the file sat withdrawn. Legacy files withdrawn before withdrawnAt
      // existed shift by 0 (we simply resurrect without re-timing).
      const gapSeconds = tx.withdrawnAt ? Math.max(0, Math.round((now.getTime() - tx.withdrawnAt.getTime()) / 1000)) : 0;

      // 1. Resurrect the reminders the withdrawal cancelled ("sale fell through").
      const resurrectLogs = await ptx.reminderLog.findMany({
        where: { transactionId, status: "cancelled", statusReason: "sale fell through" },
        select: { id: true },
      });
      const resurrectLogIds = resurrectLogs.map((l) => l.id);
      if (resurrectLogIds.length > 0) {
        await ptx.reminderLog.updateMany({
          where: { id: { in: resurrectLogIds } },
          data: { status: "active", statusReason: null },
        });
        // The chase tasks under those logs were pending when cancelled by withdraw.
        await ptx.chaseTask.updateMany({
          where: { reminderLogId: { in: resurrectLogIds }, status: "cancelled" },
          data: { status: "pending" },
        });
      }
      // Resurrect the client chases cancelled by the withdrawal.
      await ptx.clientChaseState.updateMany({
        where: { transactionId, status: "cancelled", statusReason: "sale fell through" },
        data: { status: "active", statusReason: null },
      });

      // 2. Shift every now-active clock forward by the paused gap so nothing reads
      //    as overdue. Covers the just-resurrected rows AND any that were never
      //    cancelled (e.g. vendor-side reminders that simply didn't fire while the
      //    file was inactive). Column arithmetic -> raw SQL (Prisma can't express it).
      if (gapSeconds > 0) {
        await ptx.$executeRaw`UPDATE "ReminderLog" SET "nextDueDate" = "nextDueDate" + (${gapSeconds})::bigint * interval '1 second', "snoozedUntil" = CASE WHEN "snoozedUntil" IS NOT NULL THEN "snoozedUntil" + (${gapSeconds})::bigint * interval '1 second' ELSE NULL END WHERE "transactionId" = ${transactionId} AND "status" = 'active'`;
        await ptx.$executeRaw`UPDATE "ChaseTask" SET "dueDate" = "ChaseTask"."dueDate" + (${gapSeconds})::bigint * interval '1 second' FROM "ReminderLog" WHERE "ChaseTask"."reminderLogId" = "ReminderLog".id AND "ReminderLog"."transactionId" = ${transactionId} AND "ChaseTask"."status" = 'pending'`;
        // Client-chase next send = addWorkingDays(lastChasedAt, repeat), so pushing
        // lastChasedAt forward moves the next chase forward by the gap (the cron
        // clamps a future value to now, so they're never chased the instant back).
        await ptx.$executeRaw`UPDATE "ClientChaseState" SET "lastChasedAt" = "lastChasedAt" + (${gapSeconds})::bigint * interval '1 second' WHERE "transactionId" = ${transactionId} AND "status" = 'active' AND "lastChasedAt" IS NOT NULL`;
      }

      // 3. Reopen the enquiry trackers THIS withdrawal closed (closedAt at/after the
      //    withdrawal moment, so a genuinely-resolved enquiry isn't reopened), and
      //    reset the movement anchors like the leaving-hold path so the escalation
      //    clock doesn't instantly re-stall on day one back.
      if (tx.withdrawnAt) {
        await ptx.enquiryTracker.updateMany({
          where: { transactionId, closedAt: { gte: tx.withdrawnAt } },
          data: { closedAt: null, lastChasedAt: now, lastMovementAt: now, escalatedAt: null },
        });
        await ptx.enquiryRaiseChase.updateMany({
          where: { transactionId, closedAt: { gte: tx.withdrawnAt } },
          data: { closedAt: null, lastNudgedAt: now, escalatedAt: null },
        });
      }

      // 4. Chain: the withdrawal cascade detached this file and notified the
      //    neighbouring agents, so it can't be safely auto-reconnected. Flag a
      //    one-tap "reconnect the chain" prompt instead (only when it was actually
      //    in a chain at withdrawal).
      await ptx.propertyTransaction.update({
        where: { id: transactionId },
        data: { chainReconnectPending: tx.chainLinkId != null },
      });
    }
    return null;
  });

  // Command Centre event log. Fires once per status mutation. Note: sale_completed
  // is emitted from the milestone path (VM20/PM27 confirmation) per DECISION 4, NOT
  // here when status → "completed". The status path is canonical for transaction_archived
  // (status → "withdrawn") since there is no equivalent milestone for archiving.
  await recordEvent({
    type: "transaction_status_changed",
    agencyId: session.user.agencyId || undefined,
    userId: session.user.id,
    entityType: "PropertyTransaction",
    entityId: transactionId,
    metadata: { from: tx.status, to: status },
  });
  if (status === "withdrawn") {
    // Extend the existing transaction_archived event metadata with the
    // cancellation summary captured inside the $transaction above
    // (Phase-2 PR 1). Doing this here rather than emitting a separate
    // reminder_cancelled_at_fall_through event avoids a Prisma enum
    // migration; the existing event already fires per withdraw so the
    // audit row count stays at 1-per-withdraw.
    await recordEvent({
      type: "transaction_archived",
      agencyId: session.user.agencyId || undefined,
      userId: session.user.id,
      entityType: "PropertyTransaction",
      entityId: transactionId,
      metadata: {
        ...(fallThroughReason ? { reason: fallThroughReason } : {}),
        ...(cancellationSummary
          ? {
              cancellation: {
                hookPoint: "withdraw" as const,
                reason: "sale fell through",
                buyerRoundId: cancellationSummary.buyerRoundId,
                cancelledLogIds: cancellationSummary.cancelledLogIds,
                cancelledChaseIds: cancellationSummary.cancelledChaseIds,
                cancelledClientChaseStateCount: cancellationSummary.cancelledClientChaseStateCount,
                holdsClosed: cancellationSummary.holdsClosed,
              },
            }
          : {}),
      },
    });
  }

  const reasonNote = status === "withdrawn" && fallThroughReason
    ? ` Reason: ${fallThroughReason}.`
    : "";

  await prisma.outboundMessage.create({
    data: {
      transactionId,
      type: "internal_note",
      contactIds: [],
      content: `Sale status changed from ${STATUS_LABELS[tx.status]} to ${STATUS_LABELS[status]}.${reasonNote}`,
      createdById: session.user.id,
      isAuditNote: true,
    },
  });

  if (status === "completed") {
    // Phase 1 perceived-performance (2026-09-17): was a bare fire-and-forget
    // with no guaranteed runway once the response ended; after() keeps the
    // invocation alive until the surveys are handed off. Same call, same
    // logging.
    after(async () => {
      await sendCompletionSurveys(transactionId).catch(console.error);
    });
  }

  if (status === "withdrawn" && tx.chainLinkId) {
    // Closed-loop chain arc (2026-06-05). The cascade direction(s) AND the
    // orphan-segment detachment side are both derived from the structured
    // WithdrawalReason chosen in the modal. Defaults fall back to OTHER
    // (cascade both, no split) for legacy callers / safety — the StatusControl
    // form requires a reason before Confirm is enabled.
    const reasonForCascade = withdrawalReason ?? "OTHER";
    const rule = CHAIN_CASCADE_RULES[reasonForCascade];
    // Phase 1 perceived-performance (2026-09-17): this cascade was a detached
    // `void (async () => ...)` — chain-integrity work with no guaranteed
    // runway on serverless. after() guarantees it completes; the body is
    // unchanged.
    after(async () => {
      try {
        if (rule.cascadeDirections.length > 0) {
          await cascadeChainWithdrawal(tx.chainLinkId!, rule.cascadeDirections);
        } else {
          // CHAIN_COLLAPSE_ABOVE — just mark our link WITHDRAWN locally;
          // upstream cascade is already in motion and shouldn't be doubled.
          await prisma.chainLink.update({
            where: { id: tx.chainLinkId! },
            data: { withdrawalStatus: "WITHDRAWN" },
          });
        }
        if (rule.orphanDirection) {
          const splitResult = await splitChainAtBoundary({
            withdrawingLinkId: tx.chainLinkId!,
            orphanDirection: rule.orphanDirection,
            agencyId: tx.agencyId,
            withdrawingTransactionId: transactionId,
          });
          // Fold the split metadata back into the round's chainSnapshot so
          // the drawer's "Chain at withdrawal" section can render the
          // detached-segment banner without a second query.
          if (splitResult.kind === "split" && tx.activeBuyerRoundId) {
            const round = await prisma.buyerRound.findUnique({
              where: { id: tx.activeBuyerRoundId },
              select: { chainSnapshot: true },
            });
            const current = (round?.chainSnapshot as Record<string, unknown> | null) ?? {};
            await prisma.buyerRound.update({
              where: { id: tx.activeBuyerRoundId },
              data: {
                chainSnapshot: {
                  ...current,
                  detachedSegment: {
                    chainId: splitResult.orphanChainId,
                    splitAt: new Date().toISOString(),
                    notifiedRecipientLinkId: splitResult.notifiedRecipientLinkId,
                  },
                } as Prisma.InputJsonValue,
              },
            });
          }
        }
      } catch (err) {
        console.error("[changeStatusAction] chain cascade/split failed", err);
      }
    });
  }

  revalidateTx(transactionId);
  // A status change (withdraw / hold / complete) moves the file between hub
  // buckets and All-Files tabs, so refresh those aggregate surfaces too.
  revalidatePath("/agent/hub");
  revalidatePath("/agent/transactions");
}

// Dismiss the "reconnect the chain" prompt shown after a reactivation — either
// because the chain has been reconnected or because the sale genuinely needs no
// chain now. Scope-gated like every other write on the file.
export async function clearChainReconnectPendingAction(transactionId: string) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");
  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    data: { chainReconnectPending: false },
  });
  revalidateTx(transactionId);
}

export async function savePriceAction(transactionId: string, purchasePrice: number) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, purchasePrice: true, activeBuyerRoundId: true },
  });
  if (!tx) throw new Error("Transaction not found");

  if (tx.purchasePrice !== purchasePrice) {
    // Phase 1 commit 4e — PriceHistory rows are buyer-side by Phase 0
    // attribution rule (the price is always the buyer's offer). Stamp
    // the active round so post-relist a price change on round 2 is
    // attributed correctly.
    await prisma.priceHistory.create({
      data: {
        transactionId,
        oldPrice: tx.purchasePrice,
        newPrice: purchasePrice,
        changedById: session.user.id,
        buyerRoundId: tx.activeBuyerRoundId,
      },
    });
    const oldFmt = tx.purchasePrice ? `£${(tx.purchasePrice / 100).toLocaleString("en-GB")}` : "not set";
    const newFmt = `£${(purchasePrice / 100).toLocaleString("en-GB")}`;
    await prisma.outboundMessage.create({
      data: {
        transactionId, type: "internal_note", contactIds: [],
        content: `Purchase price updated from ${oldFmt} to ${newFmt}.`,
        createdById: session.user.id,
        isAuditNote: true,
      },
    });
  }

  await prisma.propertyTransaction.update({ where: { id: transactionId }, data: { purchasePrice } });
  revalidateTx(transactionId);
}

// Calendar-day equality on the stored expected-exchange dates, compared in UTC
// (both are date-only values persisted at UTC midnight). Used to decide whether
// a date genuinely moved before telling clients.
function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

// Apply a manual exchange-date to ONE file as an override: write it, capture
// prediction history, tell that file's clients (only when the date genuinely
// moved), and log activity. Used to fan a single chain-wide date out across
// every managed file in the same chain, so a chain always exchanges on one day.
// Never touches an exchanged file (its stored date is the real one). `synced`
// tags the activity line on the auto-updated siblings so it's clear which file
// the agent actually clicked. Best-effort per file: a failure on one sibling
// does not roll back the others.
async function applyExchangeDateOverride(opts: {
  transactionId: string;
  newDate: Date; // already rolled to a business day by the caller
  actorId: string;
  actorName: string;
  verb: "set" | "revised" | "recalibrated";
  synced: boolean;
  // When the caller has already mutated this file's stored dates before calling
  // (the recalibrate flow refreshes predictions first), pass the file's
  // client-visible date from BEFORE that mutation so the change-only note fires
  // against the real prior date. Omit to read the current stored date.
  notifyBaseline?: Date | null;
}): Promise<void> {
  const before = await prisma.propertyTransaction.findUnique({
    where: { id: opts.transactionId },
    select: { overridePredictedDate: true, expectedExchangeDate: true, exchangedAt: true },
  });
  if (!before || before.exchangedAt) return; // never overwrite a real exchanged date
  const priorEffective =
    opts.notifyBaseline !== undefined
      ? opts.notifyBaseline
      : before.overridePredictedDate ?? before.expectedExchangeDate;

  await prisma.$transaction(async (txc) => {
    await txc.propertyTransaction.update({
      where: { id: opts.transactionId },
      data: { overridePredictedDate: opts.newDate, exchangeReminderSnoozedUntil: null },
    });
    await recordPredictionChangeIfMoved(txc, {
      transactionId: opts.transactionId,
      field: "overridePredictedDate",
      previousDate: before.overridePredictedDate,
      predictedDate: opts.newDate,
      source: "manual_override",
      isOverride: true,
      changedByUserId: opts.actorId,
    });
  });

  // Change-only client note (mirrors the primary path).
  if (priorEffective && !isSameCalendarDay(priorEffective, opts.newDate)) {
    await postExchangeDateUpdateToClients(opts.transactionId, opts.newDate, opts.actorId).catch(() => {});
  }

  const dateStr = opts.newDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const verbText =
    opts.verb === "set"
      ? `Expected exchange date set to ${dateStr}`
      : opts.verb === "revised"
        ? `Expected exchange date updated to ${dateStr}`
        : `Expected exchange date recalculated to ${dateStr}`;
  await logActivity(
    opts.transactionId,
    `${verbText}${opts.synced ? " and synced across the chain" : ""}.`,
    opts.actorId,
  );
  revalidateTx(opts.transactionId);
}

export async function saveOverrideDateAction(transactionId: string, overridePredictedDate: string | null) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, overridePredictedDate: true, expectedExchangeDate: true },
  });
  if (!tx) throw new Error("Transaction not found");

  // Exchange never lands on a weekend — roll a weekend pick to the Monday.
  const newDate = overridePredictedDate ? rollToBusinessDay(new Date(overridePredictedDate)) : null;

  // Update + capture-only prediction history (PR4), transactionally coupled so a
  // failed history insert rolls back the override write (irrecoverable data).
  // Change-only: the helper no-ops when the calendar day is unchanged.
  await prisma.$transaction(async (txc) => {
    await txc.propertyTransaction.update({
      where: { id: transactionId },
      data: { overridePredictedDate: newDate },
    });
    await recordPredictionChangeIfMoved(txc, {
      transactionId,
      field: "overridePredictedDate",
      previousDate: tx.overridePredictedDate,
      predictedDate: newDate,
      source: newDate ? "manual_override" : "override_cleared",
      isOverride: true,
      changedByUserId: session.user.id,
    });
  });

  // Client-visible portal entry — only when an existing expected date moves to a
  // different date. First-time set (no prior stored date) and clearing stay
  // silent, per the portal feature-ledger decision (2026-08-30).
  const priorExpected = tx.overridePredictedDate ?? tx.expectedExchangeDate;
  if (newDate && priorExpected && !isSameCalendarDay(priorExpected, newDate)) {
    await postExchangeDateUpdateToClients(transactionId, newDate, session.user.id);
  }

  const dateStr = newDate
    ? newDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : null;
  await logActivity(
    transactionId,
    dateStr
      ? `Expected exchange date set to ${dateStr}.`
      : `Expected exchange date removed.`,
    session.user.id
  );

  revalidateTx(transactionId);

  // Chain sync: a chain exchanges on one day, so fan a real date-set out to every
  // other file we manage in this chain (clearing stays local — nothing to sync).
  if (newDate) {
    const siblingIds = await getManagedChainSiblingIds(transactionId, scope);
    for (const sid of siblingIds) {
      await applyExchangeDateOverride({
        transactionId: sid,
        newDate,
        actorId: session.user.id,
        actorName: session.user.name ?? "Your team",
        verb: "set",
        synced: true,
      });
    }
    if (siblingIds.length > 0) revalidatePath("/agent/hub", "page");
  }
}

// Scenario D: revise the exchange date on a file that's gone quiet past its
// predicted date. Writes a manual override (which wins on every display surface
// and drops the file out of the hub's overdue list) and records that both
// parties were spoken to. The hard block — bothPartiesInformed must be true —
// is enforced here as well as in the modal, so a date never slides in silence.
// See docs/active/three-notes-distilled-2026-08-26.md (Note 1, Scenario D).
export async function reviseOverdueExchangeDateAction(input: {
  transactionId: string;
  newDate: string; // ISO yyyy-mm-dd from the date input
  bothPartiesInformed: boolean;
}) {
  const session = await requireSession();

  if (!input.bothPartiesInformed) {
    throw new Error("Confirm both parties have been told before revising the date");
  }
  const parsedRaw = new Date(input.newDate);
  if (Number.isNaN(parsedRaw.getTime())) {
    throw new Error("Enter a valid date");
  }
  // Exchange never lands on a weekend — roll a weekend pick to the Monday.
  const parsed = rollToBusinessDay(parsedRaw);

  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true, overridePredictedDate: true, expectedExchangeDate: true },
  });
  if (!tx) throw new Error("Transaction not found");

  // Update + capture-only prediction history (PR4), transactionally coupled.
  await prisma.$transaction(async (txc) => {
    await txc.propertyTransaction.update({
      where: { id: input.transactionId },
      data: { overridePredictedDate: parsed },
    });
    await recordPredictionChangeIfMoved(txc, {
      transactionId: input.transactionId,
      field: "overridePredictedDate",
      previousDate: tx.overridePredictedDate,
      predictedDate: parsed,
      source: "manual_override",
      isOverride: true,
      changedByUserId: session.user.id,
    });
  });

  // Client-visible portal entry — only when an existing expected date moves to a
  // different date (skip a first-ever set), per the feature-ledger decision.
  const priorExpected = tx.overridePredictedDate ?? tx.expectedExchangeDate;
  if (priorExpected && !isSameCalendarDay(priorExpected, parsed)) {
    await postExchangeDateUpdateToClients(input.transactionId, parsed, session.user.id);
  }

  const dateStr = parsed.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  await logActivity(
    input.transactionId,
    `Expected exchange date updated to ${dateStr}.`,
    session.user.id,
  );

  revalidateTx(input.transactionId);
  revalidatePath("/agent/hub", "page");

  // Chain sync: the whole chain moves to the revised date.
  const siblingIds = await getManagedChainSiblingIds(input.transactionId, scope);
  for (const sid of siblingIds) {
    await applyExchangeDateOverride({
      transactionId: sid,
      newDate: parsed,
      actorId: session.user.id,
      actorName: session.user.name ?? "Your team",
      verb: "revised",
      synced: true,
    });
  }
}

// Hub "Exchange date passed" quick-action: RECALIBRATE. Drop any manual override
// and re-run the system estimate from today (which pushes the date forward off
// the remaining critical path), so a file you're still working stops nagging with
// a fresh, honest estimate rather than a fake set date.
export async function recalibrateExchangeDateAction(transactionId: string): Promise<{ ok: boolean; newDate?: string | null }> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, overridePredictedDate: true, expectedExchangeDate: true },
  });
  if (!tx) throw new Error("Transaction not found");

  // Chain sync: if we manage other files in this chain, recalibrate re-derives
  // EVERY file from its own progress, then pins the whole chain to the LATEST of
  // those dates — the bottleneck the chain has to wait for ("same day or not at
  // all"). Only files we can access move; a neighbouring agency's sale is theirs
  // to set. Single files (no managed chain-mates) keep the plain behaviour below.
  const siblingIds = await getManagedChainSiblingIds(transactionId, scope);
  if (siblingIds.length > 0) {
    const allIds = [transactionId, ...siblingIds];

    // Snapshot each file's client-visible date BEFORE we refresh, so the
    // change-only client note fires against the true prior date.
    const priors = await prisma.propertyTransaction.findMany({
      where: { id: { in: allIds } },
      select: { id: true, overridePredictedDate: true, expectedExchangeDate: true },
    });
    const baseline = new Map(
      priors.map((p) => [p.id, p.overridePredictedDate ?? p.expectedExchangeDate]),
    );

    // Re-derive each file's own progress-based prediction (refresh ignores any
    // override), collecting the fresh dates.
    const predictions: Date[] = [];
    for (const id of allIds) {
      const p = await refreshExpectedExchangeDate(id).catch(() => null);
      if (p) predictions.push(p);
    }

    let chainDateStr: string | null = null;
    if (predictions.length > 0) {
      const chainDate = rollToBusinessDay(
        new Date(Math.max(...predictions.map((d) => d.getTime()))),
      );
      chainDateStr = chainDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      for (const id of allIds) {
        await applyExchangeDateOverride({
          transactionId: id,
          newDate: chainDate,
          actorId: session.user.id,
          actorName: session.user.name ?? "Your team",
          verb: "recalibrated",
          synced: id !== transactionId,
          notifyBaseline: baseline.get(id) ?? null,
        });
      }
    }
    revalidatePath("/agent/hub", "page");
    return { ok: true, newDate: chainDateStr };
  }

  // ── Single file (no managed chain-mates): plain recalibrate ──
  const priorExpected = tx.overridePredictedDate ?? tx.expectedExchangeDate;
  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    data: { overridePredictedDate: null, exchangeReminderSnoozedUntil: null },
  });
  const predicted = await refreshExpectedExchangeDate(transactionId).catch(() => null);

  // Tell clients on the portal only when the date actually moves to a new day
  // (mirrors saveOverrideDateAction). A no-move recalibrate stays silent.
  if (predicted && priorExpected && !isSameCalendarDay(priorExpected, predicted)) {
    await postExchangeDateUpdateToClients(transactionId, predicted, session.user.id).catch(() => {});
  }

  const dateStr = predicted
    ? predicted.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : null;
  await logActivity(
    transactionId,
    dateStr
      ? `Expected exchange date recalculated to ${dateStr}.`
      : `Expected exchange date recalculated.`,
    session.user.id,
  );
  revalidateTx(transactionId);
  revalidatePath("/agent/hub", "page");
  return { ok: true, newDate: dateStr };
}

// Hub "Exchange date passed" quick-action: SNOOZE. Suppress the nag for a few
// working days without setting a fake date — for "I'm on it, check back later".
export async function snoozeExchangeReminderAction(transactionId: string): Promise<{ ok: boolean }> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  const until = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000); // ~4 days
  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    data: { exchangeReminderSnoozedUntil: until },
  });
  revalidatePath("/agent/hub", "page");
  return { ok: true };
}

export async function saveAgentFeeAction(input: {
  transactionId: string;
  agentFeeAmount: number | null;
  agentFeePercent: number | null;
  agentFeeIsVatInclusive: boolean;
}) {
  const session = await requireSession();
  if (session.user.role === "sales_progressor") throw new Error("Forbidden: sales_progressor cannot edit commercial fee data");
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  await prisma.propertyTransaction.update({
    where: { id: input.transactionId },
    data: {
      agentFeeAmount: input.agentFeeAmount,
      agentFeePercent: input.agentFeePercent,
      agentFeeIsVatInclusive: input.agentFeeIsVatInclusive,
    },
  });

  await logActivity(
    input.transactionId,
    `Agent fee updated.`,
    session.user.id
  );

  revalidateTx(input.transactionId);
}

// Director-only: change which agency user OWNS a file (agentUserId on
// PropertyTransaction). Negotiators can't reassign. Internal staff can't
// use this — assigning an internal progressor goes through
// assignUserAction below (which writes assignedUserId, a different field).
//
// Validates that:
//   - caller is a director
//   - file is in caller's agency
//   - target user is a director or negotiator in the same agency
//
// Writes an activity-feed note so the change is visible on the file timeline.
export async function reassignAgentAction(transactionId: string, newAgentUserId: string) {
  const session = await requireSession();
  if (!session.user.agencyId) {
    throw new Error("Forbidden: caller has no agency");
  }
  // Guard: a file must always have an owner — reassigning to "nobody" is what
  // left files ownerless-and-hidden before. Never allow an empty target.
  if (!newAgentUserId?.trim()) {
    throw new Error("Pick an owner to reassign to.");
  }
  if (session.user.role !== "director") {
    // In-house progression agencies let any CM/progressor change the owner (the
    // originating client manager), per the "anyone can, if it's logged" rule.
    // Elsewhere this stays director-only.
    const agency = await prisma.agency.findUnique({
      where: { id: session.user.agencyId },
      select: { inHouseProgressionEnabled: true },
    });
    const mayReassign = agency?.inHouseProgressionEnabled && session.user.role === "negotiator";
    if (!mayReassign) {
      throw new Error("Forbidden: only a director can reassign a file");
    }
  }

  const tx = await prisma.propertyTransaction.findFirst({
    where: { id: transactionId, agencyId: session.user.agencyId },
    select: { id: true, agentUserId: true, agencyId: true, originalAgentUserId: true },
  });
  if (!tx) throw new Error("File not found in your agency");

  const target = await prisma.user.findUnique({
    where: { id: newAgentUserId },
    select: { id: true, name: true, agencyId: true, role: true },
  });
  if (!target || target.agencyId !== session.user.agencyId) {
    throw new Error("Cannot assign to a user outside your agency");
  }
  if (target.role !== "director" && target.role !== "negotiator") {
    throw new Error("Cannot assign to a non-agent user");
  }

  if (tx.agentUserId === newAgentUserId) {
    return; // no-op
  }

  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    data: {
      agentUserId: newAgentUserId,
      // Preserve the original adder. If a legacy row never captured one, pin it to
      // the owner being replaced now (the closest we have to "who added it").
      originalAgentUserId: tx.originalAgentUserId ?? tx.agentUserId ?? newAgentUserId,
    },
  });

  await logActivity(
    transactionId,
    `File reassigned to ${target.name ?? target.id}.`,
    session.user.id,
  );

  revalidatePath(`/agent/transactions/${transactionId}`);
  revalidatePath(`/agent/transactions`);
}

export async function assignUserAction(transactionId: string, assignedUserId: string | null) {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const tx = await prisma.propertyTransaction.findFirst({
    where: { id: transactionId },
    select: { id: true, assignedUserId: true, progressionBusinessId: true, agencyId: true },
  });
  if (!tx) throw new Error("Transaction not found");

  // Who may assign: a TSP admin (scope "all") on any file; OR the OWNER of the
  // external progression business that owns THIS file — they manage their own
  // team's workload. Regular business members and agency users cannot (owner-only
  // for now; widening to members is a tracked backlog decision). The owner is
  // bound to their own business: the check below fails for any file outside it,
  // and for TSP files (progressionBusinessId = null) only the admin branch passes,
  // so nothing changes for TSP.
  // "all" = TSP admin; "platform" = founder/superadmin (a superset of admin —
  // see getAccessScope, where the platform scope is split out and checked first).
  // Both may assign any file. Omitting "platform" is what blocked the founder
  // from assigning after the scope split (2026-10-19).
  let allowed = scope.kind === "all" || scope.kind === "platform";
  if (!allowed && tx.progressionBusinessId && progressionBusinessesEnabled()) {
    const owner = await resolveBusinessOwner(session);
    allowed = !!owner && owner.businessId === tx.progressionBusinessId;
  }
  // In-house progression: any agency user (CM or progressor) may set the
  // progressor on their own agency's self-managed sale, when the agency has the
  // workflow enabled. The change is logged below, per the rule that anyone can
  // assign as long as it's recorded. See docs/active/in-house-progression.
  let inHouseAgencyAssign = false;
  if (
    !allowed && !tx.progressionBusinessId && tx.agencyId &&
    session.user.agencyId === tx.agencyId &&
    (session.user.role === "director" || session.user.role === "negotiator")
  ) {
    const agency = await prisma.agency.findUnique({
      where: { id: tx.agencyId },
      select: { inHouseProgressionEnabled: true },
    });
    if (agency?.inHouseProgressionEnabled) {
      allowed = true;
      inHouseAgencyAssign = true;
    }
  }
  if (!allowed) throw new Error("Forbidden: only an admin or the file's progression-business owner can assign it");

  // Keep the business boundary intact against a mis-assign (even an admin's):
  //   - an EXTERNAL business's file may only go to a member of THAT business;
  //   - a TSP file (progressionBusinessId = null) may only go to a TSP user
  //     (no business, or the seeded TSP business) — NEVER an external business's
  //     member. Without this a TSP admin could assign a TSP file to an external
  //     progressor (the dropdown leak's server-side twin).
  if (assignedUserId && inHouseAgencyAssign) {
    // The in-house progressor must belong to this agency and be in its pool.
    const prog = await prisma.user.findUnique({
      where: { id: assignedUserId },
      select: { agencyId: true, isInHouseProgressor: true },
    });
    if (!prog || prog.agencyId !== tx.agencyId || !prog.isInHouseProgressor) {
      throw new Error("Cannot assign: that user is not an in-house progressor in your agency");
    }
  } else if (assignedUserId) {
    const assignee = await prisma.user.findUnique({
      where: { id: assignedUserId },
      select: { progressionBusinessId: true, progressionBusiness: { select: { isTsp: true } } },
    });
    if (!assignee) throw new Error("Cannot assign this file: user not found");
    if (tx.progressionBusinessId) {
      if (assignee.progressionBusinessId !== tx.progressionBusinessId) {
        throw new Error("Cannot assign this file to a user outside its progression business");
      }
    } else {
      // TSP file: reject any EXTERNAL progression-business member.
      const assigneeIsExternal = !!assignee.progressionBusinessId && !assignee.progressionBusiness?.isTsp;
      if (assigneeIsExternal) {
        throw new Error("Cannot assign a TSP file to an external progression-business user");
      }
    }
  }

  const previousAssigneeId = tx.assignedUserId;
  const isNewAssignment = !!assignedUserId && assignedUserId !== previousAssigneeId;

  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    data: { assignedUserId: assignedUserId || null, assignedAt: assignedUserId ? new Date() : null },
  });

  const assignee = assignedUserId
    ? await prisma.user.findFirst({ where: { id: assignedUserId }, select: { name: true } })
    : null;
  await logActivity(
    transactionId,
    assignee
      ? `File assigned to ${assignee.name}.`
      : `File unassigned.`,
    session.user.id
  );

  // Push the NEW assignee (not the displaced one). Skipped for unassignment.
  if (isNewAssignment && assignedUserId) {
    pushFileAssigned({
      transactionId,
      assigneeUserId: assignedUserId,
      assignerName: session.user.name ?? "Admin",
    }).catch(() => {});
  }

  revalidateTx(transactionId);
}

// Admin (or hybrid-admin email) correction path: an agent set up the file with the
// wrong service type and we need to flip it. serviceType + progressedBy are read
// live by reminders, hub bucketing, billing-at-exchange, and the agency mode
// profile recompute, so downstream systems recalibrate without any extra wiring.
//
// Switching TO outsourced leaves assignedUserId as-is — if null, the file lands
// in the "Needs SP assigning" bucket on the hub (consistent with brand-new
// outsourced creates). Switching TO self_managed clears assignedUserId / assignedAt
// since no SP is managing it anymore.
//
// No email goes out. The OutsourcedAssignmentNotification model exists in the
// schema but no send code is written yet; future work can wire it through both
// the create paths and this switch.
export async function switchServiceTypeAction(
  transactionId: string,
  target: "self_managed" | "outsourced",
  // Multi-progressor agency handover: which progressor to hand to. Re-validated
  // below against the agency's non-removed links. Undefined for a single-
  // progressor agency / admin switch (resolved as before).
  chosenProgressionBusinessId?: string | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await requireSession();
  const isAdmin = hasAdminPowers(session);
  // Directors may hand their OWN files over to a progressor (self-progress ->
  // outsourced). Agents can NOT take a file back — only the progression business
  // that runs it can hand it back to the agency. The SPB OWNER of the file does
  // that (outsourced -> self_managed); their "business" access scope guarantees
  // the file is their own external file, so no further ownership check is needed.
  // Taking a TSP-managed file back stays internal-only (TSP's own paid service).
  // Negotiators and non-owner progressors are blocked.
  const isAgentHandover =
    !isAdmin && session.user.role === "director" && target === "outsourced";
  const isSpbOwnerHandback =
    !isAdmin
    && session.user.role === "sales_progressor"
    && session.user.progressionBusinessRole === "owner"
    && !!session.user.progressionBusinessId
    && target === "self_managed";
  if (!isAdmin && !isAgentHandover && !isSpbOwnerHandback) {
    return { ok: false, error: "Forbidden" };
  }

  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      id: true,
      agencyId: true,
      serviceType: true,
      status: true,
      tenure: true,
      purchaseType: true,
      progressionBusinessId: true,
      vendorSolicitorFirmId: true,
      vendorSolicitorContactId: true,
      purchaserSolicitorFirmId: true,
      purchaserSolicitorContactId: true,
      contacts: { select: { roleType: true, name: true, phone: true, email: true } },
    },
  });
  if (!tx) {
    return { ok: false, error: "Transaction not found" };
  }
  if (tx.status !== "active") {
    return { ok: false, error: "Only active files can be switched." };
  }
  if (tx.serviceType === target) {
    return { ok: true };
  }

  // Outsourced handover gate (Resilience audit II.4; solicitor rules added by
  // founder decision 2026-09-18). Closes the founder's suspected loophole:
  // creating a thin self-progress file and later switching it to outsourced
  // bypassed the creation-time standard. Validate the PERSISTED data before
  // accepting the file for progression. One standard for every caller now:
  // the old agent-handover variant's "a memo of sale on file OR solicitors"
  // shortcut let a memo stand in for solicitor setup — which is exactly how
  // 28 Granville Road arrived with a firm and no case handler. The memo no
  // longer substitutes for anything: both solicitors, firm + named handler.
  if (target === "outsourced") {
    const readiness = checkOutsourcedHandoverReadiness({
      tenure: tx.tenure,
      purchaseType: tx.purchaseType,
      contacts: tx.contacts,
      vendorSolicitorFirmId: tx.vendorSolicitorFirmId,
      vendorSolicitorContactId: tx.vendorSolicitorContactId,
      purchaserSolicitorFirmId: tx.purchaserSolicitorFirmId,
      purchaserSolicitorContactId: tx.purchaserSolicitorContactId,
    });
    if (!readiness.ready) {
      return { ok: false, error: handoverReadinessMessage(readiness.missing) };
    }
  }

  // Agent (director) handing their own file over: route it to the agency's
  // inviting progression business when they have one, so it lands in that
  // progressor's queue rather than with TSP. An agency with no progressor (a
  // normal self-progress agency handing over to us) keeps progressionBusinessId
  // null → TSP, exactly as before.
  let handoverBusinessId: string | null = null;
  let handoverAgencyId: string | null = null;
  if (isAgentHandover && target === "outsourced" && progressionBusinessesEnabled() && session.user.agencyId) {
    // An agency can work with several progressors; the director picks which one
    // takes the handed-over file. Validate an explicit choice; require one when
    // there are 2+; otherwise the single primary (or null → TSP), as before.
    const progressors = await getProgressorsForAgency(session.user.agencyId);
    if (chosenProgressionBusinessId) {
      const chosen = progressors.find((p) => p.businessId === chosenProgressionBusinessId);
      if (!chosen) {
        return { ok: false, error: "This progressor is not connected to your agency." };
      }
      handoverBusinessId = chosen.businessId;
    } else if (progressors.length > 1) {
      return { ok: false, error: "Choose which progressor to hand this file to." };
    } else {
      handoverBusinessId = progressors[0]?.businessId ?? null;
    }
    handoverAgencyId = session.user.agencyId;
  }

  // Agent->TSP handover gate. A director handing a file to TSP's own team
  // (isAgentHandover with no external progressor resolved → handoverBusinessId null
  // → TSP) is allowed ONLY when the outsourced-intake master switch is on AND this
  // agency is a legacy agency that may send to us (agencyOutsourcesToTsp — the SAME
  // gate the new-sale form uses). This closes the bypass the 24h audit found, where
  // a non-legacy agency could create a self-managed file then hand it to TSP here.
  // Handing to an EXTERNAL progressor (handoverBusinessId set) stays open, and admin
  // servicing switches (isAdmin → not isAgentHandover) are unaffected.
  if (isAgentHandover && target === "outsourced" && !handoverBusinessId) {
    const agencyForGate = session.user.agencyId
      ? await prisma.agency.findUnique({ where: { id: session.user.agencyId }, select: { connectedToTsp: true } })
      : null;
    const tspHandoverAllowed = outsourcedIntakeEnabled() && agencyOutsourcesToTsp(agencyForGate);
    if (!tspHandoverAllowed) {
      return {
        ok: false,
        error: !outsourcedIntakeEnabled()
          ? "Handing a sale to our team to progress is no longer available. We'll be introducing a way to hand files to a progression partner soon."
          : "Handing a sale to our team to progress isn't available for your agency. You can connect an independent progression partner to hand files to instead.",
      };
    }
  }

  // The progressor must have a rate card for this agency before taking a handed-over
  // file, else they'd owe TSP £5 for a file they can't invoice their client against.
  // Mirrors the fee gate on create-for-client and bring-in. The director can't set
  // the fee, so the message points them at the progressor.
  if (handoverBusinessId && handoverAgencyId) {
    const feeLink = await prisma.progressionBusinessClient.findUnique({
      where: { progressionBusinessId_agencyId: { progressionBusinessId: handoverBusinessId, agencyId: handoverAgencyId } },
      select: { feeModel: true },
    });
    if (!parseFeeModel(feeLink?.feeModel ?? null)) {
      return { ok: false, error: "Your progressor hasn't set a fee for your agency yet. Ask them to set it up before handing files over." };
    }
  }

  // A handed-over file is a billable sale for the progressor (£5), so route it only
  // to a billing-READY progressor. The director can't fix the progressor's card, so
  // block with a clear message rather than handing over a file we could never bill.
  if (handoverBusinessId) {
    const { progressionBillingCollectEnabled } = await import("@/lib/progression/flags");
    if (progressionBillingCollectEnabled()) {
      const { businessBillingActive } = await import("@/lib/progression/business-stripe");
      const { getBusinessPaymentState } = await import("@/lib/progression/business-dunning");
      if (!(await businessBillingActive(handoverBusinessId))) {
        return { ok: false, error: "This progressor hasn't set up billing yet. Ask them to add a payment card before handing files over." };
      }
      if ((await getBusinessPaymentState(handoverBusinessId)).kind === "blocked") {
        return { ok: false, error: "This progressor has an overdue payment and can't take on new files until it's resolved." };
      }
    }
  }

  // One progression route per agency (founder rule 2026-10-15): handing a file to
  // a route that clashes with the agency's existing outsourced book is blocked +
  // alerted. Only relevant on the way TO outsourced; a take-back to self never mixes.
  if (target === "outsourced") {
    const incomingKind: OutsourcingKind = handoverBusinessId ? "external" : "tsp";
    if (await wouldMixOutsourcing(tx.agencyId, incomingKind)) {
      await alertOutsourcingMix(tx.agencyId, incomingKind, "handover");
      return { ok: false, error: "This agency already has sales being progressed another way. An agency uses one progression route at a time, so this file can't be handed over here." };
    }
  }

  const SERVICE_LABEL = { self_managed: "Self-managed", outsourced: "Outsourced" } as const;
  const prevLabel = SERVICE_LABEL[tx.serviceType as "self_managed" | "outsourced"];
  const nextLabel = SERVICE_LABEL[target];
  const nextProgressedBy = target === "outsourced" ? "progressor" : "agent";

  // The chase timetable (chaseRuleSnapshot) is frozen per file at creation from
  // whoever owned it then. On a handover the owner changes, so rebuild it for the
  // NEW owner: the agency's own overrides for a take-back to self-progress, the
  // destination progression business's overrides for a handover (or the platform
  // default for TSP). Without this the file keeps chasing on the old owner's
  // cadence. The effective new business id mirrors the update below.
  const newProgressionBusinessId =
    target === "self_managed" ? null : (handoverBusinessId ?? tx.progressionBusinessId);
  const newChaseRuleSnapshot = await buildChaseRuleSnapshot(
    tx.agencyId,
    target === "self_managed",
    newProgressionBusinessId,
  );

  await prisma.$transaction(async (db) => {
    await db.propertyTransaction.update({
      where: { id: transactionId },
      data: {
        serviceType: target,
        progressedBy: nextProgressedBy,
        chaseRuleSnapshot: newChaseRuleSnapshot,
        // Outsourced → self_managed: drop any SP assignment, since no SP is
        // managing the file anymore. Outsourced files keep their existing
        // assignment (or null, which routes them to "Needs SP assigning").
        // Switching TO outsourced (re)starts the SP waiting clock from now.
        ...(target === "self_managed"
          // Taking a file back: drop the SP assignment AND clear the external
          // progression-business tag + outsourced stamp, so the company that was
          // progressing it loses access (business access keys on
          // progressionBusinessId). businessPerSaleChargedAt is left as-is — the
          // company still earned its per-sale charge for the work it did.
          ? { assignedUserId: null, assignedAt: null, progressionBusinessId: null, outsourcedAt: null }
          // Routing to a progression business = a billable sale for them: tag it and
          // stamp the £5 (businessPerSaleChargedAt), same as a newly-created sale. The
          // daily cron collects it onto their next invoice. Reset businessPerSaleInvoicedAt
          // so that if this sale was previously invoiced by a DIFFERENT company (handed
          // back then re-handed over), the new company's cron re-picks and charges it.
          : { outsourcedAt: new Date(), ...(handoverBusinessId ? { progressionBusinessId: handoverBusinessId, businessPerSaleChargedAt: new Date(), businessPerSaleInvoicedAt: null } : {}) }),
      },
    });

    // Audit trail: internal-note row on the activity timeline. isAutomated:false
    // because this was a deliberate admin action, not a system event.
    await db.outboundMessage.create({
      data: {
        transactionId,
        type: "internal_note",
        content: `Progression service changed from ${prevLabel} to ${nextLabel}.`,
        createdById: session.user.id,
        createdByRole: session.user.role,
        isAutomated: false,
        isAuditNote: true,
      },
    });
  });

  revalidateTx(transactionId);
  return { ok: true };
}

export async function saveSolicitorsAction(transactionId: string, patch: {
  vendorSolicitorFirmId?: string | null;
  vendorSolicitorContactId?: string | null;
  purchaserSolicitorFirmId?: string | null;
  purchaserSolicitorContactId?: string | null;
  referredFirmId?: string | null;
  referralFee?: number | null;
}) {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const { referredFirmId, referralFee, ...solicitorPatch } = patch;
  const data: Record<string, unknown> = { ...solicitorPatch };
  if (referredFirmId !== undefined) {
    data.referredFirmId = referredFirmId;
    data.referralFee = referralFee ?? null;
  }

  // Universal solicitor invariant (founder decision 2026-09-18): the RESULT
  // of applying this patch may never leave a firm attached without a named
  // case handler on either side. Merge the patch over the current row before
  // checking — a patch that only touches one column still has to land in a
  // valid pair. Costs one scoped read; correctness over the saved round-trip.
  const current = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      agencyId: true, referredFirmId: true,
      vendorSolicitorFirmId: true, vendorSolicitorContactId: true,
      purchaserSolicitorFirmId: true, purchaserSolicitorContactId: true,
    },
  });
  if (!current) throw new Error("Transaction not found");

  // Snapshot the referral VAT from the firm's Partners default ONLY when the
  // firm actually changes — frozen at attach time.
  if (referredFirmId && referredFirmId !== current.referredFirmId) {
    data.referralFeeVat = await resolveSolicitorReferralVat(current.agencyId, referredFirmId);
  }
  const merged = (key: keyof typeof current) =>
    key in solicitorPatch ? (solicitorPatch as Record<string, string | null | undefined>)[key] ?? null : current[key];
  // Only enforce the firm-needs-a-handler invariant on the side this patch
  // actually TOUCHES. Re-validating an untouched side let one side's pre-invariant
  // legacy data (a firm saved before 2026-09-18 with no handler) block edits to
  // the OTHER side — which trapped Boardwalk's 71 Muller Road: both sides had a
  // firm but no handler, so every solicitor save threw and the file could never
  // be fixed. The handover-readiness gate still checks BOTH sides at promotion /
  // outsource time; this per-side save just shouldn't reject a legal edit because
  // of stale data it isn't changing.
  const touchesVendor = "vendorSolicitorFirmId" in solicitorPatch || "vendorSolicitorContactId" in solicitorPatch;
  const touchesPurchaser = "purchaserSolicitorFirmId" in solicitorPatch || "purchaserSolicitorContactId" in solicitorPatch;
  if (touchesVendor && solicitorPairViolation(merged("vendorSolicitorFirmId"), merged("vendorSolicitorContactId"))) {
    throw new Error(solicitorHandlerRequiredMessage("seller"));
  }
  if (touchesPurchaser && solicitorPairViolation(merged("purchaserSolicitorFirmId"), merged("purchaserSolicitorContactId"))) {
    throw new Error(solicitorHandlerRequiredMessage("buyer"));
  }
  // Clearing a firm clears its handler too — never leave a contact dangling
  // without a firm (only for the side being changed).
  if (touchesVendor && merged("vendorSolicitorFirmId") == null) data.vendorSolicitorContactId = null;
  if (touchesPurchaser && merged("purchaserSolicitorFirmId") == null) data.purchaserSolicitorContactId = null;

  const result = await prisma.propertyTransaction.updateMany({
    where: scopeOwnershipWhere(scope, transactionId),
    data,
  });
  if (result.count === 0) throw new Error("Transaction not found");

  // Fire-and-forget audit log — the action returns faster, and the audit
  // row lands on the next page render anyway (next revalidation pass).
  void logActivity(transactionId, `Solicitor details updated.`, session.user.id).catch((err) =>
    console.error("[saveSolicitorsAction] logActivity failed:", err),
  );

  revalidateTx(transactionId);
}

// Mint the solicitor's portal link for the agent to copy/share. Solicitors have
// no stored portalToken (a firm is reused across files) — the link is a signed,
// per-transaction+side token, the same shape our chase emails send. Returns the
// token only; the client builds the absolute /s/<token> URL.
export async function getSolicitorPortalLinkAction(
  transactionId: string,
  side: "vendor" | "purchaser",
): Promise<string> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");
  return signSolicitorToken(transactionId, side);
}

// Recover a file that reached the DB WITHOUT tenure/purchaseType (a non-form
// creation path: admin migrate, API, an un-promoted draft). Such a file has
// ZERO MilestoneCompletion rows, so the whole milestone engine, chase, and
// exchange gate have nothing to act on, and no existing edit path re-initialises
// them (savePurchaseTypeAction writes only the column; confirmSaleDetailsAction
// only mutates existing rows). This sets the missing field(s) and, once BOTH
// are present, runs the idempotent initialiser to backfill the milestone rows.
// Idempotent: a file that already has rows is a no-op on the milestone side.
// (Resilience audit PR 8.)
export async function recoverSaleSetupAction(
  transactionId: string,
  patch: { tenure?: Tenure; purchaseType?: PurchaseType; isShareOfFreehold?: boolean },
) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, tenure: true, purchaseType: true, activeBuyerRoundId: true },
  });
  if (!tx) throw new Error("Transaction not found");

  const nextTenure = patch.tenure ?? tx.tenure;
  const nextPurchaseType = patch.purchaseType ?? tx.purchaseType;

  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    data: {
      ...(patch.tenure !== undefined ? { tenure: patch.tenure } : {}),
      ...(patch.purchaseType !== undefined ? { purchaseType: patch.purchaseType } : {}),
      ...(patch.isShareOfFreehold !== undefined ? { isShareOfFreehold: patch.isShareOfFreehold } : {}),
    },
  });

  // Once both are present, backfill the milestone rows (idempotent) and kick the
  // reminder engine so the file's chase scaffold comes to life.
  if (nextTenure && nextPurchaseType) {
    await initializeMilestoneCompletions(transactionId, nextTenure, nextPurchaseType, session.user.id, tx.activeBuyerRoundId);
    void evaluateTransactionReminders(transactionId).catch(() => {});
  }

  await logActivity(transactionId, `Sale details added.`, session.user.id);
  revalidateTx(transactionId);
}

export async function savePurchaseTypeAction(transactionId: string, purchaseType: PurchaseType) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  await prisma.propertyTransaction.update({ where: { id: transactionId }, data: { purchaseType } });

  const TYPE_LABELS: Record<string, string> = { cash: "Cash", mortgage: "Mortgage", unknown: "Unknown" };
  await logActivity(
    transactionId,
    `Purchase type changed to ${TYPE_LABELS[purchaseType] ?? purchaseType}.`,
    session.user.id
  );

  revalidateTx(transactionId);
}

// Add (or correct) a client contact's email from the reminders card, so a file
// that autopilot couldn't chase ("No email on file for the client") becomes
// chaseable. Writes to the EXISTING contact — never a duplicate. Scoped: the
// contact must sit on a transaction in the caller's access scope.
export async function saveContactEmailAction(contactId: string, email: string) {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new Error("That email address doesn't look right");

  const contact = await prisma.contact.findFirst({
    where: { id: contactId },
    select: { id: true, propertyTransactionId: true, email: true },
  });
  if (!contact) throw new Error("Contact not found");

  // Ownership guard — verify the contact's file is in scope before writing.
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, contact.propertyTransactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Contact not found");

  // Clear any prior hard-bounce flag: the agent is deliberately supplying a
  // deliverable address, so the contact should become chaseable again — without
  // this the bounce keeps the chase blocked even after the email is corrected
  // (critique, 99 Kings Drive, 2026-10-19). A fresh bounce re-sets it via the
  // SendGrid webhook. unsubscribedAt is left alone — that's a consent opt-out,
  // not an address problem.
  await prisma.contact.update({ where: { id: contactId }, data: { email: clean, emailBouncedAt: null } });

  // Also clear any email-shaped "handed back to agent" marker on this side's
  // chase tasks. Without this the amber blocker row survives until the next
  // client-chase cron pass — or forever where that cron is disabled — even
  // though the agent has just fixed the address (critique #289, 99 Kings Drive).
  const sideContact = await prisma.contact.findFirst({
    where: { id: contactId },
    select: { roleType: true },
  });
  if (sideContact?.roleType === "vendor" || sideContact?.roleType === "purchaser") {
    const codePrefix = sideContact.roleType === "purchaser" ? "PM" : "VM";
    await prisma.chaseTask.updateMany({
      where: {
        status: "pending",
        fallbackKind: { in: ["no_email_on_contact", "chase_send_failed"] },
        reminderLog: {
          transactionId: contact.propertyTransactionId,
          status: "active",
          reminderRule: { targetMilestoneCode: { startsWith: codePrefix } },
        },
      },
      data: { fallbackKind: null },
    });
  }

  const verb = contact.email ? "updated" : "added";
  await logActivity(contact.propertyTransactionId, `Client email address ${verb}.`, session.user.id);
  revalidateTx(contact.propertyTransactionId);
}

// Relist reassurance (referral-ledger arc Phase 5c): the earned broker referral
// on the OUTGOING buyer that the relist will preserve on the archived round. The
// new-buyer modal shows a note so the agent knows the old fee stays on record.
// Returns null when there's no earned/received broker referral to reassure about.
export async function getPriorEarnedReferralAction(
  transactionId: string,
): Promise<{ amountPence: number | null; buyerName: string } | null> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      id: true,
      activeBuyerRoundId: true,
      contacts: { where: { roleType: "purchaser" }, select: { name: true, buyerRoundId: true } },
    },
  });
  if (!tx || !tx.activeBuyerRoundId) return null;
  const ref = await prisma.referral.findFirst({
    where: {
      transactionId,
      kind: "buyer_broker",
      buyerRoundId: tx.activeBuyerRoundId,
      status: { in: ["earned", "received"] },
    },
    select: { feePence: true },
  });
  if (!ref) return null;
  const buyerName =
    tx.contacts
      .filter((c) => c.buyerRoundId === tx.activeBuyerRoundId)
      .map((c) => nameWithoutTitle(c.name))
      .join(" & ") || "the current buyer";
  return { amountPence: ref.feePence, buyerName };
}

export async function saveReferralAction(
  transactionId: string,
  data: { referredFirmId: string | null; referralFee: number | null; referralFeeReceived: boolean }
) {
  const session = await requireSession();
  if (session.user.role === "sales_progressor") throw new Error("Forbidden: sales_progressor cannot edit commercial fee data");
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      id: true, agencyId: true, referredFirmId: true, referralFeeVat: true,
      status: true, activeBuyerRoundId: true,
      purchaserSolicitorFirmId: true, vendorSolicitorFirmId: true,
    },
  });
  if (!tx) throw new Error("Transaction not found");

  // Snapshot the VAT treatment from the firm's Partners default ONLY when the
  // firm itself changes — frozen at attach time, so an unrelated edit (e.g.
  // marking the fee received) never restates a file whose default has moved.
  const referralFeeVat = data.referredFirmId && data.referredFirmId !== tx.referredFirmId
    ? await resolveSolicitorReferralVat(tx.agencyId, data.referredFirmId)
    : undefined;

  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    data: {
      referredFirmId:      data.referredFirmId,
      referralFee:         data.referralFee,
      referralFeeReceived: data.referralFeeReceived,
      ...(referralFeeVat ? { referralFeeVat } : {}),
    },
  });

  // Dual-write the referral ledger (referral-ledger arc, Option B). Side is
  // inferred from which solicitor the referred firm is: the buyer's (round-
  // attributed) or the seller's (file-level, carries across relist). A firm that
  // matches neither defaults to seller-side (the safe, non-wiping side). A
  // solicitor referral earns on completion.
  const solKind = data.referredFirmId && data.referredFirmId === tx.purchaserSolicitorFirmId
    ? "buyer_solicitor"
    : "seller_solicitor";
  await syncReferralRow(prisma, {
    transactionId,
    buyerRoundId: solKind === "buyer_solicitor" ? tx.activeBuyerRoundId : null,
    kind: solKind,
    firmField: "solicitor",
    firmId: data.referredFirmId,
    feePence: data.referralFee,
    vat: referralFeeVat ?? tx.referralFeeVat,
    received: data.referralFeeReceived,
    earned: tx.status === "completed",
  });

  await logActivity(transactionId, `Referral details updated.`, session.user.id);

  revalidateTx(transactionId);
}

export async function saveBrokerReferralAction(
  transactionId: string,
  data: {
    brokerFirmId: string | null;
    brokerContactId: string | null;
    brokerReferralFee: number | null;
    brokerReferralFeeReceived: boolean;
    // Optional — set when attaching a broker on a live file (drives the
    // confirmed-broker row on the buyer's portal team). Omitted by the fee
    // editor, which leaves the existing value untouched.
    purchaserBrokerReferral?: boolean;
  },
  // "purchaser" (default) = the buyer's mortgage broker; "vendor" = the seller's
  // onward-purchase broker (Phase 2). The vendor side writes the parallel
  // onwardBroker* columns and never touches the buyer's.
  side: "purchaser" | "vendor" = "purchaser",
) {
  const session = await requireSession();
  // A sales_progressor — internal TSP or external progression-business — may
  // ATTACH a broker to a file they run (operational: it lights up the buyer's
  // portal broker card + enables advisor chasing). The referral FEE stays with
  // the agency, enforced below: fee fields are forced off, and a progressor can't
  // change a broker that's already set. Agency / admin / superadmin keep full
  // control including the fee.
  const isProgressor = session.user.role === "sales_progressor";
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      id: true, agencyId: true, brokerFirmId: true, onwardBrokerFirmId: true,
      activeBuyerRoundId: true, brokerReferralFeeVat: true, onwardBrokerReferralFeeVat: true,
      // Preserved fee / received — used for the ledger sync when a progressor
      // edits the broker identity (writeFee false: we never rewrite the fee).
      brokerReferralFee: true, brokerReferralFeeReceived: true,
      onwardBrokerReferralFee: true, onwardBrokerReferralFeeReceived: true,
    },
  });
  if (!tx) throw new Error("Transaction not found");

  // Snapshot the broker referral's VAT treatment (agency-level default) ONLY when
  // the broker firm on this side changes — frozen at attach time.
  const currentFirmId = side === "vendor" ? tx.onwardBrokerFirmId : tx.brokerFirmId;

  // A progressor (internal TSP or external progression-business) may attach OR
  // change the broker firm / contact / referral flag — ungated like the solicitor
  // + client edit — but never the agency's fee. When a progressor SETS a broker
  // (firm non-null) we leave the fee + VAT columns untouched so an existing agency
  // fee survives: the fee UI is hidden for them, so the client just echoes back
  // the loaded value, and writing it (or forcing null) would clobber the agency's
  // figure. Removing the broker (firm null) falls through and clears the fee with
  // the firm, which is correct. Agency / admin keep full control of the fee.
  const writeFee = !isProgressor || data.brokerFirmId == null;

  const brokerReferralVat = writeFee && data.brokerFirmId && data.brokerFirmId !== currentFirmId
    ? await resolveBrokerReferralVat(tx.agencyId)
    : undefined;

  const updateData = side === "vendor"
    ? {
        onwardBrokerFirmId:    data.brokerFirmId,
        onwardBrokerContactId: data.brokerContactId,
        ...(writeFee ? {
          onwardBrokerReferralFee:         data.brokerReferralFee,
          onwardBrokerReferralFeeReceived: data.brokerReferralFeeReceived,
        } : {}),
        ...(brokerReferralVat ? { onwardBrokerReferralFeeVat: brokerReferralVat } : {}),
        ...(data.purchaserBrokerReferral !== undefined
          ? { onwardBrokerReferral: data.purchaserBrokerReferral }
          : {}),
      }
    : {
        brokerFirmId:    data.brokerFirmId,
        brokerContactId: data.brokerContactId,
        ...(writeFee ? {
          brokerReferralFee:         data.brokerReferralFee,
          brokerReferralFeeReceived: data.brokerReferralFeeReceived,
        } : {}),
        ...(brokerReferralVat ? { brokerReferralFeeVat: brokerReferralVat } : {}),
        ...(data.purchaserBrokerReferral !== undefined
          ? { purchaserBrokerReferral: data.purchaserBrokerReferral }
          : {}),
      };

  await prisma.propertyTransaction.update({ where: { id: transactionId }, data: updateData });

  // Dual-write the referral ledger (referral-ledger arc, Option B). The buyer's
  // broker is round-attributed and earns when the mortgage goes in (PM5); the
  // seller's onward broker is file-level and carries across a relist.
  await syncReferralRow(prisma, {
    transactionId,
    buyerRoundId: side === "vendor" ? null : tx.activeBuyerRoundId,
    kind: side === "vendor" ? "onward_broker" : "buyer_broker",
    firmField: "broker",
    firmId: data.brokerFirmId,
    contactId: data.brokerContactId,
    // Identity always reflects the edit; the fee reflects what was actually
    // written — the preserved value when a progressor edited (writeFee false),
    // not the (echoed, possibly stale) client value.
    feePence: writeFee ? data.brokerReferralFee : (side === "vendor" ? tx.onwardBrokerReferralFee : tx.brokerReferralFee),
    vat: brokerReferralVat ?? (side === "vendor" ? tx.onwardBrokerReferralFeeVat : tx.brokerReferralFeeVat),
    received: writeFee ? data.brokerReferralFeeReceived : (side === "vendor" ? tx.onwardBrokerReferralFeeReceived : tx.brokerReferralFeeReceived),
    earned: side === "vendor" ? false : await isBrokerEarned(prisma, transactionId, tx.activeBuyerRoundId),
  });

  const label = side === "vendor" ? "seller's onward broker" : "broker referral";
  await logActivity(transactionId, `${label.charAt(0).toUpperCase()}${label.slice(1)} details updated.`, session.user.id);

  revalidateTx(transactionId);
}

export async function getAddressConsequencesAction(transactionId: string): Promise<{ commCount: number; milestoneCount: number }> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  // Round-scoped milestone count for the per-tx address-change
  // consequences modal (shows agent "this many comms, this many
  // milestones complete on this file"). active round + vendor.
  const addrConseqTx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { activeBuyerRoundId: true },
  });
  const addrConseqScope = forRound(addrConseqTx?.activeBuyerRoundId ?? null, transactionId);
  const [commCount, milestoneCount] = await Promise.all([
    prisma.outboundMessage.count({ where: { transactionId } }),
    prisma.milestoneCompletion.count({
      where: { transactionId, state: "complete", ...milestoneScopeWhere(addrConseqScope) },
    }),
  ]);
  return { commCount, milestoneCount };
}

export async function saveAddressAction(transactionId: string, newAddress: string): Promise<void> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, propertyAddress: true },
  });
  if (!tx) throw new Error("Transaction not found");

  const trimmed = newAddress.trim();
  if (!trimmed) throw new Error("Address cannot be empty");
  if (trimmed === tx.propertyAddress) return;

  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    data: { propertyAddress: trimmed },
  });

  await logActivity(
    transactionId,
    `Property address updated to ${trimmed}.`,
    session.user.id
  );

  revalidateTx(transactionId);
}

export async function saveIsShareOfFreeholdAction(transactionId: string, isShareOfFreehold: boolean): Promise<void> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, tenure: true, isShareOfFreehold: true, isSharedOwnership: true },
  });
  if (!tx) throw new Error("Transaction not found");
  if (tx.isShareOfFreehold === isShareOfFreehold) return;
  // Invariant: share-of-freehold is a leasehold sub-type. Never let the flag be
  // turned on while the tenure is freehold — that is the contradictory state
  // critique #242 surfaced. The UI only shows this toggle on leasehold, but guard
  // the server path too so no caller can strand the flag.
  if (isShareOfFreehold && tx.tenure !== "leasehold") {
    throw new Error("Share of freehold only applies to leasehold properties");
  }

  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    // Mutually exclusive with shared ownership — turning share-of-freehold on
    // clears the SO flag. Milestone-safe: share-of-freehold is leasehold-only,
    // where the pack steps are live either way, so no milestone moves.
    data: { isShareOfFreehold, ...(isShareOfFreehold ? { isSharedOwnership: false } : {}) },
  });

  await logActivity(
    transactionId,
    `Property type changed to ${isShareOfFreehold ? "share of freehold" : "standard leasehold"}.`,
    session.user.id
  );

  revalidateTx(transactionId);
}

// Housing association details on a shared-ownership file (lightweight — name +
// one contact + email/phone, no firm directory). Scoped, logged, revalidated.
// Blank fields clear. Surfaced as a professional row (HousingAssociationSection).
export async function saveHousingAssociationAction(
  transactionId: string,
  input: { name: string; contactName: string; email: string; phone: string },
): Promise<void> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, housingAssociationName: true },
  });
  if (!tx) throw new Error("Transaction not found");

  const name = input.name.trim();
  const contactName = input.contactName.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("That email address doesn't look right");

  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    data: {
      housingAssociationName: name || null,
      housingAssociationContactName: contactName || null,
      housingAssociationEmail: email || null,
      housingAssociationPhone: phone || null,
    },
  });

  await logActivity(
    transactionId,
    `Housing association details ${tx.housingAssociationName ? "updated" : "added"}.`,
    session.user.id,
  );
  revalidateTx(transactionId);
}

// Managed-freehold flag (the "this freehold has a management pack" toggle on the
// file). Mirrors saveIsShareOfFreeholdAction: scoped, no-op on no change, logged.
// Stage 1 just records the flag; the milestone + enquiries effects layer on in
// later stages so this stays the single write-point for the flag.
export async function saveHasManagementPackAction(transactionId: string, hasManagementPack: boolean): Promise<void> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, hasManagementPack: true },
  });
  if (!tx) throw new Error("Transaction not found");
  if (tx.hasManagementPack === hasManagementPack) return;

  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    data: { hasManagementPack },
  });

  await logActivity(
    transactionId,
    `${hasManagementPack ? "Managed development confirmed. Management pack required." : "Managed development status removed. Management pack no longer flagged as required."}`,
    session.user.id
  );

  revalidateTx(transactionId);
}

// ─── Draft actions ────────────────────────────────────────────────────────────

const DRAFT_STATUS = "draft" as TransactionStatus;

export async function saveDraftAction(data: {
  draftId?: string;
  propertyAddress: string;
  tenure?: Tenure | null;
  purchaseType?: PurchaseType | null;
  purchasePrice?: number | null;
  notes?: string | null;
  agentFeeAmount?: number | null;
  agentFeePercent?: number | null;
  agentFeeIsVatInclusive?: boolean | null;
  vendors?: Array<{ name: string; companyName?: string | null; phone?: string | null; email?: string | null }>;
  purchasers?: Array<{ name: string; companyName?: string | null; phone?: string | null; email?: string | null }>;
  vendorSolicitorFirmId?: string | null;
  vendorSolicitorContactId?: string | null;
  purchaserSolicitorFirmId?: string | null;
  purchaserSolicitorContactId?: string | null;
  referredFirmId?: string | null;
  referralFee?: number | null;
  brokerFirmId?: string | null;
  brokerContactId?: string | null;
  brokerReferralFee?: number | null;
  purchaserBrokerReferral?: boolean;
  onwardBrokerFirmId?: string | null;
  onwardBrokerContactId?: string | null;
  onwardBrokerReferralFee?: number | null;
  onwardBrokerReferral?: boolean;
  mosStoragePath?: string | null;
  mosFileSize?: number | null;
  mosMimeType?: string | null;
  mosFilename?: string | null;
  progressedBy?: "progressor" | "agent";
  chainStubs?: Array<{
    direction: "above" | "below";
    stubPropertyAddress: string;
    stubAgencyName: string;
    stubAgentName: string;
    stubAgentEmail: string;
    stubAgentPhone: string;
    stubNotes: string;
  }>;
}) {
  const session = await requireSession();

  const vendorContacts = (data.vendors ?? [])
    .filter((v) => v.name?.trim())
    .map((v) => ({ name: v.name.trim(), companyName: v.companyName?.trim() || null, isBusiness: !!v.companyName?.trim(), phone: v.phone?.trim() || null, email: v.email?.trim() || null, roleType: "vendor" as ContactRole }));
  const purchaserContacts = (data.purchasers ?? [])
    .filter((p) => p.name?.trim())
    .map((p) => ({ name: p.name.trim(), companyName: p.companyName?.trim() || null, isBusiness: !!p.companyName?.trim(), phone: p.phone?.trim() || null, email: p.email?.trim() || null, roleType: "purchaser" as ContactRole }));
  const allContacts = [...vendorContacts, ...purchaserContacts];

  const scalarData = {
    propertyAddress: normaliseAddressString(data.propertyAddress),
    tenure: data.tenure ?? null,
    purchaseType: data.purchaseType ?? null,
    purchasePrice: data.purchasePrice ?? null,
    notes: data.notes ?? null,
    agentFeeAmount: data.agentFeeAmount ?? null,
    agentFeePercent: data.agentFeePercent ?? null,
    agentFeeIsVatInclusive: data.agentFeeIsVatInclusive ?? null,
    vendorSolicitorFirmId: data.vendorSolicitorFirmId ?? null,
    vendorSolicitorContactId: data.vendorSolicitorContactId ?? null,
    purchaserSolicitorFirmId: data.purchaserSolicitorFirmId ?? null,
    purchaserSolicitorContactId: data.purchaserSolicitorContactId ?? null,
    referredFirmId: data.referredFirmId ?? null,
    referralFee: data.referralFee ?? null,
    brokerFirmId: data.brokerFirmId ?? null,
    brokerContactId: data.brokerContactId ?? null,
    brokerReferralFee: data.brokerReferralFee ?? null,
    purchaserBrokerReferral: data.purchaserBrokerReferral ?? false,
    onwardBrokerFirmId: data.onwardBrokerFirmId ?? null,
    onwardBrokerContactId: data.onwardBrokerContactId ?? null,
    onwardBrokerReferralFee: data.onwardBrokerReferralFee ?? null,
    onwardBrokerReferral: data.onwardBrokerReferral ?? false,
  };

  async function saveMosDocument(transactionId: string) {
    await prisma.transactionDocument.deleteMany({ where: { transactionId, source: "mos" } });
    if (data.mosStoragePath && data.mosFileSize && data.mosMimeType) {
      await prisma.transactionDocument.create({
        data: {
          transactionId,
          filename: data.mosFilename ?? "Memorandum of Sale",
          storagePath: data.mosStoragePath,
          fileSize: data.mosFileSize,
          mimeType: data.mosMimeType,
          source: "mos",
          uploadedById: session.user.id,
        },
      }).catch(console.error);
    }
  }

  async function saveChain(transactionId: string, existingChainLinkId: string | null) {
    if (existingChainLinkId) {
      const oldLink = await prisma.chainLink.findUnique({ where: { id: existingChainLinkId }, select: { chainId: true } });
      if (oldLink) {
        await prisma.propertyTransaction.update({ where: { id: transactionId }, data: { chainLinkId: null } });
        await prisma.chainLink.deleteMany({ where: { chainId: oldLink.chainId } });
        await prisma.propertyChain.delete({ where: { id: oldLink.chainId } }).catch(() => {});
      }
    }
    if (data.chainStubs && data.chainStubs.length > 0) {
      // Tag the chain to the FILE's owning agency, not the editor. A progressor on
      // an outsourced file has no agencyId; the old "" failed the chain's agency
      // foreign key, so the chain silently never linked.
      const owner = await prisma.propertyTransaction.findUnique({
        where: { id: transactionId },
        select: { agencyId: true },
      });
      await createChainV2({
        transactionId,
        agencyId: owner?.agencyId ?? session.user.agencyId ?? "",
        userId: session.user.id,
        stubs: data.chainStubs,
      }).catch(console.error);
    }
  }

  if (data.draftId) {
    const existing = await prisma.propertyTransaction.findFirst({
      where: { ...scopeOwnershipWhere(getAccessScope(session), data.draftId), status: DRAFT_STATUS },
      select: { id: true, chainLinkId: true, activeBuyerRoundId: true },
    });
    if (!existing) throw new Error("Draft not found");

    await prisma.propertyTransaction.update({ where: { id: data.draftId }, data: scalarData });
    await prisma.contact.deleteMany({ where: { propertyTransactionId: data.draftId } });
    if (allContacts.length > 0) {
      await prisma.contact.createMany({
        data: allContacts.map((c) => ({
          ...c,
          propertyTransactionId: data.draftId!,
          // Stamp purchaser contacts with the existing draft's active
          // round. Phase 0 backfill seeded a Round 1 on every pre-4b
          // draft; this branch never sees activeBuyerRoundId=null in
          // practice, but the ?? null fallback keeps the type clean.
          buyerRoundId: c.roleType === "purchaser" ? (existing.activeBuyerRoundId ?? null) : null,
        })),
      });
    }
    await saveMosDocument(data.draftId);
    await saveChain(data.draftId, existing.chainLinkId);

    revalidatePath("/agent/transactions/new");
    return { id: data.draftId };
  }

  // Internal staff (agencyId = null) can't CREATE drafts: every
  // PropertyTransaction row belongs to a customer agency (agencyId is a
  // required column), and createTransactionAction blocks the same case
  // with "Cannot create transaction without an agency". Without this
  // guard the create below dies in Prisma with a constraint error the
  // UI can only render as a generic failure (reported 2026-08-11 by
  // Ellis saving a draft while logged in as internal staff). Updating
  // an EXISTING agency draft (the branch above) stays allowed for
  // internal admins — the agency is already set on the row.
  if (!session.user.agencyId) {
    return { id: null, error: "no_agency" } as const;
  }

  // Create new draft. Phase 1: stand up Round 1 inside the same
  // $transaction as the PropertyTransaction.create — every tx in the
  // database has a Round 1 from the first millisecond, even drafts.
  const tx = await prisma.$transaction(async (ptx) => {
    const created = await ptx.propertyTransaction.create({
      data: {
        ...scalarData,
        status: DRAFT_STATUS,
        agencyId: session.user.agencyId,
        agentUserId: session.user.id,
        progressedBy: data.progressedBy ?? "progressor",
        serviceType: (data.progressedBy ?? "progressor") === "progressor" ? "outsourced" : "self_managed",
      },
    });
    const round = await ptx.buyerRound.create({
      data: {
        transactionId: created.id,
        roundNumber: 1,
        status: "active",
        purchasePrice: created.purchasePrice,
        purchaserSolicitorFirmId: created.purchaserSolicitorFirmId,
        purchaserSolicitorContactId: created.purchaserSolicitorContactId,
        brokerFirmId: created.brokerFirmId,
        brokerContactId: created.brokerContactId,
      },
    });
    return ptx.propertyTransaction.update({
      where: { id: created.id },
      data: { activeBuyerRoundId: round.id },
    });
  });

  if (allContacts.length > 0) {
    await prisma.contact.createMany({
      data: allContacts.map((c) => ({
        ...c,
        propertyTransactionId: tx.id,
        buyerRoundId: c.roleType === "purchaser" ? tx.activeBuyerRoundId : null,
      })),
    });
  }
  await saveMosDocument(tx.id);
  await saveChain(tx.id, null);

  revalidatePath("/agent/quick-add");
  revalidatePath("/agent/transactions/new");
  return { id: tx.id };
}

export async function promoteDraftAction(
  draftId: string,
  data: {
    propertyAddress: string;
    tenure: Tenure;
    purchaseType: PurchaseType;
    purchasePrice: number | null;
    contacts: { name: string; companyName?: string | null; phone: string | null; email?: string | null; roleType: ContactRole }[];
    progressedBy?: "progressor" | "agent";
  }
) {
  const session = await requireSession();

  const draft = await prisma.propertyTransaction.findFirst({
    where: { id: draftId, agencyId: session.user.agencyId, status: DRAFT_STATUS },
    // notes feeds the sale-setup note write-through below; serviceType resolves
    // the free label when the promotion doesn't itself change progressedBy.
    // Solicitor columns feed the handover gate (they live on the draft row,
    // persisted by saveDraftAction — not in this action's input).
    select: {
      id: true, activeBuyerRoundId: true, notes: true, agencyId: true, serviceType: true,
      vendorSolicitorFirmId: true, vendorSolicitorContactId: true,
      purchaserSolicitorFirmId: true, purchaserSolicitorContactId: true,
    },
  });
  if (!draft) throw new Error("Draft not found");

  // Pricing migration (2026-08): the sale goes live here. Resolve its final
  // service type (the promotion may or may not change progressedBy) and label
  // a self-run sale as free by type; an outsourced sale stays unlabelled until
  // its exchange-time first-free decision.
  const finalServiceType = data.progressedBy
    ? (data.progressedBy === "agent" ? "self_managed" : "outsourced")
    : draft.serviceType;
  const promotedFreeReason = finalServiceType === "self_managed" ? "permanent_free_self" : null;

  // Universal solicitor invariant (founder decision 2026-09-18): a draft may
  // hold a firm-only selection mid-edit, but it can't go LIVE that way on
  // any service type.
  if (solicitorPairViolation(draft.vendorSolicitorFirmId, draft.vendorSolicitorContactId)) {
    throw new Error(solicitorHandlerRequiredMessage("seller"));
  }
  if (solicitorPairViolation(draft.purchaserSolicitorFirmId, draft.purchaserSolicitorContactId)) {
    throw new Error(solicitorHandlerRequiredMessage("buyer"));
  }

  // Outsourced handover gate (Resilience audit II.4; solicitor rules added by
  // founder decision 2026-09-18). Promoting a draft to a live outsourced file
  // is an accept-the-file point too.
  if (finalServiceType === "outsourced") {
    const readiness = checkOutsourcedHandoverReadiness({
      tenure: data.tenure,
      purchaseType: data.purchaseType,
      contacts: data.contacts,
      vendorSolicitorFirmId: draft.vendorSolicitorFirmId,
      vendorSolicitorContactId: draft.vendorSolicitorContactId,
      purchaserSolicitorFirmId: draft.purchaserSolicitorFirmId,
      purchaserSolicitorContactId: draft.purchaserSolicitorContactId,
    });
    if (!readiness.ready) {
      throw new Error(handoverReadinessMessage(readiness.missing));
    }
  }

  // Defensive Round-1 backfill for drafts that pre-date the
  // saveDraftAction wiring (Phase 1 follow-up commit). Idempotent —
  // saveDraftAction wires this at draft-create from here on, so the
  // findFirst returns the existing round and we skip the create.
  let activeBuyerRoundId = draft.activeBuyerRoundId;
  if (!activeBuyerRoundId) {
    activeBuyerRoundId = await prisma.$transaction(async (ptx) => {
      const round = await ptx.buyerRound.create({
        data: {
          transactionId: draft.id,
          roundNumber: 1,
          status: "active",
          purchasePrice: data.purchasePrice,
          purchaserSolicitorFirmId: null,
          purchaserSolicitorContactId: null,
          brokerFirmId: null,
          brokerContactId: null,
        },
      });
      await ptx.propertyTransaction.update({
        where: { id: draft.id },
        data: { activeBuyerRoundId: round.id },
      });
      return round.id;
    });
  }

  // Delete existing contacts on the draft and recreate
  await prisma.contact.deleteMany({ where: { propertyTransactionId: draftId } });
  if (data.contacts.length > 0) {
    await prisma.contact.createMany({
      data: data.contacts.map((c) => ({
        propertyTransactionId: draftId,
        name: c.name,
        companyName: c.companyName?.trim() || null,
        isBusiness: !!c.companyName?.trim(),
        phone: c.phone,
        email: c.email ?? null,
        roleType: c.roleType,
        portalToken: randomUUID(),
        buyerRoundId: c.roleType === "purchaser" ? activeBuyerRoundId : null,
      })),
    });
  }

  await prisma.propertyTransaction.update({
    where: { id: draftId },
    data: {
      propertyAddress: normaliseAddressString(data.propertyAddress),
      tenure: data.tenure,
      purchaseType: data.purchaseType,
      purchasePrice: data.purchasePrice,
      status: "active",
      freeReason: promotedFreeReason,
      pricingVersion: CURRENT_PRICING_VERSION,
      ...(data.progressedBy ? {
        progressedBy: data.progressedBy,
        serviceType: data.progressedBy === "progressor" ? "outsourced" : "self_managed",
      } : {}),
    },
  });

  // Sale-setup notes → the file's Notes feed, same as the direct-create
  // path (2026-08-19). Drafts carry the notes on the row; the note only
  // becomes a feed entry once the file goes live here.
  if (draft.notes?.trim()) {
    await prisma.outboundMessage.create({
      data: {
        transactionId: draftId,
        agencyId: draft.agencyId,
        type: "internal_note",
        // "Setup note" is the marker the Notes card pins on.
        subject: "Setup note",
        contactIds: [],
        content: draft.notes.trim(),
        createdById: session.user.id,
        createdByRole: session.user.role,
      },
    }).catch((err) => console.error("Sale-setup note write failed:", err));
  }

  // A draft that was saved via saveDraftAction has no milestone
  // completions yet (initializeMilestoneCompletions is gated on
  // tenure + purchaseType which a draft may lack until promote).
  // Run it now; idempotent — if rows already exist (e.g. a draft
  // saved through createTransactionAction got initialized at create
  // time) the helper no-ops on existing rows.
  await initializeMilestoneCompletions(
    draftId,
    data.tenure,
    data.purchaseType,
    session.user.id,
    activeBuyerRoundId,
  );

  evaluateTransactionReminders(draftId).catch(() => {});
  revalidatePath("/agent/quick-add");
  revalidatePath("/agent/all-files");
  return { id: draftId };
}

export async function discardDraftAction(draftId: string) {
  const session = await requireSession();
  await prisma.propertyTransaction.deleteMany({
    where: { id: draftId, agencyId: session.user.agencyId, status: DRAFT_STATUS },
  });
  revalidatePath("/agent/quick-add");
  revalidatePath("/agent/transactions/new");
}

// ─── Edit Sale Details reconciliation ────────────────────────────────────────

// Auto-NR rule lives in lib/milestone-auto-nr.ts. PURCHASE_TYPE_NR_CODES and
// FREEHOLD_NR_CODES are re-exported from there so the comms-text branching
// below can tell "this milestone was reversed because purchaseType changed"
// from "this milestone was reversed because tenure changed".
const EXCHANGE_GATE_CODES_SET = new Set(["VM18", "PM25"]);

function computeNewMilestoneState(code: string, stateByCode: Map<string, string>): "available" | "locked" {
  if (EXCHANGE_GATE_CODES_SET.has(code)) return "locked";
  const prereqs = DIRECT_PREREQUISITES[code] ?? [];
  if (prereqs.length === 0) return "available";
  const allSatisfied = prereqs.every((p) => {
    const s = stateByCode.get(p);
    return s === "complete" || s === "not_required";
  });
  return allSatisfied ? "available" : "locked";
}

function calcSidePercent(milestones: { weight: number; isComplete: boolean; isNotRequired: boolean }[]): number {
  const applicable = milestones.filter((m) => !m.isNotRequired);
  const denom = applicable.reduce((s, m) => s + m.weight, 0);
  if (denom === 0) return 100;
  const num = applicable.filter((m) => m.isComplete).reduce((s, m) => s + m.weight, 0);
  return (num / denom) * 100;
}

export type SaleDetailsDeltaItem = { id: string; name: string; code: string; side: string; weight: number; wasComplete: boolean };

export type SaleDetailsDelta = {
  noChange: boolean;
  becomingNr: SaleDetailsDeltaItem[];
  becomingRequired: SaleDetailsDeltaItem[];
  currentPercent: number;
  projectedPercent: number;
  currentRemaining: number;
  projectedRemaining: number;
};

export async function getSaleDetailsDelta(input: {
  transactionId: string;
  newPurchaseType: PurchaseType;
  newTenure: Tenure;
  // When the managed-freehold flag is the thing changing (tenure/type unchanged),
  // the caller passes the new value here. Omit to preview a tenure/type change.
  newHasManagementPack?: boolean;
  // Shared-ownership flag change (keeps the pack steps live on any tenure). Omit
  // to leave it as-is.
  newIsSharedOwnership?: boolean;
}): Promise<SaleDetailsDelta> {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true, purchaseType: true, tenure: true, hasManagementPack: true, isSharedOwnership: true },
  });
  if (!tx) throw new Error("Transaction not found");

  const newFlag = input.newHasManagementPack ?? tx.hasManagementPack;
  const newSO = input.newIsSharedOwnership ?? tx.isSharedOwnership;
  if (input.newPurchaseType === tx.purchaseType && input.newTenure === tx.tenure && newFlag === tx.hasManagementPack && newSO === tx.isSharedOwnership) {
    return { noChange: true, becomingNr: [], becomingRequired: [], currentPercent: 0, projectedPercent: 0, currentRemaining: 0, projectedRemaining: 0 };
  }

  const oldNrCodes = computeAutoNrCodes(tx.purchaseType, tx.tenure, tx.hasManagementPack, tx.isSharedOwnership);
  const newNrCodes = computeAutoNrCodes(input.newPurchaseType, input.newTenure, newFlag, newSO);

  const allDefs = await prisma.milestoneDefinition.findMany({
    select: { id: true, code: true, name: true, side: true, weight: true },
    orderBy: [{ side: "asc" }, { orderIndex: "asc" }],
  });

  const defByCode = new Map(allDefs.map((d) => [d.code, d]));
  const codeById = new Map(allDefs.map((d) => [d.id, d.code]));

  // Round-scoped: confirmSaleDetailsAction reads the current per-tx
  // milestone state to project NR-cascade changes; the projection must
  // reflect the active round's state, not include archived rounds'
  // legacy PMs.
  const saleDetailsTx = await prisma.propertyTransaction.findUnique({
    where: { id: input.transactionId },
    select: { activeBuyerRoundId: true },
  });
  const saleDetailsScope = forRound(saleDetailsTx?.activeBuyerRoundId ?? null, input.transactionId);
  const completions = await prisma.milestoneCompletion.findMany({
    where: { transactionId: input.transactionId, ...milestoneScopeWhere(saleDetailsScope) },
    select: { milestoneDefinitionId: true, state: true },
  });

  const stateByCode = new Map(completions.map((c) => [codeById.get(c.milestoneDefinitionId) ?? "", c.state as string]));

  const becomingNr: SaleDetailsDeltaItem[] = [];
  const becomingRequired: SaleDetailsDeltaItem[] = [];

  for (const code of newNrCodes) {
    if (oldNrCodes.has(code)) continue;
    const def = defByCode.get(code);
    if (!def) continue;
    const state = stateByCode.get(code);
    if (state === "not_required") continue; // already NR — no-op
    becomingNr.push({ id: def.id, name: def.name, code, side: def.side, weight: Number(def.weight), wasComplete: state === "complete" });
  }

  for (const code of oldNrCodes) {
    if (newNrCodes.has(code)) continue;
    const def = defByCode.get(code);
    if (!def) continue;
    if (stateByCode.get(code) === "not_required") {
      becomingRequired.push({ id: def.id, name: def.name, code, side: def.side, weight: Number(def.weight), wasComplete: false });
    }
  }

  // Simulate projected state for percent calculation
  const projectedStates = new Map(stateByCode);
  for (const item of becomingNr) projectedStates.set(item.code, "not_required");
  for (const item of becomingRequired) projectedStates.set(item.code, computeNewMilestoneState(item.code, projectedStates));

  const vendor = allDefs.filter((d) => d.side === "vendor");
  const purchaser = allDefs.filter((d) => d.side === "purchaser");

  const toLite = (defs: typeof allDefs, states: Map<string, string>) =>
    defs.map((d) => {
      const s = states.get(d.code) ?? "locked";
      return { weight: Number(d.weight), isComplete: s === "complete", isNotRequired: s === "not_required" };
    });

  const currentLite = [...toLite(vendor, stateByCode), ...toLite(purchaser, stateByCode)];
  const projectedLite = [...toLite(vendor, projectedStates), ...toLite(purchaser, projectedStates)];

  const currentPercent = Math.round((calcSidePercent(toLite(vendor, stateByCode)) + calcSidePercent(toLite(purchaser, stateByCode))) / 2);
  const projectedPercent = Math.round((calcSidePercent(toLite(vendor, projectedStates)) + calcSidePercent(toLite(purchaser, projectedStates))) / 2);
  const currentRemaining = currentLite.filter((m) => !m.isNotRequired && !m.isComplete).length;
  const projectedRemaining = projectedLite.filter((m) => !m.isNotRequired && !m.isComplete).length;

  return { noChange: false, becomingNr, becomingRequired, currentPercent, projectedPercent, currentRemaining, projectedRemaining };
}

export async function confirmSaleDetailsAction(input: {
  transactionId: string;
  newPurchaseType: PurchaseType;
  newTenure: Tenure;
  // Managed-freehold flag change (tenure/type may be unchanged). Omit to leave
  // the flag as-is while changing tenure/type.
  newHasManagementPack?: boolean;
  // Shared-ownership flag change (keeps the pack steps live on any tenure). Omit
  // to leave it as-is.
  newIsSharedOwnership?: boolean;
}): Promise<void> {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true, purchaseType: true, tenure: true, hasManagementPack: true, isSharedOwnership: true },
  });
  if (!tx) throw new Error("Transaction not found");

  const newFlag = input.newHasManagementPack ?? tx.hasManagementPack;
  const newSO = input.newIsSharedOwnership ?? tx.isSharedOwnership;
  if (input.newPurchaseType === tx.purchaseType && input.newTenure === tx.tenure && newFlag === tx.hasManagementPack && newSO === tx.isSharedOwnership) return;

  const oldNrCodes = computeAutoNrCodes(tx.purchaseType, tx.tenure, tx.hasManagementPack, tx.isSharedOwnership);
  const newNrCodes = computeAutoNrCodes(input.newPurchaseType, input.newTenure, newFlag, newSO);

  const allDefs = await prisma.milestoneDefinition.findMany({
    select: { id: true, code: true, name: true, side: true, blocksExchange: true },
    orderBy: [{ side: "asc" }, { orderIndex: "asc" }],
  });
  const defByCode = new Map(allDefs.map((d) => [d.code, d]));
  const codeById = new Map(allDefs.map((d) => [d.id, d.code]));
  // Canonical decision context: these NR/reactivation transitions are AUTOMATED consequences of the
  // agent's sale-details change (not per-milestone requests); the initiating user is preserved in reason.
  const sdAgencyId = (await prisma.propertyTransaction.findUnique({ where: { id: input.transactionId }, select: { agencyId: true } }))?.agencyId ?? null;
  const sdDecisionsEnabled = await decisionsActive(prisma);

  // Round-scoped: confirmSaleDetailsAction's apply step needs the same
  // round semantics as the projection step above.
  const applyTx = await prisma.propertyTransaction.findUnique({
    where: { id: input.transactionId },
    select: { activeBuyerRoundId: true },
  });
  const applyScope = forRound(applyTx?.activeBuyerRoundId ?? null, input.transactionId);
  const completions = await prisma.milestoneCompletion.findMany({
    where: { transactionId: input.transactionId, ...milestoneScopeWhere(applyScope) },
    select: { milestoneDefinitionId: true, state: true },
  });
  const stateByCode = new Map(completions.map((c) => [codeById.get(c.milestoneDefinitionId) ?? "", c.state as string]));

  // Codes that are newly becoming NR — includes complete milestones (will be reversed)
  const toNrCodes = [...newNrCodes].filter((c) => !oldNrCodes.has(c) && stateByCode.get(c) !== "not_required");

  // Codes that were auto-NR and must return to required
  const toRequiredCodes = [...oldNrCodes].filter((c) => !newNrCodes.has(c) && stateByCode.get(c) === "not_required");

  // Simulate NR writes first so re-activation prereq check sees correct state
  const projectedStates = new Map(stateByCode);
  for (const code of toNrCodes) projectedStates.set(code, "not_required");

  const reactivatedStates = new Map<string, "available" | "locked">();
  for (const code of toRequiredCodes) {
    const newState = computeNewMilestoneState(code, projectedStates);
    reactivatedStates.set(code, newState);
    projectedStates.set(code, newState);
  }

  // Reminder logs for NR'd milestones
  const nrReminderLogs = toNrCodes.length > 0
    ? await prisma.reminderLog.findMany({
        where: {
          transactionId: input.transactionId,
          status: "active",
          reminderRule: { targetMilestoneCode: { in: toNrCodes } },
        },
        select: { id: true },
      })
    : [];

  // Which sides have blocksExchange milestones in the affected set — need gate sync
  const affectedSides = new Set<MilestoneSide>();
  for (const code of [...toNrCodes, ...toRequiredCodes]) {
    const def = defByCode.get(code);
    if (def?.blocksExchange) affectedSides.add(def.side);
  }


  await prisma.$transaction(async (ptx) => {
    // 1. Update sale details
    await ptx.propertyTransaction.update({
      where: { id: input.transactionId },
      // Shared ownership and share-of-freehold are mutually exclusive (different
      // owners of the freehold); turning SO on clears the share flag. Safe for the
      // milestone cascade: share-of-freehold only exists on leasehold, where the
      // pack steps are live regardless, so clearing it never moves a milestone.
      //
      // Share-of-freehold is a LEASEHOLD sub-type, so switching the tenure to
      // freehold must clear it too — otherwise the flag is left stranded and the
      // record becomes "freehold + share of freehold", which no surface can render
      // consistently (critique #242: the agent file hero read the freehold tenure
      // while the share surfaces read the stray flag). Clearing it on freehold is
      // milestone-safe for the same reason as the shared-ownership case above.
      data: { purchaseType: input.newPurchaseType, tenure: input.newTenure, hasManagementPack: newFlag, isSharedOwnership: newSO, ...((newSO || input.newTenure === "freehold") ? { isShareOfFreehold: false } : {}) },
    });

    // Phase 1 commit 4e — round scope reused across every find-after-write
    // site in this $transaction. activeBuyerRoundId re-read here inside
    // the ptx so the snapshot is consistent with the ptx's view.
    const sdTxRow = await ptx.propertyTransaction.findUnique({
      where: { id: input.transactionId },
      select: { activeBuyerRoundId: true },
    });
    const sdScope = forRound(sdTxRow?.activeBuyerRoundId ?? null, input.transactionId);

    // 2. NR milestones (includes reversal of complete ones)
    const reversedCodes: string[] = [];
    for (const code of toNrCodes) {
      const def = defByCode.get(code);
      if (!def) continue;
      const nrReason = FREEHOLD_NR_CODES.has(code) ? "Freehold property"
        : input.newPurchaseType === "cash_buyer" ? "Cash buyer" : "Cash from proceeds";
      const wasComplete = stateByCode.get(code) === "complete";
      // Compound upsert key removed in commit 1 of Phase 1; locate the row
      // by (tx, def) and update by id. Single row at this point because
      // confirmSaleDetailsAction only runs on existing tx with seeded
      // completions.
      const nrRow = await ptx.milestoneCompletion.findFirst({
        where: {
          transactionId: input.transactionId,
          milestoneDefinitionId: def.id,
          ...milestoneScopeWhere(sdScope),
        },
        select: { id: true },
      });
      if (nrRow) {
        await applyMilestoneTransition(
          ptx,
          {
            update: {
              id: nrRow.id,
              data: {
                state: "not_required",
                notRequiredReason: nrReason,
                completedAt: null,
                completedById: session.user.id,
                summaryText: wasComplete ? null : undefined,
              },
            },
          },
          "not_required",
          { agencyId: sdAgencyId, side: (def.side ?? "vendor") as "vendor" | "purchaser", code, transactionId: input.transactionId, mechanism: "automated", automatedTrigger: "sale-details-change", actorUserId: null, reason: `sale-details change (by user ${session.user.id}): ${nrReason}` },
          { decisionsEnabled: sdDecisionsEnabled, priorState: (stateByCode.get(code) ?? null) as MilestoneAuthorityState | "locked" | null },
        );
      }
      if (wasComplete) reversedCodes.push(code);
    }

    // 3a. Comms records for reversed milestones
    const TYPE_LABEL_COMMS: Record<string, string> = { mortgage: "Mortgage", cash_buyer: "Cash buyer", cash_from_proceeds: "Cash from proceeds" };
    const TENURE_LABEL_COMMS: Record<string, string> = { leasehold: "Leasehold", freehold: "Freehold" };
    const packFlagChanged = newFlag !== tx.hasManagementPack;
    for (const code of reversedCodes) {
      const def = defByCode.get(code);
      if (!def) continue;
      // A pack code reversed because the managed-development flag was turned off
      // (tenure/type unchanged) gets a flag-specific note, not a bogus
      // "tenure changed from freehold to freehold".
      const changeDesc = PURCHASE_TYPE_NR_CODES.has(code)
        ? `purchase type changed from ${TYPE_LABEL_COMMS[tx.purchaseType ?? ""] ?? tx.purchaseType} to ${TYPE_LABEL_COMMS[input.newPurchaseType]}`
        : (packFlagChanged && input.newTenure === tx.tenure)
          ? "this freehold is no longer marked as a managed development"
          : `tenure changed from ${TENURE_LABEL_COMMS[tx.tenure ?? ""] ?? tx.tenure} to ${TENURE_LABEL_COMMS[input.newTenure]}`;
      await ptx.outboundMessage.create({
        data: {
          transactionId: input.transactionId,
          type: "internal_note",
          contactIds: [],
          content: `Milestone reversed: "${def.name}" no longer applies (${changeDesc}).`,
          createdById: session.user.id,
        },
      });
    }

    // ATOMICITY_TEST: throw new Error("Atomicity test — roll back");

    // 4. Re-activate milestones
    for (const [code, newState] of reactivatedStates) {
      const def = defByCode.get(code);
      if (!def) continue;
      const reactivateRow = await ptx.milestoneCompletion.findFirst({
        where: {
          transactionId: input.transactionId,
          milestoneDefinitionId: def!.id,
          ...milestoneScopeWhere(sdScope),
        },
        select: { id: true, state: true },
      });
      if (reactivateRow) {
        // Reactivation un-NRs a milestone that now applies again → a 'reversed' authority transition
        // (automated consequence of the sale-details change). newState is available|locked.
        await applyMilestoneTransition(
          ptx,
          { update: { id: reactivateRow.id, data: { state: newState, notRequiredReason: null, completedAt: null, completedById: null } } },
          newState as MilestoneAuthorityState,
          { agencyId: sdAgencyId, side: (def!.side ?? "vendor") as "vendor" | "purchaser", code, transactionId: input.transactionId, mechanism: "automated", automatedTrigger: "sale-details-change", actorUserId: null, reason: `reactivated by sale-details change (by user ${session.user.id})` },
          { decisionsEnabled: sdDecisionsEnabled, priorState: reactivateRow.state as MilestoneAuthorityState | "locked" },
        );
      }
    }

    // 5. Deactivate reminder logs for NR'd milestones
    if (nrReminderLogs.length > 0) {
      const logIds = nrReminderLogs.map((l) => l.id);
      await ptx.chaseTask.updateMany({
        where: { reminderLogId: { in: logIds }, status: "pending" },
        data: { status: "inactive" },
      });
      await ptx.reminderLog.updateMany({
        where: { id: { in: logIds } },
        data: { status: "inactive", statusReason: "Marked not required after sale details changed" },
      });
    }

    // 6. Gate sync for each affected side
    for (const side of affectedSides) {
      const gateCode = side === "vendor" ? "VM18" : "PM25";
      const gateDef = defByCode.get(gateCode);
      if (!gateDef) continue;
      const gateDefId = gateDef!.id;

      const gateComp = await ptx.milestoneCompletion.findFirst({
        where: {
          transactionId: input.transactionId,
          milestoneDefinitionId: gateDefId,
          ...milestoneScopeWhere(sdScope),
        },
        select: { state: true },
      });
      if (!gateComp) continue;
      const gateState = gateComp!.state;
      if (gateState === "complete" || gateState === "not_required") continue;

      const blockers = allDefs.filter((d) => d.side === side && d.blocksExchange && d.code !== gateCode);
      const blockerComps = await ptx.milestoneCompletion.findMany({
        where: {
          transactionId: input.transactionId,
          milestoneDefinitionId: { in: blockers.map((b) => b.id) },
          ...milestoneScopeWhere(sdScope),
        },
        select: { milestoneDefinitionId: true, state: true },
      });
      const blockerMap = new Map(blockerComps.map((c) => [c.milestoneDefinitionId, c.state]));

      const allClear = blockers.every((b) => {
        const s = blockerMap.get(b.id);
        return s === "complete" || s === "not_required";
      });

      if (allClear && gateState === "locked") {
        const gateRow = await ptx.milestoneCompletion.findFirst({
          where: {
            transactionId: input.transactionId,
            milestoneDefinitionId: gateDefId,
            ...milestoneScopeWhere(sdScope),
          },
          select: { id: true },
        });
        if (gateRow) {
          await ptx.milestoneCompletion.update({
            where: { id: gateRow.id },
            data: { state: "available" },
          });
        }
      } else if (!allClear && gateState === "available") {
        const gateRow = await ptx.milestoneCompletion.findFirst({
          where: {
            transactionId: input.transactionId,
            milestoneDefinitionId: gateDefId,
            ...milestoneScopeWhere(sdScope),
          },
          select: { id: true },
        });
        if (gateRow) {
          await ptx.milestoneCompletion.update({
            where: { id: gateRow.id },
            data: { state: "locked" },
          });
        }
      }
    }
  });

  const TYPE_LABEL: Record<string, string> = { mortgage: "Mortgage", cash_buyer: "Cash buyer", cash_from_proceeds: "Cash from proceeds" };
  const TENURE_LABEL: Record<string, string> = { leasehold: "Leasehold", freehold: "Freehold" };
  const changes: string[] = [];
  if (input.newPurchaseType !== tx.purchaseType) {
    changes.push(`purchase type from ${TYPE_LABEL[tx.purchaseType ?? ""] ?? tx.purchaseType} to ${TYPE_LABEL[input.newPurchaseType]}`);
  }
  if (input.newTenure !== tx.tenure) {
    changes.push(`tenure from ${TENURE_LABEL[tx.tenure ?? ""] ?? tx.tenure} to ${TENURE_LABEL[input.newTenure]}`);
  }
  if (newFlag !== tx.hasManagementPack) {
    changes.push(newFlag ? "marked this freehold as a managed development" : "removed the managed-development flag");
  }
  await logActivity(input.transactionId, `${session.user.name} updated ${changes.join(" and ")}`, session.user.id);

  revalidateTx(input.transactionId);
}

// Temporary internal-staff toggle: when set to true on a transaction, the
// buyer/seller portal confirmation email is skipped on milestone confirms.
// All other side effects of a confirm continue to fire. The toggle lives
// on the transaction (per-file), but only sales_progressor / admin /
// superadmin can change it via the UI. See docs/active/honest-chase-count
// area / the plan file for context.
export async function toggleSuppressPortalConfirmEmailsAction(
  transactionId: string,
  next: boolean,
  pathname: string,
): Promise<void> {
  const session = await requireSession();
  const role = session.user.role;
  if (role !== "sales_progressor" && role !== "admin" && role !== "superadmin") {
    throw new Error("Only internal staff can toggle the portal confirm email suppression.");
  }

  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(getAccessScope(session), transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  await prisma.propertyTransaction.update({
    where: { id: tx.id },
    data: {
      suppressPortalConfirmEmails: next,
      suppressPortalConfirmEmailsSetAt: next ? new Date() : null,
      suppressPortalConfirmEmailsSetById: next ? session.user.id : null,
    },
  });

  revalidatePath(pathname, "page");
}

// ─── Phase 1 commit 6 — relist a withdrawn file with a new buyer ────────────
//
// LOCKED SPEC (Ellis, 2026-06-04):
//   - Single $transaction with EXACT step order
//   - fallThroughReason copied from tx → outgoing round BEFORE anything nulls it
//   - vendorMilestoneSnapshot JSON written on outgoing round BEFORE in-place reset
//   - Fire-and-forget intro email + reminder re-evaluation only AFTER commit
//
// ASSIGNMENT POLICY — RE-ASSIGN ON RELIST (Ellis decision, 2026-09-27,
// superseding the 2026-06-04 continuity policy):
//   Relist CLEARS `assignedUserId` / `assignedAt` for outsourced files (see
//   STEP 9). A new buyer flips the file back to active with no SP assigned, so
//   it re-enters the hub "Needs SP assigning" card and an admin must action it.
//   Reasoning: the earlier continuity default risked a fresh sale quietly
//   riding on the old assignment and getting lost; forcing a re-assignment
//   guarantees someone picks it up. `agentUserId` / `serviceType` are still
//   untouched. Manual reassignment via assignUserAction remains available, and
//   notifyTransactionRelisted (post-commit) still fires for awareness.
//
// Preconditions (server-canonical — UI hides the CTA but the server is truth):
//   - tx.status === "withdrawn"
//   - tx.exchangedAt IS NULL                (a relist after exchange is not relist)
//   - tx.activeBuyerRoundId IS NOT NULL     (the round to archive must exist)
//   - Caller in agency scope (director/negotiator) OR internal staff (admin/SP/SA)
//   - Client portal tokens cannot reach this action — server actions require a
//     NextAuth session via requireSession()
//
// What the action does, in order:
//   1. Snapshot vendor VMs (the reset codes) onto outgoing round's
//      vendorMilestoneSnapshot column.
//   2. Carry tx.fallThroughReason → outgoing round.fallThroughReason.
//   3. Archive outgoing round (status=withdrawn, archivedAt=now).
//   4. Rotate old purchaser-contact portal tokens to NULL — belt-and-braces
//      so the new buyer's portal is unreachable from old links, even before
//      commit 5's round-mismatch guard kicks in.
//   5. Create the new BuyerRound (roundNumber+1, status=active) with the
//      buyer-side fields the caller supplied.
//   6. Reset VM2, VM7, VM10–VM20 in place — recompute state from current
//      prerequisites of the surviving (untouched) vendor milestones.
//   7. Create the new purchaser Contact stamped to the new round, with a
//      fresh portal token.
//   8. Initialize round-N+1 PMs (PM1–PM27) via inline createMany scoped
//      to the new round. Cannot use initializeMilestoneCompletions because
//      its "exists?" check is unscoped and would short-circuit on round-1 PMs.
//   9. Mirror buyer-side fields onto PropertyTransaction (purchasePrice,
//      purchaser solicitor, broker), flip status active, null fallThroughReason
//      + expectedExchangeDate + completionDate, point activeBuyerRoundId
//      at the new round.
//  10. Stamp a PriceHistory row on the new round if the price changed.
//  11. Cancel old round's pending ChaseTasks and outstanding ReminderLogs.
//  12. Clear chainLink.withdrawalStatus if set (file is back; no cascade).
//  13. Internal note — "X relisted to new buyer Y — Round N+1".
//
// Post-commit fire-and-forget:
//   - evaluateTransactionReminders(txId): rebuilds round-N+1 buyer-side
//     reminders AND vendor reminders anchored to the reset VM codes.
//   - sendOutsourceIntroForTransaction (outsourced files only): the
//     per-contact outsourceIntroSentAt dedup means the vendor (already
//     stamped at round 1) gets skipped; only the new buyer is emailed.
//
// Returns { newRoundId, newContactId } so the caller (UI in commit 6b, or
// the staging rehearsal) can route + verify.
//
// Reset-VM list — single source of truth, mirrors the BuyerRound schema
// comment on vendorMilestoneSnapshot.
const RELIST_RESET_VM_CODES = [
  "VM2", "VM7",
  // Enquiries rework: the granular enquiry sub-steps VM11–15 are retired and no
  // longer created on new files. Leaving them out of the reset means a relist
  // stops re-creating phantom "available" rows for steps nothing uses.
  "VM10", "VM16", "VM17",
  "VM18", "VM19", "VM20",
  // VM21 ("all enquiries satisfied") is numerically outside the VM10–VM20 range
  // above, so it must be listed explicitly or it survives a relist as complete —
  // which would let the new buyer's seller exchange gate open before their
  // enquiries are even raised. resetStateFor derives it back to locked from VM10.
  "VM21",
];

// EXCHANGE_GATE codes are special-cased in initializeMilestoneCompletions
// (always locked at init, "available" computed via gate logic at read time).
// Mirror that here so a reset doesn't put VM18 into a state inconsistent
// with how a fresh file would render it.
const RELIST_EXCHANGE_GATE_CODES = new Set(["VM18"]);

// Closed-loop chain arc (2026-06-05): the relist modal collects the new
// buyer's onward-sale status via a required radio step. The action turns
// that into one of four outcomes: nothing-to-do (first-time buyer),
// invite a fellow Sales Progressor agent, send a stub invite to an
// external agent, or flag chainSetupPending for the hub prompt.
export type OnwardSaleInput =
  | { kind: "none" }
  // The buyer has a related sale. We always capture a real address (so the node
  // is never created blank, and claim-time dedup via findDuplicateTransactions can
  // match the agent's own file), plus the agency and an optional agent contact.
  // "internal vs external" is no longer declared here — whether the agent is
  // already on the platform is detected at claim time. (onward-address fix 2026-12-04)
  | {
      kind: "related";
      stubPropertyAddress: string;
      stubAgencyName: string;
      stubAgentName?: string | null;
      stubAgentEmail?: string | null;
      stubAgentPhone?: string | null;
    }
  | { kind: "unknown" };

export async function relistTransactionAction(input: {
  transactionId: string;
  newBuyer: { name: string; email?: string | null; phone?: string | null };
  newPurchasePrice?: number | null;
  // Buyer's purchase method — required step in the relist modal (matches the
  // new-sale flow). The new buyer's method drives the auto-NR set on the
  // round's purchaser milestones (e.g. cash buyers skip mortgage steps), so
  // we MUST collect it at relist time rather than inheriting the previous
  // buyer's value. Omitted from older callers falls back to the existing
  // tx.purchaseType for backwards-compat.
  newPurchaseType?: PurchaseType | null;
  newPurchaserSolicitorFirmId?: string | null;
  newPurchaserSolicitorContactId?: string | null;
  newBrokerFirmId?: string | null;
  newBrokerContactId?: string | null;
  // Null when the file isn't in a chain (the modal hides the section).
  // Required when the file IS in a chain — server validates via the modal's
  // own gate, but defaults to "unknown" if a caller forgets (safety:
  // flagging chainSetupPending is better than silently leaving an
  // orphaned chain link untouched).
  onwardSale?: OnwardSaleInput | null;
}): Promise<{ newRoundId: string; newContactId: string; newRoundNumber: number }> {
  const session = await requireSession();
  return relistTransactionImpl(input, {
    userId: session.user.id,
    userName: session.user.name ?? "",
    agencyId: session.user.agencyId ?? null,
    scope: getAccessScope(session),
  });
}

// After a relist, attach the new buyer's Memorandum of Sale and auto-confirm the
// "Memorandum of sale received" step (VM2 + PM2) for the new round — mirroring
// the new-sale MOS path (createTransaction above). Called by the relist modal
// ONLY when the agent uploaded a memo. The relist reset already put VM2/PM2 into
// the fresh "available" state for the new round, so completing them here lands on
// the new buyer. Best-effort per side; a miss never breaks the relist.
export async function attachRelistMosAction(input: {
  transactionId: string;
  mosStoragePath?: string | null;
  mosFileSize?: number | null;
  mosMimeType?: string | null;
  mosFilename?: string | null;
}): Promise<{ ok: boolean }> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true },
  });
  if (!tx) return { ok: false };

  // Auto-confirm MOS received (VM2 + PM2) for the new round. Fires whenever a
  // memo was uploaded, even if the storage upload failed (the memo still exists).
  const mosDefs = await prisma.milestoneDefinition.findMany({
    where: { code: { in: ["VM2", "PM2"] } },
    select: { id: true },
  });
  const confirmer = { kind: "user" as const, id: session.user.id, name: session.user.name ?? "" };
  await Promise.all(
    mosDefs.map((def) =>
      completeMilestone({ transactionId: tx.id, milestoneDefinitionId: def.id, confirmer }).catch(() => {}),
    ),
  );

  // Attach the uploaded memo as the file's MOS document — only when the upload
  // to storage succeeded (path present). Best-effort; a miss never breaks relist.
  if (input.mosStoragePath && input.mosFileSize && input.mosMimeType) {
    await prisma.transactionDocument.create({
      data: {
        transactionId: tx.id,
        filename: input.mosFilename ?? "Memorandum of Sale",
        storagePath: input.mosStoragePath,
        fileSize: input.mosFileSize,
        mimeType: input.mosMimeType,
        source: "mos",
        uploadedById: session.user.id,
      },
    }).catch(() => {});
  }

  revalidatePath(`/agent/transactions/${input.transactionId}`);
  return { ok: true };
}

// Carry the non-buyer data the agent typed in the new-sale flow onto the file
// they were routed to relist (critique #296 catch). Runs AFTER the relist commits
// — deliberately NOT inside the relist $transaction, so the contamination-sensitive
// round-swap stays untouched. Two kinds of write:
//   - SAFE / additive, always applied when provided: agent fee, a setup note,
//     the property photo (only when the file has none), and the file owner.
//   - CONFLICT resolutions, applied ONLY when the agent chose "replace" (the
//     modal only offers the choice when the entered value differs from the file):
//     tenure (field swap), seller (vendor contacts + solicitor swap), and the
//     seller's onward purchase (flagged chainSetupPending for manual setup — we
//     never auto-rebuild a chain). "keep" is a no-op.
export async function applyRelistFileUpdatesAction(input: {
  transactionId: string;
  agentFeeAmount?: number | null;
  agentFeePercent?: number | null;
  agentFeeIsVatInclusive?: boolean | null;
  note?: string | null;
  photoStoragePath?: string | null;
  assignToUserId?: string | null;
  tenureResolution?: "keep" | "replace";
  tenureValue?: Tenure | null;
  isShareOfFreehold?: boolean;
  sellerResolution?: "keep" | "replace";
  // roleType is set to "vendor" by this action, so callers omit it.
  vendorContacts?: { name: string; companyName?: string; phone?: string; email?: string }[];
  vendorSolicitorFirmId?: string | null;
  vendorSolicitorContactId?: string | null;
  sellerOnwardResolution?: "keep" | "replace";
}): Promise<{ ok: boolean }> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: {
      id: true, agencyId: true, photoStoragePath: true,
      tenure: true, purchaseType: true, hasManagementPack: true, isSharedOwnership: true,
    },
  });
  if (!tx) return { ok: false };

  const data: Prisma.PropertyTransactionUncheckedUpdateInput = {};
  if (input.agentFeeAmount !== undefined) data.agentFeeAmount = input.agentFeeAmount;
  if (input.agentFeePercent !== undefined) data.agentFeePercent = input.agentFeePercent;
  if (input.agentFeeIsVatInclusive !== undefined) data.agentFeeIsVatInclusive = input.agentFeeIsVatInclusive;
  // Photo: fill only when the file has none — never overwrite an existing one.
  if (input.photoStoragePath && !tx.photoStoragePath) {
    data.photoStoragePath = input.photoStoragePath;
    data.photoUploadedAt = new Date();
  }
  // Assignment: honour the picked owner, but ONLY with the same checks the
  // new-sale flow uses — director-initiated, target in THIS agency + an agent
  // role. Never trust a raw id (audit 2026, Law 7).
  if (input.assignToUserId && session.user.role === "director") {
    const target = await prisma.user.findUnique({
      where: { id: input.assignToUserId },
      select: { agencyId: true, role: true },
    });
    if (target && target.agencyId === tx.agencyId && (target.role === "director" || target.role === "negotiator")) {
      data.assignedUserId = input.assignToUserId;
      data.assignedAt = new Date();
    }
  }
  // Seller's onward purchase — "replace" flags the file for manual chain setup
  // rather than attempting any chain surgery.
  if (input.sellerOnwardResolution === "replace") data.chainSetupPending = true;

  // Tenure "replace": re-derive the tenure-dependent legal steps (management-pack
  // VM8/VM9/PM12 etc.) via the SAME reconciliation the Edit Sale Details screen
  // uses — never a raw field write that would leave the steps wrong (audit 2026).
  // Runs in its own transaction before the additive writes below.
  const changingTenure =
    input.tenureResolution === "replace" && !!input.tenureValue && input.tenureValue !== tx.tenure;
  if (changingTenure && tx.purchaseType) {
    await confirmSaleDetailsAction({
      transactionId: tx.id,
      newPurchaseType: tx.purchaseType,
      newTenure: input.tenureValue!,
      newHasManagementPack: tx.hasManagementPack,
      newIsSharedOwnership: tx.isSharedOwnership,
    });
    // isShareOfFreehold is display-only (not in the NR rule), so set it here.
    data.isShareOfFreehold = input.tenureValue === "leasehold" ? !!input.isShareOfFreehold : false;
  }

  // Seller "replace": only with a non-empty new list — never wipe all sellers
  // (audit 2026). Update existing rows in place so their portal tokens + document
  // / message history survive; add or remove only the delta.
  const doSellerSwap =
    input.sellerResolution === "replace" && !!input.vendorContacts && input.vendorContacts.length > 0;

  await prisma.$transaction(async (ptx) => {
    if (Object.keys(data).length > 0) {
      await ptx.propertyTransaction.update({ where: { id: tx.id }, data });
    }
    if (doSellerSwap) {
      const entered = input.vendorContacts!;
      // "Replace" fires only when the entered seller DIFFERS from the file's, so
      // this is a genuinely different person — remove the previous seller (and
      // their portal access / history, which belong to that person) and create
      // the entered seller(s) fresh with their own portal tokens. Do NOT reuse the
      // old person's token/history on a new person (audit 2026).
      await ptx.contact.deleteMany({ where: { propertyTransactionId: tx.id, roleType: "vendor" } });
      await ptx.contact.createMany({
        data: entered.map((c) => ({
          propertyTransactionId: tx.id,
          name: c.name,
          companyName: c.companyName?.trim() || null,
          isBusiness: !!c.companyName?.trim(),
          phone: c.phone?.trim() || null,
          email: c.email?.trim() || null,
          roleType: "vendor" as const,
          portalToken: randomUUID(),
        })),
      });
      // Only touch the seller solicitor when the agent actually entered one —
      // never silently wipe a live vendor-solicitor instruction (audit 2026).
      if (input.vendorSolicitorFirmId !== undefined) {
        await ptx.propertyTransaction.update({
          where: { id: tx.id },
          data: {
            vendorSolicitorFirmId: input.vendorSolicitorFirmId,
            vendorSolicitorContactId: input.vendorSolicitorContactId ?? null,
          },
        });
      }
    }
    // Setup note appended to the file's notes feed (same shape as new-sale).
    if (input.note && input.note.trim()) {
      await ptx.outboundMessage.create({
        data: {
          transactionId: tx.id,
          agencyId: tx.agencyId,
          type: "internal_note",
          subject: "Setup note",
          contactIds: [],
          content: input.note.trim(),
          createdById: session.user.id,
          createdByRole: session.user.role,
        },
      });
    }
  });

  revalidatePath(`/agent/transactions/${input.transactionId}`);
  return { ok: true };
}

// Inner implementation — the real work. Exported under an _Impl name so the
// staging rehearsal harness can drive it with a fixed test-user identity
// without standing up a NextAuth session. Production code MUST use
// relistTransactionAction; this _Impl form is for tooling only.
type RelistSessionLike = {
  userId: string;
  userName: string;
  agencyId: string | null;
  scope: ReturnType<typeof getAccessScope>;
};
export async function relistTransactionImpl(
  input: {
    transactionId: string;
    newBuyer: { name: string; email?: string | null; phone?: string | null };
    newPurchasePrice?: number | null;
    newPurchaseType?: PurchaseType | null;
    newPurchaserSolicitorFirmId?: string | null;
    newPurchaserSolicitorContactId?: string | null;
    newBrokerFirmId?: string | null;
    newBrokerContactId?: string | null;
    onwardSale?: OnwardSaleInput | null;
  },
  session: RelistSessionLike,
): Promise<{ newRoundId: string; newContactId: string; newRoundNumber: number }> {
  const scope = session.scope;
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: {
      id: true,
      propertyAddress: true,
      status: true,
      exchangedAt: true,
      activeBuyerRoundId: true,
      fallThroughReason: true,
      purchasePrice: true,
      tenure: true,
      purchaseType: true,
      hasManagementPack: true,
      serviceType: true,
      agencyId: true,
      agentUserId: true,
      assignedUserId: true,
      chainLinkId: true,
    },
  });
  if (!tx) throw new Error("Transaction not found");

  // Relist applies to a sale that fell through (withdrawn) OR one paused when the
  // buyer dropped out (on_hold) — both can take a new buyer. Any open hold period
  // is closed inside this transaction below (the holdsClosed updateMany), so an
  // on-hold file comes out active with no stale hold row.
  if (tx.status !== "withdrawn" && tx.status !== "on_hold") {
    throw new Error(`Relist requires status=withdrawn or on_hold (current: ${tx.status})`);
  }
  // An on_hold-origin relist never ran the withdraw-time chain cascade, so the
  // old buyer's related chain below us is still attached. We detach it below
  // (just before STEP-12b) so the new buyer's related sale stitches in correctly,
  // matching the fallen-through path (chain parity fix 2026).
  const wasOnHold = tx.status === "on_hold";
  if (tx.exchangedAt !== null) {
    throw new Error("Cannot relist after exchange has happened");
  }
  if (tx.activeBuyerRoundId === null) {
    throw new Error("Cannot relist a file with no active buyer round");
  }
  if (!tx.tenure || !tx.purchaseType) {
    throw new Error("Cannot relist a file missing tenure or purchaseType");
  }

  // Outgoing round — needed for its roundNumber so the new round increments.
  const outgoingRound = await prisma.buyerRound.findUnique({
    where: { id: tx.activeBuyerRoundId },
    select: { id: true, roundNumber: true },
  });
  if (!outgoingRound) throw new Error("Outgoing round not found");
  const nextRoundNumber = outgoingRound.roundNumber + 1;

  // Definition lookups (read-only). We need:
  //   - Vendor reset def ids + codes for the snapshot + the reset writes
  //   - Vendor "preserved" def ids (untouched VMs) for prereq recompute
  //   - All purchaser-side def ids for the round-N+1 PM createMany
  const allDefs = await prisma.milestoneDefinition.findMany({
    select: { id: true, code: true, side: true },
  });
  const codeById = new Map(allDefs.map((d) => [d.id, d.code]));
  const idByCode = new Map(allDefs.map((d) => [d.code, d.id]));

  const resetVmDefIds = RELIST_RESET_VM_CODES
    .map((c) => idByCode.get(c))
    .filter((id): id is string => !!id);
  const purchaserDefIds = allDefs.filter((d) => d.side === "purchaser").map((d) => d.id);

  // Snapshot all vendor completions for the reset codes BEFORE the
  // transaction opens, so the snapshot reflects the state at the user's
  // moment of relist (and the JSON serialization happens outside the lock).
  // Vendor VMs are file-level (buyerRoundId IS NULL) — read accordingly.
  const vmRowsToSnapshot = await prisma.milestoneCompletion.findMany({
    where: {
      transactionId: tx.id,
      milestoneDefinitionId: { in: resetVmDefIds },
      buyerRoundId: null,
    },
    select: {
      id: true,
      milestoneDefinitionId: true,
      state: true,
      completedAt: true,
      completedById: true,
      eventDate: true,
      summaryText: true,
      reconciledAtExchange: true,
    },
  });
  const vendorMilestoneSnapshot = vmRowsToSnapshot.map((r) => ({
    code: codeById.get(r.milestoneDefinitionId) ?? "?",
    state: r.state,
    completedAt: r.completedAt?.toISOString() ?? null,
    completedById: r.completedById,
    eventDate: r.eventDate?.toISOString() ?? null,
    summaryText: r.summaryText,
    reconciledAtExchange: r.reconciledAtExchange,
  }));

  // Preserved vendor codes (untouched on relist) — used to recompute
  // post-reset state for the reset codes. We need their current state to
  // know whether each reset code becomes "available" or "locked".
  const preservedVmRows = await prisma.milestoneCompletion.findMany({
    where: {
      transactionId: tx.id,
      milestoneDefinitionId: { in: allDefs.filter((d) => d.side === "vendor" && !RELIST_RESET_VM_CODES.includes(d.code)).map((d) => d.id) },
      buyerRoundId: null,
    },
    select: { milestoneDefinitionId: true, state: true },
  });
  const preservedStateByCode = new Map(
    preservedVmRows.map((r) => [codeById.get(r.milestoneDefinitionId) ?? "", r.state as string]),
  );

  // Recompute the reset codes' new state. Rule: prereqs all complete or
  // not_required → "available"; exchange gate → "locked" (gate logic adds
  // availability at render time); otherwise → "locked".
  function resetStateFor(code: string): "available" | "locked" {
    if (RELIST_EXCHANGE_GATE_CODES.has(code)) return "locked";
    const prereqs = DIRECT_PREREQUISITES[code] ?? [];
    if (prereqs.length === 0) return "available";
    // A reset code's prereq might be ANOTHER reset code (e.g. VM10's prereq
    // is VM7, both reset). After reset, the prereq goes to its OWN reset
    // state (available or locked). Recurse, with a guard for cycles
    // (the prerequisite graph is acyclic — this is just defensive).
    const allSatisfied = prereqs.every((p) => {
      if (RELIST_RESET_VM_CODES.includes(p)) {
        // Reset prereq: it's not yet "complete", so the dependent stays locked.
        return false;
      }
      const s = preservedStateByCode.get(p);
      return s === "complete" || s === "not_required";
    });
    return allSatisfied ? "available" : "locked";
  }
  const resetStateByCode = new Map<string, "available" | "locked">();
  for (const c of RELIST_RESET_VM_CODES) resetStateByCode.set(c, resetStateFor(c));

  // Old purchaser contacts whose tokens we'll rotate. Read outside the
  // transaction so the write inside is a simple updateMany.
  const oldPurchaserContacts = await prisma.contact.findMany({
    where: {
      propertyTransactionId: tx.id,
      roleType: "purchaser",
      buyerRoundId: outgoingRound.id,
    },
    select: { id: true },
  });

  // ───── Single $transaction — locked step order ─────────────────────────
  const result = await prisma.$transaction(async (ptx) => {
    // STEP 1: snapshot onto outgoing round.
    // STEP 2: carry fallThroughReason (BEFORE step in (9) nulls tx.fallThroughReason).
    // STEP 3: archive outgoing round.
    // STEPS 1+2+3 happen in a single update to keep the row write atomic
    // and to make the step ordering visible in the diff.
    await ptx.buyerRound.update({
      where: { id: outgoingRound.id },
      data: {
        vendorMilestoneSnapshot: vendorMilestoneSnapshot as object[],
        // STEP 2 — fallThroughReason carry, BEFORE the tx update nulls it.
        fallThroughReason: tx.fallThroughReason ?? null,
        status: "withdrawn",
        archivedAt: new Date(),
      },
    });

    // STEP 4 — old purchaser tokens are LEFT INTACT.
    //
    // Commit 5's round-mismatch guard already dead-routes the token at
    // every read site and the documents-upload write site, with the
    // DeadRoundNotice component rendered inside the portal shell so the
    // old buyer gets a friendly "this link is no longer active" page.
    // Nulling the token here would defeat that — the layout would render
    // notFound() instead of DeadRoundNotice, which is the inferior UX.
    //
    // Audit-preserved: the old contact + its (now-dead) round attribution
    // stays addressable, which keeps the round-1 history reachable by
    // contact id from internal tooling.
    void oldPurchaserContacts;

    // STEP 5 — create the new BuyerRound.
    const newRound = await ptx.buyerRound.create({
      data: {
        transactionId: tx.id,
        roundNumber: nextRoundNumber,
        status: "active",
        purchasePrice: input.newPurchasePrice ?? tx.purchasePrice,
        purchaserSolicitorFirmId: input.newPurchaserSolicitorFirmId ?? null,
        purchaserSolicitorContactId: input.newPurchaserSolicitorContactId ?? null,
        brokerFirmId: input.newBrokerFirmId ?? null,
        brokerContactId: input.newBrokerContactId ?? null,
      },
    });

    // STEP 6 — reset VM2 / VM7 / VM10–VM20 in place. Each reset row goes to
    // available or locked per the recompute above; completedAt/By/eventDate/
    // summaryText/reconciledAtExchange all clear. We update by row id, found
    // via the file-level scope (vendor rows are buyerRoundId IS NULL).
    const resetRows = await ptx.milestoneCompletion.findMany({
      where: {
        transactionId: tx.id,
        milestoneDefinitionId: { in: resetVmDefIds },
        buyerRoundId: null,
      },
      select: { id: true, milestoneDefinitionId: true },
    });
    for (const row of resetRows) {
      const code = codeById.get(row.milestoneDefinitionId) ?? "";
      const newState = resetStateByCode.get(code) ?? "locked";
      await ptx.milestoneCompletion.update({
        where: { id: row.id },
        data: {
          state: newState,
          completedAt: null,
          completedById: null,
          eventDate: null,
          expectedDate: null,
          summaryText: null,
          reconciledAtExchange: false,
          confirmedByPortal: false,
          outOfOrderCompletion: false,
          notRequiredReason: null,
        },
      });
    }

    // STEP 7 — create the new purchaser Contact, stamped to the new round.
    const newContact = await ptx.contact.create({
      data: {
        propertyTransactionId: tx.id,
        name: input.newBuyer.name,
        email: input.newBuyer.email ?? null,
        phone: input.newBuyer.phone ?? null,
        roleType: "purchaser",
        portalToken: randomUUID(),
        buyerRoundId: newRound.id,
      },
    });

    // STEP 8 — initialize the new round's PMs. Inline createMany scoped to
    // the new round (initializeMilestoneCompletions can't be used here: its
    // unscoped find-then-skip would short-circuit on round-1 PMs and create
    // nothing). Auto-NR codes + initial availability mirror the create flow.
    // Closed-loop chain arc (2026-06-05): the new buyer's purchaseType MAY
    // differ from the previous buyer's (cash buyer replaced a mortgaged
    // buyer, etc.). When supplied via the modal we use the NEW value so the
    // auto-NR set on this round's PMs matches the actual buyer; fallback to
    // tx.purchaseType for backwards-compat with older callers.
    const effectivePurchaseType = input.newPurchaseType ?? tx.purchaseType;
    const autoNrCodes = computeAutoNrCodes(effectivePurchaseType, tx.tenure, tx.hasManagementPack);
    const initialAvailable = new Set<string>();
    for (const def of allDefs.filter((d) => d.side === "purchaser")) {
      if (autoNrCodes.has(def.code)) continue;
      // PM25 ("ready to exchange") has no prerequisites, so the empty-array
      // prereqs.every() below would mark it available immediately. It's an
      // exchange gate: it must stay locked on relist and open only via
      // maybeUnlockExchangeGate once every blocksExchange PM is done. Mirrors
      // the EXCHANGE_GATE_CODES guard in initializeMilestoneCompletions
      // (lib/services/milestones.ts) and the VM18 guard in resetStateFor above.
      // Without this, a relisted file chases the buyer's solicitor to confirm
      // readiness to exchange while the sale is still at searches/enquiries.
      if (EXCHANGE_GATE_CODES_SET.has(def.code)) continue;
      const prereqs = DIRECT_PREREQUISITES[def.code] ?? [];
      // PM12's only prereq is VM9 (cross-side). The post-reset state of VM9
      // is preserved (VM9 is NOT in the reset list), so we read it from the
      // preserved map. Other PM prereqs are purchaser-side, all newly-created
      // → none "complete" yet, so dependent codes stay locked.
      const allSatisfied = prereqs.every((p) => {
        if (autoNrCodes.has(p)) return true;
        if (p.startsWith("VM")) {
          const s = preservedStateByCode.get(p);
          return s === "complete" || s === "not_required";
        }
        return false;
      });
      if (allSatisfied) initialAvailable.add(def.code);
    }
    const now = new Date();
    await ptx.milestoneCompletion.createMany({
      data: allDefs
        // Exclude the retired intermediate enquiry milestones (PM15-19 / VM11-15) on relist, exactly
        // as the canonical initializeMilestoneCompletions does — the enquiries tracker owns everything
        // between raised/received and satisfied, so a relisted file must NOT re-create these inert
        // codes (they are superseded; recreating them is the "retired milestone recreated on init"
        // defect). Vendor-side retired rows are preserved untouched (not in this purchaser createMany).
        .filter((d) => d.side === "purchaser" && !RETIRED_ENQUIRY_CODES.has(d.code))
        .map((def) => {
          const isNr = autoNrCodes.has(def.code);
          const isAvail = initialAvailable.has(def.code);
          const state = isNr ? "not_required" : isAvail ? "available" : "locked";
          return {
            transactionId: tx.id,
            milestoneDefinitionId: def.id,
            state: state as "not_required" | "available" | "locked",
            notRequiredReason: isNr ? "Auto-set at file creation" : null,
            buyerRoundId: newRound.id,
            createdAt: now,
          };
        }),
    });

    // STEP 9 — mirror buyer-side fields onto PropertyTransaction + flip
    // status active + null tx.fallThroughReason / expectedExchangeDate /
    // completionDate. activeBuyerRoundId points at the new round.
    //
    // lastActivityAt bumped to now (Gap 1, 2026-06-04): every other
    // status-changing path bumps it (e.g. the /api/transactions/status
    // route) and downstream hub widgets sort by it. Without the bump,
    // the file's "last activity" stayed at the withdraw timestamp even
    // though we just relisted, mis-ranking it on the SP's queue.
    const updatedPrice = input.newPurchasePrice ?? tx.purchasePrice;
    // Pass 3 B8: default exchange forecast = relist + 12 weeks (the pacing
    // assumption baked into the progress formula). Replaces the previous null
    // write that left the forecast page blank until a milestone update.
    // Pass 3 B6: clear clientEmailsPaused — the toggle reflects a stance on
    // the previous buyer; it should not survive into the new sale. pausedAt /
    // pausedById are kept as historical audit; the boolean is the live flag.
    const forecastExpected = new Date(newRound.createdAt.getTime() + 84 * 86400000);

    // Referral ledger keep/void (referral-ledger arc Phase 4). Runs against the
    // OUTGOING round: keeps an earned buyer-broker fee (real revenue, stays on the
    // archived round), voids an unearned one and the buyer's solicitor referral.
    // Seller + onward referrals are file-level and untouched. Returns which buyer-
    // side fee columns to clear for the incoming buyer (the earned fee, if any, is
    // safe on the kept ledger row). Supersedes Phase 0's "leave broker untouched".
    const referralReset = await applyRelistReferralRules(ptx, outgoingRound.id, tx.id);

    await ptx.propertyTransaction.update({
      where: { id: tx.id },
      data: {
        status: "active",
        activeBuyerRoundId: newRound.id,
        fallThroughReason: null,
        expectedExchangeDate: forecastExpected,
        // Reset the 12-week TARGET too (was previously left at the original
        // submission + 84d, so it went stale against the new buyer). A relist
        // restarts the sale clock, so the SLA target restarts from relist too,
        // matching the expectedExchangeDate reset above. (Resilience audit II.1.)
        twelveWeekTarget: forecastExpected,
        completionDate: null,
        // Clear the manual exchange-date override (audit P2/B2). overridePredictedDate
        // belonged to the PREVIOUS buyer; the portal reads it in preference to
        // expectedExchangeDate, so leaving it set would show the new buyer the old
        // buyer's manual target instead of the fresh relist+12wk forecast. Cleared
        // alongside the other forecast resets. (Relist resets forecasts directly and
        // is not prediction-history-captured — consistent with expectedExchangeDate
        // above, which is also reset here without a history row.)
        overridePredictedDate: null,
        purchasePrice: updatedPrice,
        // Closed-loop chain arc (2026-06-05): the new buyer's purchaseType
        // is the same value used to compute auto-NR codes above. Writing it
        // back ensures the file metadata matches the round's milestone tree.
        purchaseType: effectivePurchaseType,
        purchaserSolicitorFirmId: input.newPurchaserSolicitorFirmId ?? null,
        purchaserSolicitorContactId: input.newPurchaserSolicitorContactId ?? null,
        brokerFirmId: input.newBrokerFirmId ?? null,
        brokerContactId: input.newBrokerContactId ?? null,
        lastActivityAt: new Date(),
        clientEmailsPaused: false,
        // Reply-capture address reset (audit MAIL-001). The per-file reply token
        // backs reply+<token>@<domain>, which maps an inbound reply straight onto
        // this file. Kept across a relist, the OLD buyer's solicitor could send a
        // straggling reply (carrying the old Reply-To in its thread) that would
        // file into the NEW buyer's timeline. Clearing it retires the old address;
        // the next send to the new buyer lazily mints a fresh token. Trade-off: a
        // reply to a pre-relist email (incl. the unchanged seller's) is no longer
        // auto-captured - acceptable against cross-buyer contamination.
        replyToken: null,
        // ── Previous-buyer field clears (2026-09-28) ──────────────────────────
        // These file-level columns describe the OUTGOING buyer and were being
        // carried silently into the new sale. Cleared so the new buyer starts
        // from a clean slate.
        //
        // Buyer-entered money/circumstances (portal "Your costs" + SDLT card +
        // funds-sent flag) — a different person's financial data would otherwise
        // pre-fill the new buyer's portal and the internal completion estimate.
        clientDepositGBP: null,
        clientMortgageGBP: null,
        clientFirstTimeBuyer: null,
        clientAdditionalProperty: null,
        clientCompletionFundsSent: null,
        clientOtherFundsSentGBP: null,
        // Surveyor/valuer firm names (shown on PM9/PM6 + portal via a tx-level
        // fallback) belonged to the old buyer's booking.
        bookedSurveyorName: null,
        bookedValuerName: null,
        // The survey level + the surveyor's contact (email/phone) also belonged
        // to the old buyer's booking and surface on the new buyer's PM9 (agent +
        // portal) if left — clear them too (audit 2026, critique #296 bleed).
        surveyLevel: null,
        bookedSurveyorEmail: null,
        bookedSurveyorPhone: null,
        // Buyer intro-call "done" — only the PURCHASER side (the seller's intro
        // carries over, so introCallVendorCompletedAt is left intact). Without
        // this the new buyer's "start intro call" prompt is suppressed even as
        // a fresh intro email goes out to them. The legacy either-side aggregate
        // self-corrects on the next intro action.
        introCallPurchaserCompletedAt: null,
        introCallPurchaserCompletedById: null,
        // The old buyer's WhatsApp group link is cleared so the incoming buyer
        // isn't invited into the previous buyer's group. The SELLER's group
        // link is left intact. The seller is unchanged across a relist. (The
        // legacy single-link column is cleared too.)
        whatsappGroupInviteUrl: null,
        whatsappBuyerGroupUrl: null,
        // Enquiries auto-chase pause reflected a stance on the old buyer's file.
        enquiryChasePaused: false,
        // Buyer-broker fee columns reset for the incoming buyer (referral-ledger
        // arc Phase 4, superseding Phase 0's preserve). This is now SAFE because
        // an earned fee has already been kept on the outgoing round's ledger row
        // by applyRelistReferralRules above — the money isn't lost, it's just no
        // longer on the live file's current-buyer columns. The broker FIRM columns
        // are already set to the incoming buyer's choice higher up. Onward broker
        // (the seller's) is file-level and left alone.
        brokerReferralFee: null,
        brokerReferralFeeReceived: false,
        purchaserBrokerReferral: false,
        // Buyer's SOLICITOR referral columns reset only when the file's referral
        // was the buyer's solicitor (a seller-side referral carries across).
        ...(referralReset.resetSolicitorColumns
          ? { referredFirmId: null, referralFee: null, referralFeeReceived: false }
          : {}),
        // Send the file back for assignment on relist (Ellis, 2026-09-27):
        // clear the SP assignment so an outsourced file re-enters the hub
        // "needs assigning" card and someone must action it. A fresh buyer
        // shouldn't silently ride on the old assignment and risk getting lost.
        // (Self-managed files carry no SP assignment, so this is a no-op there.)
        assignedUserId: null,
        assignedAt: null,
      },
    });

    // STEP 10 — PriceHistory row stamped to the new round if the price
    // changed. Mirrors savePriceAction.
    if (input.newPurchasePrice != null && input.newPurchasePrice !== tx.purchasePrice) {
      await ptx.priceHistory.create({
        data: {
          transactionId: tx.id,
          oldPrice: tx.purchasePrice,
          newPrice: input.newPurchasePrice,
          changedById: session.userId,
          buyerRoundId: newRound.id,
        },
      });
    }

    // STEP 11 — cancellation sweeps. THREE keys, run in series, all
    // updateMany updates with status="pending" filters so the writes are
    // idempotent and re-runs are safe.
    //
    // KEY 1 — round-keyed (the bread-and-butter): every pending ChaseTask
    // attributed to the outgoing round, regardless of target code. Catches
    // every buyer-side chase whose write site stamped buyerRoundId correctly.
    const cancelledKey1 = await ptx.chaseTask.updateMany({
      where: {
        transactionId: tx.id,
        buyerRoundId: outgoingRound.id,
        status: "pending",
      },
      data: { status: "cancelled" },
    });
    // KEY 2 — VM-code-keyed (vendor reset codes): VM rows are file-level
    // (buyerRoundId IS NULL by design). Cancel any reset-VM-anchored chase
    // so the engine recomputes against post-reset state.
    const cancelledKey2 = await ptx.chaseTask.updateMany({
      where: {
        transactionId: tx.id,
        buyerRoundId: null,
        status: "pending",
        reminderLog: {
          reminderRule: { targetMilestoneCode: { in: RELIST_RESET_VM_CODES } },
        },
      },
      data: { status: "cancelled" },
    });
    // KEY 3 — DEFENCE-IN-DEPTH: PM-code-keyed, regardless of buyerRoundId
    // stamp. Inside this $transaction the new round's PMs do not exist
    // yet (STEP 8 runs after STEP 11), and chase rebuild is fire-and-forget
    // AFTER commit — so every pending PM-targeted ChaseTask on the file
    // RIGHT NOW belongs to a previous buyer by definition. This sweep
    // catches engine-created rows that were written with buyerRoundId=NULL
    // by older code (pre-4c-followup) — without it, those rows survive
    // every relist sweep keyed on the stamp and can fire about a dead
    // buyer on a subsequent round.
    //
    // Also catches unstamped rows from any future write-site regression:
    // the cancellation is correct for ANY pending PM-targeted task at
    // this moment in the $transaction, no matter how it was written.
    const cancelledKey3 = await ptx.chaseTask.updateMany({
      where: {
        transactionId: tx.id,
        status: "pending",
        reminderLog: {
          reminderRule: { targetMilestoneCode: { startsWith: "PM" } },
        },
      },
      data: { status: "cancelled" },
    });
    // Parallel sweep on ReminderLog rows themselves: any "active" PM-targeted
    // log belongs to the outgoing buyer. Cancel so the engine's re-evaluation
    // (post-commit) can create fresh round-N+1 logs without colliding with
    // stale ones via the findFirst({status:"active"}) check.
    //
    // SEMANTIC ALIGNMENT (Phase-2 PR 1, Ellis-locked 2026-06-05): pre-2026-06-05
    // this used status="inactive", statusReason="Buyer round archived on relist".
    // Aligned to the plan's locked semantics: status="cancelled",
    // statusReason="sale fell through". Ships pre-launch — after prod has data
    // this rename would require a migration.
    const cancelledLogsResult = await ptx.reminderLog.updateMany({
      where: {
        transactionId: tx.id,
        status: "active",
        reminderRule: { targetMilestoneCode: { startsWith: "PM" } },
      },
      data: { status: "cancelled", statusReason: "sale fell through" },
    });

    // Same for the reset SELLER-side (VM) steps: they re-anchor to the relist,
    // so their old active logs (dated on the original sale) must be cancelled and
    // recreated fresh by the post-commit re-evaluation. Without this a reset VM
    // step (e.g. VM7 draft contract pack) surfaced on the reminders list "~100
    // days overdue" from the first sale. Carried-over VMs (VM1/3-6/8-9) aren't in
    // the reset set, so their logs are left alone.
    await ptx.reminderLog.updateMany({
      where: {
        transactionId: tx.id,
        status: "active",
        reminderRule: { targetMilestoneCode: { in: [...RELIST_RESET_VM_CODES] } },
      },
      data: { status: "cancelled", statusReason: "sale fell through" },
    });

    // Solicitor-chase state reset (2026-09-28). SolicitorChaseState is keyed by
    // (transactionId, side, milestoneCode) with NO round attribution, so the
    // old buyer's rows survive relist untouched. That silently breaks the new
    // buyer's solicitor chasing: a resolved/capped row means their solicitor is
    // never chased for that step, and a mid-cadence row chases immediately from
    // the old sale's clock (or falsely escalates "solicitor not responding").
    // DELETE rather than cancel: an absent row is exactly the engine's "fresh,
    // never chased" path, whereas status="cancelled" would be skipped forever.
    // Purchaser rows (new buyer entirely) + vendor rows for the reset-VM codes
    // (which re-anchor per buyer, e.g. VM7); carried-over vendor steps stay.
    await ptx.solicitorChaseState.deleteMany({
      where: {
        transactionId: tx.id,
        OR: [
          { side: "purchaser" },
          { side: "vendor", milestoneCode: { in: [...RELIST_RESET_VM_CODES] } },
        ],
      },
    });

    // Client-chase state reset (2026-09-30 relist audit). ClientChaseState was
    // NEVER cleared on relist — the previous buyer's rows (active, and in
    // particular ESCALATED, which the withdraw-time cancel skipped) survived and
    // leaked into the new round: the escalation pass re-handed them to the agent,
    // and the hub/work-queue/chase-timeline surfaced the old buyer's chase
    // history. Mirror the SolicitorChaseState reset above. DELETE rather than
    // cancel: an absent row is the engine's "fresh, never chased" path, whereas
    // a "cancelled" row on a carried-over vendor contact would be skipped
    // forever (the same contactId is reused across rounds for vendor steps).
    // ClientChaseState has no `side` column, so scope by code: all purchaser
    // (PM*) rows belong to previous buyers at this point in the transaction (the
    // new round's chases are rebuilt post-commit), plus the reset vendor codes.
    await ptx.clientChaseState.deleteMany({
      where: {
        transactionId: tx.id,
        OR: [
          { milestoneCode: { startsWith: "PM" } },
          { milestoneCode: { in: [...RELIST_RESET_VM_CODES] } },
        ],
      },
    });

    // The OLD buyer's "move info" (mortgage-offer expiry, funds, notice dates,
    // their own broker, removal company) is file-level with NO round stamp, so
    // without this it surfaces on the NEW buyer's portal "Your move" card + the
    // agent Overview + the mortgage-offer-expiry reminder (audit 2026, live PII
    // leak). The vendor-side row is the unchanged seller, so it carries over.
    await ptx.clientMoveInfo.deleteMany({ where: { transactionId: tx.id, side: "purchaser" } });
    // Advisor-chase state + broker notifications for the buyer side are the same
    // no-round-stamp pattern as the solicitor/client chase states cleared above.
    // The engines behind them aren't live yet, but reset now so a future buyer
    // never inherits the old buyer's advisor cadence / notification bell.
    await ptx.advisorChaseState.deleteMany({ where: { transactionId: tx.id, side: "purchaser" } });
    await ptx.brokerNotification.deleteMany({ where: { transactionId: tx.id, side: "purchaser" } });

    // Solicitor-targeted chase edits (ChaseEmailOverride) reset (2026-09-28).
    // Client overrides are contact-keyed so a new buyer's new contact starts
    // fresh, but solicitor-side overrides are keyed sol:<side> and survive. A
    // skip/body edit left on a purchaser-side (or reset-VM) solicitor chase
    // would leak into the new buyer's chases. Clear those keys.
    await ptx.chaseEmailOverride.deleteMany({
      where: {
        transactionId: tx.id,
        OR: [
          { targetKey: "sol:purchaser" },
          {
            targetKey: "sol:vendor",
            milestoneCode: { in: [...RELIST_RESET_VM_CODES] },
          },
        ],
      },
    });

    // Old buyer's still-open surveyor/broker quote requests → expired
    // (2026-09-28). Raised for the previous buyer's sale; leaving them open
    // keeps a dead request on the Command Centre quote board. Only "pending"
    // is touched — "booked"/"won" represent a referral that actually happened
    // (real fee state), so those are left intact regardless of the fall-through.
    await ptx.quoteRequest.updateMany({
      where: {
        transactionId: tx.id,
        status: "pending",
      },
      data: { status: "expired", statusReason: "sale fell through" },
    });

    // Enquiry loops belong to the OUTGOING buyer. The withdraw path closes them
    // on status change (changeStatusAction, the "withdrawn || completed" branch);
    // an on_hold-origin relist never closes them, which would leak buyer A's
    // enquiry clock into buyer B's sale (premature escalation to the owner + a
    // nudge to the new buyer on the old timeline). Close them here for BOTH
    // origins — a relist starts a brand-new buyer whose enquiry loop hasn't begun.
    await ptx.enquiryTracker.updateMany({
      where: { transactionId: tx.id, closedAt: null },
      data: { closedAt: new Date() },
    });
    await ptx.enquiryRaiseChase.updateMany({
      where: { transactionId: tx.id, closedAt: null },
      data: { closedAt: new Date() },
    });

    // GAP-1 closure (Phase-2 PR 1, Ellis-locked: "if unsure: close"). Close
    // any open TransactionHoldPeriod rows at relist time, belt-and-braces
    // beyond the withdraw-side closure that changeStatusAction now does.
    // Idempotent via where endedAt IS NULL — a no-op if the withdraw step
    // already closed them.
    const holdsClosedResult = await ptx.transactionHoldPeriod.updateMany({
      where: { transactionId: tx.id, endedAt: null },
      data: { endedAt: new Date(), endedById: session.userId },
    });

    // STEP 12a — clear chainLink.withdrawalStatus if set. Closed-loop arc
    // (2026-06-05): the BUYER_FOUND cascade fires post-commit; the orphan
    // detachment from withdraw stays as-is (their split chain has its own
    // life now). We're only reactivating OUR link.
    if (tx.chainLinkId) {
      await ptx.chainLink.update({
        where: { id: tx.chainLinkId },
        data: { withdrawalStatus: null, withdrawalRespondedAt: null },
      });
    }

    // on_hold-origin relist: the old buyer's related sale (everything BELOW us)
    // was never cut loose when the file was paused — only the withdraw path does
    // that at withdraw time. Detach it now (DOWNWARD = below = the old buyer's
    // chain) so the slot directly below is free for the NEW buyer's related sale
    // in STEP 12b, and the old downstream chain lives on as its own. Withdrawn
    // files already did this at withdraw time, so they're skipped. Atomic via ptx
    // (the CHAIN_DETACHED email to the old downstream drains post-commit). The
    // seller's onward purchase ABOVE us is never touched. (Chain parity fix 2026.)
    let onHoldDetachNotified = false;
    if (wasOnHold && tx.chainLinkId) {
      const split = await splitChainAtBoundary(
        {
          withdrawingLinkId: tx.chainLinkId,
          orphanDirection: "DOWNWARD",
          agencyId: tx.agencyId,
          withdrawingTransactionId: tx.id,
        },
        ptx,
      );
      onHoldDetachNotified = split.kind === "split" && split.notifiedRecipientLinkId != null;
    }

    // STEP 12b — closed-loop chain arc (2026-06-05): handle the new buyer's
    // onward sale per the modal's required radio step. Four paths:
    //   none     — first-time / cash buyer; chain ends below us; flag false
    //   internal — another SP agent's email; stub link at pos K+1 (below) + invite
    //   external — external agency stub; stub link at pos K+1 (below) + invite
    //   unknown  — chainSetupPending=true; hub prompt surfaces until cleared
    //   (skipped) — modal didn't render the section (file not in a chain);
    //               nothing to do.
    let onwardStubLinkId: string | null = null;
    let onwardInviteTargetEmail: string | null = null;
    if (tx.chainLinkId && input.onwardSale) {
      const onward = input.onwardSale;
      const ourLink = await ptx.chainLink.findUnique({
        where: { id: tx.chainLinkId },
        select: { chainId: true, position: true },
      });
      if (ourLink) {
        if (onward.kind === "unknown") {
          await ptx.propertyTransaction.update({
            where: { id: tx.id },
            data: { chainSetupPending: true },
          });
        } else if (onward.kind === "related") {
          // The new buyer's RELATED SALE sits BELOW us = position + 1 (above, at
          // position - 1, is the seller's onward purchase, which we never touch).
          // The slot below is free because the old buyer's related chain was just
          // detached (at withdraw time for a fallen-through file, or directly
          // above for an on_hold one). Belt-and-braces: check for any pre-existing
          // link there before inserting (defensive against a rare concurrent-
          // relist race — last write loses the slot, but the chain stays
          // consistent). (Chain parity fix 2026: this was wrongly position - 1,
          // which attached the related sale on the SELLER side and, for a
          // mid-chain sale, collided with the real onward and silently skipped.)
          const collision = await ptx.chainLink.findFirst({
            where: { chainId: ourLink.chainId, position: ourLink.position + 1 },
            select: { id: true },
          });
          if (!collision) {
            // onward-address fix 2026-12-04: the related sale now carries a real
            // address, so the node is never blank. The invite only goes out when an
            // agent email is supplied; without one it's a known-address stub the
            // agent can be invited to later (same as any chain node).
            const agentEmail = onward.stubAgentEmail?.trim().toLowerCase() || null;
            const stub = await ptx.chainLink.create({
              data: {
                chainId: ourLink.chainId,
                position: ourLink.position + 1,
                createdByUserId: session.userId,
                stubPropertyAddress: normaliseAddressString(onward.stubPropertyAddress.trim()),
                stubAgencyName: onward.stubAgencyName.trim() || null,
                stubAgentName: onward.stubAgentName?.trim() || null,
                stubAgentEmail: agentEmail,
                stubAgentPhone: onward.stubAgentPhone?.trim() || null,
                inviteStatus: "NOT_SENT",
              },
              select: { id: true },
            });
            onwardStubLinkId = stub.id;
            onwardInviteTargetEmail = agentEmail; // null → no invite; the stub still lands with its address
          }
        }
        // onward.kind === "none" → no-op (chain ends here; the existing
        // walker behaviour treats no-link-below as the same as a stub
        // with no claim).
      }
    }

    // STEP 13 — internal note.
    await ptx.outboundMessage.create({
      data: {
        transactionId: tx.id,
        type: "internal_note",
        contactIds: [newContact.id],
        content: `Sale restarted with a new buyer, ${input.newBuyer.name} (round ${nextRoundNumber}).${tx.fallThroughReason ? ` Previous buyer withdrew: ${tx.fallThroughReason}.` : ""}`,
        createdById: session.userId,
        buyerRoundId: newRound.id,
      },
    });

    return {
      newRoundId: newRound.id,
      newContactId: newContact.id,
      // Phase-2 PR 1: carry the cancellation counts out so the post-commit
      // event metadata can include them. Used only for the audit row at
      // the recordEvent call below — no behavioural consumer.
      cancellation: {
        cancelledChaseRoundKeyed: cancelledKey1.count,
        cancelledChaseVmKeyed: cancelledKey2.count,
        cancelledChasePmDefence: cancelledKey3.count,
        cancelledLogs: cancelledLogsResult.count,
        holdsClosed: holdsClosedResult.count,
      },
      // Closed-loop chain arc (2026-06-05): carry the new onward stub
      // link (if created) out so the post-commit BUYER_FOUND + invite
      // send paths can reference it without re-querying.
      onwardStubLinkId,
      onwardInviteTargetEmail,
      // on_hold detach created a CHAIN_DETACHED row for the old downstream; fire
      // its email post-commit (parity with the withdraw-time detach email).
      onHoldDetachNotified,
    };
  }, {
    // Relist does a lot in one atomic step (reset every milestone, recreate the
    // new buyer's steps, chain ops, notes, cancellations). Prisma's default 5s
    // interactive-transaction limit is too tight — it trips on a big file, and
    // reliably trips in local dev where every query pays cross-network latency
    // to the remote DB. Give it real headroom; prod finishes in well under this.
    timeout: 20_000,
    maxWait: 10_000,
  });

  // ───── Post-commit reminder re-evaluation ──────────────────────────────
  // Rebuilds round-N+1 buyer-side schedule AND any vendor reminders whose
  // anchor was a reset VM code.
  //
  // 2026-07-13 fix (Chunk 1b): was fire-and-forget. Between commit and
  // this call finishing there was a window where the file's PM logs were
  // cancelled but round-N+1's fresh logs didn't yet exist - if the
  // reminder engine cron happened to scan during that window the file
  // could receive a rogue chase against the old buyer OR miss the
  // switchover entirely. Now awaited so the action doesn't return until
  // the switchover is complete. Failure here is logged but doesn't fail
  // the relist itself (the transaction has already committed and the
  // next scheduled cron run will self-heal).
  try {
    await evaluateTransactionReminders(tx.id);
  } catch (err) {
    console.error("[relist] reminder re-evaluation failed", err);
  }

  // One-off seller-facing update explaining the relist (Fix 4, 2026-09-12).
  // When a sale is relisted the seller's progress is reset back to the draft
  // contract pack stage (their own completed onboarding steps are preserved).
  // Without a note, the seller would just see their progress ring drop with no
  // explanation. Post a single visibleToClient update to the seller's portal
  // feed, attributed to the agency (no email — portal only). Two variants: one
  // when the draft contract pack had actually been issued before (progress
  // genuinely moved back), and a gentler one when it hadn't (little visible
  // change). Best-effort — a failure here must not fail the relist.
  try {
    const draftPackWasIssued =
      vendorMilestoneSnapshot.find((r) => r.code === "VM7")?.state === "complete";
    const addr = tx.propertyAddress;
    const relistSellerUpdate = draftPackWasIssued
      ? `A new buyer has been agreed for ${addr}. As the previous sale didn't go ahead, your progress has moved back to the draft contract pack stage while your solicitor prepares this for the new buyer.\n\n` +
        `Everything you've already completed still stands, including instructing your solicitor, completing your ID checks and returning your property information forms, so you won't need to do any of those again.\n\n` +
        `We'll keep you updated as the sale with your new buyer moves forward.`
      : `A new buyer has been agreed for ${addr}. We've updated the sale with the new buyer's details, and everything you've completed so far still stands.\n\n` +
        `There's nothing you need to redo. Your sale will continue from its current stage, and we'll keep you updated as things move forward with the new buyer.`;

    const vendorContacts = await prisma.contact.findMany({
      where: { propertyTransactionId: tx.id, roleType: "vendor", portalEligible: true },
      select: { id: true },
    });
    if (vendorContacts.length > 0) {
      await prisma.outboundMessage.create({
        data: {
          agencyId: tx.agencyId,
          transactionId: tx.id,
          channel: "in_app",
          purpose: "notification",
          status: "sent",
          type: "outbound",
          contactIds: vendorContacts.map((c) => c.id),
          visibleToClient: true,
          isAutomated: true,
          createdById: session.userId,
          content: relistSellerUpdate,
        },
      });
    }
  } catch (err) {
    console.error("[relist] seller relist-update post failed", err);
  }

  // STEP 12c — closed-loop chain arc (2026-06-05): BUYER_FOUND cascade
  // upward + chain-invite if the relist modal collected an onward agent.
  //
  // BUYER_FOUND walks the same upward path as the original LOST_BUYER,
  // sending per-response variant copy. Silent for WITHDRAW + BREAK_CHAIN
  // responders (per Ellis-lock 2026-06-05); fires for everyone else.
  //
  // Chain invite uses the existing sendChainInvite helper that powers
  // the chain-build flow, so external agents land in the same accept-
  // or-decline pipeline they would from a manual chain build. Internal
  // SP agents receive the same invite email — they accept via the
  // existing token flow and one of their files links to position K-1.
  if (tx.chainLinkId) {
    void cascadeChainBuyerFound(tx.chainLinkId).catch((err) => {
      console.error("[relist] BUYER_FOUND cascade failed", err);
    });
  }
  // on_hold origin: the DOWNWARD detach above created a CHAIN_DETACHED row inside
  // the transaction (ptx suppresses its own email fire), so drain it now - parity
  // with the withdraw-time detach, which fires the same email.
  if (result.onHoldDetachNotified) {
    void fireChainCascadeNotifications().catch((err) => {
      console.error("[relist] on_hold chain-detach notification drain failed", err);
    });
  }
  if (result.onwardStubLinkId && result.onwardInviteTargetEmail) {
    const inviteLinkId = result.onwardStubLinkId;
    void (async () => {
      try {
        const stubLink = await prisma.chainLink.findUnique({
          where: { id: inviteLinkId },
          select: {
            id: true,
            stubAgentEmail: true,
            stubAgentName: true,
            stubPropertyAddress: true,
            stubAgencyName: true,
            inviteStatus: true,
            inviteResendCount: true,
            chain: {
              select: {
                createdByUserId: true,
                links: {
                  select: {
                    position: true,
                    transactionId: true,
                    transaction: { select: { propertyAddress: true } },
                    stubPropertyAddress: true,
                  },
                  orderBy: { position: "asc" },
                },
              },
            },
          },
        });
        if (stubLink && stubLink.stubAgentEmail) {
          await sendChainInvite({
            link: stubLink,
            sentByUserId: session.userId,
            sentByName: session.userName,
          });
        }
      } catch (err) {
        console.error("[relist] onward chain invite failed", err);
      }
    })();
  }

  // Intro email to the new buyer — outsourced only. The orchestrator's
  // per-contact outsourceIntroSentAt dedup means the vendor (already
  // stamped at round 1) gets skipped; only the new buyer receives.
  if (tx.serviceType === "outsourced") {
    const { sendOutsourceIntroForTransaction } = await import("@/lib/emails/send-outsource-intro");
    void sendOutsourceIntroForTransaction(tx.id, session.userId).catch((err) => {
      console.error("[relist] outsource intro send failed", err);
    });
  }

  // Bell + push to the existing file owner (continuity policy — see
  // banner comment at the top of the action). The intro email above
  // promises the new buyer a call within two working days; this bell
  // is what makes the email's promise keepable. LOCKED COPY — the
  // helpers carry the verbatim string from Ellis's voice pass.
  //
  // Recipient resolution:
  //   - outsourced files: assignedUserId (the SP). NULL = withdrawn
  //     before SP claim; skip gracefully (the file is in the unassigned
  //     queue already).
  //   - self-managed:     agentUserId. Should always be set; if not,
  //     skip silently rather than crash the post-commit chain.
  const recipientUserId = tx.serviceType === "outsourced"
    ? tx.assignedUserId
    : tx.agentUserId;
  if (recipientUserId) {
    void (async () => {
      try {
        const { notifyTransactionRelisted } = await import("@/lib/services/notifications");
        await notifyTransactionRelisted({
          userId: recipientUserId,
          transactionId: tx.id,
          propertyAddress: tx.propertyAddress,
          newBuyerName: input.newBuyer.name,
          newRoundNumber: nextRoundNumber,
        });
      } catch (err) {
        console.error("[relist] bell notification failed", err);
      }
    })();
    void (async () => {
      try {
        const { pushTransactionRelisted } = await import("@/lib/agent/push-events");
        await pushTransactionRelisted({
          recipientUserId,
          transactionId: tx.id,
          propertyAddress: tx.propertyAddress,
          newBuyerName: input.newBuyer.name,
          newRoundNumber: nextRoundNumber,
        });
      } catch (err) {
        console.error("[relist] web push failed", err);
      }
    })();
  }

  // Command Centre event log. Re-uses transaction_status_changed (withdrawn
  // → active) with a relisted=true marker rather than introducing a new
  // EventType enum value — keeps commit 6 schema-free. A dedicated
  // transaction_relisted event can be added later if Command Centre views
  // want to distinguish relist from a manual withdrawn→active flip.
  await recordEvent({
    type: "transaction_status_changed",
    agencyId: session.agencyId || undefined,
    userId: session.userId,
    entityType: "PropertyTransaction",
    entityId: tx.id,
    metadata: {
      from: "withdrawn",
      to: "active",
      relisted: true,
      previousRoundId: outgoingRound.id,
      newRoundId: result.newRoundId,
      newRoundNumber: nextRoundNumber,
      newBuyerName: input.newBuyer.name,
      priceChanged: input.newPurchasePrice != null && input.newPurchasePrice !== tx.purchasePrice,
      // Phase-2 PR 1: cancellation summary, mirrored shape to the withdraw
      // event metadata above so audit consumers can read both paths
      // uniformly. hookPoint discriminator lets the field tell whether the
      // cancellation actually caught anything at this hook (the withdraw
      // step usually catches first; this relist step is idempotent
      // belt-and-braces and typically reports counts of 0).
      cancellation: {
        hookPoint: "relist" as const,
        reason: "sale fell through",
        buyerRoundId: outgoingRound.id,
        cancelledChaseRoundKeyed: result.cancellation.cancelledChaseRoundKeyed,
        cancelledChaseVmKeyed: result.cancellation.cancelledChaseVmKeyed,
        cancelledChasePmDefence: result.cancellation.cancelledChasePmDefence,
        cancelledLogs: result.cancellation.cancelledLogs,
        holdsClosed: result.cancellation.holdsClosed,
      },
    },
  });

  // revalidatePath is only valid inside a request render context. Guard
  // for invocation from non-request callers (the staging rehearsal harness)
  // where the static generation store is absent.
  try {
    revalidatePath(`/agent/transactions/${tx.id}`);
  } catch (err) {
    if (!(err instanceof Error) || !err.message.includes("static generation store")) throw err;
  }
  return { newRoundId: result.newRoundId, newContactId: result.newContactId, newRoundNumber: nextRoundNumber };
}

// ─── acknowledgeRelistAction ─────────────────────────────────────────
// Hub card "New buyer added" → Acknowledge button. Stamps
// BuyerRound.relistAcknowledgedAt + relistAcknowledgedById on the
// supplied round. Idempotent — re-clicking is a no-op (the
// updateMany clause filters relistAcknowledgedAt IS NULL).
//
// Visibility: the SP assigned to the file (or any admin / internal
// staff in admin_all mode) can acknowledge. The scope check below
// rejects everything else with "Not found" — same pattern as the
// archived-round drawer's API route.
export async function acknowledgeRelistAction(roundId: string): Promise<void> {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const round = await prisma.buyerRound.findUnique({
    where: { id: roundId },
    select: { id: true, transactionId: true, relistAcknowledgedAt: true, roundNumber: true },
  });
  if (!round) throw new Error("Not found");
  if (round.roundNumber <= 1) throw new Error("Round 1 cannot be acknowledged (it was not relisted)");

  // Ownership check via the same scope helper used elsewhere.
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, round.transactionId),
    select: { id: true, serviceType: true, assignedUserId: true },
  });
  if (!tx) throw new Error("Not found");
  if (tx.serviceType !== "outsourced") throw new Error("Acknowledgement only applies to outsourced files");
  // Already acknowledged? Idempotent no-op.
  if (round.relistAcknowledgedAt) return;

  await prisma.buyerRound.updateMany({
    where: { id: roundId, relistAcknowledgedAt: null },
    data: {
      relistAcknowledgedAt: new Date(),
      relistAcknowledgedById: session.user.id,
    },
  });
  try {
    revalidatePath("/agent/hub");
  } catch (err) {
    if (!(err instanceof Error) || !err.message.includes("static generation store")) throw err;
  }
}

// Closed-loop chain arc (2026-06-05). Clears the chainSetupPending flag
// once the agent has either set up the new buyer's onward chain (via the
// chain widget on the file detail) OR confirmed there isn't one.
// Surfaced from the hub's "Complete chain setup" card AND a manual button
// on the file's chain widget. Idempotent.
export async function clearChainSetupPendingAction(transactionId: string): Promise<void> {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, chainSetupPending: true },
  });
  if (!tx) throw new Error("Not found");
  if (!tx.chainSetupPending) return; // idempotent

  await prisma.propertyTransaction.update({
    where: { id: transactionId },
    data: { chainSetupPending: false },
  });

  try {
    revalidatePath("/agent/hub");
    revalidateTx(transactionId);
  } catch (err) {
    if (!(err instanceof Error) || !err.message.includes("static generation store")) throw err;
  }
}
