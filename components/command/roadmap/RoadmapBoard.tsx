"use client";

import { Flag } from "lucide-react";
import {
  STATUSES,
  STATUS_LABEL,
  STATUS_HEX,
  CategoryChip,
  PriorityChip,
  ProgressBar,
  fmtDateShort,
  type InitiativeVM,
  type Status,
} from "./shared";

// Board view: one column per status, each initiative a card. Read-only columns
// (status changes happen in the editor) — cards open the editor on click.

export function RoadmapBoard({
  initiatives,
  onOpen,
}: {
  initiatives: InitiativeVM[];
  onOpen: (i: InitiativeVM) => void;
}) {
  const byStatus: Record<Status, InitiativeVM[]> = {
    planned: [],
    in_progress: [],
    blocked: [],
    done: [],
    cancelled: [],
  };
  for (const i of initiatives) byStatus[i.status].push(i);

  return (
    <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
      {STATUSES.map((s) => {
        const items = byStatus[s];
        const hex = STATUS_HEX[s];
        return (
          <div key={s} className="rounded-xl border border-[#262626] bg-[#0d0d0d]">
            <div className="flex items-center justify-between border-b border-[#1e1e1e] px-3 py-2">
              <span className="flex items-center gap-1.5 text-[12px] font-medium text-neutral-300">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: hex }} />
                {STATUS_LABEL[s]}
              </span>
              <span className="text-[11px] tabular-nums text-neutral-600">{items.length}</span>
            </div>
            <div className="space-y-2 p-2">
              {items.length === 0 ? (
                <p className="px-1 py-4 text-center text-[11px] text-neutral-700">Nothing here</p>
              ) : (
                items.map((i) => (
                  <button
                    key={i.id}
                    onClick={() => onOpen(i)}
                    className="w-full rounded-lg border border-[#1e1e1e] bg-[#111111] p-2.5 text-left hover:border-[#2e2e2e] hover:bg-[#161616] transition-colors"
                  >
                    <p className="text-[13px] leading-snug text-neutral-200">{i.title}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <CategoryChip category={i.category} />
                      <PriorityChip priority={i.priority} />
                      {i.subtasks.some((st) => st.isMilestone) && (
                        <Flag size={11} className="text-amber-400/70" />
                      )}
                    </div>
                    <div className="mt-2">
                      <ProgressBar initiative={i} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px]">
                      <span className={i.overdue ? "text-amber-400" : "text-neutral-600"}>
                        {i.targetDate ? `Target ${fmtDateShort(i.targetDate)}` : "No target"}
                      </span>
                      {i.isBlocked && <span className="text-rose-400">blocked</span>}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
