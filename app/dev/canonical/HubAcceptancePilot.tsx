import { hubPilot } from "./hub-acceptance-pilot";
import type { PilotStatus } from "./hub-pilot-model";

const labels: Record<PilotStatus, string> = {
  verified: "Verified",
  failed: "Failed",
  blocked: "Blocked",
  outstanding: "Outstanding",
  deferred: "Deferred",
  excepted: "Excepted",
  "not-applicable": "Not applicable",
};

export function HubAcceptancePilot({ visuallyApproved }: { visuallyApproved: boolean }) {
  const { rows, issues, coverage } = hubPilot();
  const categories = [...new Set(rows.map(({ check }) => check.category))];
  return <section className="space-y-2 rounded-lg border border-[var(--agent-border-subtle)] p-3" aria-labelledby="hub-pilot-title">
    <h3 id="hub-pilot-title" className="font-semibold">Hub scoped evidence pilot</h3>
    <p>Visual approval {visuallyApproved ? "recorded" : "outstanding"} · {coverage}/9 compositions registered · Release readiness open</p>
    <p>The pilot counts individual checks. The full mandatory checklist and historical review remain below.</p>
    {issues.map((issue) => <p key={issue}>Evidence issue · {issue}</p>)}
    {categories.map((category) => {
      const checks = rows.filter(({ check }) => check.category === category);
      const verified = checks.filter(({ status }) => status === "verified").length;
      const applicable = checks.filter(({ status }) => status !== "not-applicable").length;
      const other = (Object.keys(labels) as PilotStatus[]).filter((status) => status !== "verified")
        .map((status) => ({ label: labels[status], count: checks.filter((row) => row.status === status).length }))
        .filter(({ count }) => count > 0);
      return <details key={category} className="border-t border-[var(--agent-border-subtle)] pt-2">
        <summary className="cursor-pointer">
          {category} · {verified}/{applicable} verified{other.map(({ label, count }) => " · " + count + " " + label.toLowerCase())}
        </summary>
        <ul className="mt-2 space-y-2">
          {checks.map(({ check, status, evidence, ...row }) => <li key={check.id}>
            <strong>{check.title}</strong> · {labels[status]}{("needsRevalidation" in row && row.needsRevalidation) ? " · prior result needs revalidation" : ""}
            <p>{check.scope} · <code>{check.requirement}</code></p>
            {evidence && <p>{evidence.note} {evidence.approval} · <code>{evidence.artifact}</code></p>}
          </li>)}
        </ul>
      </details>;
    })}
  </section>;
}
