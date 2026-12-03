// Client-safe work-queue alert types + display config. Split out of
// lib/services/work-queue so CLIENT components (e.g. components/reminders/
// FileAlertsStrip) can import ALERT_CONFIG + the item/alert types WITHOUT pulling
// the whole work-queue server module into the browser bundle. work-queue statically
// imports access-scope -> agent-session and prisma query builders, whose graph
// reaches node-only modules (net/tls/dns/fs via the email + glossary chains). A
// value import of ALERT_CONFIG from work-queue dragged all of that into the client
// and broke the Turbopack build. This module imports only a Prisma TYPE (erased).
import type { TransactionStatus } from "@prisma/client";

export type AlertType =
  | "missing_vendor_solicitor"
  | "missing_purchaser_solicitor"
  | "overdue_exchange"
  | "stale";

export type WorkQueueItem = {
  id: string;
  propertyAddress: string;
  status: TransactionStatus;
  expectedExchangeDate: Date | null;
  alerts: AlertType[];
  vendors: string[];
  purchasers: string[];
  lastActivityAt: Date | null;
  agentUser: { id: string; name: string } | null;
  createdAt: Date;
};

export const ALERT_CONFIG: Record<AlertType, { label: string; color: string; bg: string; border: string }> = {
  overdue_exchange:          { label: "Exchange date overdue",       color: "var(--agent-danger)",  bg: "var(--agent-danger-bg)",  border: "var(--agent-danger-border)"  },
  missing_vendor_solicitor:  { label: "Seller's solicitor unreachable",    color: "var(--agent-warning)", bg: "var(--agent-warning-bg)", border: "var(--agent-warning-border)" },
  missing_purchaser_solicitor: { label: "Buyer's solicitor unreachable", color: "var(--agent-warning)", bg: "var(--agent-warning-bg)", border: "var(--agent-warning-border)" },
  stale:                     { label: "No progress for 14+ days",     color: "var(--agent-info)",    bg: "var(--agent-info-bg)",    border: "var(--agent-info-border)"    },
};

// ── Pure alert derivation (shared by the app work queue AND the MCP read tool) ──
//
// The exact per-file alert rules the agent work queue renders, extracted verbatim
// from lib/services/work-queue.ts so a second caller (the MCP get_work_queue tool,
// which reads through the restricted tsp_mcp role) produces byte-identical alerts
// without re-implementing the logic. It is PURE: all I/O (the milestone/solicitor
// scans) happens in the caller, which passes the already-fetched primitives in.
//
// The caller MUST pass `milestoneCompletions` filtered to state === "complete" and
// ordered completedAt DESC (as both callers do) — `realCompletions[0]` relies on
// that order for the stale "effective last activity" calculation.
export type WorkQueueAlertTx = {
  status: TransactionStatus;
  createdAt: Date;
  expectedExchangeDate: Date | null;
  overridePredictedDate: Date | null;
  milestoneCompletions: {
    milestoneDefinitionId: string;
    completedAt: Date | null;
    eventDate: Date | null;
    reconciledAtExchange: boolean;
    reconciledAtClaim: boolean;
  }[];
};

export type WorkQueueAlertCtx = {
  now: Date;
  staleThreshold: Date; // now - 14 days
  newFileGrace: Date; // now - 3 days
  exchangeDefIds: Set<string>; // the VM19 / PM26 definition ids
  solicitorStage: { vendor: boolean; purchaser: boolean }; // which side has a solicitor step LIVE
  vendorSolicitorEmail: string | null | undefined; // null/undefined => unreachable
  purchaserSolicitorEmail: string | null | undefined;
};

export function computeWorkQueueAlerts(tx: WorkQueueAlertTx, ctx: WorkQueueAlertCtx): AlertType[] {
  const { now, staleThreshold, newFileGrace, exchangeDefIds, solicitorStage } = ctx;
  const alerts: AlertType[] = [];

  const hasExchanged = tx.milestoneCompletions.some((c) => exchangeDefIds.has(c.milestoneDefinitionId));

  if (!hasExchanged) {
    // Overdue exchange date — prefer manually-overridden date if set
    const exchangeDateToCheck = tx.overridePredictedDate ?? tx.expectedExchangeDate;
    if (exchangeDateToCheck && new Date(exchangeDateToCheck) < now) {
      alerts.push("overdue_exchange");
    }

    // Stale progress — active files only, older than grace period, no effective activity in 14 days.
    if (tx.status === "active" && new Date(tx.createdAt) < newFileGrace) {
      const realCompletions = tx.milestoneCompletions.filter(
        (c) => !c.reconciledAtExchange && !c.reconciledAtClaim,
      );
      const latestRealCompletedAt = realCompletions[0]?.completedAt ?? null;

      const backdatedEventDates = tx.milestoneCompletions
        .filter((c) => c.reconciledAtClaim && c.eventDate)
        .map((c) => c.eventDate as Date)
        .sort((a, b) => b.getTime() - a.getTime());
      const latestBackdatedEventDate = backdatedEventDates[0] ?? null;

      const candidates: Date[] = [];
      if (latestRealCompletedAt) candidates.push(new Date(latestRealCompletedAt));
      if (latestBackdatedEventDate) candidates.push(new Date(latestBackdatedEventDate));
      candidates.push(new Date(tx.createdAt));

      const effectiveLastActivity = new Date(Math.max(...candidates.map((d) => d.getTime())));
      if (effectiveLastActivity < staleThreshold) {
        alerts.push("stale");
      }
    }
  }

  // Solicitor unreachable: fire ONLY once that side has a solicitor step live
  // (available) AND we still can't reach a solicitor there (no contact email).
  if (solicitorStage.vendor && !ctx.vendorSolicitorEmail) alerts.push("missing_vendor_solicitor");
  if (solicitorStage.purchaser && !ctx.purchaserSolicitorEmail) alerts.push("missing_purchaser_solicitor");

  return alerts;
}
