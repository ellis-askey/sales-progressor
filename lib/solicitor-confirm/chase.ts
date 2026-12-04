import { prisma } from "@/lib/prisma";
import { loadBusinessChaseGate, businessChaseAllows } from "@/lib/services/progressor-chase-prefs";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { solRowIsStale } from "@/lib/chase/solicitor-round";
import { isExchangeDayActive } from "@/lib/services/exchange-day";
import { sendChainEmail, buildOutboundMessageId } from "@/lib/email";
import { resolveSolicitorContactForAgency } from "@/lib/services/solicitor-cc";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveAgentSignatureForFile } from "@/lib/email/agent-signature-for-file";
import { resolveClientSignoff } from "@/lib/email/client-signoff";
import { getAvatarPublicUrl } from "@/lib/supabase-storage";
import { addWorkingDays, isHolidayOrClosureDay } from "@/lib/emails/working-hours";
import { toUKDateStr } from "@/lib/utils";
import { DIRECT_PREREQUISITES } from "@/lib/milestone-prerequisites";
import { solicitorCodesForSide, solicitorStepLabel, type SolicitorSide } from "./codes";
import { signSolicitorToken } from "./token";
import { buildSolicitorDigestEmail, solicitorDigestSubject } from "./digest-email";
import { logChaseSend } from "@/lib/enquiries/chase-log";
import { getChaseOverridesForBuild, consumeSkip } from "@/lib/services/chase-overrides";

// ── The solicitor confirmation chase engine ──────────────────────────────────
// Mirrors the client chase (lib/services/client-chase-cron.ts) but keyed by
// side, sends directly via sendChainEmail (solicitors aren't Contacts, so the
// contact-scoped queue doesn't fit), and uses SolicitorChaseState for
// idempotency + cadence.
//
// 2026-08-10: cadence is now PER-CODE via SolicitorReminderRule. Grace +
// repeat both counted in WORKING days. Custom anchors (anchorMilestoneCode,
// useAnchorEventDate) let a step's chase clock start from a milestone other
// than its direct prerequisite. SolicitorChaseSettings singleton is used
// only as the master enable + global fallback for codes without a rule.
// See docs/active/solicitor-confirm/scope.md.

type GlobalCadence = {
  enabledByDefault: boolean;
  graceWorkingDays: number;
  repeatDays: number;
  maxChases: number;
};

type StepCadence = {
  graceWorkingDays: number;
  repeatWorkingDays: number;
  maxChases: number;
  active: boolean;
  anchorMilestoneCode: string | null;
  useAnchorEventDate: boolean;
};

// enabledByDefault defaults to FALSE here (safe): with no settings row the
// cron does not send. The feature only goes live when the admin explicitly
// turns it on via Settings → Automation (which writes a row with
// enabledByDefault=true).
const GLOBAL_DEFAULTS: GlobalCadence = {
  enabledByDefault: false,
  graceWorkingDays: 5,
  repeatDays: 7,
  maxChases: 2,
};

export async function getGlobalSolicitorCadence(): Promise<GlobalCadence> {
  const row = await prisma.solicitorChaseSettings.findUnique({ where: { id: "singleton" } });
  if (!row) return GLOBAL_DEFAULTS;
  return {
    enabledByDefault: row.enabledByDefault,
    graceWorkingDays: row.graceWorkingDays,
    repeatDays: row.repeatDays,
    maxChases: row.maxChases,
  };
}

// Back-compat re-export — older call sites may still reference this name.
export const getSolicitorCadence = getGlobalSolicitorCadence;

// Load per-code cadences keyed by milestoneCode. Falls back to global for
// any code without a row.
async function loadStepCadences(global: GlobalCadence): Promise<Map<string, StepCadence>> {
  const rows = await prisma.solicitorReminderRule.findMany();
  const map = new Map<string, StepCadence>();
  for (const r of rows) {
    map.set(r.milestoneCode, {
      graceWorkingDays: r.graceWorkingDays,
      repeatWorkingDays: r.repeatWorkingDays,
      maxChases: r.maxChases,
      active: r.active,
      anchorMilestoneCode: r.anchorMilestoneCode,
      useAnchorEventDate: r.useAnchorEventDate,
    });
  }
  // Return the map — callers resolve the fallback per-code so we don't
  // pre-seed entries for codes that don't need chasing on this file.
  void global; // param kept for API symmetry / future per-code fallback logic
  return map;
}

function stepCadenceFor(
  code: string,
  cadences: Map<string, StepCadence>,
  global: GlobalCadence,
): StepCadence {
  const row = cadences.get(code);
  if (row) return row;
  // Defensive fallback: a new code lands before its rule is seeded.
  return {
    graceWorkingDays: global.graceWorkingDays,
    repeatWorkingDays: global.repeatDays, // best-effort; global is calendar days
    maxChases: global.maxChases,
    active: true,
    anchorMilestoneCode: null,
    useAnchorEventDate: false,
  };
}

function baseUrl(): string {
  return process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";
}

// Belt-and-braces day-of-week guard. Cron schedule is already 0 9 * * 1-5
// so this should never fire, but ad-hoc / manual triggers of the run
// function shouldn't leak weekend sends either. Uses London weekday.
function isWeekdayLondon(d: Date): boolean {
  const weekday = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "long",
  }).format(d);
  return weekday !== "Saturday" && weekday !== "Sunday";
}

function joinNames(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
}

export type DueStep = { code: string; milestoneDefinitionId: string; label: string };
export type DueGroup = { transactionId: string; side: SolicitorSide; steps: DueStep[] };

// Resolve the chase-clock anchor for a specific step. Returns null when
// the anchor milestone isn't complete yet on this file — meaning the step
// shouldn't be chased (its trigger event hasn't happened).
//
// Logic:
//   1. If rule.anchorMilestoneCode is set → use that code.
//   2. Else use the step's own direct prerequisite (DIRECT_PREREQUISITES).
//   3. If neither exists (VM8, VM18, PM25 — the "no prereq" cases), fall
//      back to the max completedAt across the SIDE, or tx.createdAt if
//      nothing on the side is done yet.
//   4. If useAnchorEventDate is true, prefer the anchor milestone's
//      eventDate over completedAt. Falls back to completedAt when
//      eventDate is null (e.g. PM6 desktop valuations have no visit
//      date, so "5wd after the visit" reads as "5wd after we confirmed
//      the desktop valuation").
function resolveAnchorDate(args: {
  stepCode: string;
  rule: StepCadence;
  allCompletions: Array<{
    state: string;
    completedAt: Date | null;
    eventDate: Date | null;
    milestoneCode: string;
    milestoneSide: string;
    buyerRoundId: string | null;
  }>;
  side: SolicitorSide;
  activeBuyerRoundId: string | null;
  txCreatedAt: Date;
  // Brought-in (migrated) sale: ignore historical eventDates and anchor on when
  // it entered our system, so solicitors aren't chased about pre-migration steps.
  isMigrated?: boolean;
  // Import instant — the floor beneath which a migrated file never anchors a
  // chase. Null on legacy admin-migrated files (prior behaviour) and ordinary
  // files. See client-chase-cron.computeAnchorDate for the same rule.
  migratedAt?: Date | null;
}): Date | null {
  const { stepCode, rule, allCompletions, side, activeBuyerRoundId, txCreatedAt, isMigrated, migratedAt } = args;
  const migratedFloor = isMigrated ? (migratedAt ?? null) : null;
  const floorMigrated = (d: Date | null): Date | null => {
    if (!d || !migratedFloor) return d;
    return d.getTime() < migratedFloor.getTime() ? migratedFloor : d;
  };

  const explicitAnchor = rule.anchorMilestoneCode;
  const directPrereq = DIRECT_PREREQUISITES[stepCode]?.[0] ?? null;
  const anchorCode = explicitAnchor ?? directPrereq;

  if (anchorCode) {
    // Look up the anchor's completion. Cross-side anchors work naturally
    // because we search allCompletions unrestricted by side. Round scope IS
    // enforced though: a raw match could return an ARCHIVED previous buyer's
    // completion on a relisted file, so the new buyer's grace clock would start
    // from the old sale's date (chased with no grace). Keep vendor/file-level
    // rows (buyerRoundId null) + the active round's purchaser rows only.
    const anchor = allCompletions.find(
      (c) => c.milestoneCode === anchorCode && c.state === "complete"
        && (c.buyerRoundId === null || c.buyerRoundId === activeBuyerRoundId),
    );
    if (!anchor) return null; // anchor not complete → don't chase yet
    // Migrated sale: floor the anchor to the import instant so a backdated file
    // never chases a solicitor retrospectively for pre-import steps; a genuine
    // post-import completion chases forward from its real date.
    if (isMigrated) return floorMigrated(anchor.completedAt ?? txCreatedAt);
    if (rule.useAnchorEventDate && anchor.eventDate) {
      return anchor.eventDate;
    }
    return anchor.completedAt ?? null;
  }

  // No anchor + no direct prereq (VM8, VM18, PM25). Fall back to max
  // completedAt on the same side, or tx.createdAt if nothing done.
  const sideCompleted = allCompletions
    .filter((c) => c.milestoneSide === side && c.state === "complete")
    .filter((c) =>
      side === "purchaser"
        ? c.buyerRoundId === activeBuyerRoundId || c.buyerRoundId === null
        : c.buyerRoundId === null,
    );
  const completedTimes = sideCompleted
    .map((c) => c.completedAt?.getTime())
    .filter((t): t is number => t !== undefined);
  return floorMigrated(completedTimes.length ? new Date(Math.max(...completedTimes)) : txCreatedAt);
}

// Pure read: which (file, side) digests are due right now.
export async function findDueSolicitorChases(now: Date, global: GlobalCadence): Promise<DueGroup[]> {
  const cadences = await loadStepCadences(global);

  const txs = await prisma.propertyTransaction.findMany({
    where: {
      status: "active",
      // Demo files never chase: their solicitor contacts are @example.com and
      // their steps carry old grace windows, so they'd otherwise qualify.
      isDemo: false,
      // Agency / business gates are applied in-memory below (per file), because
      // a file outsourced to an external company must follow THAT company's
      // solicitor-chase pref, not the owning agency's switch. The global master
      // switch still applies on top (checked by the caller).
      OR: [
        { vendorSolicitorContactId: { not: null } },
        { purchaserSolicitorContactId: { not: null } },
      ],
    },
    select: {
      id: true,
      activeBuyerRoundId: true,
      // Round start = the relist moment. Used to self-heal a solicitor counter
      // that still carries a PREVIOUS buyer's chases (critique #299).
      activeBuyerRound: { select: { createdAt: true } },
      lastActivityAt: true,
      createdAt: true,
      isMigrated: true, // brought-in sales anchor chases on import time, not historical event dates
      migratedAt: true, // import instant — floor so historical steps never chase retrospectively
      agency: { select: { solicitorChaseEnabled: true } }, // self/TSP files gated by this; external files follow the business pref
      progressionBusinessId: true, // business can switch solicitor chases off (business automation)
      clientEmailsPaused: true, // the file's "Automatic chasing" master — off = no chasing at all (clients OR solicitors)
      // Exchange-day suppression (see docs/active/exchange-day-SPEC.md).
      exchangeDayStartedAt: true,
      exchangeDayCancelledAt: true,
      exchangedAt: true,
      agencyId: true, // owning agency — keys the per-agency handler override
      vendorSolicitorContactId: true,
      vendorSolicitorEmailsPaused: true,
      vendorSolicitorEmailsPausedUntil: true,
      vendorSolicitorContact: { select: { id: true, email: true, secondaryEmail: true } },
      purchaserSolicitorContactId: true,
      purchaserSolicitorEmailsPaused: true,
      purchaserSolicitorEmailsPausedUntil: true,
      purchaserSolicitorContact: { select: { id: true, email: true, secondaryEmail: true } },
      milestoneCompletions: {
        select: {
          state: true,
          completedAt: true,
          expectedDate: true,
          eventDate: true,
          buyerRoundId: true,
          milestoneDefinition: { select: { id: true, code: true, side: true, name: true } },
        },
      },
      solicitorChaseStates: {
        select: { side: true, milestoneCode: true, chaseCount: true, firstChasedAt: true, lastChasedAt: true, status: true, snoozeUntil: true },
      },
    },
  });

  // A non-TSP business can switch solicitor chases off for its own files (future-only;
  // the agency-level gate is in the query above).
  const businessGate = await loadBusinessChaseGate(txs.map((t) => t.progressionBusinessId));

  const out: DueGroup[] = [];

  // Fire on the MORNING of the due working-day, not a full-instant comparison.
  // The due date carries the time-of-day of the previous send (~09:00-10:00 UTC),
  // but the cron ticks once at 09:00 UTC — so a raw `now >= due` would skip a
  // chase due "today" until tomorrow's tick. Comparing by UK calendar date makes
  // the sender fire on the same day the timeline shows ("due 19 Oct" → sends on
  // the 19th), which is also how the display buckets it.
  const nowUk = toUKDateStr(now);
  const dueReached = (due: Date) => nowUk >= toUKDateStr(due);

  for (const tx of txs) {
    // Agency switch gates only self-progressed / TSP files. A file outsourced to
    // an external (non-TSP) company follows that company's solicitor pref instead.
    const bg = tx.progressionBusinessId ? businessGate.get(tx.progressionBusinessId) : null;
    const externallyProgressed = !!bg && !bg.isTsp;
    if (!externallyProgressed && tx.agency.solicitorChaseEnabled === false) continue;
    if (!businessChaseAllows(businessGate, tx.progressionBusinessId, "solicitor")) continue;
    // "Automatic chasing" master off for this file → chase nobody, solicitors
    // included. Same flag the client-chase cron honours, so the single drawer
    // switch silences every chase path on the file. Per-side pauses still apply
    // below when the master is on.
    if (tx.clientEmailsPaused) continue;
    // Exchange-day: don't chase solicitors on a file that's aiming to exchange
    // today — the exchange-day sequence handles them instead.
    if (isExchangeDayActive(tx)) continue;
    // Flatten all completions for anchor lookup — cross-side anchors need
    // to see the other side's completions too.
    const allCompletionsFlat = tx.milestoneCompletions.map((c) => ({
      state: c.state,
      completedAt: c.completedAt,
      eventDate: c.eventDate,
      milestoneCode: c.milestoneDefinition.code,
      milestoneSide: c.milestoneDefinition.side,
      buyerRoundId: c.buyerRoundId,
    }));

    for (const side of ["vendor", "purchaser"] as SolicitorSide[]) {
      const contactId = side === "vendor" ? tx.vendorSolicitorContactId : tx.purchaserSolicitorContactId;
      const contact = side === "vendor" ? tx.vendorSolicitorContact : tx.purchaserSolicitorContact;
      // Reachability must use the EFFECTIVE email (the send does, via effSol). A
      // handler with no shared email but an agency-supplied override email would
      // otherwise be wrongly treated as unreachable and never chased. Only resolve
      // when the shared email is missing, so the common path stays query-free.
      let email = contact?.email ?? null;
      if (!email && contactId) {
        email = (await resolveSolicitorContactForAgency(contact, tx.agencyId))?.email ?? null;
      }
      const pausedFlag = side === "vendor" ? tx.vendorSolicitorEmailsPaused : tx.purchaserSolicitorEmailsPaused;
      const pausedUntil = side === "vendor" ? tx.vendorSolicitorEmailsPausedUntil : tx.purchaserSolicitorEmailsPausedUntil;
      const paused = pausedFlag || (pausedUntil != null && pausedUntil > new Date());
      // No solicitor / no email / opted out / paused → nothing sends.
      if (!contactId || !email || paused) continue;

      const codes = solicitorCodesForSide(side);
      // Scope: vendor rows are file-level (buyerRoundId null); purchaser rows
      // belong to the active round (or legacy file-level nulls).
      const inScope = (roundId: string | null) =>
        side === "purchaser" ? roundId === tx.activeBuyerRoundId || roundId === null : roundId === null;
      const sideCompletions = tx.milestoneCompletions.filter(
        (c) => c.milestoneDefinition.side === side && inScope(c.buyerRoundId),
      );

      const steps: DueStep[] = [];
      for (const c of sideCompletions) {
        if (c.state !== "available") continue;
        const code = c.milestoneDefinition.code;
        if (!codes.has(code)) continue;
        // Expected date given by the solicitor → snoozed until then.
        if (c.expectedDate && c.expectedDate > now) continue;

        const rule = stepCadenceFor(code, cadences, global);
        if (!rule.active) continue; // per-code off switch

        const anchor = resolveAnchorDate({
          stepCode: code,
          rule,
          allCompletions: allCompletionsFlat,
          side,
          activeBuyerRoundId: tx.activeBuyerRoundId,
          txCreatedAt: tx.createdAt,
          isMigrated: tx.isMigrated,
          migratedAt: tx.migratedAt,
        });
        if (!anchor) continue; // anchor milestone not complete → not chase-eligible

        const firstDue = addWorkingDays(anchor, rule.graceWorkingDays);

        let state = tx.solicitorChaseStates.find((s) => s.side === side && s.milestoneCode === code);
        // Self-heal (critique #299): if this counter's FIRST chase predates the
        // current buyer (relisted file), it belongs to the previous buyer. Clear
        // it so the new buyer is chased fresh — the same thing the relist reset
        // now does automatically; this catches rows that predate that reset. The
        // sent emails (OutboundMessage) are untouched; only the counter resets.
        if (side === "purchaser" && solRowIsStale(state, "purchaser", tx.activeBuyerRound?.createdAt ?? null)) {
          await prisma.solicitorChaseState.deleteMany({ where: { transactionId: tx.id, side, milestoneCode: code } });
          state = undefined;
        }
        // Rescheduled from the chase timeline: the hold quiets this step until
        // the chosen day (the reschedule action upserts a state row, so a
        // never-chased step can carry a hold too).
        if (state?.snoozeUntil && state.snoozeUntil > now) continue;
        if (!state) {
          if (dueReached(firstDue)) {
            steps.push({ code, milestoneDefinitionId: c.milestoneDefinition.id, label: solicitorStepLabel(code, c.milestoneDefinition.name) });
          }
          continue;
        }
        if (state.status !== "active") continue;
        if (state.chaseCount >= rule.maxChases) continue; // handled by escalation pass
        // Repeat now in WORKING days (was calendar). Sat/Sun/bank-holidays
        // between chases don't count toward the interval.
        const nextDue = state.lastChasedAt
          ? addWorkingDays(state.lastChasedAt, rule.repeatWorkingDays)
          : firstDue;
        if (dueReached(nextDue)) {
          steps.push({ code, milestoneDefinitionId: c.milestoneDefinition.id, label: solicitorStepLabel(code, c.milestoneDefinition.name) });
        }
      }

      if (steps.length) out.push({ transactionId: tx.id, side, steps });
    }
  }

  return out;
}

// Skip-semantics A (D2): the agent skipped this step's next solicitor chase
// from the timeline. Advance the clock (lastChasedAt) so it resumes one
// repeat-interval later, WITHOUT counting or sending. The step stays outstanding.
async function skipSolicitorChase(
  transactionId: string,
  side: SolicitorSide,
  milestoneCode: string,
  now: Date,
): Promise<void> {
  await prisma.solicitorChaseState.upsert({
    where: { transactionId_side_milestoneCode: { transactionId, side, milestoneCode } },
    create: { transactionId, side, milestoneCode, chaseCount: 0, lastChasedAt: now, status: "active" },
    update: { lastChasedAt: now }, // clock only — no chaseCount bump
  });
}

async function sendDigestForGroup(group: DueGroup, now: Date): Promise<boolean> {
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: group.transactionId },
    select: {
      id: true,
      agencyId: true,
      progressionBusinessId: true,
      propertyAddress: true,
      purchasePrice: true,
      agentUserId: true,
      assignedUserId: true,
      serviceType: true,
      agentUser: { select: { name: true, phone: true, image: true } },
      assignedUser: { select: { name: true, phone: true, image: true } },
      agency: { select: { name: true, logoPath: true, logoTileColor: true, logoScale: true, logoAlign: true } },
      vendorSolicitorFirmId: true,
      vendorSolicitorFirm: { select: { name: true } },
      vendorSolicitorContact: { select: { id: true, email: true, secondaryEmail: true } },
      purchaserSolicitorFirmId: true,
      purchaserSolicitorFirm: { select: { name: true } },
      purchaserSolicitorContact: { select: { id: true, email: true, secondaryEmail: true } },
      activeBuyerRoundId: true,
      contacts: { select: { name: true, roleType: true, buyerRoundId: true } },
    },
  });
  if (!tx) return false;

  const side = group.side;
  const solicitorContact = side === "vendor" ? tx.vendorSolicitorContact : tx.purchaserSolicitorContact;
  const effSol = await resolveSolicitorContactForAgency(solicitorContact, tx.agencyId);
  const email = effSol?.email ?? solicitorContact?.email;
  if (!email) return false;

  const firmName = side === "vendor" ? tx.vendorSolicitorFirm?.name ?? null : tx.purchaserSolicitorFirm?.name ?? null;
  // Scope buyers to the active round so a relisted file never names an archived
  // previous buyer to the solicitor.
  const sellerNames = joinNames(tx.contacts.filter((c) => c.roleType === "vendor").map((c) => c.name));
  const buyerNames = joinNames(tx.contacts.filter((c) => c.roleType === "purchaser" && isActiveRoundContact(c, tx.activeBuyerRoundId)).map((c) => c.name));
  const ownClientNames = side === "vendor" ? sellerNames : buyerNames;
  const brand = tx.agency?.name ?? "Sales Progression";

  // Agent overrides (D2/D3): edit or skip the upcoming solicitor chase from the
  // timeline. Skipped steps drop out + advance the clock without counting; a
  // subject/body edit rewrites the outgoing email. Dormant with no overrides.
  const overrides = await getChaseOverridesForBuild(tx.id);
  const targetKey = `sol:${side}`;
  let editSubject: string | null = null;
  let editBody: string | null = null;
  const sendSteps: typeof group.steps = [];
  for (const step of group.steps) {
    const ov = overrides.get(`${targetKey}|${step.code}`);
    if (ov?.skipNext) {
      await skipSolicitorChase(tx.id, side, step.code, now);
      await consumeSkip(tx.id, targetKey, step.code);
      continue;
    }
    if (ov?.subjectOverride) editSubject = ov.subjectOverride;
    if (ov?.bodyOverride) editBody = ov.bodyOverride;
    sendSteps.push(step);
  }
  if (sendSteps.length === 0) return false;

  const token = signSolicitorToken(tx.id, side);
  const base = baseUrl();
  // Signature = the person looking after the file: the assigned progressor on
  // an outsourced file, otherwise the agency's own agent. Name + phone + avatar
  // sign the email off personally.
  const person = tx.assignedUser ?? tx.agentUser;
  // Self-managed file → sign off with the agent's own signature (standard,
  // image, or custom). Outsourced → null, so the in-house person block is used.
  const agentSig = await resolveAgentSignatureForFile({
    serviceType: tx.serviceType,
    agentUserId: tx.agentUserId,
    assignedUserId: tx.assignedUserId,
    agentName: person?.name,
    agency: tx.agency,
  });
  // Outsourced file: if THIS client has a per-client IMAGE/CUSTOM sign-off set,
  // it replaces the digest's default person block. A BASIC/unset client keeps the
  // person block (name / phone / avatar) exactly as before, and a TSP file
  // (no progressionBusinessId) never matches, so TSP is unchanged.
  const clientSig = !agentSig
    ? await resolveClientSignoff({
        businessId: tx.progressionBusinessId,
        agencyId: tx.agencyId,
        identity: { name: person?.name ?? brand, company: tx.agency?.name ?? "", phone: person?.phone ?? null },
      })
    : null;
  const { subject, html, text } = buildSolicitorDigestEmail({
    brand,
    address: tx.propertyAddress,
    pricePence: tx.purchasePrice,
    sellerNames,
    buyerNames,
    side,
    firmName,
    ownClientNames: ownClientNames || tx.propertyAddress,
    steps: sendSteps.map((s) => ({ label: s.label })),
    confirmUrl: `${base}/s/${token}`,
    stopUrl: `${base}/s/${token}/stop`,
    qrUrl: `${base}/s/${token}/qr`,
    personName: person?.name ?? brand,
    personPhone: person?.phone ?? null,
    avatarUrl: getAvatarPublicUrl(person?.image),
    agentSignatureHtml: agentSig?.html ?? (clientSig?.custom ? clientSig.html : null),
    agentSignatureText: agentSig?.text ?? (clientSig?.custom ? clientSig.text : null),
  });

  // Sender = the agency's authenticated sending address (Agency.quoteSenderEmail),
  // Reply-To matching, falling back to the SP default when the agency has no
  // authenticated address. (agentId is still needed for the activity record below.)
  const agentId = tx.assignedUserId ?? tx.agentUserId;
  const { from, replyTo } = await resolveAgencySenderForTransaction(tx.id, { persona: "personal" });

  // Apply an agent edit (D3). When the body is edited we can't rebuild the
  // branded solicitor shell from free text, so we send the edited text and let
  // sendChainEmail wrap it — what the agent saved is what sends. Unedited sends
  // keep the branded html.
  const finalSubject = editSubject ?? subject;
  const finalText = editBody ?? text;
  // An edited send has no branded shell — sendChainEmail wraps the plain text as
  // `text.replace(/\n/g,"<br>")`. Build that exact wrapper here so the bytes we
  // SEND and the bytes we STORE are identical, and "view email" shows precisely
  // what went out instead of a re-rendered branded reconstruction (critique #298A).
  const finalHtml = editBody ? finalText.replace(/\n/g, "<br>") : html;
  // Deterministic outbound Message-ID, stored on the OutboundMessage row below
  // so an inbound reply can be matched to this chase. Set only when we also
  // write the row (agentId present) so behaviour is otherwise unchanged.
  const outboundMessageId = agentId
    ? buildOutboundMessageId(`sol-${tx.id}-${side}-${now.getTime()}`)
    : undefined;
  // Bookkeeping FIRST, send second (audit AUTO-001). The old order sent and
  // then bumped SolicitorChaseState; a crash or DB failure in that gap left
  // chaseCount/lastChasedAt untouched, so the next weekday run re-sent the
  // identical digest to the solicitor. Claiming the chase before the send
  // flips the failure mode: a send that then fails is a MISSED chase (the
  // next due date comes round on the normal cadence) rather than a duplicate,
  // matching the claim-before-send convention in drainOutboundQueue and
  // sendRetentionEmail.
  for (const step of sendSteps) {
    await prisma.solicitorChaseState.upsert({
      where: {
        transactionId_side_milestoneCode: {
          transactionId: tx.id,
          side,
          milestoneCode: step.code,
        },
      },
      create: {
        transactionId: tx.id,
        side,
        milestoneCode: step.code,
        chaseCount: 1,
        firstChasedAt: now,
        lastChasedAt: now,
        status: "active",
      },
      update: {
        chaseCount: { increment: 1 },
        lastChasedAt: now,
        status: "active",
      },
    });
  }

  await sendChainEmail({ to: email, cc: effSol?.secondaryEmail ? [effSol.secondaryEmail] : undefined, subject: finalSubject, text: finalText, html: finalHtml, from, replyTo, messageId: outboundMessageId });

  // Effectiveness log for the Chasing hub — one ChaseSend per digest send,
  // stamped opened/responded when the solicitor uses their /s/ link (opens via
  // the /s/ page load, responded via solicitorConfirmStepAction). Fire-and-forget.
  // Stays AFTER the send so a failed send never logs as effective.
  void logChaseSend({
    transactionId: tx.id,
    kind: "milestone",
    recipient: side === "vendor" ? "seller_solicitor" : "buyer_solicitor",
    recipientName: firmName,
  }).catch(() => {});

  // History mirror — ALWAYS written (upgrade phase 3). Previously gated on an
  // assigned agent, so solicitor chases on agent-less files vanished from the
  // automated-emails History and the file timeline. createdById is nullable;
  // the feeds scope matcher keys on createdByRole + purpose + isAutomated.
  await prisma.outboundMessage.create({
    data: {
      transactionId: tx.id,
      agencyId: tx.agencyId,
      type: "outbound",
      method: "email",
      channel: "email",
      purpose: "chase",
      status: "sent",
      isAutomated: true,
      recipientEmail: email,
      recipientName: firmName ?? undefined,
      subject: finalSubject,
      content: `Automated confirmation request sent to ${firmName ?? "the solicitor"} for: ${sendSteps.map((s) => s.label).join(", ")}.`,
      // Keep the exact email we sent so the automated-emails drawer and the chase
      // timeline "view email" show a true-to-inbox copy. Now always set, including
      // edited sends (finalHtml holds the wrapped edited text) — no reconstruction
      // (critique #298A).
      sentEmailHtml: finalHtml ?? null,
      // The real From used at send time, so "view email" shows who it actually
      // came from rather than re-deriving from today's brand (critique #298B).
      sentFromEmail: from,
      contactIds: [],
      createdById: agentId ?? null,
      createdByRole: "director",
      sentAt: now,
      // Same value set as the send's Message-ID header above. Capture-only.
      internetMessageId: outboundMessageId,
    },
  });

  return true;
}

// Second pass: files where a solicitor step has been chased to the cap and a
// further repeat cycle has elapsed with no response → hand to the agent.
async function runEscalationPass(now: Date, global: GlobalCadence): Promise<number> {
  const cadences = await loadStepCadences(global);

  const candidates = await prisma.solicitorChaseState.findMany({
    where: { status: "active" },
    select: {
      id: true,
      transactionId: true,
      side: true,
      milestoneCode: true,
      chaseCount: true,
      firstChasedAt: true,
      lastChasedAt: true,
      snoozeUntil: true,
    },
  });

  let escalated = 0;
  for (const state of candidates) {
    // Held from the chase timeline — don't escalate during a hold the team chose.
    if (state.snoozeUntil && state.snoozeUntil > now) continue;
    const rule = stepCadenceFor(state.milestoneCode, cadences, global);
    // Only escalate rows that have hit THEIR OWN per-code cap.
    if (state.chaseCount < rule.maxChases) continue;
    // And only after another full repeat window (working days) has passed
    // — so the escalation lands one repeat-cycle after the last chase.
    if (!state.lastChasedAt || now < addWorkingDays(state.lastChasedAt, rule.repeatWorkingDays)) continue;

    const tx = await prisma.propertyTransaction.findUnique({
      where: { id: state.transactionId },
      select: {
        propertyAddress: true,
        agentUserId: true,
        assignedUserId: true,
        activeBuyerRoundId: true,
        activeBuyerRound: { select: { createdAt: true } },
        vendorSolicitorFirm: { select: { name: true } },
        purchaserSolicitorFirm: { select: { name: true } },
      },
    });
    if (!tx) continue;

    // Self-heal (critique #299): a counter whose first chase predates the current
    // buyer belongs to the previous buyer — clear it rather than escalate the old
    // buyer's chases onto the new sale.
    if (solRowIsStale(state, state.side as "vendor" | "purchaser", tx.activeBuyerRound?.createdAt ?? null)) {
      await prisma.solicitorChaseState.deleteMany({ where: { id: state.id } });
      continue;
    }

    // Still genuinely outstanding? (not confirmed, not snoozed)
    const def = await prisma.milestoneDefinition.findUnique({
      where: { code: state.milestoneCode },
      select: { id: true },
    });
    if (!def) continue;
    const completion = await prisma.milestoneCompletion.findFirst({
      where: {
        transactionId: state.transactionId,
        milestoneDefinitionId: def.id,
        buyerRoundId: state.side === "purchaser" ? tx.activeBuyerRoundId : null,
      },
      select: { state: true, expectedDate: true },
    });
    if (!completion || completion.state !== "available") {
      // Resolved in the meantime — close the chase quietly.
      await prisma.solicitorChaseState.update({
        where: { id: state.id },
        data: { status: "resolved", resolvedAt: now, statusReason: "no_longer_available" },
      });
      continue;
    }
    if (completion.expectedDate && completion.expectedDate > now) continue;

    const agentId = tx.assignedUserId ?? tx.agentUserId;
    const firmName =
      state.side === "vendor" ? tx.vendorSolicitorFirm?.name : tx.purchaserSolicitorFirm?.name;
    const label = solicitorStepLabel(state.milestoneCode, state.milestoneCode);

    // Atomic escalate: only the writer that flips status="active"→"escalated" wins.
    const flipped = await prisma.solicitorChaseState.updateMany({
      where: { id: state.id, status: "active" },
      data: { status: "escalated", statusReason: "no_response_after_cap" },
    });
    if (flipped.count === 0) continue;

    if (agentId) {
      await prisma.notification.create({
        data: {
          userId: agentId,
          type: "solicitor_unresponsive",
          transactionId: state.transactionId,
          payload: {
            address: tx.propertyAddress,
            side: state.side,
            firmName: firmName ?? null,
            step: label,
            message: `${firmName ?? "The solicitor"} hasn't responded on "${label}" after ${rule.maxChases} reminders. Worth a direct chase.`,
          },
        },
      });
    }
    escalated++;
  }

  return escalated;
}

export async function runSolicitorChaseCron(now: Date): Promise<{
  enabled: boolean;
  groups: number;
  sent: number;
  escalated: number;
  skippedWeekend?: boolean;
}> {
  const global = await getGlobalSolicitorCadence();
  // Master on/off switch — off until the admin turns it on from Settings →
  // Automation. Off = the cron is a no-op (no sends, no state changes).
  if (!global.enabledByDefault) {
    return { enabled: false, groups: 0, sent: 0, escalated: 0 };
  }

  // Belt-and-braces day-of-week guard. Vercel cron is already 0 9 * * 1-5
  // but this covers manual / ad-hoc invocations too. Weekend sends to
  // solicitors would look sloppy — solicitors don't work Sat/Sun.
  if (!isWeekdayLondon(now) || isHolidayOrClosureDay(now)) {
    return { enabled: true, groups: 0, sent: 0, escalated: 0, skippedWeekend: true };
  }

  const due = await findDueSolicitorChases(now, global);

  let sent = 0;
  for (const group of due) {
    try {
      if (await sendDigestForGroup(group, now)) sent++;
    } catch (err) {
      console.error(`[solicitor-chase] send failed for ${group.transactionId}/${group.side}:`, err);
    }
  }

  const escalated = await runEscalationPass(now, global);
  return { enabled: true, groups: due.length, sent, escalated };
}
