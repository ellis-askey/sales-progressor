"use client";

import { useEffect, useState, useTransition } from "react";
import { Section, TableShell, Tr, Td, CardEmpty, KpiCard, fmtGBP } from "@/components/command/ui/primitives";
import { BarChart, ChartLegend } from "@/components/command/charts/Charts";
import { previewForecastAction } from "@/app/command/(protected)/forecasting/actions";
import type { ScenarioRecord, ForecastView } from "@/lib/command/forecasting/service";

// Side-by-side comparison. Views are computed on demand via the server action
// (which recomputes the committed baseline), so the client never imports the
// engine. Selection is local; nothing here mutates a scenario.

const KIND_COLOR: Record<string, string> = {
  conservative: "#f59e0b",
  expected: "#2563eb",
  optimistic: "#10b981",
  custom: "#a855f7",
};

export function ScenarioComparison({ scenarios }: { scenarios: ScenarioRecord[] }) {
  const [selected, setSelected] = useState<string[]>(() => scenarios.slice(0, 2).map((s) => s.id));
  const [views, setViews] = useState<Record<string, ForecastView>>({});
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Load a view for every selected-but-unloaded scenario. Runs after render so
  // we never call setState during render or inside a state updater.
  useEffect(() => {
    const missing = selected
      .map((id) => scenarios.find((s) => s.id === id))
      .filter((rec): rec is ScenarioRecord => !!rec && !views[rec.id]);
    if (!missing.length) return;
    startTransition(async () => {
      for (const rec of missing) {
        const res = await previewForecastAction({
          startMonthIso: rec.startMonthIso,
          horizonMonths: rec.horizonMonths,
          openingCashPence: rec.openingCashPence,
          assumptions: rec.assumptions,
        });
        if (res.ok) setViews((v) => ({ ...v, [rec.id]: res.view }));
        else setError(res.error);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, scenarios]);

  function toggle(rec: ScenarioRecord) {
    setError(null);
    setSelected((cur) =>
      cur.includes(rec.id) ? cur.filter((x) => x !== rec.id) : [...cur, rec.id],
    );
  }

  const chosen = scenarios.filter((s) => selected.includes(s.id));
  const ready = chosen.filter((s) => views[s.id]);

  if (scenarios.length < 2) {
    return (
      <CardEmpty>
        Create at least two scenarios to compare them side by side.
      </CardEmpty>
    );
  }

  const metricRows: { label: string; get: (v: ForecastView) => string }[] = [
    { label: "12-month revenue", get: (v) => fmtGBP(v.annualRevenuePence) },
    { label: "12-month profit", get: (v) => fmtGBP(v.annualProfitPence) },
    { label: "Horizon revenue", get: (v) => fmtGBP(v.totalRevenuePence) },
    { label: "Horizon profit", get: (v) => fmtGBP(v.totalProfitPence) },
    { label: "Ending cash", get: (v) => fmtGBP(v.endingCashPence) },
    { label: "Lowest cash", get: (v) => `${fmtGBP(v.lowestCashPence)} (${v.lowestCashLabel})` },
    { label: "Break-even month", get: (v) => v.breakEvenLabel ?? "Not in horizon" },
    { label: "Horizon length", get: (v) => `${v.horizonMonths} months` },
  ];

  const endingCashGroups = ready.map((s) => ({
    label: s.name.length > 14 ? `${s.name.slice(0, 13)}…` : s.name,
    values: [views[s.id]!.endingCashPence],
  }));

  return (
    <div className="space-y-6">
      <Section title="Choose scenarios" subtitle="Pick two or more to compare.">
        <div className="flex flex-wrap gap-2">
          {scenarios.map((s) => {
            const on = selected.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => toggle(s)}
                className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  on
                    ? "border-blue-600/50 bg-blue-600/15 text-blue-200"
                    : "border-[#2e2e2e] bg-[#1a1a1a] text-neutral-400 hover:text-neutral-200 hover:border-[#444]"
                }`}
              >
                <span
                  className="inline-block h-2.5 w-2.5 rounded-sm"
                  style={{ background: KIND_COLOR[s.kind] ?? "#2563eb" }}
                />
                {s.name}
                {s.archived && <span className="text-[10px] text-neutral-600">archived</span>}
              </button>
            );
          })}
        </div>
      </Section>

      {error && <p className="text-[12px] text-red-400">{error}</p>}

      {chosen.length < 2 ? (
        <CardEmpty>Select at least two scenarios above.</CardEmpty>
      ) : ready.length < chosen.length && pending ? (
        <CardEmpty>Computing forecasts…</CardEmpty>
      ) : (
        <>
          <Section title="Ending cash" subtitle="Projected cash balance at the end of each horizon.">
            <div className="rounded-xl border border-[#262626] bg-[#111111] p-4 space-y-3">
              <BarChart
                groups={endingCashGroups}
                fmt={fmtGBP}
                series={[{ name: "Ending cash", color: "#2563eb" }]}
              />
              <ChartLegend series={[{ name: "Ending cash", color: "#2563eb" }]} />
            </div>
          </Section>

          <Section title="Side by side">
            <TableShell head={["Metric", ...ready.map((s) => s.name)]}>
              {metricRows.map((row) => (
                <Tr key={row.label}>
                  <Td first>{row.label}</Td>
                  {ready.map((s) => (
                    <Td key={s.id}>{row.get(views[s.id]!)}</Td>
                  ))}
                </Tr>
              ))}
            </TableShell>
          </Section>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ready.map((s) => (
              <KpiCard
                key={s.id}
                label={s.name}
                value={fmtGBP(views[s.id]!.totalProfitPence)}
                sub={`${s.horizonMonths}-month operating profit`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
