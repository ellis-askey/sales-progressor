// lib/mcp/repo/canonical-attention.ts
//
// Phase 1 Batch 1: the three ATTENTION read tools for the MCP layer, all through the
// RESTRICTED tsp_mcp role (RLS-enforced, no privileged fallback):
//
//   • get_work_queue  — agency-wide, bounded. Each live file's canonical fall-through
//     RISK (deriveRiskInput + calculateRiskScore — the SAME parity-locked engine the
//     app renders) plus the SAME work-queue alerts the agent surface shows
//     (computeWorkQueueAlerts, extracted verbatim) plus cross-feature signals (open
//     enquiry needing attention, open / blocking checkpoints, active holds, overdue /
//     escalated chases, last client email). Organised into named attention LENSES so a
//     whole-book triage lands in ONE call. Complementary to get_pipeline_overview
//     (stage + exchange + chain); this is the "who needs me, and why, by risk" lens.
//   • get_enquiries   — per-sale open reply-loop + history, OR a bounded agency-wide
//     triage of open loops (needs-you first). Reuses the pure enquiry tracker rules.
//   • get_checkpoints — per-sale "things to confirm", OR a bounded agency-wide list of
//     the OPEN (unconfirmed) checkpoints, blocking first. Reuses requiredParties.
//
// Reuse, not reinvention: every derivation is the canonical business logic
// (risk.ts / risk-input.ts, enquiries/tracker.ts, checkpoints/blocking.ts). Only the
// query orchestration (a few BATCHED, BOUNDED reads over the page — never per-sale /
// N+1) and the proportionate projection are MCP-specific. Known fidelity note: like
// the rest of the canonical read surface (canonicalOverview), the MCP reads are NOT
// round-scoped for relisted files — a documented gap vs the app board, surfaced in the
// tool notes rather than silently papered over.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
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

const DAY_MS = 86_400_000;
const STALE_DAYS = 14;
const NEW_FILE_GRACE_DAYS = 3;
const MAX_SALES = 500; // bounded: cap the itemised scan; report truncation rather than run unbounded
const MAX_LENS = 60; // bounded per-lens list
const MAX_PRIORITISED = 60; // bounded drill-down list
const MAX_AGENCY_ENQUIRIES = 200;
const MAX_AGENCY_CHECKPOINTS = 200;
const MAX_MOVEMENTS = 40;

const daysAgo = (d: Date | null | undefined, nowMs: number): number | null =>
  d ? Math.max(0, Math.floor((nowMs - new Date(d).getTime()) / DAY_MS)) : null;

// Shape of the enquiry-tracker clock the pure rules consume (a structural subset of
// the row, so the already-fetched row can be passed straight through).
type TrackerClockRow = EnquiryChaseClock & { transactionId: string };

// A checkpoint is "open" when not every required party has confirmed it.
function checkpointOpen(c: { showTo: string; confirmations: { party: string }[] }): boolean {
  const req = requiredParties(c.showTo);
  const done = new Set(c.confirmations.map((x) => x.party));
  return !req.every((p) => done.has(p));
}

// ── get_work_queue ─────────────────────────────────────────────────────────────

export interface WorkQueueOpts {
  nowMs: number;
}

export async function canonicalWorkQueue(mcp: McpPrisma, scope: AccessScope, opts: WorkQueueOpts) {
  return mcp.withScope(scope, async (tx) => {
    const now = new Date(opts.nowMs);
    const staleThreshold = new Date(opts.nowMs - STALE_DAYS * DAY_MS);
    const newFileGrace = new Date(opts.nowMs - NEW_FILE_GRACE_DAYS * DAY_MS);
    const in7 = new Date(opts.nowMs + 7 * DAY_MS);
    const in30 = new Date(opts.nowMs + 30 * DAY_MS);

    // Milestone definitions, once: total (non-retired) for the pace denominator, plus
    // the exchange + solicitor code groups keyed by definition id.
    const defs = await tx.milestoneDefinition.findMany({ select: { id: true, code: true } });
    const totalMilestones = defs.filter((d) => !RETIRED_ENQUIRY_CODES.has(d.code)).length || 1;
    const exchangeDefIds = new Set(defs.filter((d) => d.code === "VM19" || d.code === "PM26").map((d) => d.id));
    const vendorSolDefIds = new Set(defs.filter((d) => VENDOR_SOLICITOR_CODES.has(d.code)).map((d) => d.id));
    const purchaserSolDefIds = new Set(defs.filter((d) => PURCHASER_SOLICITOR_CODES.has(d.code)).map((d) => d.id));
    const allSolDefIds = [...vendorSolDefIds, ...purchaserSolDefIds];

    // All in-scope files (RLS-narrowed AND scope-helper-narrowed). We itemise the LIVE
    // book (active + on_hold); terminal / draft are excluded from the attention sweep.
    const all = await tx.propertyTransaction.findMany({
      where: scopeTransactionWhere(scope),
      select: {
        id: true, propertyAddress: true, status: true, createdAt: true,
        expectedExchangeDate: true, overridePredictedDate: true, lastActivityAt: true,
        chainLinkId: true, vendorSolicitorContactId: true, purchaserSolicitorContactId: true,
      },
      orderBy: { createdAt: "desc" },
    });
    const live = new Set(["active", "on_hold"]);
    const candidates = all.filter((r) => live.has(r.status));
    const truncated = candidates.length > MAX_SALES;
    const rows = candidates.slice(0, MAX_SALES);
    const ids = rows.map((r) => r.id);

    const emptyCounts = { total: 0, atRisk: 0, quiet: 0, noComms: 0, noSolicitor: 0, exchangingThisWeek: 0, exchangingThisMonth: 0, onHold: 0, enquiriesNeedingAttention: 0, openBlockingCheckpoints: 0 };
    if (ids.length === 0) {
      return { totalInScope: all.length, shown: 0, truncated: false, counts: emptyCounts, lenses: {}, prioritised: [], note: "No live files in scope." };
    }

    // Solicitor-contact ids whose email-presence gates the "unreachable" alert.
    const solicitorContactIds = [
      ...new Set(rows.flatMap((r) => [r.vendorSolicitorContactId, r.purchaserSolicitorContactId]).filter((x): x is string => !!x)),
    ];

    // Batched, bounded child reads over the page ids (never per-sale). Each IN(ids) is
    // O(page) with ids capped at MAX_SALES; the dominant scan is the `all` query above.
    const [completeCompletions, availSolSteps, pendingChases, holdRows, enquiryRows, checkpointRows, lastOutbounds, solicitorContacts] = await Promise.all([
      // state=complete, non-retired completions: feeds the risk completedCount/dates AND
      // the alert "effective last activity" (so both use the same rows). completedAt DESC
      // is required by computeWorkQueueAlerts' realCompletions[0].
      tx.milestoneCompletion.findMany({
        where: { transactionId: { in: ids }, state: "complete", milestoneDefinition: { code: { notIn: [...RETIRED_ENQUIRY_CODES] } } },
        select: { transactionId: true, milestoneDefinitionId: true, completedAt: true, eventDate: true, reconciledAtExchange: true, reconciledAtClaim: true },
        orderBy: { completedAt: "desc" },
      }),
      // Available solicitor steps → which side we'd be chasing now (no_solicitor gate).
      tx.milestoneCompletion.findMany({
        where: { transactionId: { in: ids }, state: "available", milestoneDefinitionId: { in: allSolDefIds } },
        select: { transactionId: true, milestoneDefinitionId: true },
      }),
      // Pending chase tasks (dueDate asc) → risk overdue/escalated + deposit-wait (#15).
      tx.chaseTask.findMany({
        where: { transactionId: { in: ids }, status: "pending" },
        select: { transactionId: true, dueDate: true, priority: true, reminderLog: { select: { reminderRule: { select: { targetMilestoneCode: true } } } } },
        orderBy: { dueDate: "asc" },
      }),
      // Active holds (clock frozen) → risk on_hold + the onHold signal.
      tx.transactionHoldPeriod.findMany({ where: { transactionId: { in: ids }, endedAt: null }, select: { transactionId: true, startedAt: true, endedAt: true } }),
      // Open enquiry loops → the cross-feature "needs you / stalled" signal.
      tx.enquiryTracker.findMany({
        where: { transactionId: { in: ids }, closedAt: null },
        select: { transactionId: true, openedAt: true, lastMovementAt: true, lastChasedAt: true, lastTouchAt: true, escalatedAt: true, snoozedUntil: true, closedAt: true, awaitingPackAt: true },
      }),
      // Live checkpoints → open / open-blocking counts.
      tx.checkpoint.findMany({
        where: { transactionId: { in: ids }, archivedAt: null },
        select: { transactionId: true, showTo: true, blocksExchange: true, confirmations: { select: { party: true } } },
      }),
      // Most-recent OUTBOUND client message per file → the no_comms lens.
      tx.outboundMessage.findMany({
        where: { transactionId: { in: ids }, type: "outbound" },
        select: { transactionId: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      }),
      // Solicitor contacts' email presence (minimised — presence only, never the address).
      solicitorContactIds.length
        ? tx.contact.findMany({ where: { id: { in: solicitorContactIds } }, select: { id: true, email: true } })
        : Promise.resolve([] as { id: string; email: string | null }[]),
    ]);

    // Group the batched rows by transaction.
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

    const counts = { ...emptyCounts, total: rows.length };
    const lenses: Record<string, Array<{ saleRef: string; address: string; why: string }>> = {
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
      lastClientEmailDays: number | null;
      lenses: string[];
      _severity: number;
    };

    const items: Item[] = rows.map((r) => {
      const completions = completeByTx.get(r.id) ?? [];
      const hasExchanged = completions.some((c) => exchangeDefIds.has(c.milestoneDefinitionId));

      // Canonical risk — the parity-locked engine, fed per its RiskInputTx contract.
      // activeRoundCreatedAt is null (MCP is not round-scoped — documented fidelity gap).
      const riskInputTx: RiskInputTx = {
        status: r.status,
        createdAt: r.createdAt,
        lastActivityAt: r.lastActivityAt,
        chaseTasks: chasesByTx.get(r.id) ?? [],
        completedMilestoneDates: completeDatesByTx.get(r.id) ?? [],
        completedCount: completeCountByTx.get(r.id) ?? 0,
        holdPeriods: holdByTx.get(r.id) ?? [],
        activeRoundCreatedAt: null,
        inChain: !!r.chainLinkId,
      };
      const riskInput = deriveRiskInput(riskInputTx, totalMilestones, now);
      riskInput.exchanged = hasExchanged; // calm "Exchanged" state wins (matches the app badge)
      const risk = calculateRiskScore(riskInput);

      // Work-queue alerts — byte-identical to the agent surface (extracted pure rule).
      const solicitorStage = availSolByTx.get(r.id) ?? { vendor: false, purchaser: false };
      const alerts = computeWorkQueueAlerts(
        { status: r.status, createdAt: r.createdAt, expectedExchangeDate: r.expectedExchangeDate, overridePredictedDate: r.overridePredictedDate, milestoneCompletions: completions },
        {
          now, staleThreshold, newFileGrace, exchangeDefIds, solicitorStage,
          vendorSolicitorEmail: r.vendorSolicitorContactId ? (contactHasEmail.get(r.vendorSolicitorContactId) ? "x" : null) : null,
          purchaserSolicitorEmail: r.purchaserSolicitorContactId ? (contactHasEmail.get(r.purchaserSolicitorContactId) ? "x" : null) : null,
        },
      );

      // Exchange window.
      const eff = r.overridePredictedDate ?? r.expectedExchangeDate;
      const daysToExchange = eff ? Math.round((eff.getTime() - opts.nowMs) / DAY_MS) : null;
      const isActive = r.status === "active";
      const overdueExchange = !!eff && eff < now && isActive && !hasExchanged;
      const exchangingThisWeek = !!eff && !hasExchanged && eff >= now && eff <= in7;
      const exchangingThisMonth = !!eff && !hasExchanged && eff >= now && eff <= in30;

      // Cross-feature signals.
      const enq = enquiryByTx.get(r.id);
      const enquiryNeedsAtt = enq ? enquiryNeedsAttention(enq, now) : false;
      const enquiryIsStalled = enq ? enquiryStalled(enq, now) : false;
      const cps = checkpointsByTx.get(r.id) ?? [];
      const openCheckpoints = cps.filter(checkpointOpen).length;
      const openBlockingCheckpoints = cps.filter((c) => c.blocksExchange && checkpointOpen(c)).length;
      const activeHolds = (holdByTx.get(r.id) ?? []).length;
      const lastClientEmailDays = daysAgo(lastOutboundByTx.get(r.id), opts.nowMs);

      // Lens membership.
      const my: string[] = [];
      const atRisk = risk.level === "high";
      const quiet = alerts.includes("stale");
      const noComms = lastClientEmailDays === null; // no client email EVER recorded on the file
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

      // Severity for ordering (most time-critical first).
      const severity =
        (overdueExchange ? 5 : 0) + (exchangingThisWeek ? 4 : 0) + (atRisk ? 4 : 0) +
        (noSolicitor ? 2 : 0) + (enquiryIsStalled ? 2 : 0) + (openBlockingCheckpoints > 0 ? 2 : 0) +
        (quiet ? 1 : 0) + (enquiryNeedsAtt ? 1 : 0);

      return {
        saleRef: r.id, address: r.propertyAddress, status: r.status,
        risk: { level: risk.level, score: risk.score, topFactors: risk.factors.filter((f) => f.triggered).map((f) => f.label), ...(risk.note ? { note: risk.note } : {}) },
        alerts,
        exchange: { date: eff ? eff.toISOString().slice(0, 10) : null, daysToExchange, exchangingThisWeek, exchangingThisMonth, overdue: overdueExchange },
        enquiry: { open: !!enq, needsAttention: enquiryNeedsAtt, stalled: enquiryIsStalled },
        checkpoints: { open: openCheckpoints, openBlocking: openBlockingCheckpoints },
        holds: activeHolds,
        chases: { overdue: riskInput.overdueTaskCount, escalated: riskInput.escalatedTaskCount },
        lastClientEmailDays,
        lenses: my,
        _severity: severity,
      };
    });

    // Populate the bounded lens lists (severity-ordered within each).
    const sorted = [...items].sort((a, b) => b._severity - a._severity);
    const lensWhy: Record<string, (i: Item) => string> = {
      at_risk: (i) => `risk ${i.risk.level} (${i.risk.score})${i.risk.topFactors[0] ? ` — ${i.risk.topFactors[0]}` : ""}`,
      quiet: () => `no progress for ${STALE_DAYS}+ days`,
      no_comms: () => "no client email recorded on the file",
      no_solicitor: (i) => (i.alerts.includes("missing_vendor_solicitor") && i.alerts.includes("missing_purchaser_solicitor") ? "both solicitors unreachable" : i.alerts.includes("missing_vendor_solicitor") ? "seller's solicitor unreachable" : "buyer's solicitor unreachable"),
      exchanging: (i) => (i.exchange.daysToExchange != null ? `exchange in ${i.exchange.daysToExchange}d` : "exchanging soon"),
    };
    for (const i of sorted) {
      for (const key of i.lenses) {
        const list = lenses[key];
        if (list && list.length < MAX_LENS) list.push({ saleRef: i.saleRef, address: i.address, why: lensWhy[key](i) });
      }
    }

    // Prioritised drill-down = the files in any lens / needing attention, severity-first.
    const prioritised = sorted
      .filter((i) => i._severity > 0)
      .slice(0, MAX_PRIORITISED)
      .map(({ _severity, ...rest }) => rest);

    return {
      totalInScope: all.length,
      shown: rows.length,
      truncated,
      counts,
      lenses,
      prioritised,
      note:
        `Agency-wide attention queue via the restricted tsp_mcp role (one batched, bounded read). Each file carries its canonical fall-through RISK (the same engine the app renders), the same work-queue alerts the agent surface shows, and cross-feature signals (open enquiry, open/blocking checkpoints, active holds, overdue/escalated chases, days since the last client email). ` +
        `Lenses: at_risk = risk level high; quiet = no milestone progress in ${STALE_DAYS}+ days; no_comms = no client email ever recorded on the file; no_solicitor = a live solicitor step with no reachable solicitor; exchanging = exchange date within 7 days. ` +
        `Use this to TRIAGE, then drill into a file with get_sale_details / get_sale_activity / get_enquiries / get_checkpoints / get_chain_status. These are prioritisation signals, NOT a substitute for reviewing the file. ` +
        `Not round-scoped for relisted files (a known fidelity gap vs the app board).` +
        (truncated ? ` Showing the first ${MAX_SALES} of ${candidates.length} live files — handle the prioritised set first.` : ""),
    };
  });
}

// ── get_enquiries ────────────────────────────────────────────────────────────────

const enquiryRowOut = (t: TrackerClockRow, address: string, nowMs: number) => {
  const now = new Date(nowMs);
  const quietSince = t.lastMovementAt ?? t.openedAt;
  const needsAttention = enquiryNeedsAttention(t, now);
  const stalled = enquiryStalled(t, now);
  const heldForPack = t.awaitingPackAt != null;
  // Same precedence as the app (getEnquiryTrackerView): closed → resting(snoozed) →
  // stalled → chasing. resting = held for pack OR a live rest window (promise / chase
  // leash / touch breather), via the canonical enquiryRestingUntil.
  const resting = heldForPack || !!enquiryRestingUntil(t, now);
  const status: EnquiryTrackerStatus = t.closedAt ? "closed" : resting ? "snoozed" : stalled ? "stalled" : "chasing";
  return {
    saleRef: t.transactionId,
    address,
    status,
    needsAttention,
    stalled,
    awaitingPack: heldForPack,
    quietDays: Math.max(0, Math.floor((nowMs - quietSince.getTime()) / DAY_MS)),
    nextChaseAt: enquiryNextChaseAt(t, now)?.toISOString() ?? null,
    openedAt: t.openedAt.toISOString(),
    escalated: !!t.escalatedAt,
  };
};

export async function canonicalEnquiries(mcp: McpPrisma, scope: AccessScope, opts: { saleRef?: string | null; nowMs: number; limit?: number }) {
  return mcp.withScope(scope, async (tx) => {
    if (opts.saleRef) {
      // Per-sale: confirm the sale is in scope (RLS), then its open loop + history.
      const saleRows = await tx.$queryRaw<Array<{ id: string; propertyAddress: string }>>`
        SELECT id, "propertyAddress" FROM "PropertyTransaction" WHERE id = ${opts.saleRef}`;
      const sale = saleRows[0];
      if (!sale) return null; // not-found / out of scope
      const t = await tx.enquiryTracker.findFirst({
        where: { transactionId: opts.saleRef },
        select: { id: true, transactionId: true, openedAt: true, lastMovementAt: true, lastChasedAt: true, lastTouchAt: true, escalatedAt: true, snoozedUntil: true, closedAt: true, awaitingPackAt: true, chaseCount: true, outstandingNote: true, currentlyWith: true, partialRepliesAt: true },
      });
      if (!t) {
        return { saleRef: sale.id, address: sale.propertyAddress, hasTracker: false, note: "No enquiry loop has been opened on this sale yet (the enquiries stage has not started, or none has been raised)." };
      }
      const movements = await tx.enquiryMovement.findMany({
        where: { trackerId: t.id, status: "accepted" },
        orderBy: { occurredAt: "desc" },
        take: MAX_MOVEMENTS,
        select: { note: true, kind: true, occurredAt: true, source: true, flipsCourtTo: true },
      });
      const row = enquiryRowOut(t, sale.propertyAddress, opts.nowMs);
      return {
        // saleRef + address come from `row` (spread below); same values.
        hasTracker: true,
        open: !t.closedAt,
        currentlyWith: t.currentlyWith,
        outstandingNote: t.outstandingNote ?? null,
        chaseCount: t.chaseCount,
        partial: t.partialRepliesAt != null,
        ...row,
        history: movements.map((m) => ({ at: m.occurredAt.toISOString(), kind: m.kind, note: m.note, source: m.source, flipsCourtTo: m.flipsCourtTo ?? null })),
        historyShown: movements.length,
        note: "The enquiry reply-loop for this sale. status/needsAttention/stalled/nextChaseAt are DERIVED from the same canonical tracker rules the app uses. history is newest-first, bounded. `note` fields are recorded internal staff notes.",
      };
    }

    // Agency-wide: open loops, needs-you first, bounded.
    const take = Math.min(Math.max(Math.trunc(opts.limit ?? MAX_AGENCY_ENQUIRIES) || 1, 1), MAX_AGENCY_ENQUIRIES);
    const trackers = await tx.enquiryTracker.findMany({
      where: { closedAt: null, transaction: scopeTransactionWhere(scope) },
      select: { transactionId: true, openedAt: true, lastMovementAt: true, lastChasedAt: true, lastTouchAt: true, escalatedAt: true, snoozedUntil: true, closedAt: true, awaitingPackAt: true, transaction: { select: { propertyAddress: true } } },
    });
    const now = new Date(opts.nowMs);
    const rows = trackers.map((t) => ({ ...enquiryRowOut(t, t.transaction.propertyAddress, opts.nowMs), _na: enquiryNeedsAttention(t, now), _st: enquiryStalled(t, now) }));
    // Worst-first: stalled, then needs-you, then by longest quiet.
    rows.sort((a, b) => Number(b._st) - Number(a._st) || Number(b._na) - Number(a._na) || b.quietDays - a.quietDays);
    const truncated = rows.length > take;
    const page = rows.slice(0, take).map(({ _na, _st, ...rest }) => rest);
    const needingAttention = rows.filter((r) => r._na).length;
    return {
      totalOpen: rows.length,
      needingAttention,
      stalled: rows.filter((r) => r._st).length,
      shown: page.length,
      truncated,
      enquiries: page,
      note: `Open enquiry reply-loops across your scope, worst-first (stalled, then needs-you, then longest quiet). status/needsAttention/stalled are DERIVED from the canonical tracker rules. ${needingAttention} need your move now.${truncated ? ` Showing ${take} of ${rows.length}.` : ""} Call get_enquiries with a saleRef for one loop's full history.`,
    };
  });
}

// ── get_checkpoints ──────────────────────────────────────────────────────────────

type CheckpointRow = {
  id: string;
  label: string;
  showTo: string;
  targetDate: Date | null;
  blocksExchange: boolean;
  confirmations: { party: string; confirmedByName: string; confirmedByContactId: string | null; eventDate: Date | null; createdAt: Date }[];
};

const checkpointOut = (c: CheckpointRow) => {
  const req = requiredParties(c.showTo);
  const done = new Set(c.confirmations.map((x) => x.party));
  return {
    label: c.label,
    showTo: c.showTo,
    blocksExchange: c.blocksExchange,
    targetDate: c.targetDate ? c.targetDate.toISOString().slice(0, 10) : null,
    requiredParties: req,
    isComplete: req.every((p) => done.has(p)),
    outstandingParties: req.filter((p) => !done.has(p)),
    confirmations: c.confirmations.map((x) => ({ party: x.party, by: x.confirmedByName, byKind: x.confirmedByContactId ? "client" : "team", eventDate: x.eventDate ? x.eventDate.toISOString().slice(0, 10) : null, at: x.createdAt.toISOString() })),
  };
};

export async function canonicalCheckpoints(mcp: McpPrisma, scope: AccessScope, opts: { saleRef?: string | null; limit?: number }) {
  return mcp.withScope(scope, async (tx) => {
    if (opts.saleRef) {
      const saleRows = await tx.$queryRaw<Array<{ id: string; propertyAddress: string }>>`
        SELECT id, "propertyAddress" FROM "PropertyTransaction" WHERE id = ${opts.saleRef}`;
      const sale = saleRows[0];
      if (!sale) return null;
      const cps = await tx.checkpoint.findMany({
        where: { transactionId: opts.saleRef, archivedAt: null },
        orderBy: { createdAt: "desc" },
        select: { id: true, label: true, showTo: true, targetDate: true, blocksExchange: true, confirmations: { select: { party: true, confirmedByName: true, confirmedByContactId: true, eventDate: true, createdAt: true } } },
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
    }

    // Agency-wide: OPEN (unconfirmed) checkpoints, blocking first, bounded.
    const take = Math.min(Math.max(Math.trunc(opts.limit ?? MAX_AGENCY_CHECKPOINTS) || 1, 1), MAX_AGENCY_CHECKPOINTS);
    const cps = await tx.checkpoint.findMany({
      where: { archivedAt: null, transaction: scopeTransactionWhere(scope) },
      orderBy: { createdAt: "desc" },
      select: { id: true, label: true, showTo: true, targetDate: true, blocksExchange: true, transactionId: true, confirmations: { select: { party: true, confirmedByName: true, confirmedByContactId: true, eventDate: true, createdAt: true } }, transaction: { select: { propertyAddress: true } } },
    });
    const open = cps
      .map((c) => ({ saleRef: c.transactionId, address: c.transaction.propertyAddress, ...checkpointOut(c) }))
      .filter((c) => !c.isComplete);
    open.sort((a, b) => Number(b.blocksExchange) - Number(a.blocksExchange));
    const truncated = open.length > take;
    const page = open.slice(0, take);
    return {
      totalOpen: open.length,
      blocking: open.filter((c) => c.blocksExchange).length,
      shown: page.length,
      truncated,
      checkpoints: page,
      note: `Open (unconfirmed) checkpoints across your scope, blocking ones first. A blocking checkpoint that is not complete holds the exchange gate shut on BOTH sides. ${open.filter((c) => c.blocksExchange).length} are blocking.${truncated ? ` Showing ${take} of ${open.length}.` : ""} Call get_checkpoints with a saleRef for one sale's full list.`,
    };
  });
}

// ── Registration ────────────────────────────────────────────────────────────────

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
        "The whole book's ATTENTION queue in ONE batched call: every live file's canonical fall-through risk (the same engine the app renders), the work-queue alerts the agent surface shows (overdue exchange, no progress 14+ days, solicitor unreachable), and cross-feature signals (open enquiry needing attention, open/blocking checkpoints, active holds, overdue/escalated chases, days since the last client email). Organised into attention LENSES (at_risk, quiet, no_comms, no_solicitor, exchanging) with book-level counts and a pre-prioritised drill-down list. Complementary to get_pipeline_overview (stage/exchange/chain) — this is the 'who needs me, and why, by risk' view. Signals prioritise; they do not replace reviewing a file.",
      inputSchema: {},
    },
    async (a: Record<string, unknown>) => run("get_work_queue", a ?? {}, () => canonicalWorkQueue(mcp, scope, { nowMs: Date.now() }), (d) => `${d.shown} live, ${d.counts.atRisk} at-risk, ${d.counts.noSolicitor} no-solicitor, ${d.prioritised.length} prioritised`),
  );

  server.registerTool(
    "get_enquiries",
    {
      title: "Enquiry reply-loops (per sale, or agency-wide triage)",
      description:
        "The enquiry reply-loop(s). With a saleRef: that sale's open loop plus its movement history (raised, chased, replies, court flips), with status/needsAttention/stalled/nextChaseAt derived from the canonical tracker rules. Without a saleRef: a bounded, worst-first agency-wide triage of every open loop (stalled, then needs-you, then longest quiet) with counts. 'needs you' means it's your move now; 'stalled' means it's gone dark with nobody chasing.",
      inputSchema: { saleRef: z.string().optional().describe("Omit for the agency-wide triage; pass a saleRef for one sale's loop + history"), limit: z.number().int().min(1).max(200).optional().describe("Agency-wide only: max loops (default/cap 200)") },
    },
    async (a: Record<string, unknown>) => {
      const saleRef = typeof a.saleRef === "string" && a.saleRef.trim() ? a.saleRef.trim() : null;
      const limit = typeof a.limit === "number" ? a.limit : undefined;
      return run("get_enquiries", a ?? {}, () => canonicalEnquiries(mcp, scope, { saleRef, nowMs: Date.now(), limit }), (d) => (saleRef ? `loop for ${(d as { address?: string }).address ?? saleRef}` : `${(d as { totalOpen?: number }).totalOpen ?? 0} open, ${(d as { needingAttention?: number }).needingAttention ?? 0} need attention`), saleRef ?? undefined);
    },
  );

  server.registerTool(
    "get_checkpoints",
    {
      title: "Checkpoints / things to confirm (per sale, or agency-wide open)",
      description:
        "The checkpoints ('things to confirm'). With a saleRef: that sale's checkpoints with required parties, who has confirmed (team or client) and when, whether each is complete, and whether it blocks exchange. Without a saleRef: a bounded agency-wide list of the OPEN (unconfirmed) checkpoints, blocking ones first. A blocking checkpoint that is not complete holds the exchange gate shut on BOTH sides.",
      inputSchema: { saleRef: z.string().optional().describe("Omit for the agency-wide open list; pass a saleRef for one sale's checkpoints"), limit: z.number().int().min(1).max(200).optional().describe("Agency-wide only: max checkpoints (default/cap 200)") },
    },
    async (a: Record<string, unknown>) => {
      const saleRef = typeof a.saleRef === "string" && a.saleRef.trim() ? a.saleRef.trim() : null;
      const limit = typeof a.limit === "number" ? a.limit : undefined;
      return run("get_checkpoints", a ?? {}, () => canonicalCheckpoints(mcp, scope, { saleRef, limit }), (d) => (saleRef ? `${(d as { count?: number }).count ?? 0} checkpoints` : `${(d as { totalOpen?: number }).totalOpen ?? 0} open, ${(d as { blocking?: number }).blocking ?? 0} blocking`), saleRef ?? undefined);
    },
  );
}
