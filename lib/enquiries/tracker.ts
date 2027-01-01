// Enquiries tracker service (enquiries rework, Stage 1.6).
//
// The read + mutations behind the internal tracker panel. Callers (server
// actions) enforce access scope before invoking these.

import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@prisma/client";
import { addWorkingDays } from "@/lib/emails/working-hours";

// I-1B injectable-db contract (shared by the UI server actions and the restricted MCP
// transaction). Defaults to the app singleton so the ordinary application path is
// byte-identical; the MCP write path passes its scoped restricted-role tx so the tenant-
// scoped writes run under RLS. System side effects that the UI fires fire-and-forget on the
// app client (reminder recompute, lastActivity) are deliberately left on `prisma`.
type InjectableDb = Prisma.TransactionClient | PrismaClient;
import {
  ENQUIRY_FIRST_CHASE_WORKING_DAYS as FIRST_CHASE_DAYS,
  ENQUIRY_REPEAT_CHASE_WORKING_DAYS as REPEAT_CHASE_DAYS,
  ENQUIRY_ESCALATE_WORKING_DAYS as ESCALATE_DAYS,
  ENQUIRY_CHASE_SNOOZE_WORKING_DAYS,
  ENQUIRY_TOUCH_FOLLOWUP_WORKING_DAYS as TOUCH_FOLLOWUP_DAYS,
} from "./cadence";

// The minimal clock fields the reply-loop cadence math reads. Kept structural so
// both the DB view (getEnquiryTrackerView) and the chase timeline can pass their
// already-fetched tracker rows without re-querying.
export type EnquiryChaseClock = {
  openedAt: Date;
  lastMovementAt: Date | null;
  lastChasedAt: Date | null;
  // A soft positive signal with no replies landed (still with them / solicitors
  // spoken): buys a short breather for the next chase, but never resets the
  // escalation clock (which anchors on lastMovementAt). (critique #282)
  lastTouchAt: Date | null;
  escalatedAt: Date | null;
  snoozedUntil: Date | null;
  closedAt: Date | null;
  // Set while the loop is held "waiting on the management pack" — an open-ended
  // rest with no chase date (Stage 3). Pauses chasing + drops it out of needs-you.
  awaitingPackAt: Date | null;
};

// The next-chase window from the soft signals: the SHORT touch breather when a
// touch is the most recent signal, the repeat cadence when a chase is, else the
// first-chase window from the last genuine movement. A touch clears lastChasedAt
// and a chase clears lastTouchAt, so normally only one is set — the max guard is
// just belt-and-braces. Shared by the panel/timeline AND the cron
// (enquiryChaseDecision) so they can never disagree.
function nextChaseFromSignals(t: EnquiryChaseClock): Date {
  const touch = t.lastTouchAt;
  const chased = t.lastChasedAt;
  if (touch && chased) {
    return touch >= chased
      ? addWorkingDays(touch, TOUCH_FOLLOWUP_DAYS)
      : addWorkingDays(chased, REPEAT_CHASE_DAYS);
  }
  if (touch) return addWorkingDays(touch, TOUCH_FOLLOWUP_DAYS);
  if (chased) return addWorkingDays(chased, REPEAT_CHASE_DAYS);
  return addWorkingDays(t.lastMovementAt ?? t.openedAt, FIRST_CHASE_DAYS);
}

// The date the NEXT reply-loop chase will send, or null when nothing more sends
// (closed, snoozed, or already escalated — we stop auto-chasing on escalation).
// First chase 6 working days after the anchor, then every 5. Single source of
// truth: the file panel AND the chase timeline both read this, so the predicted
// date can never disagree with when the cron actually fires.
export function enquiryNextChaseAt(t: EnquiryChaseClock, now: Date = new Date()): Date | null {
  const snoozed = !!(t.snoozedUntil && t.snoozedUntil > now);
  // Held waiting on the pack → no chase lands until the pack arrives.
  if (t.closedAt || snoozed || t.escalatedAt || t.awaitingPackAt) return null;
  return nextChaseFromSignals(t);
}

// The date this loop escalates to the file owner if no reply lands, or null when
// it's already escalated or closed. Measured from the last movement (silence
// resets on any logged movement), matching the cron.
export function enquiryEscalateAt(t: EnquiryChaseClock, now: Date = new Date()): Date | null {
  void now;
  if (t.closedAt || t.escalatedAt) return null;
  const anchor = t.lastMovementAt ?? t.openedAt;
  return addWorkingDays(anchor, ESCALATE_DAYS);
}

// When an open loop is resting (not surfaced), or null if it needs you now.
// "Resting" = an explicit set date still in the future (a solicitor's promised
// date, or a manual park) OR the short chase leash still running (chased less than
// ENQUIRY_CHASE_SNOOZE_WORKING_DAYS ago). It rests until the LATER of the two, so a
// chase never shortens a standing promise, and a promise never hides the fact you
// chased. (critique #1/#2)
export function enquiryRestingUntil(t: EnquiryChaseClock, now: Date = new Date()): Date | null {
  const dates: Date[] = [];
  if (t.snoozedUntil && t.snoozedUntil > now) dates.push(t.snoozedUntil);
  if (t.lastChasedAt) {
    const leash = addWorkingDays(t.lastChasedAt, ENQUIRY_CHASE_SNOOZE_WORKING_DAYS);
    if (leash > now) dates.push(leash);
  }
  // A soft touch (still with them / solicitors spoken) rests the loop for its
  // short breather, then it surfaces as "needs you" again. Like the chase leash,
  // it never touches the escalation clock.
  if (t.lastTouchAt) {
    const breather = addWorkingDays(t.lastTouchAt, TOUCH_FOLLOWUP_DAYS);
    if (breather > now) dates.push(breather);
  }
  if (dates.length === 0) return null;
  return dates.reduce((a, b) => (a > b ? a : b));
}

// The single live "needs you now" test — the source of truth for BOTH the nav-bar
// enquiries count and the hub "gone quiet" card, so they always agree (critique
// #6). Not resting AND either: you chased and the leash elapsed (your move again —
// a movement nulls lastChasedAt, so a set value means no reply since), or it was
// never chased since the last movement and silence has passed the escalation
// threshold (genuinely stalled). Distinguish the two with enquiryStalled below.
export function enquiryNeedsAttention(t: EnquiryChaseClock, now: Date = new Date()): boolean {
  if (t.closedAt) return false;
  // Held waiting on the pack: nothing you can do until it arrives, so it's not
  // "your move" — it drops out of the needs-you count (nav badge + hub card).
  if (t.awaitingPackAt) return false;
  if (enquiryRestingUntil(t, now)) return false;
  // We've chased, or they've been in touch, and the breather has elapsed → your
  // move again. (A movement nulls both, so a set value means no reply since.)
  if (t.lastChasedAt || t.lastTouchAt) return true;
  const anchor = t.lastMovementAt ?? t.openedAt;
  return addWorkingDays(anchor, ESCALATE_DAYS) <= now;
}

// True only for the ALARMING kind of attention: gone dark past the threshold with
// nobody chasing (red "stalled"). A loop you're actively chasing needs you too,
// but reads as the calmer "chase again", not red. (critique #2/#3)
export function enquiryStalled(t: EnquiryChaseClock, now: Date = new Date()): boolean {
  // "Stalled" (red) is the alarming kind: gone dark with nobody chasing AND no
  // recent contact. A chased OR touched loop needs you too, but reads as the
  // calmer "chase again", not red.
  return enquiryNeedsAttention(t, now) && !t.lastChasedAt && !t.lastTouchAt;
}

export type EnquiryCourt = "seller_solicitor" | "buyer_solicitor";
export type EnquiryTrackerStatus = "closed" | "snoozed" | "stalled" | "chasing";
export type EnquiryMovementKind =
  | "raised" | "replies_sent" | "replies_received" | "chased" | "update" | "correction"
  // Seller's solicitor sent SOME replies across (not all): the ball stays their
  // court, the clock resets, and the partialRepliesAt flag is raised.
  | "partial_replies"
  // The two solicitors have been in contact, no replies yet — a soft "touch"
  // that buys a short breather without resetting the escalation clock. (#282)
  | "solicitors_spoken";

export type EnquiryMovementView = {
  id: string;
  note: string;
  occurredAt: Date;
  source: string;
  kind: EnquiryMovementKind;
  flipsCourtTo: EnquiryCourt | null;
};

export type EnquiryTrackerView = {
  currentlyWith: EnquiryCourt;
  outstandingNote: string | null;
  openedAt: Date;
  lastMovementAt: Date | null;
  closedAt: Date | null;
  snoozedUntil: Date | null;
  escalated: boolean;
  chaseCount: number;
  status: EnquiryTrackerStatus;
  // Live "needs you"/rest model shared with the triage page (critique parity).
  // restingUntil = the LATER of a promised date/park and the chase leash, or null
  // when it needs you now; restingReason says which so the panel can word it.
  restingUntil: Date | null;
  restingReason: "promise" | "chased" | "pack" | null;
  needsAttention: boolean; // your move now (not resting)
  stalled: boolean; // gone dark, nobody chasing (red vs the amber "chase again")
  // Non-null while the loop is held "waiting on the management pack" (Stage 3).
  awaitingPackAt: Date | null;
  // True when the sale is on hold — the panel shows a paused note instead of a
  // live "next chase" line (F4).
  paused: boolean;
  nextChaseAt: Date | null;
  // Non-null when some (not all) replies are in and the ball is still their court.
  partialRepliesAt: Date | null;
  movements: EnquiryMovementView[];
};

// Display-shaped view of the loop for the file panel. Returns null when the
// enquiries stage hasn't opened yet (no tracker).
export async function getEnquiryTrackerView(
  transactionId: string,
  now: Date = new Date(),
): Promise<EnquiryTrackerView | null> {
  const t = await prisma.enquiryTracker.findUnique({
    where: { transactionId },
    include: {
      movements: { where: { status: "accepted" }, orderBy: { occurredAt: "desc" }, take: 20 },
      transaction: { select: { status: true } },
    },
  });
  if (!t) return null;
  // A withdrawn / fallen-through sale: hide the box entirely rather than let a
  // closed tracker read as "Enquiries satisfied". On hold: keep the box but flag
  // it paused so the panel says so instead of a live "next chase" line. (F4)
  if (t.transaction?.status === "withdrawn") return null;
  const paused = t.transaction?.status === "on_hold";

  // Live model (critique #2/#6): resting = a promised date/park or the chase leash;
  // stalled = gone dark past the threshold with nobody chasing. Keeps the file
  // panel consistent with the triage page + nav count.
  const heldForPack = t.awaitingPackAt != null && !t.closedAt;
  const restingUntil = enquiryRestingUntil(t, now);
  const promiseFuture = !!(t.snoozedUntil && t.snoozedUntil > now);
  const restingReason: "promise" | "chased" | "pack" | null = heldForPack
    ? "pack"
    : restingUntil ? (promiseFuture ? "promise" : "chased") : null;
  const needsAttention = enquiryNeedsAttention(t, now);
  const stalled = enquiryStalled(t, now);
  const status: EnquiryTrackerStatus = t.closedAt
    ? "closed"
    : heldForPack || restingUntil
      ? "snoozed"
      : stalled
        ? "stalled"
        : "chasing";

  // Single source of truth for the next-chase date (shared with the chase
  // timeline via enquiryNextChaseAt, so the panel and the timeline agree).
  const nextChaseAt = enquiryNextChaseAt(t, now);

  return {
    currentlyWith: t.currentlyWith as EnquiryCourt,
    outstandingNote: t.outstandingNote,
    openedAt: t.openedAt,
    lastMovementAt: t.lastMovementAt,
    closedAt: t.closedAt,
    snoozedUntil: t.snoozedUntil,
    escalated: !!t.escalatedAt,
    chaseCount: t.chaseCount,
    status,
    restingUntil,
    restingReason,
    needsAttention,
    stalled,
    awaitingPackAt: t.awaitingPackAt,
    paused,
    nextChaseAt,
    partialRepliesAt: t.partialRepliesAt,
    movements: t.movements.map((m) => ({
      id: m.id,
      note: m.note,
      occurredAt: m.occurredAt,
      source: m.source,
      kind: m.kind as EnquiryMovementKind,
      flipsCourtTo: (m.flipsCourtTo as EnquiryCourt | null) ?? null,
    })),
  };
}

// Log a movement in the loop. Resets the chase (so an active file isn't nudged
// as if it were silent) and clears any stalled flag; if the ball moved, flips
// the court. This is the signal that keeps the chase honest.
export type EnquiryMovementSource = "progressor" | "buyer_report" | "seller_report" | "solicitor_reply";

// How a movement affects the chase clock and the court:
//  - "handover" (the default, and what every existing caller relies on): the
//    ball genuinely moved (full replies, a fresh round, or a partial reply
//    landing). Restarts the 6/5-working-day cadence + clears any stalled/
//    escalated flag, and flips the court when a side is given.
//  - "touch": a soft positive signal with NO replies landed — the same side has
//    been in touch ("still with them"), or the two solicitors have spoken. Buys
//    a SHORT breather (lastTouchAt → next chase a few working days out) but does
//    NOT flip the court and does NOT reset the escalation clock, so a loop that
//    keeps getting "still with them" still escalates on schedule. (critique #282)
//  - "relabel": a pure correction of whose court it is (we mislabelled it).
//    Flips the court but leaves the clock and the stalled flag exactly where
//    they were, so the wait keeps counting from the real last movement.
export type EnquiryMovementMode = "handover" | "touch" | "relabel";

export async function logEnquiryMovement(args: {
  transactionId: string;
  note: string;
  flipsCourtTo?: EnquiryCourt | null;
  createdByUserId?: string | null;
  occurredAt?: Date;
  // Who this movement came from. Defaults to the internal team; a solicitor
  // replying via /s/<token> passes "solicitor_reply".
  source?: EnquiryMovementSource;
  // Defaults to the historical behaviour (reset the clock, flip if a side is
  // given). Only the panel's "correct who has it" control passes "relabel".
  mode?: EnquiryMovementMode;
  // Event type for the triage page's pills + history. Defaults to "update".
  kind?: EnquiryMovementKind;
}, db: InjectableDb = prisma, options?: { deferReminders: true }): Promise<boolean> {
  const tracker = await db.enquiryTracker.findUnique({
    where: { transactionId: args.transactionId },
    select: { id: true, closedAt: true, openedAt: true },
  });
  if (!tracker || tracker.closedAt) return false;
  const now = new Date();
  const relabel = args.mode === "relabel";
  // A partial-reply is a genuine movement (some replies actually landed): it
  // resets the clock + raises the partial flag, even though the triage drag logs
  // it with mode "touch" and it stays the same side. So only a NON-partial touch
  // ("still with them" / "solicitors spoken") gets the soft-breather treatment.
  const touch = args.mode === "touch" && args.kind !== "partial_replies";

  // Backdate support: when the caller says it happened earlier, anchor the
  // whole cadence (lastMovementAt → next chase + "for N days") to that date,
  // not to now. Clamp to [openedAt, now] so it can't predate the loop or sit
  // in the future. Absent → today, exactly as before.
  const anchorAt = args.occurredAt
    ? new Date(Math.min(now.getTime(), Math.max(tracker.openedAt.getTime(), args.occurredAt.getTime())))
    : now;

  const isPartial = args.kind === "partial_replies";
  const flips = args.flipsCourtTo ?? null;

  const movementData: Prisma.EnquiryMovementUncheckedCreateInput = {
    trackerId: tracker.id,
    note: args.note.trim(),
    occurredAt: anchorAt,
    source: args.source ?? "progressor",
    kind: args.kind ?? "update",
    flipsCourtTo: flips,
    status: "accepted",
    createdByUserId: args.createdByUserId ?? null,
  };
  // A logged movement that ADVANCES THE CLOCK (handover, touch) releases an
  // in-flight automated chase claim (Audit B+D): the cron's finalise is guarded on
  // its own claim, so nulling it makes that automated send yield to this movement,
  // and the accompanying clock advance keeps the cadence gate from re-firing early.
  // The RELABEL branch deliberately does NOT clear the claim (audit §4): a pure
  // court-correction leaves the cadence untouched, so clearing a RETAINED-uncertain
  // claim here would re-arm an already-possibly-sent chase with no clock advance → a
  // duplicate. A relabel during an in-flight claim is harmless — the cron's
  // claim-guarded finalise still advances lastChasedAt, which doesn't conflict with
  // the currentlyWith change.
  const trackerData: Prisma.EnquiryTrackerUncheckedUpdateInput = relabel
    ? // Correction only: move the court, leave the cadence + stall + claim alone.
      { ...(flips ? { currentlyWith: flips } : {}) }
    : touch
      ? // Soft signal (still with them / solicitors spoken): a short breather
        // only. Leaves lastMovementAt + escalatedAt exactly where they are
        // (honest escalation) and never flips the court. (critique #282)
        {
          chaseClaimedAt: null,
          lastTouchAt: anchorAt,
          lastChasedAt: null, // the touch breather now governs the next chase
        }
      : {
          chaseClaimedAt: null,
          lastMovementAt: anchorAt,
          lastChasedAt: null, // any movement clears the chase leash (they responded)
          lastTouchAt: null, // a genuine reply supersedes any earlier soft touch
          escalatedAt: null, // no longer stalled
          // The solicitor's promised date means "ALL replies by then". Clear it
          // only when the court FLIPS — full replies moving to the buyer, or a
          // fresh round raised — not on a same-side partial, which still
          // owes the rest by that date. (critique #4)
          ...(flips ? { snoozedUntil: null } : {}),
          ...(flips ? { currentlyWith: flips } : {}),
          // Partial-flag lifecycle: a partial movement raises it; a movement
          // that FLIPS the court (full replies across / fresh round) clears
          // it; a same-side partial leaves it as it was.
          ...(isPartial ? { partialRepliesAt: anchorAt } : flips ? { partialRepliesAt: null } : {}),
        };
  // UI path (singleton): keep the atomic $transaction byte-for-byte. MCP path
  // (injected tx): the two writes run on the caller's restricted tx (already atomic;
  // Prisma forbids a nested interactive transaction).
  if (db === prisma) {
    await prisma.$transaction([
      prisma.enquiryMovement.create({ data: movementData }),
      prisma.enquiryTracker.update({ where: { id: tracker.id }, data: trackerData }),
    ]);
  } else {
    await db.enquiryMovement.create({ data: movementData });
    await db.enquiryTracker.update({ where: { id: tracker.id }, data: trackerData });
  }

  // Reviewed portal changes commit the activity clock with the movement.
  // The caller re-evaluates reminders only after the transaction succeeds.
  if (options?.deferReminders) {
    await db.propertyTransaction.update({ where: { id: args.transactionId }, data: { lastActivityAt: now } });
    return true;
  }

  // A court flip changes whether the PM20 "enquiries satisfied" chase may run
  // (#63): defers it while the ball is with the seller, un-defers it once full
  // replies land with the buyer. Recompute this file's reminders so the change
  // lands immediately. Dynamic import avoids a static cycle with the engine.
  if (flips) {
    import("@/lib/services/reminders")
      .then((m) => m.evaluateTransactionReminders(args.transactionId))
      .catch(() => {});
  }

  // A logged enquiry movement is a human dealing with the file (or a solicitor
  // replying) — it counts on the file's activity clock, so the hub's quiet
  // files / health / risk surfaces don't call a worked file stalled (audit
  // DATA-004, confirmed rule 2026-10-20). Fire-and-forget like the reminder
  // recompute above.
  prisma.propertyTransaction
    .update({ where: { id: args.transactionId }, data: { lastActivityAt: new Date() } })
    .catch(() => {});
  return true;
}

// Chase leash (critique #2/#10). A chase where you HAVEN'T heard back — either a
// sent nudge or the manual "I've chased" tap — quiets the loop for a short window
// (ENQUIRY_CHASE_SNOOZE_WORKING_DAYS), then it surfaces again as a "needs you"
// number. Unlike a real movement, it does NOT reset the long silence clock
// (lastMovementAt), so a loop that's been with them for weeks floats to the top
// when it wakes. It also flags escalatedAt (preserving an earlier one) so the
// nav-bar count picks it up the moment the leash elapses — computed live, no
// stored flag. The leash is derived from lastChasedAt (+ ENQUIRY_CHASE_SNOOZE_
// WORKING_DAYS) so it NEVER touches snoozedUntil (the solicitor's promised date)
// or escalatedAt (genuine stall). See enquiryNeedsAttention / enquiryRestingUntil.
//
// recordMovement=true writes a "chased" row for the history (the button, which
// sends nothing). The email-send path logs its own chase comm, so it passes false.
export async function markEnquiryChased(args: {
  transactionId: string;
  createdByUserId?: string | null;
  recordMovement?: boolean;
  note?: string;
}, db: InjectableDb = prisma): Promise<boolean> {
  const tracker = await db.enquiryTracker.findUnique({
    where: { transactionId: args.transactionId },
    select: { id: true, closedAt: true },
  });
  if (!tracker || tracker.closedAt) return false;
  const now = new Date();
  const movementData: Prisma.EnquiryMovementUncheckedCreateInput | null = args.recordMovement
    ? {
        trackerId: tracker.id,
        note: (args.note ?? "Chased, awaiting a reply").trim(),
        occurredAt: now,
        source: "progressor",
        kind: "chased",
        status: "accepted",
        createdByUserId: args.createdByUserId ?? null,
      }
    : null;
  const trackerData: Prisma.EnquiryTrackerUncheckedUpdateInput = {
    lastChasedAt: now,
    lastTouchAt: null, // a chase we made supersedes any earlier soft touch
    chaseCount: { increment: 1 },
    // A human chase (or the manual-send path, which calls this) supersedes any
    // in-flight automated claim (Audit B+D): the cron's finalise is guarded on
    // its own claim, so nulling it here makes the automated send yield to this
    // one and re-arms the loop for the next scheduled run.
    chaseClaimedAt: null,
  };
  if (db === prisma) {
    await prisma.$transaction([
      ...(movementData ? [prisma.enquiryMovement.create({ data: movementData })] : []),
      prisma.enquiryTracker.update({ where: { id: tracker.id }, data: trackerData }),
    ]);
  } else {
    if (movementData) await db.enquiryMovement.create({ data: movementData });
    await db.enquiryTracker.update({ where: { id: tracker.id }, data: trackerData });
  }
  return true;
}

export async function setEnquiryOutstandingNote(transactionId: string, note: string | null, db: InjectableDb = prisma): Promise<void> {
  const clean = note && note.trim() ? note.trim() : null;
  await db.enquiryTracker.updateMany({ where: { transactionId }, data: { outstandingNote: clean } });
}

// Snooze the chase for N working days (or clear the snooze with null). audit 5.1:
// `kind` records WHY — defaults to the progressor's own "personal" snooze; the
// expected-date clear path passes null days, which clears the kind too.
export async function setEnquirySnooze(transactionId: string, workingDays: number | null, db: InjectableDb = prisma, kind: "expected" | "personal" = "personal"): Promise<void> {
  const until = workingDays && workingDays > 0 ? addWorkingDays(new Date(), workingDays) : null;
  await db.enquiryTracker.updateMany({ where: { transactionId }, data: { snoozedUntil: until, snoozeKind: until ? kind : null } });
}

// audit 5.1: the progressor's OWN snooze until a specific date (distinct from a
// solicitor's expected commitment) — kind "personal", so it just returns to the
// queue and never reads as a missed promise. Past/blank dates no-op.
export async function setEnquiryPersonalSnoozeUntil(transactionId: string, date: Date, db: InjectableDb = prisma): Promise<void> {
  const until = date.getTime() > Date.now() ? date : null;
  if (!until) return;
  await db.enquiryTracker.updateMany({ where: { transactionId, closedAt: null }, data: { snoozedUntil: until, snoozeKind: "personal" } });
}

// Snooze the chase until a specific calendar date. Used when a solicitor gives
// an expected date via /s/<token> — we hold the chase off until then rather
// than nudging over a date they've already committed to. Past/blank dates are
// ignored (no-op) so a mistaken value can't silently disable the chase forever.
export async function setEnquirySnoozeUntil(transactionId: string, date: Date | null, db: InjectableDb = prisma): Promise<void> {
  const until = date && date.getTime() > Date.now() ? date : null;
  if (!until) return;
  // audit 5.1: a date reached via /s/<token> or the expected-date field is a
  // solicitor COMMITMENT, recorded as "expected" (can later read as overdue).
  await db.enquiryTracker.updateMany({ where: { transactionId, closedAt: null }, data: { snoozedUntil: until, snoozeKind: "expected" } });
}

// Put an open loop on hold "waiting on the management pack" (held = true), or lift
// the hold (held = false). Open-ended — no date — so the chase clock pauses while
// it's set and the loop drops out of the needs-you count. Only touches an open
// loop. Clearing also happens automatically when the pack is logged received
// (VM9/PM12) via the milestone-confirm auto-wake. (Stage 3)
export async function setEnquiryPackHold(transactionId: string, held: boolean, db: InjectableDb = prisma): Promise<void> {
  await db.enquiryTracker.updateMany({
    where: { transactionId, closedAt: null },
    data: { awaitingPackAt: held ? new Date() : null },
  });
}
