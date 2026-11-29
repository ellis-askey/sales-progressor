"use client";

import { useMemo } from "react";
import type { ObjectiveView, ObjectiveStatus } from "@/lib/command/objectives/service";
import {
  KpiCard,
  InsightCard,
  Section,
  TableShell,
  Tr,
  Td,
  CardEmpty,
} from "@/components/command/ui/primitives";
import { StatusChip, ProgressBar } from "./parts";

// ─── Performance dashboard ────────────────────────────────────────────────────
// Open this and immediately understand whether the business is heading the right
// way: status counts, a one-line verdict, and actual-vs-target for every live
// objective with a progress bar and the pace needed to finish.

function countBy(views: ObjectiveView[]) {
  const c = { on_track: 0, at_risk: 0, behind: 0, completed: 0, not_started: 0 } as Record<
    ObjectiveStatus,
    number
  >;
  for (const v of views) c[v.status]++;
  return c;
}

export function ObjectiveDashboard({ views }: { views: ObjectiveView[] }) {
  const { counts, avgPct, verdict } = useMemo(() => {
    const counts = countBy(views);
    const inFlight = views.filter((v) => v.status !== "completed");
    const avgPct =
      inFlight.length === 0
        ? 0
        : Math.round(
            (inFlight.reduce((s, v) => s + v.progressFraction, 0) / inFlight.length) * 100,
          );

    let verdict: { tone: "good" | "watch" | "neutral"; text: string };
    if (views.length === 0) {
      verdict = { tone: "neutral", text: "No live objectives. Create one to start tracking." };
    } else if (counts.behind > 0) {
      verdict = {
        tone: "watch",
        text: `${counts.behind} objective${counts.behind > 1 ? "s are" : " is"} behind and need${
          counts.behind > 1 ? "" : "s"
        } attention. ${counts.on_track} on track, ${counts.at_risk} at risk.`,
      };
    } else if (counts.at_risk > 0) {
      verdict = {
        tone: "watch",
        text: `Nothing is behind, but ${counts.at_risk} objective${
          counts.at_risk > 1 ? "s are" : " is"
        } slipping. Keep an eye on them.`,
      };
    } else {
      verdict = {
        tone: "good",
        text: `On course. ${counts.on_track} on track, ${counts.completed} already hit.`,
      };
    }
    return { counts, avgPct, verdict };
  }, [views]);

  const sorted = useMemo(() => {
    const rank: Record<ObjectiveStatus, number> = {
      behind: 0,
      at_risk: 1,
      not_started: 2,
      on_track: 3,
      completed: 4,
    };
    return [...views].sort((a, b) => rank[a.status] - rank[b.status]);
  }, [views]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <KpiCard label="On track" value={String(counts.on_track)} />
        <KpiCard label="At risk" value={String(counts.at_risk)} />
        <KpiCard label="Behind" value={String(counts.behind)} />
        <KpiCard label="Completed" value={String(counts.completed)} />
        <KpiCard label="Avg progress" value={`${avgPct}%`} sub="in-flight objectives" accent />
      </div>

      <InsightCard tone={verdict.tone}>{verdict.text}</InsightCard>

      <Section title="Actual vs target" subtitle="Every live objective, worst first.">
        {sorted.length === 0 ? (
          <CardEmpty>No objectives in this view yet.</CardEmpty>
        ) : (
          <TableShell
            head={["Objective", "Progress", "Current", "Target", "Pace needed", "Status"]}
            widths={["", "w-48", "", "", "", ""]}
          >
            {sorted.map((v) => (
              <Tr key={v.id}>
                <Td first>
                  <span className="font-medium text-neutral-200">{v.name}</span>
                  <span className="ml-2 text-[11px] capitalize text-neutral-600">{v.category}</span>
                </Td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <div className="min-w-[90px] flex-1">
                      <ProgressBar
                        fraction={v.progressFraction}
                        elapsed={v.elapsedFraction}
                        status={v.status}
                      />
                    </div>
                    <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-neutral-400">
                      {v.progressPct}%
                    </span>
                  </div>
                </td>
                <Td>{v.currentFormatted}</Td>
                <Td>{v.targetFormatted}</Td>
                <Td muted>
                  {v.status === "completed" ? (
                    <span className="text-emerald-400">Hit</span>
                  ) : (
                    <span className={v.overdue ? "text-red-400" : ""}>{v.paceNeeded ?? "—"}</span>
                  )}
                </Td>
                <td className="px-3 py-2 text-right">
                  <StatusChip status={v.status} />
                </td>
              </Tr>
            ))}
          </TableShell>
        )}
      </Section>
    </div>
  );
}
