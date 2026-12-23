"use client";

import { useState, useRef, useEffect, useId, type ReactNode } from "react";
import { Button } from "@/components/arc/button/button";
import { useDockRegistry, useCanonicalEnv } from "./dock-context";
import { CombinedAttentionCard } from "@/app/dev/components/align/hub/CombinedAttentionCard";
import { MotionConfig } from "framer-motion";
import type { DiaryEvent } from "@/app/dev/components/align/hub/types";
import { TodaysDiaryCard } from "@/app/dev/components/align/hub/TodaysDiaryCard";
import { OperationalWorkspace } from "@/app/dev/components/align/hub/OperationalWorkspace";
import { WeatherColumn } from "@/app/dev/components/align/hub/WeatherCard";
import { ATTENTION_EXTRA, DIARY, ENQUIRIES, REMINDERS, SURVEYS, makeSimCallbacks, type SimMode } from "@/app/dev/components/align/hub/fixtures";
import { WEATHER_STATES } from "@/app/dev/components/align/hub/weather-fixtures";
import type { WeatherKind, WeatherViewState } from "@/app/dev/components/align/hub/weather-types";
import "@/app/dev/components/align/hub/hub.css";
import { useHubActionFeedback } from "@/app/dev/components/align/hub/useHubActionFeedback";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { ReplayPreview } from "./ReplayPreview";

// Every card's state control. Instead of drawing a dropdown inline, it registers
// itself with the control dock (CanonicalTheme), which draws one labelled dropdown
// per control for the current page. Because every specimen already calls
// StatePicker with { label, options, value, onChange }, moving the control into the
// dock needs no change to any card. onChange is held in a ref and wrapped so the
// registration stays stable across the parent's re-renders.
// Fallback: with no dock in the tree (e.g. a standalone preview), it draws the old
// inline dropdown so nothing breaks.
export function StatePicker({ label, options, value, onChange }: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const registry = useDockRegistry();
  const id = useId();
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const optionsKey = options.join("");

  useEffect(() => {
    if (!registry) return;
    registry.register({ id, label, options, value, onChange: (v) => onChangeRef.current(v) });
    return () => registry.unregister(id);
    // re-register only if identity/label/options change; value is synced below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registry, id, label, optionsKey]);

  useEffect(() => {
    registry?.setValue(id, value);
  }, [registry, id, value]);

  if (registry) return null;

  return (
    <label className="inline-flex items-center gap-2 text-[11px] font-medium text-[var(--agent-text-muted)]">
      <span>State</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 max-w-[220px] truncate rounded-lg border px-2 py-1 text-xs font-medium"
        style={{ borderColor: "var(--agent-border-subtle)", background: "var(--agent-surface-elevated)", color: "var(--agent-text-primary)" }}
      >
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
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
    {(state === "Populated" || state === "Compact tabs" || state.startsWith("Exchange alert") || (state === "Hold and assignment" || state === "Long queues" || state === "Many unassigned")) && <div className="flex flex-wrap items-center gap-2">
      <StatePicker label="Action result" options={Object.keys(actionModes)} value={action} onChange={setAction} />
    </div>}
    <ReplayPreview><div key={state}>{children(state, callbacks)}</div></ReplayPreview>
  </div>;
}

function longQueue<T extends { id: string; address: string; href: string }>(rows: readonly T[]): T[] {
  return Array.from({ length: 16 }, (_, index) => ({
    ...rows[index % rows.length], id: `preview-queue-${index}`, address: `${index + 1} Example Lane, Exampleton`, href: "#hub-card-attention",
  }));
}

export function FullAttentionSpecimen() {
  const [width, setWidth] = useState("Available width");
  const compact = width === "Compact width";
  // Role-hiding (real gate): the attention card already hides its unassigned queue
  // when the viewer can't assign files. An agency negotiator can't, so viewing as
  // one hides that section — the same code path the live app uses. withRole folds
  // the role into whatever the current state produced.
  const roleCanAssign = useCanonicalEnv().role !== "negotiator";
  const withRole = <T extends { can?: { assign?: boolean } }>(c: T): T =>
    roleCanAssign ? c : { ...c, can: { ...c.can, assign: false } };
  return <div className="space-y-3">
    <StatePicker label="Attention card preview width" options={["Available width", "Compact width"]} value={width} onChange={setWidth} />
    <QueuePreview states={[...cardStates, "Compact tabs", "Exchange alert", "Exchange alert ready", "Hold and assignment", "Many unassigned", "Unassigned loading", "Unassigned unavailable", "Assignees loading", "Assignees unavailable", "No assignees", "Assignment restricted", "Long queues", "Two-column Hub", "Short queue Hub"]}>{(state, cb) => state === "Two-column Hub" || state === "Short queue Hub" ? (
    <div style={{ maxWidth: compact ? 400 : 1100 }}>
      <OperationalWorkspace preview attention={longQueue(REMINDERS)} surveys={longQueue(SURVEYS)}
        enquiries={state === "Short queue Hub" ? [] : longQueue(ENQUIRIES)} diary={[]} cb={cb}
        weather={WEATHER_STATES.find(({ id }) => id === "clear")?.state} dateISO="2026-12-14T12:00:00Z" />
    </div>
  ) : <div style={compact || state === "Compact tabs" ? { maxWidth: 400 } : undefined}><CombinedAttentionCard
    preview
    attention={state.startsWith("Exchange alert") ? [{
      kind: "reminder", id: "xovr-preview", transactionId: "preview-exchange",
      address: "20 Williamson Way, Pitstone, LU7 9FU", milestone: "Exchange date passed",
      urgency: "overdue", exchangeOverdue: true, readyToExchange: state === "Exchange alert ready",
      href: "#hub-card-attention",
    }] : (state === "Assignees loading" || state === "Assignees unavailable" || state === "No assignees") ? ATTENTION_EXTRA.filter((row) => row.kind === "unassigned").map((row) => ({ ...row, href: "#hub-card-attention" })) : state === "Many unassigned" ? longQueue(ATTENTION_EXTRA.filter((row) => row.kind === "unassigned")) : state === "Hold and assignment" ? ATTENTION_EXTRA.filter((row) => row.kind === "hold" || row.kind === "unassigned").map((row) => ({ ...row, href: "#hub-card-attention" })) : state === "Compact tabs" ? [...REMINDERS, ...ATTENTION_EXTRA].map((row, index) => ({ ...row, photoUrl: index === 0 ? "/dev/workspace-lab/house-a.jpg" : null, href: "#hub-card-attention" })) : (state === "Populated" || state === "Assignment restricted") ? [...REMINDERS, ...ATTENTION_EXTRA].map((row) => ({ ...row, href: "#hub-card-attention" })) : []}
    surveys={state === "Long queues" ? longQueue(SURVEYS) : (state === "Populated" || state === "Compact tabs") ? SURVEYS.map((row, index) => ({ ...row, photoUrl: index === 0 ? "/dev/workspace-lab/house-b.jpg" : null, href: "#hub-card-attention" })) : []}
    enquiries={state === "Long queues" ? longQueue(ENQUIRIES) : (state === "Populated" || state === "Compact tabs") ? ENQUIRIES.map((row, index) => ({ ...row, photoUrl: index === 0 ? "/dev/workspace-lab/house-c.jpg" : null, href: "#hub-card-attention" })) : []}
    loading={state === "Loading" ? { attention: true, surveys: true, enquiries: true, unassigned: true } : state === "Unassigned loading" ? { unassigned: true } : undefined}
    error={state === "Error" ? { attention: true, surveys: true, enquiries: true, unassigned: true } : state === "Unassigned unavailable" ? { unassigned: true } : undefined}
    cb={withRole(state === "Assignment restricted" ? { ...cb, can: { ...cb.can, assign: false } }
      : state === "Assignees loading" ? { ...cb, assigneesStatus: "loading" }
      : state === "Assignees unavailable" ? { ...cb, assigneesStatus: "error" }
      : state === "No assignees" ? { ...cb, assignableUsers: [] } : cb)}
  /></div>}</QueuePreview>
  </div>;
}

const diaryWidths = { "Wide column": 600, "Typical column": 440, "Narrow column": 340 };
const diaryStates = [...cardStates, "Single completion", "Single exchange", "All confirmed", "All not ready", "Long addresses", "Missing photos"];
const diaryModes = [...Object.keys(actionModes), "Missing prerequisites"];

function diaryExamples(state: string): DiaryEvent[] {
  const mixed: DiaryEvent[] = [
    { ...DIARY[0], transactionId: "preview-completed", address: "54 Example Road, Exampleton, EX1 2AB", photoUrl: "/dev/workspace-lab/house-b.jpg", status: "done" },
    ...DIARY,
  ];
  const examples = state === "Single completion" ? [DIARY[0]] : state === "Single exchange" ? [DIARY[1]]
    : ["Empty", "Loading", "Error"].includes(state) ? [] : mixed;
  const addresses = [
    "The Coach House at Wisteria Gardens, Little Waltham, Chelmsford CM3 3NY",
    "Apartment 14, The Old Maltings, Bishop’s Stortford CM23 2AA",
    "Flat 6, 112–114 Upper Richmond Road West, London SW14 8DT",
    "Rose Cottage and The Annexe, Long Melford, Sudbury CO10 9JL",
  ];
  return examples.map((event, i) => ({
    ...event, href: "#hub-card-diary",
    address: state === "Long addresses" ? addresses[i] : event.address,
    photoUrl: state === "Missing photos" ? null : event.photoUrl,
    status: state === "All confirmed" ? "done" : state === "All not ready" ? "not_ready" : event.status,
    readyToExchange: state === "All not ready" ? false : event.readyToExchange,
  }));
}

export function FullDiarySpecimen() {
  const [width, setWidth] = useState<keyof typeof diaryWidths>("Typical column");
  const [state, setState] = useState("Populated");
  const [action, setAction] = useState("Succeed");
  const [motion, setMotion] = useState("System motion");
  const reduced = motion === "Reduced motion";
  const simulated = makeSimCallbacks({ mode: action === "Missing prerequisites" ? "fail" : actionModes[action as keyof typeof actionModes] });
  const callbacks = useHubActionFeedback({
    ...simulated,
    onConfirmDiary: async (event, date) => {
      const result = await simulated.onConfirmDiary(event, date);
      if (action === "Fail") return { ok: false, error: "Couldn’t confirm this event. Try again." };
      if (action === "Missing prerequisites" && event.type === "completion")
        return { ok: false, missing: ["Exchange of contracts"] };
      return result;
    },
  }, true);
  return <div className="space-y-3">
    <StatePicker label="Diary preview width" options={Object.keys(diaryWidths)} value={width}
      onChange={next => setWidth(next as keyof typeof diaryWidths)} />
    <StatePicker label="Diary content" options={diaryStates} value={state} onChange={setState} />
    <StatePicker label="Diary action result" options={diaryModes} value={action} onChange={setAction} />
    <StatePicker label="Diary motion" options={["System motion", "Reduced motion"]} value={motion} onChange={setMotion} />
    <ReplayPreview>
      <MotionConfig reducedMotion={reduced ? "always" : "user"}>
        <div style={{ maxWidth: diaryWidths[width] }}>
          <TodaysDiaryCard key={state} events={diaryExamples(state)} cb={callbacks} reducedMotion={reduced}
            loading={state === "Loading"} error={state === "Error"} onRetry={() => setState("Populated")} />
        </div>
      </MotionConfig>
    </ReplayPreview>
  </div>;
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
  const [saveOutcome, setSaveOutcome] = useState("Save succeeds");
  const [postcode, setPostcode] = useState<string | null>("TN9 1AA");
  const [revision, setRevision] = useState(0);
  const selected = weatherStates.find((option) => option.label === label) ?? weatherStates[0];
  return <div className="space-y-3">
    <StatePicker label="Weather state" options={weatherStates.map((option) => option.label)} value={label}
      onChange={(next) => { setLabel(next); setPostcode(next === "No location" ? null : "TN9 1AA"); }} />
    <StatePicker label="Weather location save outcome" options={["Save succeeds", "Save fails"]} value={saveOutcome} onChange={setSaveOutcome} />
    <ReplayPreview><WeatherColumn key={label + revision} state={selected.state} currentPostcode={postcode} onSaveLocation={async (next) => {
      if (saveOutcome === "Save fails") return { ok: false, error: "Could not update the weather location. Try again." };
      setPostcode(next);
      setLabel(next ? "Clear" : "No location");
      setRevision((value) => value + 1);
      feedback.notify(next ? "Weather location saved" : "Weather location cleared");
      return { ok: true };
    }} /></ReplayPreview>
  </div>;
}
