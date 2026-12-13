/**
 * Business OS Batch 2A — pipeline reset: DB-free evidence.
 *
 * Static source guards for every archived-exclusion fix (each cited the exact
 * site in the Batch 2A survey), plus pure-logic tests for the plan checksum
 * and criteria shape. Live behaviour is covered by the isolated-DB suite
 * __tests__/mcp/prospect-pipeline-reset.int.test.ts (run via mcp:confirm-jest).
 */
import fs from "fs";
import path from "path";
import { planChecksum, resetCriteria, RESET_REASON } from "@/lib/command/prospect-pipeline-reset";

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, ...p.split("/")), "utf8");

describe("archived-exclusion source guards (survey gaps, one per fix)", () => {
  it("campaign funnel excludes archived prospects", () => {
    const src = read("lib/outreach/metrics.ts");
    expect(src).toMatch(/loadFunnelData[\s\S]{0,400}where: \{ archivedAt: null \}/);
  });

  it("import dedupe INCLUDES archived prospects (no duplicate on re-import)", () => {
    const src = read("lib/prospects/import-core.ts");
    const importOne = src.slice(src.indexOf("export async function importOne"));
    const candidateBlock = importOne.slice(0, importOne.indexOf("select:"));
    expect(candidateBlock).not.toContain("archivedAt: null");
  });

  it("ready-flow-steps (digest/queue) excludes archived prospects", () => {
    expect(read("lib/command/prospects.ts")).toContain(
      'where: { status: "queued", flow: { status: "active", prospect: { archivedAt: null } } }',
    );
  });

  it("flow tick queueDueSteps excludes archived prospects", () => {
    expect(read("lib/prospects/flow-ops.ts")).toContain(
      'flow: { status: "active", prospect: { archivedAt: null } }',
    );
  });

  it("campaign dispatch due-step selection excludes archived prospects", () => {
    expect(read("lib/outreach/launch.ts")).toMatch(
      /status: \{ in: \["queued", "scheduled"\] \},[\s\S]{0,200}prospect: \{ archivedAt: null \}/,
    );
  });

  it("send-time re-check treats archived as suppressed", () => {
    const src = read("lib/outreach/experiment-send.ts");
    expect(src).toContain("archivedAt: true");
    expect(src).toMatch(/suppressed = !prospect \|\| prospect\.optedOutAt \|\| prospect\.bouncedAt \|\| prospect\.archivedAt/);
  });

  it("queued-sends summary excludes archived prospects", () => {
    expect(read("lib/outreach/sends.ts")).toContain('prospect: { archivedAt: null }');
  });

  it("bulk archive halts active flows at source", () => {
    const src = read("app/actions/prospects.ts");
    const fn = src.slice(src.indexOf("bulkArchiveProspectsAction"));
    expect(fn.slice(0, 900)).toContain('haltActiveFlows(id, "archived")');
  });

  it("conversion (signup + manual) reactivates an archived record", () => {
    expect(read("lib/prospects/signup-convert.ts")).toMatch(/convertedAgencyId: agencyId[\s\S]{0,120}archivedAt: null/);
    expect(read("app/actions/prospects.ts")).toMatch(/convertedAgencyId: agencyId, convertedAt: new Date\(\)[\s\S]{0,160}archivedAt: null/);
  });

  it("archive execution is transactional (no partial-archive state)", () => {
    const src = read("lib/command/prospect-pipeline-reset.ts");
    expect(src).toMatch(/\$transaction\(\[\s*[\s\S]*updateMany[\s\S]*prospectActivity\.createMany/);
  });
});

describe("plan integrity", () => {
  it("checksum is order-independent and tamper-evident", () => {
    const a = planChecksum(["p2", "p1", "p3"]);
    const b = planChecksum(["p1", "p3", "p2"]);
    const c = planChecksum(["p1", "p3"]);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("criteria exclude chain provenance and conversions, and only target un-archived rows", () => {
    const where = resetCriteria();
    expect(where).toEqual({
      archivedAt: null,
      convertedAgencyId: null,
      source: { not: "chain" },
      sourceChainLinkId: null,
    });
    expect(RESET_REASON).toBe("pipeline_reset_2027");
  });
});
