"use client";

import { useState } from "react";
import { Wand2, ArrowDownToLine, TrendingUp, Save } from "lucide-react";
import { Section } from "@/components/command/ui/primitives";
import InfoTip from "@/components/command/shared/InfoTip";
import type {
  ScenarioPayload,
  ForecastKind,
  SeedActuals,
} from "@/lib/command/forecasting/service";
import type { MonthlyAssumptions } from "@/lib/command/forecasting/engine";

// Inlined (not imported from the server-only service) so this client component
// never pulls businessDb/prisma into the browser bundle. Mirrors the service's
// FORECAST_KINDS / HORIZON_OPTIONS.
const FORECAST_KINDS: ForecastKind[] = ["conservative", "expected", "optimistic", "custom"];
const HORIZON_OPTIONS = [12, 24, 36] as const;

const inputCls =
  "w-full rounded-md border border-[#2e2e2e] bg-[#0a0a0a] px-3 py-2 text-[13px] text-neutral-200 placeholder:text-neutral-600 focus:border-[#2563eb] focus:outline-none";
const labelCls =
  "block text-[11px] font-medium uppercase tracking-wide text-neutral-500 mb-1.5";
const btnPrimary =
  "inline-flex items-center gap-1.5 bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 text-white rounded-md px-3 py-2 text-[13px] font-medium transition-colors";
const btnSecondary =
  "inline-flex items-center gap-1.5 bg-[#1a1a1a] hover:bg-[#222] disabled:opacity-40 text-neutral-300 rounded-md px-3 py-2 text-[13px] font-medium transition-colors border border-[#2e2e2e]";
const cellCls =
  "w-20 rounded border border-transparent bg-[#0a0a0a] px-1.5 py-1 text-right text-[12px] tabular-nums text-neutral-200 focus:border-[#2563eb] focus:outline-none hover:border-[#2e2e2e]";

type Kind = "int" | "pct" | "money";
const COLS: { key: keyof MonthlyAssumptions; label: string; kind: Kind; tip: string }[] = [
  { key: "salesAgreed", label: "Sales agreed", kind: "int", tip: "New sales agreed this month (advisory volume)." },
  { key: "exchanges", label: "Exchanges", kind: "int", tip: "Exchanges this month. Drives agency fee revenue." },
  { key: "fallThroughRate", label: "Fall-thru %", kind: "pct", tip: "Advisory only; not used in revenue maths." },
  { key: "avgExchangeFeePence", label: "Avg fee £", kind: "money", tip: "Blended agency fee per exchange." },
  { key: "progressionBusinesses", label: "Prog. biz", kind: "int", tip: "Progression businesses paying the base subscription." },
  { key: "progressorSeats", label: "Extra seats", kind: "int", tip: "Billable seats beyond the base, across all businesses." },
  { key: "perSaleCharges", label: "£5 sales", kind: "int", tip: "Count of per-sale charges this month." },
  { key: "churnRate", label: "Churn %", kind: "pct", tip: "Advisory only." },
  { key: "marketingSpendPence", label: "Marketing £", kind: "money", tip: "Additional marketing spend, on top of committed costs." },
  { key: "infraSpendPence", label: "Infra £", kind: "money", tip: "Additional infrastructure spend, on top of committed costs." },
  { key: "salariesPence", label: "Salaries £", kind: "money", tip: "Salary additions (new hires). Used for the hiring-impact view." },
  { key: "employerCostsPence", label: "Employer £", kind: "money", tip: "Employer NI, pension and on-costs for the hires above." },
  { key: "otherOpexPence", label: "Other opex £", kind: "money", tip: "Any other operating cost additions." },
  { key: "oneOffPence", label: "One-off £", kind: "money", tip: "One-off costs landing in this month." },
  { key: "financingInPence", label: "Financing in £", kind: "money", tip: "Cash injected this month (loan, investment). Adds to cash, not revenue." },
];

const VOLUME_KEYS: (keyof MonthlyAssumptions)[] = [
  "salesAgreed",
  "exchanges",
  "progressionBusinesses",
  "perSaleCharges",
];

function cloneAssumptions(a: MonthlyAssumptions[]): MonthlyAssumptions[] {
  return a.map((m) => ({ ...m }));
}
function isoToMonthInput(iso: string): string {
  return iso.slice(0, 7); // YYYY-MM
}
function monthInputToIso(v: string): string {
  return v ? `${v}-01T00:00:00.000Z` : new Date().toISOString();
}

export function ScenarioEditor({
  value,
  onChange,
  seed,
  saving,
  dirty,
  onSave,
}: {
  value: ScenarioPayload;
  onChange: (next: ScenarioPayload) => void;
  seed: SeedActuals;
  saving: boolean;
  dirty: boolean;
  onSave: () => void;
}) {
  const [growthPct, setGrowthPct] = useState("5");

  const months = value.assumptions;

  function setMeta(patch: Partial<ScenarioPayload>) {
    onChange({ ...value, ...patch });
  }

  function setHorizon(h: number) {
    const next = cloneAssumptions(months);
    if (h > next.length) {
      const last = next[next.length - 1];
      while (next.length < h) next.push(last ? { ...last } : next[0] ? { ...next[0] } : ({} as MonthlyAssumptions));
    } else if (h < next.length) {
      next.length = h;
    }
    onChange({ ...value, horizonMonths: h, assumptions: next });
  }

  function updateCell(i: number, key: keyof MonthlyAssumptions, kind: Kind, raw: string) {
    const next = cloneAssumptions(months);
    const row = next[i];
    if (!row) return;
    let n: number;
    if (raw.trim() === "") n = 0;
    else {
      const parsed = parseFloat(raw);
      if (!Number.isFinite(parsed)) return;
      n = kind === "money" ? Math.round(parsed * 100) : Math.round(parsed);
    }
    row[key] = Math.max(0, n);
    onChange({ ...value, assumptions: next });
  }

  function fillDown() {
    if (!months.length) return;
    const first = months[0]!;
    onChange({ ...value, assumptions: months.map(() => ({ ...first })) });
  }

  function applyGrowth() {
    const pct = parseFloat(growthPct);
    if (!Number.isFinite(pct) || !months.length) return;
    const factor = 1 + pct / 100;
    const base = months[0]!;
    const next = months.map((m, i) => {
      const row = { ...m };
      for (const k of VOLUME_KEYS) {
        row[k] = Math.max(0, Math.round((base[k] ?? 0) * Math.pow(factor, i)));
      }
      return row;
    });
    onChange({ ...value, assumptions: next });
  }

  function seedMonthOne() {
    if (!months.length) return;
    const next = cloneAssumptions(months);
    const row = next[0]!;
    if (seed.exchanges != null) row.exchanges = seed.exchanges;
    if (seed.progressionBusinesses != null) row.progressionBusinesses = seed.progressionBusinesses;
    if (seed.avgExchangeFeePence != null) row.avgExchangeFeePence = seed.avgExchangeFeePence;
    onChange({ ...value, assumptions: next });
  }

  const canSeed =
    seed.exchanges != null || seed.progressionBusinesses != null || seed.avgExchangeFeePence != null;

  function cellValue(n: number, kind: Kind): string {
    if (n === 0) return "";
    return kind === "money" ? String(n / 100) : String(n);
  }

  return (
    <div className="space-y-5">
      {/* Meta */}
      <div className="rounded-xl border border-[#262626] bg-[#111111] p-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls}>Scenario name</label>
            <input
              className={inputCls}
              value={value.name}
              onChange={(e) => setMeta({ name: e.target.value })}
              placeholder="e.g. Base case 2027"
            />
          </div>
          <div>
            <label className={labelCls}>Type</label>
            <select
              className={inputCls}
              value={value.kind}
              onChange={(e) => setMeta({ kind: e.target.value as ForecastKind })}
            >
              {FORECAST_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k[0]!.toUpperCase() + k.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>Description</label>
          <textarea
            className={`${inputCls} min-h-[56px] resize-y`}
            value={value.description ?? ""}
            onChange={(e) => setMeta({ description: e.target.value || null })}
            placeholder="What question does this scenario answer?"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className={labelCls}>Start month</label>
            <input
              type="month"
              className={`${inputCls} [color-scheme:dark]`}
              value={isoToMonthInput(value.startMonthIso)}
              onChange={(e) => setMeta({ startMonthIso: monthInputToIso(e.target.value) })}
            />
          </div>
          <div>
            <label className={labelCls}>Horizon</label>
            <select
              className={inputCls}
              value={value.horizonMonths}
              onChange={(e) => setHorizon(Number(e.target.value))}
            >
              {HORIZON_OPTIONS.map((h) => (
                <option key={h} value={h}>
                  {h} months
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Opening cash (£)</label>
            <input
              type="number"
              className={inputCls}
              value={value.openingCashPence === 0 ? "" : value.openingCashPence / 100}
              onChange={(e) =>
                setMeta({
                  openingCashPence: e.target.value === "" ? 0 : Math.round(parseFloat(e.target.value) * 100) || 0,
                })
              }
              placeholder="0"
            />
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <Section
        title="Monthly assumptions"
        subtitle="Money entered as whole pounds. Every row can differ, month by month."
      >
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnSecondary} onClick={seedMonthOne} disabled={!canSeed}
            title={canSeed ? `From ${seed.monthLabel} actuals` : "No live actuals available yet"}>
            <Wand2 size={14} /> Seed month 1 from actuals
          </button>
          <button type="button" className={btnSecondary} onClick={fillDown}>
            <ArrowDownToLine size={14} /> Fill month 1 down
          </button>
          <div className="inline-flex items-center gap-1.5">
            <input
              type="number"
              className={`${inputCls} w-16 px-2 py-1`}
              value={growthPct}
              onChange={(e) => setGrowthPct(e.target.value)}
              aria-label="Monthly growth percent"
            />
            <span className="text-[12px] text-neutral-500">%/mo</span>
            <button type="button" className={btnSecondary} onClick={applyGrowth}>
              <TrendingUp size={14} /> Grow volumes
            </button>
          </div>
        </div>

        <p className="text-[11px] text-neutral-600">
          Seeding and growth touch month 1 and volume columns only. Costs here are additions on top
          of the committed costs from the Costs workspace.
        </p>

        {/* Grid: months as rows, assumptions as columns */}
        <div className="overflow-x-auto rounded-xl border border-[#262626] bg-[#111111]">
          <table className="border-separate border-spacing-0 text-[12px]">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-[#161616] px-2 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-neutral-500 border-b border-[#262626]">
                  Month
                </th>
                {COLS.map((c) => (
                  <th
                    key={c.key as string}
                    className="px-1.5 py-2 text-right text-[10px] font-semibold uppercase tracking-wider text-neutral-500 border-b border-[#262626] whitespace-nowrap"
                  >
                    <span className="inline-flex items-center gap-1">
                      {c.label}
                      <InfoTip label={c.label}>{c.tip}</InfoTip>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {months.map((m, i) => (
                <tr key={i} className="hover:bg-[#161616]/60">
                  <td className="sticky left-0 z-10 bg-[#111111] px-2 py-1 text-left text-neutral-400 tabular-nums border-b border-[#1a1a1a] whitespace-nowrap">
                    {i + 1}
                  </td>
                  {COLS.map((c) => (
                    <td key={c.key as string} className="px-1 py-1 border-b border-[#1a1a1a]">
                      <input
                        className={cellCls}
                        inputMode="decimal"
                        value={cellValue(m[c.key] ?? 0, c.kind)}
                        onChange={(e) => updateCell(i, c.key, c.kind, e.target.value)}
                        placeholder="0"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center gap-3">
          <button type="button" className={btnPrimary} onClick={onSave} disabled={saving}>
            <Save size={14} /> {saving ? "Saving…" : "Save scenario"}
          </button>
          {dirty && !saving && (
            <span className="text-[12px] text-amber-400">Unsaved changes</span>
          )}
        </div>
      </Section>
    </div>
  );
}
