"use client";

// Command Centre → progression business → Billing: the per-sale (£5) charge-date
// control. Lists the business's brought-in sales, lets a superadmin set or defer
// which month each sale's £5 bills under, and locks anything already invoiced to
// Stripe. The only mutation on the business workspace; it calls the superadmin
// server action, which carries the real auth gate and the invoiced-null guard.

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setPerSaleChargeDateAction, type SetChargeDateResult } from "@/app/command/(protected)/businesses/[id]/actions";
import type { PerSaleChargeRow } from "@/lib/command/business-charges";

function fmtDay(iso: string): string {
  const d = new Date(`${iso}T12:00:00.000Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
}

type RowState = "not_set" | "dated" | "invoiced";
function rowState(r: PerSaleChargeRow): RowState {
  if (r.invoiced) return "invoiced";
  if (r.chargedAtISO) return "dated";
  return "not_set";
}

function StateTag({ state, iso }: { state: RowState; iso: string | null }) {
  if (state === "invoiced") {
    return <span className="inline-flex items-center rounded-full border border-neutral-700 px-2 py-0.5 text-[10px] font-semibold text-neutral-500">Invoiced, locked</span>;
  }
  if (state === "dated" && iso) {
    return <span className="inline-flex items-center rounded-full border border-blue-500/40 px-2 py-0.5 text-[10px] font-semibold text-blue-300">Bills {fmtDay(iso)}</span>;
  }
  return <span className="inline-flex items-center rounded-full border border-amber-500/40 px-2 py-0.5 text-[10px] font-semibold text-amber-300">No charge date</span>;
}

export default function PerSaleChargesPanel({
  businessId,
  businessName,
  rows,
}: {
  businessId: string;
  businessName: string;
  rows: PerSaleChargeRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dateISO, setDateISO] = useState<string>("");
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<SetChargeDateResult | null>(null);

  // Only sales not yet invoiced can be (re-)dated. Invoiced ones are committed.
  const editable = useMemo(() => rows.filter((r) => !r.invoiced), [rows]);
  const lockedCount = rows.length - editable.length;
  const allEditableSelected = editable.length > 0 && editable.every((r) => selected.has(r.id));

  function toggle(id: string) {
    setResult(null);
    setConfirming(false);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setResult(null);
    setConfirming(false);
    setSelected(allEditableSelected ? new Set() : new Set(editable.map((r) => r.id)));
  }

  function submit() {
    const saleIds = [...selected];
    startTransition(async () => {
      const res = await setPerSaleChargeDateAction({ businessId, saleIds, dateISO });
      setResult(res);
      setConfirming(false);
      if (res.ok) {
        setSelected(new Set());
        router.refresh();
      }
    });
  }

  const canSubmit = selected.size > 0 && /^\d{4}-\d{2}-\d{2}$/.test(dateISO) && !pending;

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 px-5 py-4">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-2">Per-sale charges</h2>
        <p className="text-sm text-neutral-600">No brought-in sales for {businessName}. This control only applies to sales imported on their behalf; organically added sales are charged when they&apos;re added.</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900/50 px-5 py-4">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">Per-sale charges</h2>
        <span className="text-xs text-neutral-500">{rows.length} brought-in {rows.length === 1 ? "sale" : "sales"}</span>
      </div>

      <p className="text-xs leading-relaxed text-neutral-500 mb-4">
        Brought-in sales carry no charge date, so their £5 never bills. Set a date to decide which monthly statement
        each £5 shows under. The nightly billing job then sends it to Stripe, where it rides {businessName}&apos;s next
        monthly invoice (invoices fall on the 1st). So to put these on the January bill, set the date to a January day
        and apply it in December, after the 1 December invoice has gone out. We&apos;ll skip anything already invoiced.
      </p>

      <div className="border border-neutral-800 rounded-lg overflow-hidden">
        <div className="flex items-center gap-3 border-b border-neutral-800 bg-neutral-900/60 px-3 py-2">
          <input
            type="checkbox"
            checked={allEditableSelected}
            onChange={toggleAll}
            disabled={editable.length === 0 || pending}
            className="h-4 w-4 rounded border-neutral-600 bg-neutral-800 accent-blue-600 disabled:opacity-40"
            aria-label="Select all datable sales"
          />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
            {selected.size > 0 ? `${selected.size} selected` : "Select sales"}
          </span>
        </div>
        <ul className="divide-y divide-neutral-800">
          {rows.map((r) => {
            const state = rowState(r);
            const locked = r.invoiced;
            return (
              <li key={r.id} className="flex items-center gap-3 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={selected.has(r.id)}
                  onChange={() => toggle(r.id)}
                  disabled={locked || pending}
                  className="h-4 w-4 rounded border-neutral-600 bg-neutral-800 accent-blue-600 disabled:opacity-30"
                  aria-label={`Select ${r.address}`}
                />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm truncate ${locked ? "text-neutral-500" : "text-neutral-200"}`}>{r.address}</p>
                  <p className="text-[11px] text-neutral-600 truncate">{r.agencyName}</p>
                </div>
                <StateTag state={state} iso={r.chargedAtISO} />
              </li>
            );
          })}
        </ul>
      </div>

      {lockedCount > 0 && (
        <p className="mt-2 text-[11px] text-neutral-600">
          {lockedCount} {lockedCount === 1 ? "sale is" : "sales are"} already invoiced and locked.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-neutral-800 pt-4">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Charge date</span>
          <input
            type="date"
            value={dateISO}
            onChange={(e) => { setDateISO(e.target.value); setResult(null); setConfirming(false); }}
            disabled={pending}
            className="rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-sm text-neutral-100 outline-none focus:border-blue-500 disabled:opacity-40"
          />
        </label>

        {!confirming ? (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={!canSubmit}
            className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Set charge date
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-400">
              Date {selected.size} {selected.size === 1 ? "sale" : "sales"} to {fmtDay(dateISO)}?
            </span>
            <button
              type="button"
              onClick={submit}
              disabled={pending}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-40"
            >
              {pending ? "Saving..." : "Confirm"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={pending}
              className="rounded-lg border border-neutral-700 px-3 py-1.5 text-sm text-neutral-300 transition-colors hover:bg-neutral-800 disabled:opacity-40"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {result && (
        result.ok ? (
          <p className="mt-3 text-xs text-emerald-400">
            Done. {result.updated} {result.updated === 1 ? "sale" : "sales"} now billing {fmtDay(dateISO)}.
          </p>
        ) : (
          <p className="mt-3 text-xs text-red-400">{result.error}</p>
        )
      )}
    </div>
  );
}
