import { canReadTransaction } from "@/lib/security/access-scope";
// lib/services/chains.ts

import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { resolveSolicitorContactForAgency } from "@/lib/services/solicitor-cc";
import { scopeTransactionWhere, type AccessScope } from "@/lib/security/access-scope";
import { TransactionStatus, ServiceType } from "@prisma/client";
import type { Prisma, PrismaClient } from "@prisma/client";
import { shiftPositionsUp, repackPositions } from "@/lib/chain/positions";
import {
  calculatePhaseAwarePrediction,
  computeEffectiveStartDate,
  detectPhase,
  type PhaseAwareInput,
} from "@/lib/services/fees";
import { DIRECT_PREREQUISITES } from "@/lib/milestone-prerequisites";
import { getMilestoneShortLabel } from "@/lib/chase/milestone-glossary";
import { normaliseAddressString } from "@/lib/utils/address";
import { titleCaseKeepAcronyms } from "@/lib/utils";
import {
  canViewNodeIntel,
  canEditNodeIntel,
  viewerProgressesChainFromTxs,
  noteSideKey,
  agencySideKey,
  type IntelViewer,
  type ChainNodeOwnership,
} from "@/lib/chain/intel";
import { getChainLinkStatus, type ChainLinkStatusKind } from "@/lib/chain/status";
import { canViewChain, canManageChainLinks } from "@/lib/chain/permissions";

// ─────────────────────────────────────────────────────────────────────────────
// PHASE 1 commit 4d — chains.ts disposition.
//
// Per the user's pre-4d instruction: "chains.ts and problem-detection.ts
// deserve particular suspicion since 'detection' logic tends to drive
// actions, not just dashboards." Audited each site.
//
// Both reads in this file (LINK_V2_SELECT at the bottom, and the
// chain-fetcher's nested milestoneCompletions take:1) feed chain UI
// state — display only. Chain progression milestones drive the
// LATEST-completion-per-link `daysStuck` and `phase` derivations; the
// chain UI renders these but does not fire emails or chases from this
// service.
//
// Chain NOTIFICATION firing (the action surface for chains) lives at
// lib/email/chainNotifications.ts and is triggered from per-tx
// milestone.complete via enqueueChainMilestoneNotifications. That site
// is converted separately as a (b)-class fetcher (see below).
//
// So chains.ts is (a)-class — cross-tx Prisma include limitation, no
// action surface, exchangedAt-canonical principle covers the
// "exchanged-marker" filters in the file.
//
// Specific distortion: a relisted chain link could display
// "exchanged N days ago" reflecting the OLD buyer's PM26 rather than
// the new round's still-pending state. UI shows wrong status; no
// notification fires.
// ─────────────────────────────────────────────────────────────────────────────

// ─── Legacy types (used by legacy widget in components/chain/_legacy/) ────────

export type ChainLinkData = {
  id: string;
  position: number;
  transactionId: string | null;
  externalAddress: string | null;
  externalStatus: string | null;
  transaction?: {
    id: string;
    propertyAddress: string;
    status: string;
    expectedExchangeDate: Date | null;
    vendorSolicitorFirm: { name: string } | null;
    purchaserSolicitorFirm: { name: string } | null;
    milestoneCompletions: { completedAt: Date | null }[];
  } | null;
};

export type ChainData = {
  id: string;
  name: string | null;
  links: ChainLinkData[];
};

// ─── v2 types (new drawer, API routes) ───────────────────────────────────────

// Private own-side chain-node intel, surfaced only to viewers allowed by
// lib/chain/intel.ts. Null on a link when the viewer may not see it (another
// agency's node, or no viewer context passed).
export type ChainNodeIntel = {
  breakChainStance: string | null;
  breakChainConditions: string | null;
  expectedTimescale: string | null;
  chainNotes: string | null;
  lastChainCheckAt: Date | null;
};

// The viewer's private note of a chain NEIGHBOUR's buyer/seller solicitor (info
// only). `prefilled` = sourced from the viewer's own file (the two adjacent nodes
// share a side with our sale), NOT a saved note — shown as an editable default.
export type ChainNodeSolicitorNote = {
  firmId: string | null;
  contactId: string | null;
  firm: string;
  handler: string | null;
  phone: string | null;
  email: string | null;
  prefilled: boolean;
};
export type ChainNodeSolicitors = {
  buyer: ChainNodeSolicitorNote | null;
  seller: ChainNodeSolicitorNote | null;
};

// One own-side chase-log entry on a chain node (b1ey9l).
export type ChainLinkEntryView = {
  id: string;
  body: string;
  authorId: string | null; // own-side only; lets the client show the current user's live avatar
  authorName: string | null;
  authorImage: string | null; // resolved avatar URL, null → branded fallback art
  createdAt: Date;
};

// Compact pointer to the (already-built) onward tracker, shown only on the
// viewer's OWN sale node and only while the onward is still ours to report
// (hidden once superseded = the agent above claimed, or abandoned). The full
// editable tracker lives on the file overview; this is a summary + link-in. Used
// for both chain-side trackers a file can have: its onward purchase (the seller
// buying on) and its related sale (the buyer also selling).
export type ChainSideSummary = {
  address: string | null;
  status: string | null; // OnwardTrackerStatus or null when no tracker opened yet
  typeFactsSet: boolean;
  completeCount: number;
  applicableCount: number;
};

export type ChainLinkV2 = {
  id: string;
  position: number;
  // Branching: "" = the main spine. A non-empty key groups one onward branch's
  // links. forkFromLinkId (set on a branch's bottom link) is the spine node the
  // branch forks above. Optional so hand-built demo/dev links are unaffected;
  // getChainV2 always populates them. See docs/active/chain-branching/00-spec.md.
  branchKey?: string;
  forkFromLinkId?: string | null;
  createdByUserId: string | null;
  claimedByUserId: string | null;
  transactionId: string | null;
  // "Yours" — the link's file is in the viewer's access scope (their agency's
  // file self-managed or outsourced, assigned to them, or run by their business).
  // Set server-side in getChainV2 from ownLinkIds; covers every file you own in a
  // chain, not just the one you opened it from (critique #300). Optional so
  // hand-built demo/dev link objects are unaffected (treated as false).
  isOwnFile?: boolean;
  claimedAt: Date | null;
  stubPropertyAddress: string | null;
  stubAgencyName: string | null;
  // Private fields — getChainV2 nulls these for any viewer who isn't the owning
  // agency (or internal staff), so they never reach another agency in a shared
  // chain. Present on the type as string | null for the owning-side viewer.
  stubAgentEmail: string | null;
  stubAgentName: string | null;
  stubAgentPhone: string | null;
  stubNotes: string | null;
  // Searching-party placeholder (own-side, same gate as the contact fields): where
  // the buyer is up to in their search, and a light brief of what they're after.
  stubSearchStatus?: string | null;
  stubSearchBrief?: string | null;
  // Who-to-chase prefill for a placeholder, taken from the VIEWER'S OWN adjacent
  // file's real client — the seller(s) of our sale below a top placeholder, the
  // buyer(s) of our sale above a bottom one. Up to the first two principals, so a
  // joint pair both show. Built only from `ownLinks` and computed per viewer
  // (mirrors the solicitor prefill), so another agency's client never lands here.
  // Null when no own-side neighbour supplies it.
  prefillContact?: { name: string | null; phone: string | null; email: string | null }[] | null;
  // Signed URL (1h) for this link's property photo, resolved at query time: the
  // claimed transaction's photo when claimed, else the internal stub photo set on
  // an unclaimed link. Null → the card shows the house placeholder. Optional so
  // hand-built demo/dev link objects are unaffected.
  photoUrl?: string | null;
  inviteStatus: string;
  inviteSentAt: Date | null;
  inviteBouncedAt: Date | null;
  inviteDeclinedAt: Date | null;
  inviteResendCount: number;
  withdrawalStatus: string | null;
  withdrawalRespondedAt: Date | null;
  // Own-side node tags — short private labels on this node, surfaced only to the
  // owning agency + internal staff (nulled to [] for anyone else in getChainV2).
  // Optional so hand-built demo/dev link objects are unaffected (treated as []).
  nodeTags?: string[];
  // When our team last chased this neighbour's agent for an update. Not private
  // (a working timestamp), so it rides the default wire shape. Optional so
  // hand-built demo/dev link objects are unaffected; getChainV2 always populates it.
  lastAgentChasedAt?: Date | null;
  transaction: {
    id: string;
    propertyAddress: string;
    status: string;
    agencyId: string;
    // Agreed sale price (pence) for this link's file. Exposed ONLY on the
    // viewer's own link — stripped to null on every other link (an agent sees
    // just their own price; the shared figure is the chain-level valuePence
    // aggregate). Null also when the file has no price recorded yet.
    purchasePrice: number | null;
    // Signed URL (1h) for the link's property photo, minted at query time in
    // getChainV2 via a single batch round-trip. Null when the file has no
    // photo — the card falls back to the house illustration.
    photoUrl: string | null;
    // Short buyer-position label shared across the chain (cash buyer /
    // first-time buyer), derived from purchaseType + clientFirstTimeBuyer. Not
    // private — this is the one buyer signal we share with other agencies to help
    // them judge chain strength. Null when neither applies. Optional so hand-built
    // demo/dev link objects are unaffected.
    buyerPosition?: string | null;
  } | null;
  // Weighted progress 0–100 computed at query time from the claimed transaction's
  // milestone weights + completion states. Pooled across vendor + purchaser,
  // matching the per-file ProgressRing math in calculateProgress(). Null when
  // the link has no claimed transaction.
  progressPercent: number | null;
  // Predicted exchange date for the link's claimed transaction, via the same
  // phase-aware critical-path model used on the file detail page
  // (calculatePhaseAwarePrediction in lib/services/fees.ts). Null when there's
  // no claimed transaction OR the file is in early-estimate phase A.
  // isEarlyEstimate true means "too soon to forecast" — caller should soften
  // the rendering to "we'll show an estimate as the file progresses".
  predictedExchangeDate: Date | null;
  isEarlyEstimate: boolean;
  // Short label for the milestone currently blocking this link's progress —
  // populated ONLY for the link belonging to the viewer (i.e. when
  // claimedByUserId === viewerUserId at fetch time). Null for every other
  // link, enforcing the chain feature's privacy boundary: a viewer sees
  // full operational detail on their OWN file, summary signal only on
  // others'. Surfaced by the chain bottleneck banner in ChainDrawer when
  // the viewer is the slow link. Sourced from MILESTONE_GLOSSARY's
  // "Also called" field via getMilestoneShortLabel().
  stuckMilestoneLabel: string | null;
  claimedBy: {
    id: string;
    name: string;
    firmName: string | null;
  } | null;
  createdBy: {
    id: string;
    name: string;
  } | null;
  // Private own-side chain-node intel. Populated only for viewers allowed to see
  // it (lib/chain/intel.ts); null otherwise. Optional so demo/dev callers that
  // build links by hand and callers that pass no viewer are unaffected.
  intel?: ChainNodeIntel | null;
  // Own-side chase-log entries (b1ey9l), newest first. Same trust tier as intel:
  // populated only for viewers allowed to see the node; [] otherwise.
  entries?: ChainLinkEntryView[];
  // The viewer's own confirmed check-in step keys for this neighbour
  // (ChainNodeStepMark on viewerSideKey) — the same set the Chains check-ins tab
  // ticks. Drives the step ticks on the chain card. [] when nothing confirmed or
  // no viewer side. Never another side's marks. Optional so hand-built demo/dev
  // link literals compile; getChainV2 always sets it.
  steps?: string[];
  // The viewer's own private note of this node's buyer/seller solicitors (info
  // only; scoped to viewerSideKey). Shown on NEIGHBOUR cards only (null on the
  // viewer's own node). The two adjacent nodes carry an editable prefill from the
  // viewer's own file. Optional so hand-built demo/dev link literals compile.
  solicitors?: ChainNodeSolicitors;
  // Whether the current viewer may edit this node's intel. False when no viewer
  // context is passed.
  canEditIntel?: boolean;
  // Whether the current viewer may edit this node's STUB details (address,
  // agency, agent contact, notes). Only ever true for an UNCLAIMED link, and
  // only for the same owner set as intel (internal team, the stub's creator, or
  // a director in the creating agency). Lets the internal team fix an
  // agent-added stub whose real-world details changed. False when no viewer.
  canEditStub?: boolean;
  // Whether this (unclaimed) slot currently has a live manual share link. Only the
  // flag ships — never the token itself — so the ⋯ menu can decide whether to offer
  // "Revoke share link". Gated to editors (same set as canEditStub); false for any
  // other viewer and for claimed links.
  hasShareLink?: boolean;
  // Compact onward-purchase summary — populated only on the viewer's own sale
  // node, and only while the onward is still a reported stand-in (not
  // superseded/abandoned). Null everywhere else. Optional so hand-built demo
  // links are unaffected.
  onwardSummary?: ChainSideSummary | null;
  // Compact related-sale summary (the viewer's buyer is also selling) — same
  // gating, same shape. The mirror of onwardSummary.
  relatedSummary?: ChainSideSummary | null;
};

export type ChainV2 = {
  id: string;
  agencyId: string;
  name: string | null;
  createdByUserId: string | null;
  status: string;
  createdAt: Date;
  // Chain completeness (internal, 2026-11-05) — scoped to THIS VIEWER'S SIDE and
  // private to it. Each side keeps its own "complete" mark; neither value here
  // ever reflects, or is visible to, another side. `complete` is derived: true
  // when this side has confirmed the top AND that confirmed link is still the
  // top-most spine link AND no sale in the chain has withdrawn. topConfirmedAt is
  // when this side last confirmed (null if never / since cleared).
  complete: boolean;
  topConfirmedAt: Date | null;
  links: ChainLinkV2[];
  // Combined chain value (pence) summed server-side across EVERY priced link,
  // and how many links carry a price. Computed here because individual
  // purchasePrice is stripped from every link except the viewer's own (privacy:
  // an agent sees only their own sale price, but the aggregate total is shared).
  // Null valuePence when no link is priced.
  valuePence: number | null;
  pricedCount: number;
  // Closed-loop chain arc (2026-06-05). Set when this chain has had one or
  // more links split off (typically because a withdraw in the cascade tore
  // the chain in two). Drives the "Chain split — N sales detached" banner
  // in the ChainDrawer header so the agent has a visible signal that the
  // chain used to be longer and where the detached segment went.
  detachedSegment: {
    count: number;
    // Most recent split timestamp across all detached links — drives the
    // banner copy ("split on {date}").
    splitAt: Date | null;
    // Direction from the agent's perspective. Inferred from whether the
    // orphan links were above (UPWARD) or below (DOWNWARD) the surviving
    // segment by comparing position numbers. Null when the survivor side
    // has no claimed link to anchor the comparison.
    direction: "UPWARD" | "DOWNWARD" | null;
  } | null;
};

// isChainBroken moved to lib/chain/is-broken.ts so client components can
// value-import it without pulling this whole module (which now imports
// the milestone glossary, which uses Node's fs).
export { isChainBroken } from "@/lib/chain/is-broken";

// ─── Legacy service functions ─────────────────────────────────────────────────

export async function getChainForTransaction(transactionId: string): Promise<ChainData | null> {
  const link = await prisma.chainLink.findFirst({
    where: { transactionId },
    include: {
      chain: {
        include: {
          links: {
            orderBy: { position: "asc" },
            include: {
              transaction: {
                select: {
                  id: true,
                  propertyAddress: true,
                  status: true,
                  expectedExchangeDate: true,
                  vendorSolicitorFirm: { select: { name: true } },
                  purchaserSolicitorFirm: { select: { name: true } },
                  milestoneCompletions: {
                    where: { state: "complete" },
                    orderBy: { completedAt: "desc" },
                    take: 1,
                    select: { completedAt: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  return link?.chain ?? null;
}

export async function createChain(agencyId: string, name: string | null) {
  return prisma.propertyChain.create({
    data: { agencyId, name },
  });
}

export async function upsertChainLink(chainId: string, position: number, data: {
  transactionId?: string | null;
  externalAddress?: string | null;
  externalStatus?: string | null;
}) {
  const existing = await prisma.chainLink.findFirst({ where: { chainId, position } });
  if (existing) {
    return prisma.chainLink.update({ where: { id: existing.id }, data });
  }
  return prisma.chainLink.create({ data: { chainId, position, ...data } });
}

// ─── v2 service functions ─────────────────────────────────────────────────────

const LINK_V2_SELECT = {
  id: true,
  position: true,
  branchKey: true,
  forkFromLinkId: true,
  createdByUserId: true,
  claimedByUserId: true,
  transactionId: true,
  claimedAt: true,
  stubPropertyAddress: true,
  stubAgencyName: true,
  stubAgentEmail: true,
  stubAgentName: true,
  stubAgentPhone: true,
  stubNotes: true,
  stubSearchStatus: true,
  stubSearchBrief: true,
  stubPhotoStoragePath: true,
  shareToken: true,
  inviteStatus: true,
  inviteSentAt: true,
  inviteBouncedAt: true,
  inviteDeclinedAt: true,
  inviteResendCount: true,
  withdrawalStatus: true,
  withdrawalRespondedAt: true,
  lastAgentChasedAt: true,
  // Chain-node intel (own-side private) — gated per viewer in getChainV2.
  breakChainStance: true,
  breakChainConditions: true,
  expectedTimescale: true,
  chainNotes: true,
  nodeTags: true,
  lastChainCheckAt: true,
  // Per-side confirmed check-in steps (ChainNodeStepMark). Fetched for every side
  // so the viewer's own set can be filtered in memory; only the viewer-side keys
  // reach the wire (as `steps`), the raw marks are stripped in getChainV2.
  stepMarks: { select: { stepKey: true, sideKey: true } },
  // Per-viewer solicitor notes on this node (info only). Fetched for every side;
  // only the viewer-side rows reach the wire (as `solicitors`), filtered in getChainV2.
  nodeSolicitors: { select: { side: true, sideKey: true, firmId: true, contactId: true, firmName: true, handlerName: true, handlerPhone: true, handlerEmail: true } },
  // Own-side chase-log entries (b1ey9l), newest first. Same trust tier as intel;
  // gated per viewer in getChainV2 (nulled to [] for another agency).
  entries: {
    orderBy: { createdAt: "desc" as const },
    select: { id: true, body: true, authorName: true, authorId: true, authorSideKey: true, authorAgencyId: true, authorBusinessId: true, createdAt: true },
  },
  transaction: {
    select: {
      id: true,
      propertyAddress: true,
      status: true,
      agencyId: true,
      // Ownership facts for the intel edit-permission check — stripped from the
      // wire in getChainV2 (never exposed to the client).
      assignedUserId: true,
      agentUserId: true,
      progressionBusinessId: true,
      isDemo: true,
      progressionBusiness: { select: { isTsp: true } },
      purchasePrice: true,
      photoStoragePath: true,
      createdAt: true,
      purchaseType: true,
      // Buyer-position signal shared across the chain (chain-free / cash / FTB).
      // Derived to a short label in the map; the raw fields are not exposed.
      clientFirstTimeBuyer: true,
      tenure: true,
      isShareOfFreehold: true,
      overridePredictedDate: true,
      // Own file's real solicitors — the prefill SOURCE for the two adjacent
      // nodes. Only ever read for the viewer's OWN link in getChainV2; never put
      // on the wire for any link (another agency's solicitors stay private).
      vendorSolicitorFirm: { select: { id: true, name: true } },
      vendorSolicitorContact: { select: { id: true, name: true, phone: true, email: true, secondaryEmail: true } },
      purchaserSolicitorFirm: { select: { id: true, name: true } },
      purchaserSolicitorContact: { select: { id: true, name: true, phone: true, email: true, secondaryEmail: true } },
      // Active buyer round — used to round-scope the chain progress % so a
      // relisted file doesn't count the previous buyer's steps (audit DATA-005).
      activeBuyerRoundId: true,
      milestoneCompletions: {
        select: {
          state: true,
          eventDate: true,
          completedAt: true,
          reconciledAtClaim: true,
          buyerRoundId: true,
          milestoneDefinition: { select: { code: true, weight: true } },
        },
      },
    },
  },
  claimedBy: {
    select: { id: true, name: true, firmName: true },
  },
  createdBy: {
    // agencyId scopes an unclaimed placeholder's intel to the agency that added
    // it (lib/chain/intel.ts). Stripped from the wire in getChainV2.
    select: { id: true, name: true, agencyId: true },
  },
} as const;

// Pooled weighted progress matching calculateProgress() in lib/services/fees.ts.
// Single ratio across applicable (non-NR) milestones on both sides.
type CompletionForChain = {
  state: string;
  eventDate: Date | null;
  completedAt: Date | null;
  reconciledAtClaim: boolean;
  // Round stamp (audit DATA-005). Vendor file-level rows are null and shared
  // across rounds; purchaser rows carry their buyer round. A relisted file keeps
  // the previous (dead) buyer's completed rows on disk, so the progress math must
  // drop any purchaser row that belongs to a round other than the active one —
  // otherwise other agencies, the solicitor portal and the public claim page see
  // the old buyer's inflated % while the owner correctly sees the reset figure.
  buyerRoundId: string | null;
  milestoneDefinition: { code: string; weight: { toNumber(): number } | number } | null;
};

function weightOf(c: CompletionForChain): number {
  if (!c.milestoneDefinition) return 0;
  const w = c.milestoneDefinition.weight;
  return typeof w === "number" ? w : w.toNumber();
}

// activeRoundId is the file's current buyer round. Vendor rows (null round) always
// count; purchaser rows count only when they belong to that round. Null when the
// file has no active round (degrades to vendor-only). See DATA-005.
function computeWeightedProgress(completions: CompletionForChain[], activeRoundId: string | null): number | null {
  if (!completions || completions.length === 0) return null;
  let applicableWeight = 0;
  let completedWeight = 0;
  let sawInRound = false;
  for (const c of completions) {
    // Skip a purchaser row from a previous/other buyer round.
    if (c.buyerRoundId !== null && c.buyerRoundId !== activeRoundId) continue;
    sawInRound = true;
    if (c.state === "not_required") continue;
    applicableWeight += weightOf(c);
    if (c.state === "complete") completedWeight += weightOf(c);
  }
  if (!sawInRound) return null; // no rows for this round — unknown, not "done"
  if (applicableWeight === 0) return 100; // every applicable step is not-required
  return Math.round((completedWeight / applicableWeight) * 100);
}

// Weighted progress (0-100) for one file, reusing the pooled chain math above.
// Used by the public claim share-link page to show "how far our sale is" without
// pulling the whole (permission-scoped) chain via getChainV2. Null when the file
// has no applicable milestones yet.
export async function getFileProgressPercent(transactionId: string): Promise<number | null> {
  // Round-scope to the current buyer so a relisted file shows the reset % here
  // too (public claim page), not the previous buyer's inflated figure (DATA-005).
  const txn = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { activeBuyerRoundId: true },
  });
  const completions = await prisma.milestoneCompletion.findMany({
    where: { transactionId },
    select: {
      state: true,
      eventDate: true,
      completedAt: true,
      reconciledAtClaim: true,
      buyerRoundId: true,
      milestoneDefinition: { select: { code: true, weight: true } },
    },
  });
  return computeWeightedProgress(completions, txn?.activeBuyerRoundId ?? null);
}

// Phase-aware predicted exchange date for a chain link, matching the same
// model used on the file detail page (calculatePhaseAwarePrediction). Returns
// null when no completions are available. isEarlyEstimate true means the file
// is in Phase A (onboarding) and the prediction is just the 12-week floor —
// callers should render "too early" copy rather than the band.
function computeChainLinkPrediction(
  completions: CompletionForChain[],
  txn: {
    createdAt: Date;
    purchaseType: string | null;
    tenure: string | null;
    isShareOfFreehold: boolean;
    overridePredictedDate: Date | null;
  },
): { predictedExchangeDate: Date | null; isEarlyEstimate: boolean } {
  if (!completions) return { predictedExchangeDate: null, isEarlyEstimate: false };

  const completedMilestoneCodes = completions
    .filter((c) => c.state === "complete" && c.milestoneDefinition)
    .map((c) => c.milestoneDefinition!.code);

  const effectiveStartDate = computeEffectiveStartDate(
    txn.createdAt,
    completions.map((c) => ({ eventDate: c.eventDate, reconciledAtClaim: c.reconciledAtClaim })),
  );

  const phaseAware: PhaseAwareInput = {
    completedMilestoneCodes,
    purchaseType: txn.purchaseType as PhaseAwareInput["purchaseType"],
    tenure: txn.tenure as PhaseAwareInput["tenure"],
    isShareOfFreehold: txn.isShareOfFreehold,
    effectiveStartDate,
  };

  const predictedExchangeDate = calculatePhaseAwarePrediction(
    phaseAware,
    txn.createdAt,
    txn.overridePredictedDate ?? null,
  );

  const isEarlyEstimate =
    !txn.overridePredictedDate &&
    detectPhase(new Set(completedMilestoneCodes)).fileLevelPhase === "onboarding";

  return { predictedExchangeDate, isEarlyEstimate };
}

// Among the milestones currently in state "available" on a transaction,
// identify the one that has been waiting the longest — i.e. the practical
// "hold-up". Uses the same becameAvailableAt proxy as milestone-staleness:
// latest completedAt across the milestone's direct prerequisites. Returns
// the milestone code (e.g. "PM8"), or null when:
//   - no completions are in state "available"
//   - none of the available milestones have all prereqs known + complete
//     (e.g. early-estimate phase where prereqs haven't been seeded)
// Only ever called for the viewer's own link, gated by claimedByUserId.
function computeStuckMilestoneCode(completions: CompletionForChain[]): string | null {
  if (!completions || completions.length === 0) return null;

  // Build a map of completed milestone codes → completedAt for prereq lookup.
  const completedByCode = new Map<string, Date>();
  for (const c of completions) {
    if (c.state === "complete" && c.completedAt && c.milestoneDefinition) {
      completedByCode.set(c.milestoneDefinition.code, c.completedAt);
    }
  }

  let stuckCode: string | null = null;
  let stuckSince: number = Number.POSITIVE_INFINITY;

  for (const c of completions) {
    if (c.state !== "available" || !c.milestoneDefinition) continue;
    const code = c.milestoneDefinition.code;
    const prereqs = DIRECT_PREREQUISITES[code];
    if (!prereqs || prereqs.length === 0) continue; // can't compute proxy

    let latest: number | null = null;
    let allKnown = true;
    for (const p of prereqs) {
      const pAt = completedByCode.get(p);
      if (!pAt) { allKnown = false; break; }
      const t = pAt.getTime();
      if (latest === null || t > latest) latest = t;
    }
    if (!allKnown || latest === null) continue;
    if (latest < stuckSince) {
      stuckSince = latest;
      stuckCode = code;
    }
  }

  return stuckCode;
}

// The one buyer-position signal shared across the chain (Decision 5, 2026-08-28):
// cash buyers and first-time buyers are the positions we can state with certainty
// and that genuinely help other agents judge chain strength. Everything else
// (mortgage / selling-to-buy) is left to the chain structure itself. Cash wins
// over FTB when both are true.
function computeBuyerPosition(
  purchaseType: string | null,
  firstTimeBuyer: boolean | null,
): string | null {
  if (purchaseType === "cash_buyer") return "Cash buyer";
  if (firstTimeBuyer === true) return "First-time buyer";
  return null;
}

export async function getChainV2(
  chainId: string,
  viewerUserId?: string,
  viewer?: IntelViewer,
  // Completeness side key. When the chain is opened from a specific file (the
  // drawer), pass that file's agency side key so the derived `complete` is read
  // for the SAME side the write (setChainCompleteAction) stamps — regardless of
  // the viewer's role. Falls back to the viewer's own-link side when absent.
  forSideKey?: string,
): Promise<ChainV2 | null> {
  // The viewer's private chase-log "side key" — their agency, else their business
  const chain = await prisma.propertyChain.findUnique({
    where: { id: chainId },
    select: {
      id: true,
      agencyId: true,
      name: true,
      createdByUserId: true,
      status: true,
      createdAt: true,
      // Per-side completeness marks (private). Fetched for every side so the
      // viewer's own can be picked in memory; only the viewer's derived boolean
      // is ever put on the wire (other sides' marks never leave the server).
      completions: { select: { sideKey: true, topConfirmedLinkId: true, confirmedAt: true } },
      links: {
        orderBy: { position: "asc" },
        select: LINK_V2_SELECT,
      },
    },
  });
  if (!chain) return null;

  // The viewer's TEAM-side key for the private chase log: the owning agency of
  // THEIR OWN file in this chain. Everyone on that file (the owning agency's staff
  // + its progressor — TSP or an external business) resolves to the same key, so
  // they share one notes log; a neighbour agency gets its own and stays separate.
  // Falls back to the viewer's identity key if they have no claimed file here.
  // (#chain-checkins, shared-on-outsourced)
  let viewerSideKey: string | null = null;
  // Every link the viewer OWNS under their scope — not just one. A viewer can
  // hold more than one file in a chain: TSP progressing two, an agency self-
  // progressing two, an external business with two for one agency, or a mix
  // (an in-house file + an outsourced file in the same chain). Each of our files
  // prefills its own neighbours, so we collect them all. (critique #287)
  let ownLinks: (typeof chain.links)[number][] = [];
  if (viewer) {
    const viewerOwns = (l: (typeof chain.links)[number]) => {
      const tx = l.transaction;
      if (!tx) return false;
      // Superadmin (platform) sees every file; for the prefill it behaves like
      // admin (all) — our non-external-business book. Without listing "platform"
      // here it fell through to the agency branch below and, with a null agencyId,
      // matched nothing, so superadmins got NO prefill at all (the #287 bug —
      // regular agency / progressor / admin views already worked).
      if (viewer.scope.kind === "all" || viewer.scope.kind === "platform") return tx.progressionBusinessId == null;
      if (viewer.scope.kind === "assigned") return canReadTransaction(viewer.scope, tx);
      if (viewer.scope.kind === "business") return tx.progressionBusinessId === viewer.scope.businessId;
      return !!viewer.agencyId && tx.agencyId === viewer.agencyId; // agency staff
    };
    ownLinks = chain.links.filter(viewerOwns);
    // Primary own file drives the chase-log side key (unchanged single-file behaviour).
    const primary = ownLinks[0] ?? null;
    viewerSideKey = primary?.transaction?.agencyId ? agencySideKey(primary.transaction.agencyId) : noteSideKey(viewer);
  }
  const ownLinkIds = new Set(ownLinks.map((l) => l.id));

  // Prefill each neighbour's shared side from the adjacent OWNED file's real
  // solicitors (an info-only, editable default — not stored until edited). For
  // each of our files: the node ABOVE (our seller's onward purchase, lower
  // position per positions.ts) takes our vendor solicitor as ITS buyer; the node
  // BELOW (our buyer's related sale, higher position) takes our purchaser
  // solicitor as ITS seller. A neighbour we also own is skipped — we hold the
  // real thing there, so it's never a prefill target.
  const mkNote = (
    firm: { id: string; name: string } | null | undefined,
    contact: { id: string; name: string; phone: string | null; email: string | null } | null | undefined,
  ): ChainNodeSolicitorNote | null =>
    firm?.name ? { firmId: firm.id, contactId: contact?.id ?? null, firm: firm.name, handler: contact?.name ?? null, phone: contact?.phone ?? null, email: contact?.email ?? null, prefilled: true } : null;
  const solPrefill = new Map<string, { buyer?: ChainNodeSolicitorNote; seller?: ChainNodeSolicitorNote }>();
  for (const own of ownLinks) {
    const otx = own.transaction;
    const vendorNote = mkNote(otx?.vendorSolicitorFirm, otx?.vendorSolicitorContact);
    const purchaserNote = mkNote(otx?.purchaserSolicitorFirm, otx?.purchaserSolicitorContact);
    const sameBranch = (x: (typeof chain.links)[number]) => (x.branchKey ?? "") === (own.branchKey ?? "");
    const above = chain.links.find((x) => sameBranch(x) && x.position === own.position - 1);
    const below = chain.links.find((x) => sameBranch(x) && x.position === own.position + 1);
    if (above && !ownLinkIds.has(above.id) && vendorNote) solPrefill.set(above.id, { ...(solPrefill.get(above.id) ?? {}), buyer: vendorNote });
    if (below && !ownLinkIds.has(below.id) && purchaserNote) solPrefill.set(below.id, { ...(solPrefill.get(below.id) ?? {}), seller: purchaserNote });
  }

  // Who-to-chase prefill for ADJACENT PLACEHOLDERS, same own-side-only pattern as
  // the solicitor prefill above (founder-confirmed 2026-12-04). A placeholder is a
  // party with no file yet, so we lend it the real client from OUR neighbouring
  // file: the node ABOVE us is our seller's onward purchase → its party is our
  // VENDOR; the node BELOW is our buyer's related sale → its party is our
  // PURCHASER. Built only from `ownLinks` (our own files) reading our own clients,
  // and recomputed per viewer, so no other agency's client contact is ever
  // exposed — the multi-tenant gate is structural, not a filter.
  type PrefillContact = { name: string | null; phone: string | null; email: string | null };
  const contactPrefill = new Map<string, PrefillContact[]>();
  const prefillTxIds = ownLinks.map((l) => l.transaction?.id).filter((x): x is string => !!x);
  if (prefillTxIds.length > 0) {
    const clientRows = await prisma.contact
      .findMany({
        where: { propertyTransactionId: { in: prefillTxIds }, roleType: { in: ["vendor", "purchaser"] } },
        select: { propertyTransactionId: true, name: true, phone: true, email: true, roleType: true, buyerRoundId: true },
        // Principals first (the real clients), then helpers/representatives, so the
        // first two we keep are the clients when present but a helper fills a spot.
        orderBy: [{ isPrincipal: "desc" }, { createdAt: "asc" }],
      })
      .catch(() => []);
    // Active buyer round per prefill file, so a relisted neighbour contributes its
    // CURRENT buyer — never the superseded (fallen-through) previous-round buyer.
    const activeRoundByTx = new Map(
      (await prisma.propertyTransaction
        .findMany({ where: { id: { in: prefillTxIds } }, select: { id: true, activeBuyerRoundId: true } })
        .catch(() => []))
        .map((t) => [t.id, t.activeBuyerRoundId] as const),
    );
    // Up to the first two people per side, so a joint pair both come through.
    const clientByTx = new Map<string, { vendor: PrefillContact[]; purchaser: PrefillContact[] }>();
    for (const c of clientRows) {
      // Dead-round guard: skip a previous-round buyer so a neighbouring chain link
      // is never prefilled with the fallen-through buyer's name/phone/email.
      if (c.roleType === "purchaser" && !isActiveRoundContact({ roleType: "purchaser", buyerRoundId: c.buyerRoundId }, activeRoundByTx.get(c.propertyTransactionId) ?? null)) continue;
      const slot = clientByTx.get(c.propertyTransactionId) ?? { vendor: [], purchaser: [] };
      const pc: PrefillContact = { name: c.name?.trim() || null, phone: c.phone?.trim() || null, email: c.email?.trim() || null };
      if (c.roleType === "vendor" && slot.vendor.length < 2) slot.vendor.push(pc);
      if (c.roleType === "purchaser" && slot.purchaser.length < 2) slot.purchaser.push(pc);
      clientByTx.set(c.propertyTransactionId, slot);
    }
    const isPlaceholderLink = (x: (typeof chain.links)[number] | undefined): boolean =>
      !!x && x.transactionId === null && !((x.stubPropertyAddress ?? "").trim());
    for (const own of ownLinks) {
      const otx = own.transaction;
      if (!otx?.id) continue;
      const client = clientByTx.get(otx.id);
      if (!client) continue;
      const sameBranch = (x: (typeof chain.links)[number]) => (x.branchKey ?? "") === (own.branchKey ?? "");
      const above = chain.links.find((x) => sameBranch(x) && x.position === own.position - 1);
      const below = chain.links.find((x) => sameBranch(x) && x.position === own.position + 1);
      if (isPlaceholderLink(above) && client.vendor.length) contactPrefill.set(above!.id, client.vendor);
      if (isPlaceholderLink(below) && client.purchaser.length) contactPrefill.set(below!.id, client.purchaser);
    }
  }

  // Closed-loop chain arc (2026-06-05): detect "this chain used to be
  // bigger" by looking for ChainLink rows stamped with detachedFromChainId
  // = our id. If found, build the detachedSegment summary so the drawer
  // can render a banner. Direction is inferred from positions: orphan
  // positions outside the surviving range mean above/below accordingly.
  const detached = await prisma.chainLink.findMany({
    where: { detachedFromChainId: chain.id },
    select: { position: true, detachedAt: true },
    orderBy: { detachedAt: "desc" },
  });
  let detachedSegment: ChainV2["detachedSegment"] = null;
  if (detached.length > 0) {
    const survivorPositions = chain.links.map((l) => l.position);
    const minSurvivor = survivorPositions.length > 0 ? Math.min(...survivorPositions) : null;
    const maxSurvivor = survivorPositions.length > 0 ? Math.max(...survivorPositions) : null;
    const orphanPositions = detached.map((d) => d.position);
    const orphanMax = Math.max(...orphanPositions);
    const orphanMin = Math.min(...orphanPositions);
    let direction: "UPWARD" | "DOWNWARD" | null = null;
    if (maxSurvivor !== null && minSurvivor !== null) {
      if (orphanMax < minSurvivor) direction = "DOWNWARD"; // orphans were below
      else if (orphanMin > maxSurvivor) direction = "UPWARD"; // orphans were above
    }
    detachedSegment = {
      count: detached.length,
      splitAt: detached[0].detachedAt ?? null,
      direction,
    };
  }

  // Batch-sign every claimed link's property photo in a single round trip so
  // the wide drawer can render real thumbnails (own file + others' claimed
  // links). Unsigned/absent paths simply fall back to the house illustration.
  const { getSignedUrlMap, getAvatarPublicUrl } = await import("@/lib/supabase-storage");
  const photoMap = await getSignedUrlMap(
    chain.links.flatMap((l) => [l.transaction?.photoStoragePath, l.stubPhotoStoragePath]),
    3600,
  ).catch(() => new Map<string, string>());

  // Resolve chase-log entry authors' avatars (their User.image) in one query so
  // each entry can show the author's photo (branded fallback when none). authorId
  // is a standalone id (no FK), so we look them up explicitly.
  const authorIds = [...new Set(chain.links.flatMap((l) => l.entries.map((e) => e.authorId).filter((x): x is string => !!x)))];
  const authorImageById = new Map<string, string | null>();
  if (authorIds.length > 0) {
    const authors = await prisma.user.findMany({ where: { id: { in: authorIds } }, select: { id: true, image: true } }).catch(() => []);
    for (const a of authors) authorImageById.set(a.id, a.image ? getAvatarPublicUrl(a.image) : null);
  }

  // Combined chain value computed from the RAW rows (before individual prices
  // are stripped below). pricedCount powers the "across N priced sales" line.
  const pricedCount = chain.links.filter((l) => l.transaction?.purchasePrice != null).length;
  const valuePence = pricedCount
    ? chain.links.reduce((sum, l) => sum + (l.transaction?.purchasePrice ?? 0), 0)
    : null;

  // Onward summary for the viewer's OWN sale node(s) only — a compact, own-side
  // pointer to the already-built onward tracker (lib/services/onward.ts). Hidden
  // once superseded (the agent above claimed) or abandoned. Fetched only for own
  // files, so usually a single extra read.
  // Own-side = the whole owning agency (+ internal staff), the SAME rule the node
  // intel uses (canViewNodeIntel). So a director / assigned neg / colleague sees
  // their agency's onward; another agency never does (a claimed node requires
  // txAgencyId === viewer.agencyId). Legacy callers without viewer context fall
  // back to the per-claimer check. Deliberately NOT createdByUserId — the
  // originator of a now-claimed stub must not get the neighbour's onward.
  const ownTxIds = (viewer || viewerUserId)
    ? chain.links
        .filter((l) => {
          if (l.transactionId == null) return false;
          if (viewer) {
            return canViewNodeIntel(viewer, {
              transactionId: l.transactionId,
              linkCreatedByUserId: l.createdByUserId,
              linkCreatedByAgencyId: l.createdBy?.agencyId ?? null,
              txAgencyId: l.transaction?.agencyId ?? null,
              txAssignedUserId: l.transaction?.assignedUserId ?? null,
              txAgentUserId: l.transaction?.agentUserId ?? null,
              txProgressionBusinessId: l.transaction?.progressionBusinessId ?? null,
              txIsDemo: l.transaction?.isDemo,
              txIsTsp: l.transaction?.progressionBusiness?.isTsp,
            });
          }
          return l.claimedByUserId === viewerUserId;
        })
        .map((l) => l.transactionId as string)
    : [];
  const onwardByTx = new Map<string, ChainSideSummary>();
  const relatedByTx = new Map<string, ChainSideSummary>();
  if (ownTxIds.length) {
    const { getOnwardTrackerView, getOnwardSignalForFile, getRelatedSaleSignalForFile } = await import("@/lib/services/onward");
    await Promise.all(
      ownTxIds.map(async (txId) => {
        // Onward purchase (the seller buying on) and related sale (the buyer also
        // selling) are the two chain-side trackers a file can have; summarise both.
        const [onwardSig, onwardView, relatedSig, relatedView] = await Promise.all([
          getOnwardSignalForFile(txId).catch(() => ({ buyingOnward: false, onwardAddress: null })),
          getOnwardTrackerView(txId).catch(() => null),
          getRelatedSaleSignalForFile(txId).catch(() => ({ selling: false, relatedAddress: null })),
          getOnwardTrackerView(txId, "related_sale").catch(() => null),
        ]);
        if (onwardSig.buyingOnward && !(onwardView && (onwardView.status === "superseded" || onwardView.status === "abandoned" || onwardView.neighbourClaimedByOther))) {
          onwardByTx.set(txId, {
            address: onwardSig.onwardAddress,
            status: onwardView?.status ?? null,
            typeFactsSet: onwardView?.typeFactsSet ?? false,
            completeCount: onwardView?.completeCount ?? 0,
            applicableCount: onwardView?.applicableCount ?? 0,
          });
        }
        if (relatedSig.selling && !(relatedView && (relatedView.status === "superseded" || relatedView.status === "abandoned" || relatedView.neighbourClaimedByOther))) {
          relatedByTx.set(txId, {
            address: relatedSig.relatedAddress,
            status: relatedView?.status ?? null,
            typeFactsSet: relatedView?.typeFactsSet ?? false,
            completeCount: relatedView?.completeCount ?? 0,
            applicableCount: relatedView?.applicableCount ?? 0,
          });
        }
      }),
    );
  }

  // Chain-level edit context: does the viewer progress a claimed sale anywhere in
  // THIS chain? If so, an outsourced progression business may manage the chain's
  // placeholder rows even where another party added them (critique #300). Computed
  // once here so the per-link canEditStub flag matches the server guard
  // (loadChainEditContext in stub-permissions.ts). Only "business" viewers use it;
  // everyone else is decided by node-level facts, so the helper short-circuits.
  const chainEditCtx = viewer
    ? {
        viewerProgressesChain: viewerProgressesChainFromTxs(
          viewer,
          chain.links
            .map((l) => l.transaction)
            .filter((t): t is NonNullable<typeof t> => t != null),
        ),
      }
    : undefined;

  // Attach progressPercent + predictedExchangeDate + isEarlyEstimate per link.
  // Strip the raw completions array AND the prediction inputs (createdAt /
  // purchaseType / tenure / isShareOfFreehold / overridePredictedDate) from the
  // returned shape — only the derived fields are exposed publicly. The link's
  // transaction shape on the wire is { id, propertyAddress, status, agencyId,
  // purchasePrice, photoUrl } for consumers (LinkCard, ChainDrawer, etc.).
  // Chain completeness (internal, PER VIEWER-SIDE). Derived, so it self-corrects:
  // the top is the top-most link on the MAIN SPINE (branchKey ""), i.e. the
  // lowest position. We read only THIS viewer's side mark (viewerSideKey above) —
  // never another side's — and complete only when that side's confirmed-top link
  // IS still the top link and nothing in the chain has withdrawn. Adding a sale
  // above (new top) or a fall-through flips this side back to Not complete with
  // no extra writes. completions is stripped from the wire (other sides' marks
  // stay server-side); only this viewer's `complete` + `topConfirmedAt` ship.
  const { completions, ...chainRest } = chain;
  const spineLinks = chain.links.filter((l) => l.branchKey === "");
  const topSpineLinkId = spineLinks.length
    ? spineLinks.reduce((top, l) => (l.position < top.position ? l : top)).id
    : null;
  const anyWithdrawn = chain.links.some((l) => l.transaction?.status === "withdrawn");
  const sideForComplete = forSideKey ?? viewerSideKey;
  const myCompletion = sideForComplete ? completions.find((c) => c.sideKey === sideForComplete) ?? null : null;
  const complete = !!myCompletion && myCompletion.topConfirmedLinkId === topSpineLinkId && !anyWithdrawn;

  // Resolve each OWN link's solicitors against the sale agency's own variation
  // once up front (the sync .map below can't await). Keyed by link id.
  const ownSolByLink = new Map<string, { seller: Awaited<ReturnType<typeof resolveSolicitorContactForAgency>>; buyer: Awaited<ReturnType<typeof resolveSolicitorContactForAgency>> }>();
  await Promise.all(
    chain.links.filter((l) => ownLinkIds.has(l.id)).map(async (l) => {
      const t = l.transaction;
      const [seller, buyer] = await Promise.all([
        resolveSolicitorContactForAgency(t?.vendorSolicitorContact, t?.agencyId),
        resolveSolicitorContactForAgency(t?.purchaserSolicitorContact, t?.agencyId),
      ]);
      ownSolByLink.set(l.id, { seller, buyer });
    }),
  );

  return {
    ...chainRest,
    complete,
    topConfirmedAt: myCompletion?.confirmedAt ?? null,
    detachedSegment,
    valuePence,
    pricedCount,
    links: chain.links.map((l) => {
      // Pull the raw intel fields + the raw transaction off the link so neither
      // leaks via the `...linkRest` spread below. Intel is re-added gated per
      // viewer; the transaction is rebuilt as an explicit public allowlist so
      // ownership fields (assignedUserId / agentUserId) never reach the wire.
      const {
        breakChainStance,
        breakChainConditions,
        expectedTimescale,
        chainNotes,
        nodeTags,
        lastChainCheckAt,
        entries: rawEntries,
        stepMarks: rawStepMarks,
        nodeSolicitors: rawSolicitors,
        stubPhotoStoragePath,
        shareToken,
        // Private stub fields (contact + notes) — pulled off here so they never
        // ride the default wire shape; re-added below only for a viewer allowed
        // to see them. Without this they leak to every agency in a shared chain
        // (the notes field is shown to its author as "Only you can see this").
        stubAgentEmail,
        stubAgentName,
        stubAgentPhone,
        stubNotes,
        stubSearchStatus,
        stubSearchBrief,
        transaction: rawTx,
        createdBy: rawCreatedBy,
        ...linkRest
      } = l;
      // Signed URL for the internal stub photo on an unclaimed link. The raw path
      // is stripped here (never reaches the wire); only the signed URL ships.
      const stubPhotoUrl = stubPhotoStoragePath ? photoMap.get(stubPhotoStoragePath) ?? null : null;
      // Rebuild createdBy as {id, name} — the raw row also carries agencyId (for
      // the intel gate below), which must not reach the wire.
      const createdBy = rawCreatedBy ? { id: rawCreatedBy.id, name: rawCreatedBy.name } : null;

      // Intel trust boundary (own-side only) — see lib/chain/intel.ts.
      const ownership: ChainNodeOwnership = {
        transactionId: l.transactionId,
        linkCreatedByUserId: l.createdByUserId,
        linkCreatedByAgencyId: rawCreatedBy?.agencyId ?? null,
        txAgencyId: rawTx?.agencyId ?? null,
        txAssignedUserId: rawTx?.assignedUserId ?? null,
        txAgentUserId: rawTx?.agentUserId ?? null,
        txProgressionBusinessId: rawTx?.progressionBusinessId ?? null,
        txIsDemo: rawTx?.isDemo,
        txIsTsp: rawTx?.progressionBusiness?.isTsp,
      };
      const canEditIntel = viewer ? canEditNodeIntel(viewer, ownership, chainEditCtx) : false;
      // Stub details are editable only on an UNCLAIMED link, by the same owner
      // set as intel. A claimed link is a real file — its details live there, not
      // on the stub. This is what lets the internal team edit an agent-added stub.
      const canEditStub = l.transactionId === null && canEditIntel;
      // Share-link flag — only for editors of an unclaimed stub, and only the
      // boolean (the token never reaches the wire, stripped via the destructure above).
      const hasShareLink = canEditStub && !!shareToken;
      const intelVisible = viewer ? canViewNodeIntel(viewer, ownership) : false;
      const intel: ChainNodeIntel | null = intelVisible
        ? {
            breakChainStance: breakChainStance ?? null,
            breakChainConditions: breakChainConditions ?? null,
            expectedTimescale: expectedTimescale ?? null,
            chainNotes: chainNotes ?? null,
            lastChainCheckAt: lastChainCheckAt ?? null,
          }
        : null;
      // Chase-log entries are PRIVATE to the side that wrote them: a tagged entry
      // shows only to its own side (your notes to you, theirs to them — even on a
      // shared node); a legacy untagged entry falls back to the own-side gate.
      const entries: ChainLinkEntryView[] = (rawEntries ?? [])
        .filter((e) => {
          // Prefer the canonical side key; fall back to the raw tags, then to the
          // own-side gate for any truly-untagged legacy row.
          const key = e.authorSideKey ?? e.authorAgencyId ?? e.authorBusinessId ?? null;
          return key != null ? key === viewerSideKey : intelVisible;
        })
        .map((e) => ({ id: e.id, body: e.body, authorId: e.authorId ?? null, authorName: e.authorName, authorImage: e.authorId ? authorImageById.get(e.authorId) ?? null : null, createdAt: e.createdAt }));
      // The viewer's own confirmed check-in steps for this link — only their side
      // key, same rule as the check-ins tab (never another side's marks on the wire).
      const steps: string[] = viewerSideKey
        ? (rawStepMarks ?? []).filter((m) => m.sideKey === viewerSideKey).map((m) => m.stepKey)
        : [];
      // Solicitor notes: the viewer's saved rows for this side win; else the
      // adjacent-node prefill from our own file. Shown on NEIGHBOUR cards only —
      // null on the viewer's own node (we already hold the real thing there).
      const savedSol = viewerSideKey ? (rawSolicitors ?? []).filter((s) => s.sideKey === viewerSideKey) : [];
      const toSolNote = (s: (typeof savedSol)[number]): ChainNodeSolicitorNote => ({ firmId: s.firmId ?? null, contactId: s.contactId ?? null, firm: s.firmName, handler: s.handlerName ?? null, phone: s.handlerPhone ?? null, email: s.handlerEmail ?? null, prefilled: false });
      const pf = solPrefill.get(l.id);
      const isOwnLink = ownLinkIds.has(l.id);
      const effOwn = ownSolByLink.get(l.id);
      // Our OWN node now shows our REAL file solicitors (critique #296) — vendor =
      // seller, purchaser = buyer — so the card isn't blank next to the neighbours.
      // prefilled:false marks them as the live record, not a suggestion; they edit
      // in place and write the real transaction columns (one source of truth with
      // the overview card). Neighbour cards keep the saved-note / adjacent-prefill
      // behaviour. No viewer context → everything stays private (null).
      const ownNote = (
        firm: { id: string; name: string } | null | undefined,
        contact: { id: string; name: string; phone: string | null; email: string | null } | null | undefined,
      ): ChainNodeSolicitorNote | null => {
        const n = mkNote(firm, contact);
        return n ? { ...n, prefilled: false } : null;
      };
      const solicitors: ChainNodeSolicitors = !viewer
        ? { buyer: null, seller: null }
        : isOwnLink
          ? {
              buyer: ownNote(rawTx?.purchaserSolicitorFirm, effOwn?.buyer ? { id: effOwn.buyer.id, name: effOwn.buyer.name, phone: effOwn.buyer.phone, email: effOwn.buyer.email } : rawTx?.purchaserSolicitorContact),
              seller: ownNote(rawTx?.vendorSolicitorFirm, effOwn?.seller ? { id: effOwn.seller.id, name: effOwn.seller.name, phone: effOwn.seller.phone, email: effOwn.seller.email } : rawTx?.vendorSolicitorContact),
            }
          : {
              buyer: (() => { const r = savedSol.find((s) => s.side === "buyer"); return r ? toSolNote(r) : (pf?.buyer ?? null); })(),
              seller: (() => { const r = savedSol.find((s) => s.side === "seller"); return r ? toSolNote(r) : (pf?.seller ?? null); })(),
            };
      // Private stub contact + notes: same trust tier as intel (owning agency +
      // internal staff only). Re-added to the wire only when visible; null for
      // every other agency. Nulling has no visible status effect — an uninvited
      // stub reads "Unclaimed" whether or not the email is present.
      // Visible to anyone who can view the node's intel OR who may edit the stub —
      // you cannot edit an email you can't see, and the edit form pre-fills from
      // here; stripping it for an editor (e.g. an outsourced progressor who can edit
      // but isn't in the stricter view-intel set) made "Save" wipe the real email.
      const stubPrivate = (intelVisible || canEditStub)
        ? { stubAgentEmail, stubAgentName, stubAgentPhone, stubNotes, stubSearchStatus, stubSearchBrief }
        : { stubAgentEmail: null, stubAgentName: null, stubAgentPhone: null, stubNotes: null, stubSearchStatus: null, stubSearchBrief: null };
      // Own-side gate for price / onward / stuck-step: the SAME rule as intel, so
      // the whole owning agency (creator, assigned neg, director) + internal staff
      // see them; another agency never does. Legacy callers without viewer context
      // fall back to the per-claimer check.
      const canSeeOwn = viewer ? intelVisible : (viewerUserId != null && l.claimedByUserId === viewerUserId);

      if (!rawTx) {
        return {
          ...linkRest,
          ...stubPrivate,
          createdBy,
          photoUrl: stubPhotoUrl,
          transaction: null,
          // A stub has no file, so it's never "yours" — ownLinkIds only holds
          // claimed links the viewer owns under their scope (always false here).
          isOwnFile: ownLinkIds.has(l.id),
          progressPercent: null,
          predictedExchangeDate: null,
          isEarlyEstimate: false,
          stuckMilestoneLabel: null,
          intel,
          entries,
          steps,
          solicitors,
          // Own-side node tags on an unclaimed/placeholder stub (same visibility
          // gate as the intel). Was previously dropped here, so a tag saved on a
          // stub persisted but never came back — surfaced + survives a later claim
          // (the tags live on the ChainLink, which the claim flow keeps).
          nodeTags: (intelVisible || canEditIntel) ? nodeTags : [],
          // Who-to-chase prefill from our own adjacent file's client (own-side only;
          // contactPrefill is built solely from the viewer's own links above).
          prefillContact: (intelVisible || canEditStub) ? (contactPrefill.get(l.id) ?? null) : null,
          canEditIntel,
          canEditStub,
          hasShareLink,
          onwardSummary: null,
          relatedSummary: null,
        };
      }
      const {
        milestoneCompletions,
        createdAt,
        purchaseType,
        tenure,
        isShareOfFreehold,
        overridePredictedDate,
        photoStoragePath,
        activeBuyerRoundId,
        // Own-file solicitor source — used only for the prefill map above; pulled
        // off here so another agency's solicitors never reach the wire.
        vendorSolicitorFirm: _vsf,
        vendorSolicitorContact: _vsc,
        purchaserSolicitorFirm: _psf,
        purchaserSolicitorContact: _psc,
        ...txnPublic
      } = rawTx;
      const photoUrl = photoStoragePath ? photoMap.get(photoStoragePath) ?? null : null;
      const prediction = computeChainLinkPrediction(milestoneCompletions, {
        createdAt,
        purchaseType,
        tenure,
        isShareOfFreehold,
        overridePredictedDate,
      });
      // Privacy: stuck-milestone detail is the owning side's private operational
      // state. Surfaced to the owning agency + internal staff (canSeeOwn), never
      // another agency.
      const stuckCode = canSeeOwn ? computeStuckMilestoneCode(milestoneCompletions) : null;
      const stuckMilestoneLabel = stuckCode ? getMilestoneShortLabel(stuckCode) : null;
      // Price privacy: shown to the owning agency + internal staff only (canSeeOwn),
      // stripped to null for every other agency. NOT createdByUserId — the
      // originator of a stub does not own the neighbour's file once another agency
      // claims it, and must not see that agency's price (cross-agency leak fixed
      // 2026-08-28: the claim flow never resets createdByUserId). The shared figure
      // is the valuePence aggregate above.
      return {
        ...linkRest,
        ...stubPrivate,
        // "Yours" — the link's file is in the viewer's access scope (critique #300):
        // their agency's file (self-managed OR outsourced), assigned to them, or run
        // by their business. Covers two of your own sales in the same chain, not
        // just the file you opened the chain from. ownLinkIds is the same scope set
        // the #287 solicitor prefill uses.
        isOwnFile: ownLinkIds.has(l.id),
        // Link-level photo: the claimed transaction's signed photo (falls back to
        // the stub photo if somehow set). Mirrors transaction.photoUrl below so the
        // card can read one field regardless of claimed/unclaimed.
        photoUrl: photoUrl ?? stubPhotoUrl,
        // Explicit public allowlist — id, address, status, agencyId, price, photo,
        // buyer-position label. assignedUserId / agentUserId / clientFirstTimeBuyer
        // stay in txnPublic and are intentionally dropped (only the derived label ships).
        transaction: {
          id: txnPublic.id,
          propertyAddress: txnPublic.propertyAddress,
          status: txnPublic.status,
          agencyId: txnPublic.agencyId,
          purchasePrice: canSeeOwn ? txnPublic.purchasePrice : null,
          photoUrl,
          buyerPosition: computeBuyerPosition(purchaseType, txnPublic.clientFirstTimeBuyer),
        },
        createdBy,
        progressPercent: computeWeightedProgress(milestoneCompletions, activeBuyerRoundId),
        // Predicted exchange date is the owning side's private forecast of when
        // THEIR sale will exchange — not a shared-chain fact. Show it on their own
        // node only (canSeeOwn: owning agency + internal staff); strip it to null
        // for every other agency/business in the chain, so a neighbour's forecast
        // never reaches another participant (founder, 2026-10-09). Progress % stays
        // shared — that's the agreed chain sliver. The own file's forecast still
        // shows on its own overview/sidebar (a separate, non-chain source).
        predictedExchangeDate: canSeeOwn ? prediction.predictedExchangeDate : null,
        isEarlyEstimate: canSeeOwn ? prediction.isEarlyEstimate : false,
        stuckMilestoneLabel,
        nodeTags: (intelVisible || canEditIntel) ? nodeTags : [],
        intel,
        entries,
        steps,
        solicitors,
        canEditIntel,
        canEditStub,
        hasShareLink,
        onwardSummary: l.transactionId ? onwardByTx.get(l.transactionId) ?? null : null,
        relatedSummary: l.transactionId ? relatedByTx.get(l.transactionId) ?? null : null,
      };
    }),
  };
}

// Gets the chain for a given transaction via the canonical chainLinkId field.
// viewerUserId is forwarded to getChainV2 so the stuckMilestoneLabel field is
// populated only on the viewer's own link (privacy boundary). Pass session
// user id from the API route.
export async function getChainForTransactionV2(
  transactionId: string,
  viewerUserId?: string,
  viewer?: IntelViewer,
): Promise<ChainV2 | null> {
  const txn = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      agencyId: true,
      chainLink: { select: { chainId: true } },
    },
  });
  if (!txn?.chainLink) return null;
  // Key completeness to the viewed file's own side (the same key the write
  // stamps), so the pill reads correctly for every viewer role — agency staff
  // and internal/superadmin alike. See getChainV2's forSideKey.
  return getChainV2(txn.chainLink.chainId, viewerUserId, viewer, agencySideKey(txn.agencyId));
}

// The full payload the Chain tab needs on first render: the chain, whether the
// viewer is gated out (notAParticipant), this viewer's pending cascade
// notifications, and per-link directional response state for badges. This is
// exactly what GET /api/chains returns for the v2 path — extracted so the Chain
// tab can render it SERVER-side on navigation (no client fetch + second
// skeleton, ij13f6) while the API route and ChainView's live refetch reuse the
// same logic. chain=null with notAParticipant=false means "no v2 chain" (the
// caller may fall back to a legacy chain).
export type ChainTabPayload = {
  chain: ChainV2 | null;
  notAParticipant: boolean;
  // Whether this viewer may work the chain (add / insert sales). The exact rule
  // the mutation route enforces (canManageChainLinks): internal staff, or an
  // agency member whose agency owns/created a link here. Computed once on the
  // server so the client's + buttons and the API agree (2026-11-17, option A).
  canManage: boolean;
  pendingNotifications: { id: string; type: string; direction: string; triggeringLinkId: string | null; createdAt: Date }[];
  directional: Record<string, { upward: string | null; downward: string | null }>;
};

export async function getChainTabPayload(transactionId: string, viewer: IntelViewer): Promise<ChainTabPayload> {
  const empty = { canManage: false, pendingNotifications: [] as ChainTabPayload["pendingNotifications"], directional: {} as ChainTabPayload["directional"] };
  const chain = await getChainForTransactionV2(transactionId, viewer.userId, viewer);
  if (!chain) return { chain: null, notAParticipant: false, ...empty };

  const allLinks = chain.links.map((l) => ({
    claimedByUserId: l.claimedByUserId,
    createdByUserId: l.createdByUserId,
    txAgencyId: l.transaction?.agencyId ?? null,
  }));
  if (!canViewChain(allLinks, viewer.userId, viewer.role, viewer.agencyId)) {
    return { chain: null, notAParticipant: true, ...empty };
  }

  // Can this viewer ADD to the chain? The createdBy agency isn't on the wire
  // chain, so read the two agency ids per link directly (same tiny indexed query
  // the mutation route runs) and apply the shared rule — no client re-derivation.
  const mgmtRows = await prisma.chainLink.findMany({
    where: { chainId: chain.id },
    select: { createdBy: { select: { agencyId: true } }, transaction: { select: { agencyId: true } } },
  });
  const canManage = canManageChainLinks(
    viewer.role,
    viewer.agencyId,
    mgmtRows.map((l) => ({ txAgencyId: l.transaction?.agencyId ?? null, createdByAgencyId: l.createdBy?.agencyId ?? null })),
  );

  const allNotifications = await prisma.chainNotificationQueue.findMany({
    where: { chainId: chain.id },
    select: {
      id: true, recipientLinkId: true, recipientUserId: true, type: true,
      direction: true, triggeringLinkId: true, response: true, respondedAt: true, createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const directional: ChainTabPayload["directional"] = {};
  for (const link of chain.links) {
    const upward = allNotifications.find((n) => n.recipientLinkId === link.id && n.direction === "UPWARD" && n.response);
    const downward = allNotifications.find((n) => n.recipientLinkId === link.id && n.direction === "DOWNWARD" && n.response);
    directional[link.id] = { upward: upward?.response ?? null, downward: downward?.response ?? null };
  }

  const pendingNotifications = allNotifications
    .filter((n) => n.recipientUserId === viewer.userId && !n.response)
    .map((n) => ({ id: n.id, type: n.type, direction: n.direction, triggeringLinkId: n.triggeringLinkId, createdAt: n.createdAt }));

  return { chain, notAParticipant: false, canManage, pendingNotifications, directional };
}

// Count of neighbours in this file's chain that could be invited but haven't
// been: an unclaimed stub link with a usable email and inviteStatus NOT_SENT.
// Drives the "invite them" nudge on the file — an invite that never gets sent is
// lost pipeline. See docs/active/chain-invite-conversion — Phase 4.
export async function getUninvitedNeighbourCount(transactionId: string): Promise<number> {
  const txn = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { chainLink: { select: { chainId: true } } },
  });
  if (!txn?.chainLink) return 0;
  return prisma.chainLink.count({
    where: {
      chainId: txn.chainLink.chainId,
      transactionId: null,
      inviteStatus: "NOT_SENT",
      stubAgentEmail: { contains: "@" },
    },
  });
}

// A property chain exchanges on one day for everyone in it ("same day or not at
// all"). When the same agent/SP manages more than one file in a chain (via
// self-link), those files' exchange dates must move together. This returns the
// OTHER files in the same chain that the acting user is allowed to change and
// that have not already exchanged — i.e. the files an exchange-date change should
// fan out to.
//
// Scope-safe by design: it filters siblings through the caller's access scope, so
// a neighbouring agency's own sale is never returned (their date to set, not
// ours). Returns [] for a file that isn't in a chain, or whose only chain-mates
// are unclaimed stubs / other agencies' files / already-exchanged files.
export async function getManagedChainSiblingIds(
  transactionId: string,
  scope: AccessScope,
): Promise<string[]> {
  const self = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { agencyId: true, chainLink: { select: { chainId: true } } },
  });
  const chainId = self?.chainLink?.chainId;
  if (!chainId || !self) return [];

  // Every claimed slot in the same chain (a real managed file, not a stub), minus
  // this file. Dedupe in case a stale historical link still carries the same id.
  const links = await prisma.chainLink.findMany({
    where: { chainId, transactionId: { not: null } },
    select: { transactionId: true },
  });
  const siblingIds = [
    ...new Set(links.map((l) => l.transactionId!).filter((id) => id !== transactionId)),
  ];
  if (siblingIds.length === 0) return [];

  // Keep only files that:
  //  - belong to the SAME agency as the file being acted on — this is the hard
  //    guard that a neighbouring agency's sale is never touched, even for an
  //    admin/superadmin whose access scope is "all" (their date is theirs to set);
  //  - the acting user may change (their access scope), so an SP only ever moves
  //    their own assigned files, not other files in the same agency; and
  //  - haven't exchanged (an exchanged file's date is real, not a forecast).
  const inScope = await prisma.propertyTransaction.findMany({
    where: {
      id: { in: siblingIds },
      agencyId: self.agencyId,
      exchangedAt: null,
      ...scopeTransactionWhere(scope),
    },
    select: { id: true },
  });
  return inScope.map((t) => t.id);
}

// ─── Chain activity feed (#14) ────────────────────────────────────────────────
// Cross-chain "what's happened" feed for the wide drawer's opt-in activity card.
// Aggregates the real, already-happened events across every link:
//   • milestone confirmations on each claimed file
//   • an agent joining the chain (claim)
//   • a chain invite being declined
//   • a sale withdrawing
// Only the viewer's OWN milestone events name them as "You". Nothing here
// exposes a live "currently stuck on X" state — that stays private to the file
// owner (see stuckMilestoneLabel above).

export type ChainActivityTone = "success" | "danger" | "info";

export type ChainActivityEvent = {
  id: string;
  // Short property label (address line 1) for the uppercase link line.
  linkAddress: string;
  // Human sentence, e.g. "You confirmed searches received".
  message: string;
  at: string; // ISO timestamp
  tone: ChainActivityTone;
};

export async function getChainActivity(
  chainId: string,
  viewerUserId: string,
  limit = 12,
): Promise<ChainActivityEvent[]> {
  const chain = await prisma.propertyChain.findUnique({
    where: { id: chainId },
    select: {
      links: {
        select: {
          id: true,
          transactionId: true,
          claimedByUserId: true,
          claimedAt: true,
          inviteStatus: true,
          inviteDeclinedAt: true,
          stubPropertyAddress: true,
          withdrawalRespondedAt: true,
          claimedBy: { select: { name: true, firmName: true, chainActivityOptIn: true } },
          transaction: {
            select: {
              propertyAddress: true,
              status: true,
              milestoneCompletions: {
                where: { state: "complete", completedAt: { not: null } },
                select: {
                  id: true,
                  completedAt: true,
                  eventDate: true,
                  milestoneDefinition: { select: { code: true } },
                },
                orderBy: { completedAt: "desc" },
                take: 6,
              },
            },
          },
        },
      },
    },
  });
  if (!chain) return [];

  const events: ChainActivityEvent[] = [];
  for (const l of chain.links) {
    const addrFull = l.transaction?.propertyAddress ?? l.stubPropertyAddress ?? "";
    const addr = addrFull.split(",")[0].trim() || "A sale in the chain";
    const isViewer = l.claimedByUserId === viewerUserId;
    const who = l.claimedBy?.firmName?.trim() || l.claimedBy?.name?.trim() || "The agent";
    // Reciprocal sharing: another agent's confirmed steps only appear if THEY are
    // also sharing (chainActivityOptIn). Your own steps always show. Withdrew /
    // joined below are chain facts and are never gated this way.
    const sharesSteps = isViewer || l.claimedBy?.chainActivityOptIn === true;

    if (sharesSteps) {
      for (const c of l.transaction?.milestoneCompletions ?? []) {
        const at = c.completedAt ?? c.eventDate;
        if (!at) continue;
        const step = getMilestoneShortLabel(c.milestoneDefinition?.code ?? "") ?? "a step";
        events.push({
          id: `mc_${c.id}`,
          linkAddress: addr,
          message: isViewer ? `You confirmed ${step}` : `${who} confirmed ${step}`,
          at: at.toISOString(),
          tone: "success",
        });
      }
    }

    if (l.transaction?.status === "withdrawn") {
      const at = l.withdrawalRespondedAt ?? l.claimedAt;
      if (at) {
        events.push({
          id: `wd_${l.id}`,
          linkAddress: addr,
          message: `${addr} withdrew from the chain`,
          at: at.toISOString(),
          tone: "danger",
        });
      }
    }

    // A declined invite is deliberately NOT surfaced here — we never broadcast to
    // the whole chain that an agent turned an invite down. The originator still
    // gets their private decline banner (ChainDeclineBanner). "joined" + "withdrew"
    // below are fine to show; a decline is not.

    if (l.claimedAt && !isViewer && l.transactionId) {
      events.push({
        id: `join_${l.id}`,
        linkAddress: addr,
        message: `${who} joined the chain`,
        at: l.claimedAt.toISOString(),
        tone: "info",
      });
    }
    // Chase-log entries are deliberately NOT surfaced in this cross-agent chain
    // feed — they're private per-file notes and live on the file's own Activity
    // tab (addChainEntryAction writes an internal_note there). See b1ey9l.
  }

  events.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return events.slice(0, limit);
}

export type CreateChainInput = {
  transactionId: string;
  agencyId: string;
  userId: string;
  stubs?: Array<{
    direction: "above" | "below";
    stubPropertyAddress: string;
    stubAgencyName: string;
    stubAgentEmail?: string | null;
    stubAgentName?: string | null;
    stubAgentPhone?: string | null;
    stubNotes?: string | null;
  }>;
};

// Creates a new chain, sets the originating transaction as the first claimed link,
// and optionally creates stub links above/below.
// Behaviour-preserving extraction of createChainV2's inner create body, operating on a given tx
// client. The MCP chain-growth bridge (lib/services/mcp-invite.ts) calls this INSIDE its
// approval-consume transaction so the new chain + the approval consume co-commit atomically; the
// public createChainV2 below wraps it in its own $transaction + getChainV2 read-back exactly as
// before (UI + every other caller unchanged). Returns the new chain id.
export async function applyCreateChainV2(tx: Prisma.TransactionClient, input: CreateChainInput): Promise<string> {
  const { transactionId, agencyId, userId, stubs = [] } = input;

  // Stubs above occupy positions 0..n-1 (position 0 = top of the chain),
  // originator at n, stubs below at n+1.. (bottom = highest position).
  const aboveStubs = stubs.filter((s) => s.direction === "above");
  const belowStubs = stubs.filter((s) => s.direction === "below");
  const originatorPosition = aboveStubs.length;

  {
    const newChain = await tx.propertyChain.create({
      data: { agencyId, createdByUserId: userId, status: "ACTIVE" },
    });

    // Create above stubs. The stubs array is nearest-first (aboveStubs[0] is the
    // sale directly above the originator — matching how the builder's add-above
    // slot and the below-stub handling below both work). So aboveStubs[0] takes
    // the position just above the originator (n-1) and the last one the top (0).
    // Reversing here keeps the saved order identical to what the agent built in
    // the ChainSection rail; mapping aboveStubs[0]->0 instead silently flipped
    // multi-stub runs on the seller side ("the portal reorders the chain").
    for (let i = 0; i < aboveStubs.length; i++) {
      await tx.chainLink.create({
        data: {
          chainId: newChain.id,
          position: aboveStubs.length - 1 - i,
          createdByUserId: userId,
          ...stubFields(aboveStubs[i]),
        },
      });
    }

    // Create the originating transaction link
    const originLink = await tx.chainLink.create({
      data: {
        chainId: newChain.id,
        position: originatorPosition,
        createdByUserId: userId,
        transactionId,
        claimedByUserId: userId,
        claimedAt: new Date(),
        inviteStatus: "CLAIMED",
      },
    });

    // Point the transaction at its chain link
    await tx.propertyTransaction.update({
      where: { id: transactionId },
      data: { chainLinkId: originLink.id },
    });

    // Create below stubs
    for (let i = 0; i < belowStubs.length; i++) {
      await tx.chainLink.create({
        data: {
          chainId: newChain.id,
          position: originatorPosition + 1 + i,
          createdByUserId: userId,
          ...stubFields(belowStubs[i]),
        },
      });
    }

    return newChain.id;
  }
}

export async function createChainV2(input: CreateChainInput): Promise<ChainV2> {
  const chainId = await prisma.$transaction((tx) => applyCreateChainV2(tx, input), {
    // Raise the interactive-transaction limit from Prisma's 5s default. The work
    // here is only a few small inserts, but on serverless the Supabase pooler can
    // briefly be slow to respond, and the 5s default was timing out legitimate
    // chain creations (Sentry JAVASCRIPT-NEXTJS-1X). maxWait gives a little more
    // room to acquire a pooled connection before the clock starts.
    timeout: 20_000,
    maxWait: 10_000,
  });

  return (await getChainV2(chainId))!;
}

function stubFields(stub: {
  stubPropertyAddress: string;
  stubAgencyName: string;
  stubAgentEmail?: string | null;
  stubAgentName?: string | null;
  stubAgentPhone?: string | null;
  stubNotes?: string | null;
}) {
  // Empty address / agency → null: a true "looking for a property" placeholder
  // node (added via "+ Add placeholder") carries no property or agency yet. Real
  // stubs still title-case + normalise as before.
  const addr = (stub.stubPropertyAddress ?? "").trim();
  const agency = (stub.stubAgencyName ?? "").trim();
  return {
    // titleCase handles street + town casing; normaliseAddressString then
    // uppercases the postcode segment which titleCase leaves mixed-case
    // ("lu7 0rz" → "Lu7 0rz" via titleCase → "LU7 0RZ" via normaliser).
    stubPropertyAddress: addr ? normaliseAddressString(titleCase(addr)) : null,
    stubAgencyName: agency ? titleCaseKeepAcronyms(agency) : null,
    stubAgentEmail: stub.stubAgentEmail?.toLowerCase().trim() ?? null,
    stubAgentName: stub.stubAgentName?.trim() ?? null,
    stubAgentPhone: stub.stubAgentPhone?.trim() ?? null,
    stubNotes: stub.stubNotes?.trim() ?? null,
    inviteStatus: stub.stubAgentEmail ? "NOT_SENT" : "NOT_SENT",
  } as const;
}

export type AddLinkInput = {
  chainId: string;
  userId: string;
  direction: "above" | "below";
  stubPropertyAddress: string;
  stubAgencyName: string;
  stubAgentEmail?: string | null;
  stubAgentName?: string | null;
  stubAgentPhone?: string | null;
  stubNotes?: string | null;
};

// Behaviour-preserving extraction (see applyCreateChainV2): the inner body on a given tx client.
export async function applyAddChainLink(tx: Prisma.TransactionClient, input: AddLinkInput): Promise<void> {
  const { chainId, userId, direction, ...stub } = input;
  {
    // addChainLink extends the MAIN SPINE (branchKey ""). Branch links are added
    // via the branch flow (step 2), so we scope positioning to the spine and
    // never renumber a branch when a spine node is inserted above.
    const links = await tx.chainLink.findMany({
      where: { chainId, branchKey: "" },
      orderBy: { position: "asc" },
    });

    let newPosition: number;
    if (direction === "above") {
      // Shift all existing spine links down, new link gets position 0
      for (const link of [...links].reverse()) {
        await tx.chainLink.update({
          where: { id: link.id },
          data: { position: link.position + 1 },
        });
      }
      newPosition = 0;
    } else {
      newPosition = links.length > 0
        ? Math.max(...links.map((l) => l.position)) + 1
        : 0;
    }

    await tx.chainLink.create({
      data: {
        chainId,
        position: newPosition,
        createdByUserId: userId,
        ...stubFields(stub),
      },
    });
  }
}

export async function addChainLink(input: AddLinkInput): Promise<ChainV2> {
  await prisma.$transaction((tx) => applyAddChainLink(tx, input));
  return (await getChainV2(input.chainId))!;
}

// Max onward purchases a single sale can fork into (Ellis, 2026-09-01).
export const MAX_ONWARD_BRANCHES = 3;

export type AddBranchInput = {
  chainId: string;
  forkFromLinkId: string; // the spine node this onward forks above
  userId: string;
  stubPropertyAddress: string;
  stubAgencyName: string;
  stubAgentEmail?: string | null;
  stubAgentName?: string | null;
  stubAgentPhone?: string | null;
  stubNotes?: string | null;
};

// How many onward purchases a fork node already has: the link directly above it
// in its OWN ladder (if any) counts as onward #1, plus every branch that forks
// from it. Ladder-aware so it's correct for a nested fork (a branch node forking
// again), not just the spine. Used to enforce MAX_ONWARD_BRANCHES.
async function countOnwardsForNode(
  tx: Pick<typeof prisma, "chainLink">,
  chainId: string,
  forkNode: { id: string; position: number; branchKey: string },
): Promise<number> {
  const ladderAbove = await tx.chainLink.count({
    where: { chainId, branchKey: forkNode.branchKey, position: forkNode.position - 1 },
  });
  const branches = await tx.chainLink.count({
    where: { forkFromLinkId: forkNode.id },
  });
  return ladderAbove + branches;
}

// Add a sale directly above a given link, within that link's OWN ladder (the
// spine when branchKey is "", or a branch otherwise). Generalises the spine
// "add above": every link in that ladder shifts down one and the new sale takes
// the top (position 0). A branch's fork link keeps its forkFromLinkId and simply
// moves to the new ladder bottom, so the fork anchor never changes. This is what
// lets each column in a split grow upward independently.
export async function addAboveLink(input: {
  chainId: string;
  userId: string;
  aboveLinkId: string;
  stubPropertyAddress: string;
  stubAgencyName: string;
  stubAgentEmail?: string | null;
  stubAgentName?: string | null;
  stubAgentPhone?: string | null;
  stubNotes?: string | null;
}): Promise<{ ok: true; chain: ChainV2 } | { ok: false; reason: "not_found" }> {
  const { chainId, userId, aboveLinkId, ...stub } = input;

  const result = await prisma.$transaction(async (tx) => {
    const anchor = await tx.chainLink.findFirst({
      where: { id: aboveLinkId, chainId },
      select: { id: true, branchKey: true },
    });
    if (!anchor) return { ok: false as const, reason: "not_found" as const };

    const ladderKey = anchor.branchKey ?? "";
    const ladder = await tx.chainLink.findMany({
      where: { chainId, branchKey: ladderKey },
      orderBy: { position: "asc" },
    });
    // Shift the whole ladder down (highest position first, so no unique-position
    // collision), then drop the new sale in at the top.
    for (const link of [...ladder].reverse()) {
      await tx.chainLink.update({
        where: { id: link.id },
        data: { position: link.position + 1 },
      });
    }
    await tx.chainLink.create({
      data: {
        chainId,
        branchKey: ladderKey,
        position: 0,
        createdByUserId: userId,
        ...stubFields(stub),
      },
    });
    return { ok: true as const };
  });

  if (!result.ok) return result;
  return { ok: true, chain: (await getChainV2(chainId))! };
}

// Insert a sale directly between two adjacent links in one ladder. Unlike
// addAboveLink (which drops a sale at the TOP of a whole column), this slots a new
// link at a specific interior position: every link at or below the insert point
// shifts down one and the new sale takes the gap. `placement` says which side of
// the anchor to land on — "above" inserts at the anchor's own position (pushing the
// anchor and everything below it down); "below" inserts just beneath the anchor.
// Works on the spine (branchKey "") or any branch ladder. This is what lets you
// slot a discovered middle link in without deleting and re-adding the ends.
export type InsertLinkInput = {
  chainId: string;
  userId: string;
  anchorLinkId: string;
  placement: "above" | "below";
  stubPropertyAddress: string;
  stubAgencyName: string;
  stubAgentEmail?: string | null;
  stubAgentName?: string | null;
  stubAgentPhone?: string | null;
  stubNotes?: string | null;
};

// Behaviour-preserving extraction (see applyCreateChainV2): the inner body on a given tx client.
export async function applyInsertLinkAdjacent(tx: Prisma.TransactionClient, input: InsertLinkInput): Promise<{ ok: true } | { ok: false; reason: "not_found" }> {
  const { chainId, userId, anchorLinkId, placement, ...stub } = input;
  {
    const anchor = await tx.chainLink.findFirst({
      where: { id: anchorLinkId, chainId },
      select: { id: true, branchKey: true, position: true, forkFromLinkId: true },
    });
    if (!anchor) return { ok: false as const, reason: "not_found" as const };

    const ladderKey = anchor.branchKey ?? "";
    const insertPos = placement === "above" ? anchor.position : anchor.position + 1;

    // Inserting BELOW the bottom of a branch (the link that forks off a node)
    // means slotting the new sale between that node and the branch — the split
    // "+". The new link takes over the fork connection so it becomes the branch's
    // new bottom, and the anchor is reparented above it on the same ladder. On the
    // spine / interior of a ladder there's no fork to inherit, so this is a no-op.
    const inheritFork = placement === "below" && anchor.forkFromLinkId ? anchor.forkFromLinkId : null;

    // Shift every link at or below the insert point down one. Highest position
    // first so no single update ever collides on the
    // @@unique([chainId, branchKey, position]) index (same pattern as addChainLink).
    const toShift = await tx.chainLink.findMany({
      where: { chainId, branchKey: ladderKey, position: { gte: insertPos } },
      orderBy: { position: "desc" },
    });
    for (const link of toShift) {
      await tx.chainLink.update({
        where: { id: link.id },
        data: { position: link.position + 1 },
      });
    }

    await tx.chainLink.create({
      data: {
        chainId,
        branchKey: ladderKey,
        position: insertPos,
        createdByUserId: userId,
        ...(inheritFork ? { forkFromLinkId: inheritFork } : {}),
        ...stubFields(stub),
      },
    });
    // Hand the fork connection to the new bottom link so the anchor no longer
    // forks off the node directly (it now sits above the inserted sale).
    if (inheritFork) {
      await tx.chainLink.update({ where: { id: anchor.id }, data: { forkFromLinkId: null } });
    }
    return { ok: true as const };
  }
}

export async function insertLinkAdjacent(input: InsertLinkInput): Promise<{ ok: true; chain: ChainV2 } | { ok: false; reason: "not_found" }> {
  const result = await prisma.$transaction((tx) => applyInsertLinkAdjacent(tx, input));
  if (!result.ok) return result;
  return { ok: true, chain: (await getChainV2(input.chainId))! };
}

// Add an extra onward purchase (a branch) above a sale. The first onward is a
// normal spine link ("add sale above"); the 2nd/3rd are branches that fork from
// the same node. Each branch is its own ladder (unique branchKey), starting at
// position 0. Enforces MAX_ONWARD_BRANCHES. Throws on a bad/duplicate request so
// the caller surfaces a clean error.
// Behaviour-preserving extraction (see applyCreateChainV2): the inner body on a given tx client.
export async function applyAddChainBranch(tx: Prisma.TransactionClient, input: AddBranchInput): Promise<{ ok: true } | { ok: false; reason: "not_found" | "at_limit" }> {
  const { chainId, forkFromLinkId, userId, ...stub } = input;
  {
    // A fork can now hang off ANY sale, not just the spine — that's what lets a
    // branch fork again (a nested onward). The new branch is still its own
    // ladder (fresh branchKey), anchored to this node via forkFromLinkId.
    const forkNode = await tx.chainLink.findFirst({
      where: { id: forkFromLinkId, chainId },
      select: { id: true, position: true, branchKey: true },
    });
    if (!forkNode) return { ok: false as const, reason: "not_found" as const };

    const onwards = await countOnwardsForNode(tx, chainId, forkNode);
    if (onwards >= MAX_ONWARD_BRANCHES) return { ok: false as const, reason: "at_limit" as const };

    await tx.chainLink.create({
      data: {
        chainId,
        branchKey: randomUUID(),
        position: 0,
        forkFromLinkId: forkNode.id,
        createdByUserId: userId,
        ...stubFields(stub),
      },
    });
    return { ok: true as const };
  }
}

export async function addChainBranch(
  input: AddBranchInput,
): Promise<{ ok: true; chain: ChainV2 } | { ok: false; reason: "not_found" | "at_limit" }> {
  const result = await prisma.$transaction((tx) => applyAddChainBranch(tx, input));
  if (!result.ok) return result;
  return { ok: true, chain: (await getChainV2(input.chainId))! };
}

// Where in the chain a self-linked own sale should slot. Mirrors the three stub
// add shapes: a spine above/below, the top of a specific column, or a new branch
// forking off a sale.
export type SelfLinkContext =
  | { kind: "spine"; direction: "above" | "below" }
  | { kind: "column"; aboveOfLinkId: string }
  | { kind: "between"; anchorLinkId: string; placement: "above" | "below" }
  | { kind: "branch"; forkFromLinkId: string };

export type SelfLinkFailReason =
  | "not_found"
  | "at_limit"
  | "ineligible"
  // The sale is already a link in THIS chain — nothing to do.
  | "same_chain"
  // The sale's own chain contains a joined sale outside the caller's scope
  // (someone else's file) — we never silently restructure another agent's chain.
  | "chain_shared"
  // The sale sits on a BRANCH of its own chain — the splice maths only folds in
  // a sale whose own ladder is the spine. Rare; shown as not-joinable in the UI.
  | "chain_shape";

// Link one of the adder's OWN live files into the chain as a real, claimed node
// (instead of a hand-typed stub). This is a self-claim: the new link points at
// the transaction and is claimed by the adder. Silent by design — no invite, no
// chain notifications (Ellis, 2026-09-01). Positioning reuses the same rules as
// the stub adds.
//
// CHAIN MERGE (2026-10-20, Ellis-approved in chat): when the chosen file is
// ALREADY the origin of its own chain, the whole chain comes with it. Its spine
// splices into the chosen slot as a block (order preserved), its branches move
// across untouched (branchKeys are uuids, fork anchors are link ids — both
// survive a chainId flip), queued notifications are re-pointed, and the emptied
// chain row is deleted. This is the inverse of lib/chain/split.ts, which has
// moved links between chains the same way since 2026-06. Guards: every joined
// sale in the incoming chain must be inside the caller's access scope
// (chain_shared), and the chosen sale must sit on its chain's spine
// (chain_shape). The route is responsible for the agency-scope check on the
// chosen file itself (Law 7); `scope` here is the backstop for its companions.
export type SelfLinkInput = {
  chainId: string;
  userId: string;
  transactionId: string;
  context: SelfLinkContext;
  // Caller's access scope — required to authorise a merge's companion sales.
  // Without it, any merge with a second joined sale is refused (fail closed).
  scope?: AccessScope;
};

// Behaviour-preserving extraction (see applyCreateChainV2): the inner body on a given tx client,
// INCLUDING the chain-merge. The MCP chain-growth bridge co-commits this with the approval consume.
export async function applySelfLinkOwnSale(tx: Prisma.TransactionClient, input: SelfLinkInput): Promise<{ ok: true } | { ok: false; reason: SelfLinkFailReason }> {
  const { chainId, userId, transactionId, context, scope } = input;
  {
    const txn = await tx.propertyTransaction.findFirst({
      where: { id: transactionId },
      select: { id: true, chainLinkId: true, chainLink: { select: { id: true, chainId: true, branchKey: true } } },
    });
    if (!txn) return { ok: false as const, reason: "ineligible" as const };

    // ── Merge eligibility (file already lives in another chain) ──────────────
    const incomingChainId = txn.chainLink?.chainId ?? null;
    let incomingSpine: { id: string; position: number }[] = [];
    if (incomingChainId) {
      if (incomingChainId === chainId) return { ok: false as const, reason: "same_chain" as const };
      if ((txn.chainLink?.branchKey ?? "") !== "") return { ok: false as const, reason: "chain_shape" as const };

      const incomingLinks = await tx.chainLink.findMany({
        where: { chainId: incomingChainId },
        select: { id: true, position: true, branchKey: true, transactionId: true },
      });
      // Every OTHER joined sale in the incoming chain must be the caller's to
      // move (inside their access scope). Fail closed when no scope was given.
      const companionTxIds = incomingLinks
        .map((l) => l.transactionId)
        .filter((id): id is string => Boolean(id) && id !== transactionId);
      if (companionTxIds.length > 0) {
        if (!scope) return { ok: false as const, reason: "chain_shared" as const };
        const inScope = await tx.propertyTransaction.count({
          where: { AND: [scopeTransactionWhere(scope), { id: { in: companionTxIds } }] },
        });
        if (inScope !== companionTxIds.length) {
          return { ok: false as const, reason: "chain_shared" as const };
        }
      }
      incomingSpine = incomingLinks
        .filter((l) => (l.branchKey ?? "") === "")
        .sort((a, b) => a.position - b.position);
    }

    // The block being placed: the incoming chain's whole spine (merge), or the
    // single new link (plain self-link).
    const blockSize = incomingChainId ? incomingSpine.length : 1;

    let branchKey = "";
    let basePosition = 0;
    let forkFromLinkId: string | null = null;

    if (context.kind === "spine") {
      const spine = await tx.chainLink.findMany({
        where: { chainId, branchKey: "" },
        orderBy: { position: "asc" },
      });
      if (context.direction === "above") {
        for (const l of [...spine].reverse()) {
          await tx.chainLink.update({ where: { id: l.id }, data: { position: l.position + blockSize } });
        }
        basePosition = 0;
      } else {
        basePosition = spine.length > 0 ? Math.max(...spine.map((l) => l.position)) + 1 : 0;
      }
    } else if (context.kind === "column") {
      const anchor = await tx.chainLink.findFirst({
        where: { id: context.aboveOfLinkId, chainId },
        select: { branchKey: true },
      });
      if (!anchor) return { ok: false as const, reason: "not_found" as const };
      branchKey = anchor.branchKey ?? "";
      const ladder = await tx.chainLink.findMany({
        where: { chainId, branchKey },
        orderBy: { position: "asc" },
      });
      for (const l of [...ladder].reverse()) {
        await tx.chainLink.update({ where: { id: l.id }, data: { position: l.position + blockSize } });
      }
      basePosition = 0;
    } else if (context.kind === "between") {
      // Slot the block at a specific interior position beside an anchor, mirroring
      // insertLinkAdjacent: shift everything at/below the insert point down.
      const anchor = await tx.chainLink.findFirst({
        where: { id: context.anchorLinkId, chainId },
        select: { branchKey: true, position: true },
      });
      if (!anchor) return { ok: false as const, reason: "not_found" as const };
      branchKey = anchor.branchKey ?? "";
      const insertPos = context.placement === "above" ? anchor.position : anchor.position + 1;
      const toShift = await tx.chainLink.findMany({
        where: { chainId, branchKey, position: { gte: insertPos } },
        orderBy: { position: "desc" },
      });
      for (const l of toShift) {
        await tx.chainLink.update({ where: { id: l.id }, data: { position: l.position + blockSize } });
      }
      basePosition = insertPos;
    } else {
      const forkNode = await tx.chainLink.findFirst({
        where: { id: context.forkFromLinkId, chainId },
        select: { id: true, position: true, branchKey: true },
      });
      if (!forkNode) return { ok: false as const, reason: "not_found" as const };
      const onwards = await countOnwardsForNode(tx, chainId, forkNode);
      if (onwards >= MAX_ONWARD_BRANCHES) return { ok: false as const, reason: "at_limit" as const };
      branchKey = randomUUID();
      basePosition = 0;
      forkFromLinkId = forkNode.id;
    }

    if (incomingChainId) {
      // ── Merge: move the incoming spine into the vacated slot, order kept. A
      // branch's forkFromLinkId lives on its BOTTOM link (largest position), so
      // when the block becomes a new branch the marker goes on the last rung.
      for (let i = 0; i < incomingSpine.length; i++) {
        await tx.chainLink.update({
          where: { id: incomingSpine[i].id },
          data: {
            chainId,
            branchKey,
            position: basePosition + i,
            forkFromLinkId: forkFromLinkId && i === incomingSpine.length - 1 ? forkFromLinkId : null,
          },
        });
      }
      // Incoming branches ride across untouched: uuid branchKeys can't collide
      // and their fork anchors are link ids that just moved with us.
      await tx.chainLink.updateMany({
        where: { chainId: incomingChainId },
        data: { chainId },
      });
      // Queued/past chain notifications reference the dying chain row — re-point
      // them so history survives and nothing pending is cascade-deleted.
      await tx.chainNotificationQueue.updateMany({
        where: { chainId: incomingChainId },
        data: { chainId },
      });
      await tx.propertyChain.delete({ where: { id: incomingChainId } });
      console.log(
        `[CHAIN_MERGE] fromChain=${incomingChainId} intoChain=${chainId} spineLinks=${incomingSpine.length} tx=${transactionId} by=${userId}`,
      );
      return { ok: true as const };
    }

    // ── Plain self-link: the file has no chain yet — create its claimed node.
    const created = await tx.chainLink.create({
      data: {
        chainId,
        branchKey,
        position: basePosition,
        forkFromLinkId,
        createdByUserId: userId,
        transactionId,
        claimedByUserId: userId,
        claimedAt: new Date(),
      },
      select: { id: true },
    });
    await tx.propertyTransaction.update({
      where: { id: transactionId },
      data: { chainLinkId: created.id },
    });
    return { ok: true as const };
  }
}

export async function selfLinkOwnSale(input: SelfLinkInput): Promise<{ ok: true; chain: ChainV2 } | { ok: false; reason: SelfLinkFailReason }> {
  const result = await prisma.$transaction((tx) => applySelfLinkOwnSale(tx, input));
  if (!result.ok) return result;
  return { ok: true, chain: (await getChainV2(input.chainId))! };
}

export type SelfLinkMergePreview =
  | { ok: false; reason: SelfLinkFailReason }
  | {
      ok: true;
      willMerge: boolean; // true = the sale already heads its own chain, which merges IN
      incomingSpineCount: number; // how many spine links are moved into the target (1 for a plain link)
      ourNewPosition: number | null; // the sale's resulting 1-based spine position in the target
      resultingSize: number; // total links in the surviving chain after the merge
      displaced: Array<{ address: string; fromPosition: number; toPosition: number; claimed: boolean }>;
      ladder: Array<{ position: number; address: string; claimed: boolean; isOurSale: boolean; incoming: boolean }>;
      mergedFromChainId: string | null;
      intelPreserved: boolean; // our incoming links keep their ids (the merge re-points, never recreates)
      // §2e — did the result satisfy the requested positioning? For a "between" placement the caller
      // asked for the sale directly above/below the anchor. A multi-link merge can place the sale a
      // few rungs from the anchor (its whole chain came with it); placementSatisfied=false flags that.
      requestedPlacement: "above" | "below" | null;
      placementSatisfied: boolean;
      positionsFromAnchor: number | null; // 0 = directly adjacent on the requested side
    };

const SELF_LINK_PREVIEW_ROLLBACK = Symbol("self-link-merge-preview-rollback");

// A rolled-back DRY-RUN of the EXACT canonical merge (applySelfLinkOwnSale) — no divergent
// re-implementation of the position math. It runs the real mutation inside a transaction,
// reads the resulting ladder, then throws a sentinel to roll everything back, so the preview
// reports the TRUE post-merge structure (resulting positions, displaced nodes, our new slot)
// and surfaces an unsafe/ineligible merge via the canonical refusal reason — never an
// ambiguous guess. Private chain intelligence hangs off the ChainLink id, which the merge
// re-points but never recreates, so we also verify every incoming link id survives.
export async function previewSelfLinkMerge(input: SelfLinkInput): Promise<SelfLinkMergePreview> {
  let result: SelfLinkMergePreview | null = null;
  const sel = { id: true, position: true, branchKey: true, transactionId: true, stubPropertyAddress: true, transaction: { select: { propertyAddress: true } } } as const;
  const addrOf = (l: { stubPropertyAddress: string | null; transaction: { propertyAddress: string } | null }) => l.transaction?.propertyAddress ?? l.stubPropertyAddress ?? "Unclaimed link (no address yet)";
  try {
    await prisma.$transaction(async (tx) => {
      const txn = await tx.propertyTransaction.findFirst({ where: { id: input.transactionId }, select: { chainLink: { select: { chainId: true } } } });
      const srcChainId = txn?.chainLink?.chainId ?? null;
      const willMerge = !!srcChainId && srcChainId !== input.chainId;
      const beforeTarget = await tx.chainLink.findMany({ where: { chainId: input.chainId }, select: { id: true, position: true } });
      const beforeIncoming = srcChainId && willMerge ? await tx.chainLink.findMany({ where: { chainId: srcChainId }, select: { id: true, branchKey: true } }) : [];

      const res = await applySelfLinkOwnSale(tx, input);
      if (!res.ok) { result = { ok: false, reason: res.reason }; throw SELF_LINK_PREVIEW_ROLLBACK; }

      const afterAll = await tx.chainLink.findMany({ where: { chainId: input.chainId }, select: sel });
      const spine = afterAll.filter((l) => (l.branchKey ?? "") === "").sort((a, b) => a.position - b.position);
      const incomingIds = new Set(beforeIncoming.map((l) => l.id));
      const beforePosById = new Map(beforeTarget.map((l) => [l.id, l.position]));
      const ourLink = afterAll.find((l) => l.transactionId === input.transactionId);
      const ourSpineIdx = ourLink ? spine.findIndex((l) => l.id === ourLink.id) : -1;
      // Requested positioning check (only meaningful for the "between" anchor placement the MCP uses).
      const reqPlacement = input.context.kind === "between" ? input.context.placement : null;
      const anchorId = input.context.kind === "between" ? input.context.anchorLinkId : null;
      const anchorSpineIdx = anchorId ? spine.findIndex((l) => l.id === anchorId) : -1;
      // Rungs between our sale and the anchor, on the requested side. 0 = directly adjacent as asked.
      const positionsFromAnchor = reqPlacement && ourSpineIdx >= 0 && anchorSpineIdx >= 0
        ? (reqPlacement === "above" ? anchorSpineIdx - ourSpineIdx - 1 : ourSpineIdx - anchorSpineIdx - 1)
        : null;
      const placementSatisfied = positionsFromAnchor === null ? true : positionsFromAnchor === 0;
      result = {
        ok: true,
        willMerge,
        incomingSpineCount: willMerge ? beforeIncoming.filter((l) => (l.branchKey ?? "") === "").length : 1,
        ourNewPosition: ourLink ? spine.findIndex((l) => l.id === ourLink.id) + 1 || null : null,
        requestedPlacement: reqPlacement,
        placementSatisfied,
        positionsFromAnchor,
        resultingSize: afterAll.length,
        displaced: afterAll
          .filter((l) => beforePosById.has(l.id) && beforePosById.get(l.id) !== l.position)
          .map((l) => ({ address: addrOf(l), fromPosition: beforePosById.get(l.id)!, toPosition: l.position, claimed: l.transactionId != null }))
          .sort((a, b) => a.toPosition - b.toPosition),
        ladder: spine.map((l) => ({ position: l.position, address: addrOf(l), claimed: l.transactionId != null, isOurSale: l.transactionId === input.transactionId, incoming: incomingIds.has(l.id) })),
        mergedFromChainId: willMerge ? srcChainId : null,
        intelPreserved: willMerge ? [...incomingIds].every((id) => afterAll.some((l) => l.id === id)) : true,
      };
      throw SELF_LINK_PREVIEW_ROLLBACK;
    });
  } catch (e) {
    if (e !== SELF_LINK_PREVIEW_ROLLBACK) throw e;
  }
  return result ?? { ok: false, reason: "ineligible" };
}

export async function updateChainLinkStub(
  linkId: string,
  data: {
    stubPropertyAddress?: string;
    stubAgencyName?: string;
    stubAgentEmail?: string | null;
    stubAgentName?: string | null;
    stubAgentPhone?: string | null;
    stubNotes?: string | null;
  },
  // db-injectable so the MCP chain-structure bridge can run the stub edit inside its
  // approval-consume transaction (and the embedded test DB). Default = app singleton; every
  // existing caller passes nothing and is unchanged.
  db: Prisma.TransactionClient | typeof prisma = prisma,
) {
  // Clearing the email voids any pending invite: an invite can only have gone to
  // an address that's now gone. Reset the invite state so the card falls back to
  // "Add email to invite" instead of a "Resend invite" that would reach nobody.
  const clearingEmail = data.stubAgentEmail !== undefined && !data.stubAgentEmail?.trim();

  // A "looking for a property" placeholder is converted the moment it first gains
  // an address. Capture its prior search state so we can transfer "what they're
  // after" into a TSP chase-log entry and clear the now-stale search fields
  // (founder-confirmed 2026-12-04, critique #16).
  const nextAddress = data.stubPropertyAddress?.trim();
  const prior = nextAddress
    ? await db.chainLink.findUnique({ where: { id: linkId }, select: { stubPropertyAddress: true, stubSearchStatus: true, stubSearchBrief: true } })
    : null;
  const isConversion = !!prior && !prior.stubPropertyAddress?.trim() && (!!prior.stubSearchStatus || !!prior.stubSearchBrief);

  const link = await db.chainLink.update({
    where: { id: linkId },
    data: {
      stubPropertyAddress: data.stubPropertyAddress
        ? normaliseAddressString(titleCase(data.stubPropertyAddress))
        : undefined,
      stubAgencyName: data.stubAgencyName
        ? titleCaseKeepAcronyms(data.stubAgencyName)
        : undefined,
      ...(clearingEmail ? { inviteStatus: "NOT_SENT" as const, inviteSentAt: null } : {}),
      stubAgentEmail: data.stubAgentEmail !== undefined
        ? data.stubAgentEmail?.toLowerCase().trim() ?? null
        : undefined,
      stubAgentName: data.stubAgentName !== undefined
        ? data.stubAgentName?.trim() ?? null
        : undefined,
      stubAgentPhone: data.stubAgentPhone !== undefined
        ? data.stubAgentPhone?.trim() ?? null
        : undefined,
      stubNotes: data.stubNotes !== undefined
        ? data.stubNotes?.trim() ?? null
        : undefined,
      // Shed the placeholder's search state once it's a real sale.
      ...(isConversion ? { stubSearchStatus: null, stubSearchBrief: null } : {}),
    },
  });

  if (isConversion) {
    // A bottom placeholder was selling (sell-side statuses); a top one was buying.
    const selling = ["Not yet on market", "On the market", "Under offer", "Sold STC"].includes(prior!.stubSearchStatus ?? "");
    const brief = prior!.stubSearchBrief?.trim();
    const header = `Placeholder turned into a ${selling ? "sale" : "purchase"}.${brief ? " What they were after, transferred:" : ""}`;
    await db.chainLinkEntry.create({
      data: {
        chainLinkId: linkId,
        body: brief ? `${header}\n\n${brief}` : header,
        // Authored by TSP (no user) — rendered with the TSP mark in the chase log.
        authorId: null,
        authorName: "TSP",
      },
    });
  }

  return link;
}

export async function removeChainLink(linkId: string, chainId: string, db: Prisma.TransactionClient | typeof prisma = prisma): Promise<void> {
  // Repack only the branch the removed link belonged to (spine = ""), so removing
  // a branch stub never renumbers the spine or another branch. db-injectable so the MCP
  // chain-structure bridge can run the remove inside its approval-consume transaction
  // (and the embedded test DB); every existing caller passes nothing and is unchanged.
  const link = await db.chainLink.findUnique({
    where: { id: linkId },
    select: { branchKey: true },
  });
  await db.chainLink.delete({ where: { id: linkId } });
  await repackPositions(chainId, link?.branchKey ?? "", db);
}

/**
 * Move a chain link one step up or down within its own ladder (branchKey),
 * swapping positions with the adjacent link. Only permitted while the whole
 * chain is still the creator's own work — every link created by this user and
 * none claimed by anyone else — so the initial agent can correct the order
 * before others join, and it locks the moment one other sale is claimed.
 * "up" = toward the top of the chain (a lower position). 2026-09-01.
 */
export async function moveChainLinkAdjacent(
  chainId: string,
  linkId: string,
  direction: "up" | "down",
  userId: string,
  // db-injectable (full client — it opens its own swap $transaction) so the MCP chain-structure
  // path can run it on the embedded test DB. Existing callers pass nothing and are unchanged.
  db: PrismaClient = prisma,
): Promise<{ ok: true } | { ok: false; reason: "not_found" | "locked" | "no_neighbour" }> {
  const links = await db.chainLink.findMany({
    where: { chainId },
    select: { id: true, position: true, branchKey: true, createdByUserId: true, claimedByUserId: true },
  });
  const moving = links.find((l) => l.id === linkId);
  if (!moving) return { ok: false, reason: "not_found" };

  // Locked once anyone else is involved: reorder only while every link is this
  // user's own stub and no one else has claimed a sale.
  const allMineUnclaimed = links.every(
    (l) => l.createdByUserId === userId && (l.claimedByUserId == null || l.claimedByUserId === userId),
  );
  if (!allMineUnclaimed) return { ok: false, reason: "locked" };

  const branchKey = moving.branchKey ?? "";
  const neighbour = links
    .filter((l) => (l.branchKey ?? "") === branchKey && l.id !== linkId)
    .filter((l) => (direction === "up" ? l.position < moving.position : l.position > moving.position))
    .sort((a, b) => (direction === "up" ? b.position - a.position : a.position - b.position))[0];
  if (!neighbour) return { ok: false, reason: "no_neighbour" };

  // Swap via a temporary position (-1) so the (chainId, branchKey, position)
  // unique index is never transiently violated.
  await db.$transaction([
    db.chainLink.update({ where: { id: moving.id }, data: { position: -1 } }),
    db.chainLink.update({ where: { id: neighbour.id }, data: { position: moving.position } }),
    db.chainLink.update({ where: { id: moving.id }, data: { position: neighbour.position } }),
  ]);
  return { ok: true };
}

/**
 * Write a client's neighbour stub (the property + agent above or below them in
 * the chain), creating the chain / link as needed. Shared by the portal
 * "add / edit my agent" flow and the "my onward changed to a different place"
 * flow so the lock rules stay in one place:
 *   - if the neighbour has JOINED (a real transaction), the stub is theirs —
 *     the client can't overwrite it → { ok: false, reason: "joined" }
 *   - if an invite is still live, it's locked → reason: "invite_pending"
 *   - otherwise the stub is written, and `hadInvite` tells the caller a lapsed
 *     invite was overwritten (so they can flag a re-invite).
 */
export async function writeClientChainStub(opts: {
  transactionId: string;
  agencyId: string;
  managingUserId: string;
  direction: "above" | "below";
  stub: {
    stubPropertyAddress: string;
    stubAgencyName: string;
    stubAgentName: string | null;
    stubAgentEmail: string | null;
    stubAgentPhone: string | null;
  };
}): Promise<{ ok: true; hadInvite: boolean } | { ok: false; reason: "joined" | "invite_pending" }> {
  const { transactionId, agencyId, managingUserId, direction, stub } = opts;
  const chain = await getChainForTransactionV2(transactionId).catch(() => null);
  if (!chain) {
    await createChainV2({ transactionId, agencyId, userId: managingUserId, stubs: [{ direction, ...stub }] });
    return { ok: true, hadInvite: false };
  }
  const own = chain.links.find((l) => l.transactionId === transactionId);
  const targetPos = own ? (direction === "above" ? own.position - 1 : own.position + 1) : null;
  const neighbour = targetPos != null ? chain.links.find((l) => l.position === targetPos) : null;
  if (neighbour && neighbour.transactionId !== null) return { ok: false, reason: "joined" };
  if (neighbour) {
    const link = await prisma.chainLink.findUnique({
      where: { id: neighbour.id },
      select: { inviteStatus: true, inviteSentAt: true, inviteTokenExpiresAt: true },
    });
    const invitePending =
      link?.inviteStatus === "SENT" && link.inviteTokenExpiresAt != null && link.inviteTokenExpiresAt > new Date();
    if (invitePending) return { ok: false, reason: "invite_pending" };
    const hadInvite = link?.inviteSentAt != null;
    await updateChainLinkStub(neighbour.id, {
      stubPropertyAddress: stub.stubPropertyAddress || undefined,
      stubAgencyName: stub.stubAgencyName,
      stubAgentName: stub.stubAgentName,
      stubAgentEmail: stub.stubAgentEmail,
      stubAgentPhone: stub.stubAgentPhone,
    });
    return { ok: true, hadInvite };
  }
  await addChainLink({ chainId: chain.id, userId: managingUserId, direction, ...stub });
  return { ok: true, hadInvite: false };
}

// ─── Shared helpers ───────────────────────────────────────────────────────────

function titleCase(str: string): string {
  return str.trim().replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

// Legacy (kept for backward compat — used by legacy widget routes)
export async function deleteChainLink(linkId: string) {
  return prisma.chainLink.delete({ where: { id: linkId } });
}

export async function deleteChain(chainId: string) {
  return prisma.propertyChain.delete({ where: { id: chainId } });
}

// ─── Chains workspace (agent /agent/chains) ───────────────────────────────────
// Lightweight lists for the chains overview. Deliberately cheaper than
// getChainV2 (no photos / intel / predictions) — just enough to render the run
// of properties, our file's place in it, and the invite-needed flag, then hand
// off to the ChainDrawer for the full picture. Scoped via getAccessScope so it
// serves agency staff (their agency), sales_progressor (assigned) and admin /
// superadmin (all) — in-house and outsourced alike.

// Live sales only — a chain is a thing you actively manage; completed/withdrawn
// files drop out of both lists.
const CHAINS_LIVE_STATUSES: TransactionStatus[] = [TransactionStatus.active, TransactionStatus.on_hold];

// One dot on the workspace card's mini chain-map.
export type ChainMiniNode = {
  level: number;                    // display level: bottom of chain = 1, counting up (matches the drawer)
  statusKind: ChainLinkStatusKind;  // canonical status (drives the dot colour)
  isOurs: boolean;                  // the single representative "your sale" anchor
};

// An onward split: a branch forking above a spine node (one level deep — the
// card's scope; the drawer renders nested/complex shapes in full).
export type ChainMiniBranch = {
  forkLevel: number;                // the spine level this branch forks above
  nodes: ChainMiniNode[];           // ordered bottom (forkLevel+1) → top
};

export type ChainsWorkspaceChain = {
  chainId: string;
  openTransactionId: string; // one of our files, so the ChainDrawer opens in context
  length: number;            // total links (spine + branches) — the "N links" count
  ourPosition: number | null; // our spine display level (bottom = 1)
  // Convention (lib/chain/positions.ts): spine position 0 = TOP of chain, and
  // display counts up from the bottom. "Below" = spine links beneath us (buyer
  // side). "Above" = everything up the chain: spine links above us PLUS every
  // onward branch (they're all onward purchases we depend on).
  linksAbove: number;
  linksBelow: number;
  agentsConnected: number; // claimed links across the WHOLE chain — matches the drawer's claim rate
  needsInviteCount: number; // "send now" invites across the whole chain: stub-with-email, not yet sent
  bouncedCount: number; // invites that bounced (dead neighbour email — needs fixing)
  declinedCount: number; // invites a neighbour declined
  ourFileCount: number; // in-scope files that sit in this chain (drives the "In chains" tile)
  complete: boolean; // our side has marked this chain complete (top confirmed, nothing withdrawn) — lights the line green
  spine: ChainMiniNode[]; // the main ladder (level asc) — the dot chain
  branches: ChainMiniBranch[]; // onward splits forking off the spine
  // Our primary file within this chain — powers the card header. Null only in
  // the (filtered-out) case where no claimed link resolves.
  ourAddress: string | null;
  ourPhotoUrl: string | null;
  ourAgencyName: string | null;
  saleAgreedAt: string | null; // ISO — our file's createdAt, our "sale agreed" proxy
  chainName: string | null;
  search: string; // lowercased address + agency + chain name + link labels + agent firms
};

export type NoChainSale = {
  transactionId: string;
  address: string;
  status: string;
  createdAt: string; // ISO — sale-agreed proxy, drives oldest-first ordering + age
  photoUrl: string | null;
  agencyName: string | null;
  // The one buyer-position signal we already hold (First-time buyer / Cash
  // buyer), derived from clientFirstTimeBuyer + purchaseType. Null otherwise.
  buyerPosition: string | null;
  // Genuinely needs no chain: the buyer is chain-free (FTB/cash) AND the seller
  // has told us they're not buying onward (ClientMoveInfo.buyingOnward === false).
  // Both are real fields — nothing invented. Conservative: only true when both
  // are known-positive.
  noChainRequired: boolean;
  // The team confirmed this sale needs no chain (ISO of noChainNeededAt, else
  // null). A confirmed sale drops out of the setup queue into the "No chain" tab.
  noChainConfirmedAt: string | null;
  // Was confirmed no-chain, but the client has since said they ARE buying onward
  // — the confirmation is stale, so we put it back in the queue flagged.
  resurfaced: boolean;
  // Seller hasn't answered "are you buying onward?" in the portal yet, so we
  // can't auto-suggest either way.
  awaitingClientOnward: boolean;
  // Relisted (or newly set up) with the onward marked "don't know yet" — it has a
  // chain link but the onward shape is unconfirmed, so it needs clarifying rather
  // than a from-scratch chain setup. Critique #128.
  chainSetupPending: boolean;
  search: string;
};

// Internal staff (admin / SP / superadmin, scope "all" or "assigned") only
// progress OUTSOURCED files, so the workspace hides purely self-managed chains
// from them — those are the agency's own to run. Agency users (scope "agency")
// see all of their files, self-managed and outsourced alike.
function serviceTypeFilter(scope: AccessScope) {
  return scope.kind === "agency" ? {} : { serviceType: ServiceType.outsourced };
}

// `ownerUserId` narrows to a single agent's own files — passed for an agency
// negotiator without see-all, so the chains workspace honours the per-member
// "Own files / All files" setting exactly like the All Files + Hub lists do
// (resolveAgentVisibility). "Own" = files I agreed (agentUserId) OR am assigned
// to progress (assignedUserId), so an in-house progressor's book shows under
// "Just mine" too. Omitted (undefined) = no narrowing beyond the scope.
export async function listChainsForScope(scope: AccessScope, ownerUserId?: string | null): Promise<ChainsWorkspaceChain[]> {
  const ourTxns = await prisma.propertyTransaction.findMany({
    where: { AND: [scopeTransactionWhere(scope), { status: { in: CHAINS_LIVE_STATUSES }, chainLinkId: { not: null }, ...serviceTypeFilter(scope), ...(ownerUserId ? { OR: [{ agentUserId: ownerUserId }, { assignedUserId: ownerUserId }] } : {}) }] },
    select: {
      id: true,
      agencyId: true,
      propertyAddress: true,
      createdAt: true,
      photoStoragePath: true,
      agency: { select: { name: true } },
      chainLink: { select: { chainId: true } },
    },
  });
  const ourTxIds = new Set(ourTxns.map((t) => t.id));
  const ourTxById = new Map(ourTxns.map((t) => [t.id, t]));
  const chainIds = [...new Set(ourTxns.map((t) => t.chainLink?.chainId).filter((x): x is string => !!x))];
  if (chainIds.length === 0) return [];

  const chains = await prisma.propertyChain.findMany({
    where: { id: { in: chainIds } },
    select: {
      id: true,
      name: true,
      // Per-side completeness marks (private). Used to light the card's chain
      // line green for the viewer's own side only; see the complete compute below.
      completions: { select: { sideKey: true, topConfirmedLinkId: true } },
      links: {
        orderBy: [{ branchKey: "asc" }, { position: "asc" }],
        select: {
          id: true,
          transactionId: true,
          branchKey: true,
          position: true,
          forkFromLinkId: true,
          inviteStatus: true,
          stubPropertyAddress: true,
          stubAgencyName: true,
          stubAgentEmail: true,
          claimedBy: { select: { name: true, firmName: true } },
          transaction: { select: { id: true, propertyAddress: true, status: true } },
        },
      },
    },
  });

  // Batch-sign our files' photos in one round trip; unsigned/absent paths fall
  // back to the house illustration in PropertyThumb.
  const { getSignedUrlMap } = await import("@/lib/supabase-storage");
  const photoMap = await getSignedUrlMap(
    ourTxns.map((t) => t.photoStoragePath),
    3600,
  ).catch(() => new Map<string, string>());

  return chains
    .map((chain) => {
      // Canonical status per link (the SAME derivation getChainLinkStatus gives
      // the drawer) — so "connected" and "to invite" counts always agree with it.
      // Viewer id is irrelevant here (we only branch on claimed vs the unclaimed
      // kinds), so pass a blank id.
      const withStatus = chain.links.map((l) => ({
        l,
        claimed: l.transactionId != null,
        statusKind: getChainLinkStatus(
          { transactionId: l.transactionId, claimedByUserId: null, stubAgentEmail: l.stubAgentEmail, inviteStatus: l.inviteStatus },
          "",
        ).kind,
      }));

      // Whole-chain counts (spine + onward branches) — these match the drawer's
      // claim rate ("1 of 7") and its "N agents ready to invite" total.
      const totalLinks = chain.links.length;
      const claimedCount = withStatus.filter((x) => x.claimed).length;
      const needsInviteCount = withStatus.filter((x) => x.statusKind === "unclaimed_unsent").length;
      const bouncedCount = withStatus.filter((x) => x.statusKind === "bounced").length;
      const declinedCount = withStatus.filter((x) => x.statusKind === "declined").length;
      const ourFileCount = chain.links.filter(
        (l) => l.transactionId != null && ourTxIds.has(l.transactionId),
      ).length;

      // The SPINE is the main vertical ladder (branchKey ""), sorted position asc
      // (top→bottom). Onward purchases sit on branches forking off it.
      const spine = withStatus
        .filter((x) => (x.l.branchKey ?? "") === "")
        .sort((a, b) => a.l.position - b.l.position);
      const spineLen = spine.length;

      // Anchor "you" to a spine file in our scope first (so position is a real
      // spine position), then any claimed-in-scope, then any claimed link.
      const anchorTxId =
        spine.find((x) => x.claimed && ourTxIds.has(x.l.transactionId!))?.l.transactionId
        ?? withStatus.find((x) => x.claimed && ourTxIds.has(x.l.transactionId!))?.l.transactionId
        ?? withStatus.find((x) => x.claimed)?.l.transactionId
        ?? "";

      // Display level: bottom of chain = 1, counting up (displayChainPosition).
      // spine is position asc (top→bottom), so level = spineLen - index.
      const spineLevelByLinkId = new Map<string, number>();
      spine.forEach((x, i) => spineLevelByLinkId.set(x.l.id, spineLen - i));

      const spineNodes: ChainMiniNode[] = spine
        .map((x) => ({
          level: spineLevelByLinkId.get(x.l.id)!,
          statusKind: x.statusKind,
          isOurs: x.l.transactionId != null && x.l.transactionId === anchorTxId,
        }))
        .sort((a, b) => a.level - b.level);

      // Onward branches forking off a spine node (one level deep — the card's
      // scope). Group by branchKey; a branch's bottom link carries forkFromLinkId.
      const branchGroups = new Map<string, typeof withStatus>();
      for (const x of withStatus) {
        const bk = x.l.branchKey ?? "";
        if (bk === "") continue;
        const arr = branchGroups.get(bk);
        if (arr) arr.push(x);
        else branchGroups.set(bk, [x]);
      }
      const branchNodes: ChainMiniBranch[] = [];
      for (const group of branchGroups.values()) {
        const forkFromId = group.find((x) => x.l.forkFromLinkId)?.l.forkFromLinkId ?? null;
        const forkLevel = forkFromId ? spineLevelByLinkId.get(forkFromId) : undefined;
        if (forkLevel === undefined) continue; // forks off a branch (nested) — the drawer shows these
        const bottomUp = group.slice().sort((a, b) => b.l.position - a.l.position);
        branchNodes.push({
          forkLevel,
          nodes: bottomUp.map((x, i) => ({
            level: forkLevel + 1 + i,
            statusKind: x.statusKind,
            isOurs: x.l.transactionId != null && x.l.transactionId === anchorTxId,
          })),
        });
      }

      const anchorLevel = spineNodes.find((n) => n.isOurs)?.level ?? null;
      const spineAbove = anchorLevel != null ? spineNodes.filter((n) => n.level > anchorLevel).length : 0;
      const spineBelow = anchorLevel != null ? spineNodes.filter((n) => n.level < anchorLevel).length : 0;
      const branchLinkCount = totalLinks - spineLen;

      const ours = anchorTxId ? ourTxById.get(anchorTxId) : undefined;
      const ourPhotoUrl = ours?.photoStoragePath ? photoMap.get(ours.photoStoragePath) ?? null : null;

      // Completeness for OUR side only (the same per-side mark the pill/drawer
      // use). Complete = our side has confirmed the current top spine link AND no
      // sale in the chain has withdrawn. Lights this card's chain line green.
      const topSpineLinkId = spine.length ? spine[0].l.id : null; // spine is position asc → [0] is the top
      const anyWithdrawn = chain.links.some((l) => l.transaction?.status === "withdrawn");
      const ourTxInChain = chain.links.map((l) => l.transactionId).find((id) => !!id && ourTxIds.has(id));
      const ourAgencyId = ourTxInChain ? ourTxById.get(ourTxInChain)?.agencyId ?? null : null;
      const ourSideKey = ourAgencyId ? agencySideKey(ourAgencyId) : null;
      const complete =
        !!ourSideKey && !!topSpineLinkId && !anyWithdrawn &&
        chain.completions.some((c) => c.sideKey === ourSideKey && c.topConfirmedLinkId === topSpineLinkId);

      const searchParts: (string | null | undefined)[] = [
        ours?.propertyAddress,
        ours?.agency?.name,
        chain.name,
        ...chain.links.map((l) => l.transaction?.propertyAddress ?? l.stubPropertyAddress),
        ...chain.links.map((l) => l.claimedBy?.firmName ?? l.claimedBy?.name),
        ...chain.links.map((l) => l.stubAgencyName),
      ];

      return {
        chainId: chain.id,
        openTransactionId: anchorTxId,
        length: totalLinks,
        ourPosition: anchorLevel,
        // Everything up the chain is "above": spine links above us + every onward
        // branch (all onward purchases). "Below" is only the spine beneath us.
        linksAbove: spineAbove + branchLinkCount,
        linksBelow: spineBelow,
        agentsConnected: claimedCount,
        needsInviteCount,
        bouncedCount,
        declinedCount,
        ourFileCount,
        complete,
        spine: spineNodes,
        branches: branchNodes,
        ourAddress: ours?.propertyAddress ?? null,
        ourPhotoUrl,
        ourAgencyName: ours?.agency?.name ?? null,
        saleAgreedAt: ours?.createdAt.toISOString() ?? null,
        chainName: chain.name,
        search: searchParts.filter(Boolean).join(" ").toLowerCase(),
      };
    })
    .filter((c) => c.openTransactionId);
}

// One "check-in" row: a CLAIMED sale in the viewer's chains that isn't theirs —
// another agent's file. Drives the chase-prioritisation list. (critique 2026-10-02)
export type CheckInRow = {
  linkId: string;
  transactionId: string | null;   // the neighbour's claimed file; null for a stub
  ourTransactionId: string | null; // our own file in this chain — the log's context
  address: string;
  agentName: string | null; // the agent to chase (claiming agent, else the stub agent)
  firmName: string | null;
  agentEmail: string | null; // claiming agent's email, else the stub's — for "Contact the agent"
  agentPhone: string | null; // claiming agent's phone, else the stub's
  claimed: boolean;
  progressPercent: number | null; // claimed + cross-agency-safe; null for a stub
  photoUrl: string | null;        // signed node photo (claimed file, else stub photo)
  // Our OWN side's latest chase-log entry on this node — the "Last update …" line.
  // Private to us (never the neighbour). Null = we've not logged anything yet.
  lastUpdateAt: string | null;   // ISO (= history[0]; kept for the inline "Last update" line)
  lastUpdateBody: string | null;
  // Who logged/confirmed the latest line, for the avatar + name (critique #286).
  // authorImage null → the tinted SVG fallback (ContactAvatar).
  lastUpdateAuthorName: string | null;
  lastUpdateAuthorImage: string | null;
  // Confirmer role (vendor/purchaser) when a client self-confirmed a bridged
  // onward/related step — drives the side-tinted avatar. Null for agent lines.
  lastUpdateAuthorRole: string | null;
  // Our full private update trail on this node (our team side only), newest first.
  // Powers the inline "last update" reveal. Each entry carries its own author so
  // the expanded list matches the collapsed line (avatar + sentence + date).
  // Capped at the 30 most recent entries loaded.
  history: Array<{ at: string; body: string; authorName: string | null; authorImage: string | null; authorRole: string | null }>;
  // Our side's "Confirm progress" marks on this node (critique #235) — step keys
  // from lib/chain/check-in-steps.ts. Private to us, like the entries.
  steps: string[];
  chainId: string;
  chainName: string | null;
  // ALL of our own files' addresses in this chain (group header context) — an
  // agency can have more than one sale in the same chain. First entry belongs
  // to the file that also provides ourTransactionId / the team side key.
  ourAddresses: string[];
};

// Check-ins: every claimed sale in the viewer's chains owned by ANOTHER agency,
// as a "who do I chase next" list, sorted least-recently-touched first. Reuses
// the listChainsForScope pattern (our chained files → their chains → that
// chain's links) then keeps only the links that aren't ours.
export async function listCheckInsForScope(scope: AccessScope, ownerUserId?: string | null): Promise<CheckInRow[]> {
  // Once our own sale in a chain has exchanged we stop caring about chasing the
  // rest of that chain, so an exchanged file no longer anchors a check-in group
  // (critique #298). exchangedAt is the canonical signal the push-to-exchange
  // surface already filters on. A chain with another, still-live sale of ours
  // keeps showing, anchored on that one.
  const ourTxns = await prisma.propertyTransaction.findMany({
    where: { AND: [scopeTransactionWhere(scope), { status: { in: CHAINS_LIVE_STATUSES }, exchangedAt: null, chainLinkId: { not: null }, ...serviceTypeFilter(scope), ...(ownerUserId ? { OR: [{ agentUserId: ownerUserId }, { assignedUserId: ownerUserId }] } : {}) }] },
    select: { id: true, agencyId: true, propertyAddress: true, chainLink: { select: { chainId: true } } },
  });
  const ourTxIds = new Set(ourTxns.map((t) => t.id));
  // Our own file in each chain, with its OWNING AGENCY. That agency is this chain's
  // team-side key: the notes we see are the ones logged by our team (us + whoever
  // progresses the file), keyed on this agency. On an outsourced file, the agency
  // and its progressor share — they resolve to the same key. (#chain-checkins)
  // An agency can have several sales in the same chain — keep every one. The
  // first entry anchors ourTransactionId and the side key; the full address
  // list feeds the group header ("Your sales: …").
  const ourTxByChain = new Map<string, Array<{ txId: string; agencyId: string; address: string }>>();
  for (const t of ourTxns) {
    if (!t.chainLink?.chainId) continue;
    const list = ourTxByChain.get(t.chainLink.chainId) ?? [];
    list.push({ txId: t.id, agencyId: t.agencyId, address: t.propertyAddress });
    ourTxByChain.set(t.chainLink.chainId, list);
  }
  const chainIds = [...ourTxByChain.keys()];
  if (chainIds.length === 0) return [];

  const chains = await prisma.propertyChain.findMany({
    where: { id: { in: chainIds } },
    select: {
      id: true,
      name: true,
      // EVERY node, claimed or stub — our whole "who's in my chains" working list.
      links: {
        select: {
          id: true,
          transactionId: true,
          stubPropertyAddress: true,
          stubAgentName: true,
          stubAgencyName: true,
          stubAgentEmail: true,
          stubAgentPhone: true,
          stubPhotoStoragePath: true,
          claimedBy: { select: { name: true, firmName: true, email: true, phone: true } },
          transaction: {
            select: {
              id: true, propertyAddress: true, photoStoragePath: true, activeBuyerRoundId: true,
              milestoneCompletions: { select: { state: true, eventDate: true, completedAt: true, reconciledAtClaim: true, buyerRoundId: true, milestoneDefinition: { select: { code: true, weight: true } } } },
            },
          },
          // Recent chase-log entries newest-first; we pick the latest one tagged to
          // THIS chain's team side key below (a neighbour's own notes are skipped).
          entries: {
            orderBy: { createdAt: "desc" },
            take: 30,
            select: { body: true, createdAt: true, authorSideKey: true, authorName: true, authorId: true, authorRole: true },
          },
          // Confirm-progress marks; filtered to our side key below (#235).
          stepMarks: { select: { stepKey: true, sideKey: true } },
        },
      },
    },
  });

  // Resolve the latest-entry authors' avatars (User.image) for the "Last update"
  // line (critique #286). authorId has no FK, so look them up explicitly; a null
  // image falls back to the tinted SVG in the UI.
  const authorIds = [...new Set(chains.flatMap((c) => c.links.flatMap((l) => l.entries.map((e) => e.authorId).filter((x): x is string => !!x))))];
  const authorImageById = new Map<string, string | null>();
  if (authorIds.length) {
    const { getAvatarPublicUrl } = await import("@/lib/supabase-storage");
    const authors = await prisma.user.findMany({ where: { id: { in: authorIds } }, select: { id: true, image: true } }).catch(() => []);
    for (const a of authors) authorImageById.set(a.id, a.image ? getAvatarPublicUrl(a.image) : null);
  }

  const rows: CheckInRow[] = [];
  const photoPaths: string[] = [];
  for (const chain of chains) {
    const ours = ourTxByChain.get(chain.id) ?? [];
    const our = ours[0] ?? null;
    const ourTxId = our?.txId ?? null;
    const sideKey = our ? agencySideKey(our.agencyId) : null;
    for (const l of chain.links) {
      // Exclude our own nodes; everything else (neighbours + stubs) is a check-in.
      if (l.transactionId && ourTxIds.has(l.transactionId)) continue;
      const claimed = !!l.transactionId && !!l.transaction;
      const address = l.transaction?.propertyAddress ?? l.stubPropertyAddress ?? "Address not shared";
      const photoPath = l.transaction?.photoStoragePath ?? l.stubPhotoStoragePath ?? null;
      if (photoPath) photoPaths.push(photoPath);
      // Entries belonging to OUR team (this chain's side key), newest first.
      const ourEntries = sideKey ? l.entries.filter((e) => e.authorSideKey === sideKey) : [];
      const latest = ourEntries[0] ?? null;
      rows.push({
        linkId: l.id,
        transactionId: l.transactionId ?? null,
        ourTransactionId: ourTxId,
        address,
        agentName: l.claimedBy?.name ?? l.stubAgentName ?? null,
        firmName: l.claimedBy?.firmName ?? l.stubAgencyName ?? null,
        agentEmail: l.claimedBy?.email ?? l.stubAgentEmail ?? null,
        agentPhone: l.claimedBy?.phone ?? l.stubAgentPhone ?? null,
        claimed,
        progressPercent: claimed && l.transaction ? computeWeightedProgress(l.transaction.milestoneCompletions, l.transaction.activeBuyerRoundId) : null,
        photoUrl: photoPath, // swapped for a signed URL below
        lastUpdateAt: latest?.createdAt.toISOString() ?? null,
        lastUpdateBody: latest?.body ?? null,
        lastUpdateAuthorName: latest?.authorName ?? null,
        lastUpdateAuthorImage: latest?.authorId ? authorImageById.get(latest.authorId) ?? null : null,
        lastUpdateAuthorRole: latest?.authorRole ?? null,
        history: ourEntries.map((e) => ({
          at: e.createdAt.toISOString(),
          body: e.body,
          authorName: e.authorName ?? null,
          authorImage: e.authorId ? authorImageById.get(e.authorId) ?? null : null,
          authorRole: e.authorRole ?? null,
        })),
        steps: sideKey ? l.stepMarks.filter((m) => m.sideKey === sideKey).map((m) => m.stepKey) : [],
        chainId: chain.id,
        chainName: chain.name,
        ourAddresses: ours.map((o) => o.address),
      });
    }
  }

  // Sign the node photos in one round trip.
  if (photoPaths.length) {
    const { getSignedUrlMap } = await import("@/lib/supabase-storage");
    const map = await getSignedUrlMap([...new Set(photoPaths)]);
    for (const r of rows) r.photoUrl = r.photoUrl ? map.get(r.photoUrl) ?? null : null;
  } else {
    for (const r of rows) r.photoUrl = null;
  }

  // Least-recently-updated first (our own last chase-log entry). A node we've
  // never logged sorts to the very top — the quietest, longest-unchased. ISO
  // strings compare chronologically; nulls float to the top.
  rows.sort((a, b) => {
    const ka = a.lastUpdateAt, kb = b.lastUpdateAt;
    if (!ka && !kb) return 0;
    if (!ka) return -1;
    if (!kb) return 1;
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  return rows;
}

// Nav badge: live sales that still need chain setup — no chain linked and not
// yet confirmed "no chain needed". (The stale-confirmation "resurfaced" edge is
// omitted for the count; the queue itself handles it.)
export async function countChainsNeedsSetup(scope: AccessScope, ownerUserId?: string | null): Promise<number> {
  return prisma.propertyTransaction.count({
    where: {
      AND: [
        scopeTransactionWhere(scope),
        { status: { in: CHAINS_LIVE_STATUSES }, noChainNeededAt: null, ...serviceTypeFilter(scope), ...(ownerUserId ? { OR: [{ agentUserId: ownerUserId }, { assignedUserId: ownerUserId }] } : {}) },
        // No chain yet, OR in a chain but the onward's unconfirmed (#128).
        { OR: [{ chainLinkId: null }, { chainSetupPending: true }] },
      ],
    },
  });
}

export async function listNoChainSalesForScope(scope: AccessScope, ownerUserId?: string | null): Promise<NoChainSale[]> {
  const rows = await prisma.propertyTransaction.findMany({
    where: { AND: [
      scopeTransactionWhere(scope),
      { status: { in: CHAINS_LIVE_STATUSES }, ...serviceTypeFilter(scope), ...(ownerUserId ? { OR: [{ agentUserId: ownerUserId }, { assignedUserId: ownerUserId }] } : {}) },
      // No chain yet, OR in a chain but the onward's unconfirmed (#128) — both
      // read as "needs clarifying" on the chains page.
      { OR: [{ chainLinkId: null }, { chainSetupPending: true }] },
    ] },
    select: {
      id: true,
      propertyAddress: true,
      status: true,
      createdAt: true,
      photoStoragePath: true,
      purchaseType: true,
      clientFirstTimeBuyer: true,
      noChainNeededAt: true,
      chainSetupPending: true,
      agency: { select: { name: true } },
    },
    // Oldest first — a sale that's been sitting without a chain the longest is
    // the one most in need of setting up, so it surfaces at the top.
    orderBy: { createdAt: "asc" },
  });
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);

  // The seller's "are you buying onward?" answer (portal → Information → Onward).
  // true / false = answered; absent (no row) = not answered yet.
  const moveInfos = await prisma.clientMoveInfo.findMany({
    where: { transactionId: { in: ids }, side: "vendor" },
    select: { transactionId: true, buyingOnward: true },
  });
  const onwardByTx = new Map<string, boolean | null>();
  for (const m of moveInfos) onwardByTx.set(m.transactionId, m.buyingOnward);

  const { getSignedUrlMap } = await import("@/lib/supabase-storage");
  const photoMap = await getSignedUrlMap(
    rows.map((r) => r.photoStoragePath),
    3600,
  ).catch(() => new Map<string, string>());

  const mapped = rows.map((r) => {
    const buyerPosition = computeBuyerPosition(r.purchaseType, r.clientFirstTimeBuyer);
    const onward = onwardByTx.has(r.id) ? onwardByTx.get(r.id)! : undefined;
    // Buyer is chain-free (nothing below) AND seller not buying onward (nothing
    // above) → genuinely no chain required. Grounded in existing fields only.
    const buyerChainFree = r.purchaseType === "cash_buyer" || r.clientFirstTimeBuyer === true;
    const noChainRequired = buyerChainFree && onward === false;
    const confirmed = r.noChainNeededAt != null;
    // A stale confirmation: we marked "no chain", but the client has since said
    // they ARE buying onward. Put it back in the queue, flagged.
    const resurfaced = confirmed && onward === true;
    // Not answered yet (no vendor move-info row) — we can't auto-suggest.
    const awaitingClientOnward = onward === undefined;
    const photoUrl = r.photoStoragePath ? photoMap.get(r.photoStoragePath) ?? null : null;
    return {
      transactionId: r.id,
      address: r.propertyAddress,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      photoUrl,
      agencyName: r.agency?.name ?? null,
      buyerPosition,
      noChainRequired,
      noChainConfirmedAt: r.noChainNeededAt ? r.noChainNeededAt.toISOString() : null,
      resurfaced,
      awaitingClientOnward,
      chainSetupPending: r.chainSetupPending,
      search: [r.propertyAddress, r.agency?.name, buyerPosition].filter(Boolean).join(" ").toLowerCase(),
    };
  });

  // Oldest-first (from the query). The workspace splits confirmed vs unresolved.
  return mapped;
}
