"use client";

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
  sentAt: null, errorAt: null, errorMessage: null, chaseNumber: 2,
};
const sent: EmailRow = { ...queued, id: "example-sent", subject: "Progress on your sale", status: "sent", deliveryStatus: "sent", sentAt: sampleDate };
const estimated: EmailRow = { ...queued, id: "example-estimated", subject: "Confirm the draft contract pack", status: "upcoming", scheduledFor: nextDate, chaseNumber: 3 };

const overdue: EmailRow = { ...queued, id: "example-overdue", subject: "Share your conveyancer details",
  transactionId: "example-past", transactionAddress: "18 North Street, Leeds, LS1 1AA",
  recipientName: "Morgan Example", recipientRole: "purchaser", scheduledFor: new Date("2026-09-08T15:45:00Z") };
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
] as const;

type Kind = (typeof automationCompositionEntries)[number][0];
type Scenario = "Completed" | "Before run" | "Started" | "Failed" | "Paused" | "Empty" | "Unavailable";

export function AutomationCompositionSpecimen(props: { kind: Kind; scenario?: Scenario }) {
  return <div className="fg-workspace-content"><AutomationComposition {...props} /></div>;
}

function AutomationComposition({ kind, scenario = "Completed" }: { kind: Kind; scenario?: Scenario }) {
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
  switch (kind) {
    case "auto-email-filter": return <MultiSelectDropdown futureGlass placeholder="All types" ariaLabel="Email type" value={selectedTypes}
      options={[{ value: "chase", label: "Chase" }, { value: "notification", label: "Notification" }]} onChange={setSelectedTypes} />;
    case "auto-email-status": return <AutomationStatus overview={data} runs={runs} />;
    case "auto-email-attention": return <AutomationAttention needs={unavailable ? null : empty ? { ...needs, total: 0, affectedFiles: 0, items: [] } : needs} />;
    case "auto-email-schedule-summary": return <AutomationSchedule overview={data} forecast={unavailable ? null : empty ? { ...forecast, predictedTotal: 0 } : forecast} />;
    case "auto-email-coverage": return <AutomationCoverageCard coverage={unavailable ? null : empty ? { total: 0, covered: 0, needInfo: 0, optedOut: 0, paused: 0 } :
      { total: 12, covered: 8, needInfo: 2, optedOut: 1, paused: 1 }} />;
    case "auto-email-activity": return <AutomationActivity overview={data} onPeriod={setPeriod} />;
    case "auto-email-schedule": return <><AutomationEmailSchedule sentToday={empty ? [] : [sent]} queued={empty ? [] : [queued, overdue]} snapshotAt={exampleSnapshot}
      clientChasingPaused={scenario === "Paused"}
      estimated={unavailable || empty ? [] : [estimated]} forecastAvailable={!unavailable} onOpen={setRow} />{drawer}</>;
    case "auto-email-sales": return <><FutureGlassSales cockpit={cockpit} estimates={[estimated]} paused={scenario === "Paused"} selected={row} onOpen={setRow} />{drawer}</>;
    case "auto-email-history": return <><EmailDateCollection rows={empty ? [] : [sent]} heading="Sent emails" empty="No recorded emails" newestFirst onOpen={setRow} />{drawer}</>;
    case "auto-email-problems": return <AutomationIssues data={unavailable ? null : empty ? { ...needs, total: 0, affectedFiles: 0, items: [] } : needs} />;
    case "auto-email-row": return <><ScheduledEmailRow row={queued} onOpen={setRow} />{drawer}</>;
    case "auto-email-drawer": return <><button type="button" className="hw-quiet" data-t="coral" onClick={() => setRow(sent)}>Inspect recorded email</button>{drawer}</>;
    case "auto-email-loading": return unavailable ? <ErrorState /> : <AutomationLoading />;
  }
}

export function AutomationReview() {
  const [scenario, setScenario] = useState<Scenario>("Completed");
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
      <label>Synthetic scenario <select className="agent-input" value={scenario} onChange={event => setScenario(event.target.value as Scenario)}>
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
