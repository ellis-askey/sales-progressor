"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Flag } from "lucide-react";
import {
  CATEGORIES,
  PRIORITIES,
  STATUSES,
  CATEGORY_LABEL,
  PRIORITY_LABEL,
  STATUS_LABEL,
  StatusChip,
  PriorityChip,
  CategoryChip,
  ProgressBar,
  ProgressDetail,
  fmtDate,
  inputCls,
  type InitiativeVM,
} from "./shared";

// Filterable list view: a dark table of every initiative with client-side
// filters for category / status / priority. Rows open the editor; the linked
// Command-Centre page (if any) is a direct link that stops row-open.

export function RoadmapList({
  initiatives,
  onOpen,
}: {
  initiatives: InitiativeVM[];
  onOpen: (i: InitiativeVM) => void;
}) {
  const [cat, setCat] = useState("");
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");

  const rows = useMemo(
    () =>
      initiatives.filter(
        (i) =>
          (!cat || i.category === cat) &&
          (!status || i.status === status) &&
          (!priority || i.priority === priority),
      ),
    [initiatives, cat, status, priority],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className={`${inputCls} w-auto`} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
        <select className={`${inputCls} w-auto`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <select className={`${inputCls} w-auto`} value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABEL[p]}
            </option>
          ))}
        </select>
        <span className="ml-auto text-[11px] text-neutral-600">
          {rows.length} of {initiatives.length}
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-[#262626] bg-[#111111] px-4 py-8 text-center text-sm text-neutral-600">
          No initiatives match these filters.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#262626] bg-[#111111]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#1e1e1e] bg-[#0d0d0d]">
                  {["Initiative", "Category", "Priority", "Status", "Progress", "Target"].map((h, idx) => (
                    <th
                      key={h}
                      className={`px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-500 ${
                        idx === 4 ? "w-48 text-left" : "text-left"
                      }`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => (
                  <tr
                    key={i.id}
                    onClick={() => onOpen(i)}
                    className="cursor-pointer border-b border-neutral-900 last:border-0 hover:bg-neutral-800/30 transition-colors"
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] text-neutral-200">{i.title}</span>
                        {i.subtasks.some((s) => s.isMilestone) && (
                          <Flag size={11} className="shrink-0 text-amber-400/70" />
                        )}
                        {i.linkedCommandHref && (
                          <Link
                            href={i.linkedCommandHref}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-0.5 text-[10px] text-blue-400 hover:text-blue-300"
                            title={i.linkedCommandHref}
                          >
                            <ArrowUpRight size={11} />
                          </Link>
                        )}
                      </div>
                      {i.isBlocked && (
                        <p className="mt-0.5 text-[10px] text-rose-400">
                          {i.blockedByTitles.length > 0
                            ? `Blocked by ${i.blockedByTitles.join(", ")}`
                            : "Blocked"}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <CategoryChip category={i.category} />
                    </td>
                    <td className="px-3 py-2.5">
                      <PriorityChip priority={i.priority} />
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusChip status={i.status} />
                    </td>
                    <td className="px-3 py-2.5">
                      <ProgressBar initiative={i} />
                      <div className="mt-0.5">
                        <ProgressDetail initiative={i} />
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`text-[12px] tabular-nums ${i.overdue ? "text-amber-400" : "text-neutral-400"}`}>
                        {fmtDate(i.targetDate)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
