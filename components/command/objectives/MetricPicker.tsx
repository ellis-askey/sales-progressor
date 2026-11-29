"use client";

import { useMemo, useState } from "react";
import { Check, Zap, PencilLine, CircleSlash } from "lucide-react";
import type { MetricOption } from "@/lib/command/objectives/service";
import { inputCls } from "./parts";

// ─── Metric picker ────────────────────────────────────────────────────────────
// Grouped by category, availability shown honestly. Picking a metric prefills
// the objective's unit / unitKind / direction (via onPick) so AUTO objectives
// stay consistent with the shared registry. "unavailable" metrics are shown but
// not selectable (we never pretend a value we can't compute).

const CATEGORY_LABEL: Record<string, string> = {
  revenue: "Revenue",
  growth: "Growth",
  operations: "Operations",
  financial: "Financial",
  cost: "Cost",
  retention: "Retention",
};

const AVAIL: Record<MetricOption["availability"], { label: string; cls: string; Icon: typeof Zap }> = {
  live: { label: "Live", cls: "text-emerald-400", Icon: Zap },
  manual: { label: "Manual", cls: "text-amber-400", Icon: PencilLine },
  unavailable: { label: "Unavailable", cls: "text-neutral-600", Icon: CircleSlash },
};

export function MetricPicker({
  metrics,
  selected,
  onPick,
}: {
  metrics: MetricOption[];
  selected: string | null;
  onPick: (m: MetricOption) => void;
}) {
  const [q, setQ] = useState("");

  const grouped = useMemo(() => {
    const term = q.trim().toLowerCase();
    const filtered = term
      ? metrics.filter(
          (m) =>
            m.label.toLowerCase().includes(term) ||
            m.description.toLowerCase().includes(term) ||
            m.key.toLowerCase().includes(term),
        )
      : metrics;
    const by = new Map<string, MetricOption[]>();
    for (const m of filtered) {
      const arr = by.get(m.category) ?? [];
      arr.push(m);
      by.set(m.category, arr);
    }
    return [...by.entries()];
  }, [metrics, q]);

  return (
    <div className="space-y-2">
      <input
        className={inputCls}
        placeholder="Search metrics…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="max-h-64 space-y-3 overflow-y-auto rounded-md border border-[#262626] bg-[#0a0a0a] p-2">
        {grouped.length === 0 && (
          <p className="px-1 py-4 text-center text-[12px] text-neutral-600">
            No metrics match.
          </p>
        )}
        {grouped.map(([cat, items]) => (
          <div key={cat}>
            <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-600">
              {CATEGORY_LABEL[cat] ?? cat}
            </p>
            <div className="space-y-1">
              {items.map((m) => {
                const on = m.key === selected;
                const avail = AVAIL[m.availability];
                const disabled = m.availability === "unavailable";
                return (
                  <button
                    key={m.key}
                    type="button"
                    disabled={disabled}
                    onClick={() => onPick(m)}
                    className={`flex w-full items-start gap-2 rounded-md border px-2.5 py-2 text-left transition-colors ${
                      on
                        ? "border-blue-600/50 bg-blue-950/30"
                        : "border-transparent hover:border-neutral-700 hover:bg-neutral-900"
                    } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
                  >
                    <span className="mt-0.5 w-4 shrink-0">
                      {on && <Check className="h-4 w-4 text-blue-400" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="text-[13px] font-medium text-neutral-200">
                          {m.label}
                        </span>
                        <span className={`inline-flex items-center gap-1 text-[10px] ${avail.cls}`}>
                          <avail.Icon className="h-3 w-3" />
                          {avail.label}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-neutral-500">
                        {m.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
