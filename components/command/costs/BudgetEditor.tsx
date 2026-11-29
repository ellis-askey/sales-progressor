"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Check, Trash2 } from "lucide-react";
import { Section, TableShell, Td, fmtGBP } from "@/components/command/ui/primitives";
import { setBudgetAction, removeBudgetAction } from "@/app/command/(protected)/costs/actions";
import type { BudgetLineDto } from "@/lib/command/costs/service";

const inputCls =
  "w-28 rounded-md border border-[#2e2e2e] bg-[#0a0a0a] px-2.5 py-1.5 text-right text-[13px] tabular-nums text-neutral-200 placeholder:text-neutral-600 focus:border-[#2563eb] focus:outline-none";
const btnSmall =
  "inline-flex items-center justify-center gap-1 rounded-md bg-[#1a1a1a] px-2.5 py-1.5 text-[12px] font-medium text-neutral-300 transition-colors hover:bg-[#222] disabled:opacity-50";

function toMajor(pence: number | null): string {
  return pence == null ? "" : (pence / 100).toFixed(0);
}

export function BudgetEditor({ month, lines }: { month: string; lines: BudgetLineDto[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(lines.map((l) => [l.key, toMajor(l.budgetPence)])),
  );

  const monthLabel = new Date(month).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  const save = (line: BudgetLineDto) => {
    setError(null);
    const raw = values[line.key] ?? "";
    const amountPence = Math.round(parseFloat(raw || "0") * 100);
    if (!Number.isFinite(amountPence) || amountPence < 0) {
      setError("Enter a valid budget amount.");
      return;
    }
    setSavingKey(line.key);
    start(async () => {
      const res = await setBudgetAction({
        month,
        categoryId: line.key === "__overall__" ? null : line.key,
        amountPence,
      });
      setSavingKey(null);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  };

  const remove = (line: BudgetLineDto) => {
    if (!line.budgetId) return;
    setError(null);
    setSavingKey(line.key);
    start(async () => {
      const res = await removeBudgetAction(line.budgetId!);
      setSavingKey(null);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setValues((v) => ({ ...v, [line.key]: "" }));
      router.refresh();
    });
  };

  return (
    <Section
      title="Monthly budgets"
      subtitle={`Set the budget for ${monthLabel}. Amounts in whole pounds; leave blank for no budget.`}
    >
      {error && <p className="mb-2 text-[12px] text-red-400">{error}</p>}
      <TableShell head={["Scope", "Actual", "Budget (£)", ""]}>
        {lines.map((line) => {
          const busy = pending && savingKey === line.key;
          return (
            <tr key={line.key} className="border-b border-neutral-900 last:border-0">
              <Td first>
                <span className="inline-flex items-center gap-1.5">
                  {line.color && <span className="inline-block h-2 w-2 rounded-full" style={{ background: line.color }} />}
                  {line.label}
                </span>
              </Td>
              <Td>{fmtGBP(line.actualPence)}</Td>
              <Td>
                <input
                  className={inputCls}
                  value={values[line.key] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [line.key]: e.target.value }))}
                  inputMode="numeric"
                  placeholder="—"
                />
              </Td>
              <Td>
                <span className="inline-flex items-center justify-end gap-1.5">
                  <button className={btnSmall} onClick={() => save(line)} disabled={busy}>
                    {busy ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Save
                  </button>
                  {line.budgetId && (
                    <button
                      className={btnSmall}
                      onClick={() => remove(line)}
                      disabled={busy}
                      aria-label="Remove budget"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </span>
              </Td>
            </tr>
          );
        })}
      </TableShell>
    </Section>
  );
}
