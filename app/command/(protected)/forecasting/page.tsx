import {
  listScenarios,
  seedActuals,
  assembleForecastView,
  type ScenarioRecord,
  type ForecastView,
} from "@/lib/command/forecasting/service";
import { ForecastWorkspace } from "@/components/command/forecasting/ForecastWorkspace";

// Financial Forecasting workspace (Command Centre business operating system).
// Scenario planning on top of the shared forecasting engine: committed costs
// from the Costs workspace + per-month scenario assumptions → revenue, profit,
// cash runway and break-even. Everything here is a FORECAST; the only live
// actuals are the seed figures, which are labelled as such.
//
// The page is the data boundary: it loads scenarios + live seed actuals and
// computes the first scenario's view server-side (no-JS first paint). All
// further interactivity (editing, live recompute, comparison) runs through the
// server actions, which recompute on businessDb — the client never touches the
// engine.

export const dynamic = "force-dynamic";

export default async function ForecastingPage({
  searchParams,
}: {
  searchParams: Promise<{ scenario?: string }>;
}) {
  const sp = await searchParams;
  const [scenarios, seed] = await Promise.all([listScenarios(true), seedActuals()]);

  const active = scenarios.filter((s) => !s.archived);
  const selected: ScenarioRecord | undefined =
    active.find((s) => s.id === sp.scenario) ?? active[0];

  let initialView: ForecastView | null = null;
  if (selected) {
    initialView = await assembleForecastView({
      startMonth: new Date(selected.startMonthIso),
      horizonMonths: selected.horizonMonths,
      openingCashPence: selected.openingCashPence,
      assumptions: selected.assumptions,
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-100">Financial forecasting</h1>
        <p className="text-[13px] text-neutral-500 mt-1 max-w-2xl">
          Model revenue, profit and cash runway under different assumptions. Every figure here is a
          forecast built from your scenario inputs and the committed costs already in the Costs
          workspace.
        </p>
      </div>

      <ForecastWorkspace
        scenarios={scenarios}
        initialSelectedId={selected?.id ?? null}
        initialView={initialView}
        seed={seed}
      />
    </div>
  );
}
