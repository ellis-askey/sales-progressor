"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2, Pencil, Archive, RotateCcw } from "lucide-react";
import { ExpenseEditor } from "@/components/command/costs/ExpenseEditor";
import { fmtGBP } from "@/components/command/ui/primitives";
import {
  recordPriceChangeAction,
  logPaymentAction,
  removePaymentAction,
  addDocumentAction,
  removeDocumentAction,
  setExpenseArchivedAction,
} from "@/app/command/(protected)/costs/actions";
import type { ExpenseRow, CategoryDto, SupplierDto } from "@/lib/command/costs/service";

const inputCls =
  "w-full rounded-md border border-[#2e2e2e] bg-[#0a0a0a] px-3 py-2 text-[13px] text-neutral-200 placeholder:text-neutral-600 focus:border-[#2563eb] focus:outline-none";
const dateCls = `${inputCls} [color-scheme:dark]`;
const labelCls = "block text-[11px] font-medium uppercase tracking-wide text-neutral-500 mb-1.5";
const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-md bg-[#2563eb] px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#1d4ed8] disabled:opacity-50";
const btnSecondary =
  "inline-flex items-center justify-center gap-1.5 rounded-md bg-[#1a1a1a] px-3 py-2 text-[13px] font-medium text-neutral-300 transition-colors hover:bg-[#222]";

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function PanelSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-[#262626] bg-[#0d0d0d] p-3.5">
      <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{title}</h4>
      {children}
    </div>
  );
}

export function ExpenseDetailPanel({
  expense,
  categories,
  suppliers,
  onClose,
}: {
  expense: ExpenseRow;
  categories: CategoryDto[];
  suppliers: SupplierDto[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Price change form
  const [priceOpen, setPriceOpen] = useState(false);
  const isGbp = expense.currency.trim().toUpperCase() === "GBP";
  const [priceMajor, setPriceMajor] = useState("");
  const [priceGbpMajor, setPriceGbpMajor] = useState("");
  const [priceFrom, setPriceFrom] = useState("");
  const [priceNote, setPriceNote] = useState("");

  // Payment form
  const [payOpen, setPayOpen] = useState(false);
  const [payMajor, setPayMajor] = useState("");
  const [payDate, setPayDate] = useState("");
  const [payBasis, setPayBasis] = useState<"actual" | "estimated">("actual");
  const [payNote, setPayNote] = useState("");

  // Document form
  const [docOpen, setDocOpen] = useState(false);
  const [docName, setDocName] = useState("");
  const [docRef, setDocRef] = useState("");

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) => {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.refresh();
      after?.();
    });
  };

  const submitPrice = () => {
    const amountMinor = Math.round(parseFloat(priceMajor || "0") * 100);
    if (!amountMinor || amountMinor < 0) {
      setError("Enter a valid new price.");
      return;
    }
    const amountGbpPence = isGbp ? amountMinor : Math.round(parseFloat(priceGbpMajor || "0") * 100);
    const fxRate = isGbp ? null : amountMinor > 0 ? amountGbpPence / amountMinor : null;
    run(
      () =>
        recordPriceChangeAction(expense.id, {
          amountMinor,
          currency: expense.currency,
          amountGbpPence,
          fxRate,
          effectiveFrom: priceFrom || new Date().toISOString().slice(0, 10),
          note: priceNote.trim() || null,
        }),
      () => {
        setPriceOpen(false);
        setPriceMajor("");
        setPriceGbpMajor("");
        setPriceNote("");
      },
    );
  };

  const submitPayment = () => {
    const pence = Math.round(parseFloat(payMajor || "0") * 100);
    if (!pence || pence < 0) {
      setError("Enter a valid payment amount.");
      return;
    }
    run(
      () =>
        logPaymentAction(expense.id, {
          paidOn: payDate || new Date().toISOString().slice(0, 10),
          amountMinor: pence,
          currency: "GBP",
          amountGbpPence: pence,
          basis: payBasis,
          note: payNote.trim() || null,
        }),
      () => {
        setPayOpen(false);
        setPayMajor("");
        setPayNote("");
      },
    );
  };

  const submitDoc = () => {
    if (!docName.trim()) {
      setError("A filename is required.");
      return;
    }
    run(
      () =>
        addDocumentAction(expense.id, {
          filename: docName.trim(),
          storagePath: docRef.trim() || docName.trim(),
        }),
      () => {
        setDocOpen(false);
        setDocName("");
        setDocRef("");
      },
    );
  };

  return (
    <div className="space-y-4 border-t border-[#262626] bg-[#0a0a0a] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button className={btnSecondary} onClick={() => setEditing((v) => !v)} disabled={pending}>
            <Pencil size={13} /> {editing ? "Close editor" : "Edit details"}
          </button>
          {expense.status === "active" ? (
            <button
              className={btnSecondary}
              disabled={pending}
              onClick={() => run(() => setExpenseArchivedAction(expense.id, true), onClose)}
            >
              <Archive size={13} /> Archive
            </button>
          ) : (
            <button
              className={btnSecondary}
              disabled={pending}
              onClick={() => run(() => setExpenseArchivedAction(expense.id, false))}
            >
              <RotateCcw size={13} /> Restore
            </button>
          )}
        </div>
        {pending && <Loader2 size={15} className="animate-spin text-neutral-500" />}
      </div>

      {error && <p className="text-[12px] text-red-400">{error}</p>}

      {editing && (
        <PanelSection title="Edit details">
          <ExpenseEditor
            expense={expense}
            categories={categories}
            suppliers={suppliers}
            onDone={() => setEditing(false)}
            onCancel={() => setEditing(false)}
          />
        </PanelSection>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Price history */}
        <PanelSection title="Price history">
          <div className="space-y-1.5">
            {expense.prices.length === 0 ? (
              <p className="text-[12px] text-neutral-600">No price history.</p>
            ) : (
              expense.prices.map((p) => (
                <div key={p.id} className="flex items-center justify-between text-[12px]">
                  <span className="text-neutral-400">
                    {fmtDate(p.effectiveFrom)}
                    {p.effectiveTo ? ` → ${fmtDate(p.effectiveTo)}` : " → now"}
                  </span>
                  <span className="tabular-nums text-neutral-200">{fmtGBP(p.amountGbpPence)}</span>
                </div>
              ))
            )}
          </div>
          {priceOpen ? (
            <div className="mt-3 space-y-2">
              <div>
                <label className={labelCls}>New price ({expense.currency})</label>
                <input className={inputCls} value={priceMajor} onChange={(e) => setPriceMajor(e.target.value)} inputMode="decimal" placeholder="0.00" />
              </div>
              {!isGbp && (
                <div>
                  <label className={labelCls}>GBP equivalent (£)</label>
                  <input className={inputCls} value={priceGbpMajor} onChange={(e) => setPriceGbpMajor(e.target.value)} inputMode="decimal" placeholder="0.00" />
                </div>
              )}
              <div>
                <label className={labelCls}>Effective from</label>
                <input type="date" className={dateCls} value={priceFrom} onChange={(e) => setPriceFrom(e.target.value)} />
              </div>
              <div>
                <label className={labelCls}>Note</label>
                <input className={inputCls} value={priceNote} onChange={(e) => setPriceNote(e.target.value)} placeholder="Optional" />
              </div>
              <div className="flex gap-2">
                <button className={btnPrimary} onClick={submitPrice} disabled={pending}>
                  Record change
                </button>
                <button className={btnSecondary} onClick={() => setPriceOpen(false)} disabled={pending}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button className={`${btnSecondary} mt-3`} onClick={() => setPriceOpen(true)} disabled={pending}>
              <Plus size={13} /> Record price change
            </button>
          )}
        </PanelSection>

        {/* Payments */}
        <PanelSection title="Logged payments">
          <div className="space-y-1.5">
            {expense.payments.length === 0 ? (
              <p className="text-[12px] text-neutral-600">No payments logged.</p>
            ) : (
              expense.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-neutral-400">{fmtDate(p.paidOn)}</span>
                  <span className="flex items-center gap-2">
                    <span className="tabular-nums text-neutral-200">{fmtGBP(p.amountGbpPence)}</span>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] ${p.basis === "actual" ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}>
                      {p.basis}
                    </span>
                    <button
                      className="text-neutral-600 hover:text-red-400"
                      disabled={pending}
                      onClick={() => run(() => removePaymentAction(p.id))}
                      aria-label="Remove payment"
                    >
                      <Trash2 size={13} />
                    </button>
                  </span>
                </div>
              ))
            )}
          </div>
          {payOpen ? (
            <div className="mt-3 space-y-2">
              <div>
                <label className={labelCls}>Amount (£)</label>
                <input className={inputCls} value={payMajor} onChange={(e) => setPayMajor(e.target.value)} inputMode="decimal" placeholder="0.00" />
              </div>
              <div>
                <label className={labelCls}>Paid on</label>
                <input type="date" className={dateCls} value={payDate} onChange={(e) => setPayDate(e.target.value)} />
              </div>
              <div>
                <label className={labelCls}>Basis</label>
                <select className={inputCls} value={payBasis} onChange={(e) => setPayBasis(e.target.value as "actual" | "estimated")}>
                  <option value="actual">Actual (confirmed)</option>
                  <option value="estimated">Estimated</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Note</label>
                <input className={inputCls} value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Optional" />
              </div>
              <div className="flex gap-2">
                <button className={btnPrimary} onClick={submitPayment} disabled={pending}>
                  Log payment
                </button>
                <button className={btnSecondary} onClick={() => setPayOpen(false)} disabled={pending}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button className={`${btnSecondary} mt-3`} onClick={() => setPayOpen(true)} disabled={pending}>
              <Plus size={13} /> Log payment
            </button>
          )}
        </PanelSection>

        {/* Documents */}
        <PanelSection title="Documents">
          <div className="space-y-1.5">
            {expense.documents.length === 0 ? (
              <p className="text-[12px] text-neutral-600">No documents referenced.</p>
            ) : (
              expense.documents.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="truncate text-neutral-300" title={d.storagePath}>
                    {d.filename}
                  </span>
                  <button
                    className="text-neutral-600 hover:text-red-400"
                    disabled={pending}
                    onClick={() => run(() => removeDocumentAction(d.id))}
                    aria-label="Remove document"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))
            )}
          </div>
          <p className="mt-2 text-[11px] text-neutral-600">
            Reference only — file upload to storage is not wired up yet.
          </p>
          {docOpen ? (
            <div className="mt-3 space-y-2">
              <div>
                <label className={labelCls}>Filename</label>
                <input className={inputCls} value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="invoice-2026-03.pdf" />
              </div>
              <div>
                <label className={labelCls}>Reference / location</label>
                <input className={inputCls} value={docRef} onChange={(e) => setDocRef(e.target.value)} placeholder="Drive link or path (optional)" />
              </div>
              <div className="flex gap-2">
                <button className={btnPrimary} onClick={submitDoc} disabled={pending}>
                  Add reference
                </button>
                <button className={btnSecondary} onClick={() => setDocOpen(false)} disabled={pending}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button className={`${btnSecondary} mt-3`} onClick={() => setDocOpen(true)} disabled={pending}>
              <Plus size={13} /> Add document reference
            </button>
          )}
        </PanelSection>
      </div>
    </div>
  );
}
