"use client";

import { Fragment, useState } from "react";
import { Plus } from "lucide-react";
import { TableShell, Td, CardEmpty, fmtGBP } from "@/components/command/ui/primitives";
import { ExpenseEditor } from "@/components/command/costs/ExpenseEditor";
import { ExpenseDetailPanel } from "@/components/command/costs/ExpenseDetailPanel";
import type { ExpenseRow, CategoryDto, SupplierDto } from "@/lib/command/costs/service";

const FREQ_LABEL: Record<ExpenseRow["frequency"], string> = {
  one_off: "One-off",
  monthly: "Monthly",
  quarterly: "Quarterly",
  annual: "Annual",
};
const VAT_LABEL: Record<ExpenseRow["vatTreatment"], string> = {
  none: "None",
  standard: "20%",
  reduced: "5%",
  zero: "Zero",
  exempt: "Exempt",
  reverse_charge: "RC",
};

function fmtDue(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" });
}

function Chip({ children, tone }: { children: React.ReactNode; tone: "good" | "watch" | "muted" }) {
  const cls =
    tone === "good"
      ? "bg-emerald-500/10 text-emerald-300"
      : tone === "watch"
        ? "bg-amber-500/10 text-amber-300"
        : "bg-neutral-700/30 text-neutral-400";
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${cls}`}>{children}</span>;
}

const HEAD = ["Expense", "Category", "Provider", "Frequency", "Type", "Per month", "Next due", "VAT", "Basis"];

export function ExpenseTable({
  expenses,
  categories,
  suppliers,
}: {
  expenses: ExpenseRow[];
  categories: CategoryDto[];
  suppliers: SupplierDto[];
}) {
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-neutral-500">
          {expenses.length} {expenses.length === 1 ? "expense" : "expenses"}
        </p>
        {!adding && (
          <button
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-2 rounded-md bg-[#2563eb] px-3.5 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#1d4ed8]"
          >
            <Plus size={15} /> Add expense
          </button>
        )}
      </div>

      {adding && (
        <div className="rounded-xl border border-[#262626] bg-[#111111] p-4">
          <h3 className="mb-3 text-[13px] font-semibold text-neutral-200">New expense</h3>
          <ExpenseEditor
            expense={null}
            categories={categories}
            suppliers={suppliers}
            onDone={() => setAdding(false)}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}

      {expenses.length === 0 ? (
        <CardEmpty>No expenses match these filters.</CardEmpty>
      ) : (
        <TableShell head={HEAD}>
          {expenses.map((e) => (
            <Fragment key={e.id}>
              <tr
                onClick={() => setOpen(open === e.id ? null : e.id)}
                className={`cursor-pointer border-b border-neutral-900 transition-colors hover:bg-neutral-800/30 ${
                  open === e.id ? "bg-neutral-800/20" : ""
                }`}
              >
                <Td first>
                  <span className="font-medium text-neutral-100">{e.name}</span>
                  {e.scalesWithVolume && <span className="ml-2 text-[10px] text-blue-400">scales</span>}
                </Td>
                <Td muted={!e.categoryName}>
                  {e.categoryName ? (
                    <span className="inline-flex items-center gap-1.5">
                      {e.categoryColor && (
                        <span className="inline-block h-2 w-2 rounded-full" style={{ background: e.categoryColor }} />
                      )}
                      {e.categoryName}
                    </span>
                  ) : (
                    "—"
                  )}
                </Td>
                <Td muted={!e.supplierName}>{e.supplierName ?? "—"}</Td>
                <Td>{FREQ_LABEL[e.frequency]}</Td>
                <Td>{e.costType === "fixed" ? "Fixed" : "Variable"}</Td>
                <Td>{fmtGBP(e.monthlyEquivPence)}</Td>
                <Td muted={!e.nextDueDate}>{fmtDue(e.nextDueDate)}</Td>
                <Td>{VAT_LABEL[e.vatTreatment]}</Td>
                <Td>
                  <span className="inline-flex items-center gap-1">
                    <Chip tone={e.thisMonthBasis === "actual" ? "good" : "watch"}>{e.thisMonthBasis}</Chip>
                    {e.source === "auto" && <Chip tone="muted">auto</Chip>}
                  </span>
                </Td>
              </tr>
              {open === e.id && (
                <tr>
                  <td colSpan={HEAD.length} className="p-0">
                    <ExpenseDetailPanel
                      expense={e}
                      categories={categories}
                      suppliers={suppliers}
                      onClose={() => setOpen(null)}
                    />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </TableShell>
      )}
    </div>
  );
}
