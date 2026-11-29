"use client";

import { useState, useTransition } from "react";
import {
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Plus,
  Pencil,
  Archive,
  ArchiveRestore,
  Trash2,
  Link2,
} from "lucide-react";
import type { ObjectiveView, InitiativeOption } from "@/lib/command/objectives/service";
import { AreaChart } from "@/components/command/charts/Charts";
import {
  refreshFromMetricAction,
  setArchivedAction,
  removeObjectiveAction,
} from "@/app/command/(protected)/objectives/actions";
import {
  StatusChip,
  PriorityDot,
  ProgressBar,
  btnSecondary,
  cardCls,
  formatValue,
} from "./parts";

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function Row({
  v,
  initiatives,
  onEdit,
  onRecord,
  onChanged,
}: {
  v: ObjectiveView;
  initiatives: InitiativeOption[];
  onEdit: (v: ObjectiveView) => void;
  onRecord: (v: ObjectiveView) => void;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const linked = initiatives.filter((it) => v.initiativeIds.includes(it.id));
  const chartPoints = v.history.map((h) => ({
    label: new Date(h.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
    value: h.value,
  }));

  function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    start(async () => {
      const res = await fn();
      if (res.ok) onChanged();
      else setError(res.error ?? "Something went wrong.");
    });
  }

  return (
    <div className={cardCls}>
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="mt-0.5 text-neutral-500 hover:text-neutral-300"
          aria-label={open ? "Collapse" : "Expand"}
        >
          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[14px] font-semibold text-neutral-100">{v.name}</h3>
            <StatusChip status={v.status} />
            <PriorityDot priority={v.priority} />
            {v.progressMode === "auto" && (
              <span className="inline-flex items-center gap-1 rounded-full border border-blue-900/50 bg-blue-950/20 px-2 py-0.5 text-[10px] text-blue-300">
                <RefreshCw className="h-3 w-3" />
                Auto · {v.metricLabel ?? v.metricKey}
              </span>
            )}
          </div>
          {v.description && (
            <p className="mt-1 text-[12px] leading-snug text-neutral-500">{v.description}</p>
          )}

          <div className="mt-3 flex items-center gap-3">
            <div className="flex-1">
              <ProgressBar
                fraction={v.progressFraction}
                elapsed={v.elapsedFraction}
                status={v.status}
              />
            </div>
            <span className="text-[12px] tabular-nums text-neutral-300">
              {v.currentFormatted}
              <span className="text-neutral-600"> / {v.targetFormatted}</span>
            </span>
            <span className="w-9 text-right text-[12px] font-medium tabular-nums text-neutral-400">
              {v.progressPct}%
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-600">
            <span>
              {fmtDate(v.startDate)} → {fmtDate(v.targetDate)}
            </span>
            {v.status !== "completed" && v.paceNeeded && (
              <span className={v.overdue ? "text-red-400" : "text-neutral-500"}>
                {v.paceNeeded}
              </span>
            )}
            {linked.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <Link2 className="h-3 w-3" />
                {linked.length} initiative{linked.length > 1 ? "s" : ""}
              </span>
            )}
          </div>
        </div>

        {/* Row actions */}
        <div className="flex shrink-0 items-center gap-1.5">
          {v.progressMode === "auto" && v.metricKey ? (
            <button
              type="button"
              className={`${btnSecondary} inline-flex items-center gap-1 px-2 py-1.5`}
              onClick={() => run(() => refreshFromMetricAction(v.id))}
              disabled={pending}
              title="Refresh from live metric"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${pending ? "animate-spin" : ""}`} />
            </button>
          ) : (
            <button
              type="button"
              className={`${btnSecondary} inline-flex items-center gap-1 px-2 py-1.5`}
              onClick={() => onRecord(v)}
              title="Record progress"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            className={`${btnSecondary} px-2 py-1.5`}
            onClick={() => onEdit(v)}
            title="Edit"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-4 space-y-4 border-t border-[#1f1f1f] pt-4">
          {/* Progress history chart */}
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-600">
              Progress history
            </p>
            {chartPoints.length > 1 ? (
              <AreaChart
                points={chartPoints}
                height={120}
                color="#2563eb"
                fmt={(n) => formatValue(n, v.unitKind)}
              />
            ) : (
              <p className="text-[12px] text-neutral-600">
                One measurement so far. Record more to see the trend.
              </p>
            )}
          </div>

          {/* History list */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-600">
              Measurements ({v.history.length})
            </p>
            <div className="max-h-40 space-y-1 overflow-y-auto">
              {[...v.history]
                .reverse()
                .map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-md bg-[#0d0d0d] px-2.5 py-1.5 text-[12px]"
                  >
                    <span className="tabular-nums text-neutral-200">
                      {formatValue(h.value, v.unitKind)}
                    </span>
                    <span className="flex items-center gap-2 text-neutral-600">
                      {h.note && <span className="text-neutral-500">{h.note}</span>}
                      <span className="capitalize">{h.source}</span>
                      <span>{fmtDate(h.at)}</span>
                    </span>
                  </div>
                ))}
            </div>
          </div>

          {linked.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-600">
                Linked initiatives
              </p>
              <div className="flex flex-wrap gap-1.5">
                {linked.map((it) => (
                  <span
                    key={it.id}
                    className="rounded-md border border-[#262626] bg-[#0d0d0d] px-2 py-1 text-[11px] text-neutral-400"
                  >
                    {it.title}
                  </span>
                ))}
              </div>
            </div>
          )}

          {v.notes && (
            <div>
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-neutral-600">
                Notes
              </p>
              <p className="text-[12px] text-neutral-400">{v.notes}</p>
            </div>
          )}

          {error && <p className="text-[12px] text-red-400">{error}</p>}

          {/* Lifecycle actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {v.progressMode === "auto" && v.metricKey && (
              <button
                type="button"
                className={`${btnSecondary} inline-flex items-center gap-1.5`}
                onClick={() => onRecord(v)}
                title="Add a manual measurement"
              >
                <Plus className="h-3.5 w-3.5" /> Manual entry
              </button>
            )}
            <button
              type="button"
              className={`${btnSecondary} inline-flex items-center gap-1.5`}
              onClick={() => run(() => setArchivedAction(v.id, !v.archived))}
              disabled={pending}
            >
              {v.archived ? (
                <>
                  <ArchiveRestore className="h-3.5 w-3.5" /> Restore
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" /> Archive
                </>
              )}
            </button>
            {confirmRemove ? (
              <span className="inline-flex items-center gap-2 text-[12px] text-neutral-400">
                Remove permanently?
                <button
                  type="button"
                  className="font-medium text-red-400 hover:text-red-300"
                  onClick={() => run(() => removeObjectiveAction(v.id))}
                  disabled={pending}
                >
                  Yes, remove
                </button>
                <button
                  type="button"
                  className="text-neutral-500 hover:text-neutral-300"
                  onClick={() => setConfirmRemove(false)}
                >
                  Cancel
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-medium text-neutral-500 hover:text-red-400"
                onClick={() => setConfirmRemove(true)}
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ObjectiveList({
  views,
  initiatives,
  onEdit,
  onRecord,
  onChanged,
}: {
  views: ObjectiveView[];
  initiatives: InitiativeOption[];
  onEdit: (v: ObjectiveView) => void;
  onRecord: (v: ObjectiveView) => void;
  onChanged: () => void;
}) {
  if (views.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-700 bg-neutral-900/40 px-4 py-10 text-center text-sm text-neutral-600">
        No objectives in this view.
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {views.map((v) => (
        <Row
          key={v.id}
          v={v}
          initiatives={initiatives}
          onEdit={onEdit}
          onRecord={onRecord}
          onChanged={onChanged}
        />
      ))}
    </div>
  );
}
