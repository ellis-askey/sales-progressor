/** @jest-environment node */
import { REQUIREMENTS } from "@/app/dev/canonical/acceptance-ledger";
import { mandatoryHubChecks, reconcilePilot, type PilotCheck, type PilotEvidence } from "@/app/dev/canonical/hub-pilot-model";

const hash = "a".repeat(64);
const check: PilotCheck = {
  id: "forecast", requirement: "functional.rules", title: "Forecast day", category: "Functional verification",
  scope: "Service query", sources: ["forecast.ts"],
};
const shell: PilotCheck = { ...check, id: "shell", sources: ["shell.ts"] };
const pass: PilotEvidence = { check: "forecast", status: "verified", artifact: "forecast.test.ts", note: "Scoped result.", fingerprints: { "forecast.ts": hash } };
const shellPass: PilotEvidence = { ...pass, check: "shell", fingerprints: { "shell.ts": hash } };

test("pilot keeps a mandatory row for every non-decision requirement", () => {
  const decisions = ["page.visual-approval", "page.final-acceptance", "page.release-readiness"];
  expect(mandatoryHubChecks.map(({ requirement }) => requirement)).toEqual(REQUIREMENTS.map(({ id }) => id).filter((id) => !decisions.includes(id)));
});

test("only a check whose own source changes needs revalidation", () => {
  const { rows } = reconcilePilot([check, shell], [pass, shellPass], { "forecast.ts": hash, "shell.ts": "b".repeat(64) });
  expect(rows.map(({ status }) => status)).toEqual(["verified", "outstanding"]);
  expect(rows[1]).toMatchObject({ needsRevalidation: true, evidence: shellPass });
});

test("malformed or duplicate evidence is isolated to its own check", () => {
  const { rows, issues } = reconcilePilot([check, shell], [pass, shellPass, { ...shellPass, note: "" }], { "forecast.ts": hash, "shell.ts": hash });
  expect(rows.map(({ status }) => status)).toEqual(["verified", "outstanding"]);
  expect(issues).toHaveLength(1);
});

test("deferral and exceptions require approval and do not become verified", () => {
  const { rows } = reconcilePilot([check, shell], [
    { ...pass, status: "deferred", approval: "Deferred by Ellis" },
    { ...shellPass, status: "excepted" },
  ], {});
  expect(rows.map(({ status }) => status)).toEqual(["deferred", "outstanding"]);
});
