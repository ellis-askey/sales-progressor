// lib/services/onward.ts
//
// Onward-Purchase Visibility arc — Stage 1 service layer.
//
// A seller's REPORTED onward-purchase progress, held on their own sale file (the
// OnwardTracker "shadow tracker"). The seller acts as the BUYER on their onward,
// so we track the purchaser-side (PM) steps only. Availability/ordering is
// computed here on read from the real DIRECT_PREREQUISITES chain + the exchange
// gate — we do NOT store per-step state, only the confirmed rows (presence of a
// row = reported complete).
//
// Everything here is second-hand ("reported"); it is never exposed across the
// agency boundary (Q6) and never treated as authoritative chain data (Q7).
// Full spec + decisions: docs/active/onward-visibility/00-discovery.md.
//
// Callers (server actions) MUST perform the multi-tenant scope check (Law 7)
// before invoking any function here — this module is scope-agnostic.

import { prisma } from "@/lib/prisma";
import { DIRECT_PREREQUISITES, RETIRED_ENQUIRY_CODES } from "@/lib/milestone-prerequisites";
import { computeAutoNrCodes } from "@/lib/milestone-auto-nr";
import { isSameProgressingTeam } from "@/lib/services/progressing-team";
import { agencySideKey } from "@/lib/chain/intel";
import { checkInStepForMilestone, onwardCheckInLine } from "@/lib/chain/onward-checkin-bridge";
import { CHECK_IN_STEPS } from "@/lib/chain/check-in-steps";
import type { Prisma, Tenure, PurchaseType, OnwardConfirmSource, OnwardTrackerStatus, OnwardTrackerKind, MilestoneSide } from "@prisma/client";

// Direction config — the ONE tracker runs in two directions (Law 4, reuse not
// duplicate): a seller's onward PURCHASE (the link ABOVE, purchaser/PM steps)
// and a buyer's related SALE (the link BELOW, vendor/VM steps). Everything that
// differs between the two directions lives here; the rest of the module reads
// `dir`. Defaulting every function to `onward_purchase` keeps the seller flow
// byte-for-byte unchanged.
type Direction = {
  side: MilestoneSide;              // which milestone side's steps we track
  prefix: "PM" | "VM";             // in-scope prereq prefix (others = out of scope)
  gateCode: string;                 // the exchange gate step (starts locked)
  exchangeCode: string;             // the "exchanged" step
  completionCode: string;           // the "completed" step
  surveyCodes: readonly string[];   // opt-out survey pair (purchaser only)
  mortgageCodes: readonly string[]; // mortgage back-fill trio (purchaser only)
  requiresPurchaseType: boolean;    // onward has a buying axis; a related SALE has only tenure
  // Our own milestone that must complete before the tracked sale's completion
  // can be reported. Onward: our own completion (VM20) funds the chain upward, so
  // the onward can't complete before us. Related sale: none — Option A, it
  // completes before/with our purchase and we don't gate it.
  completionGateOurCode: string | null;
};

// Exported for unit tests. The two FAR-side kinds mirror their near sibling but
// flip to the OTHER milestone side: an onward purchase's SELLER (vendor/VM), and
// a related sale's BUYER (purchaser/PM). Same gates/cascade as a normal sale —
// the far side behaves identically, just tracked from the agent's second-hand
// knowledge. See docs/active/chain-far-side/SPEC.md.
export const DIRECTION: Record<OnwardTrackerKind, Direction> = {
  onward_purchase: {
    side: "purchaser", prefix: "PM",
    gateCode: "PM25", exchangeCode: "PM26", completionCode: "PM27",
    surveyCodes: ["PM9", "PM10"], mortgageCodes: ["PM5", "PM6", "PM11"],
    completionGateOurCode: "VM20", requiresPurchaseType: true,
  },
  related_sale: {
    side: "vendor", prefix: "VM",
    gateCode: "VM18", exchangeCode: "VM19", completionCode: "VM20",
    surveyCodes: [], mortgageCodes: [],
    completionGateOurCode: null, requiresPurchaseType: false,
  },
  // FAR side of the onward purchase: the seller of the property our seller is
  // buying. Vendor/VM steps. Completion still gated on our own VM20 (the chain
  // completes as one), matching the near onward side.
  onward_purchase_seller: {
    side: "vendor", prefix: "VM",
    gateCode: "VM18", exchangeCode: "VM19", completionCode: "VM20",
    surveyCodes: [], mortgageCodes: [],
    completionGateOurCode: "VM20", requiresPurchaseType: false,
  },
  // FAR side of the related sale: the buyer of the home our buyer is selling.
  // Purchaser/PM steps, with the buying axis (purchaseType), like a normal buyer.
  related_sale_buyer: {
    side: "purchaser", prefix: "PM",
    gateCode: "PM25", exchangeCode: "PM26", completionCode: "PM27",
    surveyCodes: ["PM9", "PM10"], mortgageCodes: ["PM5", "PM6", "PM11"],
    completionGateOurCode: null, requiresPurchaseType: true,
  },
};

// FAR-side kind → its NEAR sibling (same property). The UI pre-fills the far
// side's tenure from the sibling so the agent never re-enters it.
export const NEAR_SIBLING: Partial<Record<OnwardTrackerKind, OnwardTrackerKind>> = {
  onward_purchase_seller: "onward_purchase",
  related_sale_buyer: "related_sale",
};

// Both-directions sibling pairing (same property, the OTHER side). Setting up one
// side copies the tenure across so the sibling auto-sets-up: a vendor-side sibling
// needs only tenure (fully ready), a purchaser-side sibling still needs its method.
export const SIBLING_KIND: Record<OnwardTrackerKind, OnwardTrackerKind> = {
  onward_purchase: "onward_purchase_seller",
  onward_purchase_seller: "onward_purchase",
  related_sale: "related_sale_buyer",
  related_sale_buyer: "related_sale",
};

// A read-only "due" countdown for an actionable step: it starts when the step's
// prerequisite was confirmed and is "due" that step's grace days later. Purely a
// visual signal — nothing is scheduled or sent off it.
export type StepDueTimer = {
  startedAt: string; // ISO — when the countdown began (prerequisite confirmed)
  dueAt: string; // ISO — startedAt + this step's grace days
};

export type OnwardStepView = {
  code: string;
  name: string;
  eventDateRequired: boolean;
  isComplete: boolean;
  isAvailable: boolean; // prereqs satisfied → can be reported now. false = locked.
  eventDate: string | null; // ISO (yyyy-mm-dd) if a real date was reported
  // Survey/valuation extras, captured only when the linked sale is the agency's
  // own file (see OnwardTrackerView.isOwnAgencyFile). null everywhere else.
  keyCollectionRequired: boolean | null; // PM6/PM9: keys collected from the branch
  bookedSurveyorName: string | null; // PM9: which surveyor firm
  source: OnwardConfirmSource | null;
  confirmedByName: string | null;
  confirmedAt: string | null; // ISO
  // Present only on an actionable step (available, not complete) that has both a
  // dated prerequisite AND a grace figure in the file's chase-rule snapshot. The
  // non-chaseable exchange/completion tail has no grace, so it carries no timer.
  dueTimer?: StepDueTimer | null;
};

export type OnwardTrackerView = {
  exists: boolean;
  status: OnwardTrackerStatus | null;
  tenure: Tenure | null;
  purchaseType: PurchaseType | null;
  isShareOfFreehold: boolean;
  // The related / onward property's address (free text). When set, inbound mail
  // naming this property auto-files onto the sale file (mail matcher reads it).
  relatedPropertyAddress: string | null;
  typeFactsSet: boolean; // both tenure + purchaseType present
  steps: OnwardStepView[]; // empty until typeFactsSet
  completeCount: number;
  applicableCount: number;
  surveySkipped: boolean; // seller opted out of the survey (mirrors the buyer skip)
  // True when the onward/related sale is the agency's OWN file (linked to a real
  // transaction in the same agency). Gates the key-collection + surveyor-firm
  // capture — meaningless on another agency's listing or a neighbour's far side.
  isOwnAgencyFile: boolean;
  // True when the adjacent sale (the onward above / related below) has been
  // claimed by a DIFFERENT agency — another agent now owns and progresses it, so
  // the reported tracker here is read-only and there's nothing for this agent to
  // set up, even if a tracker row was never opened. A same-agency claim keeps the
  // tracker (we run both sides). Critique 2026-10-01.
  neighbourClaimedByOther: boolean;
};

// The survey pair a seller can opt out of, mirroring the buyer's manual skip
// (PM9 book survey cascades to PM10 survey report).
export const ONWARD_SURVEY_CODES = ["PM9", "PM10"] as const;

type PurchaserDef = {
  code: string;
  name: string;
  orderIndex: number;
  blocksExchange: boolean;
  eventDateRequired: boolean;
};

// A prereq is satisfied for the tracker if: it's a confirmed in-scope step, it's
// auto-not-required for this tracker's type facts, OR it's an out-of-scope code
// (the other milestone side). The tracker only holds ONE side, so the tracked
// sale's other-side steps (e.g. onward VM9 gating PM12, or a related sale's PM
// steps) are outside our scope and treated as satisfied.
function makeIsSatisfied(confirmed: Set<string>, autoNr: Set<string>, prefix: string) {
  return (prereqCode: string): boolean => {
    if (!prereqCode.startsWith(prefix)) return true;
    if (autoNr.has(prereqCode)) return true;
    return confirmed.has(prereqCode);
  };
}

// Pure availability computation over the reported-complete set. Exported for
// unit-testing and for Stage 3's claim-time pre-fill mapping.
export function computeOnwardStepAvailability(
  defs: PurchaserDef[],
  autoNr: Set<string>,
  confirmed: Set<string>,
  dir: Direction = DIRECTION.onward_purchase,
): Map<string, boolean> {
  const applicable = defs.filter((d) => !autoNr.has(d.code));
  const isComplete = (code: string) => confirmed.has(code);
  const isSatisfied = makeIsSatisfied(confirmed, autoNr, dir.prefix);
  const gateBlockers = applicable.filter(
    (d) => d.blocksExchange && d.code !== dir.gateCode,
  );

  const out = new Map<string, boolean>();
  for (const d of applicable) {
    if (isComplete(d.code)) {
      out.set(d.code, true);
      continue;
    }
    if (d.code === dir.gateCode) {
      out.set(d.code, gateBlockers.every((b) => isComplete(b.code)));
      continue;
    }
    const prereqs = DIRECT_PREREQUISITES[d.code] ?? [];
    out.set(d.code, prereqs.every(isSatisfied));
  }
  return out;
}

// Grace days per milestone code from a file's chaseRuleSnapshot (the same
// per-step timings reminders use: the agency's own on self-managed files, our
// platform defaults on outsourced, captured at file creation so it never applies
// retrospectively). Codes absent from the snapshot (the non-chaseable
// exchange/completion tail) simply don't appear — those steps get no timer.
function graceDaysFromSnapshot(snapshot: unknown): Map<string, number> {
  const m = new Map<string, number>();
  if (snapshot && typeof snapshot === "object") {
    for (const [code, rule] of Object.entries(snapshot as Record<string, unknown>)) {
      const g = (rule as { graceDays?: unknown } | null)?.graceDays;
      if (typeof g === "number" && Number.isFinite(g)) m.set(code, g);
    }
  }
  return m;
}

// Due-timer per actionable step. A step starts counting the moment its
// prerequisite is confirmed (prefer the real event date, else the recorded-at
// date) and is due that step's grace days later. A step whose prerequisites are
// all already satisfied with no dated one to anchor on — chiefly the first step
// of a fresh tracker — falls back to when tracking was set up (fallbackAnchor),
// so the next-up step always shows a live countdown. No grace in the snapshot →
// no timer (we never invent a date). Pure over the view's own steps; exported
// for unit testing.
export function computeStepDueTimers(
  steps: OnwardStepView[],
  graceDaysByCode: Map<string, number>,
  fallbackAnchor?: Date | null,
): Map<string, StepDueTimer> {
  const byCode = new Map(steps.map((s) => [s.code, s]));
  const fallbackMs =
    fallbackAnchor && !Number.isNaN(fallbackAnchor.getTime()) ? fallbackAnchor.getTime() : null;
  const out = new Map<string, StepDueTimer>();
  for (const s of steps) {
    if (s.isComplete || !s.isAvailable) continue;
    const grace = graceDaysByCode.get(s.code);
    if (grace == null) continue; // non-chaseable tail → no fuse
    let anchor: number | null = null;
    for (const p of DIRECT_PREREQUISITES[s.code] ?? []) {
      const row = byCode.get(p);
      if (!row || !row.isComplete) continue;
      const when = row.eventDate ?? row.confirmedAt;
      if (!when) continue;
      const t = new Date(when).getTime();
      if (Number.isNaN(t)) continue;
      if (anchor == null || t > anchor) anchor = t;
    }
    if (anchor == null) anchor = fallbackMs; // first step of a fresh tracker
    if (anchor == null) continue; // still nothing to anchor on → no fuse
    out.set(s.code, {
      startedAt: new Date(anchor).toISOString(),
      dueAt: new Date(anchor + grace * 86_400_000).toISOString(),
    });
  }
  return out;
}

async function loadDefs(side: MilestoneSide, db: Prisma.TransactionClient = prisma): Promise<PurchaserDef[]> {
  const defs = await db.milestoneDefinition.findMany({
    where: { side },
    orderBy: { orderIndex: "asc" },
    select: { code: true, name: true, orderIndex: true, blocksExchange: true, eventDateRequired: true },
  });
  return defs.filter((d) => !RETIRED_ENQUIRY_CODES.has(d.code));
}

const toISODate = (d: Date | null): string | null =>
  d ? d.toISOString().slice(0, 10) : null;

/**
 * Build the full onward-tracker view for a transaction. Returns `exists: false`
 * when no tracker has been opened. Caller must have already scope-checked the tx.
 */
export async function getOnwardTrackerView(
  transactionId: string,
  kind: OnwardTrackerKind = "onward_purchase",
  db: Prisma.TransactionClient = prisma,
): Promise<OnwardTrackerView> {
  const dir = DIRECTION[kind];
  const surveyOptOut = (codes: string[]) =>
    dir.surveyCodes.length > 0 && codes.includes(dir.surveyCodes[0]);
  const tracker = await db.onwardTracker.findUnique({
    where: { transactionId_kind: { transactionId, kind } },
    include: { steps: true },
  });

  // Whether the neighbour sale has been claimed by another agency — drives the
  // read-only slim-down, and is needed even when no tracker row exists.
  const neighbourClaimedByOther = await isAdjacentClaimedByOtherAgency(transactionId, kind, db);

  if (!tracker) {
    return {
      exists: false,
      status: null,
      tenure: null,
      purchaseType: null,
      isShareOfFreehold: false,
      relatedPropertyAddress: null,
      typeFactsSet: false,
      steps: [],
      completeCount: 0,
      applicableCount: 0,
      surveySkipped: false,
      isOwnAgencyFile: false,
      neighbourClaimedByOther,
    };
  }

  const typeFactsSet =
    tracker.tenure != null && (!dir.requiresPurchaseType || tracker.purchaseType != null);

  if (!typeFactsSet) {
    return {
      exists: true,
      status: tracker.status,
      tenure: tracker.tenure,
      purchaseType: tracker.purchaseType,
      isShareOfFreehold: tracker.isShareOfFreehold,
      relatedPropertyAddress: tracker.relatedPropertyAddress,
      typeFactsSet: false,
      steps: [],
      completeCount: 0,
      applicableCount: 0,
      surveySkipped: surveyOptOut(tracker.manualNrCodes),
      isOwnAgencyFile: false,
      neighbourClaimedByOther,
    };
  }

  const defs = await loadDefs(dir.side, db);
  // Auto-not-required (from tenure + how they're buying) plus anything the
  // seller manually opted out of (e.g. the survey).
  const autoNr = new Set<string>([
    ...computeAutoNrCodes(tracker.purchaseType, tracker.tenure),
    ...tracker.manualNrCodes,
  ]);
  const confirmedByCode = new Map(tracker.steps.map((s) => [s.milestoneCode, s]));
  const confirmedSet = new Set(confirmedByCode.keys());
  const availability = computeOnwardStepAvailability(defs, autoNr, confirmedSet, dir);

  // Resolve confirmer display names (agent = User.name, seller = Contact.name).
  const userIds = [...new Set(tracker.steps.map((s) => s.confirmedByUserId).filter(Boolean) as string[])];
  const contactIds = [...new Set(tracker.steps.map((s) => s.confirmedByContactId).filter(Boolean) as string[])];
  const [users, contacts] = await Promise.all([
    userIds.length ? db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } }) : Promise.resolve([]),
    contactIds.length ? db.contact.findMany({ where: { id: { in: contactIds } }, select: { id: true, name: true } }) : Promise.resolve([]),
  ]);
  const userName = new Map(users.map((u) => [u.id, u.name]));
  const contactName = new Map(contacts.map((c) => [c.id, c.name]));

  const applicable = defs.filter((d) => !autoNr.has(d.code));
  const steps: OnwardStepView[] = applicable.map((d) => {
    const row = confirmedByCode.get(d.code) ?? null;
    return {
      code: d.code,
      name: d.name,
      eventDateRequired: d.eventDateRequired,
      isComplete: row != null,
      isAvailable: availability.get(d.code) ?? false,
      eventDate: row ? toISODate(row.eventDate) : null,
      keyCollectionRequired: row?.keyCollectionRequired ?? null,
      bookedSurveyorName: row?.bookedSurveyorName ?? null,
      source: row?.source ?? null,
      confirmedByName: row
        ? row.source === "agent"
          ? userName.get(row.confirmedByUserId ?? "") ?? null
          : contactName.get(row.confirmedByContactId ?? "") ?? null
        : null,
      confirmedAt: row ? row.confirmedAt.toISOString() : null,
      dueTimer: null,
    };
  });

  // Read-only due-timers: grace from the file's chase-rule snapshot (same source
  // reminders use), anchored on each step's confirmed prerequisite. Computed here
  // so every consumer — the file view AND the view returned after a confirm/undo
  // — carries them consistently.
  const txRow = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { chaseRuleSnapshot: true },
  });
  let graceByCode = graceDaysFromSnapshot(txRow?.chaseRuleSnapshot);
  if (graceByCode.size === 0) {
    // Legacy file created before chaseRuleSnapshot existed: fall back to the live
    // platform default timings so the timer still works (new files carry their
    // own snapshot, which is what keeps it non-retrospective).
    const rules = await db.reminderRule.findMany({
      where: { isActive: true, targetMilestoneCode: { not: null } },
      select: { targetMilestoneCode: true, graceDays: true },
    });
    graceByCode = new Map(
      rules.map((r) => [r.targetMilestoneCode as string, r.graceDays]),
    );
  }
  const timers = computeStepDueTimers(steps, graceByCode, tracker.createdAt);
  for (const s of steps) s.dueTimer = timers.get(s.code) ?? null;

  const isOwnAgencyFile = await isLinkedSaleOwnAgency(transactionId, kind, db);

  return {
    exists: true,
    status: tracker.status,
    tenure: tracker.tenure,
    purchaseType: tracker.purchaseType,
    isShareOfFreehold: tracker.isShareOfFreehold,
    relatedPropertyAddress: tracker.relatedPropertyAddress,
    typeFactsSet: true,
    steps,
    completeCount: steps.filter((s) => s.isComplete).length,
    applicableCount: steps.length,
    surveySkipped: surveyOptOut(tracker.manualNrCodes),
    isOwnAgencyFile,
    neighbourClaimedByOther,
  };
}

// Is the onward/related sale this tracker mirrors actually the agency's OWN file?
// True only for a NEAR-side tracker whose adjacent chain link (onward = the link
// above, related = the link below) resolves to a real transaction in the SAME
// agency. Far-side trackers are the neighbour's own agent's side — never ours.
// Used to gate key-collection + surveyor-firm capture (see OnwardStepView).
// Resolve the chain-adjacent file that the SAME TEAM runs — the real onward
// purchase (link above) or related sale (link below) we hold ourselves. Returns
// its id, or null when the neighbour is a stub, someone else's, or not live.
// Team-aware via isSameProgressingTeam so it's solid across all three service
// models. The onward portal mirror renders this file's real steps in the side
// tab; see docs/active/onward-portal-mirror.md.
export async function resolveOwnOnwardFileId(
  transactionId: string,
  kind: OnwardTrackerKind,
  db: Prisma.TransactionClient = prisma,
): Promise<string | null> {
  // Only the near sides can be our own sale.
  if (kind !== "onward_purchase" && kind !== "related_sale") return null;
  const tx = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { agencyId: true, progressionBusinessId: true, serviceType: true, chainLinkId: true },
  });
  if (!tx?.chainLinkId) return null;
  const link = await db.chainLink.findUnique({
    where: { id: tx.chainLinkId },
    select: { position: true, chainId: true },
  });
  if (!link) return null;
  const adjacentPosition = kind === "onward_purchase" ? link.position - 1 : link.position + 1;
  const adjacent = await db.chainLink.findFirst({
    where: { chainId: link.chainId, position: adjacentPosition },
    select: {
      transaction: {
        select: { id: true, agencyId: true, progressionBusinessId: true, serviceType: true, status: true },
      },
    },
  });
  const other = adjacent?.transaction;
  if (!other?.id) return null;
  // Only a live file can stand in as the real steps.
  if (other.status !== "active" && other.status !== "on_hold") return null;
  return isSameProgressingTeam(tx, other) ? other.id : null;
}

async function isLinkedSaleOwnAgency(
  transactionId: string,
  kind: OnwardTrackerKind,
  db: Prisma.TransactionClient = prisma,
): Promise<boolean> {
  return (await resolveOwnOnwardFileId(transactionId, kind, db)) != null;
}

// Has the adjacent sale (onward above / related below) been claimed by ANOTHER
// agency? Resolves the same adjacency as isLinkedSaleOwnAgency but for all four
// kinds, and returns true only when the neighbour link points at a real
// transaction whose agency is NOT ours. When true, that agent owns the updates,
// so the reported tracker on this file is read-only and there's nothing to set
// up here — even if no tracker row was ever opened. A same-agency claim returns
// false (we run both sides, so the far-side tracker stays usable). Critique 2026-10-01.
async function isAdjacentClaimedByOtherAgency(
  transactionId: string,
  kind: OnwardTrackerKind,
  db: Prisma.TransactionClient = prisma,
): Promise<boolean> {
  const tx = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { agencyId: true, chainLinkId: true },
  });
  if (!tx?.chainLinkId) return false;
  const link = await db.chainLink.findUnique({
    where: { id: tx.chainLinkId },
    select: { position: true, chainId: true },
  });
  if (!link) return false;
  const isOnward = kind === "onward_purchase" || kind === "onward_purchase_seller";
  const adjacentPosition = isOnward ? link.position - 1 : link.position + 1;
  const adjacent = await db.chainLink.findFirst({
    where: { chainId: link.chainId, position: adjacentPosition },
    select: { transactionId: true, transaction: { select: { agencyId: true } } },
  });
  const adjAgency = adjacent?.transaction?.agencyId ?? null;
  // Claimed (has a real transaction) AND that transaction belongs to a different
  // agency. If our own agency has no id (internal staff) the file's agencyId is
  // null; an outsourced file carries the customer agency's id, so this still
  // distinguishes "someone else's claimed sale" correctly.
  return adjacent?.transactionId != null && adjAgency !== tx.agencyId;
}

/**
 * Toggle the seller's survey opt-out on their onward tracker. Mirrors the
 * buyer's manual survey skip: marks the survey pair (PM9 + PM10) not-required
 * and clears any confirmations for them; passing skipped=false restores them.
 */
export async function setOnwardSurveySkipped(
  transactionId: string,
  skipped: boolean,
  kind: OnwardTrackerKind = "onward_purchase",
): Promise<void> {
  const dir = DIRECTION[kind];
  if (dir.surveyCodes.length === 0) return; // a related sale has no survey step
  const tracker = await prisma.onwardTracker.findUnique({
    where: { transactionId_kind: { transactionId, kind } },
    select: { id: true, status: true, manualNrCodes: true },
  });
  if (!tracker || tracker.status === "superseded") return;
  const set = new Set(tracker.manualNrCodes);
  for (const c of dir.surveyCodes) { if (skipped) set.add(c); else set.delete(c); }
  await prisma.onwardTracker.update({ where: { id: tracker.id }, data: { manualNrCodes: [...set] } });
  if (skipped) {
    await prisma.onwardStepConfirmation.deleteMany({
      where: { trackerId: tracker.id, milestoneCode: { in: [...dir.surveyCodes] } },
    });
  }
}

// ── Stage 4: lifecycle (manual) ──────────────────────────────────────────────

/**
 * "I'm no longer buying onward." Retire the tracker but keep its data, so an
 * accidental tap can be undone with reactivate. Never touches a superseded
 * tracker (the agent above already claimed).
 */
export async function abandonOnwardTracker(
  transactionId: string,
  kind: OnwardTrackerKind = "onward_purchase",
): Promise<void> {
  await prisma.onwardTracker.updateMany({
    where: { transactionId, kind, status: { notIn: ["superseded"] } },
    data: { status: "abandoned" },
  });
}

/** Undo an abandon — back to where they were, data intact. */
export async function reactivateOnwardTracker(
  transactionId: string,
  kind: OnwardTrackerKind = "onward_purchase",
): Promise<void> {
  await prisma.onwardTracker.updateMany({
    where: { transactionId, kind, status: "abandoned" },
    data: { status: "active" },
  });
}

/**
 * "My onward has changed to a different place." Wipe the reported steps AND the
 * two type facts, so the seller re-confirms from scratch against the new
 * property. Keeps the tracker (active) so the panel drops back to setup.
 */
export async function resetOnwardTracker(
  transactionId: string,
  kind: OnwardTrackerKind = "onward_purchase",
): Promise<void> {
  const tracker = await prisma.onwardTracker.findUnique({
    where: { transactionId_kind: { transactionId, kind } },
    select: { id: true, status: true },
  });
  if (!tracker || tracker.status === "superseded") return;
  await prisma.onwardStepConfirmation.deleteMany({ where: { trackerId: tracker.id } });
  await prisma.onwardTracker.update({
    where: { id: tracker.id },
    data: { tenure: null, purchaseType: null, isShareOfFreehold: false, status: "active" },
  });
}

/**
 * Nudge signal (Stage 4 follow-up): is this file's seller buying onward, and if
 * so what's the property? True when a chain link exists above them (we know the
 * property) OR they've answered "yes, buying onward" in their portal. Used to
 * turn the agent-side onward card from a passive "if they're buying onward" into
 * a definitive "this seller is buying onward, set it up" prompt.
 */
export async function getOnwardSignalForFile(
  transactionId: string,
): Promise<{ buyingOnward: boolean; onwardAddress: string | null }> {
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { chainLinkId: true },
  });

  let hasChainAbove = false;
  let onwardAddress: string | null = null;
  if (tx?.chainLinkId) {
    const link = await prisma.chainLink.findUnique({
      where: { id: tx.chainLinkId },
      select: { position: true, chainId: true },
    });
    if (link) {
      const above = await prisma.chainLink.findFirst({
        where: { chainId: link.chainId, position: link.position - 1 },
        select: { stubPropertyAddress: true, transaction: { select: { propertyAddress: true } } },
      });
      if (above) {
        hasChainAbove = true;
        onwardAddress = above.transaction?.propertyAddress ?? above.stubPropertyAddress ?? null;
      }
    }
  }

  const info = await prisma.clientMoveInfo.findUnique({
    where: { transactionId_side: { transactionId, side: "vendor" } },
    select: { buyingOnward: true },
  });

  return { buyingOnward: hasChainAbove || info?.buyingOnward === true, onwardAddress };
}

/**
 * Related-sale signal (mirror of getOnwardSignalForFile, on the buyer side). Is
 * this file's buyer also SELLING a property to fund their purchase, and if so
 * what's the address? A buyer is "selling" when any of these hold:
 *   - a chain link exists BELOW them (position+1) — we know the property,
 *   - they're buying `cash_from_proceeds` (their deposit comes from a sale),
 *   - their funds come from a sale (fundsSource = "sale"), OR
 *   - they've answered "yes, also selling" in their portal (sellingRelated).
 * Used to turn the agent-side related-sale card from passive to a definitive
 * "this buyer is selling, set it up" prompt. Address comes from the link below.
 */
export async function getRelatedSaleSignalForFile(
  transactionId: string,
): Promise<{ selling: boolean; relatedAddress: string | null }> {
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { chainLinkId: true, purchaseType: true },
  });

  let hasChainBelow = false;
  let relatedAddress: string | null = null;
  if (tx?.chainLinkId) {
    const link = await prisma.chainLink.findUnique({
      where: { id: tx.chainLinkId },
      select: { position: true, chainId: true },
    });
    if (link) {
      const below = await prisma.chainLink.findFirst({
        where: { chainId: link.chainId, position: link.position + 1 },
        select: { stubPropertyAddress: true, transaction: { select: { propertyAddress: true } } },
      });
      if (below) {
        hasChainBelow = true;
        relatedAddress = below.transaction?.propertyAddress ?? below.stubPropertyAddress ?? null;
      }
    }
  }

  const info = await prisma.clientMoveInfo.findUnique({
    where: { transactionId_side: { transactionId, side: "purchaser" } },
    select: { sellingRelated: true, fundsSource: true },
  });

  const selling =
    hasChainBelow ||
    tx?.purchaseType === "cash_from_proceeds" ||
    info?.fundsSource === "sale" ||
    info?.sellingRelated === true;

  return { selling, relatedAddress };
}

/** Create an empty tracker (status active) if one doesn't already exist. */
export async function openOnwardTracker(
  transactionId: string,
  kind: OnwardTrackerKind = "onward_purchase",
  db: Prisma.TransactionClient = prisma,
): Promise<void> {
  await db.onwardTracker.upsert({
    where: { transactionId_kind: { transactionId, kind } },
    create: { transactionId, kind },
    update: {},
  });
}

/**
 * Set/replace the two type facts. Creates the tracker if needed. When the facts
 * change so that a previously-applicable step is now auto-not-required (e.g.
 * mortgage → cash drops PM5/PM6/PM11), prune those confirmations so the reported
 * progress stays consistent with the new shape (mirrors the real edit-sale
 * cascade).
 */
// Set (or clear) the related / onward property's address on the tracker, so mail
// naming that property auto-files onto this file. Upserts so the address can be
// captured before the type facts are set; an empty value clears it.
export async function setOnwardRelatedAddress(
  transactionId: string,
  kind: OnwardTrackerKind,
  address: string | null,
  db: Prisma.TransactionClient = prisma,
): Promise<void> {
  const value = address?.trim() ? address.trim() : null;
  await db.onwardTracker.upsert({
    where: { transactionId_kind: { transactionId, kind } },
    create: { transactionId, kind, relatedPropertyAddress: value },
    update: { relatedPropertyAddress: value },
  });
}

export async function setOnwardTypeFacts(
  transactionId: string,
  // A related SALE has no buying axis, so purchaseType is optional (stored null).
  facts: { tenure: Tenure; purchaseType?: PurchaseType | null; isShareOfFreehold: boolean },
  kind: OnwardTrackerKind = "onward_purchase",
  db: Prisma.TransactionClient = prisma,
): Promise<void> {
  const data = {
    tenure: facts.tenure,
    purchaseType: facts.purchaseType ?? null,
    isShareOfFreehold: facts.isShareOfFreehold,
  };
  const tracker = await db.onwardTracker.upsert({
    where: { transactionId_kind: { transactionId, kind } },
    create: { transactionId, kind, ...data },
    update: { ...data },
    include: { steps: true },
  });

  const nowNr = computeAutoNrCodes(data.purchaseType, data.tenure);
  const strandedCodes = tracker.steps.filter((s) => nowNr.has(s.milestoneCode)).map((s) => s.milestoneCode);
  if (strandedCodes.length) {
    await db.onwardStepConfirmation.deleteMany({
      where: { trackerId: tracker.id, milestoneCode: { in: strandedCodes } },
    });
  }

  // Same property → copy the tenure to the sibling side so it auto-sets-up: a
  // vendor-side sibling (tenure only) becomes fully ready with no re-confirm; a
  // purchaser-side sibling gets its tenure pre-filled and only needs its method.
  // Never copy purchaseType (that belongs to the buying side). Direct upsert (not
  // a recursive setOnwardTypeFacts) so this can't loop.
  const siblingKind = SIBLING_KIND[kind];
  const sib = await db.onwardTracker.upsert({
    where: { transactionId_kind: { transactionId, kind: siblingKind } },
    create: { transactionId, kind: siblingKind, tenure: facts.tenure, isShareOfFreehold: facts.isShareOfFreehold },
    update: { tenure: facts.tenure, isShareOfFreehold: facts.isShareOfFreehold },
    include: { steps: true },
  });
  const sibNr = computeAutoNrCodes(sib.purchaseType, facts.tenure);
  const sibStranded = sib.steps.filter((s) => sibNr.has(s.milestoneCode)).map((s) => s.milestoneCode);
  if (sibStranded.length) {
    await db.onwardStepConfirmation.deleteMany({
      where: { trackerId: sib.id, milestoneCode: { in: sibStranded } },
    });
  }
}

export type ConfirmOnwardResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | "no_tracker"
        | "type_facts_missing"
        | "not_applicable"
        | "locked"
        | "already_done"
        | "awaiting_our_completion" // onward can't complete before OUR sale completes (3a)
        | "retired"; // tracker superseded (agent above now owns it) or abandoned
    };

/**
 * Report an onward step complete. Enforces the same ordering the real engine
 * would: a step can only be reported once its prerequisites are satisfied.
 */
export async function confirmOnwardStep(
  transactionId: string,
  milestoneCode: string,
  eventDate: string | null,
  confirmer: { source: "agent"; userId: string } | { source: "seller" | "buyer"; contactId: string },
  kind: OnwardTrackerKind = "onward_purchase",
  // Survey/valuation extras (PM6/PM9). Only meaningful when the linked sale is
  // the agency's own file; the caller passes them from the gated UI.
  extra?: { keyCollectionRequired?: boolean | null; bookedSurveyorName?: string | null },
  db: Prisma.TransactionClient = prisma,
): Promise<ConfirmOnwardResult> {
  const dir = DIRECTION[kind];
  const tracker = await db.onwardTracker.findUnique({
    where: { transactionId_kind: { transactionId, kind } },
    include: { steps: true },
  });
  if (!tracker) return { ok: false, reason: "no_tracker" };
  // A superseded tracker (the agent above now owns the onward) or an abandoned
  // one (the client said they're no longer buying/selling) accepts no more
  // updates — and must never have its status overwritten by a reported step.
  if (tracker.status === "superseded" || tracker.status === "abandoned") return { ok: false, reason: "retired" };
  if (tracker.tenure == null || (dir.requiresPurchaseType && tracker.purchaseType == null)) {
    return { ok: false, reason: "type_facts_missing" };
  }

  const defs = await loadDefs(dir.side, db);
  const autoNr = new Set<string>([
    ...computeAutoNrCodes(tracker.purchaseType, tracker.tenure),
    ...tracker.manualNrCodes,
  ]);
  if (autoNr.has(milestoneCode) || !defs.some((d) => d.code === milestoneCode)) {
    return { ok: false, reason: "not_applicable" };
  }
  const confirmedSet = new Set(tracker.steps.map((s) => s.milestoneCode));
  if (confirmedSet.has(milestoneCode)) return { ok: false, reason: "already_done" };

  const availability = computeOnwardStepAvailability(defs, autoNr, confirmedSet, dir);
  if (!availability.get(milestoneCode)) return { ok: false, reason: "locked" };

  // Completion gate (3a): only the onward purchase is gated — it can't complete
  // before OUR sale completes, because completion funds flow up the chain. A
  // related sale (Option A) has no gate: it completes before/with our purchase.
  if (dir.completionGateOurCode && milestoneCode === dir.completionCode) {
    const ourCompletion = await db.milestoneCompletion.findFirst({
      where: { transactionId, state: "complete", milestoneDefinition: { code: dir.completionGateOurCode } },
      select: { id: true },
    });
    if (!ourCompletion) return { ok: false, reason: "awaiting_our_completion" };
  }

  const eventDateObj = eventDate ? new Date(eventDate) : null;
  await db.onwardStepConfirmation.create({
    data: {
      trackerId: tracker.id,
      milestoneCode,
      eventDate: eventDateObj,
      keyCollectionRequired: extra?.keyCollectionRequired ?? null,
      bookedSurveyorName: extra?.bookedSurveyorName?.trim() || null,
      source: confirmer.source,
      confirmedByUserId: confirmer.source === "agent" ? confirmer.userId : null,
      confirmedByContactId: confirmer.source === "agent" ? null : confirmer.contactId,
    },
  });

  // Reported exchange / completion move the tracker's own status along.
  if (milestoneCode === dir.exchangeCode) {
    await db.onwardTracker.update({ where: { id: tracker.id }, data: { status: "exchanged" } });
  } else if (milestoneCode === dir.completionCode) {
    await db.onwardTracker.update({ where: { id: tracker.id }, data: { status: "completed" } });
  }

  await bridgeConfirmToCheckIn(transactionId, milestoneCode, kind, dir.side, confirmer, db);

  return { ok: true };
}

export type UndoOnwardResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "has_dependents" | "retired"; blockingCode?: string };

/**
 * Undo a reported step. Blocked if a later reported step directly depends on it
 * (undo the dependent first) — keeps the reported chain internally consistent,
 * the same guard the real undo applies.
 */
export async function undoOnwardStep(
  transactionId: string,
  milestoneCode: string,
  kind: OnwardTrackerKind = "onward_purchase",
  db: Prisma.TransactionClient = prisma,
): Promise<UndoOnwardResult> {
  const dir = DIRECTION[kind];
  const tracker = await db.onwardTracker.findUnique({
    where: { transactionId_kind: { transactionId, kind } },
    include: { steps: true },
  });
  if (!tracker) return { ok: false, reason: "not_found" };
  if (tracker.status === "superseded" || tracker.status === "abandoned") return { ok: false, reason: "retired" };
  const row = tracker.steps.find((s) => s.milestoneCode === milestoneCode);
  if (!row) return { ok: false, reason: "not_found" };

  const confirmedSet = new Set(tracker.steps.map((s) => s.milestoneCode));
  const blocker = [...confirmedSet].find((c) => (DIRECT_PREREQUISITES[c] ?? []).includes(milestoneCode));
  if (blocker) return { ok: false, reason: "has_dependents", blockingCode: blocker };

  await db.onwardStepConfirmation.delete({ where: { id: row.id } });

  // Roll the tracker status back if we removed the exchange/completion marker.
  if (milestoneCode === dir.completionCode && tracker.status === "completed") {
    await db.onwardTracker.update({ where: { id: tracker.id }, data: { status: "exchanged" } });
  } else if (milestoneCode === dir.exchangeCode && tracker.status === "exchanged") {
    await db.onwardTracker.update({ where: { id: tracker.id }, data: { status: "active" } });
  }

  await bridgeUndoFromCheckIn(transactionId, milestoneCode, kind, dir.side, db);

  return { ok: true };
}

// ── Check-in bridge ──────────────────────────────────────────────────────────
// When a tracked onward/related step is confirmed, mirror it onto the chain
// check-in row for that same (adjacent) node: a side-private ChainNodeStepMark +
// a dated "Last update" line, so the chains page reflects what the client/agent
// reported. Best-effort — fully wrapped so a bridge failure can NEVER break the
// confirmation itself. Only the 9 coarse beats bridge (checkInStepForMilestone
// returns null for every other milestone).

// Resolve the adjacent chain link, our side key + agencyId, and the tracked
// side's solicitor firm name for a tracker on `transactionId` of `kind`.
export async function resolveBridgeTarget(
  transactionId: string,
  kind: OnwardTrackerKind,
  db: Prisma.TransactionClient = prisma,
): Promise<{ adjacentLinkId: string; sideKey: string; agencyId: string; solicitorName: string | null } | null> {
  const tx = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      agencyId: true,
      chainLinkId: true,
      vendorSolicitorFirm: { select: { name: true } },
      purchaserSolicitorFirm: { select: { name: true } },
    },
  });
  if (!tx?.chainLinkId) return null;
  const link = await db.chainLink.findUnique({ where: { id: tx.chainLinkId }, select: { position: true, chainId: true } });
  if (!link) return null;
  // onward kinds track the link ABOVE (position - 1); related kinds the link BELOW (+ 1).
  const isOnward = kind === "onward_purchase" || kind === "onward_purchase_seller";
  const adjacent = await db.chainLink.findFirst({
    where: { chainId: link.chainId, position: isOnward ? link.position - 1 : link.position + 1 },
    select: { id: true },
  });
  if (!adjacent) return null;
  // The tracked side's solicitor = our own client's solicitor on this file:
  // onward_purchase → our seller (vendor on our file); related_sale → our buyer
  // (purchaser on our file). The two FAR kinds concern the other party, whose
  // solicitor isn't on our file → neutral line.
  const solicitorName =
    kind === "onward_purchase" ? (tx.vendorSolicitorFirm?.name ?? null)
    : kind === "related_sale" ? (tx.purchaserSolicitorFirm?.name ?? null)
    : null;
  return { adjacentLinkId: adjacent.id, sideKey: agencySideKey(tx.agencyId), agencyId: tx.agencyId, solicitorName };
}

async function bridgeConfirmToCheckIn(
  transactionId: string,
  milestoneCode: string,
  kind: OnwardTrackerKind,
  side: MilestoneSide,
  confirmer: { source: "agent"; userId: string } | { source: "seller" | "buyer"; contactId: string },
  db: Prisma.TransactionClient = prisma,
): Promise<void> {
  try {
    const stepKey = checkInStepForMilestone(side, milestoneCode);
    if (!stepKey) return;
    const loc = await resolveBridgeTarget(transactionId, kind, db);
    if (!loc) return;

    let confirmerName: string;
    let markedById: string | null;
    let authorRole: string | null = null;
    if (confirmer.source === "agent") {
      const u = await db.user.findUnique({ where: { id: confirmer.userId }, select: { name: true } });
      confirmerName = u?.name?.trim() || "Your team";
      markedById = confirmer.userId;
    } else {
      const c = await db.contact.findUnique({ where: { id: confirmer.contactId }, select: { name: true, roleType: true } });
      confirmerName = c?.name?.trim() || "The client";
      markedById = null;
      authorRole = c?.roleType ?? null; // vendor/purchaser → the side-tinted avatar on the check-in line
    }

    const body = onwardCheckInLine({ stepKey, side, source: confirmer.source, confirmerName, solicitorName: loc.solicitorName });

    await db.chainNodeStepMark.upsert({
      where: { chainLinkId_sideKey_stepKey: { chainLinkId: loc.adjacentLinkId, sideKey: loc.sideKey, stepKey } },
      create: { chainLinkId: loc.adjacentLinkId, sideKey: loc.sideKey, stepKey, markedById, markedByName: confirmerName },
      update: {},
    });
    await db.chainLinkEntry.create({
      data: {
        chainLinkId: loc.adjacentLinkId,
        body,
        authorId: markedById,
        authorName: confirmerName,
        authorSideKey: loc.sideKey,
        authorAgencyId: loc.agencyId,
        authorBusinessId: null,
        authorRole,
        checkInStepKey: stepKey,
      },
    });

    // All 9 beats marked for our side → flag the node ready to exchange (same
    // signal the manual "Confirm ready" sets, read by push-to-exchange).
    const marks = await db.chainNodeStepMark.count({ where: { chainLinkId: loc.adjacentLinkId, sideKey: loc.sideKey } });
    if (marks >= CHECK_IN_STEPS.length) {
      await db.chainLink.update({
        where: { id: loc.adjacentLinkId },
        data: { exchangeReadyConfirmedAt: new Date(), exchangeReadyConfirmedById: markedById },
      });
    }
  } catch (err) {
    if (db !== prisma) throw err; // An approved transaction includes the matching check-in.
    console.error("[onward->checkin bridge] confirm failed", err);
  }
}

async function bridgeUndoFromCheckIn(
  transactionId: string,
  milestoneCode: string,
  kind: OnwardTrackerKind,
  side: MilestoneSide,
  db: Prisma.TransactionClient = prisma,
): Promise<void> {
  try {
    const stepKey = checkInStepForMilestone(side, milestoneCode);
    if (!stepKey) return;
    const loc = await resolveBridgeTarget(transactionId, kind, db);
    if (!loc) return;
    // Clear the progress dot AND remove the bridged "Last update" line for this
    // beat (identified by checkInStepKey, so manual notes are never touched).
    await db.chainNodeStepMark.deleteMany({
      where: { chainLinkId: loc.adjacentLinkId, sideKey: loc.sideKey, stepKey },
    });
    await db.chainLinkEntry.deleteMany({
      where: { chainLinkId: loc.adjacentLinkId, authorSideKey: loc.sideKey, checkInStepKey: stepKey },
    });
    // Dropping below all 9 beats means the node is no longer ready to exchange —
    // clear the flag so a client self-correcting on their portal doesn't leave a
    // stale "ready" on the agent's push-to-exchange board (mirrors the manual
    // per-pill and Confirm-ready paths).
    const remaining = await db.chainNodeStepMark.count({ where: { chainLinkId: loc.adjacentLinkId, sideKey: loc.sideKey } });
    if (remaining < CHECK_IN_STEPS.length) {
      await db.chainLink.updateMany({
        where: { id: loc.adjacentLinkId, exchangeReadyConfirmedAt: { not: null } },
        data: { exchangeReadyConfirmedAt: null, exchangeReadyConfirmedById: null },
      });
    }
  } catch (err) {
    if (db !== prisma) throw err; // An approved transaction includes the matching check-in.
    console.error("[onward->checkin bridge] undo failed", err);
  }
}

// ── Stage 3: inheritance on claim ────────────────────────────────────────────
//
// When the agent handling a seller's onward purchase claims the chain link
// ABOVE that seller, the seller's reported onward tracker becomes the head-start
// for the claiming agent's reconciliation-on-claim wizard. The seller-below a
// claimed link at position X sits at position X+1 (higher position = down the
// chain); their file's onwardTracker describes the very property being claimed.
// The tracker holds PURCHASER-side steps (the seller acting as buyer), which map
// onto the claiming agent's PURCHASER side (their buyer IS our seller).

export type OnwardInheritance = {
  tenure: Tenure | null;
  purchaseType: PurchaseType | null;
  isShareOfFreehold: boolean;
  stepCodes: string[]; // purchaser-side MilestoneDefinition codes reported complete
};

async function sellerBelowTransactionId(claimedLinkId: string): Promise<string | null> {
  const link = await prisma.chainLink.findUnique({
    where: { id: claimedLinkId },
    select: { position: true, chainId: true },
  });
  if (!link) return null;
  const below = await prisma.chainLink.findFirst({
    where: { chainId: link.chainId, position: link.position + 1 },
    select: { transactionId: true },
  });
  return below?.transactionId ?? null;
}

/**
 * Pre-fill data for the reconciliation wizard when claiming `claimedLinkId`:
 * the seller-below's reported onward progress. Null when there's no seller
 * below, no tracker, or the tracker is already retired.
 */
export async function getOnwardInheritanceForLink(claimedLinkId: string): Promise<OnwardInheritance | null> {
  const txId = await sellerBelowTransactionId(claimedLinkId);
  if (!txId) return null;
  const tracker = await prisma.onwardTracker.findUnique({
    where: { transactionId_kind: { transactionId: txId, kind: "onward_purchase" } },
    include: { steps: true },
  });
  if (!tracker) return null;
  if (tracker.status === "superseded" || tracker.status === "abandoned") return null;
  return {
    tenure: tracker.tenure,
    purchaseType: tracker.purchaseType,
    isShareOfFreehold: tracker.isShareOfFreehold,
    stepCodes: tracker.steps.map((s) => s.milestoneCode),
  };
}

/**
 * Auto-retire (Stage 4 follow-up): when a chain link is withdrawn, the seller
 * directly below it was buying that property as their onward, so their onward
 * tracker is retired (abandoned) automatically. Called from the chain
 * withdrawal cascade. Reuses the manual-abandon path, so the seller sees the
 * same retired state (with "Start again"). No-op when there's no seller below
 * or no tracker.
 */
export async function retireOnwardTrackerForWithdrawnLink(withdrawnLinkId: string): Promise<void> {
  const txId = await sellerBelowTransactionId(withdrawnLinkId);
  if (!txId) return;
  await abandonOnwardTracker(txId);
  // Far side: the onward property's seller (agent-only) retires too.
  await abandonOnwardTracker(txId, "onward_purchase_seller");
}

/**
 * Retire the seller-below's onward tracker once the agent above has claimed:
 * their real file now owns the truth, so the reported stand-in is superseded.
 */
export async function supersedeOnwardTrackerForLink(claimedLinkId: string): Promise<void> {
  const txId = await sellerBelowTransactionId(claimedLinkId);
  if (!txId) return;
  await prisma.onwardTracker.updateMany({
    where: {
      transactionId: txId,
      // Both the near side (our seller's purchase) and the far side (the onward
      // seller) are now owned by the real claimed file.
      kind: { in: ["onward_purchase", "onward_purchase_seller"] },
      status: { notIn: ["superseded", "abandoned"] },
    },
    data: { status: "superseded" },
  });
}

// ── Related-sale twins (buyer side) ──────────────────────────────────────────
//
// Mirror of the onward inheritance/supersede/withdraw, in the other direction.
// A related_sale tracker on the transaction at position X-1 (the link ABOVE the
// claimed link X) describes property X: that file's BUYER is selling X, acting as
// its vendor. So claiming X inherits/supersedes THAT tracker, and its VENDOR-side
// steps map onto the claiming agent's VENDOR side (their seller IS that buyer).

async function relatedSaleAboveTransactionId(linkId: string): Promise<string | null> {
  const link = await prisma.chainLink.findUnique({
    where: { id: linkId },
    select: { position: true, chainId: true },
  });
  if (!link) return null;
  const above = await prisma.chainLink.findFirst({
    where: { chainId: link.chainId, position: link.position - 1 },
    select: { transactionId: true },
  });
  return above?.transactionId ?? null;
}

/**
 * Pre-fill data for the reconciliation wizard when claiming `claimedLinkId`: the
 * related-sale progress reported on the link above (whose buyer is selling the
 * claimed property). Null when there's no link above, no tracker, or it's retired.
 * stepCodes are VENDOR-side codes.
 */
export async function getRelatedSaleInheritanceForLink(claimedLinkId: string): Promise<OnwardInheritance | null> {
  const txId = await relatedSaleAboveTransactionId(claimedLinkId);
  if (!txId) return null;
  const tracker = await prisma.onwardTracker.findUnique({
    where: { transactionId_kind: { transactionId: txId, kind: "related_sale" } },
    include: { steps: true },
  });
  if (!tracker) return null;
  if (tracker.status === "superseded" || tracker.status === "abandoned") return null;
  return {
    tenure: tracker.tenure,
    purchaseType: tracker.purchaseType,
    isShareOfFreehold: tracker.isShareOfFreehold,
    stepCodes: tracker.steps.map((s) => s.milestoneCode),
  };
}

/**
 * Auto-retire twin: when a chain link is withdrawn, the buyer on the link above
 * it was selling that property as their related sale, so their related-sale
 * tracker is retired (abandoned). No-op when there's no link above or no tracker.
 */
export async function retireRelatedSaleTrackerForWithdrawnLink(withdrawnLinkId: string): Promise<void> {
  const txId = await relatedSaleAboveTransactionId(withdrawnLinkId);
  if (!txId) return;
  await abandonOnwardTracker(txId, "related_sale");
  // Far side: the related sale's buyer (agent-only) retires too.
  await abandonOnwardTracker(txId, "related_sale_buyer");
}

/**
 * Supersede twin: once the claimed property becomes a real file, the link-above's
 * reported related-sale stand-in is superseded (the real file now owns the truth).
 */
export async function supersedeRelatedSaleTrackerForLink(claimedLinkId: string): Promise<void> {
  const txId = await relatedSaleAboveTransactionId(claimedLinkId);
  if (!txId) return;
  await prisma.onwardTracker.updateMany({
    where: {
      transactionId: txId,
      kind: { in: ["related_sale", "related_sale_buyer"] },
      status: { notIn: ["superseded", "abandoned"] },
    },
    data: { status: "superseded" },
  });
}

// ── Carry-over into the post-claim reconcile (both sides) ─────────────────────
//
// The "confirm what's already done" step now lives POST-claim (ReconcileLater
// Banner), and it starts blank. This reads the neighbour trackers describing the
// just-claimed file and returns the reported steps as a pre-fill, covering BOTH
// sides of the file. Reads INCLUDING superseded trackers on purpose: the claim
// route retires the neighbours the moment the file is claimed, but their step
// data remains and is exactly what we want to carry over. Abandoned trackers
// (client said "not going ahead") are skipped.
//
// Privacy: returns only WHAT was done and its date — never who reported it or
// which agency (that stays on the recording side). See docs/active/chain-far-side.

export type InheritedProgress = {
  tenure: Tenure | null;
  purchaseType: PurchaseType | null;
  isShareOfFreehold: boolean;
  purchaserCodes: string[]; // PM codes reported for this file's purchaser side
  vendorCodes: string[]; // VM codes reported for this file's vendor side
  dates: Record<string, string | null>; // milestone code → ISO date (yyyy-mm-dd) if known
};

export async function getInheritedProgressForTransaction(
  transactionId: string,
  db: Prisma.TransactionClient = prisma,
): Promise<InheritedProgress | null> {
  const tx = await db.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { chainLinkId: true },
  });
  if (!tx?.chainLinkId) return null;
  const link = await db.chainLink.findUnique({
    where: { id: tx.chainLinkId },
    select: { position: true, chainId: true },
  });
  if (!link) return null;

  const [below, above] = await Promise.all([
    db.chainLink.findFirst({
      where: { chainId: link.chainId, position: link.position + 1 },
      select: { transactionId: true },
    }),
    db.chainLink.findFirst({
      where: { chainId: link.chainId, position: link.position - 1 },
      select: { transactionId: true },
    }),
  ]);

  // Four possible sources describe this file's two sides:
  //   purchaser side ← below.onward_purchase (their seller buying us)
  //                  ← above.related_sale_buyer (the buyer of us, far side)
  //   vendor side    ← below.onward_purchase_seller (the seller of us, far side)
  //                  ← above.related_sale (their buyer selling us)
  const sources: Array<{ txId: string | null; kind: OnwardTrackerKind; side: MilestoneSide }> = [
    { txId: below?.transactionId ?? null, kind: "onward_purchase", side: "purchaser" },
    { txId: below?.transactionId ?? null, kind: "onward_purchase_seller", side: "vendor" },
    { txId: above?.transactionId ?? null, kind: "related_sale", side: "vendor" },
    { txId: above?.transactionId ?? null, kind: "related_sale_buyer", side: "purchaser" },
  ];

  const purchaser = new Set<string>();
  const vendor = new Set<string>();
  const dates: Record<string, string | null> = {};
  let tenure: Tenure | null = null;
  let purchaseType: PurchaseType | null = null;
  let isShareOfFreehold = false;

  for (const s of sources) {
    if (!s.txId) continue;
    const tracker = await db.onwardTracker.findUnique({
      where: { transactionId_kind: { transactionId: s.txId, kind: s.kind } },
      include: { steps: true },
    });
    if (!tracker || tracker.status === "abandoned") continue;
    if (tenure == null && tracker.tenure != null) {
      tenure = tracker.tenure;
      isShareOfFreehold = tracker.isShareOfFreehold;
    }
    if (s.side === "purchaser" && purchaseType == null && tracker.purchaseType != null) {
      purchaseType = tracker.purchaseType;
    }
    for (const step of tracker.steps) {
      (s.side === "purchaser" ? purchaser : vendor).add(step.milestoneCode);
      if (!(step.milestoneCode in dates)) dates[step.milestoneCode] = toISODate(step.eventDate);
    }
  }

  if (purchaser.size === 0 && vendor.size === 0) return null;
  return {
    tenure,
    purchaseType,
    isShareOfFreehold,
    purchaserCodes: [...purchaser],
    vendorCodes: [...vendor],
    dates,
  };
}

/**
 * Cascade (3a): our own sale exchanging (VM19) means the whole chain exchanged
 * on the same day, so the seller's onward purchase has exchanged too. If a
 * tracker exists (and isn't retired), mark the onward "exchanged" step (PM26)
 * reported and move the tracker to `exchanged`. Called fire-and-forget from
 * completeMilestone when VM19 completes.
 *
 * This bypasses the normal prereq gate on purpose: exchange is authoritative
 * regardless of which intermediate steps happened to be individually reported.
 * Source is `agent` — it's derived from our own agent-confirmed exchange, not a
 * seller report. Never fabricates a tracker; a no-op when none exists.
 */
/**
 * Mortgage-offer shortcut (Stage 2 v2): true when the onward is a mortgage
 * purchase and the "solicitor has your mortgage offer" step (PM11) isn't yet
 * reported. Used to prompt the seller after they enter their onward mortgage
 * offer expiry date, since entering an expiry effectively tells us the offer
 * exists.
 */
export async function onwardMortgageNeedsConfirm(transactionId: string): Promise<boolean> {
  const tracker = await prisma.onwardTracker.findUnique({
    where: { transactionId_kind: { transactionId, kind: "onward_purchase" } },
    select: { purchaseType: true, steps: { where: { milestoneCode: "PM11" }, select: { id: true } } },
  });
  if (!tracker || tracker.purchaseType !== "mortgage") return false;
  return tracker.steps.length === 0;
}

/**
 * Confirm the onward mortgage offer is in place: back-fills the three mortgage
 * steps (applied PM5 → valuation PM6 → offer received PM11) that any of aren't
 * already reported. Bypasses the per-step gate — "offer in place" implies all
 * three — mirroring the exchange cascade's authoritative back-fill.
 */
export async function backfillOnwardMortgageOffer(
  transactionId: string,
  confirmer: { source: "agent"; userId: string } | { source: "seller"; contactId: string },
): Promise<void> {
  const tracker = await prisma.onwardTracker.findUnique({
    where: { transactionId_kind: { transactionId, kind: "onward_purchase" } },
    select: { id: true, purchaseType: true, steps: { select: { milestoneCode: true } } },
  });
  if (!tracker || tracker.purchaseType !== "mortgage") return;
  const done = new Set(tracker.steps.map((s) => s.milestoneCode));
  const codes = ["PM5", "PM6", "PM11"].filter((c) => !done.has(c));
  for (const code of codes) {
    await prisma.onwardStepConfirmation.create({
      data: {
        trackerId: tracker.id,
        milestoneCode: code,
        source: confirmer.source,
        confirmedByUserId: confirmer.source === "agent" ? confirmer.userId : null,
        confirmedByContactId: confirmer.source === "seller" ? confirmer.contactId : null,
      },
    });
  }
}

export async function cascadeOnwardExchange(
  transactionId: string,
  kind: OnwardTrackerKind = "onward_purchase",
): Promise<void> {
  const dir = DIRECTION[kind];
  const tracker = await prisma.onwardTracker.findUnique({
    where: { transactionId_kind: { transactionId, kind } },
    select: {
      id: true,
      status: true,
      steps: { where: { milestoneCode: dir.exchangeCode }, select: { id: true } },
    },
  });
  if (!tracker) return;
  if (tracker.status === "superseded" || tracker.status === "abandoned") return;

  if (tracker.steps.length === 0) {
    await prisma.onwardStepConfirmation.create({
      data: { trackerId: tracker.id, milestoneCode: dir.exchangeCode, source: "agent" },
    });
  }
  if (tracker.status !== "completed") {
    await prisma.onwardTracker.update({ where: { id: tracker.id }, data: { status: "exchanged" } });
  }
}
