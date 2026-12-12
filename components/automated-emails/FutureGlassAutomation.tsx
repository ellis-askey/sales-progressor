"use client";

import Link from "next/link";
import { useState } from "react";
import { SectionDisclosure } from "@/components/ui/SectionDisclosure";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { Donut } from "@/components/ui/Donut";
import { LegendItem } from "@/components/ui/LegendItem";
import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { PositiveEmpty, NeutralEmpty, RowSkeleton } from "@/app/dev/components/align/hub/states";
import { EmailActivityChart } from "./EmailActivityChart";
import { AutomationIssues } from "./NeedsAttentionPanel";
import { StatusDot } from "@/components/ui/StatusDot";
import { EnvelopeSimple } from "@phosphor-icons/react";
import { AUTOMATED_EMAIL_TABS, AUTOMATED_EMAIL_LABELS, automatedEmailTabHref, type AutomatedEmailTab } from "@/lib/agent/automated-email-navigation";
import type { AutomationOverview, NeedsAttention } from "@/lib/services/automated-emails-overview";
import type { AutomationCoverage } from "@/lib/services/automated-emails-coverage";
import type { UpcomingForecast } from "@/lib/services/automated-emails-upcoming";
import type { ReactNode } from "react";
import "./future-glass.css";

const londonTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="fg-surface fgae-panel"><h2>{title}</h2>{children}</section>;
}

export type AutomationRun = { label: string; startedAt: Date; finishedAt: Date | null; success: boolean | null };

export function AutomationStatus({ overview, runs }: { overview: AutomationOverview | null; runs?: AutomationRun[] | null }) {
  if (!overview) return <Panel title="Automation status"><p>Automation information is unavailable.</p></Panel>;
  const { banner, metrics } = overview;
  return <section className="fg-surface fgae-panel fgae-status">
    <div className="fgae-status-head"><h2>Automation status</h2><StatusDot strong tone={banner.automationPaused ? "warning" : "info"} label={banner.automationPaused ? "Client chasing paused" : "Client chasing enabled"} /></div>
    <dl className="fgae-metrics">
      <div><dt>Sent today</dt><dd><AnimatedNumber value={banner.sentToday} />{metrics.capped ? "+" : ""}</dd></div>
      <div><dt>Currently queued</dt><dd><AnimatedNumber value={metrics.queuedNow} /></dd></div>
      <div><dt>Active files monitored</dt><dd><AnimatedNumber value={banner.activeFiles} /></dd></div>
    </dl>
    {runs && runs.length > 0 ? <dl className="fgae-schedule" aria-label="Latest platform run records">
      {runs.map(run => <div key={run.label}><dt>{run.label}</dt><dd>
        {run.finishedAt === null ? "Started, no finish recorded" : run.success === true ? "Completed" : run.success === false ? "Failed" : "Result unavailable"}
        {" · "}{londonTime.format(new Date(run.finishedAt ?? run.startedAt))}
      </dd></div>)}
    </dl> : <p className="fgae-run-note">{runs?.length === 0 ? "No platform runs recorded." : "Run results are unavailable in this workspace."}</p>}
  </section>;
}

export function AutomationAttention({ needs }: { needs: NeedsAttention | null }) {
  if (!needs) return <Panel title="Needs your attention"><p>Delivery issues and missing contacts could not be checked.</p></Panel>;
  if (needs.total === 0) return <Panel title="Needs your attention">
    <PositiveEmpty heading="Nothing needs your attention" text="No delivery issues or missing contacts were found for this reporting period." />
  </Panel>;
  return <AutomationIssues data={needs} compact />;
}

export function ConfiguredChaseRuns({ configuredChases }: { configuredChases: { label: string; at: string }[] }) {
  const [showRuns, setShowRuns] = useState(false);
  return (
    <SectionDisclosure label="Configured chase runs" open={showRuns} onToggle={() => setShowRuns(value => !value)} contained>
      <dl className="fgae-schedule">{configuredChases.map(job => <div key={job.label}><dt>{job.label}</dt><dd>{londonTime.format(new Date(job.at))}</dd></div>)}</dl>
      <p>These are configured run times. A run can finish without sending an email.</p>
    </SectionDisclosure>
  );
}

export function AutomationSchedule({ overview, forecast, configuredChases = [] }: { overview: AutomationOverview | null; forecast: UpcomingForecast | null; configuredChases?: { label: string; at: string }[] }) {
  return <Panel title="Upcoming automation">
    <dl className="fgae-schedule">
      <div><dt>Scheduled for today, still pending</dt><dd>{overview ? <AnimatedNumber value={overview.banner.stillToGoToday} /> : "Unavailable"}</dd></div>
      <div><dt>Estimated chases over the next 14 days</dt><dd>{forecast ? <><AnimatedNumber value={forecast.predictedTotal} />{forecast.truncated || forecast.incomplete ? "+" : ""}</> : "Unavailable"}</dd></div>
    </dl>
    {configuredChases.length > 0 && <ConfiguredChaseRuns configuredChases={configuredChases} />}
    {forecast?.incomplete && <p>Some files could not be checked for this forecast.</p>}
    <p>Estimated chases depend on file progress and recipient eligibility when automation runs.
      {overview?.banner.automationPaused && " Client follow-ups are conditional on chasing resuming."}</p>
  </Panel>;
}

export function AutomationCoverageCard({ coverage, onView }: { coverage: AutomationCoverage | null; onView?: () => void }) {
  const segments = coverage ? [
    { value: coverage.covered, label: "Fully covered", color: "var(--agent-success)" },
    { value: coverage.needInfo, label: "Missing information", color: "var(--agent-warning)" },
    { value: coverage.optedOut, label: "Opted out", color: "var(--agent-indigo)" },
    { value: coverage.paused, label: "Paused", color: "var(--agent-text-muted)" },
  ] : [];
  return <Panel title="Automation coverage">
    {!coverage ? <p>Coverage information is unavailable.</p> : coverage.total === 0
      ? <NeutralEmpty heading="No active files" text="" icon={<EnvelopeSimple size={18} />} />
      : <div className="fgae-coverage">
        {segments.reduce((sum, item) => sum + item.value, 0) === coverage.total &&
          <div aria-hidden="true"><Donut segments={segments} size={122} thickness={12} center={<div><strong>{coverage.total}</strong><small>Active files</small></div>} /></div>}
        <div>{segments.map(item => <LegendItem key={item.label} {...item} />)}</div>
      </div>}
    {onView && <button type="button" className="hw-quiet fgae-action" data-t="coral" onClick={onView}>View coverage details</button>}
  </Panel>;
}

export function AutomationActivity({ overview, onPeriod }: { overview: AutomationOverview | null; onPeriod: (period: string) => void }) {
  return <Panel title="Email activity">
    {!overview ? <p>Reporting data is unavailable.</p> : <>
      <div className="fgae-period"><GlassTabs futureGlass size="sm" aria-label="Reporting period" value={String(overview.periodDays)}
        options={[7, 30, 90].map(days => ({ value: String(days), label: `Last ${days} days` }))} onValueChange={onPeriod} /></div>
      <dl className="fgae-metrics">
        <div><dt>Emails sent</dt><dd><AnimatedNumber value={overview.metrics.emailsSent} />{overview.metrics.capped ? "+" : ""}</dd></div>
        <div><dt>Files contacted</dt><dd><AnimatedNumber value={overview.metrics.filesContacted} />{overview.metrics.capped ? "+" : ""}</dd></div>
      </dl>
      {overview.metrics.emailsSent > 0 ? <EmailActivityChart data={overview.perDay} /> : <p>No automated emails were recorded as sent in this period.</p>}
    </>}
  </Panel>;
}

export function AutomationLoading() {
  return <div className="fgae-workspace fg-workspace-content" aria-busy="true" aria-label="Loading automated emails">
    <Panel title="Automation status"><RowSkeleton rows={2} /></Panel>
    <Panel title="Upcoming automation"><RowSkeleton rows={4} /></Panel>
  </div>;
}

const destinationTitles: Record<AutomatedEmailTab, string> = {
  sale: "Property automation", outbox: "Email schedule", history: "Email history",
  problems: "Email problems", insights: "Automation insights",
};

export function AutomationDestinationTabs({ tab, showBySale, onTab }: {
  tab: AutomatedEmailTab; showBySale: boolean; onTab: (tab: AutomatedEmailTab) => void;
}) {
  return <GlassTabs futureGlass size="sm" aria-label="Automated email destinations" value={tab} onValueChange={onTab}
    options={AUTOMATED_EMAIL_TABS.filter(value => showBySale || value !== "sale").map(value => ({ value, label: AUTOMATED_EMAIL_LABELS[value] }))} />;
}

export function FutureGlassAutomation({ overview, needs, coverage, forecast, runs, configuredChases, feed, tab, showTemplates, showBySale }: {
  overview: AutomationOverview | null;
  needs: NeedsAttention | null;
  coverage: AutomationCoverage | null;
  forecast: UpcomingForecast | null;
  runs?: AutomationRun[] | null;
  configuredChases?: { label: string; at: string }[];
  feed: ReactNode;
  tab: AutomatedEmailTab;
  showTemplates: boolean;
  showBySale: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  function goPeriod(period: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("period", period);
    router.push("/agent/automated-emails?" + params, { scroll: false });
  }
  return <div className="fgae-workspace fg-workspace-content" data-destination={tab}>
    <div className="fgae-page-head">
      <h1>{destinationTitles[tab]}</h1>
      {showTemplates && <Link className="hw-quiet" data-t="coral" href="/agent/account/email-templates">Email templates</Link>}
    </div>
    <div className="fgae-destinations"><AutomationDestinationTabs tab={tab} showBySale={showBySale} onTab={value => router.push(automatedEmailTabHref(value))} /></div>
    {tab === "outbox" && <div className="fgae-overview">
      <AutomationStatus overview={overview} runs={runs} />
      <AutomationSchedule overview={overview} forecast={forecast} configuredChases={configuredChases} />
    </div>}
    {tab === "sale" && <AutomationAttention needs={needs} />}
    {tab === "insights" && <div className="fgae-overview" data-insights>
      <AutomationActivity overview={overview} onPeriod={goPeriod} />
      <AutomationCoverageCard coverage={coverage} />
    </div>}
    {feed}
  </div>;
}
