"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Target } from "lucide-react";
import type {
  ObjectiveView,
  MetricOption,
  InitiativeOption,
} from "@/lib/command/objectives/service";
import { ObjectiveDashboard } from "./ObjectiveDashboard";
import { ObjectiveList } from "./ObjectiveList";
import { ObjectiveEditor } from "./ObjectiveEditor";
import { RecordProgressModal } from "./RecordProgressModal";
import { SegTabs, btnPrimary } from "./parts";

type FilterKey = "active" | "quarter" | "year" | "completed" | "archived";

function quarterEnd(now: Date): Date {
  const q = Math.floor(now.getMonth() / 3);
  return new Date(now.getFullYear(), q * 3 + 3, 0, 23, 59, 59);
}
function yearEnd(now: Date): Date {
  return new Date(now.getFullYear(), 11, 31, 23, 59, 59);
}

export function ObjectivesWorkspace({
  objectives,
  metrics,
  initiatives,
}: {
  objectives: ObjectiveView[];
  metrics: MetricOption[];
  initiatives: InitiativeOption[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterKey>("active");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ObjectiveView | null>(null);
  const [recordTarget, setRecordTarget] = useState<ObjectiveView | null>(null);

  const activeViews = useMemo(
    () => objectives.filter((v) => !v.archived),
    [objectives],
  );

  const filtered = useMemo(() => {
    const now = new Date();
    const qEnd = quarterEnd(now).getTime();
    const yEnd = yearEnd(now).getTime();
    switch (filter) {
      case "active":
        return activeViews.filter((v) => v.status !== "completed");
      case "quarter":
        return activeViews.filter((v) => new Date(v.targetDate).getTime() <= qEnd);
      case "year":
        return activeViews.filter((v) => new Date(v.targetDate).getTime() <= yEnd);
      case "completed":
        return activeViews.filter((v) => v.status === "completed");
      case "archived":
        return objectives.filter((v) => v.archived);
      default:
        return activeViews;
    }
  }, [filter, activeViews, objectives]);

  const counts = useMemo(() => {
    const now = new Date();
    const qEnd = quarterEnd(now).getTime();
    const yEnd = yearEnd(now).getTime();
    return {
      active: activeViews.filter((v) => v.status !== "completed").length,
      quarter: activeViews.filter((v) => new Date(v.targetDate).getTime() <= qEnd).length,
      year: activeViews.filter((v) => new Date(v.targetDate).getTime() <= yEnd).length,
      completed: activeViews.filter((v) => v.status === "completed").length,
      archived: objectives.filter((v) => v.archived).length,
    };
  }, [activeViews, objectives]);

  function onChanged() {
    router.refresh();
  }
  function openCreate() {
    setEditTarget(null);
    setEditorOpen(true);
  }
  function openEdit(v: ObjectiveView) {
    setEditTarget(v);
    setEditorOpen(true);
  }

  const tabs: { key: FilterKey; label: string }[] = [
    { key: "active", label: `Active (${counts.active})` },
    { key: "quarter", label: `This quarter (${counts.quarter})` },
    { key: "year", label: `This year (${counts.year})` },
    { key: "completed", label: `Completed (${counts.completed})` },
    { key: "archived", label: `Archived (${counts.archived})` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-neutral-100">
            <Target className="h-6 w-6 text-neutral-400" />
            Objectives &amp; KPIs
          </h1>
          <p className="mt-1 text-[13px] text-neutral-500">
            Set the goals that matter, then watch progress against target — live from platform
            metrics, or measured by hand.
          </p>
        </div>
        <button
          type="button"
          className={`${btnPrimary} inline-flex shrink-0 items-center gap-1.5`}
          onClick={openCreate}
        >
          <Plus className="h-4 w-4" />
          New objective
        </button>
      </div>

      {activeViews.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-700 bg-neutral-900/40 px-6 py-16 text-center">
          <Target className="mx-auto h-8 w-8 text-neutral-700" />
          <p className="mt-3 text-sm font-medium text-neutral-300">No objectives yet</p>
          <p className="mx-auto mt-1 max-w-md text-[13px] text-neutral-600">
            Create your first objective to track where the business is heading — revenue, growth,
            operations or anything you can put a target on.
          </p>
          <button
            type="button"
            className={`${btnPrimary} mx-auto mt-4 inline-flex items-center gap-1.5`}
            onClick={openCreate}
          >
            <Plus className="h-4 w-4" />
            New objective
          </button>
        </div>
      ) : (
        <>
          <ObjectiveDashboard views={activeViews} />

          <div className="space-y-4">
            <SegTabs options={tabs} active={filter} onChange={setFilter} />
            <ObjectiveList
              views={filtered}
              initiatives={initiatives}
              onEdit={openEdit}
              onRecord={setRecordTarget}
              onChanged={onChanged}
            />
          </div>
        </>
      )}

      {editorOpen && (
        <ObjectiveEditor
          existing={editTarget}
          metrics={metrics}
          initiatives={initiatives}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false);
            onChanged();
          }}
        />
      )}

      {recordTarget && (
        <RecordProgressModal
          objective={recordTarget}
          onClose={() => setRecordTarget(null)}
          onSaved={() => {
            setRecordTarget(null);
            onChanged();
          }}
        />
      )}
    </div>
  );
}
