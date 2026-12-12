"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/arc/button/button";
import { CombinedAttentionCard } from "@/app/dev/components/align/hub/CombinedAttentionCard";
import { TodaysDiaryCard } from "@/app/dev/components/align/hub/TodaysDiaryCard";
import { WeatherColumn } from "@/app/dev/components/align/hub/WeatherCard";
import { ATTENTION_EXTRA, DIARY, ENQUIRIES, REMINDERS, SURVEYS, makeSimCallbacks, type SimMode } from "@/app/dev/components/align/hub/fixtures";
import { WEATHER_STATES } from "@/app/dev/components/align/hub/weather-fixtures";
import type { WeatherKind, WeatherViewState } from "@/app/dev/components/align/hub/weather-types";
import "@/app/dev/components/align/hub/hub.css";
import { useHubActionFeedback } from "@/app/dev/components/align/hub/useHubActionFeedback";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { ReplayPreview } from "./ReplayPreview";

export function StatePicker({ label, options, value, onChange }: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
    {options.map((option) => <Button key={option} type="button" size="xs"
      variant={option === value ? "secondary" : "ghost"}
      aria-pressed={option === value} onClick={() => onChange(option)}>{option}</Button>)}
  </div>;
}

const cardStates = ["Populated", "Empty", "Loading", "Error"] as const;
const actionModes = { Succeed: "succeed", Slow: "slow", Fail: "fail" } satisfies Record<string, SimMode>;

function QueuePreview({ children, states = cardStates }: {
  states?: readonly string[];
  children: (state: string, callbacks: ReturnType<typeof makeSimCallbacks>) => ReactNode;
}) {
  const [state, setState] = useState<string>("Populated");
  const [action, setAction] = useState("Succeed");
  const callbacks = useHubActionFeedback(makeSimCallbacks({ mode: actionModes[action as keyof typeof actionModes] }), true);
  return <div className="space-y-3">
    <StatePicker label="Card state" options={states} value={state} onChange={setState} />
    {(state === "Populated" || state.startsWith("Exchange alert")) && <div className="flex flex-wrap items-center gap-2">
      <StatePicker label="Action result" options={Object.keys(actionModes)} value={action} onChange={setAction} />
    </div>}
    <ReplayPreview><div key={state}>{children(state, callbacks)}</div></ReplayPreview>
  </div>;
}

export function FullAttentionSpecimen() {
  return <QueuePreview states={[...cardStates, "Exchange alert", "Exchange alert ready"]}>{(state, cb) => <CombinedAttentionCard
    preview
    attention={state.startsWith("Exchange alert") ? [{
      kind: "reminder", id: "xovr-preview", transactionId: "preview-exchange",
      address: "20 Williamson Way, Pitstone, LU7 9FU", milestone: "Exchange date passed",
      urgency: "overdue", exchangeOverdue: true, readyToExchange: state === "Exchange alert ready",
      href: "#hub-card-attention",
    }] : state === "Populated" ? [...REMINDERS, ...ATTENTION_EXTRA].map((row) => ({ ...row, href: "#hub-card-attention" })) : []}
    surveys={state === "Populated" ? SURVEYS.map((row) => ({ ...row, href: "#hub-card-attention" })) : []}
    enquiries={state === "Populated" ? ENQUIRIES.map((row) => ({ ...row, href: "#hub-card-attention" })) : []}
    loading={state === "Loading" ? { attention: true, surveys: true, enquiries: true } : undefined}
    error={state === "Error" ? { attention: true, surveys: true, enquiries: true } : undefined}
    cb={cb}
  />}</QueuePreview>;
}

export function FullDiarySpecimen() {
  return <QueuePreview>{(state, cb) => <TodaysDiaryCard
    events={state === "Populated" ? DIARY.map((event) => ({ ...event, href: "#hub-card-diary" })) : []}
    loading={state === "Loading"}
    error={state === "Error"}
    cb={cb}
    dateISO="2026-12-10T12:00:00Z"
  />}</QueuePreview>;
}

const extraWeather: { label: string; kind: WeatherKind; isDay?: boolean }[] = [
  { label: "Clear night", kind: "clear", isDay: false },
  { label: "Partly cloudy", kind: "partly" },
  { label: "Overcast", kind: "cloudy" },
  { label: "Fog", kind: "fog" },
  { label: "Snow", kind: "snow" },
  { label: "Thunder", kind: "thunder" },
];

const clear = WEATHER_STATES.find(({ id }) => id === "clear")?.state;
const weatherStates = [
  ...WEATHER_STATES,
  ...(clear?.status === "ok" ? extraWeather.map(({ label, kind, isDay = true }) => ({
    label,
    state: { status: "ok", data: {
      ...clear.data,
      current: { ...clear.data.current, kind, isDay, conditionText: label },
    } } satisfies WeatherViewState,
  })) : []),
];

export function FullWeatherSpecimen() {
  const feedback = useShellFeedback();
  const [label, setLabel] = useState("Wet");
  const [postcode, setPostcode] = useState<string | null>("TN9 1AA");
  const [revision, setRevision] = useState(0);
  const selected = weatherStates.find((option) => option.label === label) ?? weatherStates[0];
  return <div className="space-y-3">
    <StatePicker label="Weather state" options={weatherStates.map((option) => option.label)} value={label}
      onChange={(next) => { setLabel(next); setPostcode(next === "No location" ? null : "TN9 1AA"); }} />
    <ReplayPreview><WeatherColumn key={label + revision} state={selected.state} currentPostcode={postcode} onSaveLocation={async (next) => {
      setPostcode(next);
      setLabel(next ? "Clear" : "No location");
      setRevision((value) => value + 1);
      feedback.notify(next ? "Weather location saved" : "Weather location cleared");
      return { ok: true };
    }} /></ReplayPreview>
  </div>;
}
