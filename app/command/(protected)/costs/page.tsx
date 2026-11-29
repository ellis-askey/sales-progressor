import { ParamTabs } from "@/components/command/ui/primitives";
import { getDashboard, listExpenses, getTaxonomy, type ExpenseFilters } from "@/lib/command/costs/service";
import { CostsDashboardView } from "@/components/command/costs/Dashboard";
import { ExpenseFiltersBar } from "@/components/command/costs/ExpenseFilters";
import { ExpenseTable } from "@/components/command/costs/ExpenseTable";
import { BudgetEditor } from "@/components/command/costs/BudgetEditor";
import { TaxonomyManager } from "@/components/command/costs/TaxonomyManager";

// Costs & Expenditure workspace (Command Centre business-ops). Superadmin-gated
// by the /command/(protected) layout. Four tabs over one data service:
//   overview  — dashboard (spend, trend, budgets, renewals, revenue-vs-cost, scaling)
//   expenses  — the filterable expense list with inline add / edit
//   budgets   — set the monthly budget (overall + per category)
//   setup     — manage categories & providers
// Only the active tab's loaders run per request.

export const dynamic = "force-dynamic";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "expenses", label: "Expenses" },
  { key: "budgets", label: "Budgets" },
  { key: "setup", label: "Categories & providers" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default async function CostsWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    categoryId?: string;
    supplierId?: string;
    costType?: string;
    frequency?: string;
    status?: string;
    q?: string;
  }>;
}) {
  const sp = await searchParams;
  const active: Tab = (TABS.some((t) => t.key === sp.tab) ? sp.tab : "overview") as Tab;
  const hrefFor = (key: string) => `/command/costs?tab=${key}`;

  const filters: ExpenseFilters = {
    categoryId: sp.categoryId,
    supplierId: sp.supplierId,
    costType: sp.costType,
    frequency: sp.frequency,
    status: sp.status,
    q: sp.q,
  };

  const [dashboard, expensesList, taxonomy] = await Promise.all([
    active === "overview" ? getDashboard() : null,
    active === "expenses" ? listExpenses(filters) : null,
    active === "expenses" || active === "setup" ? getTaxonomy() : active === "budgets" ? getTaxonomy() : null,
  ]);

  const budgetDashboard = active === "budgets" ? await getDashboard() : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-100">Costs &amp; expenditure</h1>
        <p className="mt-1 text-[13px] text-neutral-500">
          Every business cost in one place — tracked against revenue, budgets and platform scale.
        </p>
      </div>

      <ParamTabs options={[...TABS]} active={active} hrefFor={hrefFor} />

      {active === "overview" && dashboard && <CostsDashboardView data={dashboard} />}

      {active === "expenses" && expensesList && taxonomy && (
        <div className="space-y-4">
          <ExpenseFiltersBar
            categories={taxonomy.categories}
            suppliers={taxonomy.suppliers}
            current={filters}
          />
          <ExpenseTable
            expenses={expensesList}
            categories={taxonomy.categories}
            suppliers={taxonomy.suppliers}
          />
        </div>
      )}

      {active === "budgets" && budgetDashboard && (
        <BudgetEditor month={budgetDashboard.month} lines={budgetDashboard.budgets} />
      )}

      {active === "setup" && taxonomy && (
        <TaxonomyManager categories={taxonomy.categories} suppliers={taxonomy.suppliers} />
      )}
    </div>
  );
}
