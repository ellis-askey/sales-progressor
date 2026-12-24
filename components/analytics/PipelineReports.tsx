"use client";

import { useRouter } from "next/navigation";
import { ForecastCard, InsightCard } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { ExchangePerformance } from "@/app/dev/components/align/hub/lower/PipelinePerformance";
import type { buildPipelineReports } from "@/app/dev/components/align/hub/lower/adapter";
import { ErrorState } from "@/components/futureglass/states";
import { HubTriageTheme } from "@/components/hub/HubTriageStatus";
import "./pipeline-reports.css";

export type ReportData = ReturnType<typeof buildPipelineReports>;

export function PipelineReports({ reports }: { reports: ReportData }) {
  const router = useRouter();
  const retry = () => router.refresh();
  const unavailable = (title: string) => (
    <section className="hw-card fg-surface" aria-label={title}>
      <div className="hw-card-head"><h3 className="hw-card-title">{title}</h3></div>
      <ErrorState onRetry={retry} />
    </section>
  );
  return <HubTriageTheme>
    <section className="lw pipeline-reports" aria-label="Pipeline outlook">
      <header>
        <h2 className="hw-card-title">Pipeline outlook</h2>
        <p className="hw-attn-sub">These figures follow your team filter and use the dates shown on each card.</p>
      </header>
      <div className="pipeline-reports-grid" data-split={reports.showServiceSplit}>
        <ForecastCard f={reports.forecast} onRetry={retry} />
        {reports.health ? <ExchangePerformance vitals={reports.health} /> : unavailable("Exchange performance")}
        {reports.showServiceSplit && (reports.insight ? <InsightCard i={reports.insight} /> : unavailable("Service split"))}
      </div>
    </section>
  </HubTriageTheme>;
}
