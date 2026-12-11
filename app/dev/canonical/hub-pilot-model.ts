import { REQUIREMENTS } from "./acceptance-ledger";

export type PilotStatus = "verified" | "failed" | "blocked" | "outstanding" | "deferred" | "excepted" | "not-applicable";
export type PilotCategory = "Canonical coverage" | "Functional verification" | "Design compliance" | "Responsive verification" | "Accessibility" | "Release readiness";

export type PilotCheck = {
  id: string;
  requirement: string;
  title: string;
  category: PilotCategory;
  scope: string;
  sources?: readonly string[];
};

export type PilotEvidence = {
  check: string;
  status: PilotStatus;
  artifact: string;
  note: string;
  approval?: string;
  fingerprints?: Readonly<Record<string, string>>;
};

const categoryOf = (group: string): PilotCategory => {
  if (group === "components") return "Canonical coverage";
  if (group === "accessibility") return "Accessibility";
  if (group === "responsive") return "Responsive verification";
  if (group === "functional" || group === "integration") return "Functional verification";
  return "Design compliance";
};

const decisionIds = new Set(["page.visual-approval", "page.final-acceptance", "page.release-readiness"]);

// Keep a page-wide remainder for each mandatory requirement. A scoped check may
// establish part of the requirement without silently closing the remainder.
export const mandatoryHubChecks: PilotCheck[] = REQUIREMENTS
  .filter(({ id }) => !decisionIds.has(id))
  .map(({ id, group, title }) => ({
    id: id === "components.page-reconciliation" ? "mandatory." + id : "remaining." + id,
    requirement: id,
    title,
    category: categoryOf(group),
    scope: "All applicable Hub compositions, variants and accounts beyond individually recorded checks",
  }));

export function reconcilePilot(checks: readonly PilotCheck[], evidence: readonly PilotEvidence[], current: Readonly<Record<string, string>>) {
  const issues: string[] = [];
  const ids = new Set(checks.map(({ id }) => id));
  for (const item of evidence) {
    if (!ids.has(item?.check)) issues.push("Evidence references an unknown check");
  }

  return {
    rows: checks.map((check) => {
      const records = evidence.filter((item) => item?.check === check.id);
      const item = records[0];
      if (!item) return { check, status: "outstanding" as const };
      const statuses = ["verified", "failed", "blocked", "outstanding", "deferred", "excepted", "not-applicable"];
      const needsApproval = item.status === "deferred" || item.status === "excepted" || item.status === "not-applicable";
      const validText = (value: unknown) => typeof value === "string" && value.trim().length > 0;
      const sourcedResult = item.status === "verified" || item.status === "failed";
      const sources = check.sources ?? [];
      if (records.length !== 1 || !statuses.includes(item.status) || !validText(item.artifact) ||
          !validText(item.note) || (needsApproval && !validText(item.approval)) ||
          (sourcedResult && (!sources.length || !sources.every((source) => /^[a-f0-9]{64}$/.test(item.fingerprints?.[source] ?? ""))))) {
        issues.push(check.id + ": duplicate or malformed evidence");
        return { check, status: "outstanding" as const };
      }
      if (sourcedResult && sources.some((source) => current[source] !== item.fingerprints?.[source])) {
        return { check, evidence: item, status: "outstanding" as const, needsRevalidation: true };
      }
      return { check, evidence: item, status: item.status };
    }),
    issues,
  };
}
