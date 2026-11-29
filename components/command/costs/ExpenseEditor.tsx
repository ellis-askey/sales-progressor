"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createExpenseAction, updateExpenseAction } from "@/app/command/(protected)/costs/actions";
import type { ExpenseRow, CategoryDto, SupplierDto, ExpenseInput } from "@/lib/command/costs/service";

const inputCls =
  "w-full rounded-md border border-[#2e2e2e] bg-[#0a0a0a] px-3 py-2 text-[13px] text-neutral-200 placeholder:text-neutral-600 focus:border-[#2563eb] focus:outline-none";
const dateCls = `${inputCls} [color-scheme:dark]`;
const labelCls = "block text-[11px] font-medium uppercase tracking-wide text-neutral-500 mb-1.5";
const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-md bg-[#2563eb] px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#1d4ed8] disabled:opacity-50";
const btnSecondary =
  "inline-flex items-center justify-center rounded-md bg-[#1a1a1a] px-3 py-2 text-[13px] font-medium text-neutral-300 transition-colors hover:bg-[#222]";

const VAT_OPTIONS: { value: ExpenseInput["vatTreatment"]; label: string }[] = [
  { value: "none", label: "No VAT" },
  { value: "standard", label: "Standard (20%)" },
  { value: "reduced", label: "Reduced (5%)" },
  { value: "zero", label: "Zero-rated" },
  { value: "exempt", label: "Exempt" },
  { value: "reverse_charge", label: "Reverse charge" },
];

function toMajor(pence: number): string {
  return (pence / 100).toFixed(2);
}

export function ExpenseEditor({
  expense,
  categories,
  suppliers,
  onDone,
  onCancel,
}: {
  expense: ExpenseRow | null;
  categories: CategoryDto[];
  suppliers: SupplierDto[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState(expense?.name ?? "");
  const [description, setDescription] = useState(expense?.description ?? "");
  const [categoryId, setCategoryId] = useState(expense?.categoryId ?? "");
  const [supplierId, setSupplierId] = useState(expense?.supplierId ?? "");
  const [costType, setCostType] = useState<ExpenseInput["costType"]>(expense?.costType ?? "fixed");
  const [frequency, setFrequency] = useState<ExpenseInput["frequency"]>(expense?.frequency ?? "monthly");
  const [currency, setCurrency] = useState(expense?.currency ?? "GBP");
  const [amountMajor, setAmountMajor] = useState(expense ? toMajor(expense.amountMinor) : "");
  const [gbpMajor, setGbpMajor] = useState(expense ? toMajor(expense.amountGbpPence) : "");
  const [vatTreatment, setVatTreatment] = useState<ExpenseInput["vatTreatment"]>(expense?.vatTreatment ?? "none");
  const [amountIncludesVat, setAmountIncludesVat] = useState(expense?.amountIncludesVat ?? true);
  const [source, setSource] = useState<ExpenseInput["source"]>(expense?.source ?? "manual");
  const [basis, setBasis] = useState<ExpenseInput["basis"]>(expense?.basis ?? "actual");
  const [startDate, setStartDate] = useState(expense?.startDate ?? "");
  const [nextDueDate, setNextDueDate] = useState(expense?.nextDueDate ?? "");
  const [cancellationDate, setCancellationDate] = useState(expense?.cancellationDate ?? "");
  const [scalesWithVolume, setScalesWithVolume] = useState(expense?.scalesWithVolume ?? false);
  const [notes, setNotes] = useState(expense?.notes ?? "");

  const isGbp = currency.trim().toUpperCase() === "GBP";

  const submit = () => {
    setError(null);
    if (!name.trim()) {
      setError("A name is required.");
      return;
    }
    const amountMinor = Math.round(parseFloat(amountMajor || "0") * 100);
    if (!Number.isFinite(amountMinor) || amountMinor < 0) {
      setError("Enter a valid amount.");
      return;
    }
    const amountGbpPence = isGbp ? amountMinor : Math.round(parseFloat(gbpMajor || "0") * 100);
    const fxRate = isGbp ? null : amountMinor > 0 ? amountGbpPence / amountMinor : null;

    const input: ExpenseInput = {
      name: name.trim(),
      description: description.trim() || null,
      categoryId: categoryId || null,
      supplierId: supplierId || null,
      costType,
      frequency,
      amountMinor,
      currency: currency.trim().toUpperCase() || "GBP",
      amountGbpPence,
      fxRate,
      vatTreatment,
      amountIncludesVat,
      source,
      basis,
      startDate: startDate || null,
      cancellationDate: cancellationDate || null,
      nextDueDate: nextDueDate || null,
      scalesWithVolume,
      notes: notes.trim() || null,
    };

    start(async () => {
      const res = expense
        ? await updateExpenseAction(expense.id, input)
        : await createExpenseAction(input);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.refresh();
      onDone();
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <label className={labelCls}>Name</label>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Vercel Pro" />
        </div>

        <div className="md:col-span-2">
          <label className={labelCls}>Description</label>
          <input
            className={inputCls}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional"
          />
        </div>

        <div>
          <label className={labelCls}>Category</label>
          <select className={inputCls} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Uncategorised</option>
            {categories
              .filter((c) => !c.archived || c.id === categoryId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label className={labelCls}>Provider</label>
          <select className={inputCls} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">No provider</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelCls}>Cost type</label>
          <select className={inputCls} value={costType} onChange={(e) => setCostType(e.target.value as ExpenseInput["costType"])}>
            <option value="fixed">Fixed</option>
            <option value="variable">Variable</option>
          </select>
        </div>

        <div>
          <label className={labelCls}>Frequency</label>
          <select
            className={inputCls}
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as ExpenseInput["frequency"])}
          >
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="annual">Annual</option>
            <option value="one_off">One-off</option>
          </select>
        </div>

        <div>
          <label className={labelCls}>Currency</label>
          <input
            className={inputCls}
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            placeholder="GBP"
            maxLength={3}
          />
        </div>

        <div>
          <label className={labelCls}>Amount ({currency.trim().toUpperCase() || "GBP"})</label>
          <input
            className={inputCls}
            value={amountMajor}
            onChange={(e) => setAmountMajor(e.target.value)}
            inputMode="decimal"
            placeholder="0.00"
          />
        </div>

        {!isGbp && (
          <div>
            <label className={labelCls}>GBP equivalent (£)</label>
            <input
              className={inputCls}
              value={gbpMajor}
              onChange={(e) => setGbpMajor(e.target.value)}
              inputMode="decimal"
              placeholder="0.00"
            />
          </div>
        )}

        <div>
          <label className={labelCls}>VAT treatment</label>
          <select
            className={inputCls}
            value={vatTreatment}
            onChange={(e) => setVatTreatment(e.target.value as ExpenseInput["vatTreatment"])}
          >
            {VAT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelCls}>Source</label>
          <select className={inputCls} value={source} onChange={(e) => setSource(e.target.value as ExpenseInput["source"])}>
            <option value="manual">Manually entered</option>
            <option value="auto">Auto-populated</option>
          </select>
        </div>

        <div>
          <label className={labelCls}>Basis</label>
          <select className={inputCls} value={basis} onChange={(e) => setBasis(e.target.value as ExpenseInput["basis"])}>
            <option value="actual">Actual (confirmed)</option>
            <option value="estimated">Estimated</option>
          </select>
        </div>

        <div>
          <label className={labelCls}>Start date</label>
          <input type="date" className={dateCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </div>

        <div>
          <label className={labelCls}>Next due / renewal</label>
          <input type="date" className={dateCls} value={nextDueDate} onChange={(e) => setNextDueDate(e.target.value)} />
        </div>

        <div>
          <label className={labelCls}>Cancellation date</label>
          <input
            type="date"
            className={dateCls}
            value={cancellationDate}
            onChange={(e) => setCancellationDate(e.target.value)}
          />
        </div>

        <div className="flex items-end gap-4 md:col-span-2">
          <label className="flex items-center gap-2 text-[13px] text-neutral-300">
            <input
              type="checkbox"
              checked={amountIncludesVat}
              onChange={(e) => setAmountIncludesVat(e.target.checked)}
              className="accent-[#2563eb]"
            />
            Amount includes VAT
          </label>
          <label className="flex items-center gap-2 text-[13px] text-neutral-300">
            <input
              type="checkbox"
              checked={scalesWithVolume}
              onChange={(e) => setScalesWithVolume(e.target.checked)}
              className="accent-[#2563eb]"
            />
            Scales with platform volume
          </label>
        </div>

        <div className="md:col-span-2">
          <label className={labelCls}>Notes</label>
          <textarea
            className={`${inputCls} min-h-[60px]`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional"
          />
        </div>
      </div>

      {error && <p className="text-[12px] text-red-400">{error}</p>}

      <div className="flex items-center gap-2">
        <button className={btnPrimary} onClick={submit} disabled={pending}>
          {pending && <Loader2 size={14} className="animate-spin" />}
          {expense ? "Save changes" : "Add expense"}
        </button>
        <button className={btnSecondary} onClick={onCancel} disabled={pending}>
          Cancel
        </button>
      </div>
    </div>
  );
}
