// lib/services/chase-timeline.ts
//
// Read-only assembler for the Chase Timeline tab (docs/active/chase-timeline-SPEC.md).
// Merges every chase track into one per-file thread view: the client auto-chase
// (ClientChaseState) + manual/agent (ChaseTask + OutboundMessage) lanes (one
// ReminderLog = one thread), the solicitor lane (SolicitorChaseState, with
// completion truth from MilestoneCompletion), the enquiry trackers, and the
// exchange-day overlay. See docs/active/chase-consolidation/00-spec.md.
//
// Pure read: no writes, no schema of its own. The file page already enforces
// access (getTransactionByScope / agencyId), so this scopes by transactionId.

import type { Prisma } from "@prisma/client";
import { prisma as appDb } from "@/lib/prisma";
import { addWorkingDays, rollToWorkingDay } from "@/lib/emails/working-hours";
import { COMPLETION_REMINDER_CODES } from "@/lib/reminders/completion-codes";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { solChasesInRound } from "@/lib/chase/solicitor-round";
import { toUKDateStr } from "@/lib/utils";
import { isExchangeDayActive } from "@/lib/services/exchange-day";
import { forRound, milestoneScopeWhere } from "@/lib/services/milestone-scope";
import { getChaseOverridesForTimeline, ENQUIRY_OVERRIDE_CODE } from "@/lib/services/chase-overrides";
import { DIRECT_PREREQUISITES } from "@/lib/milestone-prerequisites";
import { solicitorCodesForSide } from "@/lib/solicitor-confirm/codes";
import { resolveConfirmer } from "@/lib/updates-copy";
import { getAvatarPublicUrl } from "@/lib/supabase-storage";
import { enquiryNextChaseAt, enquiryEscalateAt } from "@/lib/enquiries/tracker";
import { raiseChaseNextNudgeAt, raiseChaseEscalateAt, raiseChaseTargetNext } from "@/lib/enquiries/raise-chase-decision";

// Short "who confirmed this step" label for the timeline's resolved event —
// reuses the canonical resolveConfirmer so it names the agent, the solicitor
// firm, a helper, or the client(s), consistent with the updates feed. Null when
// nobody is attributed (an automatic/system close).
// Who confirmed a step, as a timeline actor (avatar + name + role). Reuses the
// canonical resolveConfirmer so it names the agent, the solicitor firm, a helper,
// or the client(s), consistent with the updates feed. Null when nobody is
// attributed (an automatic/system close).
function confirmerActor(
  completion:
    | {
        confirmedByPortal: boolean;
        confirmedByContactId: string | null;
        confirmedBySolicitorFirmId: string | null;
        confirmedBySolicitorFirm?: { name: string } | null;
        completedBy?: { name: string | null; image: string | null } | null;
      }
    | null
    | undefined,
  sideContacts: { id: string; name: string; isPrincipal: boolean }[],
  side: "vendor" | "purchaser",
): ChaseActor | null {
  if (!completion) return null;
  const { confirmer, principals } = resolveConfirmer(completion, sideContacts);
  const clientRole = side === "vendor" ? "Seller" : "Buyer";
  const solRole = side === "vendor" ? "Seller’s solicitor" : "Buyer’s solicitor";
  if (!confirmer) return null;
  if (confirmer.kind === "agent") return { kind: "person", name: confirmer.name, side: "agent", role: "Your team", image: getAvatarPublicUrl(completion.completedBy?.image) };
  if (confirmer.kind === "solicitor") return { kind: "person", name: confirmer.firm, side: "solicitor", role: solRole };
  if (confirmer.kind === "helper") return { kind: "person", name: confirmer.name, side, role: clientRole };
  const names = principals.map((p) => p.name).filter(Boolean);
  return { kind: "person", name: names.length ? names.join(" & ") : side === "vendor" ? "The seller" : "The buyer", side, role: clientRole };
}

// Prettify a stored UserRole into a sentence-case title for the actor line.
function prettyRole(role: string | null | undefined): string {
  if (!role) return "Your team";
  const map: Record<string, string> = {
    director: "Director", negotiator: "Negotiator", sales_progressor: "Sales progressor",
    admin: "Admin", superadmin: "Admin", viewer: "Viewer",
  };
  if (map[role]) return map[role];
  const s = role.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

// The person who sent a manual chase — resolved name (from createdById) + role.
function senderActor(createdById: string | null, createdByRole: string | null, nameById: Map<string, string>, imageById: Map<string, string | null>): ChaseActor {
  const name = (createdById && nameById.get(createdById)) || "Your team";
  const image = createdById ? imageById.get(createdById) ?? null : null;
  return { kind: "person", name, role: prettyRole(createdByRole), side: "agent", image };
}

// (The private Mon-Fri-only addWorkingDays that lived here ignored bank
// holidays, so its predictions drifted from the senders across holiday weeks —
// replaced by the canonical calendar import above, critique #281 step 3.)
// Solicitor cadence fallback when a code has no SolicitorReminderRule row.
const SOL_FALLBACK = { graceWorkingDays: 5, repeatWorkingDays: 5, maxChases: 2 };

// The client auto-chase pipeline stops after this many emails, then hands the
// file to the team. Mirrors CLIENT_CHASE_COUNT_CAP in client-chase-cron.ts;
// duplicated as a plain constant so this read path pulls in no server-only deps.
const CLIENT_CHASE_CAP = 2;
// The solicitor auto-chase pipeline (softer cadence) also stops after 2, then
// escalates to the team. Mirrors the solicitor-confirm cap.
const SOLICITOR_CHASE_CAP = 2;

export type ChaseThreadState =
  | "scheduled"
  | "auto_chasing"
  | "handed_to_team"
  | "manual_chasing"
  | "escalated"
  | "snoozed"
  | "completed"
  | "cancelled";

export type ChaseEventKind =
  | "scheduled"
  | "auto_chase"
  | "handed"
  | "manual_chase"
  | "escalated"
  | "snoozed"
  | "resolved"
  | "cancelled";

export type ChaseDelivery = "sent" | "delivered" | "opened" | "bounced" | null;

// Visual category — drives the row's icon + accent colour, independent of the
// lifecycle `kind`. "email"/"auto" = a send, "team" = handover, "movement" = an
// enquiry hand-off, "milestone" = the exchange, etc.
export type ChaseEventCategory =
  | "email" | "team" | "danger" | "success" | "milestone" | "movement" | "calendar" | "hold";

// The person attributed to an event, shown as an avatar + full name + role. A
// `system` actor is Autopilot (no person). Null = no attribution (scheduling,
// movements, process events).
export type ChaseActor =
  | { kind: "system" }
  // image: resolved avatar URL for agent-side (staff) actors; null → the SVG
  // fallback. Client/solicitor actors keep their branded art, so it's optional.
  | { kind: "person"; name: string; role: string; side: "agent" | "vendor" | "purchaser" | "solicitor"; image?: string | null };

export type ChaseThreadEvent = {
  at: string; // ISO — serialisable for the client component
  kind: ChaseEventKind;
  category: ChaseEventCategory;
  title: string;
  detail?: string;
  subject?: string; // email subject, rendered italic beneath the title
  note?: { label: string; text: string }; // a labelled note block (outstanding items, etc.)
  actor?: ChaseActor | null;
  delivery?: ChaseDelivery;
  ordinal?: { n: number; of: number; by: "auto" | "you" };
  // The stored OutboundMessage this event sent, when there's a true-to-inbox copy
  // to open (the chase-email viewer). Absent on non-email events (replies, opens,
  // movements, resolved) and on legacy sends with no saved message.
  sentEmailId?: string;
};

const SYSTEM_ACTOR: ChaseActor = { kind: "system" };

export type ChaseThread = {
  id: string; // reminderLogId
  title: string;
  side: "vendor" | "purchaser";
  track: "client" | "solicitor" | "enquiry" | "exchange"; // which auto-chase lane owns this thread ("exchange" = the exchange-day overlay)
  trackLabel: string; // "Buyer" / "Seller" / "Buyer's solicitor" / "Seller's solicitor"
  state: ChaseThreadState;
  waitingOn: string; // who owes the action (the client, or the solicitor)
  autoChases: number;
  manualChases: number;
  totalChases: number;
  lastChasedAt: string | null;
  nextDueAt: string | null;
  nextIsAutomated: boolean; // true = autopilot sends next; false = reminder for the team
  escalatesAfter: number; // human chases before urgent
  escalated: boolean;
  snoozedUntil: string | null;
  startedAt: string; // ReminderLog.createdAt
  events: ChaseThreadEvent[];
  // Override target — lets the timeline edit/skip this thread's NEXT chase.
  // Null for enquiry / exchange threads (they aren't client/solicitor chases).
  overrideTarget:
    | { kind: "client"; contactId: string; milestoneCode: string }
    | { kind: "solicitor"; side: "vendor" | "purchaser"; milestoneCode: string }
    | { kind: "enquiry"; scope: "raise" | "reply"; milestoneCode: string }
    | null;
  overrideEdited: boolean;  // a subject/body edit is staged for the next chase
  overrideSkipped: boolean; // the next chase is set to skip
  // The upcoming send(s) for this step, per recipient lane — the "Up next"
  // cards. A step chased on BOTH lanes (e.g. searches: buyer + buyer's
  // solicitor) carries two. Empty when nothing more will send (done / capped
  // with no date / not chaseable). Additive: existing consumers ignore it.
  nextSends: NextSend[];
};

// One upcoming chase for a step, to a specific recipient lane.
export type NextSend = {
  lane: "client" | "solicitor";
  recipientLabel: string; // "Buyer · Mrs Guduri" / "Buyer's solicitor · Elena-Rose"
  dueAt: string | null; // ISO; null = no date (handed to team / capped)
  chaseNumber: number; // 1-based: which chase this will be
  capOf: number; // the lane's auto cap
  isAutomated: boolean; // true = autopilot sends it; false = a nudge for the team
  handedToTeam: boolean; // auto cap reached — it's on the team now
  // This lane's automated chase already went out in TODAY's morning run (the
  // cron is a once-a-weekday-morning tick). When true, dueAt is the NEXT send,
  // not an imminent one — so the UI says "Chased this morning" rather than a bare
  // "Due today" that reads as still-to-do. (chase-timeline accuracy pass.)
  sentThisMorning: boolean;
  overrideTarget: ChaseThread["overrideTarget"]; // drives the per-lane edit/skip
  edited: boolean; // a subject/body edit is staged for this lane's next send
  skipped: boolean; // this lane's next send is set to skip
  // Enquiry chases repeat until escalation rather than capping at N — set true so
  // the card shows "Next chase {date}" + an escalation deadline instead of the
  // milestone "chase N of cap" line. Omitted (undefined) on milestone/solicitor sends.
  untilEscalation?: boolean;
  escalatesAt?: string | null; // ISO — when it escalates to the file owner if no reply (enquiry sends)
};

export type ChaseTimelineStats = {
  active: number;
  dueToday: number;
  escalating: number;
  completed: number;
};

// Client-chase pause state (re-homed from the Reminders auto-emails card,
// chase-consolidation D4). null = chasing is live. Mirrors the honesty logic in
// lib/services/automated-emails-preview.ts (global > agency > file precedence).
export type ChasePauseState = {
  reason: "global" | "agency" | "file";
  agencyName: string | null;
} | null;

export type ChaseTimeline = {
  stats: ChaseTimelineStats;
  threads: ChaseThread[];
  pause: ChasePauseState;
};

function stripChase(name: string): string {
  return name.replace(/^Chase:\s*/i, "").trim();
}

function sideForCode(code: string | null): "vendor" | "purchaser" {
  return code?.toUpperCase().startsWith("V") ? "vendor" : "purchaser";
}

// State-precedence order for the thread list (most-urgent first).
const STATE_ORDER: Record<ChaseThreadState, number> = {
  escalated: 0,
  manual_chasing: 1,
  handed_to_team: 2,
  auto_chasing: 3,
  scheduled: 4,
  snoozed: 5,
  completed: 6,
  cancelled: 7,
};

export async function getChaseTimeline(
  transactionId: string,
  agencyId: string | null,
  prisma: Prisma.TransactionClient = appDb,
): Promise<ChaseTimeline> {
  // Ownership guard mirrors the reminder service: agency users are scoped by
  // agencyId; internal staff (null) already passed the page's scope check.
  const tx = await prisma.propertyTransaction.findFirst({
    where: agencyId ? { id: transactionId, agencyId } : { id: transactionId },
    select: {
      id: true,
      activeBuyerRoundId: true,
      // Round start = the relist moment. Solicitor chases dated before it belong
      // to the previous buyer and are scoped out below (critique #299).
      activeBuyerRound: { select: { createdAt: true } },
      clientEmailsPaused: true,
      agency: { select: { chaseEmailsEnabled: true, name: true } },
      completionDate: true,
      exchangeDayStartedAt: true,
      exchangeDayCancelledAt: true,
      exchangedAt: true,
      exchangeDayMorningEmailAt: true,
      exchangeDayMiddayEmailAt: true,
      exchangeDayAfternoonEmailAt: true,
      exchangeDayClientMorningEmailAt: true,
      exchangeDayClientAuthorityEmailAt: true,
    },
  });
  if (!tx) throw new Error("Transaction not found");

  const [logs, contacts, clientStates, chaseMsgs, solStates, raiseChase, enquiryTracker, completions, solRules, chaseSends, autoChaseMsgs, manualNotes] = await Promise.all([
    prisma.reminderLog.findMany({
      // Relist safety: file-level (null) + active-round only, so a previous
      // buyer's cancelled/completed PM logs don't render as "resolved" threads
      // in the new buyer's timeline.
      // Completion steps (VM20/PM27) are excluded outright (critique #299):
      // clients can't confirm completion and the client-chase cron never sends
      // for these codes, so showing a "queued" completion chase here predicted
      // an email that can never exist.
      where: {
        transactionId,
        status: { in: ["active", "completed", "cancelled"] },
        OR: [{ buyerRoundId: null }, { buyerRoundId: tx.activeBuyerRoundId }],
        reminderRule: { targetMilestoneCode: { notIn: [...COMPLETION_REMINDER_CODES] } },
      },
      select: {
        id: true,
        status: true,
        nextDueDate: true,
        snoozedUntil: true,
        statusReason: true,
        createdAt: true,
        updatedAt: true,
        reminderRule: {
          select: { name: true, targetMilestoneCode: true, graceDays: true, repeatEveryDays: true, escalateAfterChases: true },
        },
        chaseTasks: {
          select: {
            id: true, status: true, priority: true, chaseCount: true, manualChaseCount: true,
            lastChasedAt: true, fallbackKind: true, escalatedAt: true, updatedAt: true,
            escalatedBy: { select: { name: true, image: true } },
          },
          orderBy: { updatedAt: "desc" },
        },
      },
    }),
    prisma.contact.findMany({
      where: { propertyTransactionId: transactionId },
      select: { id: true, name: true, roleType: true, isPrincipal: true, exchangeAuthorityGivenAt: true, buyerRoundId: true },
    }),
    prisma.clientChaseState.findMany({
      // Relist safety: file-level (null) + active-round only, so the new buyer's
      // live thread doesn't inherit the previous buyer's chase counts + dates
      // (the clientByCode map below keeps the highest chaseCount per code).
      where: { transactionId, OR: [{ buyerRoundId: null }, { buyerRoundId: tx.activeBuyerRoundId }] },
      select: { contactId: true, milestoneCode: true, chaseCount: true, firstChasedAt: true, lastChasedAt: true, status: true, statusReason: true },
    }),
    prisma.outboundMessage.findMany({
      where: { transactionId, purpose: "chase", isAutomated: false },
      select: { id: true, chaseTaskId: true, createdAt: true, recipientName: true, deliveredAt: true, openedAt: true, subject: true, createdById: true, createdByRole: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.solicitorChaseState.findMany({
      where: { transactionId },
      select: { side: true, milestoneCode: true, chaseCount: true, firstChasedAt: true, lastChasedAt: true, resolvedAt: true, status: true, statusReason: true, createdAt: true, snoozeUntil: true },
    }),
    // Enquiries run on their own trackers (not ReminderLogs): the raise-chase
    // (get enquiries raised) then the reply-loop tracker (whose court is it in).
    prisma.enquiryRaiseChase.findUnique({
      where: { transactionId },
      select: { openedAt: true, lastNudgedAt: true, lastTarget: true, nudgeCount: true, escalatedAt: true, closedAt: true },
    }),
    prisma.enquiryTracker.findUnique({
      where: { transactionId },
      select: { currentlyWith: true, openedAt: true, lastMovementAt: true, lastChasedAt: true, lastTouchAt: true, chaseCount: true, escalatedAt: true, snoozedUntil: true, closedAt: true, awaitingPackAt: true, outstandingNote: true,
        // Reply / handover movements, so the timeline shows the ball passing
        // between the two solicitors (e.g. "Replies received, now with the
        // buyer's solicitor") — without it, a same-day chase + handover read as
        // a contradiction (27 Whitebeam Close, 2026-10-19).
        movements: { where: { status: "accepted" }, orderBy: { occurredAt: "asc" }, select: { occurredAt: true, note: true, kind: true, flipsCourtTo: true } } },
    }),
    // Active-round milestone completions — the source of truth for whether a
    // solicitor step is still outstanding (SolicitorChaseState.status is stale:
    // confirming a step never closes the row) and for the solicitor snooze
    // (expectedDate), plus the step name for the thread title.
    prisma.milestoneCompletion.findMany({
      where: { transactionId, ...milestoneScopeWhere(forRound(tx.activeBuyerRoundId ?? null, transactionId)) },
      select: {
        state: true, expectedDate: true, completedAt: true, eventDate: true,
        confirmedByPortal: true, confirmedByContactId: true, confirmedBySolicitorFirmId: true,
        confirmedBySolicitorFirm: { select: { name: true } },
        completedBy: { select: { name: true, image: true } },
        milestoneDefinition: { select: { code: true, side: true, name: true } },
      },
    }),
    // Per-code solicitor cadence (grace/repeat/cap) so we can predict the next —
    // and the FIRST — solicitor chase date, mirroring the sender.
    prisma.solicitorReminderRule.findMany({
      select: { milestoneCode: true, graceWorkingDays: true, repeatWorkingDays: true, maxChases: true, anchorMilestoneCode: true, useAnchorEventDate: true, active: true },
    }),
    // Per-send records for the enquiry chases (raise + reply-loop), so the timeline
    // can show ONE row per nudge that actually went, rather than a single
    // "N nudges so far" line synthesised from the tracker's counter.
    prisma.chaseSend.findMany({
      where: { transactionId, kind: { in: ["raise", "reply_loop"] } },
      select: { kind: true, recipient: true, recipientName: true, sentAt: true, openedAt: true },
      orderBy: { sentAt: "asc" },
    }),
    // The AUTOMATED chase emails we sent (client/solicitor auto-chases + every
    // enquiry nudge). Each stores the exact HTML (sentEmailHtml), so the timeline
    // rows that came from chase-state dates / ChaseSend records can be matched to
    // their saved copy by send time and opened. Only metadata here; the body is
    // fetched on click via getSentChaseEmailAction.
    prisma.outboundMessage.findMany({
      where: { transactionId, purpose: "chase", isAutomated: true },
      select: { id: true, sentAt: true, isEnquiryChase: true },
      orderBy: { sentAt: "asc" },
    }),
    // The "I chased them" button records an action with an internal marker.
    // Fetch only the matching IDs. An actual message can have the same text.
    prisma.outboundMessage.findMany({
      where: { transactionId, type: "outbound", purpose: "chase", isAutomated: false,
        chaseTaskId: { not: null }, content: "Manual chase recorded.", contactIds: { isEmpty: true },
        recipientName: null, subject: null, providerMessageId: null,
        sentAt: null, deliveredAt: null, openedAt: null, failedAt: null },
      select: { id: true },
    }),
  ]);

  // Match a "sent" timeline event to its saved email (OutboundMessage) by send
  // time, so the row can be opened. Auto-chase + enquiry events come from
  // chase-state dates / ChaseSend records that don't reference the message, but
  // both are written at the same instant, so a tight time window is exact in
  // practice. `isEnquiry` keeps enquiry nudges and milestone chases from matching
  // each other; claiming prevents two rows sharing one message.
  const autoMsgsClaimed = new Set<string>();
  function matchAutoSentEmail(at: Date | null | undefined, isEnquiry: boolean): string | undefined {
    if (!at) return undefined;
    const t = at.getTime();
    let best: { id: string; dt: number } | null = null;
    for (const m of autoChaseMsgs) {
      if (!m.sentAt || autoMsgsClaimed.has(m.id)) continue;
      if (!!m.isEnquiryChase !== isEnquiry) continue;
      const dt = Math.abs(new Date(m.sentAt).getTime() - t);
      if (dt > 180_000) continue; // within 3 minutes of the recorded send
      if (!best || dt < best.dt) best = { id: m.id, dt };
    }
    if (!best) return undefined;
    autoMsgsClaimed.add(best.id);
    return best.id;
  }

  // Milestone completion keyed by "side|code" (side matches SolicitorChaseState.side).
  const completionByKey = new Map<string, (typeof completions)[number]>();
  for (const mc of completions) {
    const def = mc.milestoneDefinition;
    if (def) completionByKey.set(`${def.side}|${def.code}`, mc);
  }

  // Agent edit/skip overrides keyed "targetKey|code" (contact:<id>|CODE, sol:<side>|CODE).
  const overrideRows = await getChaseOverridesForTimeline(transactionId, prisma);
  const overrideByKey = new Map<string, { edited: boolean; skipped: boolean }>();
  for (const o of overrideRows) {
    overrideByKey.set(`${o.targetKey}|${o.milestoneCode}`, {
      edited: !!(o.subjectOverride || o.bodyOverride),
      skipped: o.skipNext,
    });
  }

  const buyerName = contacts.find((c) => c.roleType === "purchaser" && isActiveRoundContact(c, tx.activeBuyerRoundId))?.name ?? "the buyer";
  const sellerName = contacts.find((c) => c.roleType === "vendor")?.name ?? "the seller";

  // Resolve the names of whoever sent each manual chase (for the actor line).
  const senderIds = Array.from(new Set(chaseMsgs.map((m) => m.createdById).filter((x): x is string => !!x)));
  const senderNameById = new Map<string, string>();
  const senderImageById = new Map<string, string | null>();
  if (senderIds.length) {
    const users = await prisma.user.findMany({ where: { id: { in: senderIds } }, select: { id: true, name: true, image: true } });
    for (const u of users) { senderNameById.set(u.id, u.name); senderImageById.set(u.id, getAvatarPublicUrl(u.image)); }
  }

  // Index client-chase state + manual messages by the thread they belong to.
  const clientByCode = new Map<string, (typeof clientStates)[number]>();
  for (const cs of clientStates) {
    const prev = clientByCode.get(cs.milestoneCode);
    if (!prev || cs.chaseCount > prev.chaseCount) clientByCode.set(cs.milestoneCode, cs);
  }
  // Round-scope the solicitor counter to the CURRENT buyer (critique #299). The
  // row has no buyer tag, so on a relisted file a previous buyer's chases get
  // dropped by the relist-date boundary (solChasesInRound). A stale row is also
  // treated as "active" so an old escalation doesn't read as "with your team".
  const solRoundStart = tx.activeBuyerRound?.createdAt ?? null;
  const solStatesScoped = solStates.map((s) => {
    const sc = solChasesInRound(s, s.side as "vendor" | "purchaser", solRoundStart);
    return sc.stale
      ? { ...s, chaseCount: sc.count, firstChasedAt: sc.firstAt, lastChasedAt: sc.lastAt, status: "active", resolvedAt: null }
      : { ...s, chaseCount: sc.count, firstChasedAt: sc.firstAt, lastChasedAt: sc.lastAt };
  });
  const solByCode = new Map<string, (typeof solStatesScoped)[number]>();
  for (const s of solStatesScoped) {
    const prev = solByCode.get(s.milestoneCode);
    if (!prev || s.chaseCount > prev.chaseCount) solByCode.set(s.milestoneCode, s);
  }
  const recordedManually = new Set(manualNotes.map(m => m.id));
  const msgsByTask = new Map<string, typeof chaseMsgs>();
  for (const m of chaseMsgs) {
    if (!m.chaseTaskId) continue;
    const arr = msgsByTask.get(m.chaseTaskId) ?? [];
    arr.push(m);
    msgsByTask.set(m.chaseTaskId, arr);
  }

  const solRuleByCode = new Map(solRules.map((r) => [r.milestoneCode, r]));

  // Holds: a future-dated quiet spell (a reschedule from the timeline, the
  // solicitor's expected date, or a reminder snooze). The sender won't fire
  // before it, so every displayed next-send date is the LATER of the natural
  // cadence date and the hold — the date shown is the date it sends.
  const futureDate = (d: Date | null | undefined): Date | null =>
    d && d.getTime() > Date.now() ? d : null;
  const laterDate = (a: Date | null, b: Date | null): Date | null =>
    a && b ? (a > b ? a : b) : (a ?? b);
  // Automated chases send on a once-a-weekday-MORNING cron (solicitor ~09:00,
  // client ~09:30 UTC). After that window has passed, a chase that is "due today"
  // but hasn't gone is NOT imminent — its next real attempt is the next working
  // morning. So once the morning is done, we treat today as spent.
  const nowForWindow = new Date();
  const nowUtcMin = nowForWindow.getUTCHours() * 60 + nowForWindow.getUTCMinutes();
  const morningSendDoneToday = nowUtcMin >= 10 * 60 + 30; // past both crons (10:30 UTC)

  // A scheduled automated chase must always carry a real FORWARD date (critique
  // #299) — but an honest one: never the date it already missed, and never a bare
  // "today" once today's one morning send window has already run. A past/overdue
  // (or missed-today) date rolls to the next working MORNING the cron will fire:
  // today if the window hasn't run yet, otherwise the next working day.
  const forwardDue = (d: Date | null): Date | null => {
    if (!d) return null;
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
    if (d.getTime() >= startOfToday.getTime() && !(toUKDateStr(d) === todayStr && morningSendDoneToday)) return d;
    // Overdue, or due-today-but-the-window-has-passed → next working morning.
    const base = new Date();
    if (morningSendDoneToday) base.setDate(base.getDate() + 1);
    base.setHours(6, 0, 0, 0); // 06:00 like setUkChaseTime, before the working day
    return rollToWorkingDay(base);
  };
  // This lane already chased in today's morning run (UK day match on lastChasedAt).
  const chasedThisMorning = (lastChasedAt: Date | null | undefined): boolean =>
    !!lastChasedAt && toUKDateStr(lastChasedAt) === todayStr;

  // Predict the next solicitor chase for a step: from an existing chase-state
  // (last chased + repeat), or — when never chased yet — the FIRST chase from the
  // step's prerequisite completion + grace (mirrors the sender's working-day
  // cadence). Returns null when the step isn't solicitor-chased, is already done,
  // or its prerequisite isn't complete yet (nothing to anchor on).
  function solicitorNextSend(side: "vendor" | "purchaser", code: string | null): NextSend | null {
    if (!code || !solicitorCodesForSide(side).has(code)) return null;
    const rule = solRuleByCode.get(code);
    if (rule && rule.active === false) return null;
    const mc = completionByKey.get(`${side}|${code}`);
    if (mc && (mc.state === "complete" || mc.state === "not_required")) return null; // done
    const grace = rule?.graceWorkingDays ?? SOL_FALLBACK.graceWorkingDays;
    const repeat = rule?.repeatWorkingDays ?? SOL_FALLBACK.repeatWorkingDays;
    const cap = rule?.maxChases ?? SOL_FALLBACK.maxChases;
    const label = side === "vendor" ? "Seller's solicitor" : "Buyer's solicitor";
    const target = { kind: "solicitor" as const, side, milestoneCode: code };
    const ov = overrideByKey.get(`sol:${side}|${code}`);
    const edited = !!ov?.edited, skipped = !!ov?.skipped;
    const st = solByCode.get(code);
    // Both holds the sender respects: the solicitor's expected date and a
    // timeline reschedule (SolicitorChaseState.snoozeUntil).
    const hold = laterDate(futureDate(mc?.expectedDate), futureDate(st?.snoozeUntil));
    if (st && (st.chaseCount > 0 || st.status !== "active")) {
      const capped = st.chaseCount >= cap || st.status === "escalated";
      const base = !capped && st.lastChasedAt ? addWorkingDays(st.lastChasedAt, repeat) : null;
      const dueAt = capped ? null : forwardDue(laterDate(base, hold));
      return { lane: "solicitor", recipientLabel: label, dueAt: dueAt ? dueAt.toISOString() : null,
        chaseNumber: Math.min(st.chaseCount + 1, cap), capOf: cap, isAutomated: !capped, handedToTeam: capped,
        sentThisMorning: chasedThisMorning(st.lastChasedAt), overrideTarget: target, edited, skipped };
    }
    // Never chased yet (no state row, or a hold-only row from a reschedule) →
    // project the first chase from the prerequisite (or the rule's explicit
    // anchor) completion + grace.
    const anchorCodes = rule?.anchorMilestoneCode ? [rule.anchorMilestoneCode] : (DIRECT_PREREQUISITES[code] ?? []);
    if (anchorCodes.length === 0) return null;
    let anchor: Date | null = null;
    for (const p of anchorCodes) {
      const pmc = completionByKey.get(`${side}|${p}`);
      const when = pmc && pmc.state === "complete" ? (pmc.eventDate ?? pmc.completedAt) : null;
      if (!when) return null; // a prerequisite isn't done → can't chase yet
      const t = new Date(when);
      if (!anchor || t > anchor) anchor = t;
    }
    if (!anchor) return null;
    const firstDue = forwardDue(laterDate(addWorkingDays(anchor, grace), hold)) as Date;
    return { lane: "solicitor", recipientLabel: label, dueAt: firstDue.toISOString(),
      chaseNumber: 1, capOf: cap, isAutomated: true, handedToTeam: false, sentThisMorning: false, overrideTarget: target, edited, skipped };
  }

  const todayStr = toUKDateStr(new Date());
  const nowMs = Date.now();

  // Guard against phantom chases: an ACTIVE reminder log only represents a real,
  // live chase if the step it targets is actually OPEN (available). An active log
  // against a locked / already-complete / missing step is a phantom — e.g. a
  // straggler from before the VM7↔PM7 contract-pack auto-complete shipped
  // (2026-09-17) — and must not show as "scheduled / autopilot will send". It
  // reappears automatically once the step opens. Completed/cancelled logs are
  // history and always shown.
  const chaseableLogs = logs.filter((log) => {
    if (log.status !== "active") return true;
    const c = log.reminderRule.targetMilestoneCode;
    if (!c) return true;
    const comp = completionByKey.get(`${sideForCode(c)}|${c}`);
    return comp?.state === "available";
  });

  const threads: ChaseThread[] = chaseableLogs.map((log) => {
    const rule = log.reminderRule;
    const code = rule.targetMilestoneCode;
    const side = sideForCode(code);
    const task = log.chaseTasks[0] ?? null; // most-recently-updated
    const cs = code ? clientByCode.get(code) : undefined;
    const sol = code ? solByCode.get(code) : undefined;
    // A milestone is chased on ONE auto lane: to the solicitor (confirmation
    // steps) or to the client. Solicitor state, when present, owns the thread.
    const track: "client" | "solicitor" = sol ? "solicitor" : "client";
    const autoState = track === "solicitor" ? sol : cs;
    const cap = track === "solicitor" ? SOLICITOR_CHASE_CAP : CLIENT_CHASE_CAP;

    const manualChases = task?.manualChaseCount ?? 0;
    // Auto count reads from whichever auto lane owns this thread (same source as
    // the auto events shown), falling back to the honest total-minus-manual.
    const autoChases = autoState ? autoState.chaseCount : Math.max(0, (task?.chaseCount ?? 0) - manualChases);
    const totalChases = autoChases + manualChases;
    const escalated = task?.priority === "escalated";

    // A future-dated hold doesn't pause the thread — it IS the next chase date
    // (the sender resumes by itself once it passes). Per-lane: the client cron
    // respects the reminder log's snoozedUntil; the solicitor cron respects the
    // expected date + SolicitorChaseState.snoozeUntil (handled inside
    // solicitorNextSend). The thread-level hold drives the history event.
    const clientHold = futureDate(log.snoozedUntil);
    const solHold = sol && code
      ? laterDate(futureDate(completionByKey.get(`${side}|${code}`)?.expectedDate), futureDate(sol.snoozeUntil))
      : null;
    const snoozeAt = track === "solicitor" ? (solHold ?? clientHold) : clientHold;

    // Autopilot sends next only while its lane is still active and under cap;
    // otherwise "next" is a reminder for the team to act.
    // Both-lanes hand-off (critique #299). A step can be auto-chased on BOTH the
    // solicitor and the client at once (the solicitor confirms, then forwards the
    // result to the client so they can confirm too). It's only "handed to your
    // team" once EVERY auto lane has used up its chases — while any lane is still
    // sending, autopilot keeps going and the step stays "auto-chasing".
    const solStillAuto = !!sol && sol.status === "active" && sol.chaseCount < SOLICITOR_CHASE_CAP;
    const clientStillAuto = !!cs && cs.status === "active" && cs.chaseCount < CLIENT_CHASE_CAP;
    const anyLaneStillAuto = solStillAuto || clientStillAuto;
    const solCapped = !!sol && (sol.chaseCount >= SOLICITOR_CHASE_CAP || sol.status === "escalated");
    const clientCapped = !!task?.fallbackKind || (!!cs && cs.chaseCount >= CLIENT_CHASE_CAP);
    const nextIsAutomated = anyLaneStillAuto;
    const autoHandedOff = !anyLaneStillAuto && (solCapped || clientCapped);

    let state: ChaseThreadState;
    if (log.status === "completed") state = "completed";
    else if (log.status === "cancelled") state = "cancelled";
    else if (escalated) state = "escalated";
    else if (manualChases > 0) state = "manual_chasing";
    else if (autoHandedOff) state = "handed_to_team";
    else if (autoChases > 0 || nextIsAutomated) state = "auto_chasing";
    else state = "scheduled";

    const clientName = side === "vendor" ? sellerName : buyerName;
    const waitingOn = track === "solicitor"
      ? (side === "vendor" ? "the seller's solicitor" : "the buyer's solicitor")
      : clientName;
    const trackLabel = track === "solicitor"
      ? (side === "vendor" ? "Seller's solicitor" : "Buyer's solicitor")
      : (side === "vendor" ? "Seller" : "Buyer");

    // Who the chase is for, capitalised for use at the start of a line.
    const forLabel = track === "solicitor" ? trackLabel : clientName;

    // ── Events (most-recent first) ──
    const events: ChaseThreadEvent[] = [];
    events.push({
      at: log.createdAt.toISOString(),
      kind: "scheduled",
      category: "calendar",
      title: `Chase scheduled for ${waitingOn}`,
      detail: rule.graceDays
        ? `If there’s no reply, follow-up is due in ${rule.graceDays} working day${rule.graceDays === 1 ? "" : "s"}.`
        : "Waiting for confirmation of the milestone.",
    });

    // Auto-chases from the owning lane (client or solicitor state, capped at 2).
    if (autoState && autoState.chaseCount > 0) {
      const autoDates = [autoState.firstChasedAt, autoState.chaseCount >= 2 ? autoState.lastChasedAt : null].filter(Boolean) as Date[];
      autoDates.forEach((d, i) => {
        events.push({
          at: d.toISOString(),
          kind: "auto_chase",
          category: "email",
          title: `Chase emailed to ${waitingOn}`,
          actor: SYSTEM_ACTOR,
          delivery: "sent",
          ordinal: { n: i + 1, of: Math.min(autoState.chaseCount, cap), by: "auto" },
          sentEmailId: matchAutoSentEmail(d, false),
        });
      });
      if (state !== "auto_chasing" && state !== "scheduled" && autoState.chaseCount >= cap && autoState.lastChasedAt) {
        events.push({
          at: autoState.lastChasedAt.toISOString(),
          kind: "handed",
          category: "team",
          title: "Chase handed to your team",
          detail: `${forLabel} · Automatic chase limit reached after ${cap} emails.`,
          actor: SYSTEM_ACTOR,
        });
      }
    }

    // Manual chases (from OutboundMessage on this thread's task).
    const msgs = task ? msgsByTask.get(task.id) ?? [] : [];
    msgs.forEach((m, i) => {
      if (recordedManually.has(m.id)) {
        events.push({
          at: m.createdAt.toISOString(), kind: "manual_chase", category: "team",
          title: "Manual chase recorded",
          actor: senderActor(m.createdById, m.createdByRole, senderNameById, senderImageById),
          ordinal: { n: i + 1, of: msgs.length, by: "you" },
        });
        return;
      }
      events.push({
        at: m.createdAt.toISOString(),
        kind: "manual_chase",
        // A manual chase can go to a different recipient than this thread's auto
        // lane (e.g. the agent emails the client on a solicitor-owned thread), so
        // name who the message ACTUALLY went to, not the lane's default.
        category: "email",
        title: `Chase emailed to ${m.recipientName || waitingOn}`,
        subject: m.subject ?? undefined,
        actor: senderActor(m.createdById, m.createdByRole, senderNameById, senderImageById),
        delivery: m.openedAt ? "opened" : m.deliveredAt ? "delivered" : "sent",
        ordinal: { n: i + 1, of: msgs.length, by: "you" },
        sentEmailId: m.id,
      });
    });

    if (escalated && task?.escalatedAt) {
      events.push({
        at: task.escalatedAt.toISOString(),
        kind: "escalated",
        category: "danger",
        title: "Escalated to the file owner",
        detail: `No reply after ${manualChases} team chase${manualChases === 1 ? "" : "s"}.`,
        actor: task.escalatedBy?.name ? { kind: "person", name: task.escalatedBy.name, side: "agent", role: "Your team", image: getAvatarPublicUrl(task.escalatedBy.image) } : SYSTEM_ACTOR,
      });
    }
    if (state === "completed") {
      const comp = completionByKey.get(`${side}|${code}`);
      const sideContacts = contacts
        .filter((c) => (side === "vendor" ? c.roleType === "vendor" : c.roleType === "purchaser") && isActiveRoundContact(c, tx.activeBuyerRoundId))
        .map((c) => ({ id: c.id, name: c.name, isPrincipal: c.isPrincipal }));
      // §3c — a chase also closes when the milestone becomes NOT REQUIRED (e.g. a sale-details
      // change), not only when it is confirmed. The ReminderLog.statusReason records which
      // ("Milestone marked not required" vs "Milestone completed"); word the event accordingly
      // instead of always saying "confirmed".
      const notRequired = /not required/i.test(log.statusReason ?? "");
      events.push({
        at: (comp?.completedAt ?? log.updatedAt).toISOString(),
        kind: "resolved",
        category: "success",
        title: notRequired ? "Step no longer required" : "Milestone confirmed",
        detail: notRequired ? "This step no longer applies to the sale, so its chase was closed." : "Chase closed.",
        actor: notRequired ? SYSTEM_ACTOR : confirmerActor(comp, sideContacts, side),
      });
    }
    if (state === "cancelled") {
      events.push({ at: log.updatedAt.toISOString(), kind: "cancelled", category: "hold", title: "Chase stopped", detail: log.statusReason ?? "The milestone was completed separately." });
    }
    if (snoozeAt) {
      events.push({ at: snoozeAt.toISOString(), kind: "snoozed", category: "calendar", title: `Next chase moved to ${toUKDateStr(snoozeAt)}`, detail: (track === "solicitor" ? sol?.statusReason : log.statusReason) ?? undefined });
    }

    events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

    // Override target for edit/skip-the-next-chase from the timeline.
    const clientContactId = cs?.contactId ?? contacts.find((c) => c.roleType === side && isActiveRoundContact(c, tx.activeBuyerRoundId))?.id ?? null;
    const overrideTarget: ChaseThread["overrideTarget"] =
      !code ? null
      : track === "solicitor" ? { kind: "solicitor", side, milestoneCode: code }
      : clientContactId ? { kind: "client", contactId: clientContactId, milestoneCode: code }
      : null;
    const ovKey = overrideTarget
      ? `${overrideTarget.kind === "solicitor" ? `sol:${overrideTarget.side}` : `contact:${overrideTarget.contactId}`}|${code}`
      : null;
    const ov = ovKey ? overrideByKey.get(ovKey) : undefined;

    // Up-next cards: the client's next reminder (while the client log is live)
    // AND the solicitor's next chase for the same step (searches, contract pack,
    // etc. are chased on both lanes). Either may be null.
    const clientOverrideTarget = code && clientContactId
      ? { kind: "client" as const, contactId: clientContactId, milestoneCode: code } : null;
    // Only build the client "up next" when the client lane really owns a chase for
    // this step — the lane owns the thread (track === "client"), OR there's a real
    // ClientChaseState for it (a genuine dual-lane step like searches). A bare
    // active ReminderLog on a SOLICITOR-owned step is not a client chase, so it
    // must not conjure a phantom buyer card on the solicitor thread.
    const clientHandedToTeam = !!cs && cs.chaseCount >= CLIENT_CHASE_CAP;
    const clientDue = clientHandedToTeam ? null : forwardDue(laterDate(log.nextDueDate, clientHold));
    const clientNext: NextSend | null = (log.status === "active" && (track === "client" || !!cs))
      ? {
          lane: "client",
          recipientLabel: `${side === "vendor" ? "Seller" : "Buyer"} · ${clientName}`,
          // Null once handed to the team (mirrors the solicitor lane) so the card
          // reads "With your team", not a future date that looks like an auto-send.
          dueAt: clientDue ? clientDue.toISOString() : null,
          chaseNumber: Math.min((cs?.chaseCount ?? 0) + 1, CLIENT_CHASE_CAP),
          capOf: CLIENT_CHASE_CAP,
          isAutomated: !cs || (cs.status === "active" && cs.chaseCount < CLIENT_CHASE_CAP),
          handedToTeam: clientHandedToTeam,
          sentThisMorning: chasedThisMorning(task?.lastChasedAt),
          overrideTarget: clientOverrideTarget,
          edited: !!(clientContactId && overrideByKey.get(`contact:${clientContactId}|${code}`)?.edited),
          skipped: !!(clientContactId && overrideByKey.get(`contact:${clientContactId}|${code}`)?.skipped),
        }
      : null;
    const solNext = solicitorNextSend(side, code);
    // While any lane is still auto-chasing, don't surface an exhausted lane's
    // "with your team" card — the step isn't handed over yet (critique #299). Only
    // the still-auto lane's "Next: chase" shows; both show once fully handed off.
    const nextSends: NextSend[] = [clientNext, solNext]
      .filter((s): s is NextSend => s != null)
      .filter((s) => !(anyLaneStillAuto && s.handedToTeam));

    // Row date = the SOONEST upcoming chase across BOTH lanes (solicitor +
    // client), so the list's little date matches the "Up next" panel. Previously
    // this used only the client log's nextDueDate and hid an earlier solicitor
    // chase: a management-pack step showed the client date (3 Dec) while the
    // solicitor nudge was actually due sooner (26 Nov). ISO strings sort
    // chronologically. (critique #300)
    const soonestSendAt = nextSends
      .map((s) => s.dueAt)
      .filter((d): d is string => !!d)
      .sort()[0] ?? null;

    return {
      id: log.id,
      title: stripChase(rule.name),
      side,
      track,
      trackLabel,
      state,
      waitingOn,
      autoChases,
      manualChases,
      totalChases,
      lastChasedAt: task?.lastChasedAt?.toISOString() ?? null,
      nextDueAt: soonestSendAt ?? (log.status === "active" ? (laterDate(log.nextDueDate, clientHold) as Date).toISOString() : null),
      nextIsAutomated,
      escalatesAfter: rule.escalateAfterChases,
      escalated,
      snoozedUntil: snoozeAt ? snoozeAt.toISOString() : null,
      startedAt: log.createdAt.toISOString(),
      events,
      overrideTarget,
      overrideEdited: ov?.edited ?? false,
      overrideSkipped: ov?.skipped ?? false,
      nextSends,
    };
  });

  // ── Enquiry threads (their own trackers, not ReminderLogs) ──
  const buyerSolLabel = "the buyer's solicitor";
  const sellerSolLabel = "the seller's solicitor";

  if (raiseChase) {
    const closed = !!raiseChase.closedAt;
    const esc = !!raiseChase.escalatedAt;
    const n = raiseChase.nudgeCount;
    const state: ChaseThreadState = closed ? "completed" : esc ? "escalated" : n > 0 ? "auto_chasing" : "scheduled";
    const events: ChaseThreadEvent[] = [{
      at: raiseChase.openedAt.toISOString(), kind: "scheduled", category: "calendar", title: "Follow-up started for initial enquiries",
      detail: "Waiting for the buyer’s solicitor to raise enquiries.",
    }];
    // One row per nudge that actually sent (ChaseSend records). Falls back to a
    // single synthesised row for legacy files predating ChaseSend logging.
    const raiseSends = chaseSends.filter((c) => c.kind === "raise");
    if (raiseSends.length > 0) {
      raiseSends.forEach((cs, i) => {
        const tgt = cs.recipient === "buyer" ? "the buyer" : buyerSolLabel;
        const detail = cs.recipientName
          ? (cs.recipient === "buyer" ? `To ${cs.recipientName}.` : `To ${cs.recipientName}, buyer’s solicitor.`)
          : `To ${tgt}.`;
        events.push({
          at: cs.sentAt.toISOString(), kind: "auto_chase", category: "email",
          title: "Initial enquiries chased", detail,
          actor: SYSTEM_ACTOR, delivery: cs.openedAt ? "opened" : "sent",
          ordinal: { n: i + 1, of: raiseSends.length, by: "auto" },
          sentEmailId: matchAutoSentEmail(cs.sentAt, true),
        });
      });
    } else if (raiseChase.lastNudgedAt && n > 0) {
      const tgt = raiseChase.lastTarget === "buyer" ? "the buyer" : buyerSolLabel;
      events.push({ at: raiseChase.lastNudgedAt.toISOString(), kind: "auto_chase", category: "email", title: "Initial enquiries chased", detail: `To ${tgt}.`, actor: SYSTEM_ACTOR, delivery: "sent", ordinal: { n, of: n, by: "auto" } });
    }
    if (raiseChase.escalatedAt) events.push({ at: raiseChase.escalatedAt.toISOString(), kind: "escalated", category: "danger", title: "Escalated to the file owner", detail: "Initial enquiries were still outstanding after repeated follow-ups.", actor: SYSTEM_ACTOR });
    if (raiseChase.closedAt) events.push({ at: raiseChase.closedAt.toISOString(), kind: "resolved", category: "success", title: "Initial enquiries raised", detail: "Now waiting for replies." });
    events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    // Predict the upcoming nudge (date + who) and the escalation deadline, so the
    // raise chase shows the same "Up next" card as milestone chases.
    const rcState = {
      openedAt: raiseChase.openedAt,
      lastNudgedAt: raiseChase.lastNudgedAt,
      lastTarget: raiseChase.lastTarget,
      nudgeCount: raiseChase.nudgeCount,
      escalatedAt: raiseChase.escalatedAt,
      // The raise chaser's hold: PM14's expected date (set by the enquiries
      // page's date control OR a reschedule from this timeline). The cron reads
      // the same field, so the predicted date here matches what actually fires.
      expectedDate: completionByKey.get("purchaser|PM14")?.expectedDate ?? null,
    };
    const rcNextAt = closed ? null : raiseChaseNextNudgeAt(rcState);
    const rcEscalateAt = closed ? null : raiseChaseEscalateAt(rcState);
    const rcTarget = raiseChaseTargetNext(rcState);
    const rcOvTarget = { kind: "enquiry" as const, scope: "raise" as const, milestoneCode: ENQUIRY_OVERRIDE_CODE };
    const rcOv = overrideByKey.get(`enq:raise|${ENQUIRY_OVERRIDE_CODE}`);
    const rcNext: NextSend | null = closed
      ? null
      : {
          lane: rcTarget === "buyer" ? "client" : "solicitor",
          recipientLabel: rcTarget === "buyer" ? "Buyer" : "Buyer's solicitor",
          dueAt: rcNextAt ? rcNextAt.toISOString() : null,
          chaseNumber: n + 1,
          capOf: 0,
          isAutomated: !esc,
          handedToTeam: esc,
          sentThisMorning: chasedThisMorning(raiseChase.lastNudgedAt),
          overrideTarget: rcOvTarget,
          edited: !!rcOv?.edited,
          skipped: !!rcOv?.skipped,
          untilEscalation: true,
          escalatesAt: rcEscalateAt ? rcEscalateAt.toISOString() : null,
        };
    threads.push({
      id: "enquiry-raise", title: "Getting enquiries raised", side: "purchaser", track: "enquiry",
      trackLabel: "Buyer's solicitor", state, waitingOn: buyerSolLabel,
      autoChases: n, manualChases: 0, totalChases: n,
      lastChasedAt: raiseChase.lastNudgedAt?.toISOString() ?? null,
      nextDueAt: rcNextAt ? rcNextAt.toISOString() : null, nextIsAutomated: !closed && !esc,
      escalatesAfter: 0, escalated: esc, snoozedUntil: null,
      startedAt: raiseChase.openedAt.toISOString(), events,
      overrideTarget: closed ? null : rcOvTarget, overrideEdited: !!rcOv?.edited, overrideSkipped: !!rcOv?.skipped,
      nextSends: rcNext ? [rcNext] : [],
    });
  }

  if (enquiryTracker) {
    const et = enquiryTracker;
    const closed = !!et.closedAt;
    const esc = !!et.escalatedAt;
    const snoozeAt = et.snoozedUntil && new Date(et.snoozedUntil).getTime() > nowMs ? et.snoozedUntil : null;
    const withSeller = et.currentlyWith === "seller_solicitor";
    const side: "vendor" | "purchaser" = withSeller ? "vendor" : "purchaser";
    const who = withSeller ? sellerSolLabel : buyerSolLabel;
    const n = et.chaseCount;
    const state: ChaseThreadState = closed ? "completed" : esc ? "escalated" : n > 0 ? "auto_chasing" : "scheduled";
    const events: ChaseThreadEvent[] = [{
      at: et.openedAt.toISOString(), kind: "scheduled", category: "calendar", title: "Tracking started for enquiry replies",
      detail: et.outstandingNote ? undefined : "Waiting for replies to the initial enquiries.",
      note: et.outstandingNote ? { label: "Outstanding", text: et.outstandingNote } : undefined,
    }];
    // One row per reply-loop chase that actually sent (per-send recipient, which
    // can differ from the current court); legacy fallback to the single row.
    const replySends = chaseSends.filter((c) => c.kind === "reply_loop");
    if (replySends.length > 0) {
      replySends.forEach((cs, i) => {
        const chasedWho = cs.recipient === "seller_solicitor" ? sellerSolLabel : buyerSolLabel;
        events.push({
          at: cs.sentAt.toISOString(), kind: "auto_chase", category: "email",
          title: "Enquiry replies chased", detail: `To ${chasedWho}.`,
          actor: SYSTEM_ACTOR, delivery: cs.openedAt ? "opened" : "sent",
          ordinal: { n: i + 1, of: replySends.length, by: "auto" },
          sentEmailId: matchAutoSentEmail(cs.sentAt, true),
        });
      });
    } else if (et.lastChasedAt && n > 0) {
      events.push({ at: et.lastChasedAt.toISOString(), kind: "auto_chase", category: "email", title: "Enquiry replies chased", detail: `To ${who}.`, actor: SYSTEM_ACTOR, delivery: "sent", ordinal: { n, of: n, by: "auto" } });
    }
    // Reply / handover movements — show the ball passing between the two
    // solicitors so a same-day chase + handover reads as the sequence it is
    // ("chased seller at 10am, their replies came in at 3pm, now with the
    // buyer") rather than a contradiction (27 Whitebeam Close, 2026-10-19).
    const MOVE_TITLE: Record<string, string> = {
      raised: "Further enquiries raised",
      replies_sent: "Replies to initial enquiries sent",
      replies_received: "Enquiry replies received",
      partial_replies: "Some enquiry replies received",
      correction: "Enquiry responsibility corrected",
      update: "Note added to enquiries",
    };
    for (const mv of et.movements) {
      if (mv.kind === "chased") continue; // chase sends already have their own rows above
      const progress = mv.kind === "replies_sent" || mv.kind === "replies_received";
      const isNote = mv.kind === "update";
      events.push({
        at: mv.occurredAt.toISOString(),
        kind: progress ? "resolved" : "scheduled",
        category: "movement",
        title: MOVE_TITLE[mv.kind] ?? "Note added to enquiries",
        detail: isNote ? undefined : (mv.note || undefined),
        note: isNote && mv.note ? { label: "Note", text: mv.note } : undefined,
      });
    }
    if (et.escalatedAt) events.push({ at: et.escalatedAt.toISOString(), kind: "escalated", category: "danger", title: "Escalated to the file owner", detail: "Enquiries were still outstanding after repeated chases.", actor: SYSTEM_ACTOR });
    if (snoozeAt) events.push({ at: snoozeAt.toISOString(), kind: "snoozed", category: "calendar", title: `Next chase moved to ${toUKDateStr(snoozeAt)}` });
    if (et.closedAt) events.push({ at: et.closedAt.toISOString(), kind: "resolved", category: "success", title: "Enquiries satisfied", detail: "Enquiry follow-ups closed." });
    events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    // Predict the next reply-loop chase (to the solicitor holding the ball) + the
    // escalation deadline, matching the sender's cadence so the card is truthful.
    // During a hold the cadence helper returns null — the hold date IS the next
    // chase date (chasing resumes the morning it passes).
    const etNextAt = closed ? null : laterDate(enquiryNextChaseAt(et, new Date(nowMs)), snoozeAt);
    const etEscalateAt = closed ? null : enquiryEscalateAt(et, new Date(nowMs));
    const etOvTarget = { kind: "enquiry" as const, scope: "reply" as const, milestoneCode: ENQUIRY_OVERRIDE_CODE };
    const etOv = overrideByKey.get(`enq:reply|${ENQUIRY_OVERRIDE_CODE}`);
    const etNext: NextSend | null = closed
      ? null
      : {
          lane: "solicitor",
          recipientLabel: withSeller ? "Seller's solicitor" : "Buyer's solicitor",
          dueAt: etNextAt ? etNextAt.toISOString() : null,
          chaseNumber: n + 1,
          capOf: 0,
          isAutomated: !esc,
          handedToTeam: esc,
          sentThisMorning: chasedThisMorning(et.lastChasedAt),
          overrideTarget: etOvTarget,
          edited: !!etOv?.edited,
          skipped: !!etOv?.skipped,
          untilEscalation: true,
          escalatesAt: etEscalateAt ? etEscalateAt.toISOString() : null,
        };
    threads.push({
      id: "enquiry-tracker", title: "Outstanding enquiries", side, track: "enquiry",
      trackLabel: withSeller ? "Seller's solicitor" : "Buyer's solicitor", state, waitingOn: who,
      autoChases: n, manualChases: 0, totalChases: n,
      lastChasedAt: et.lastChasedAt?.toISOString() ?? null,
      nextDueAt: etNextAt ? etNextAt.toISOString() : null, nextIsAutomated: !closed && !esc,
      escalatesAfter: 0, escalated: esc, snoozedUntil: snoozeAt?.toISOString() ?? null,
      startedAt: et.openedAt.toISOString(), events,
      overrideTarget: closed ? null : etOvTarget, overrideEdited: !!etOv?.edited, overrideSkipped: !!etOv?.skipped,
      nextSends: etNext ? [etNext] : [],
    });
  }

  // ── Exchange-day thread (an overlay, not a milestone chase) ──
  // Derived purely from the transaction's stamp columns + per-contact authority
  // timestamps, exactly like the enquiry trackers above — no ReminderLog, no
  // ChaseTask, no writes. Appears whenever exchange day was ever started, and
  // stays on as history (under "Resolved & stopped") once the day passes.
  if (tx.exchangeDayStartedAt) {
    const startedAt = tx.exchangeDayStartedAt;
    const active = isExchangeDayActive({
      exchangeDayStartedAt: tx.exchangeDayStartedAt,
      exchangeDayCancelledAt: tx.exchangeDayCancelledAt,
      exchangedAt: tx.exchangedAt,
    });
    const exchanged = !!tx.exchangedAt;
    const cancelledThisRun = !!tx.exchangeDayCancelledAt && tx.exchangeDayCancelledAt >= startedAt;

    const events: ChaseThreadEvent[] = [];
    const compDate = tx.completionDate ? toUKDateStr(tx.completionDate) : null;
    events.push({
      at: startedAt.toISOString(),
      kind: "scheduled",
      category: "calendar",
      title: `Exchange targeted for ${toUKDateStr(startedAt)}`,
      detail: compDate ? `Completion agreed for ${compDate}.` : undefined,
    });

    const emailEvent = (stamp: Date | null, title: string, to: string) => {
      if (!stamp) return;
      events.push({ at: stamp.toISOString(), kind: "auto_chase", category: "email", title, detail: to, actor: SYSTEM_ACTOR, delivery: "sent" });
    };
    emailEvent(tx.exchangeDayMorningEmailAt, "Morning exchange check-in sent", "To both solicitors.");
    emailEvent(tx.exchangeDayClientMorningEmailAt, "Exchange day update sent", "To the buyer and seller.");
    emailEvent(tx.exchangeDayClientAuthorityEmailAt, "Authority to exchange requested", "To the buyer and seller.");
    emailEvent(tx.exchangeDayMiddayEmailAt, "Midday exchange follow-up sent", "To both solicitors.");
    emailEvent(tx.exchangeDayAfternoonEmailAt, "Afternoon exchange follow-up sent", "To both solicitors.");

    // Authority given (only counts for the current activation).
    for (const c of contacts) {
      if ((c.roleType === "vendor" || c.roleType === "purchaser") && c.exchangeAuthorityGivenAt && c.exchangeAuthorityGivenAt >= startedAt) {
        const who = c.roleType === "vendor" ? "Seller" : "Buyer";
        events.push({ at: c.exchangeAuthorityGivenAt.toISOString(), kind: "resolved", category: "success", title: `${who} gave authority to exchange`, actor: { kind: "person", name: c.name, side: c.roleType, role: who } });
      }
    }

    if (exchanged && tx.exchangedAt) {
      events.push({ at: tx.exchangedAt.toISOString(), kind: "resolved", category: "milestone", title: "Contracts exchanged", detail: compDate ? `Completion due ${compDate}.` : "Completion is next." });
    } else if (cancelledThisRun && tx.exchangeDayCancelledAt) {
      events.push({ at: tx.exchangeDayCancelledAt.toISOString(), kind: "cancelled", category: "hold", title: "Exchange attempt ended", detail: "Contracts weren’t exchanged during this attempt." });
    }

    const emailStamps = [
      tx.exchangeDayMorningEmailAt, tx.exchangeDayMiddayEmailAt, tx.exchangeDayAfternoonEmailAt,
      tx.exchangeDayClientMorningEmailAt, tx.exchangeDayClientAuthorityEmailAt,
    ].filter((d): d is Date => !!d);
    const autoChases = emailStamps.length;
    const lastEmailAt = emailStamps.sort((a, b) => b.getTime() - a.getTime())[0] ?? null;

    const state: ChaseThreadState = exchanged ? "completed" : active ? "auto_chasing" : "cancelled";
    const waitingOn = active ? "both solicitors and the clients" : exchanged ? "no one, contracts exchanged" : "no one, exchange day has ended";

    events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

    threads.push({
      id: "exchange-day",
      title: "Exchange day",
      side: "purchaser",
      track: "exchange",
      trackLabel: "Both sides",
      state,
      waitingOn,
      autoChases,
      manualChases: 0,
      totalChases: autoChases,
      lastChasedAt: lastEmailAt ? lastEmailAt.toISOString() : null,
      nextDueAt: null,
      nextIsAutomated: active,
      escalatesAfter: 0,
      escalated: false,
      snoozedUntil: null,
      startedAt: startedAt.toISOString(),
      events,
      overrideTarget: null, overrideEdited: false, overrideSkipped: false,
      nextSends: [],
    });
  }

  // ── Solicitor threads for solicitor-owned steps with NO client ReminderLog
  //    (VM5/VM7/VM8/PM7/PM13/… — chased to the solicitor, not the client). The
  //    logs.map above only surfaces a solicitor thread when a client ReminderLog
  //    happens to share the code; these steps have none, so project them here
  //    from SolicitorChaseState. Completion + snooze truth come from the active-
  //    round MilestoneCompletion (the state row's `status` is stale — confirming
  //    a step never closes it). Read-only; no writes, no sends.
  const codesWithThread = new Set(
    logs.map((l) => l.reminderRule.targetMilestoneCode).filter((c): c is string => !!c),
  );
  for (const row of solStatesScoped) {
    if (codesWithThread.has(row.milestoneCode)) continue; // already threaded via a client log
    const mc = completionByKey.get(`${row.side}|${row.milestoneCode}`);
    if (!mc?.milestoneDefinition) continue; // no active-round completion → stale cross-round state
    const side: "vendor" | "purchaser" = row.side === "vendor" ? "vendor" : "purchaser";
    const done = mc.state === "complete" || mc.state === "not_required" || row.status === "resolved";
    const snoozeAt = !done ? laterDate(futureDate(mc.expectedDate), futureDate(row.snoozeUntil)) : null;
    const escalated = row.status === "escalated";
    const n = row.chaseCount;
    const capped = n >= SOLICITOR_CHASE_CAP;
    const state: ChaseThreadState = done ? "completed"
      : escalated ? "escalated"
      : capped ? "handed_to_team"
      : n > 0 ? "auto_chasing"
      : "scheduled";
    const who = side === "vendor" ? "the seller's solicitor" : "the buyer's solicitor";
    const solLabel = side === "vendor" ? "Seller’s solicitor" : "Buyer’s solicitor";

    const events: ChaseThreadEvent[] = [{
      at: row.createdAt.toISOString(), kind: "scheduled", category: "calendar", title: `Chase scheduled for ${who}`,
      detail: "Waiting for confirmation of the milestone.",
    }];
    const autoDates = [row.firstChasedAt, n >= 2 ? row.lastChasedAt : null].filter(Boolean) as Date[];
    autoDates.forEach((d, i) => events.push({
      at: d.toISOString(), kind: "auto_chase", category: "email", title: `Chase emailed to ${who}`,
      actor: SYSTEM_ACTOR, delivery: "sent",
      ordinal: { n: i + 1, of: Math.min(n, SOLICITOR_CHASE_CAP), by: "auto" },
    }));
    if (capped && !done && row.lastChasedAt) events.push({
      at: row.lastChasedAt.toISOString(), kind: "handed", category: "team", title: "Chase handed to your team",
      detail: `${solLabel} · Automatic chase limit reached after ${SOLICITOR_CHASE_CAP} emails.`, actor: SYSTEM_ACTOR,
    });
    if (escalated && row.lastChasedAt) events.push({
      at: row.lastChasedAt.toISOString(), kind: "escalated", category: "danger", title: "Escalated to the file owner",
      detail: `${who.charAt(0).toUpperCase() + who.slice(1)} was unresponsive after repeated chases.`, actor: SYSTEM_ACTOR,
    });
    if (done) {
      const sideContacts = contacts
        .filter((c) => c.roleType === side && isActiveRoundContact(c, tx.activeBuyerRoundId))
        .map((c) => ({ id: c.id, name: c.name, isPrincipal: c.isPrincipal }));
      events.push({
        at: (row.resolvedAt ?? row.lastChasedAt ?? row.createdAt).toISOString(), kind: "resolved", category: "success",
        title: "Milestone confirmed", detail: "Chase closed.",
        actor: confirmerActor(mc, sideContacts, side) ?? { kind: "person", name: solLabel, side: "solicitor", role: "Solicitor" },
      });
    }
    if (snoozeAt) events.push({
      at: snoozeAt.toISOString(), kind: "snoozed", category: "calendar", title: `Next chase moved to ${toUKDateStr(snoozeAt)}`,
      detail: row.statusReason ?? undefined,
    });
    events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

    const solNext = done ? null : solicitorNextSend(side, row.milestoneCode);

    threads.push({
      id: `sol-${row.side}-${row.milestoneCode}`,
      title: stripChase(mc.milestoneDefinition.name),
      side, track: "solicitor",
      trackLabel: side === "vendor" ? "Seller's solicitor" : "Buyer's solicitor",
      state, waitingOn: who,
      autoChases: n, manualChases: 0, totalChases: n,
      lastChasedAt: row.lastChasedAt?.toISOString() ?? null,
      nextDueAt: solNext?.dueAt ?? null, // now predicted (last chased + repeat working days, pushed by any hold)
      nextIsAutomated: !done && !escalated && n < SOLICITOR_CHASE_CAP,
      escalatesAfter: SOLICITOR_CHASE_CAP,
      escalated, snoozedUntil: snoozeAt?.toISOString() ?? null,
      startedAt: row.createdAt.toISOString(), events,
      overrideTarget: { kind: "solicitor", side, milestoneCode: row.milestoneCode },
      overrideEdited: overrideByKey.get(`sol:${side}|${row.milestoneCode}`)?.edited ?? false,
      overrideSkipped: overrideByKey.get(`sol:${side}|${row.milestoneCode}`)?.skipped ?? false,
      nextSends: solNext ? [solNext] : [],
    });
  }

  // Sort: state precedence, then soonest next-due.
  threads.sort((a, b) => {
    const s = STATE_ORDER[a.state] - STATE_ORDER[b.state];
    if (s !== 0) return s;
    const an = a.nextDueAt ? new Date(a.nextDueAt).getTime() : Infinity;
    const bn = b.nextDueAt ? new Date(b.nextDueAt).getTime() : Infinity;
    return an - bn;
  });

  const activeStates: ChaseThreadState[] = ["scheduled", "auto_chasing", "handed_to_team", "manual_chasing", "escalated"];
  // Stat cards count the milestone + enquiry chase engine only. The exchange-day
  // overlay shows as its own thread but is deliberately excluded from these
  // counters so "Active chases" stays a clean count of real chases.
  const statThreads = threads.filter((t) => t.track !== "exchange");
  const stats: ChaseTimelineStats = {
    active: statThreads.filter((t) => activeStates.includes(t.state)).length,
    dueToday: statThreads.filter((t) => t.nextDueAt && toUKDateStr(new Date(t.nextDueAt)) === todayStr && activeStates.includes(t.state)).length,
    escalating: statThreads.filter((t) => t.state === "escalated").length,
    completed: statThreads.filter((t) => t.state === "completed").length,
  };

  // Pause pill (D4): honest client-chase pause state, global > agency > file.
  // Anything other than the literal string "true" leaves chases globally dormant.
  const pause: ChasePauseState =
    process.env.CLIENT_CHASE_ENABLED !== "true"
      ? { reason: "global", agencyName: tx.agency?.name ?? null }
      : tx.agency?.chaseEmailsEnabled === false
        ? { reason: "agency", agencyName: tx.agency?.name ?? null }
        : tx.clientEmailsPaused === true
          ? { reason: "file", agencyName: tx.agency?.name ?? null }
          : null;

  return { stats, threads, pause };
}
