"use client";

import { useState, type ReactNode } from "react";
import { ActivityCard, ForecastBars, ForecastCard, InsightCard, ServiceSplitChart, ServiceSplitLegend, WinsCard } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { LOWER_EMPTY, LOWER_POPULATED, LOWER_PROGRESSOR } from "@/app/dev/components/align/hub/lower/fixtures";
import type { ServiceSplitView } from "@/app/dev/components/align/hub/lower/types";
import { ClientPortfolioCard } from "@/app/dev/components/align/hub/lower/ClientPortfolioCard";
import { CLIENT_PORTFOLIO_MANY, CLIENT_PORTFOLIO_MEMBER, CLIENT_PORTFOLIO_OWNER, CLIENT_PORTFOLIO_ZERO } from "./client-portfolio-fixtures";
import { StatePicker } from "./HubCardSpecimens";
import { ReplayPreview } from "./ReplayPreview";

const service: ServiceSplitView = {
  kind: "service-split", selfManaged: 81, outsourced: 35, feeSelfPence: 0, feeOutPence: 831_000,
  savedHours: 88, topAgencies: [{ name: "Boardwalk Property Co", count: 70 }, { name: "Akeman Residential", count: 18 }, { name: "VIA Properties", count: 6 }],
};

function CardPreview({ states, preserveCard = false }: { states: Record<string, ReactNode>; preserveCard?: boolean }) {
  const options = Object.keys(states);
  const [selected, setSelected] = useState(options[0]);
  return <div className="space-y-3">
    <StatePicker label="Card state" options={options} value={selected} onChange={setSelected} />
    <ReplayPreview><div key={preserveCard ? undefined : selected} className="lw">{states[selected]}</div></ReplayPreview>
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

export function FullForecastSpecimen() {
  return <CardPreview preserveCard states={{
    Populated: <ForecastCard f={forecast} />,
    Updated: <ForecastCard f={revisedForecast} />,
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
  return <CardPreview states={{
    Populated: <InsightCard i={service} />,
    "Fees and agencies hidden": <InsightCard i={{ ...service, feeSelfPence: null, feeOutPence: null, topAgencies: null }} />,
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
  const activity = { items: LOWER_POPULATED.activity!.items.map((item) => ({ ...item, href: "#hub-card-activity" })) };
  return <CardPreview states={{
    Populated: <ActivityCard a={activity} />,
    "One update": <ActivityCard a={{ items: activity.items.slice(0, 1) }} />,
    Empty: <ActivityCard a={LOWER_EMPTY.activity!} />,
  }} />;
}
