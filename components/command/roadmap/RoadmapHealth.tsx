import { KpiCard, Section, CardEmpty } from "@/components/command/ui/primitives";
import { AlertTriangle, CalendarClock, Ban } from "lucide-react";
import { fmtDate, StatusChip, type HealthVM } from "./shared";

// Roadmap health dashboard. Presentational + server-safe (no client state): a
// KPI row across the top, then the three lists that actually need chasing —
// overdue, due this month, and blocked. Dark Command-Centre system.

export function RoadmapHealth({ health }: { health: HealthVM }) {
  const hasAny = health.totalActive > 0 || health.byStatus.done > 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard label="Active" value={String(health.totalActive)} sub="not done / cancelled" />
        <KpiCard label="In progress" value={String(health.inProgress)} />
        <KpiCard
          label="Blocked"
          value={String(health.blocked)}
          accent={health.blocked > 0}
          sub={health.blocked > 0 ? "needs unblocking" : undefined}
        />
        <KpiCard label="Overdue" value={String(health.overdue)} sub="past target date" />
        <KpiCard label="Due this month" value={String(health.dueThisMonth)} sub="within 30 days" />
        <KpiCard label="Completion" value={`${health.completionPct}%`} sub="mean across active" />
      </div>

      {!hasAny ? null : (
        <div className="grid gap-4 lg:grid-cols-3">
          <HealthList
            title="Overdue"
            icon={<AlertTriangle size={13} className="text-amber-400" />}
            empty="Nothing overdue."
            rows={health.overdueList.map((i) => ({
              id: i.id,
              title: i.title,
              right: <StatusChip status={i.status} />,
              meta: `Target ${fmtDate(i.targetDate)}`,
            }))}
          />
          <HealthList
            title="Due this month"
            icon={<CalendarClock size={13} className="text-blue-400" />}
            empty="No deadlines in the next 30 days."
            rows={health.upcomingList.map((i) => ({
              id: i.id,
              title: i.title,
              right: <StatusChip status={i.status} />,
              meta: `Target ${fmtDate(i.targetDate)}`,
            }))}
          />
          <HealthList
            title="Blocked"
            icon={<Ban size={13} className="text-rose-400" />}
            empty="Nothing blocked."
            rows={health.blockedList.map((i) => ({
              id: i.id,
              title: i.title,
              meta:
                i.blockedByTitles.length > 0
                  ? `Waiting on ${i.blockedByTitles.join(", ")}`
                  : "Marked blocked",
            }))}
          />
        </div>
      )}
    </div>
  );
}

function HealthList({
  title,
  icon,
  rows,
  empty,
}: {
  title: string;
  icon: React.ReactNode;
  rows: Array<{ id: string; title: string; meta: string; right?: React.ReactNode }>;
  empty: string;
}) {
  return (
    <Section title={title}>
      {rows.length === 0 ? (
        <CardEmpty>{empty}</CardEmpty>
      ) : (
        <div className="rounded-xl border border-[#262626] bg-[#111111] divide-y divide-neutral-900">
          {rows.map((r) => (
            <div key={r.id} className="flex items-center gap-3 px-3.5 py-2.5">
              <span className="mt-0.5 shrink-0">{icon}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] text-neutral-200">{r.title}</p>
                <p className="truncate text-[11px] text-neutral-500">{r.meta}</p>
              </div>
              {r.right}
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
