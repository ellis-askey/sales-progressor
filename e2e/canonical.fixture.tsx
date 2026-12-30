import { IntroCallNotesSpecimen } from "../app/dev/canonical/IntroCallNotesSpecimen";
import { ShellFeedbackProvider } from "@/components/layout/futureglass/shell-feedback";
import { ExchangePerformance } from "@/app/dev/components/align/hub/lower/PipelinePerformance";
import { SAMPLE_EXCHANGE_HEALTH } from "@/app/dev/components/align/hub/lower/fixtures";
import { createRoot } from "react-dom/client";
import { HubAttentionTabsSpecimen } from "@/app/dev/canonical/HubAttentionSpecimens";
import { useState } from "react";
import { CollectionFilterGroup, CollectionFilterMenu, CollectionSortMenu } from "@/components/ui/CollectionMenus";
import { InlineStepConfirmation } from "@/components/milestones/InlineStepConfirmation";
import { DateField } from "@/components/ui/DateField";
import { CountBadge } from "@/components/ui/CountBadge";
import { Checkbox } from "@/components/ui/Checkbox";
import { Popover, PopoverMenuItem } from "@/components/ui/Popover";
import { PageHeader } from "@/components/layout/PageHeader";
import { TodaysDiaryCard } from "@/app/dev/components/align/hub/TodaysDiaryCard";
import { FullDiarySpecimen } from "@/app/dev/canonical/HubCardSpecimens";
import { CombinedAttentionCard } from "@/app/dev/components/align/hub/CombinedAttentionCard";
import { WeatherColumn } from "@/app/dev/components/align/hub/WeatherCard";
import { WEATHER_BY_ID } from "@/app/dev/components/align/hub/weather-fixtures";
import { HubChecksPipelineLayout, HubOperationalSection } from "@/components/hub/HubOperationalSection";
import { ForecastCard, InsightCard, PipelineBand } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { LOWER_POPULATED, LOWER_EMPTY } from "@/app/dev/components/align/hub/lower/fixtures";
import { ClientPortfolioCard } from "@/app/dev/components/align/hub/lower/ClientPortfolioCard";
import { CLIENT_PORTFOLIO_MANY, CLIENT_PORTFOLIO_MEMBER, CLIENT_PORTFOLIO_OWNER, CLIENT_PORTFOLIO_ZERO } from "@/app/dev/canonical/client-portfolio-fixtures";
import { ATTENTION_EXTRA, DIARY, ENQUIRIES, REMINDERS, SURVEYS, makeSimCallbacks } from "@/app/dev/components/align/hub/fixtures";

const root = document.getElementById("fixture")!;
const params = root.dataset;

const callbacks = makeSimCallbacks({ mode: params.fail === "true" ? "fail" : "succeed" });
if (params.countConfirm) {
  const confirm = callbacks.onConfirmDiary;
  callbacks.onConfirmDiary = (...args) => {
    root.dataset.confirmations = String(Number(root.dataset.confirmations ?? 0) + 1);
    return confirm(...args);
  };
}
function ClientFixture() {
  const [portfolio, setPortfolio] = useState(params.member ? CLIENT_PORTFOLIO_MEMBER
    : params.many ? CLIENT_PORTFOLIO_MANY : params.zero ? CLIENT_PORTFOLIO_ZERO : CLIENT_PORTFOLIO_OWNER);
  return <>
    {params.edit && <button type="button" onClick={() => setPortfolio(CLIENT_PORTFOLIO_MANY)}>Change client data</button>}
    <ClientPortfolioCard portfolio={params.fail || params.loading ? null : params.empty === "true" ? { ...portfolio, rows: [] } : portfolio}
      loading={!!params.loading} loadingOwner={!params.member} onRetry={params.fail ? () => {} : undefined} />
  </>;
}
function CollectionMenusFixture() {
  const [sort, setSort] = useState("recent");
  const [checked, setChecked] = useState(false);
  return <div style={{ position: "absolute", right: 8, bottom: 8, display: "flex", gap: 8 }}>
    <CollectionSortMenu options={[{ key: "recent", label: "Recent" }, { key: "disabled", label: "Unavailable", disabled: true },
      { key: "name", label: "Name" }]} selected={sort} active={sort !== "recent"} onSelect={setSort} />
    <CollectionFilterMenu title="Filter files" count={checked ? 1 : 0} onClear={() => setChecked(false)}>
      <CollectionFilterGroup title="Status"><Checkbox label="Overdue" checked={checked} onChange={setChecked} /></CollectionFilterGroup>
    </CollectionFilterMenu>
  </div>;
}
function ReminderConfirmationFixture() {
  const [count, setCount] = useState(10);
  const [open, setOpen] = useState(false);
  const [rejected, setRejected] = useState(false);
  return <section className="hw-card">
    {params.counter && [316, 12, 1].map(n => <button key={n} onClick={() => setCount(n)}>Set {n}</button>)}
    <CountBadge value={count} variant="reminders" tone="danger" blurOnChange />
    {open ? <InlineStepConfirmation onCancel={() => setOpen(false)} onConfirm={async () => {
      if (!rejected) {
        setRejected(true);
        return { ok: false, error: "Confirm Searches ordered first." };
      }
      setCount((value) => value - 1);
      setOpen(false);
      return { ok: true };
    }} /> : <button type="button" onClick={() => setOpen(true)}>Confirm step done</button>}
  </section>;
}
import { samplePipeline, sampleActivity } from "../app/dev/canonical/hub-lower-fixtures";
import { ActivityCard as SampleTimeline } from "../app/dev/components/align/hub/lower/LowerWorkspace";

function PipelineFixture() {
  if (params.lower) return <div className="lw">
    <PipelineBand p={samplePipeline(params.lower, false)} />
    <SampleTimeline a={sampleActivity("Populated", null)!} />
  </div>;
  return <StageFixture />;
}

function StageFixture() {
  const [updated, setUpdated] = useState(false);
  const base = params.empty === "true" ? LOWER_EMPTY.pipeline! : LOWER_POPULATED.pipeline!;
  const pipeline = { ...base, stages: base.stages.map((stage) => ({
    ...stage,
    href: stage.href + "?fixtureStage=" + stage.id,
    ...(stage.id === "ready" && params.empty !== "true" ? { count: updated ? 12 : 0, note: updated ? "2 overdue" : null } : {}),
  })) };
  const vitals = { ...pipeline.vitals, ...SAMPLE_EXCHANGE_HEALTH,
    ...(params.slower ? { medianDaysToExchange: 115, within12WeekPct: 32 } : {}),
    ...(params.zero ? { needAttention: 0, exchangingSoon: 0, upcoming: { ...pipeline.vitals.upcoming!, exchanging: 0, completing: 0 }, medianDaysToExchange: null, within12WeekPct: null, weeklyExchanges: [] } : {}),
  };
  return <div className="lw"><button onClick={() => setUpdated(true)}>Update stage counts</button><PipelineBand p={{ ...pipeline, vitals }} />
    {params.reports && <div className="pipeline-reports"><ExchangePerformance vitals={vitals} /></div>}</div>;
}

const forecastCounts = params.counts?.split(",").map(Number);
const defaultForecast = LOWER_POPULATED.forecast!;
const forecastFixture = forecastCounts ? { ...defaultForecast,
  forecastTotal: forecastCounts.reduce((total, count) => total + count, 0),
  weeks: defaultForecast.weeks.map((week, index) => ({ ...week, count: forecastCounts[index] ?? 0 })),
} : defaultForecast;

import {SampleCare} from "../app/dev/canonical/HubCareSpecimen";

createRoot(root).render(params.composition==="intro-notes" ? <IntroCallNotesSpecimen /> : params.composition==="care" ? <SampleCare state={params.state||"Populated"} retry={()=>{}}/> : params.composition === "date-field" ? (
  <><DateField aria-label="Expected date" className="agent-input" /><button type="button">Outside field</button></>
) : params.composition === "confirm-reminder" ? <ReminderConfirmationFixture /> : params.composition === "hub-spacing"
  ? <div className="fgsh-root"><div className="agent-shell-aligned" data-hub-page>
      <PageHeader title="Good morning, Ellis" lede="Here’s what’s happening across the platform today." />
      <div className="hub-content-pad"><div>First card</div></div>
    </div></div>
  : params.composition === "diary" && params.gallery ? <FullDiarySpecimen />
  : params.composition === "diary"
  ? <TodaysDiaryCard events={params.empty === "true" ? [] : DIARY} cb={callbacks} persistDismissals={params.persist === "true"} dateISO="2026-12-10" />
  : params.composition === "checks" ? (
    <ShellFeedbackProvider><HubChecksPipelineLayout
      checks={<HubOperationalSection simulateNavigation
        queues={[
          { queue: "risk", availability: params.empty === "true" ? "ready" : "unavailable", rows: [] },
          { queue: "reviews", availability: "ready", rows: params.empty === "true" ? [] : [
            { id: "review-1", title: "1 Review Road", secondary: "Testfield", reason: "Check updated documents", timing: "Due today" },
          ] },
          ...(params.partial ? [{
            queue: "filing" as const, availability: "ready" as const, rows: [{
              id: "combined-email", title: "Linked emails", secondary: "", reason: "Two linked updates", timing: "Today",
              filing: { ids: ["email-1", "email-2"], preview: "Synthetic messages", candidates: [{ id: "property-1", label: "1 Review Road" }] },
            }],
          }] : []),
        ]} onAction={async (_queue, item) => item.filing?.ids.length === 2
          ? { ok: false, remainingIds: ["email-2"], error: "1 filed. Try again for the remaining email." }
          : { ok: true }} onRetry={() => {}} />}
      pipeline={<div className="lw" inert><PipelineBand p={LOWER_POPULATED.pipeline} /></div>}
    /></ShellFeedbackProvider>
  )
  : params.composition === "hub-tabs" ? <HubAttentionTabsSpecimen triple={params.triple === "true"} />
  : params.composition === "compact-reminders"
    ? <div style={{ marginInline: 24 }}><CombinedAttentionCard attention={[...REMINDERS, ...ATTENTION_EXTRA].filter(row =>
        !params.extraActions || row.kind !== "reminder" || row.needsContact
      ).map((row, index) => ({
        ...row, photoUrl: index === 0 ? "/dev/workspace-lab/house-a.jpg" : null,
      }))} enquiries={ENQUIRIES} surveys={SURVEYS} cb={callbacks} /></div>
  : params.composition === "attention"
    ? <CombinedAttentionCard attention={params.assign ? ATTENTION_EXTRA.filter((row) => row.kind === "unassigned") : []} enquiries={[]} surveys={Array.from({ length: params.assign ? 0 : params.long ? 16 : params.short ? 3 : 7 }, (_, index) => ({
        ...SURVEYS[index % SURVEYS.length], id: `fixture-survey-${index}`, isPast: params.short === "true", address: `${index + 1} Survey Lane, Bath`,
      }))} cb={callbacks} />
  : params.composition === "weather"
    ? <WeatherColumn state={params.ok === "true" ? WEATHER_BY_ID.clear : { status: params.fail === "true" ? "error" : "no-location" }}
        onSaveLocation={async () => ({ ok: false, error: "Postcode not found" })} onRetry={() => {}} />
  : params.composition === "pipeline" ? <PipelineFixture />
  : params.composition === "service-split" && LOWER_POPULATED.insight?.kind === "service-split"
    ? <div className="lw"><InsightCard i={{
      ...LOWER_POPULATED.insight,
      feeSelfPence: params.hidden ? null : 0,
      feeOutPence: params.hidden ? null : 1_260_000,
      feeOutUnknownCount: params.hidden ? undefined : 2,
      topAgencies: params.hidden ? null : [
        { name: "Hartwell and Partners Residential Sales and Lettings", count: 113 },
        { name: "Akeman Residential", count: 29 },
      ],
    }} /></div>
  : params.composition === "forecast"
    ? <ForecastCard f={params.fail === "true" ? null : params.empty === "true" ? LOWER_EMPTY.forecast : forecastFixture} />
  : params.composition === "clients" ? <ClientFixture />
  : params.composition === "collection-menus" ? <CollectionMenusFixture />
  : <div style={{ position: "absolute", right: 8, bottom: 8 }}>
      <Popover placement="bottom-end" focusFirstOnKeyboardOpen trigger={<button type="button">Open actions</button>}>
        <PopoverMenuItem>Inspect fixture</PopoverMenuItem>
      </Popover>
    </div>);
