// Enquiries triage — the cross-file reads behind the "Enquiries" page.
//
// Lists every open enquiry loop (EnquiryTracker.closedAt == null) so the team
// can blitz-confirm whose court each is in, all in one place. Scoped through the
// Law-7 access helper: internal staff (all / assigned) see the OUTSOURCED files
// they progress; agency users (when this graduates to them) see their own
// self-managed files — the serviceType split mirrors the hub / work-queue.
//
// Spec: docs/active/enquiries-triage/00-spec.md.

import { prisma } from "@/lib/prisma";
import { applyAgencySolicitorOverrides } from "@/lib/services/solicitor-cc";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import { scopeTransactionWhere, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { addWorkingDays } from "@/lib/emails/working-hours";
import { ENQUIRY_FIRST_CHASE_WORKING_DAYS as FIRST_CHASE_DAYS, ENQUIRY_REPEAT_CHASE_WORKING_DAYS as REPEAT_CHASE_DAYS, ENQUIRY_ESCALATE_WORKING_DAYS as ESCALATE_WORKING_DAYS } from "@/lib/enquiries/cadence";
import type { EnquiryCourt, EnquiryTrackerStatus, EnquiryMovementKind } from "@/lib/enquiries/tracker";
import { enquiryNeedsAttention, enquiryStalled, enquiryRestingUntil } from "@/lib/enquiries/tracker";
import { nameWithoutTitle } from "@/lib/contacts/displayName";

// "Who with" options for the log-a-chase sheet: the two solicitor firms + every
// buyer/seller on file (titles stripped). Helpers/brokers are excluded.
export type EnquiryParty = {
  id: string; // "vsol" | "psol" | the contact id
  label: string; // firm name or client name (no honorific)
  side: "vendor" | "purchaser";
  kind: "solicitor" | "client";
  contactId?: string; // set for clients (a real Contact row) so the activity log can link the chip
  email?: string | null; // client email, for the send-a-chase drawer's default CC
};

export type EnquirySolicitorDetails = {
  firmId?: string | null;
  handlerId?: string | null;
  firm: string | null;
  handler: string | null;
  phone: string | null;
  email: string | null;
};

export type OpenEnquiryRow = {
  transactionId: string;
  address: string;
  photoStoragePath: string | null;
  price: number | null; // purchasePrice in pence
  tenure: string | null; // "freehold" | "leasehold" | ... (qualifier)
  currentlyWith: EnquiryCourt;
  status: EnquiryTrackerStatus; // "chasing" | "snoozed" | "stalled" (never "closed")
  quietSince: Date; // lastMovementAt ?? openedAt — where the silence is measured from
  quietDays: number;
  chaseCount: number;
  outstandingNote: string | null;
  expectedDate: Date | null; // the solicitor's "expect ALL replies by" date (snoozedUntil)
  // When the loop is resting (not surfaced), and why: "promise" = a solicitor's
  // expected date / manual park; "chased" = the short leash after you chased.
  // Null = it needs you now. (critique #1/#2/#3)
  restingUntil: Date | null;
  restingReason: "promise" | "chased" | "pack" | null;
  // audit 5.1: when resting on a date, WHY — a solicitor's "expected" commitment
  // (can read as overdue once past) vs the progressor's own "personal" snooze.
  // Optional so lightweight specimens need not set it; the live service always does.
  snoozeKind?: "expected" | "personal" | null;
  // True while held "waiting on the management pack" (open-ended, clock paused).
  awaitingPack: boolean;
  awaitingPackAt?: Date | null; // audit 10: when the pack hold started, for "on hold N days"
  // Whether this file could be waiting on a pack at all (leasehold or a managed
  // freehold) — gates the one-tap "waiting on management pack" offer.
  canHoldForPack: boolean;
  needsAttention: boolean; // your move now (drives the nav count + list ordering)
  stalled: boolean; // the alarming kind — gone dark, nobody chasing (red vs amber)
  // Audit C: the single AUTHORITATIVE attention classification, so the Future
  // Glass summary figures + interactive filters use the same eligibility as the
  // nav badge / countEscalatedEnquiries (no client-side re-derivation of due-date
  // rules). Exactly one bucket per open loop:
  //   onHold       — waiting on the management pack (clock paused)
  //   needChecking — needsAttention: your move now (=== the nav-badge predicate)
  //   expected     — a reply date is set and still ahead (promised)
  //   awaiting     — open, chasing on schedule, nothing owed from you yet
  attentionBucket: "onHold" | "needChecking" | "expected" | "awaiting";
  nextChaseAt: Date | null; // when the auto-chase is next due
  // Two-stage silence countdown for the track fill (progress 0..1 within stage):
  //   chase     — coral, 0 → 7 working days since last movement (full = chase)
  //   escalate  — red,   7 → 13 working days (full = escalated)
  //   escalated — red, held full
  //   hold      — blue, counting toward an expected date (paused chase)
  chaseBar: { stage: "chase" | "escalate" | "escalated" | "hold"; progress: number };
  openedAt: Date; // when the loop was raised
  partial: boolean; // some (not all) replies are in; ball still with the seller's solicitor
  lastMovement: { note: string; kind: EnquiryMovementKind; occurredAt: Date; byName: string | null } | null;
  clientNames: string; // for search
  vendorSolicitor: string | null;
  purchaserSolicitor: string | null;
  // The court solicitors' emails, so the send-a-chase drawer can show the "To"
  // line + hand off to the agent's own mail app without a round-trip.
  vendorSolicitorEmail: string | null;
  purchaserSolicitorEmail: string | null;
  // audit 7.2: the individual case handler's name, kept separate from the display
  // name (which is the FIRM when a firm is set), so a search for the handler still
  // finds the file. Null when there is no named contact. Optional so lightweight
  // specimen fixtures need not set it; the live service always does.
  vendorSolicitorContactName?: string | null;
  purchaserSolicitorContactName?: string | null;
  parties: EnquiryParty[];
  solicitorDetails?: { seller: EnquirySolicitorDetails; buyer: EnquirySolicitorDetails };
};

// Timeline entry for the expanded row's chase history.
export type EnquiryHistoryEntry = {
  actorImage?: string | null;
  actorRole?: "progressor" | "agent" | "other";
  delivery?: "automated" | "system";
  responsibility?: EnquiryCourt | null;
  kind?: EnquiryMovementKind | "phone" | "email";
  id: string;
  at: Date;
  label: string;
  detail: string | null;
  by: string | null;
  tone: "raised" | "reply" | "chase" | "update";
  // Set on chase-email rows only → the outboundMessage id, so the timeline can
  // open a true-to-inbox preview of exactly what was sent. Null on phone chases
  // and movement rows (nothing to preview).
  messageId: string | null;
};

function enquiryTxWhere(scope: AccessScope, ownerUserId?: string | null): Prisma.PropertyTransactionWhereInput {
  const serviceType: Prisma.PropertyTransactionWhereInput =
    scope.kind === "agency" ? { serviceType: { not: "outsourced" } } : { serviceType: "outsourced" };
  // Agency viewer on "Just mine": narrow to files they agreed (agentUserId) or
  // progress (assignedUserId) — same predicate the transaction list uses. Only
  // ever set for an agency scope; a LIST filter, never a permission. Safe to
  // spread (scopeTransactionWhere/serviceType carry no top-level OR to clobber).
  const mine: Prisma.PropertyTransactionWhereInput =
    scope.kind === "agency" && ownerUserId ? { OR: [{ agentUserId: ownerUserId }, { assignedUserId: ownerUserId }] } : {};
  return { ...scopeTransactionWhere(scope), status: "active", isDemo: false, ...serviceType, ...mine };
}

const solicitorName = (
  firm: { name: string } | null,
  contact: { name: string | null } | null,
): string | null => firm?.name ?? contact?.name ?? null;

export async function countOpenEnquiries(scope: AccessScope, ownerUserId?: string | null): Promise<number> {
  return prisma.enquiryTracker.count({
    where: { closedAt: null, transaction: enquiryTxWhere(scope, ownerUserId) },
  });
}

// "Needs you" enquiries for the nav badge — computed LIVE with the same predicate
// the hub "gone quiet" card uses, so the two always agree (critique #6). A loop
// counts when it's not resting AND either you chased and the leash elapsed, or it's
// gone silent past the threshold with nobody chasing. Working-day maths can't run
// in SQL, so we read the open loops' clock fields and compute in JS (low volume).
export async function countEscalatedEnquiries(scope: AccessScope, ownerUserId?: string | null, now: Date = new Date()): Promise<number> {
  const rows = await prisma.enquiryTracker.findMany({
    where: { closedAt: null, transaction: enquiryTxWhere(scope, ownerUserId) },
    select: { openedAt: true, lastMovementAt: true, lastChasedAt: true, lastTouchAt: true, escalatedAt: true, snoozedUntil: true, snoozeKind: true, closedAt: true, awaitingPackAt: true },
  });
  return rows.filter((t) => enquiryNeedsAttention(t, now)).length;
}

export async function getOpenEnquiries(scope: AccessScope, opts?: { transactionId?: string; ownerUserId?: string | null; includeSolicitorDetails?: boolean },
  restrictTo?: Prisma.PropertyTransactionWhereInput): Promise<OpenEnquiryRow[]> {
  const base = enquiryTxWhere(scope, opts?.ownerUserId);
  const trackers = await prisma.enquiryTracker.findMany({
    // opts.transactionId narrows to a single file (the always-visible enquiries row
    // embedded on that file's overview) without fetching the whole book — that call
    // passes no ownerUserId, so a director viewing a colleague's file still sees its
    // enquiries. opts.ownerUserId is the "Just mine" narrowing for the full list.
    where: { closedAt: null, transaction: restrictTo ? { AND: [base, restrictTo] } : base, ...(opts?.transactionId ? { transactionId: opts.transactionId } : {}) },
    select: {
      currentlyWith: true,
      outstandingNote: true,
      openedAt: true,
      lastMovementAt: true,
      lastChasedAt: true,
      lastTouchAt: true,
      snoozedUntil: true,
      snoozeKind: true,
      escalatedAt: true,
      closedAt: true,
      chaseCount: true,
      partialRepliesAt: true,
      awaitingPackAt: true,
      transaction: {
        select: {
          id: true,
          agencyId: true,
          propertyAddress: true,
          photoStoragePath: true,
          purchasePrice: true,
          tenure: true,
          hasManagementPack: true,
          activeBuyerRoundId: true,
          contacts: { select: { id: true, name: true, roleType: true, email: true, buyerRoundId: true } },
          vendorSolicitorFirm: { select: { id: true, name: true } },
          vendorSolicitorContact: { select: { id: true, name: true, email: true, phone: true, secondaryEmail: true } },
          purchaserSolicitorFirm: { select: { id: true, name: true } },
          purchaserSolicitorContact: { select: { id: true, name: true, email: true, phone: true, secondaryEmail: true } },
        },
      },
      movements: {
        where: { status: "accepted" },
        orderBy: { occurredAt: "desc" },
        take: 1,
        select: { note: true, kind: true, occurredAt: true, createdByUserId: true },
      },
    },
  });

  // Apply each sale agency's own solicitor variation (name/email) to the rows.
  await Promise.all(trackers.map((t) => applyAgencySolicitorOverrides(t.transaction)));

  // Resolve the "last update" author names in one batch.
  const userIds = [...new Set(trackers.map((t) => t.movements[0]?.createdByUserId).filter((id): id is string => !!id))];
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
    : [];
  const nameById = new Map(users.map((u) => [u.id, u.name]));

  const now = new Date();
  const rows: OpenEnquiryRow[] = trackers.map((t) => {
    const quietSince = t.lastMovementAt ?? t.openedAt;
    // New model (critique #1-3/#6): resting = the LATER of a promised date/park and
    // the short chase leash; needs-you + stalled are the live "your move" tests.
    // "Waiting on the management pack": an open-ended hold that pauses the clock
    // and reads as its own calm state, above the promise/chased rests. (Stage 3)
    const heldForPack = t.awaitingPackAt != null;
    const restingUntil = enquiryRestingUntil(t, now);
    const promiseFuture = !!(t.snoozedUntil && t.snoozedUntil > now);
    const restingReason: OpenEnquiryRow["restingReason"] = heldForPack
      ? "pack"
      : restingUntil ? (promiseFuture ? "promise" : "chased") : null;
    const needsAttention = enquiryNeedsAttention(t, now); // already false while held
    const stalled = enquiryStalled(t, now); // already false while held
    const resting = heldForPack || !!restingUntil;
    // Audit C: authoritative attention bucket, derived from the same service
    // fields the figures use — never re-computed client-side. Priority order
    // matters (a held loop is on-hold even if a promise date exists).
    const attentionBucket: OpenEnquiryRow["attentionBucket"] = heldForPack
      ? "onHold"
      : needsAttention
        ? "needChecking"
        : restingReason === "promise"
          ? "expected"
          : "awaiting";
    const status: EnquiryTrackerStatus = resting ? "snoozed" : stalled ? "stalled" : "chasing";
    // No "next chase" while resting (held or promised) or once genuinely escalated.
    // First chase after 6 working days, then every 5.
    const nextChaseAt = resting || t.escalatedAt
      ? null
      : t.lastChasedAt
        ? addWorkingDays(t.lastChasedAt, REPEAT_CHASE_DAYS)
        : addWorkingDays(quietSince, FIRST_CHASE_DAYS);

    // Two-stage silence countdown, anchored on the last movement (the silence
    // clock the chase engine uses). Coral fills 0 → 6 working days (chase), then
    // red fills 6 → 13 (escalate). An expected date shows a blue "hold" fill
    // toward that date instead. See enquiryChaseDecision.
    const barFrac = (from: Date, to: Date): number => {
      const span = to.getTime() - from.getTime();
      return span > 0 ? Math.max(0, Math.min(1, (now.getTime() - from.getTime()) / span)) : 1;
    };
    const chaseDueAt = addWorkingDays(quietSince, FIRST_CHASE_DAYS);
    const escalateAt = addWorkingDays(quietSince, ESCALATE_WORKING_DAYS);
    const chaseBar: OpenEnquiryRow["chaseBar"] =
      heldForPack
        ? { stage: "hold", progress: 1 } // held: a full, static "on hold" bar
        : restingUntil
        ? { stage: "hold", progress: barFrac(restingReason === "chased" && t.lastChasedAt ? t.lastChasedAt : quietSince, restingUntil) }
        : stalled
          ? { stage: "escalated", progress: 1 }
          : needsAttention
            ? { stage: "escalate", progress: 1 } // "chase again" — attention, not the full-red stall
            : now < chaseDueAt
              ? { stage: "chase", progress: barFrac(quietSince, chaseDueAt) }
              : now < escalateAt
                ? { stage: "escalate", progress: barFrac(chaseDueAt, escalateAt) }
                : { stage: "escalated", progress: 1 };
    const mv = t.movements[0] ?? null;
    const tx = t.transaction;

    // "Who with" options for the logger: solicitor firm then that side's clients,
    // seller side first. Titles stripped; only real buyers/sellers (no helpers).
    const vendorSol = solicitorName(tx.vendorSolicitorFirm, tx.vendorSolicitorContact);
    const purchaserSol = solicitorName(tx.purchaserSolicitorFirm, tx.purchaserSolicitorContact);
    const parties: EnquiryParty[] = [];
    if (vendorSol) parties.push({ id: "vsol", label: vendorSol, side: "vendor", kind: "solicitor" });
    for (const c of tx.contacts) {
      if (c.roleType === "vendor" && c.name) parties.push({ id: c.id, label: nameWithoutTitle(c.name), side: "vendor", kind: "client", contactId: c.id, email: c.email });
    }
    if (purchaserSol) parties.push({ id: "psol", label: purchaserSol, side: "purchaser", kind: "solicitor" });
    for (const c of tx.contacts) {
      // Active-round buyers only — a relisted file shouldn't offer an archived
      // previous buyer as a selectable party.
      if (c.roleType === "purchaser" && c.name && isActiveRoundContact(c, tx.activeBuyerRoundId)) parties.push({ id: c.id, label: nameWithoutTitle(c.name), side: "purchaser", kind: "client", contactId: c.id, email: c.email });
    }

    return {
      transactionId: tx.id,
      address: tx.propertyAddress,
      photoStoragePath: tx.photoStoragePath,
      price: tx.purchasePrice ?? null,
      tenure: tx.tenure ?? null,
      currentlyWith: t.currentlyWith as EnquiryCourt,
      status,
      quietSince,
      quietDays: Math.max(0, Math.floor((now.getTime() - quietSince.getTime()) / 86400000)),
      chaseCount: t.chaseCount,
      outstandingNote: t.outstandingNote,
      expectedDate: t.snoozedUntil ?? null,
      snoozeKind: (t.snoozeKind === "personal" || t.snoozeKind === "expected") ? t.snoozeKind : (t.snoozedUntil ? "expected" : null),
      // Held reads as resting even without a promise/chase date, so keep this truthy.
      restingUntil: heldForPack ? (restingUntil ?? t.awaitingPackAt) : restingUntil,
      restingReason,
      awaitingPack: heldForPack,
      awaitingPackAt: t.awaitingPackAt,
      canHoldForPack: tx.hasManagementPack === true || tx.tenure === "leasehold",
      needsAttention,
      stalled,
      attentionBucket,
      nextChaseAt,
      chaseBar,
      openedAt: t.openedAt,
      partial: t.partialRepliesAt != null,
      lastMovement: mv
        ? { note: mv.note, kind: mv.kind as EnquiryMovementKind, occurredAt: mv.occurredAt, byName: mv.createdByUserId ? nameById.get(mv.createdByUserId) ?? null : null }
        : null,
      clientNames: tx.contacts
        .filter((c) => (c.roleType === "vendor" || c.roleType === "purchaser") && isActiveRoundContact(c, tx.activeBuyerRoundId))
        .map((c) => c.name)
        .filter((n): n is string => !!n)
        .join(", "),
      vendorSolicitor: vendorSol,
      purchaserSolicitor: purchaserSol,
      vendorSolicitorEmail: tx.vendorSolicitorContact?.email ?? null,
      purchaserSolicitorEmail: tx.purchaserSolicitorContact?.email ?? null,
      vendorSolicitorContactName: tx.vendorSolicitorContact?.name ?? null,
      purchaserSolicitorContactName: tx.purchaserSolicitorContact?.name ?? null,
      parties,
      ...(opts?.includeSolicitorDetails ? {
        solicitorDetails: {
          seller: {
            firmId: tx.vendorSolicitorFirm?.id ?? null,
            handlerId: tx.vendorSolicitorContact?.id ?? null,
            firm: tx.vendorSolicitorFirm?.name ?? null,
            handler: tx.vendorSolicitorContact?.name ?? null,
            phone: tx.vendorSolicitorContact?.phone ?? null,
            email: tx.vendorSolicitorContact?.email ?? null,
          },
          buyer: {
            firmId: tx.purchaserSolicitorFirm?.id ?? null,
            handlerId: tx.purchaserSolicitorContact?.id ?? null,
            firm: tx.purchaserSolicitorFirm?.name ?? null,
            handler: tx.purchaserSolicitorContact?.name ?? null,
            phone: tx.purchaserSolicitorContact?.phone ?? null,
            email: tx.purchaserSolicitorContact?.email ?? null,
          },
        },
      } : {}),
    };
  });

  // Worst-first: active loops before snoozed, then longest-quiet first.
  const rank = (s: EnquiryTrackerStatus) => (s === "snoozed" ? 1 : 0);
  rows.sort((a, b) => rank(a.status) - rank(b.status) || b.quietDays - a.quietDays);
  return rows;
}

// The chase-history timeline for one file's open loop — assembled from movements
// (with their kind), the chase emails already logged to the file, and the raise
// event. Scoped: verifies the file is in the caller's scope. Newest first.
// The connector has already checked the sale through its restricted connection.
// Resolve only the pinned round's start, using the same ownership check as the
// history screen. A replacement in between those reads invalidates the request.
export async function enquiryRoundStart(scope: AccessScope, transactionId: string, roundId: string) {
  const active = await prisma.propertyTransaction.findFirst({
    where: { AND: [scopeOwnershipWhere(scope, transactionId), { activeBuyerRoundId: roundId }] },
    select: { activeBuyerRound: { select: { createdAt: true, transactionId: true } } },
  });
  if (active?.activeBuyerRound?.transactionId !== transactionId) throw new Error("Check the current sale in TSP.");
  return active.activeBuyerRound.createdAt;
}

export async function getEnquiryHistory(scope: AccessScope, transactionId: string, timeline = false): Promise<EnquiryHistoryEntry[]> {
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, activeBuyerRound: { select: { createdAt: true } } },
  });
  if (!tx) return [];

  // On a relisted file the enquiry tracker is per-file and gets reopened for the
  // new buyer, but the PREVIOUS buyer's movements + chases stay on it. Bound the
  // history to the active round's start so the old buyer's enquiry activity never
  // shows in the new buyer's timeline. Null (never-relisted) → no bound. Anchored
  // on the round (not tracker.openedAt) so a legitimate same-buyer close/reopen
  // keeps its earlier history. (2026-09-28)
  const roundStart = tx.activeBuyerRound?.createdAt ?? null;

  const tracker = await prisma.enquiryTracker.findUnique({
    where: { transactionId },
    select: {
      openedAt: true,
      movements: {
        where: { status: "accepted", ...(roundStart ? { occurredAt: { gte: roundStart } } : {}) },
        orderBy: { occurredAt: "desc" },
        select: { id: true, note: true, kind: true, occurredAt: true, createdByUserId: true, flipsCourtTo: true },
      },
    },
  });
  if (!tracker) return [];

  // Only THIS file's enquiry chases — the pre-raise nudges + the reply-loop
  // chases, tagged at send by logEnquiryChaseComm. Sourcing by isEnquiryChase (not
  // purpose:"chase") keeps milestone / solicitor chases and other notes out of the
  // enquiry timeline, which used to pollute it (critique #19b).
  const chaseComms = await prisma.outboundMessage.findMany({
    // Audit §2.2: only GENUINELY-SENT chases belong in the history. The claim-first
    // engine pre-creates each attempt as status "queued" (sentAt null) and flips it
    // to "sent" (sentAt set) only on confirmed provider acceptance; a "failed" (4xx)
    // or still-"queued" (uncertain / in-flight) row is NOT a sent chase and must
    // never show as one. `sentAt: { not: null }` captures exactly the confirmed
    // sends (including later delivered/bounced, which keep their sentAt).
    where: { transactionId, isEnquiryChase: true, sentAt: { not: null }, ...(roundStart ? { createdAt: { gte: roundStart } } : {}) },
    orderBy: { sentAt: "desc" },
    select: { id: true, sentAt: true, createdAt: true, recipientName: true, method: true, createdById: true, isAutomated: true, scheduledFor: true, externalHandoff: true },
    take: timeline ? undefined : 30,
  });

  const userIds = [...new Set([...tracker.movements.map((m) => m.createdByUserId), ...(timeline ? chaseComms.map(c => c.isAutomated ? null : c.createdById) : [])].filter((id): id is string => !!id))];
  const users = userIds.length
    ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, image: true, role: true } })
    : [];
  const actors = new Map(users.map(u => [u.id, u]));
  function actor(id: string | null) {
    const user = id ? actors.get(id) : undefined;
    if (!timeline || !user) return { by: user?.name ?? null };
    const actorRole: EnquiryHistoryEntry["actorRole"] = user.role === "sales_progressor" ? "progressor"
      : user.role === "negotiator" || user.role === "director" ? "agent" : "other";
    return { by: user.name, actorRole, actorImage: user.image };
  }

  const kindLabel: Record<EnquiryMovementKind, string> = {
    raised: "Enquiries raised",
    replies_sent: "Replies sent",
    replies_received: "Replies received",
    chased: "Chased",
    update: "Update",
    correction: "Whose-court corrected",
    partial_replies: "Some replies sent",
    solicitors_spoken: "Solicitors spoke",
  };
  const kindTone = (k: EnquiryMovementKind): EnquiryHistoryEntry["tone"] =>
    k === "raised" ? "raised" : k === "chased" ? "chase" : k === "replies_sent" || k === "replies_received" || k === "partial_replies" ? "reply" : "update";

  const entries: EnquiryHistoryEntry[] = [];
  for (const m of tracker.movements) {
    const k = m.kind as EnquiryMovementKind;
    entries.push({
      id: `mv-${m.id}`,
      at: m.occurredAt,
      label: kindLabel[k],
      detail: m.note,
      ...actor(m.createdByUserId),
      ...(timeline && { kind: k, responsibility: m.flipsCourtTo }),
      tone: kindTone(k),
      messageId: null,
    });
  }
  for (const c of chaseComms) {
    const isEmail = c.method !== "phone";
    // audit 8.4: a mailto handoff is NOT a confirmed send. Label it honestly and note
    // delivery is unconfirmed, while keeping it in the timeline.
    const external = isEmail && c.externalHandoff;
    entries.push({
      id: `cm-${c.id}`,
      at: c.sentAt ?? c.createdAt,
      label: external ? "Opened in your email" : isEmail ? "Chase email sent" : "Chased by phone",
      detail: external
        ? (c.recipientName ? `To ${c.recipientName} · delivery unconfirmed` : "Delivery unconfirmed")
        : (c.recipientName ? `To ${c.recipientName}` : null),
      ...actor(timeline && !c.isAutomated ? c.createdById : null),
      // The same system sender handles button-triggered and scheduled email.
      // Its createdById can be the owner, not the person who initiated it.
      ...(timeline && {
        delivery: c.isAutomated ? (c.scheduledFor ? "automated" as const : "system" as const) : undefined,
        kind: isEmail ? "email" as const : "phone" as const,
      }),
      tone: "chase",
      // Only email chases have a rendered message to open.
      messageId: isEmail ? c.id : null,
    });
  }
  // The raise event as the anchor at the bottom.
  entries.push({ id: "raised", at: tracker.openedAt, label: "Initial enquiries raised", detail: null, by: null, tone: "raised", messageId: null });

  entries.sort((a, b) => b.at.getTime() - a.at.getTime());
  return entries;
}
