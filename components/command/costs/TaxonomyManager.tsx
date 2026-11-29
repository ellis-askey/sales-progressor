"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Pencil, Archive, RotateCcw, Trash2, Check, X } from "lucide-react";
import { Section } from "@/components/command/ui/primitives";
import {
  createCategoryAction,
  updateCategoryAction,
  setCategoryArchivedAction,
  createSupplierAction,
  updateSupplierAction,
  removeSupplierAction,
} from "@/app/command/(protected)/costs/actions";
import type { CategoryDto, SupplierDto } from "@/lib/command/costs/service";

const inputCls =
  "w-full rounded-md border border-[#2e2e2e] bg-[#0a0a0a] px-3 py-2 text-[13px] text-neutral-200 placeholder:text-neutral-600 focus:border-[#2563eb] focus:outline-none";
const labelCls = "block text-[11px] font-medium uppercase tracking-wide text-neutral-500 mb-1.5";
const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-md bg-[#2563eb] px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#1d4ed8] disabled:opacity-50";
const btnSecondary =
  "inline-flex items-center justify-center gap-1.5 rounded-md bg-[#1a1a1a] px-2.5 py-1.5 text-[12px] font-medium text-neutral-300 transition-colors hover:bg-[#222] disabled:opacity-50";

type Res = { ok: true } | { ok: false; error: string };

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<Res | ({ ok: true } & Record<string, unknown>)>, after?: () => void) => {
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
  return { pending, error, run };
}

// ─── Category row ────────────────────────────────────────────────────────────
function CategoryRow({ cat }: { cat: CategoryDto }) {
  const { pending, error, run } = useAction();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(cat.name);
  const [color, setColor] = useState(cat.color ?? "#2563eb");

  return (
    <div className="rounded-lg border border-[#262626] bg-[#0d0d0d] px-3.5 py-2.5">
      {editing ? (
        <div className="flex flex-wrap items-center gap-2">
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-8 w-9 rounded border border-[#2e2e2e] bg-[#0a0a0a]" />
          <input className={`${inputCls} flex-1`} value={name} onChange={(e) => setName(e.target.value)} />
          <button
            className={btnSecondary}
            disabled={pending}
            onClick={() => run(() => updateCategoryAction(cat.id, { name: name.trim(), color }), () => setEditing(false))}
          >
            {pending ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Save
          </button>
          <button className={btnSecondary} disabled={pending} onClick={() => setEditing(false)}>
            <X size={12} /> Cancel
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-[13px] text-neutral-200">
            <span className="inline-block h-3 w-3 rounded-full" style={{ background: cat.color ?? "#6b7280" }} />
            {cat.name}
            {cat.archived && <span className="text-[11px] text-neutral-600">(archived)</span>}
            <span className="text-[11px] text-neutral-600">· {cat.expenseCount} in use</span>
          </span>
          <span className="flex items-center gap-1.5">
            <button className={btnSecondary} onClick={() => setEditing(true)} disabled={pending}>
              <Pencil size={12} /> Edit
            </button>
            {cat.archived ? (
              <button className={btnSecondary} disabled={pending} onClick={() => run(() => setCategoryArchivedAction(cat.id, false))}>
                <RotateCcw size={12} /> Restore
              </button>
            ) : (
              <button className={btnSecondary} disabled={pending} onClick={() => run(() => setCategoryArchivedAction(cat.id, true))}>
                <Archive size={12} /> Archive
              </button>
            )}
          </span>
        </div>
      )}
      {error && <p className="mt-1.5 text-[12px] text-red-400">{error}</p>}
    </div>
  );
}

// ─── Supplier row ────────────────────────────────────────────────────────────
function SupplierRow({ sup }: { sup: SupplierDto }) {
  const { pending, error, run } = useAction();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(sup.name);
  const [website, setWebsite] = useState(sup.website ?? "");
  const [accountRef, setAccountRef] = useState(sup.accountRef ?? "");

  return (
    <div className="rounded-lg border border-[#262626] bg-[#0d0d0d] px-3.5 py-2.5">
      {editing ? (
        <div className="space-y-2">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Website" />
            <input className={inputCls} value={accountRef} onChange={(e) => setAccountRef(e.target.value)} placeholder="Account ref" />
          </div>
          <div className="flex gap-2">
            <button
              className={btnSecondary}
              disabled={pending}
              onClick={() =>
                run(
                  () =>
                    updateSupplierAction(sup.id, {
                      name: name.trim(),
                      website: website.trim() || null,
                      accountRef: accountRef.trim() || null,
                    }),
                  () => setEditing(false),
                )
              }
            >
              {pending ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Save
            </button>
            <button className={btnSecondary} disabled={pending} onClick={() => setEditing(false)}>
              <X size={12} /> Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] text-neutral-200">
            {sup.name}
            {sup.website && <span className="ml-2 text-[11px] text-neutral-600">{sup.website}</span>}
            <span className="ml-2 text-[11px] text-neutral-600">· {sup.expenseCount} in use</span>
          </span>
          <span className="flex items-center gap-1.5">
            <button className={btnSecondary} onClick={() => setEditing(true)} disabled={pending}>
              <Pencil size={12} /> Edit
            </button>
            <button className={btnSecondary} disabled={pending} onClick={() => run(() => removeSupplierAction(sup.id))}>
              <Trash2 size={12} /> Remove
            </button>
          </span>
        </div>
      )}
      {error && <p className="mt-1.5 text-[12px] text-red-400">{error}</p>}
    </div>
  );
}

// ─── Add forms ───────────────────────────────────────────────────────────────
function AddCategory() {
  const { pending, error, run } = useAction();
  const [name, setName] = useState("");
  const [color, setColor] = useState("#2563eb");
  return (
    <div className="rounded-lg border border-[#262626] bg-[#111111] p-3.5">
      <label className={labelCls}>New category</label>
      <div className="flex flex-wrap items-center gap-2">
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-10 rounded border border-[#2e2e2e] bg-[#0a0a0a]" />
        <input className={`${inputCls} flex-1`} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Infrastructure" />
        <button
          className={btnPrimary}
          disabled={pending || !name.trim()}
          onClick={() => run(() => createCategoryAction({ name: name.trim(), color }), () => setName(""))}
        >
          {pending ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Add
        </button>
      </div>
      {error && <p className="mt-1.5 text-[12px] text-red-400">{error}</p>}
    </div>
  );
}

function AddSupplier() {
  const { pending, error, run } = useAction();
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  return (
    <div className="rounded-lg border border-[#262626] bg-[#111111] p-3.5">
      <label className={labelCls}>New provider</label>
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${inputCls} flex-1`} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Vercel Inc." />
        <input className={`${inputCls} flex-1`} value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="Website (optional)" />
        <button
          className={btnPrimary}
          disabled={pending || !name.trim()}
          onClick={() =>
            run(
              () => createSupplierAction({ name: name.trim(), website: website.trim() || null }),
              () => {
                setName("");
                setWebsite("");
              },
            )
          }
        >
          {pending ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Add
        </button>
      </div>
      {error && <p className="mt-1.5 text-[12px] text-red-400">{error}</p>}
    </div>
  );
}

export function TaxonomyManager({
  categories,
  suppliers,
}: {
  categories: CategoryDto[];
  suppliers: SupplierDto[];
}) {
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <Section title="Categories" subtitle="Group expenses for budgets and reporting">
        <div className="space-y-2">
          <AddCategory />
          {categories.length === 0 ? (
            <p className="text-[12px] text-neutral-600">No categories yet.</p>
          ) : (
            categories.map((c) => <CategoryRow key={c.id} cat={c} />)
          )}
        </div>
      </Section>

      <Section title="Providers" subtitle="The suppliers behind your costs">
        <div className="space-y-2">
          <AddSupplier />
          {suppliers.length === 0 ? (
            <p className="text-[12px] text-neutral-600">No providers yet.</p>
          ) : (
            suppliers.map((s) => <SupplierRow key={s.id} sup={s} />)
          )}
        </div>
      </Section>
    </div>
  );
}
