"use client";

import { activityStates, sampleActivity } from "./hub-lower-fixtures";
import { PreviewPhoto } from "./HubWorkSpecimens";
import { useContext, useState, type ReactNode } from "react";
import { PipelineReports } from "@/components/analytics/PipelineReports";
import { ActivityCard, ForecastBars, ForecastCard, InsightCard, ServiceSplitChart, ServiceSplitLegend, WinsCard } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { SAMPLE_EXCHANGE_HEALTH, LOWER_EMPTY, LOWER_POPULATED, LOWER_PROGRESSOR } from "@/app/dev/components/align/hub/lower/fixtures";
import type { ServiceSplitView } from "@/app/dev/components/align/hub/lower/types";
import { ClientPortfolioCard } from "@/app/dev/components/align/hub/lower/ClientPortfolioCard";
import { CLIENT_PORTFOLIO_MANY, CLIENT_PORTFOLIO_MEMBER, CLIENT_PORTFOLIO_OWNER, CLIENT_PORTFOLIO_ZERO } from "./client-portfolio-fixtures";
import { StatePicker } from "./HubCardSpecimens";
import { ReplayPreview } from "./ReplayPreview";

const service: ServiceSplitView = {
  kind: "service-split", selfManaged: 81, outsourced: 35, feeSelfPence: 0, feeOutPence: 831_000,
  savedHours: 88, topAgencies: [{ name: "Boardwalk Property Co", count: 70 }, { name: "Akeman Residential", count: 18 }, { name: "VIA Properties", count: 6 }],
};

function CardPreview({ states, preserveCard = false, sizeOptions }: { states: Record<string, ReactNode>; preserveCard?: boolean; sizeOptions?: Record<string, number | undefined> }) {
  const options = Object.keys(states);
  const [selected, setSelected] = useState(options[0]);
  const [width, setWidth] = useState("Available width");
  return <div className="space-y-3">
    <StatePicker label="Card state" options={options} value={selected} onChange={setSelected} />
    {sizeOptions && <StatePicker label="Card preview width" options={Object.keys(sizeOptions)} value={width} onChange={setWidth} />}
    <ReplayPreview><div key={preserveCard ? undefined : selected} className="lw" style={sizeOptions ? { maxWidth: sizeOptions[width] } : undefined}>{states[selected]}</div></ReplayPreview>
  </div>;
}

const forecast = LOWER_POPULATED.forecast!;
const revisedForecast = {
  ...forecast,
  weeks: forecast.weeks.map((week, index) => index === 2
    ? { ...week, count: 4, feeLabel: null }
    : week),
  forecastTotal: forecast.forecastTotal + 2,
};
export function ForecastBarsSpecimen() { return <ForecastBars f={forecast} />; }
export function ServiceSplitChartSpecimen() { return <ServiceSplitChart i={service} />; }
export function ServiceSplitLegendSpecimen() { return <ServiceSplitLegend i={service} />; }

function forecastWithCounts(counts: number[]) {
  return { ...forecast, forecastTotal: counts.reduce((total, count) => total + count, 0),
    weeks: forecast.weeks.map((week, index) => ({ ...week, count: counts[index] ?? 0, feeLabel: null, files: [] })) };
}

export function FullForecastSpecimen() {
  return <CardPreview preserveCard states={{
    Populated: <ForecastCard f={forecast} />,
    Updated: <ForecastCard f={revisedForecast} />,
    "One active week": <ForecastCard f={forecastWithCounts([1])} />,
    "Tied busiest weeks": <ForecastCard f={forecastWithCounts([2, 2, 1])} />,
    "Fees hidden": <ForecastCard f={LOWER_PROGRESSOR.forecast!} />,
    "No exchanges forecast": <ForecastCard f={LOWER_EMPTY.forecast!} />,
    Unavailable: <ForecastCard f={null} />,
  }} />;
}

export function FullWinsSpecimen() {
  const wins = LOWER_POPULATED.wins!;
  return <CardPreview states={{
    Populated: <WinsCard w={wins} />,
    "Down on last month": <WinsCard w={{ ...wins, stats: wins.stats.map((stat, index) => index === 0 ? { ...stat, deltaPct: -62 } : stat) }} />,
    Empty: <WinsCard w={LOWER_EMPTY.wins!} />,
  }} />;
}

export function FullServiceSplitSpecimen() {
  return <CardPreview preserveCard sizeOptions={{ "Available width": undefined, "Compact width": 455, "Stacked width": 285 }} states={{
    Populated: <InsightCard i={service} />,
    "Missing prices and long agency names": <InsightCard i={{ ...service, feeOutUnknownCount: 2, topAgencies: [
      { name: "Hartwell and Partners Residential Sales and Lettings", count: 70 },
      ...service.topAgencies!.slice(1),
    ] }} />,
    "Fees and agencies hidden": <InsightCard i={{ ...service, feeSelfPence: null, feeOutPence: null, topAgencies: null }} />,
    "No agency breakdown": <InsightCard i={{ ...service, topAgencies: null }} />,
    Empty: <InsightCard i={{ ...service, selfManaged: 0, outsourced: 0, savedHours: 0, feeSelfPence: null, feeOutPence: null, topAgencies: null }} />,
  }} />;
}

export function FullYourClientsSpecimen() {
  return <CardPreview states={{
    Owner: <ClientPortfolioCard portfolio={CLIENT_PORTFOLIO_OWNER} />,
    "Fees hidden": <ClientPortfolioCard portfolio={CLIENT_PORTFOLIO_MEMBER} />,
    "Zero fees": <ClientPortfolioCard portfolio={CLIENT_PORTFOLIO_ZERO} />,
    "Many agencies": <ClientPortfolioCard portfolio={CLIENT_PORTFOLIO_MANY} />,
    Empty: <ClientPortfolioCard portfolio={{ ...CLIENT_PORTFOLIO_OWNER, rows: [] }} />,
    Loading: <ClientPortfolioCard portfolio={null} loading loadingOwner />,
    Unavailable: <ClientPortfolioCard portfolio={null} onRetry={() => {}} />,
  }} preserveCard />;
}

export function FullActivitySpecimen() {
  const image = useContext(PreviewPhoto);
  return <CardPreview preserveCard states={{
    ...Object.fromEntries(activityStates.filter(state => state !== "Loading" && state !== "Error")
      .map(state => [state, <ActivityCard key="activity" a={sampleActivity(state, image)!} />])),
  }} />;
}

export function PipelineOutlookSpecimen() {
  const [state, setState] = useState("Populated");
  const [width, setWidth] = useState("Available");
  const source = state === "Empty" ? LOWER_EMPTY : state === "Progressor" ? LOWER_PROGRESSOR : LOWER_POPULATED;
  const missing = state === "Unavailable";
  const health = state === "Empty" ? {medianDaysToExchange:null, within12WeekPct:null, weeklyExchanges:[]} : SAMPLE_EXCHANGE_HEALTH;
  return <div className="space-y-3">
    <StatePicker label="Pipeline outlook" options={["Populated", "Progressor", "Faster exchange pace", "Beyond 12 weeks", "Empty", "Unavailable"]} value={state} onChange={setState} />
    <StatePicker label="Outlook width" options={["Available", "Tablet", "Phone"]} value={width} onChange={setWidth} />
    <div style={{ maxWidth: width === "Phone" ? 340 : width === "Tablet" ? 790 : undefined }}>
      <PipelineReports reports={{
        health: missing ? null : state === "Faster exchange pace" ? {...health, medianDaysToExchange:21, within12WeekPct:89}
          : state === "Beyond 12 weeks" ? {...health, medianDaysToExchange:115, within12WeekPct:32} : health,
        forecast: missing ? null : source.forecast ?? {weeks:forecast.weeks.map(w=>({...w,count:0,files:[],feeLabel:null})),forecastTotal:0,busiest:null,showFee:false},
        insight: missing ? null : state==="Empty" ? {...service, selfManaged:0,outsourced:0} : service,
        showServiceSplit: state !== "Progressor",
      }} />
    </div>
  </div>;
}
