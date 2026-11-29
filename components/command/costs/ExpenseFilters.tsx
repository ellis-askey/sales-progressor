"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { FilterSelect } from "@/components/command/shared/FilterSelect";
import type { CategoryDto, SupplierDto, ExpenseFilters } from "@/lib/command/costs/service";

const inputCls =
  "w-full rounded-md border border-[#2e2e2e] bg-[#0a0a0a] pl-8 pr-3 py-1.5 text-[13px] text-neutral-200 placeholder:text-neutral-600 focus:border-[#2563eb] focus:outline-none";

const UNCATEGORISED = "__uncategorised__";

// Builds an href that preserves the other active filters while changing one key.
function hrefWith(current: ExpenseFilters, key: string, value: string): string {
  const p = new URLSearchParams();
  p.set("tab", "expenses");
  const merged: Record<string, string | undefined> = {
    categoryId: current.categoryId,
    supplierId: current.supplierId,
    costType: current.costType,
    frequency: current.frequency,
    status: current.status,
    q: current.q,
    [key]: value,
  };
  for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
  return `/command/costs?${p.toString()}`;
}

export function ExpenseFiltersBar({
  categories,
  suppliers,
  current,
}: {
  categories: CategoryDto[];
  suppliers: SupplierDto[];
  current: ExpenseFilters;
}) {
  const router = useRouter();
  const [q, setQ] = useState(current.q ?? "");

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(hrefWith(current, "q", q.trim()));
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#262626] bg-[#111111] px-4 py-3">
      <form onSubmit={submitSearch} className="relative">
        <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search expenses…"
          aria-label="Search expenses"
          className={inputCls}
          style={{ width: 200 }}
        />
      </form>

      <FilterSelect
        label="Category"
        current={current.categoryId ?? ""}
        options={[
          { value: "", label: "All categories", href: hrefWith(current, "categoryId", "") },
          { value: UNCATEGORISED, label: "Uncategorised", href: hrefWith(current, "categoryId", UNCATEGORISED) },
          ...categories.map((c) => ({
            value: c.id,
            label: c.name,
            href: hrefWith(current, "categoryId", c.id),
          })),
        ]}
      />

      <FilterSelect
        label="Provider"
        current={current.supplierId ?? ""}
        options={[
          { value: "", label: "All providers", href: hrefWith(current, "supplierId", "") },
          ...suppliers.map((s) => ({
            value: s.id,
            label: s.name,
            href: hrefWith(current, "supplierId", s.id),
          })),
        ]}
      />

      <FilterSelect
        label="Type"
        current={current.costType ?? ""}
        options={[
          { value: "", label: "All types", href: hrefWith(current, "costType", "") },
          { value: "fixed", label: "Fixed", href: hrefWith(current, "costType", "fixed") },
          { value: "variable", label: "Variable", href: hrefWith(current, "costType", "variable") },
        ]}
      />

      <FilterSelect
        label="Frequency"
        current={current.frequency ?? ""}
        options={[
          { value: "", label: "All frequencies", href: hrefWith(current, "frequency", "") },
          { value: "monthly", label: "Monthly", href: hrefWith(current, "frequency", "monthly") },
          { value: "quarterly", label: "Quarterly", href: hrefWith(current, "frequency", "quarterly") },
          { value: "annual", label: "Annual", href: hrefWith(current, "frequency", "annual") },
          { value: "one_off", label: "One-off", href: hrefWith(current, "frequency", "one_off") },
        ]}
      />

      <FilterSelect
        label="Status"
        current={current.status ?? "active"}
        options={[
          { value: "active", label: "Active", href: hrefWith(current, "status", "active") },
          { value: "archived", label: "Archived", href: hrefWith(current, "status", "archived") },
          { value: "all", label: "All", href: hrefWith(current, "status", "all") },
        ]}
      />
    </div>
  );
}
