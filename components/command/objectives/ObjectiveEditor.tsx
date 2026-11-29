"use client";

import { useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import type {
  ObjectiveView,
  MetricOption,
  InitiativeOption,
  ObjectiveCategory,
  ObjectiveDirection,
  ObjectiveProgressMode,
  ObjectivePriority,
} from "@/lib/command/objectives/service";
import {
  saveObjectiveAction,
  resolveMetricNowAction,
  type ObjectiveFormData,
} from "@/app/command/(protected)/objectives/actions";
import { MetricPicker } from "./MetricPicker";
import {
  Modal,
  inputCls,
  labelCls,
  btnPrimary,
  btnSecondary,
  SegTabs,
  OBJECTIVE_CATEGORIES,
  OBJECTIVE_PRIORITIES,
} from "./parts";

const UNIT_KINDS: { key: string; label: string }[] = [
  { key: "number", label: "Count" },
  { key: "currency_pence", label: "Currency (£)" },
  { key: "percent", label: "Percentage" },
];

function isoDay(iso: string): string {
  return iso ? iso.slice(0, 10) : "";
}

// Currency objectives store PENCE. The form lets the user type pounds for
// currency, so convert on the way in/out.
function toStored(value: number, unitKind: string): number {
  return unitKind === "currency_pence" ? Math.round(value * 100) : value;
}
function fromStored(value: number, unitKind: string): number {
  return unitKind === "currency_pence" ? value / 100 : value;
}

export function ObjectiveEditor({
  existing,
  metrics,
  initiatives,
  onClose,
  onSaved,
}: {
  existing: ObjectiveView | null;
  metrics: MetricOption[];
  initiatives: InitiativeOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(existing?.name ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [category, setCategory] = useState<ObjectiveCategory>(existing?.category ?? "revenue");
  const [priority, setPriority] = useState<ObjectivePriority>(existing?.priority ?? "medium");
  const [startDate, setStartDate] = useState(
    existing ? isoDay(existing.startDate) : isoDay(new Date().toISOString()),
  );
  const [targetDate, setTargetDate] = useState(existing ? isoDay(existing.targetDate) : "");
  const [unit, setUnit] = useState(existing?.unit ?? "");
  const [unitKind, setUnitKind] = useState<string>(existing?.unitKind ?? "number");
  const [direction, setDirection] = useState<ObjectiveDirection>(existing?.direction ?? "increase");
  const [progressMode, setProgressMode] = useState<ObjectiveProgressMode>(
    existing?.progressMode ?? "manual",
  );
  const [metricKey, setMetricKey] = useState<string | null>(existing?.metricKey ?? null);
  const [baseline, setBaseline] = useState(
    existing ? String(fromStored(existing.baseline, existing.unitKind)) : "0",
  );
  const [target, setTarget] = useState(
    existing ? String(fromStored(existing.target, existing.unitKind)) : "",
  );
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [initiativeIds, setInitiativeIds] = useState<string[]>(existing?.initiativeIds ?? []);
  const [seeding, setSeeding] = useState(false);
  const [seedNote, setSeedNote] = useState<string | null>(null);

  function onPickMetric(m: MetricOption) {
    setMetricKey(m.key);
    // Prefill unit / unitKind / direction from the registry definition.
    setUnit(m.unit && m.unit !== "£" && m.unit !== "%" ? m.unit : m.unit === "£" ? "" : m.unit);
    setUnitKind(m.unitKind);
    setDirection(m.betterWhenHigher ? "increase" : "decrease");
    setSeedNote(null);
  }

  function seedBaselineFromMetric() {
    if (!metricKey) return;
    setSeeding(true);
    setSeedNote(null);
    resolveMetricNowAction(metricKey)
      .then((r) => {
        if (r.ok && r.value != null) {
          setBaseline(String(fromStored(r.value, unitKind)));
          setSeedNote("Baseline set from this month's live value.");
        } else if (r.ok) {
          setSeedNote("That metric has no value for this month yet.");
        } else {
          setSeedNote(r.error);
        }
      })
      .finally(() => setSeeding(false));
  }

  function submit() {
    setError(null);
    const baselineNum = Number(baseline);
    const targetNum = Number(target);
    if (!name.trim()) return setError("Give the objective a name.");
    if (!targetDate) return setError("Set a target date.");
    if (!Number.isFinite(baselineNum) || !Number.isFinite(targetNum)) {
      return setError("Baseline and target must be numbers.");
    }
    if (progressMode === "auto" && !metricKey) {
      return setError("Pick a metric for an auto-tracked objective.");
    }

    const data: ObjectiveFormData = {
      name: name.trim(),
      description: description.trim() || null,
      category,
      startDate,
      targetDate,
      baselineValue: toStored(baselineNum, unitKind),
      targetValue: toStored(targetNum, unitKind),
      unit,
      unitKind,
      direction,
      progressMode,
      metricKey: progressMode === "auto" ? metricKey : null,
      priority,
      notes: notes.trim() || null,
      initiativeIds,
    };

    start(async () => {
      const res = await saveObjectiveAction(existing?.id ?? null, data);
      if (res.ok) onSaved();
      else setError(res.error);
    });
  }

  const isCurrency = unitKind === "currency_pence";

  return (
    <Modal
      title={existing ? "Edit objective" : "New objective"}
      subtitle="Track any period — set a start and target date for monthly, quarterly, annual or custom goals."
      onClose={onClose}
      wide
    >
      <div className="space-y-4">
        <div>
          <label className={labelCls}>Name</label>
          <input
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Reach 120 monthly exchanges"
            autoFocus
          />
        </div>

        <div>
          <label className={labelCls}>Description</label>
          <textarea
            className={inputCls}
            rows={2}
            value={description ?? ""}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What does hitting this unlock?"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Category</label>
            <select
              className={inputCls}
              value={category}
              onChange={(e) => setCategory(e.target.value as ObjectiveCategory)}
            >
              {OBJECTIVE_CATEGORIES.map((c) => (
                <option key={c} value={c} className="capitalize">
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Priority</label>
            <select
              className={inputCls}
              value={priority}
              onChange={(e) => setPriority(e.target.value as ObjectivePriority)}
            >
              {OBJECTIVE_PRIORITIES.map((p) => (
                <option key={p} value={p} className="capitalize">
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Start date</label>
            <input
              type="date"
              className={`${inputCls} [color-scheme:dark]`}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>Target date</label>
            <input
              type="date"
              className={`${inputCls} [color-scheme:dark]`}
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </div>
        </div>

        {/* Tracking mode */}
        <div>
          <label className={labelCls}>How is progress measured?</label>
          <SegTabs
            options={[
              { key: "manual", label: "Enter by hand" },
              { key: "auto", label: "Auto from a metric" },
            ]}
            active={progressMode}
            onChange={(k) => {
              setProgressMode(k);
              if (k === "manual") setMetricKey(null);
            }}
          />
        </div>

        {progressMode === "auto" && (
          <div className="rounded-lg border border-[#262626] bg-[#0d0d0d] p-3 space-y-3">
            <MetricPicker metrics={metrics} selected={metricKey} onPick={onPickMetric} />
            {metricKey && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  className={`${btnSecondary} inline-flex items-center gap-1.5`}
                  onClick={seedBaselineFromMetric}
                  disabled={seeding}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {seeding ? "Reading…" : "Seed baseline from current value"}
                </button>
                {seedNote && <span className="text-[11px] text-neutral-500">{seedNote}</span>}
              </div>
            )}
          </div>
        )}

        {/* Values */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Unit</label>
            <input
              className={inputCls}
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="exchanges, agencies…"
            />
          </div>
          <div>
            <label className={labelCls}>Unit kind</label>
            <select
              className={inputCls}
              value={unitKind}
              onChange={(e) => setUnitKind(e.target.value)}
            >
              {UNIT_KINDS.map((u) => (
                <option key={u.key} value={u.key}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>{isCurrency ? "Baseline (£)" : "Baseline"}</label>
            <input
              type="number"
              className={inputCls}
              value={baseline}
              onChange={(e) => setBaseline(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>{isCurrency ? "Target (£)" : "Target"}</label>
            <input
              type="number"
              className={inputCls}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="goal"
            />
          </div>
          <div>
            <label className={labelCls}>Direction</label>
            <select
              className={inputCls}
              value={direction}
              onChange={(e) => setDirection(e.target.value as ObjectiveDirection)}
            >
              <option value="increase">Higher is better</option>
              <option value="decrease">Lower is better</option>
            </select>
          </div>
        </div>

        {/* Linked initiatives */}
        {initiatives.length > 0 && (
          <div>
            <label className={labelCls}>Linked roadmap initiatives</label>
            <div className="max-h-32 space-y-1 overflow-y-auto rounded-md border border-[#262626] bg-[#0a0a0a] p-2">
              {initiatives.map((it) => {
                const on = initiativeIds.includes(it.id);
                return (
                  <label
                    key={it.id}
                    className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-[13px] text-neutral-300 hover:bg-neutral-900"
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() =>
                        setInitiativeIds((ids) =>
                          on ? ids.filter((x) => x !== it.id) : [...ids, it.id],
                        )
                      }
                      className="accent-blue-600"
                    />
                    {it.title}
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label className={labelCls}>Notes</label>
          <textarea
            className={inputCls}
            rows={2}
            value={notes ?? ""}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {error && <p className="text-[12px] text-red-400">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button type="button" className={btnSecondary} onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="button" className={btnPrimary} onClick={submit} disabled={pending}>
            {pending ? "Saving…" : existing ? "Save changes" : "Create objective"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
