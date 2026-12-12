"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CountBadge } from "@/components/ui/CountBadge";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Button } from "@/components/arc/button/button";
import type { SolicitorExchangeStat } from "@/lib/services/analytics";
import { MonthlyMixChart, VolumeBarChart, type VolumeEntry } from "./AnalyticsCharts";
import type { FilesAtRiskData, MonthlyActivityBucket } from "@/lib/services/analytics";
import "./future-glass-analytics.css";

export type AnalyticsMetric = { label: string; value: number | null; detail?: string; format?: (value: number) => string };

export function AnalyticsPanel({ title, context, children }: { title: string; context?: string; children: ReactNode }) {
  const id = useId();
  return <section className="fg-surface fg-analytics-panel" aria-labelledby={id}>
    <header><h2 id={id}>{title}</h2>{context && <p>{context}</p>}</header>
    {children}
  </section>;
}

export function AnalyticsMetrics({ items }: { items: AnalyticsMetric[] }) {
  return <dl className="fg-analytics-metrics">
    {items.map(({ label, value, detail, format }) => <div key={label}>
      <dt>{label}</dt>
      <dd>{value == null ? <span>Unavailable</span> : <AnimatedNumber value={value} format={format} />}</dd>
      {detail && <dd className="fg-analytics-detail">{detail}</dd>}
    </div>)}
  </dl>;
}

export function AnalyticsComparison({ items, unit }: { items: { label: string; value: number }[]; unit?: string }) {
  const maximum = Math.max(0, ...items.map(item => item.value));
  return <ol className="fg-analytics-bars">
    {items.map(({ label, value }) => <li key={label}>
      <span>{label}</span><strong>{value}{unit ? ` ${unit}` : ""}</strong>
      <div className="fg-analytics-track" aria-hidden="true">
        <div style={{ width: `${maximum ? (value / maximum) * 100 : 0}%` }} />
      </div>
    </li>)}
  </ol>;
}

function AnalyticsUnavailable({ onRetry }: { onRetry?: () => void }) {
  const router = useRouter();
  return <div className="space-y-2">
    <p>This information could not be loaded.</p>
    <Button type="button" size="sm" variant="ghost" onClick={onRetry ?? (() => router.refresh())}>Retry</Button>
  </div>;
}

export function AnalyticsSolicitors({ firms, onRetry }: { firms: SolicitorExchangeStat[] | null; onRetry?: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const list = useId();
  return <AnalyticsPanel title="Solicitor performance" context="Average time from instruction to exchange. Transaction circumstances also affect these figures.">
    {firms == null ? <AnalyticsUnavailable onRetry={onRetry} /> : !firms.length ? <EmptyState title="No solicitor results yet" description="Firms appear here once there are exchanges to compare." /> : <>
      <ul id={list} className="fg-analytics-firms">
        {firms.slice(0, expanded ? firms.length : 5).map(firm => <li key={firm.firmId}>
          <div><strong>{firm.firmName}</strong><p>{firm.exchangeCount} {firm.exchangeCount === 1 ? "exchange" : "exchanges"}</p></div>
          <strong>{firm.avgDaysToExchange} days</strong>
        </li>)}
      </ul>
      {firms.length > 5 && <Button type="button" size="sm" variant="ghost" aria-expanded={expanded} aria-controls={list}
        onClick={() => setExpanded(value => !value)}>{expanded ? "Show fewer firms" : `Show all ${firms.length} firms`}</Button>}
    </>}
  </AnalyticsPanel>;
}

export function AnalyticsActivity({ volume, history, volumeTitle }: {
  volume: VolumeEntry[];
  history: MonthlyActivityBucket[];
  volumeTitle: string;
}) {
  return <div className="fg-analytics-grid">
    <AnalyticsPanel title={volumeTitle} context="Sales counted by submission date. The latest bucket may still be in progress.">
      <VolumeBarChart data={volume} futureGlass />
      <details className="mt-3"><summary>View figures</summary>
        <ul>{volume.map(item => <li key={item.label}>{item.label}: {item.count} submitted</li>)}</ul>
      </details>
    </AnalyticsPanel>
    <AnalyticsPanel title="Monthly activity" context="Submitted and exchanged by event date over the last 12 months. The latest month is in progress.">
      <p className="mb-3">Coral: submitted. Amber: exchanged.</p>
      <MonthlyMixChart data={history} futureGlass />
      <details className="mt-3"><summary>View figures</summary>
        <ul>{history.map(item => <li key={item.month}>{item.month}: {item.created} submitted, {item.exchanged} exchanged</li>)}</ul>
      </details>
    </AnalyticsPanel>
  </div>;
}

export function AnalyticsRisk({ data, onPreviewNavigate, onRetry }: {
  data: FilesAtRiskData | null;
  onPreviewNavigate?: (label: string) => void;
  onRetry?: () => void;
}) {
  const rows = data && [
    { label: "Overdue chases", count: data.overdueChases.count, href: "/agent/work-queue", action: "Open reminders" },
    { label: "Stalled files", count: data.stalled.count, href: "/agent/work-queue", action: "Open reminders" },
    { label: "Missing event dates", count: data.missingEventDate.count, href: "/agent/transactions", action: "Open files" },
  ];
  const issues = data && Object.values(data);
  const unique = issues?.every(issue => issue.count === issue.transactionIds.length)
    ? new Set(issues.flatMap(issue => issue.transactionIds)).size
    : null;
  return <AnalyticsPanel title="Files at risk" context={unique ? `${unique} distinct affected ${unique === 1 ? "file" : "files"} across these checks.` : "Checks on the active pipeline."}>
    {!rows ? <AnalyticsUnavailable onRetry={onRetry} /> : rows.every(row => row.count === 0)
      ? <EmptyState title="No issues found" description="No files were flagged by these three checks." />
      : <ul className="fg-analytics-firms">{rows.map(row => <li key={row.label}>
        <span>{row.label} <CountBadge count={row.count} hideZero={false} /></span>
        {row.count > 0 && (onPreviewNavigate
          ? <Button type="button" variant="ghost" size="sm" onClick={() => onPreviewNavigate(row.label)}>{row.action}</Button>
          : <Link className="underline" href={row.href}>{row.action}</Link>)}
      </li>)}</ul>}
  </AnalyticsPanel>;
}
