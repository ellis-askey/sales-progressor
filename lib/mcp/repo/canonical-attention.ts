// lib/mcp/repo/canonical-attention.ts
//
// Phase 1 Batch 1: the three ATTENTION read tools for the MCP layer, all through the
// RESTRICTED tsp_mcp role (RLS-enforced, no privileged fallback):
//
//   • get_work_queue  — agency-wide. Each LIVE file's canonical fall-through RISK
//     (deriveRiskInput + calculateRiskScore — the SAME parity-locked engine the app
//     renders) plus the SAME work-queue alerts the agent surface shows
//     (computeWorkQueueAlerts, extracted verbatim) plus cross-feature signals (open
//     enquiry needing attention, open / blocking checkpoints, active holds, overdue /
//     escalated chases, last recorded client contact). Organised into named attention LENSES.
//   • get_enquiries   — per-sale open reply-loop + history, OR an agency-wide triage of
//     open loops (needs-you first). Reuses the pure enquiry tracker rules.
//   • get_checkpoints — per-sale "things to confirm", OR an agency-wide list of the OPEN
//     (unconfirmed) checkpoints, blocking first. Reuses requiredParties.
//
// Scalability model (one agency = one call's scope; see docs 36 §5/§9 + 37 + 29 Part 7):
//   • AGENCY-WIDE reads default to the LIVE book (status in active/on_hold) via
//     liveScopeWhere — lifetime (completed/withdrawn) sales never enter the operational
//     attention surface, so a single agency's per-call cost tracks its CONCURRENT live
//     pipeline (operationally bounded), NOT its ever-growing lifetime history.
//   • The whole live book is swept in KEYSET chunks, EACH in its own short scoped
//     transaction (sweepByChunks) — no single long interactive transaction (Prisma's 5s
//     cap) and the restricted connection is released between chunks (concurrency-kind).
//   • COUNTS are exact over the whole live book (not capped by the itemisation cap); the
//     returned LISTS are bounded top-K; responses state totalLive/totalOpen (all matching)
//     vs returned.
//   • PER-SALE reads (saleRef given) preserve FULL history — a completed/withdrawn sale is
//     still fully inspectable when investigating it directly.
// Canonical business logic (risk.ts / risk-input.ts, enquiries/tracker.ts,
// checkpoints/blocking.ts) is reused, never reimplemented. Fidelity note: like the rest of
// the canonical read surface (canonicalOverview), these reads are NOT round-scoped for
// relisted files — surfaced in each tool's note.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { recordAudit, type McpActor } from "@/lib/mcp/audit";
import { RETIRED_ENQUIRY_CODES } from "@/lib/milestone-prerequisites";
import { VENDOR_SOLICITOR_CODES, PURCHASER_SOLICITOR_CODES } from "@/lib/solicitor-confirm/codes";
import { deriveRiskInput, type RiskInputTx } from "@/lib/services/risk-input";
import { calculateRiskScore } from "@/lib/services/risk";
import { computeWorkQueueAlerts, type AlertType } from "@/lib/services/work-queue-alerts";
import {
  enquiryNeedsAttention,
  enquiryStalled,
  enquiryNextChaseAt,
  enquiryRestingUntil,
  type EnquiryChaseClock,
  type EnquiryTrackerStatus,
} from "@/lib/enquiries/tracker";
import { requiredParties } from "@/lib/checkpoints/blocking";
import { sweepByChunks } from "@/lib/mcp/repo/sweep";

const DAY_MS = 86_400_000;
const STALE_DAYS = 14;
const NEW_FILE_GRACE_DAYS = 3;
const DEFAULT_WQ_LIMIT = 30; // default prioritised / per-lens list size (counts carry the exact totals)
const MAX_WQ_LIMIT = 200; // upper bound on the opt-in limit
const WQ_LENS_KEYS = ["at_risk", "quiet", "no_comms", "no_solicitor", "exchanging"] as const;
const MAX_AGENCY_ENQUIRIES = 200;
const MAX_AGENCY_CHECKPOINTS = 200;
const MAX_MOVEMENTS = 40;
const LIVE_STATUSES = ["active", "on_hold"] as const;

const daysAgo = (d: Date | null | undefined, nowMs: number): number | null =>
  d ? Math.max(0, Math.floor((nowMs - new Date(d).getTime()) / DAY_MS)) : null;

// Scope filter for an AGENCY-WIDE operational attention read: the caller's scope AND the
// live book only. (Historical sales are reachable per-sale, not on the attention surface.)
function liveScopeWhere(scope: AccessScope): Prisma.PropertyTransactionWhereInput {
  return { ...scopeTransactionWhere(scope), status: { in: [...LIVE_STATUSES] } };
}

// Bounded top-K list kept sorted by `_sev` desc; caller trims per chunk, so the list never
// exceeds cap + one chunk's additions transiently.
function trimTopK<T extends { _sev: number }>(list: T[], cap: number): T[] {
  list.sort((a, b) => b._sev - a._sev);
  if (list.length > cap) list.length = cap;
  return list;
}

type TrackerClockRow = EnquiryChaseClock & { transactionId: string };

function checkpointOpen(c: { showTo: string; confirmations: { party: string }[] }): boolean {
  const req = requiredParties(c.showTo);
  const done = new Set(c.confirmations.map((x) => x.party));
  return !req.every((p) => done.has(p));
}

// ── get_work_queue ─────────────────────────────────────────────────────────────

export interface WorkQueueOpts {
  nowMs: number;
  // Drill into ONE attention lens: return that lens's highest-priority files (up to `limit`),
  // which may NOT appear in the overall prioritised list. Omit for the default book triage.
  lens?: string | null;
  // Bounded size for the prioritised list AND the per-lens drill-down (default 30, cap 200).
  limit?: number;
}

export async function canonicalWorkQueue(mcp: McpPrisma, scope: AccessScope, opts: WorkQueueOpts) {
  const now = new Date(opts.nowMs);
  const take = Math.min(Math.max(Math.trunc(opts.limit ?? DEFAULT_WQ_LIMIT) || 1, 1), MAX_WQ_LIMIT);
  const lens = opts.lens && (WQ_LENS_KEYS as readonly string[]).includes(opts.lens) ? opts.lens : null;
  const staleThreshold = new Date(opts.nowMs - STALE_DAYS * DAY_MS);
  const newFileGrace = new Date(opts.nowMs - NEW_FILE_GRACE_DAYS * DAY_MS);
  const in7 = new Date(opts.nowMs + 7 * DAY_MS);
  const in30 = new Date(opts.nowMs + 30 * DAY_MS);

  // Milestone definitions, once (reference table, no RLS) — own short transaction.
  const defs = await mcp.withScope(scope, (tx) => tx.milestoneDefinition.findMany({ select: { id: true, code: true } }));
  const totalMilestones = defs.filter((d) => !RETIRED_ENQUIRY_CODES.has(d.code)).length || 1;
  const exchangeDefIds = new Set(defs.filter((d) => d.code === "VM19" || d.code === "PM26").map((d) => d.id));
  const vendorSolDefIds = new Set(defs.filter((d) => VENDOR_SOLICITOR_CODES.has(d.code)).map((d) => d.id));
  const purchaserSolDefIds = new Set(defs.filter((d) => PURCHASER_SOLICITOR_CODES.has(d.code)).map((d) => d.id));
  const allSolDefIds = [...vendorSolDefIds, ...purchaserSolDefIds];

  // Exact book-level counters (accumulated over EVERY live file across all chunks).
  const counts = { atRisk: 0, quiet: 0, noComms: 0, noSolicitor: 0, exchangingThisWeek: 0, exchangingThisMonth: 0, onHold: 0, enquiriesNeedingAttention: 0, openBlockingCheckpoints: 0 };
  const lensAcc: Record<string, Array<{ saleRef: string; address: string; why: string; _sev: number }>> = {
    at_risk: [], quiet: [], no_comms: [], no_solicitor: [], exchanging: [],
  };
  type Item = {
    saleRef: string; address: string; status: string;
    risk: { level: string; score: number; topFactors: string[]; note?: string };
    alerts: AlertType[];
    exchange: { date: string | null; daysToExchange: number | null; exchangingThisWeek: boolean; exchangingThisMonth: boolean; overdue: boolean };
    enquiry: { open: boolean; needsAttention: boolean; stalled: boolean };
    checkpoints: { open: number; openBlocking: number };
    holds: number;
    chases: { overdue: number; escalated: number };
    lastClientContactDays: number | null;
    lenses: string[];
    _sev: number;
  };
  const prioritisedAcc: Item[] = [];
  let totalLive = 0;

  const lensWhy: Record<string, (i: Item) => string> = {
    at_risk: (i) => `risk ${i.risk.level} (${i.risk.score})${i.risk.topFactors[0] ? ` (${i.risk.topFactors[0]})` : ""}`,
    quiet: () => `no progress for ${STALE_DAYS}+ days`,
    no_comms: () => "no outbound client contact recorded (no email sent and no chase/contact logged)",
    no_solicitor: (i) => (i.alerts.includes("missing_vendor_solicitor") && i.alerts.includes("missing_purchaser_solicitor") ? "both solicitors unreachable" : i.alerts.includes("missing_vendor_solicitor") ? "seller's solicitor unreachable" : "buyer's solicitor unreachable"),
    exchanging: (i) => (i.exchange.daysToExchange != null ? `exchange in ${i.exchange.daysToExchange}d` : "exchanging soon"),
  };

  await sweepByChunks(
    mcp,
    scope,
    (tx, after, take) =>
      tx.propertyTransaction.findMany({
        where: { ...liveScopeWhere(scope), ...(after ? { id: { gt: after } } : {}) },
        select: {
          id: true, propertyAddress: true, status: true, createdAt: true,
          expectedExchangeDate: true, overridePredictedDate: true, lastActivityAt: true,
          chainLinkId: true, vendorSolicitorContactId: true, purchaserSolicitorContactId: true,
        },
        orderBy: { id: "asc" },
        take,
      }),
    async (tx, chunk) => {
      totalLive += chunk.length;
      const ids = chunk.map((r) => r.id);
      const solicitorContactIds = [
        ...new Set(chunk.flatMap((r) => [r.vendorSolicitorContactId, r.purchaserSolicitorContactId]).filter((x): x is string => !!x)),
      ];

      // Batched child reads for THIS chunk only — each IN (<= page ids), never N+1.
      const [completeCompletions, availSolSteps, pendingChases, holdRows, enquiryRows, checkpointRows, lastOutbounds, solicitorContacts] = await Promise.all([
        tx.milestoneCompletion.findMany({
          where: { transactionId: { in: ids }, state: "complete", milestoneDefinition: { code: { notIn: [...RETIRED_ENQUIRY_CODES] } } },
          select: { transactionId: true, milestoneDefinitionId: true, completedAt: true, eventDate: true, reconciledAtExchange: true, reconciledAtClaim: true },
          orderBy: { completedAt: "desc" },
        }),
        tx.milestoneCompletion.findMany({
          where: { transactionId: { in: ids }, state: "available", milestoneDefinitionId: { in: allSolDefIds } },
          select: { transactionId: true, milestoneDefinitionId: true },
        }),
        tx.chaseTask.findMany({
          where: { transactionId: { in: ids }, status: "pending" },
          select: { transactionId: true, dueDate: true, priority: true, reminderLog: { select: { reminderRule: { select: { targetMilestoneCode: true } } } } },
          orderBy: { dueDate: "asc" },
        }),
        tx.transactionHoldPeriod.findMany({ where: { transactionId: { in: ids }, endedAt: null }, select: { transactionId: true, startedAt: true, endedAt: true } }),
        tx.enquiryTracker.findMany({
          where: { transactionId: { in: ids }, closedAt: null },
          select: { transactionId: true, openedAt: true, lastMovementAt: true, lastChasedAt: true, lastTouchAt: true, escalatedAt: true, snoozedUntil: true, closedAt: true, awaitingPackAt: true },
        }),
        tx.checkpoint.findMany({
          where: { transactionId: { in: ids }, archivedAt: null },
          select: { transactionId: true, showTo: true, blocksExchange: true, confirmations: { select: { party: true } } },
        }),
        tx.outboundMessage.findMany({
          where: { transactionId: { in: ids }, type: "outbound" },
          select: { transactionId: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        }),
        solicitorContactIds.length
          ? tx.contact.findMany({ where: { id: { in: solicitorContactIds } }, select: { id: true, email: true } })
          : Promise.resolve([] as { id: string; email: string | null }[]),
      ]);

      const completeByTx = new Map<string, typeof completeCompletions>();
      const completeCountByTx = new Map<string, number>();
      const completeDatesByTx = new Map<string, (Date | null)[]>();
      for (const c of completeCompletions) {
        (completeByTx.get(c.transactionId) ?? completeByTx.set(c.transactionId, []).get(c.transactionId)!).push(c);
        completeCountByTx.set(c.transactionId, (completeCountByTx.get(c.transactionId) ?? 0) + 1);
        (completeDatesByTx.get(c.transactionId) ?? completeDatesByTx.set(c.transactionId, []).get(c.transactionId)!).push(c.completedAt);
      }
      const availSolByTx = new Map<string, { vendor: boolean; purchaser: boolean }>();
      for (const s of availSolSteps) {
        const e = availSolByTx.get(s.transactionId) ?? { vendor: false, purchaser: false };
        if (vendorSolDefIds.has(s.milestoneDefinitionId)) e.vendor = true;
        if (purchaserSolDefIds.has(s.milestoneDefinitionId)) e.purchaser = true;
        availSolByTx.set(s.transactionId, e);
      }
      const chasesByTx = new Map<string, { dueDate: Date; priority: string; targetMilestoneCode: string | null }[]>();
      for (const c of pendingChases) {
        (chasesByTx.get(c.transactionId) ?? chasesByTx.set(c.transactionId, []).get(c.transactionId)!).push({
          dueDate: c.dueDate, priority: c.priority, targetMilestoneCode: c.reminderLog?.reminderRule?.targetMilestoneCode ?? null,
        });
      }
      const holdByTx = new Map<string, { startedAt: Date; endedAt: Date | null }[]>();
      for (const h of holdRows) (holdByTx.get(h.transactionId) ?? holdByTx.set(h.transactionId, []).get(h.transactionId)!).push(h);
      const enquiryByTx = new Map<string, (typeof enquiryRows)[number]>();
      for (const e of enquiryRows) enquiryByTx.set(e.transactionId, e);
      const checkpointsByTx = new Map<string, typeof checkpointRows>();
      for (const c of checkpointRows) (checkpointsByTx.get(c.transactionId) ?? checkpointsByTx.set(c.transactionId, []).get(c.transactionId)!).push(c);
      const lastOutboundByTx = new Map<string, Date>();
      for (const m of lastOutbounds) if (m.transactionId && !lastOutboundByTx.has(m.transactionId)) lastOutboundByTx.set(m.transactionId, m.createdAt);
      const contactHasEmail = new Map<string, boolean>();
      for (const c of solicitorContacts) contactHasEmail.set(c.id, !!c.email);

      for (const r of chunk) {
        const completions = completeByTx.get(r.id) ?? [];
        const hasExchanged = completions.some((c) => exchangeDefIds.has(c.milestoneDefinitionId));

        const riskInputTx: RiskInputTx = {
          status: r.status,
          createdAt: r.createdAt,
          lastActivityAt: r.lastActivityAt,
          chaseTasks: chasesByTx.get(r.id) ?? [],
          completedMilestoneDates: completeDatesByTx.get(r.id) ?? [],
          completedCount: completeCountByTx.get(r.id) ?? 0,
          holdPeriods: holdByTx.get(r.id) ?? [],
          activeRoundCreatedAt: null, // MCP not round-scoped (documented fidelity gap)
          inChain: !!r.chainLinkId,
        };
        const riskInput = deriveRiskInput(riskInputTx, totalMilestones, now);
        riskInput.exchanged = hasExchanged;
        const risk = calculateRiskScore(riskInput);

        const solicitorStage = availSolByTx.get(r.id) ?? { vendor: false, purchaser: false };
        const alerts = computeWorkQueueAlerts(
          { status: r.status, createdAt: r.createdAt, expectedExchangeDate: r.expectedExchangeDate, overridePredictedDate: r.overridePredictedDate, milestoneCompletions: completions },
          {
            now, staleThreshold, newFileGrace, exchangeDefIds, solicitorStage,
            vendorSolicitorEmail: r.vendorSolicitorContactId ? (contactHasEmail.get(r.vendorSolicitorContactId) ? "x" : null) : null,
            purchaserSolicitorEmail: r.purchaserSolicitorContactId ? (contactHasEmail.get(r.purchaserSolicitorContactId) ? "x" : null) : null,
          },
        );

        const eff = r.overridePredictedDate ?? r.expectedExchangeDate;
        const daysToExchange = eff ? Math.round((eff.getTime() - opts.nowMs) / DAY_MS) : null;
        const isActive = r.status === "active";
        const overdueExchange = !!eff && eff < now && isActive && !hasExchanged;
        const exchangingThisWeek = !!eff && !hasExchanged && eff >= now && eff <= in7;
        const exchangingThisMonth = !!eff && !hasExchanged && eff >= now && eff <= in30;

        const enq = enquiryByTx.get(r.id);
        const enquiryNeedsAtt = enq ? enquiryNeedsAttention(enq, now) : false;
        const enquiryIsStalled = enq ? enquiryStalled(enq, now) : false;
        const cps = checkpointsByTx.get(r.id) ?? [];
        const openCheckpoints = cps.filter(checkpointOpen).length;
        const openBlockingCheckpoints = cps.filter((c) => c.blocksExchange && checkpointOpen(c)).length;
        const activeHolds = (holdByTx.get(r.id) ?? []).length;
        const lastClientContactDays = daysAgo(lastOutboundByTx.get(r.id), opts.nowMs);

        const my: string[] = [];
        const atRisk = risk.level === "high";
        const quiet = alerts.includes("stale");
        const noComms = lastClientContactDays === null;
        const noSolicitor = alerts.includes("missing_vendor_solicitor") || alerts.includes("missing_purchaser_solicitor");
        if (atRisk) { my.push("at_risk"); counts.atRisk++; }
        if (quiet) { my.push("quiet"); counts.quiet++; }
        if (noComms) { my.push("no_comms"); counts.noComms++; }
        if (noSolicitor) { my.push("no_solicitor"); counts.noSolicitor++; }
        if (exchangingThisWeek) { my.push("exchanging"); counts.exchangingThisWeek++; }
        if (exchangingThisMonth) counts.exchangingThisMonth++;
        if (activeHolds > 0 || r.status === "on_hold") counts.onHold++;
        if (enquiryNeedsAtt) counts.enquiriesNeedingAttention++;
        counts.openBlockingCheckpoints += openBlockingCheckpoints;

        const severity =
          (overdueExchange ? 5 : 0) + (exchangingThisWeek ? 4 : 0) + (atRisk ? 4 : 0) +
          (noSolicitor ? 2 : 0) + (enquiryIsStalled ? 2 : 0) + (openBlockingCheckpoints > 0 ? 2 : 0) +
          (quiet ? 1 : 0) + (enquiryNeedsAtt ? 1 : 0);

        const item: Item = {
          saleRef: r.id, address: r.propertyAddress, status: r.status,
          risk: { level: risk.level, score: risk.score, topFactors: risk.factors.filter((f) => f.triggered).map((f) => f.label), ...(risk.note ? { note: risk.note } : {}) },
          alerts,
          exchange: { date: eff ? eff.toISOString().slice(0, 10) : null, daysToExchange, exchangingThisWeek, exchangingThisMonth, overdue: overdueExchange },
          enquiry: { open: !!enq, needsAttention: enquiryNeedsAtt, stalled: enquiryIsStalled },
          checkpoints: { open: openCheckpoints, openBlocking: openBlockingCheckpoints },
          holds: activeHolds,
          chases: { overdue: riskInput.overdueTaskCount, escalated: riskInput.escalatedTaskCount },
          lastClientContactDays,
          lenses: my,
          _sev: severity,
        };
        if (severity > 0) prioritisedAcc.push(item);
        for (const key of my) lensAcc[key].push({ saleRef: item.saleRef, address: item.address, why: lensWhy[key](item), _sev: severity });
      }

      // Trim the bounded lists after each chunk. prioritised + each per-lens top-K are kept at
      // `take` (so a specific-lens drill-down can return up to `take` of its highest-priority files).
      trimTopK(prioritisedAcc, take);
      for (const key of Object.keys(lensAcc)) trimTopK(lensAcc[key], take);
    },
  );

  const prioritised = prioritisedAcc.map(({ _sev, ...rest }) => rest);
  const lensTotals = { at_risk: counts.atRisk, quiet: counts.quiet, no_comms: counts.noComms, no_solicitor: counts.noSolicitor, exchanging: counts.exchangingThisWeek };

  // Lens drill-down: when a lens is requested, return ITS highest-priority files (which may
  // not appear in the overall prioritised list). Otherwise we DON'T emit the five per-lens
  // lists (they duplicated prioritised[].lenses + lensTotals) — the default response stays lean;
  // pass lens=<key> to retrieve a specific lens's top files on demand.
  const lensFiles = lens ? lensAcc[lens].map(({ _sev, ...rest }) => rest) : undefined;

  return {
    totalLive,
    counts, // EXACT whole-book totals for every signal
    lensTotals, // EXACT per-lens totals (at_risk/quiet/no_comms/no_solicitor/exchanging)
    returned: { prioritised: prioritised.length, ...(lens ? { lensFiles: lensFiles!.length } : {}) },
    prioritised, // top `take` by severity (default 30)
    ...(lens ? { lens, lensFiles } : {}),
    note:
      `Agency-wide attention queue over the LIVE book (active + on_hold) via the restricted tsp_mcp role, swept in per-chunk scoped transactions. ${totalLive} live file(s) considered. ` +
      `COUNTS are EXACT across the whole live book (counts + lensTotals); the prioritised list is the top ${take} by severity${lens ? `, and lensFiles is the top ${take} for the '${lens}' lens` : ""}. ` +
      `To retrieve a specific attention lens's highest-priority files (which may not be in the overall prioritised list), call again with lens=<at_risk|quiet|no_comms|no_solicitor|exchanging> (and an optional limit up to ${MAX_WQ_LIMIT}). Each file carries its canonical fall-through RISK (the same engine the app renders), the work-queue alerts the agent surface shows, and cross-feature signals (open enquiry, open/blocking checkpoints, active holds, overdue/escalated chases, lastClientContactDays = days since the last RECORDED outbound client touch — an email send, a logged email, or a manually-recorded chase — which is NOT proof an email was sent or delivered; use get_sale_activity delivery.state for that); each prioritised item's own lens memberships are in its lenses[]. ` +
      `Lenses: at_risk = risk level high; quiet = no milestone progress in ${STALE_DAYS}+ days; no_comms = no outbound client contact ever recorded (no email sent AND no chase/contact logged); no_solicitor = a live solicitor step with no reachable solicitor; exchanging = exchange date within 7 days. ` +
      `Completed/withdrawn sales are excluded here (operational surface) but remain fully inspectable per-sale. Not round-scoped for relisted files (a known fidelity gap vs the app board).`,
  };
}

// ── get_enquiries ────────────────────────────────────────────────────────────────

const enquiryRowOut = (t: TrackerClockRow & { snoozeKind?: string | null }, address: string, nowMs: number) => {
  const now = new Date(nowMs);
  const quietSince = t.lastMovementAt ?? t.openedAt;
  const needsAttention = enquiryNeedsAttention(t, now);
  const stalled = enquiryStalled(t, now);
  const heldForPack = t.awaitingPackAt != null;
  const restingUntil = enquiryRestingUntil(t, now);
  // Why the loop is resting (if it is): "pack" = held for the management pack; "promise" = an EXPLICIT
  // dated hold / expected-replies date (snoozedUntil); "chased" = ONLY the short chase leash after a
  // chase, with no explicit hold. null when it needs attention now.
  const promiseFuture = !!(t.snoozedUntil && t.snoozedUntil > now);
  const restingReason: "pack" | "promise" | "chased" | null = heldForPack ? "pack" : restingUntil ? (promiseFuture ? "promise" : "chased") : null;
  // Mirror the app's precedence (closed -> snoozed -> stalled -> chasing) with ONE correction for the
  // MCP surface (Phase 2 defect 3): a loop resting PURELY on the chase leash (restingReason "chased",
  // snoozedUntil null) is reported as "chasing", not "snoozed" — it is being actively chased and
  // nextChaseAt carries the next date. Reporting "snoozed" with snoozedUntil:null read as an explicit
  // pause that isn't there. An EXPLICIT hold (a dated snoozedUntil = "promise", or the pack hold) is
  // still "snoozed". restingReason is surfaced so the distinction is never ambiguous.
  const status: EnquiryTrackerStatus = t.closedAt ? "closed" : heldForPack || promiseFuture ? "snoozed" : stalled ? "stalled" : "chasing";
  return {
    saleRef: t.transactionId,
    address,
    status,
    restingReason,
    needsAttention,
    stalled,
    awaitingPack: heldForPack,
    quietDays: Math.max(0, Math.floor((nowMs - quietSince.getTime()) / DAY_MS)),
    nextChaseAt: enquiryNextChaseAt(t, now)?.toISOString() ?? null,
    // Acceptance B, Item 6: when the loop is HELD, nextChaseAt is null — so surface the EFFECTIVE
    // hold explicitly. snoozedUntil is the dated hold / expected-replies date (set via set_expected);
    // awaitingPackSince marks an OPEN-ENDED pack hold (resumes when the pack is logged, no date).
    snoozedUntil: t.snoozedUntil?.toISOString() ?? null,
    expectedRepliesBy: t.snoozeKind === "personal" ? null : t.snoozedUntil?.toISOString() ?? null,
    personalReminderAt: t.snoozeKind === "personal" ? t.snoozedUntil?.toISOString() ?? null : null,
    awaitingPackSince: t.awaitingPackAt?.toISOString() ?? null,
    openedAt: t.openedAt.toISOString(),
    escalated: !!t.escalatedAt,
  };
};

export async function canonicalEnquiries(mcp: McpPrisma, scope: AccessScope, opts: { saleRef?: string | null; nowMs: number; limit?: number }) {
  if (opts.saleRef) {
    // Per-sale: FULL history (no live filter) — a completed/withdrawn sale is still fully
    // inspectable when investigated directly. One short scoped transaction.
    const saleRef = opts.saleRef;
    return mcp.withScope(scope, async (tx) => {
      const saleRows = await tx.$queryRaw<Array<{ id: string; propertyAddress: string; activeBuyerRoundId: string | null }>>`
        SELECT id, "propertyAddress", "activeBuyerRoundId" FROM "PropertyTransaction" WHERE id = ${saleRef}`;
      const sale = saleRows[0];
      if (!sale) return null; // not-found / out of scope
      const t = await tx.enquiryTracker.findFirst({
        where: { transactionId: saleRef },
        select: { id: true, transactionId: true, openedAt: true, lastMovementAt: true, lastChasedAt: true, lastTouchAt: true, escalatedAt: true, snoozedUntil: true, snoozeKind: true, closedAt: true, awaitingPackAt: true, chaseCount: true, outstandingNote: true, currentlyWith: true, partialRepliesAt: true },
      });
      if (!t) {
        return { saleRef: sale.id, address: sale.propertyAddress, hasTracker: false, note: "No enquiry loop has been opened on this sale yet (the enquiries stage has not started, or none has been raised)." };
      }
      const roundStart = sale.activeBuyerRoundId
        ? await (await import("@/lib/services/enquiries")).enquiryRoundStart(scope, saleRef, sale.activeBuyerRoundId)
        : null;
      const movements = await tx.enquiryMovement.findMany({
        where: { trackerId: t.id, status: "accepted", ...(roundStart ? { occurredAt: { gte: roundStart } } : {}) },
        orderBy: { occurredAt: "desc" },
        take: MAX_MOVEMENTS,
        select: { note: true, kind: true, occurredAt: true, source: true, flipsCourtTo: true },
      });
      // Enquiry CHASE SENDS (reply-loop + raise) are persisted as isEnquiryChase OutboundMessage rows,
      // NOT as EnquiryMovements — the canonical send path records no movement (recordMovement:false).
      // Reading only movements therefore dropped every chase from `history` (Phase 2 defect 3: a chase
      // that was sent/held left no history entry). Merge the chase sends in, delivery-aware so a HELD
      // (intercepted, status "queued", no sentAt) chase is never shown as sent. OutboundMessage is
      // already granted to the restricted role (parent-visible); no new grant. These are disjoint from
      // movements (a send writes no movement; record_chase writes a movement but no OutboundMessage),
      // so there is no double-count.
      const chaseSends = await tx.outboundMessage.findMany({
        where: { transactionId: saleRef, isEnquiryChase: true,
          OR: [{ buyerRoundId: null }, { buyerRoundId: sale.activeBuyerRoundId }],
          ...(roundStart ? { createdAt: { gte: roundStart } } : {}) },
        orderBy: { createdAt: "desc" },
        take: MAX_MOVEMENTS,
        select: { createdAt: true, sentAt: true, failedAt: true, status: true, recipientName: true, subject: true },
      });
      const movementHistory = movements.map((m) => ({ at: m.occurredAt.toISOString(), kind: m.kind as string, note: m.note as string | null, source: m.source as string, flipsCourtTo: m.flipsCourtTo ?? null, delivery: undefined as "sent" | "held" | undefined }));
      const chaseHistory = chaseSends.map((c) => {
        const delivery = c.status === "failed" || c.failedAt ? "failed" : c.status === "bounced" ? "bounced"
          : c.status === "cancelled" ? "cancelled" : c.sentAt ? "sent" : c.status === "queued" ? "held" : "unconfirmed";
        return {
          at: c.createdAt.toISOString(),
          kind: "chased" as string,
          note: `Enquiry chase ${delivery === "held" ? "held or unconfirmed" : delivery}${c.recipientName ? ` to ${c.recipientName}` : ""}${c.subject ? ` — "${c.subject}"` : ""}`,
          source: "chase_send" as string,
          flipsCourtTo: null as string | null,
          delivery,
        };
      });
      const history = [...movementHistory, ...chaseHistory]
        .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
        .slice(0, MAX_MOVEMENTS);
      if (!await tx.propertyTransaction.count({ where: { id: saleRef, activeBuyerRoundId: sale.activeBuyerRoundId } })) return null;
      const row = enquiryRowOut(t, sale.propertyAddress, opts.nowMs);
      return {
        hasTracker: true,
        open: !t.closedAt,
        currentlyWith: t.currentlyWith,
        outstandingNote: t.outstandingNote ?? null,
        chaseCount: t.chaseCount,
        partial: t.partialRepliesAt != null,
        ...row,
        history,
        historyShown: history.length,
        note: "The enquiry reply-loop for this sale. status/restingReason/needsAttention/stalled/nextChaseAt are DERIVED from the same canonical tracker rules the app uses. status 'chasing' with restingReason 'chased' means we chased and are waiting out the short chase leash — nextChaseAt is the next chase date, and snoozedUntil is null (that is NOT an explicit snooze). status 'snoozed' means an EXPLICIT hold: a dated snoozedUntil/expectedRepliesBy (e.g. set_expected), or awaitingPack (open-ended until the management pack is logged, awaitingPackSince). chaseCount is the CURRENT reply-loop counter (it can differ from the count of history rows — e.g. after a court flip resets the clock). `history` is newest-first, bounded, and includes BOTH tracker movements AND chase sends: a chase-send entry has source 'chase_send' and a delivery status. A held or unconfirmed chase has no confirmed send. Check TSP before retrying. Only the current buyer round is included. `note` fields are recorded internal staff notes.",
      };
    });
  }

  // Agency-wide: open loops on the LIVE book, worst-first, bounded list + EXACT totals.
  // Swept in per-chunk scoped transactions.
  const take = Math.min(Math.max(Math.trunc(opts.limit ?? MAX_AGENCY_ENQUIRIES) || 1, 1), MAX_AGENCY_ENQUIRIES);
  const now = new Date(opts.nowMs);
  let totalOpen = 0, needingAttention = 0, stalledCount = 0;
  const kept: Array<ReturnType<typeof enquiryRowOut> & { _sev: number }> = [];

  await sweepByChunks(
    mcp,
    scope,
    (tx, after, size) =>
      tx.enquiryTracker.findMany({
        where: { closedAt: null, transaction: liveScopeWhere(scope), ...(after ? { id: { gt: after } } : {}) },
        select: { id: true, transactionId: true, openedAt: true, lastMovementAt: true, lastChasedAt: true, lastTouchAt: true, escalatedAt: true, snoozedUntil: true, snoozeKind: true, closedAt: true, awaitingPackAt: true, transaction: { select: { propertyAddress: true } } },
        orderBy: { id: "asc" },
        take: size,
      }),
    (_tx, chunk) => {
      for (const t of chunk) {
        totalOpen++;
        const na = enquiryNeedsAttention(t, now);
        const st = enquiryStalled(t, now);
        if (na) needingAttention++;
        if (st) stalledCount++;
        const row = enquiryRowOut(t, t.transaction.propertyAddress, opts.nowMs);
        kept.push({ ...row, _sev: (st ? 1_000_000 : 0) + (na ? 500_000 : 0) + row.quietDays });
      }
      trimTopK(kept, take);
    },
  );

  const enquiries = kept.map(({ _sev, ...rest }) => rest);
  return {
    totalOpen,
    needingAttention,
    stalled: stalledCount,
    returned: enquiries.length,
    enquiries,
    note: `Open enquiry reply-loops across your LIVE book, worst-first (stalled, then needs-you, then longest quiet). Counts (totalOpen/needingAttention/stalled) are EXACT; the list returns the worst ${take}. status/needsAttention/stalled are DERIVED from the canonical tracker rules. ${needingAttention} need your move now. Call get_enquiries with a saleRef for one loop's full history (any status).`,
  };
}

// ── get_checkpoints ──────────────────────────────────────────────────────────────

type CheckpointRow = {
  id: string;
  label: string;
  showTo: string;
  targetDate: Date | null;
  blocksExchange: boolean;
  lastNudgedAt: Date | null;
  confirmations: { party: string; confirmedByName: string; confirmedByContactId: string | null; eventDate: Date | null; createdAt: Date }[];
};

const checkpointOut = (c: CheckpointRow) => {
  const req = requiredParties(c.showTo);
  const done = new Set(c.confirmations.map((x) => x.party));
  return {
    // ref (Acceptance A): the checkpoint id a manage_checkpoint confirm/nudge/archive
    // must target — previously omitted, so the target could not be discovered.
    ref: c.id,
    label: c.label,
    showTo: c.showTo,
    blocksExchange: c.blocksExchange,
    targetDate: c.targetDate ? c.targetDate.toISOString().slice(0, 10) : null,
    requiredParties: req,
    isComplete: req.every((p) => done.has(p)),
    outstandingParties: req.filter((p) => !done.has(p)),
    // lastNudgedAt lets a nudge be verified (it stamps on push); null = never nudged.
    lastNudgedAt: c.lastNudgedAt ? c.lastNudgedAt.toISOString() : null,
    confirmations: c.confirmations.map((x) => ({ party: x.party, by: x.confirmedByName, byKind: x.confirmedByContactId ? "client" : "team", eventDate: x.eventDate ? x.eventDate.toISOString().slice(0, 10) : null, at: x.createdAt.toISOString() })),
  };
};

export async function canonicalCheckpoints(mcp: McpPrisma, scope: AccessScope, opts: { saleRef?: string | null; limit?: number }) {
  if (opts.saleRef) {
    // Per-sale: FULL list (no live filter) — history preserved for direct investigation.
    const saleRef = opts.saleRef;
    return mcp.withScope(scope, async (tx) => {
      const saleRows = await tx.$queryRaw<Array<{ id: string; propertyAddress: string }>>`
        SELECT id, "propertyAddress" FROM "PropertyTransaction" WHERE id = ${saleRef}`;
      const sale = saleRows[0];
      if (!sale) return null;
      const cps = await tx.checkpoint.findMany({
        where: { transactionId: saleRef, archivedAt: null },
        orderBy: { createdAt: "desc" },
        select: { id: true, label: true, showTo: true, targetDate: true, blocksExchange: true, lastNudgedAt: true, confirmations: { select: { party: true, confirmedByName: true, confirmedByContactId: true, eventDate: true, createdAt: true } } },
      });
      const out = cps.map(checkpointOut);
      return {
        saleRef: sale.id,
        address: sale.propertyAddress,
        count: out.length,
        open: out.filter((c) => !c.isComplete).length,
        openBlocking: out.filter((c) => !c.isComplete && c.blocksExchange).length,
        checkpoints: out,
        note: "Checkpoints (client-facing: 'things to confirm') for this sale. blocksExchange:true + not complete holds the exchange gate shut on BOTH sides. requiredParties/isComplete are DERIVED from the checkpoint's audience. confirmations show who confirmed (team or client) and when.",
      };
    });
  }

  // Agency-wide: OPEN (unconfirmed) checkpoints on the LIVE book, blocking first, bounded
  // list + EXACT totals. Swept in per-chunk scoped transactions.
  const take = Math.min(Math.max(Math.trunc(opts.limit ?? MAX_AGENCY_CHECKPOINTS) || 1, 1), MAX_AGENCY_CHECKPOINTS);
  let totalOpen = 0, blocking = 0;
  const kept: Array<{ saleRef: string; address: string; _sev: number } & ReturnType<typeof checkpointOut>> = [];

  await sweepByChunks(
    mcp,
    scope,
    (tx, after, size) =>
      tx.checkpoint.findMany({
        where: { archivedAt: null, transaction: liveScopeWhere(scope), ...(after ? { id: { gt: after } } : {}) },
        select: { id: true, label: true, showTo: true, targetDate: true, blocksExchange: true, lastNudgedAt: true, transactionId: true, confirmations: { select: { party: true, confirmedByName: true, confirmedByContactId: true, eventDate: true, createdAt: true } }, transaction: { select: { propertyAddress: true } } },
        orderBy: { id: "asc" },
        take: size,
      }),
    (_tx, chunk) => {
      for (const c of chunk) {
        const view = checkpointOut(c);
        if (view.isComplete) continue; // only OPEN checkpoints surface here
        totalOpen++;
        if (view.blocksExchange) blocking++;
        kept.push({ saleRef: c.transactionId, address: c.transaction.propertyAddress, _sev: view.blocksExchange ? 1 : 0, ...view });
      }
      trimTopK(kept, take);
    },
  );

  const checkpoints = kept.map(({ _sev, ...rest }) => rest);
  return {
    totalOpen,
    blocking,
    returned: checkpoints.length,
    checkpoints,
    note: `Open (unconfirmed) checkpoints across your LIVE book, blocking ones first. Counts (totalOpen/blocking) are EXACT; the list returns the first ${take}. A blocking checkpoint that is not complete holds the exchange gate shut on BOTH sides. ${blocking} are blocking. Call get_checkpoints with a saleRef for one sale's full list (any status).`,
  };
}

// ── Registration ────────────────────────────────────────────────────────────────

const queueFilters = {
  view: z.literal("queue").optional(),
  side: z.enum(["seller_solicitor", "buyer_solicitor"]).optional(),
  bucket: z.enum(["needChecking", "awaiting", "expected", "onHold"]).optional(),
  sort: z.enum(["attention", "quietest", "recent"]).optional(),
  search: z.string().trim().min(1).max(200).optional(),
  offset: z.number().int().min(0).max(1_000_000).optional(),
};

export function registerCanonicalAttentionTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma): void {
  const run = async <T>(name: string, input: Record<string, unknown>, fn: () => Promise<T>, summarise: (d: T) => string, notFoundRef?: string): Promise<{ content: Array<{ type: "text"; text: string }> }> => {
    try {
      const data = await fn();
      if (data === null) {
        recordAudit({ actor, tool: name, input, outcome: "not_found", resultSummary: "not found / out of scope" });
        return { content: [{ type: "text" as const, text: `No sale found for "${notFoundRef ?? ""}" within your permitted scope.` }] };
      }
      recordAudit({ actor, tool: name, input, outcome: "ok", resultSummary: summarise(data) });
      const note = (data as { note?: string }).note ?? "";
      return { content: [{ type: "text" as const, text: note }, { type: "text" as const, text: JSON.stringify(data, null, 2) }] };
    } catch (err) {
      recordAudit({ actor, tool: name, input, outcome: "error", resultSummary: (err as Error).message });
      throw err;
    }
  };

  server.registerTool(
    "get_work_queue",
    {
      title: "Agency-wide attention queue (risk + cross-feature signals)",
      description:
        "To find a linked to-do use lens todos. Choose open, done, reviews or completedReviews. Includes shared file checks and active holds with review dates. Use get_personal_settings for personal tasks and general requests. Use lens hub for the Hub diary, attention, bookings, enquiries needing action, overdue searches for eligible progressors, files at risk, quiet files, mortgage dates, relists and chain prompts. Only a listed change can go to preview_manage_sale_activity. Read does not dismiss anything. Otherwise get the whole LIVE book's ATTENTION queue in one call: every live file's canonical fall-through risk (the same engine the app renders), the work-queue alerts the agent surface shows (overdue exchange, no progress 14+ days, solicitor unreachable), and cross-feature signals (open enquiry needing attention, open/blocking checkpoints, active holds, overdue/escalated chases, lastClientContactDays = days since the last RECORDED outbound client touch: an email send, a logged email, or a manually-recorded chase — NOT proof of delivery). COUNTS are EXACT over the whole live book (counts + lensTotals for at_risk/quiet/no_comms/no_solicitor/exchanging); the prioritised list is the top ~30 by severity (each item lists its own lens memberships). To get a SPECIFIC lens's highest-priority files (which may not be in the overall prioritised list), call again with lens=<key> (+ optional limit). Completed/withdrawn sales are excluded (operational surface). Complementary to get_pipeline_overview (stage/exchange/chain). Signals prioritise; they do not replace reviewing a file.",
      inputSchema: {
        lens: z.enum(["todos", "hub", "at_risk", "quiet", "no_comms", "no_solicitor", "exchanging"]).optional().describe("Drill into one lens: return its highest-priority files (may not be in the overall prioritised list). Omit for the default triage."),
        section: z.enum(["open","done","reviews","completedReviews"]).optional().describe("For lens todos only. Defaults to open."),
        saleRef: z.string().min(1).max(200).optional().describe("For lens hub or todos. Focus on one visible sale."),
        offset: z.number().int().min(0).max(1000000).optional().describe("For lens hub or todos continue with nextOffset."),
        limit: z.number().int().min(1).max(200).optional().describe("Size of the prioritised list / per-lens drill-down (default 30, cap 200). Counts are exact regardless."),
      },
    },
    async (a: Record<string, unknown>) => {
      const lens = typeof a.lens === "string" ? a.lens : null;
      const limit = typeof a.limit === "number" ? a.limit : undefined;
      if (lens === "todos") {
        return run("get_work_queue", a, async () => {
          try {
            const { readFileTodos } = await import("@/lib/services/mcp-todo-workspace");
            return await readFileTodos({mcp,scope,actor}, {
              limit, saleRef: typeof a.saleRef==="string" ? a.saleRef : undefined,
              offset: typeof a.offset==="number" ? a.offset : undefined,
              section: a.section as "open" | "done" | "reviews" | "completedReviews" | undefined,
            });
          } catch { throw new Error("Check To Do access and try again in TSP."); }
        }, data => data.items.length + " file to-dos returned");
      }
      if (a.section !== undefined) return { content: [{ type: "text" as const, text: "Select lens todos for a to-do section." }] };
      if (lens === "hub") {
        return run("get_work_queue", a, async () => {
          try {
            const { readHubFollowUp } = await import("@/lib/services/mcp-hub-follow-up");
            return await readHubFollowUp({ mcp, scope, actor }, {
              limit, saleRef: typeof a.saleRef === "string" ? a.saleRef : undefined,
              offset: typeof a.offset === "number" ? a.offset : undefined,
            });
          } catch { throw new Error("Check Hub access and try again in TSP."); }
        }, data => data.items.length + " Hub items returned");
      }
      if (a.saleRef !== undefined || a.offset !== undefined)
        return { content: [{ type: "text" as const, text: "Choose lens hub for a single sale or another page." }] };
      return run("get_work_queue", a ?? {}, () => canonicalWorkQueue(mcp, scope, { nowMs: Date.now(), lens, limit }), (d) => `${d.totalLive} live, ${d.counts.atRisk} at-risk, ${d.counts.noSolicitor} no-solicitor, ${d.prioritised.length} returned${(d as { lens?: string }).lens ? ` (+${(d as { returned: { lensFiles?: number } }).returned.lensFiles ?? 0} ${(d as { lens?: string }).lens})` : ""}`);
    },
  );

  server.registerTool(
    "get_enquiries",
    {
      title: "Enquiries queue, portfolio or individual sale",
      description:
        "Use view queue for TSP's Enquiries page, the next reply to check, side, attention bucket, search and order. The queue respects your current sales view. Search by address, client, firm, handler or solicitor email. With only saleRef, get a sale's tracker and recent history. Without filters or saleRef get the live portfolio summary, ordered by urgency.",
      inputSchema: {
        ...queueFilters,
        saleRef: z.string().trim().min(1).max(128).optional().describe("One sale. Omit for the queue or live portfolio."),
        limit: z.number().int().min(1).max(200).optional().describe("Queue defaults to 25. Live portfolio defaults to 200."),
      },
    },
    async (a: Record<string, unknown>) => {
      const saleRef = typeof a.saleRef === "string" && a.saleRef.trim() ? a.saleRef.trim() : null;
      const limit = typeof a.limit === "number" ? a.limit : undefined;
      if (Object.keys(queueFilters).some(key => a[key] !== undefined)) {
        const filters = z.object(queueFilters).parse(a);
        const { search, ...safe } = filters;
        return run("get_enquiries", { ...safe, saleRef, limit, hasSearch: !!search }, async () => {
          try {
            const { readEnquiryQueue } = await import("@/lib/services/mcp-enquiry-queue");
            return await readEnquiryQueue(mcp, scope, actor.userId, { ...filters, saleRef: saleRef ?? undefined, limit });
          } catch {
            throw new Error("Could not load TSP Enquiries. Retry before treating the queue as clear.");
          }
        }, d => d.available ? `${d.matching} matching enquiries` : "queue unavailable");
      }
      return run("get_enquiries", a ?? {}, () => canonicalEnquiries(mcp, scope, { saleRef, nowMs: Date.now(), limit }), (d) => (saleRef ? `loop for ${(d as { address?: string }).address ?? saleRef}` : `${(d as { totalOpen?: number }).totalOpen ?? 0} open, ${(d as { needingAttention?: number }).needingAttention ?? 0} need attention`), saleRef ?? undefined);
    },
  );

  server.registerTool(
    "get_checkpoints",
    {
      title: "Checkpoints / things to confirm (per sale, or agency-wide open)",
      description:
        "The checkpoints ('things to confirm'). With a saleRef: that sale's checkpoints with required parties, who has confirmed (team or client) and when, whether each is complete, and whether it blocks exchange (full list, any status). Without a saleRef: an agency-wide list of the OPEN (unconfirmed) checkpoints on the LIVE book, blocking ones first — totalOpen/blocking are exact, the list returns the first N. A blocking checkpoint that is not complete holds the exchange gate shut on BOTH sides.",
      inputSchema: { saleRef: z.string().optional().describe("Omit for the agency-wide open list; pass a saleRef for one sale's full checkpoints"), limit: z.number().int().min(1).max(200).optional().describe("Agency-wide only: max checkpoints returned (default/cap 200); counts are exact regardless") },
    },
    async (a: Record<string, unknown>) => {
      const saleRef = typeof a.saleRef === "string" && a.saleRef.trim() ? a.saleRef.trim() : null;
      const limit = typeof a.limit === "number" ? a.limit : undefined;
      return run("get_checkpoints", a ?? {}, () => canonicalCheckpoints(mcp, scope, { saleRef, limit }), (d) => (saleRef ? `${(d as { count?: number }).count ?? 0} checkpoints` : `${(d as { totalOpen?: number }).totalOpen ?? 0} open, ${(d as { blocking?: number }).blocking ?? 0} blocking`), saleRef ?? undefined);
    },
  );
}
