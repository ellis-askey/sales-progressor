import { ParamTabs } from "@/components/command/ui/primitives";
import { RoadmapHealth } from "@/components/command/roadmap/RoadmapHealth";
import { RoadmapWorkspace } from "@/components/command/roadmap/RoadmapWorkspace";
import {
  rangeWindow,
  buildRangeOptions,
  defaultRange,
  type InitiativeVM,
  type HealthVM,
  type Category,
  type Priority,
  type Status,
} from "@/components/command/roadmap/shared";
import {
  buildRoadmap,
  metricOptions,
  listObjectiveOptions,
  type EnrichedInitiative,
  type RoadmapHealth as RoadmapHealthDomain,
} from "@/lib/command/roadmap/service";

// Business Roadmap workspace. Strategy-half of the business operating system:
// plan initiatives by month / quarter / year, track each either manually or
// against a live platform metric, and surface what's overdue, due soon or
// blocked. Three views (Timeline / List / Board) via ParamTabs + searchParams;
// the timeline range is also searchParam-driven. Superadmin-gated by the
// /command layout. Dark Command-Centre system.

export const dynamic = "force-dynamic";

const VIEWS = [
  { key: "timeline", label: "Timeline" },
  { key: "list", label: "List" },
  { key: "board", label: "Board" },
] as const;
type View = (typeof VIEWS)[number]["key"];

function iso(d: Date | null): string | null {
  return d ? d.toISOString() : null;
}

function toVM(e: EnrichedInitiative): InitiativeVM {
  return {
    id: e.id,
    title: e.title,
    description: e.description,
    category: e.category as Category,
    priority: e.priority as Priority,
    status: e.status as Status,
    startDate: iso(e.startDate),
    targetDate: iso(e.targetDate),
    progressPct: e.progressPct,
    metricKey: e.metricKey,
    metricLabel: e.metricLabel,
    metricBaseline: e.metricBaseline,
    metricTarget: e.metricTarget,
    successCriteria: e.successCriteria,
    notes: e.notes,
    linkedCommandHref: e.linkedCommandHref,
    sortOrder: e.sortOrder,
    subtasks: e.subtasks.map((s) => ({
      id: s.id,
      title: s.title,
      done: s.done,
      isMilestone: s.isMilestone,
      dueDate: iso(s.dueDate),
      sortOrder: s.sortOrder,
    })),
    dependsOn: e.dependsOn.map((d) => ({
      id: d.id,
      dependsOnId: d.dependsOnId,
      title: d.title,
      status: d.status as Status,
      satisfied: d.satisfied,
    })),
    objectives: e.objectives.map((o) => ({ id: o.id, objectiveId: o.objectiveId, name: o.name })),
    progress: {
      pct: e.progress.pct,
      isDataDriven: e.progress.isDataDriven,
      currentValue: e.progress.currentValue,
      currentLabel: e.progress.currentLabel,
      baselineLabel: e.progress.baselineLabel,
      targetLabel: e.progress.targetLabel,
    },
    isBlocked: e.isBlocked,
    blockedByTitles: e.blockedByTitles,
    overdue: e.overdue,
  };
}

function healthVM(h: RoadmapHealthDomain): HealthVM {
  return {
    totalActive: h.totalActive,
    inProgress: h.inProgress,
    blocked: h.blocked,
    overdue: h.overdue,
    dueThisMonth: h.dueThisMonth,
    completionPct: h.completionPct,
    byStatus: h.byStatus as Record<Status, number>,
    overdueList: h.overdueList.map((i) => ({
      id: i.id,
      title: i.title,
      targetDate: iso(i.targetDate),
      status: i.status as Status,
    })),
    upcomingList: h.upcomingList.map((i) => ({
      id: i.id,
      title: i.title,
      targetDate: iso(i.targetDate),
      status: i.status as Status,
    })),
    blockedList: h.blockedList,
  };
}

export default async function RoadmapPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; range?: string }>;
}) {
  const sp = await searchParams;
  const now = new Date();
  const view: View = (VIEWS.some((v) => v.key === sp.view) ? sp.view : "timeline") as View;
  const range = sp.range || defaultRange(now);

  const [{ initiatives, health }, objectiveOptions] = await Promise.all([
    buildRoadmap(now),
    listObjectiveOptions(),
  ]);

  const vms = initiatives.map(toVM);
  const win = rangeWindow(range, now);
  const rangeOptions = buildRangeOptions(now);

  const viewHref = (key: string) => {
    const qs = new URLSearchParams();
    qs.set("view", key);
    if (key === "timeline") qs.set("range", range);
    return `/command/roadmap?${qs.toString()}`;
  };
  const rangeHref = (key: string) => `/command/roadmap?view=timeline&range=${key}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-100">Business Roadmap</h1>
        <p className="mt-1 text-[13px] text-neutral-500">
          Plan and track the initiatives that move the business — by month, quarter and year.
        </p>
      </div>

      <RoadmapHealth health={healthVM(health)} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ParamTabs options={[...VIEWS]} active={view} hrefFor={viewHref} />
        {view === "timeline" && (
          <ParamTabs
            options={rangeOptions}
            active={rangeOptions.some((o) => o.key === range) ? range : ""}
            hrefFor={rangeHref}
          />
        )}
      </div>

      <RoadmapWorkspace
        view={view}
        initiatives={vms}
        months={win.months}
        startMs={win.startMs}
        endMs={win.endMs}
        nowMs={now.getTime()}
        rangeLabel={win.label}
        metricOptions={metricOptions()}
        objectiveOptions={objectiveOptions}
      />
    </div>
  );
}
