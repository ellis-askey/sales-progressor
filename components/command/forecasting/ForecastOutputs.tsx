import {
  Section,
  KpiCard,
  TableShell,
  Tr,
  Td,
  InsightCard,
  fmtGBP,
  fmtInt,
} from "@/components/command/ui/primitives";
import { AreaChart, BarChart, ChartLegend } from "@/components/command/charts/Charts";
import type { ForecastView, SeedActuals } from "@/lib/command/forecasting/service";

// Forecast output views for one scenario. Pure/presentational (no client state)
// so it can be rendered server-side or inside the client workspace. Everything
// shown is a forecast; the only actual is the concentration-risk figure, which
// is labelled "live".

const COL_FEE = "#2563eb";
const COL_SUB = "#10b981";
const COL_PERSALE = "#f59e0b";
const COL_REV = "#2563eb";
const COL_COST = "#ef4444";

function fmtPctOrDash(n: number | null): string {
  return n == null ? "—" : `${n.toFixed(1)}%`;
}

export function ForecastOutputs({ view, seed }: { view: ForecastView; seed?: SeedActuals }) {
  const horizonLabel = `${view.horizonMonths}-month`;
  const lowestNegative = view.lowestCashPence < 0;
  const endingNegative = view.endingCashPence < 0;

  const streamGroups = view.months.map((m) => ({
    label: m.label,
    values: [m.feeRevenuePence, m.subscriptionRevenuePence, m.perSaleRevenuePence],
  }));
  const revVsCostGroups = view.months.map((m) => ({
    label: m.label,
    values: [m.totalRevenuePence, m.totalCostsPence],
  }));
  const cashPoints = view.months.map((m) => ({ label: m.label, value: m.cashBalancePence }));

  const endingCashNoHire = view.endingCashPence + view.hiringCostPence;

  return (
    <div className="space-y-6">
      {/* Headline KPIs */}
      <Section title="Forecast headlines" subtitle="All figures are forecast, not actual.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <KpiCard
            label="12-month revenue"
            value={fmtGBP(view.annualRevenuePence)}
            tip="Total forecast revenue across the first 12 months (fee + subscription + per-sale)."
          />
          <KpiCard
            label="12-month profit"
            value={fmtGBP(view.annualProfitPence)}
            accent
            sub="Revenue minus total costs, first 12 months"
          />
          <KpiCard
            label={`${horizonLabel} revenue`}
            value={fmtGBP(view.totalRevenuePence)}
            tip="Total forecast revenue across the whole horizon."
          />
          <KpiCard
            label={`${horizonLabel} profit`}
            value={fmtGBP(view.totalProfitPence)}
            sub="Operating profit across the whole horizon"
          />
          <KpiCard
            label="Ending cash"
            value={fmtGBP(view.endingCashPence)}
            sub={endingNegative ? "Projected overdrawn" : "Projected balance at horizon end"}
          />
          <KpiCard
            label="Lowest cash"
            value={fmtGBP(view.lowestCashPence)}
            sub={`${lowestNegative ? "Shortfall in " : "Trough in "}${view.lowestCashLabel}`}
          />
          <KpiCard
            label="Break-even month"
            value={view.breakEvenLabel ?? "Not in horizon"}
            tip="First month operating profit is zero or positive."
            sub={view.breakEvenLabel ? "First profitable month" : "Operating profit stays negative"}
          />
          <KpiCard
            label="Cash break-even"
            value={view.cashBreakEvenLabel ?? (lowestNegative ? "Not in horizon" : "No dip")}
            tip="First month cash returns to positive after dipping below zero."
            sub={lowestNegative ? "Recovery to positive cash" : "Cash never goes negative"}
          />
        </div>
      </Section>

      {/* No double-counting note */}
      <InsightCard tone="neutral">
        <span className="font-medium text-neutral-200">How this is built. </span>
        Committed costs ({fmtGBP(view.committedTotalPence)} over the horizon) come only from the
        Costs workspace. Scenario cost fields ({fmtGBP(view.scenarioCostTotalPence)}) are additions
        layered on top. Revenue comes only from your scenario assumptions. Nothing is double-counted
        and no live pipeline is added in.
      </InsightCard>

      {/* Revenue by stream */}
      <Section
        title="Revenue by income stream"
        subtitle="Agency fees, platform subscriptions and per-sale charges, per month."
        right={
          <ChartLegend
            series={[
              { name: "Fees", color: COL_FEE },
              { name: "Subscriptions", color: COL_SUB },
              { name: "Per-sale", color: COL_PERSALE },
            ]}
          />
        }
      >
        <div className="rounded-xl border border-[#262626] bg-[#111111] p-4">
          <BarChart
            groups={streamGroups}
            fmt={fmtGBP}
            series={[
              { name: "Fees", color: COL_FEE },
              { name: "Subscriptions", color: COL_SUB },
              { name: "Per-sale", color: COL_PERSALE },
            ]}
          />
        </div>
      </Section>

      {/* Revenue vs cost */}
      <Section
        title="Revenue versus expenditure"
        subtitle="Total monthly revenue against committed costs plus scenario additions."
        right={
          <ChartLegend
            series={[
              { name: "Revenue", color: COL_REV },
              { name: "Total cost", color: COL_COST },
            ]}
          />
        }
      >
        <div className="rounded-xl border border-[#262626] bg-[#111111] p-4">
          <BarChart
            groups={revVsCostGroups}
            fmt={fmtGBP}
            series={[
              { name: "Revenue", color: COL_REV },
              { name: "Total cost", color: COL_COST },
            ]}
          />
        </div>
      </Section>

      {/* Cash balance */}
      <Section
        title="Projected cash balance"
        subtitle="Running cash position, including any financing injected. The dashed line is zero."
      >
        <div className="rounded-xl border border-[#262626] bg-[#111111] p-4">
          <AreaChart
            points={cashPoints}
            color={endingNegative || lowestNegative ? COL_COST : COL_REV}
            fmt={fmtGBP}
            zeroLine
            height={180}
          />
        </div>
      </Section>

      {/* Risk & impact */}
      <Section title="Risk and impact" subtitle="Concentration is live actual; hiring impact is forecast.">
        <div className="grid gap-3 lg:grid-cols-2">
          <InsightCard tone={seed && seed.concentrationPct != null && seed.concentrationPct >= 40 ? "watch" : "neutral"}>
            <span className="font-medium text-neutral-200">Customer concentration (live). </span>
            {seed && seed.concentrationPct != null ? (
              <>
                The largest single agency is {fmtPctOrDash(seed.concentrationPct)} of banked revenue
                this month ({seed.monthLabel}).{" "}
                {seed.concentrationPct >= 40
                  ? "That is heavy reliance on one customer; losing them would dent the forecast materially."
                  : "Revenue is reasonably spread across customers."}
              </>
            ) : (
              "No banked revenue yet this month, so concentration cannot be measured."
            )}
          </InsightCard>
          <InsightCard tone="neutral">
            <span className="font-medium text-neutral-200">Impact of hiring (forecast). </span>
            {view.hiringCostPence > 0 ? (
              <>
                Salaries and employer costs in this scenario total {fmtGBP(view.hiringCostPence)} over
                the horizon. Without those hires, projected ending cash would be{" "}
                {fmtGBP(endingCashNoHire)} instead of {fmtGBP(view.endingCashPence)}.
              </>
            ) : (
              "No salaries or employer costs are modelled in this scenario."
            )}
          </InsightCard>
        </div>
      </Section>

      {/* Monthly projection table */}
      <Section title="Monthly projection" subtitle="The full month-by-month forecast.">
        <TableShell
          head={[
            "Month",
            "Revenue",
            "Fees",
            "Subs",
            "Per-sale",
            "Committed",
            "Scenario +",
            "Total cost",
            "Op. profit",
            "Margin",
            "Net cash",
            "Cash bal.",
          ]}
        >
          {view.months.map((m) => (
            <Tr key={m.monthIndex}>
              <Td first>{m.label}</Td>
              <Td>{fmtGBP(m.totalRevenuePence)}</Td>
              <Td muted>{fmtGBP(m.feeRevenuePence)}</Td>
              <Td muted>{fmtGBP(m.subscriptionRevenuePence)}</Td>
              <Td muted>{fmtGBP(m.perSaleRevenuePence)}</Td>
              <Td muted>{fmtGBP(m.committedCostsPence)}</Td>
              <Td muted>{fmtGBP(m.scenarioCostsPence)}</Td>
              <Td>{fmtGBP(m.totalCostsPence)}</Td>
              <Td>
                <span className={m.operatingProfitPence < 0 ? "text-amber-400" : "text-emerald-400"}>
                  {fmtGBP(m.operatingProfitPence)}
                </span>
              </Td>
              <Td muted>{fmtPctOrDash(m.marginPct)}</Td>
              <Td muted>{fmtGBP(m.netCashFlowPence)}</Td>
              <Td>
                <span className={m.cashBalancePence < 0 ? "text-red-400" : ""}>
                  {fmtGBP(m.cashBalancePence)}
                </span>
              </Td>
            </Tr>
          ))}
        </TableShell>
        <p className="text-[11px] text-neutral-600">
          {fmtInt(view.months.length)} forecast months. Money entered as whole pounds; stored to the
          penny.
        </p>
      </Section>
    </div>
  );
}
