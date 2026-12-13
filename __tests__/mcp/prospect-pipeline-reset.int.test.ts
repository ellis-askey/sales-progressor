/**
 * @jest-environment node
 *
 * Business OS Batch 2A — guarded pipeline reset: isolated-DB integration test.
 * Runs ONLY via the isolated embedded-postgres runner:
 *   npm run mcp:confirm-jest -- "__tests__/mcp/prospect-pipeline-reset.int.test.ts"
 * (The runner boots a disposable postgres on 127.0.0.1:546x, pushes the full
 * schema and seeds fixtures; the guard below refuses any other database.)
 *
 * Proves the founder's §5.4 verification list against real rows:
 * archive works · chain rows untouched · archived vanish from active views ·
 * no automated outreach can pick archived rows · eligible archived matches are
 * reused (conversion reactivates) · repeated execution is safe · rollback
 * restores exactly this run's stamp · existing prospect loaders keep working.
 */
import { prisma } from "@/lib/prisma";
import {
  planPipelineReset,
  executePipelineReset,
  rollbackPipelineReset,
  verifyPipelineReset,
  planChecksum,
} from "@/lib/command/prospect-pipeline-reset";
import {
  getProspectSummary,
  getProspects,
  getPipeline,
  getFollowUpQueue,
  getReadyFlowSteps,
} from "@/lib/command/prospects";
import { convertProspectFromSignup } from "@/lib/prospects/signup-convert";

const TAG = "RESETTEST-";
jest.setTimeout(120_000);

async function cleanup() {
  const mine = await prisma.prospect.findMany({ where: { agencyName: { startsWith: TAG } }, select: { id: true } });
  const ids = mine.map((m) => m.id);
  if (ids.length) {
    await prisma.prospectFlowStep.deleteMany({ where: { flow: { prospectId: { in: ids } } } });
    await prisma.prospectFlow.deleteMany({ where: { prospectId: { in: ids } } });
    await prisma.prospectActivity.deleteMany({ where: { prospectId: { in: ids } } });
    await prisma.prospectContact.deleteMany({ where: { prospectId: { in: ids } } });
    await prisma.prospectEmail.deleteMany({ where: { prospectId: { in: ids } } });
    await prisma.prospect.deleteMany({ where: { id: { in: ids } } });
  }
}

let agencyId: string;
let p1: string, p2: string, p3: string, p6: string, pChain: string, pConverted: string, pArchived: string;

beforeAll(async () => {
  // Hard guard: isolated runner only. Never a shared database.
  expect(process.env.DATABASE_URL ?? "").toMatch(/127\.0\.0\.1:546\d/);
  await cleanup();

  // convertedAgencyId is @unique — the conversion test and the pre-converted
  // fixture must use DIFFERENT agencies.
  const agencies = await prisma.agency.findMany({ select: { id: true }, take: 2 });
  if (agencies.length === 0) throw new Error("Seeded agency fixture missing");
  agencyId = agencies[0].id;
  const secondAgencyId =
    agencies[1]?.id ??
    (await prisma.agency.create({ data: { name: TAG + "second-agency" }, select: { id: true } })).id;

  const mk = (name: string, data: Record<string, unknown> = {}) =>
    prisma.prospect.create({ data: { agencyName: TAG + name, source: "cold", ...data } }).then((p) => p.id);

  p1 = await mk("flowing");
  p2 = await mk("plain");
  p3 = await mk("modified-later");
  p6 = await mk("suppressed", { optedOutAt: new Date("2026-12-01T00:00:00Z") });
  pChain = await mk("chain", { source: "chain" });
  pConverted = await mk("converted", { convertedAgencyId: secondAgencyId, convertedAt: new Date() });
  pArchived = await mk("already-archived", { archivedAt: new Date("2026-11-01T00:00:00Z") });

  // p1 gets a live outreach flow with pending steps + a follow-up due.
  await prisma.prospect.update({ where: { id: p1 }, data: { nextFollowUpAt: new Date("2026-12-10T09:00:00Z") } });
  const flow = await prisma.prospectFlow.create({ data: { prospectId: p1, status: "active" } });
  await prisma.prospectFlowStep.createMany({
    data: [
      { flowId: flow.id, stepIndex: 0, templateKey: "intro", status: "queued", queuedAt: new Date() },
      { flowId: flow.id, stepIndex: 1, templateKey: "follow_up_1", status: "scheduled", scheduledFor: new Date("2026-12-20T08:00:00Z") },
    ],
  });
  // p6 gets a contact so signup-conversion can match it later.
  await prisma.prospectContact.create({
    data: { prospectId: p6, name: "Reset Test", email: "resettest-suppressed@example.com" },
  });
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

const mine = (ids: string[]) => ids.filter((id) => [p1, p2, p3, p6].includes(id));

describe("plan", () => {
  it("targets exactly the un-archived, un-converted, non-chain rows", async () => {
    const plan = await planPipelineReset(prisma);
    const planned = new Set(plan.ids);
    expect(planned.has(p1)).toBe(true);
    expect(planned.has(p2)).toBe(true);
    expect(planned.has(p3)).toBe(true);
    expect(planned.has(p6)).toBe(true); // suppressed is in scope; flags preserved
    expect(planned.has(pChain)).toBe(false);
    expect(planned.has(pConverted)).toBe(false);
    expect(planned.has(pArchived)).toBe(false);
    expect(plan.checksum).toBe(planChecksum(plan.ids));
    expect(plan.dependencyChecks.chainProspectsExcluded).toBeGreaterThanOrEqual(1);
  });
});

describe("execute → exclusions → idempotency → rollback", () => {
  let executedAt: string;
  let archivedIds: string[];

  it("dry run changes nothing", async () => {
    const plan = await planPipelineReset(prisma);
    const dry = await executePipelineReset(prisma, plan, { dryRun: true });
    expect(dry.dryRun).toBe(true);
    expect(dry.executedAt).toBeNull();
    const still = await prisma.prospect.count({ where: { id: { in: mine(plan.ids) }, archivedAt: null } });
    expect(still).toBe(4);
  });

  it("checksum tamper is refused", async () => {
    const plan = await planPipelineReset(prisma);
    await expect(
      executePipelineReset(prisma, { ...plan, ids: plan.ids.slice(1) }, {}),
    ).rejects.toThrow(/checksum mismatch/i);
  });

  it("executes with one shared stamp, halts flows, skips pending steps, writes audit", async () => {
    const plan = await planPipelineReset(prisma);
    const res = await executePipelineReset(prisma, plan, { dryRun: false });
    expect(res.dryRun).toBe(false);
    expect(res.executedAt).toBeTruthy();
    executedAt = res.executedAt as string;
    archivedIds = res.archivedIds;
    expect(mine(res.archivedIds)).toHaveLength(4);

    const rows = await prisma.prospect.findMany({ where: { id: { in: mine(archivedIds) } }, select: { archivedAt: true, optedOutAt: true } });
    for (const r of rows) expect(r.archivedAt?.toISOString()).toBe(executedAt);
    // Suppression preserved on the archived suppressed row.
    const sup = await prisma.prospect.findUnique({ where: { id: p6 }, select: { optedOutAt: true } });
    expect(sup?.optedOutAt).not.toBeNull();

    // Flows halted, steps skipped (none queued/scheduled survive).
    expect(await prisma.prospectFlow.count({ where: { prospectId: p1, status: "active" } })).toBe(0);
    expect(
      await prisma.prospectFlowStep.count({ where: { flow: { prospectId: p1 }, status: { in: ["queued", "scheduled"] } } }),
    ).toBe(0);

    // Audit activity per archived prospect.
    expect(await prisma.prospectActivity.count({ where: { prospectId: p1, type: "archived" } })).toBe(1);
  });

  it("archived rows vanish from every active view and queue", async () => {
    const [summary, list, pipeline, queue, ready] = await Promise.all([
      getProspectSummary(),
      getProspects({}),
      getPipeline(),
      getFollowUpQueue("all"),
      getReadyFlowSteps(),
    ]);
    const listIds = new Set(list.map((p) => p.id));
    for (const id of [p1, p2, p3, p6]) expect(listIds.has(id)).toBe(false);
    const pipelineIds = new Set(pipeline.flatMap((col) => col.cards).map((c) => c.id));
    for (const id of [p1, p2, p3, p6]) expect(pipelineIds.has(id)).toBe(false);
    expect(queue.some((q) => q.id === p1)).toBe(false);
    expect(ready.some((s) => s.prospectId === p1)).toBe(false);
    void summary; // summary counts are DB-global; per-id assertions above are the guarantee
  });

  it("repeated execution is a safe no-op (idempotent)", async () => {
    const plan2 = await planPipelineReset(prisma);
    // our rows are archived now, so they're not even in the new plan
    for (const id of [p1, p2, p3, p6]) expect(plan2.ids.includes(id)).toBe(false);
    const again = await executePipelineReset(
      prisma,
      { ids: [p1, p2], checksum: planChecksum([p1, p2]), plannedAt: new Date().toISOString() },
      { dryRun: false },
    );
    expect(again.archivedIds).toHaveLength(0);
    expect(again.skipped.map((s) => s.reason)).toEqual(["already_archived", "already_archived"]);
  });

  it("an eligible archived match is REUSED: signup conversion reactivates it", async () => {
    const res = await convertProspectFromSignup("resettest-suppressed@example.com", agencyId);
    expect(res.matched).toBe(true);
    const row = await prisma.prospect.findUnique({
      where: { id: p6 },
      select: { archivedAt: true, convertedAgencyId: true, optedOutAt: true },
    });
    expect(row?.archivedAt).toBeNull(); // reactivated by conversion
    expect(row?.convertedAgencyId).toBe(agencyId);
    expect(row?.optedOutAt).not.toBeNull(); // suppression NEVER bypassed/cleared
  });

  it("rollback restores only rows still bearing this run's stamp", async () => {
    const rb = await rollbackPipelineReset(prisma, { archivedIds: mine(archivedIds), executedAt });
    // p6's stamp was cleared by conversion → left untouched; p1,p2,p3 restored.
    expect(rb.restored).toBe(3);
    expect(rb.leftUntouched).toBe(1);
    const rows = await prisma.prospect.findMany({ where: { id: { in: [p1, p2, p3] } }, select: { archivedAt: true } });
    for (const r of rows) expect(r.archivedAt).toBeNull();
  });

  it("a row modified after planning is skipped, not archived blind", async () => {
    const plan = await planPipelineReset(prisma);
    expect(plan.ids).toEqual(expect.arrayContaining([p1, p2, p3]));
    // Touch p3 after the plan (updatedAt bumps past plannedAt).
    await new Promise((r) => setTimeout(r, 25));
    await prisma.prospect.update({ where: { id: p3 }, data: { notes: "touched after plan" } });
    const res = await executePipelineReset(prisma, plan, { dryRun: false });
    expect(res.archivedIds).toEqual(expect.arrayContaining([p1, p2]));
    expect(res.archivedIds.includes(p3)).toBe(false);
    expect(res.skipped.find((s) => s.id === p3)?.reason).toBe("modified_since_plan");
  });

  it("chain rows and verification snapshot stay coherent", async () => {
    const v = await verifyPipelineReset(prisma);
    expect(v.activeFlowsOnArchived).toBe(0);
    expect(v.queuedStepsOnArchived).toBe(0);
    const chain = await prisma.prospect.findUnique({ where: { id: pChain }, select: { archivedAt: true } });
    expect(chain?.archivedAt).toBeNull();
  });
});
