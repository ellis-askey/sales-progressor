"use client";

import Link from "next/link";
import {
  Section,
  KpiCard,
  DeltaPill,
  TableShell,
  Td,
  CardEmpty,
  TrackingDisabled,
  InsightCard,
  fmtGBP,
  fmtInt,
} from "@/components/command/ui/primitives";
import { BarChart, ProportionBars, ChartLegend } from "@/components/command/charts/Charts";
import type { CostsDashboard } from "@/lib/command/costs/service";

function money(pence: number | null): string {
  return pence == null ? "—" : fmtGBP(pence);
}
function fmtDue(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function CostsDashboardView({ data }: { data: CostsDashboard }) {
  if (!data.hasCosts) {
    return (
      <TrackingDisabled
        what="Cost tracking"
        why="No expenses entered yet. Add your recurring subscriptions, infrastructure and one-off costs to see spend against revenue, budgets and platform scale."
        action={
          <Link
            href="/command/costs?tab=expenses"
            className="inline-flex items-center rounded-md bg-[#2563eb] px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#1d4ed8]"
          >
            Add your first expense
          </Link>
        }
      />
    );
  }

  const { live } = data;
  const operatingPence =
    live.totalRevenuePence != null ? live.totalRevenuePence - data.thisMonthPence : null;

  return (
    <div className="space-y-8">
      {/* Headline KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Total this month"
          value={fmtGBP(data.thisMonthPence)}
          tip="Actuals where a payment is logged, otherwise projected from the recurring schedule."
          sub={`${fmtGBP(data.thisMonthActualPence)} actual · ${fmtGBP(data.thisMonthEstimatedPence)} estimated`}
          delta={<DeltaPill current={data.thisMonthPence} previous={data.prevMonthPence} invert />}
          accent
        />
        <KpiCard
          label="Annual (trailing 12)"
          value={fmtGBP(data.annualTrailingPence)}
          tip="Sum of the last twelve months of expenditure."
        />
        <KpiCard
          label="Projected annual"
          value={fmtGBP(data.projectedAnnualPence)}
          tip="Next twelve months at the current run-rate, including scheduled one-offs."
        />
        <KpiCard
          label="Monthly recurring"
          value={fmtGBP(data.recurringCommitmentPence)}
          tip="Amortised monthly commitment across all recurring expenses (one-offs excluded)."
        />
      </div>

      {/* Spend trend */}
      <Section title="Monthly spend" subtitle="Last 12 months" right={<ChartLegend series={[{ name: "Expenditure", color: "#2563eb" }]} />}>
        <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
          <BarChart
            groups={data.series.map((p) => ({ label: p.label, values: [p.pence] }))}
            series={[{ name: "Expenditure", color: "#2563eb" }]}
            fmt={fmtGBP}
          />
        </div>
      </Section>

      {/* By category */}
      <Section title="Expenditure by category" subtitle="This month">
        {data.byCategory.length === 0 ? (
          <CardEmpty>No categorised spend this month.</CardEmpty>
        ) : (
          <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <ProportionBars
              rows={data.byCategory.map((c) => ({
                label: c.label,
                value: c.pence,
                color: c.color ?? "#2563eb",
              }))}
              fmt={fmtGBP}
            />
          </div>
        )}
      </Section>

      {/* Budget vs actual */}
      <Section title="Budget vs actual" subtitle="This month">
        {data.budgets.every((b) => b.budgetPence == null) ? (
          <TrackingDisabled
            what="Budgets"
            why="No budget set for this month."
            action={
              <Link
                href="/command/costs?tab=budgets"
                className="inline-flex items-center rounded-md bg-[#1a1a1a] px-3 py-2 text-[13px] font-medium text-neutral-300 transition-colors hover:bg-[#222]"
              >
                Set budgets
              </Link>
            }
          />
        ) : (
          <TableShell head={["Scope", "Budget", "Actual", "Variance"]}>
            {data.budgets.map((b) => {
              const variance = b.budgetPence == null ? null : b.budgetPence - b.actualPence;
              const over = variance != null && variance < 0;
              return (
                <tr key={b.key} className="border-b border-neutral-900 last:border-0">
                  <Td first>{b.label}</Td>
                  <Td muted={b.budgetPence == null}>{money(b.budgetPence)}</Td>
                  <Td>{fmtGBP(b.actualPence)}</Td>
                  <Td>
                    {variance == null ? (
                      <span className="text-neutral-600">—</span>
                    ) : (
                      <span className={over ? "text-amber-400" : "text-emerald-400"}>
                        {over ? "over by " : "under by "}
                        {fmtGBP(Math.abs(variance))}
                      </span>
                    )}
                  </Td>
                </tr>
              );
            })}
          </TableShell>
        )}
      </Section>

      {/* Renewals + largest */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Upcoming renewals" subtitle="Next 45 days">
          {data.renewals.length === 0 ? (
            <CardEmpty>No renewals due in the next 45 days.</CardEmpty>
          ) : (
            <TableShell head={["Expense", "Due", "Amount"]}>
              {data.renewals.map((r) => (
                <tr key={r.id} className="border-b border-neutral-900 last:border-0">
                  <Td first>
                    {r.name}
                    {r.supplierName && <span className="text-neutral-600"> · {r.supplierName}</span>}
                  </Td>
                  <Td>{fmtDue(r.due)}</Td>
                  <Td>{fmtGBP(r.pence)}</Td>
                </tr>
              ))}
            </TableShell>
          )}
        </Section>

        <Section title="Largest expenses" subtitle="By monthly-equivalent run-rate">
          {data.largest.length === 0 ? (
            <CardEmpty>No active expenses yet.</CardEmpty>
          ) : (
            <TableShell head={["Expense", "Per month"]}>
              {data.largest.map((e) => (
                <tr key={e.id} className="border-b border-neutral-900 last:border-0">
                  <Td first>{e.name}</Td>
                  <Td>{fmtGBP(e.pence)}</Td>
                </tr>
              ))}
            </TableShell>
          )}
        </Section>
      </div>

      {/* Revenue vs expenditure */}
      <Section title="Revenue vs expenditure" subtitle="This month · live platform data">
        {live.totalRevenuePence == null ? (
          <TrackingDisabled what="Revenue" why="Platform revenue could not be resolved for this month." />
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="Banked revenue" value={money(live.revenueBankedPence)} />
            <KpiCard label="Total revenue" value={money(live.totalRevenuePence)} tip="Banked fees + subscription MRR." />
            <KpiCard label="Expenditure" value={fmtGBP(data.thisMonthPence)} />
            <KpiCard
              label="Operating result"
              value={money(operatingPence)}
              sub={operatingPence == null ? undefined : operatingPence >= 0 ? "in profit" : "in deficit"}
              accent
            />
          </div>
        )}
      </Section>

      {/* Cost efficiency */}
      <Section title="Cost efficiency" subtitle="Total expenditure spread across live volume">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <KpiCard
            label="Cost per exchange"
            value={money(live.costPerExchangePence)}
            sub={live.exchanges != null ? `${fmtInt(live.exchanges)} exchanges this month` : undefined}
            tip="Total expenditure ÷ exchanges in the period."
          />
          <KpiCard
            label="Cost per active property"
            value={money(live.costPerActivePropertyPence)}
            sub={live.activeProperties != null ? `${fmtInt(live.activeProperties)} active properties` : undefined}
            tip="Total expenditure ÷ live transactions in progress."
          />
          <KpiCard
            label="Cost per agency"
            value={money(live.costPerAgencyPence)}
            sub={live.activeAgencies != null ? `${fmtInt(live.activeAgencies)} active agencies` : undefined}
            tip="Total expenditure ÷ agencies with at least one live transaction."
          />
        </div>
      </Section>

      {/* Infrastructure scaling */}
      <Section
        title="Infrastructure scaling"
        subtitle="Naive linear projection of volume-scaling costs"
        tip="Expenses flagged as scaling with volume, projected at 10× and 100× current platform usage. A straight-line estimate — real costs often step or discount at scale."
      >
        {data.scaling.items.length === 0 ? (
          <InsightCard>
            No expenses are flagged as scaling with volume. Mark infrastructure that grows with usage
            (hosting, database, email) on each expense to project it here.
          </InsightCard>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <KpiCard label="Current / month" value={fmtGBP(data.scaling.currentPence)} />
              <KpiCard label="At 10× volume" value={fmtGBP(data.scaling.x10Pence)} />
              <KpiCard label="At 100× volume" value={fmtGBP(data.scaling.x100Pence)} />
            </div>
            <TableShell head={["Scaling expense", "Now", "10×", "100×"]}>
              {data.scaling.items.map((e) => (
                <tr key={e.id} className="border-b border-neutral-900 last:border-0">
                  <Td first>{e.name}</Td>
                  <Td>{fmtGBP(e.pence)}</Td>
                  <Td>{fmtGBP(e.pence * 10)}</Td>
                  <Td>{fmtGBP(e.pence * 100)}</Td>
                </tr>
              ))}
            </TableShell>
          </div>
        )}
      </Section>
    </div>
  );
}
