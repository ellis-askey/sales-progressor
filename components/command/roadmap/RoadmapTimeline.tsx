"use client";

import { Diamond } from "lucide-react";
import {
  barGeometry,
  pointPct,
  STATUS_HEX,
  CategoryChip,
  PriorityChip,
  type InitiativeVM,
  type MonthCol,
} from "./shared";

// Hand-rolled Gantt: a month axis across the selected window, one row per
// initiative, a bar from startDate → targetDate coloured by status with a
// progress fill, milestones as diamonds, and a "today" line. Rows open the
// editor. Dark Command-Centre system; scrolls horizontally on narrow screens.

export function RoadmapTimeline({
  initiatives,
  months,
  startMs,
  endMs,
  nowMs,
  rangeLabel,
  onOpen,
}: {
  initiatives: InitiativeVM[];
  months: MonthCol[];
  startMs: number;
  endMs: number;
  nowMs: number;
  rangeLabel: string;
  onOpen: (i: InitiativeVM) => void;
}) {
  const todayPct = pointPct(nowMs, startMs, endMs);

  if (initiatives.length === 0) {
    return (
      <div className="rounded-xl border border-[#262626] bg-[#111111] px-4 py-10 text-center text-sm text-neutral-600">
        No initiatives to plot. Create one to see it on the timeline.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#262626] bg-[#111111] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#1e1e1e] px-3 py-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          Timeline — {rangeLabel}
        </span>
        <span className="text-[10px] text-neutral-600">{initiatives.length} initiatives</span>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[680px]">
          {/* Month axis */}
          <div className="flex border-b border-[#1e1e1e] bg-[#0d0d0d]">
            <div className="w-56 shrink-0 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-600">
              Initiative
            </div>
            <div className="relative flex flex-1">
              {months.map((m) => (
                <div
                  key={m.key}
                  className="flex-1 border-l border-[#1e1e1e] px-2 py-2 text-[10px] font-medium text-neutral-500"
                >
                  {m.label}
                </div>
              ))}
            </div>
          </div>

          {/* Rows */}
          {initiatives.map((i) => (
            <TimelineRow
              key={i.id}
              initiative={i}
              months={months}
              startMs={startMs}
              endMs={endMs}
              todayPct={todayPct}
              onOpen={onOpen}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function TimelineRow({
  initiative: i,
  months,
  startMs,
  endMs,
  todayPct,
  onOpen,
}: {
  initiative: InitiativeVM;
  months: MonthCol[];
  startMs: number;
  endMs: number;
  todayPct: number | null;
  onOpen: (i: InitiativeVM) => void;
}) {
  const sMs = i.startDate ? new Date(i.startDate).getTime() : null;
  const tMs = i.targetDate ? new Date(i.targetDate).getTime() : null;

  // Bar span: [start, target], or start→end, or (target only) a point marker.
  let barStart: number | null = null;
  let barEnd: number | null = null;
  let targetMarkerOnly = false;
  if (sMs !== null && tMs !== null) {
    barStart = Math.min(sMs, tMs);
    barEnd = Math.max(sMs, tMs);
  } else if (sMs !== null) {
    barStart = sMs;
    barEnd = endMs;
  } else if (tMs !== null) {
    targetMarkerOnly = true;
  }

  const geom =
    barStart !== null && barEnd !== null ? barGeometry(barStart, barEnd, startMs, endMs) : null;
  const hex = STATUS_HEX[i.status];
  const targetMarkerPct = targetMarkerOnly && tMs !== null ? pointPct(tMs, startMs, endMs) : null;

  return (
    <div
      onClick={() => onOpen(i)}
      className="flex cursor-pointer items-stretch border-b border-neutral-900 last:border-0 hover:bg-neutral-800/30 transition-colors"
    >
      {/* Left label */}
      <div className="w-56 shrink-0 px-3 py-2.5">
        <p className="truncate text-[13px] text-neutral-200">{i.title}</p>
        <div className="mt-1 flex items-center gap-1">
          <CategoryChip category={i.category} />
          <PriorityChip priority={i.priority} />
          {i.isBlocked && <span className="text-[10px] font-medium text-rose-400">blocked</span>}
        </div>
      </div>

      {/* Track */}
      <div className="relative flex-1 py-2.5">
        {/* Gridlines */}
        <div className="absolute inset-0 flex">
          {months.map((m) => (
            <div key={m.key} className="flex-1 border-l border-[#171717]" />
          ))}
        </div>

        {/* Today line */}
        {todayPct !== null && (
          <div
            className="absolute inset-y-0 w-px bg-blue-500/50"
            style={{ left: `${todayPct}%` }}
            title="Today"
          />
        )}

        <div className="relative mx-2 h-5">
          {geom && geom.visible ? (
            <div
              className="absolute top-1/2 h-4 -translate-y-1/2 overflow-hidden rounded"
              style={{
                left: `${geom.leftPct}%`,
                width: `${geom.widthPct}%`,
                backgroundColor: `${hex}33`,
                border: `1px solid ${hex}`,
              }}
              title={`${i.title} — ${i.progress.pct}%`}
            >
              <div
                className="h-full"
                style={{ width: `${i.progress.pct}%`, backgroundColor: `${hex}` }}
              />
            </div>
          ) : targetMarkerPct !== null ? (
            <div
              className="absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1"
              style={{ left: `${targetMarkerPct}%` }}
              title={`Target — ${i.title}`}
            >
              <Diamond size={11} style={{ color: hex }} fill={hex} />
            </div>
          ) : (
            <span className="absolute top-1/2 left-0 -translate-y-1/2 text-[10px] text-neutral-700">
              {i.startDate || i.targetDate ? "outside this range" : "no dates set"}
            </span>
          )}

          {/* Milestones */}
          {i.subtasks
            .filter((s) => s.isMilestone && s.dueDate)
            .map((s) => {
              const pct = pointPct(new Date(s.dueDate as string).getTime(), startMs, endMs);
              if (pct === null) return null;
              return (
                <div
                  key={s.id}
                  className="absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${pct}%` }}
                  title={`Milestone: ${s.title}`}
                >
                  <Diamond
                    size={10}
                    className={s.done ? "text-emerald-400" : "text-amber-400"}
                    fill="currentColor"
                  />
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
