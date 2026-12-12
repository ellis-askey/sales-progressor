"use client";

import { AutomationExportAction, AutomationInsightPanel } from "@/app/agent/automated-emails/AutomatedEmailsListView";
import { FilesView } from "@/components/automated-emails/FilesView";
import { EmailHealthView } from "@/components/automated-emails/EmailHealthView";
import { ChasePerformanceView } from "@/components/automated-emails/ChasePerformanceView";
import { RowSkeleton } from "@/app/dev/components/align/hub/states";
import { MultiSelectDropdown } from "@/components/ui/MultiSelectDropdown";
import { useEffect, useState } from "react";
import { AutomationActivity, AutomationAttention, AutomationCoverageCard, AutomationLoading, AutomationSchedule, AutomationStatus, type AutomationRun } from "@/components/automated-emails/FutureGlassAutomation";
import { AutomationIssues } from "@/components/automated-emails/NeedsAttentionPanel";
import { FutureGlassSales } from "@/components/automated-emails/FutureGlassSales";
import { AutomationEmailSchedule, ScheduledEmailRow, EmailDateCollection } from "@/components/automated-emails/OutboxView";
import { EmailDetailDrawer, type PreviewData } from "@/components/automated-emails/EmailDetailDrawer";
import { applyAgreedTokens } from "../standards";
import { ErrorState } from "@/app/dev/components/align/hub/states";
import type { EmailRow } from "@/lib/services/automated-emails-list";
import type { AutomationOverview, NeedsAttention } from "@/lib/services/automated-emails-overview";
import type { UpcomingForecast } from "@/lib/services/automated-emails-upcoming";

const sampleDate = new Date("2026-12-09T11:00:00Z");
const nextDate = new Date("2026-12-10T10:00:00Z");
const overview: AutomationOverview = {
  periodDays: 30,
  metrics: { emailsSent: 12, emailsSentDeltaPct: null, deliveryRatePct: null, queuedNow: 2, filesContacted: 6, chasesSent: 8, notificationsSent: 4, capped: false },
  banner: { activeFiles: 12, automationPaused: false, nextSendAt: sampleDate, sentToday: 3, stillToGoToday: 2 },
  perDay: [{ key: "2026-12-09", label: "9 Dec", chase: 8, notification: 4 }],
};
const needs: NeedsAttention = {
  total: 1, affectedFiles: 1, truncated: false,
  byStatus: { missing: 1, bounced: 0, blocked: 0, deferred: 0, errored: 0, failed: 0 },
  items: [{ emailId: "example-missing", source: "queue", status: "missing", transactionId: "example-property",
    transactionAddress: "4 Meadow Lane, York", recipientName: "Alex Example", recipientRole: "vendor",
    recipientEmail: "", recipientImage: null, reason: null, deferredCount: 0, action: "update_contact", count: 1 }],
};
const forecast: UpcomingForecast = { predicted: [], predictedTotal: 1, dueTodayCount: 0, exhausted: [], truncated: false };
const queued: EmailRow = {
  id: "example-queued", source: "queue", emailType: "CLIENT_CHASE", category: "chase", transactionId: "example-property",
  transactionAddress: "4 Meadow Lane, York, YO1 1AA", recipientName: "Alex Example", recipientRole: "vendor",
  subject: "Confirm your solicitor details", status: "pending", deliveryStatus: "pending", scheduledFor: sampleDate,
  sentAt: null, errorAt: null, errorMessage: null, chaseNumber: 2, chaseMax: 3,
};
const sent: EmailRow = { ...queued, id: "example-sent", subject: "Progress on your sale", status: "sent", deliveryStatus: "sent", sentAt: sampleDate };
const estimated: EmailRow = { ...queued, id: "example-estimated", subject: "Confirm the draft contract pack", status: "upcoming", scheduledFor: nextDate, chaseNumber: 3 };

const overdue: EmailRow = { ...queued, id: "example-overdue", subject: "Share your conveyancer details",
  transactionId: "example-past", transactionAddress: "18 North Street, Leeds, LS1 1AA",
  recipientName: "Morgan Example", recipientRole: "purchaser", scheduledFor: new Date("2026-09-08T15:45:00Z") };
const bounced: EmailRow = { ...sent, id: "example-bounced", deliveryStatus: "bounced", errorMessage: "Recipient mailbox rejected the address." };
const undated: EmailRow = { ...queued, id: "example-undated", scheduledFor: null };
const configuredChases = [{ label: "Client chase", at: nextDate.toISOString() }, { label: "Solicitor chase", at: new Date("2026-12-10T14:00:00Z").toISOString() }];
const exampleSnapshot = new Date("2026-12-09T10:00:00Z");
const cockpit = {
  needsYou: [], paused: [], allSet: [], chasingRunLabel: null,
  chasing: [{ txId: estimated.transactionId, address: estimated.transactionAddress, photoUrl: null,
    recipientName: estimated.recipientName, recipientRole: estimated.recipientRole,
    preview: { kind: "client" as const, contactId: "example-contact", milestoneCode: "example-step" },
    milestone: estimated.subject, nextLabel: "10 Dec", onDefaultRun: false, chaseNumber: 2, chaseMax: 3 }],
};

export const automationCompositionEntries = [
  ["auto-email-filter", "Email checklist filter"],
  ["auto-email-status", "Automation status"],
  ["auto-email-attention", "Needs your attention"],
  ["auto-email-schedule-summary", "Upcoming automation"],
  ["auto-email-coverage", "Automation coverage"],
  ["auto-email-activity", "Email activity"],
  ["auto-email-schedule", "Date-led email schedule"],
  ["auto-email-sales", "Property automation"],
  ["auto-email-history", "Recorded email collection"],
  ["auto-email-problems", "Full automation issues collection"],
  ["auto-email-row", "Individual scheduled email"],
  ["auto-email-drawer", "Email inspection drawer"],
  ["auto-email-loading", "Workspace loading"],
  ["auto-email-sent-today", "Sent today"],
  ["auto-email-dispatches", "Scheduled dispatches"],
  ["auto-email-estimates", "Chase estimates"],
  ["auto-email-past", "Past scheduled time"],
  ["auto-email-undated", "Pending with no scheduled time"],
  ["auto-email-delivery-problems", "Email delivery problems"],
  ["auto-email-files", "Files"],
  ["auto-email-performance", "Chase performance"],
  ["auto-email-health", "Email health"],
] as const;

type Kind = (typeof automationCompositionEntries)[number][0];
export type AutomationScenario = "Completed" | "Before run" | "Started" | "Failed" | "Paused" | "Empty" | "Unavailable" | "Loading" | "Partial" | "Filtered" | "Many" | "Delivered" | "Deferred" | "Bounced" | "Blocked" | "Errored" | "Undated";

export function AutomationCompositionSpecimen(props: { kind: Kind; scenario?: AutomationScenario }) {
  return <div className="fg-workspace-content fgae-workspace" onClickCapture={event => {
    const href = (event.target as Element).closest("a")?.getAttribute("href");
    if (href?.startsWith("/agent/")) event.preventDefault();
  }}><AutomationComposition {...props} /></div>;
}

function AutomationComposition({ kind, scenario = "Completed" }: { kind: Kind; scenario?: AutomationScenario }) {
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [row, setRow] = useState<EmailRow | null>(null);
  const [period, setPeriod] = useState("30");
  const unavailable = scenario === "Unavailable";
  const empty = scenario === "Empty";
  const data = unavailable ? null : {
    ...overview,
    periodDays: Number(period),
    metrics: empty ? { ...overview.metrics, queuedNow: 0, emailsSent: 0, filesContacted: 0, chasesSent: 0, notificationsSent: 0 } : overview.metrics,
    perDay: empty ? [] : overview.perDay,
    banner: empty ? { ...overview.banner, activeFiles: 0, nextSendAt: null, sentToday: 0, stillToGoToday: 0 } :
      { ...overview.banner, automationPaused: scenario === "Paused" },
  };
  const runs: AutomationRun[] = scenario === "Before run" || empty ? [] : [{
    label: "Client chase", startedAt: sampleDate, finishedAt: scenario === "Started" ? null : sampleDate, success: scenario === "Started" ? null : scenario !== "Failed",
  }];
  const preview: PreviewData | null = row && {
    ...row, text: "Hello Alex, please confirm your solicitor details.", html: "<h1>Example Estate Agency</h1><p>Hello Alex, please confirm your solicitor details.</p>",
    scheduledFor: row.scheduledFor ?? sampleDate, recipientEmail: "alex@example.invalid", editedAt: null, editedByName: null,
    canEdit: false, contextLabel: null, chaseNumber: row.chaseNumber ?? null, canOpenInNewWindow: false,
  };
  const drawer = <EmailDetailDrawer row={row} onClose={() => setRow(null)} seedPreview={preview} glass workspacePreview />;
  if (scenario === "Loading") return <section className="fg-surface fgae-panel" aria-label="Loading example" aria-busy="true"><RowSkeleton rows={3} /></section>;
  const rowsFor = (item: EmailRow) => empty ? [] : scenario === "Many"
    ? Array.from({ length: 12 }, (_, index) => ({ ...item, id: item.id + "-" + index }))
    : [{ ...item, ...(scenario === "Delivered" ? { deliveryStatus: "delivered" as const } :
       scenario === "Deferred" ? { deliveryStatus: "deferred" as const } : scenario === "Bounced" ? { deliveryStatus: "bounced" as const } :
       scenario === "Blocked" ? { deliveryStatus: "blocked" as const } : scenario === "Errored" ? { deliveryStatus: "errored" as const } : {}) }];
  const collection = (heading: string, item: EmailRow, emptyMessage: string, options: { pastDue?: boolean; conditional?: boolean; newestFirst?: boolean } = {}) =>
    unavailable ? <AutomationInsightPanel title={heading} futureGlass><ErrorState /></AutomationInsightPanel>
      : <><EmailDateCollection heading={heading} rows={scenario === "Filtered" ? [] : rowsFor(item)}
          empty={emptyMessage} onOpen={setRow} selected={row} {...options} />{drawer}</>;
  switch (kind) {
    case "auto-email-filter": return <MultiSelectDropdown futureGlass placeholder="All types" ariaLabel="Email type" value={selectedTypes}
      options={[{ value: "chase", label: "Chase" }, { value: "notification", label: "Notification" }]} onChange={setSelectedTypes} />;
    case "auto-email-status": return <AutomationStatus overview={data} runs={runs} />;
    case "auto-email-attention": return <AutomationAttention needs={unavailable ? null : empty ? { ...needs, total: 0, affectedFiles: 0, items: [] } : needs} />;
    case "auto-email-schedule-summary": return <AutomationSchedule overview={data} forecast={unavailable ? null : empty ? { ...forecast, predictedTotal: 0 } : scenario === "Partial" ? { ...forecast, incomplete: true } : forecast} configuredChases={unavailable || empty ? [] : configuredChases} />;
    case "auto-email-coverage": return <AutomationCoverageCard coverage={unavailable ? null : empty ? { total: 0, covered: 0, needInfo: 0, optedOut: 0, paused: 0 } :
      { total: 12, covered: 8, needInfo: 2, optedOut: 1, paused: 1 }} />;
    case "auto-email-activity": return <AutomationActivity overview={data} onPeriod={setPeriod} />;
    case "auto-email-schedule": return <><AutomationEmailSchedule sentToday={empty ? [] : [sent]} queued={empty ? [] : [queued, overdue]} snapshotAt={exampleSnapshot}
      clientChasingPaused={scenario === "Paused"}
      estimated={unavailable || empty ? [] : [estimated]} forecastAvailable={!unavailable} onOpen={setRow} />{drawer}</>;
    case "auto-email-sales": return unavailable ? <ErrorState /> : <><FutureGlassSales cockpit={empty ? { ...cockpit, chasing: [] } : cockpit} estimates={empty ? [] : [estimated]} paused={scenario === "Paused"} selected={row} onOpen={setRow} />{drawer}</>;
    case "auto-email-history": return collection("Sent emails", sent, "No sent emails match this view", { newestFirst: true });
    case "auto-email-problems": return <AutomationIssues data={unavailable ? null : empty ? { ...needs, total: 0, affectedFiles: 0, items: [] } : needs} />;
    case "auto-email-row": {
      const item = scenario === "Paused" ? estimated : scenario === "Undated" ? undated : scenario === "Before run" ? overdue : scenario === "Completed" ? queued : sent;
      return <><ScheduledEmailRow row={rowsFor(item)[0] ?? item} onOpen={setRow} conditional={scenario === "Paused"}
        pastDue={scenario === "Before run"} selected={!!row} />{drawer}</>;
    }
    case "auto-email-sent-today": return collection("Sent today", sent, "No sent emails listed for today", { newestFirst: true });
    case "auto-email-dispatches": return collection("Scheduled dispatches", queued, "No upcoming dispatches in this view");
    case "auto-email-estimates": return <><AutomationEmailSchedule sentToday={[]} queued={[]} estimated={empty || unavailable || scenario === "Filtered" ? [] : rowsFor(estimated)}
      previewPart="estimates" forecastAvailable={!unavailable} incomplete={scenario === "Partial"} filtersActive={scenario === "Filtered"}
      snapshotAt={exampleSnapshot} clientChasingPaused={scenario === "Paused"} onOpen={setRow} selected={row} />{drawer}</>;
    case "auto-email-past": return collection("Past scheduled time", overdue, "No past-dated pending emails", { pastDue: true, newestFirst: true });
    case "auto-email-undated": return collection("Pending with no scheduled time", undated, "No undated pending emails");
    case "auto-email-delivery-problems": return collection("Email delivery problems", bounced, "No problem emails match this view", { newestFirst: true });
    case "auto-email-files": return <AutomationInsightPanel title="Files" futureGlass>{unavailable ? <ErrorState /> : <FilesView futureGlass snapshotAt={exampleSnapshot}
      rows={empty ? [] : [
        { txId: "example-property", address: queued.transactionAddress, status: "covered", pauseReason: null, pendingCount: 2, nextSendAt: nextDate, issuesCount: 0 },
        { txId: "example-past", address: overdue.transactionAddress, status: scenario === "Paused" ? "paused" : "needInfo", pauseReason: scenario === "Paused" ? "file" : null, pendingCount: 0, nextSendAt: null, issuesCount: 1 },
      ]} />}</AutomationInsightPanel>;
    case "auto-email-performance": return <AutomationInsightPanel title="Chase performance" futureGlass>{unavailable ? <ErrorState /> :
      <ChasePerformanceView futureGlass data={{ periodDays: 30, totalChased: empty ? 0 : 10, engaged: empty ? 0 : 6, stillChasing: empty ? 0 : 3,
        resolved: empty ? 0 : 5, escalated: empty ? 0 : 1, closedOther: empty ? 0 : 1, responseRatePct: empty ? null : 60,
        resolutionRatePct: empty ? null : 50, avgChasesToResolve: empty ? null : 2, chasesSentPeriod: empty ? 0 : 12 }} />}</AutomationInsightPanel>;
    case "auto-email-health": return <AutomationInsightPanel title="Email health" futureGlass>{unavailable ? <ErrorState /> :
      <EmailHealthView futureGlass data={{ periodDays: 30, totalSent: empty ? 0 : 10, delivered: empty ? 0 : 7, deferred: empty ? 0 : 1,
        bounced: empty ? 0 : 1, blocked: 0, unknown: empty ? 0 : 1, deliveryRatePct: empty ? null : 70, bounceRatePct: empty ? null : 10 }} />}</AutomationInsightPanel>;
    case "auto-email-drawer": return <><button type="button" className="hw-quiet" data-t="coral" onClick={() => setRow(sent)}>Inspect recorded email</button>{drawer}</>;
    case "auto-email-loading": return unavailable ? <ErrorState /> : <AutomationLoading />;
  }
}

export function AutomationReview() {
  const [scenario, setScenario] = useState<AutomationScenario>("Completed");
  const [dark, setDark] = useState(false);
  const theme = dark ? "dark" : "sunset";
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-theme");
    root.setAttribute("data-theme", theme);
    return () => {
      if (previous === null) root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", previous);
    };
  }, [theme]);
  return <div className="agent-shell-root fgsh-root fgae-workspace fg-workspace-content" data-theme={theme} data-appearance="futureglass"
    style={{ ...applyAgreedTokens(theme), minHeight: "100vh", padding: 20, color: "var(--agent-text-primary)", background: "var(--agent-bg, var(--agent-surface-elevated))" }}>
    <div className="flex flex-wrap gap-3">
      <label>Synthetic scenario <select className="agent-input" value={scenario} onChange={event => setScenario(event.target.value as AutomationScenario)}>
        {["Completed", "Before run", "Started", "Failed", "Paused", "Empty", "Unavailable"].map(item => <option key={item}>{item}</option>)}
      </select></label>
      <button type="button" className="hw-quiet" aria-pressed={dark} onClick={() => setDark(value => !value)}>Dark theme</button>
    </div>
    <AutomationCompositionSpecimen kind="auto-email-status" scenario={scenario} />
    <div className="fgae-layout"><div className="fgae-main">
      <AutomationCompositionSpecimen kind="auto-email-schedule-summary" scenario={scenario} />
      <AutomationCompositionSpecimen kind="auto-email-schedule" scenario={scenario} />
    </div><div className="fgae-sidebar">
      <AutomationCompositionSpecimen kind="auto-email-attention" scenario={scenario} />
      <AutomationCompositionSpecimen kind="auto-email-coverage" scenario={scenario} />
      <AutomationCompositionSpecimen kind="auto-email-activity" scenario={scenario} />
    </div></div>
  </div>;
}

export function AutomationExportSpecimen() {
  const fixtureCsv = "Subject,Status\nExample property update,Sent\n";
  return <AutomationExportAction futureGlass href={`data:text/csv;charset=utf-8,${encodeURIComponent(fixtureCsv)}`} />;
}
