"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { RoadmapTimeline } from "./RoadmapTimeline";
import { RoadmapList } from "./RoadmapList";
import { RoadmapBoard } from "./RoadmapBoard";
import { RoadmapEditor } from "./RoadmapEditor";
import {
  btnPrimary,
  type InitiativeVM,
  type MonthCol,
  type MetricOption,
  type ObjectiveOption,
  type Status,
} from "./shared";

// Client orchestrator for the Business Roadmap. Holds the editor open/close +
// which initiative is being edited, renders the active view (driven by the
// server `view` prop, i.e. the ParamTabs selection) and the New-initiative
// button. Every mutation inside the editor calls router.refresh(), so this
// tree re-renders with fresh server data.

export function RoadmapWorkspace({
  view,
  initiatives,
  months,
  startMs,
  endMs,
  nowMs,
  rangeLabel,
  metricOptions,
  objectiveOptions,
}: {
  view: "timeline" | "list" | "board";
  initiatives: InitiativeVM[];
  months: MonthCol[];
  startMs: number;
  endMs: number;
  nowMs: number;
  rangeLabel: string;
  metricOptions: MetricOption[];
  objectiveOptions: ObjectiveOption[];
}) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<InitiativeVM | null>(null);

  const allInitiatives: Array<{ id: string; title: string; status: Status }> = initiatives.map(
    (i) => ({ id: i.id, title: i.title, status: i.status }),
  );

  function openNew() {
    setEditing(null);
    setEditorOpen(true);
  }
  function openEdit(i: InitiativeVM) {
    setEditing(i);
    setEditorOpen(true);
  }
  function close() {
    setEditorOpen(false);
    setEditing(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <button className={btnPrimary} onClick={openNew}>
          <Plus size={14} /> New initiative
        </button>
      </div>

      {initiatives.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#2e2e2e] bg-[#0d0d0d] px-6 py-12 text-center">
          <p className="text-[14px] font-medium text-neutral-300">No initiatives yet</p>
          <p className="mx-auto mt-1 max-w-sm text-[12px] text-neutral-600">
            Plan the business by month and quarter. Add your first initiative — track it manually or
            against a live platform metric.
          </p>
          <button className={`${btnPrimary} mt-4`} onClick={openNew}>
            <Plus size={14} /> New initiative
          </button>
        </div>
      ) : view === "timeline" ? (
        <RoadmapTimeline
          initiatives={initiatives}
          months={months}
          startMs={startMs}
          endMs={endMs}
          nowMs={nowMs}
          rangeLabel={rangeLabel}
          onOpen={openEdit}
        />
      ) : view === "board" ? (
        <RoadmapBoard initiatives={initiatives} onOpen={openEdit} />
      ) : (
        <RoadmapList initiatives={initiatives} onOpen={openEdit} />
      )}

      {editorOpen && (
        <RoadmapEditor
          initiative={editing}
          allInitiatives={allInitiatives}
          metricOptions={metricOptions}
          objectiveOptions={objectiveOptions}
          onClose={close}
        />
      )}
    </div>
  );
}
