/**
 * @jest-environment node
 *
 * Business OS Batch 5 §3.1/§3.3 — daily-allowance atomicity under REAL
 * concurrency, on a real isolated database. Runs ONLY via:
 *   npm run mcp:confirm-jest -- "__tests__/mcp/outreach-allowance.int.test.ts"
 * (disposable embedded postgres on 127.0.0.1:546x; the guard below refuses
 * any other database).
 *
 * Proves, against real rows and genuinely concurrent workers:
 * - the warm-up cap is NEVER over-admitted, even with 12 workers racing for 5
 *   slots ACROSS TWO campaigns (the allowance is mailbox-wide, not per-campaign);
 * - losers self-revert to pending and send on a later cycle (no lost sends);
 * - conservative accounting: pre-existing `uncertain` and `sending` rows hold
 *   their allowance slots;
 * - an UncertainSendError parks the row as uncertain WITH its draft id, is
 *   terminal for the step (no re-dispatch), and still counts against allowance.
 */
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { sendExperimentStep, type SendTransport } from "@/lib/outreach/experiment-send";
import { startOfLondonDay } from "@/lib/outreach/send-limits";

const TAG = "ALLOWTEST-";
jest.setTimeout(120_000);

async function cleanup() {
  const mine = await prisma.prospect.findMany({ where: { agencyName: { startsWith: TAG } }, select: { id: true } });
  const ids = mine.map((m) => m.id);
  if (ids.length) {
    await prisma.prospectFlowStep.deleteMany({ where: { flow: { prospectId: { in: ids } } } });
    await prisma.prospectFlow.deleteMany({ where: { prospectId: { in: ids } } });
    await prisma.prospectActivity.deleteMany({ where: { prospectId: { in: ids } } });
    await prisma.prospectEmail.deleteMany({ where: { prospectId: { in: ids } } });
    await prisma.prospect.deleteMany({ where: { id: { in: ids } } });
  }
  await prisma.outreachExperiment.deleteMany({ where: { title: { startsWith: TAG } } });
}

let expA: string, expB: string;
const savedEnv: Record<string, string | undefined> = {};

/** A prospect with an active experiment flow and one fully-drafted step 0. */
async function mkStep(i: number, experimentId: string): Promise<{ stepId: string; prospectId: string }> {
  const prospect = await prisma.prospect.create({
    data: { agencyName: `${TAG}agency-${i}`, source: "cold", status: "new" },
  });
  const flow = await prisma.prospectFlow.create({
    data: { prospectId: prospect.id, status: "active", experimentId },
  });
  const step = await prisma.prospectFlowStep.create({
    data: {
      flowId: flow.id,
      stepIndex: 0,
      templateKey: "exp-step-0",
      status: "scheduled",
      scheduledFor: new Date(),
      toEmail: `prospect-${i}-${randomUUID().slice(0, 8)}@gmail.com`,
      subject: "Hello {{firstName}}",
      body: "A short note for {{agencyName}}.",
    },
  });
  return { stepId: step.id, prospectId: prospect.id };
}

beforeAll(async () => {
  // Hard guard: isolated runner only. Never a shared database.
  expect(process.env.DATABASE_URL ?? "").toMatch(/127\.0\.0\.1:546\d/);
  savedEnv.AI_OUTREACH_FROM_EMAIL = process.env.AI_OUTREACH_FROM_EMAIL;
  savedEnv.AI_OUTREACH_FROM_NAME = process.env.AI_OUTREACH_FROM_NAME;
  process.env.AI_OUTREACH_FROM_EMAIL = "hello@salesprogressorapp.co.uk";
  process.env.AI_OUTREACH_FROM_NAME = "Ellis Askey";
  await cleanup();
  expA = (await prisma.outreachExperiment.create({ data: { title: `${TAG}campaign-A` } })).id;
  expB = (await prisma.outreachExperiment.create({ data: { title: `${TAG}campaign-B` } })).id;
});

afterAll(async () => {
  await cleanup();
  for (const k of Object.keys(savedEnv)) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
  await prisma.$disconnect();
});

describe("§3.1 — the daily allowance is atomically reserved across workers AND campaigns", () => {
  it("12 concurrent workers, 2 campaigns, cap 5 → never more than 5 admitted; losers revert to pending and send later", async () => {
    const CAP = 5;
    // 6 steps in campaign A + 6 in campaign B — one shared mailbox allowance.
    const steps = await Promise.all(
      Array.from({ length: 12 }, (_, i) => mkStep(i, i % 2 === 0 ? expA : expB)),
    );

    let transported = 0;
    const transport: SendTransport = async () => {
      transported++;
      await new Promise((r) => setTimeout(r, 5 + Math.floor(Math.random() * 20))); // jitter widens the race window
      return { sgMessageId: `IMM-${randomUUID().slice(0, 8)}` };
    };

    // Genuinely concurrent: all 12 steps dispatched at once, each enforcing
    // the post-claim atomic check against the same live database.
    const outcomes = await Promise.all(
      steps.map((s) => sendExperimentStep({ stepId: s.stepId, transport, dailyCap: CAP })),
    );

    const accepted = outcomes.filter((o) => o === "accepted").length;
    const deferred = outcomes.filter((o) => o === "deferred_allowance").length;
    expect(accepted + deferred).toBe(12); // nothing lost, nothing failed
    expect(accepted).toBeGreaterThanOrEqual(1);
    expect(accepted).toBeLessThanOrEqual(CAP); // THE invariant: never over-admitted
    expect(transported).toBe(accepted); // a deferred worker never reached the provider

    // Database truth agrees with the outcomes.
    const dayStart = startOfLondonDay(new Date());
    const dbAccepted = await prisma.prospectEmail.count({
      where: { experimentId: { in: [expA, expB] }, sendState: "accepted", acceptedAt: { gte: dayStart } },
    });
    expect(dbAccepted).toBe(accepted);
    const dbPending = await prisma.prospectEmail.findMany({
      where: { experimentId: { in: [expA, expB] }, sendState: "pending" },
      select: { dispatchStartedAt: true },
    });
    expect(dbPending.length).toBe(deferred);
    for (const row of dbPending) expect(row.dispatchStartedAt).toBeNull(); // slot fully released
    // No row was left stuck in "sending".
    expect(await prisma.prospectEmail.count({ where: { experimentId: { in: [expA, expB] }, sendState: "sending" } })).toBe(0);

    // Both campaigns drew from ONE allowance pool: combined admitted ≤ cap.
    const perExp = await prisma.prospectEmail.groupBy({
      by: ["experimentId"],
      where: { experimentId: { in: [expA, expB] }, sendState: "accepted" },
      _count: { _all: true },
    });
    expect(perExp.reduce((n, g) => n + g._count._all, 0)).toBeLessThanOrEqual(CAP);

    // A later cycle (allowance freed: higher cap) sends a previously deferred
    // step — deferral is a delay, not a loss.
    const deferredStep = steps[outcomes.findIndex((o) => o === "deferred_allowance")];
    if (deferredStep) {
      const retry = await sendExperimentStep({ stepId: deferredStep.stepId, transport, dailyCap: 50 });
      expect(retry).toBe("accepted");
    }
  });

  it("conservative accounting: pre-existing uncertain + sending rows HOLD allowance slots", async () => {
    await cleanupEmails();
    const CAP = 5;
    // Seed 2 uncertain + 1 in-flight sending submission today (3 slots held).
    const holder = await mkStep(100, expA);
    for (let i = 0; i < 3; i++) {
      await prisma.prospectEmail.create({
        data: {
          prospectId: holder.prospectId,
          toEmail: `held-${i}@gmail.com`,
          subject: "s",
          body: "b",
          experimentId: expA,
          sendDedupeKey: `${expA}:${holder.prospectId}:${90 + i}`,
          sendState: i < 2 ? "uncertain" : "sending",
          dispatchStartedAt: new Date(),
          replyToken: randomUUID().replace(/-/g, ""),
        },
      });
    }
    const steps = await Promise.all(Array.from({ length: 6 }, (_, i) => mkStep(200 + i, expB)));
    const transport: SendTransport = async () => ({ sgMessageId: `IMM-${randomUUID().slice(0, 8)}` });
    const outcomes = await Promise.all(
      steps.map((s) => sendExperimentStep({ stepId: s.stepId, transport, dailyCap: CAP })),
    );
    const accepted = outcomes.filter((o) => o === "accepted").length;
    expect(accepted).toBeLessThanOrEqual(CAP - 3); // only the 2 free slots are admittable
    expect(outcomes.filter((o) => o === "deferred_allowance").length).toBe(6 - accepted);
  });
});

describe("§3.3 — ambiguous submissions are terminal-until-evidence on real rows", () => {
  it("UncertainSendError → row uncertain WITH draft id; the step can never re-dispatch; the slot stays held", async () => {
    await cleanupEmails();
    const s = await mkStep(300, expA);
    const uncertainTransport: SendTransport = async () => {
      const e = new Error("UNCERTAIN_SEND:DRAFT-XYZ:gateway timeout");
      e.name = "UncertainSendError";
      throw e;
    };
    const outcome = await sendExperimentStep({ stepId: s.stepId, transport: uncertainTransport, dailyCap: 50 });
    expect(outcome).toBe("uncertain_submission");

    const row = await prisma.prospectEmail.findFirst({ where: { prospectId: s.prospectId } });
    expect(row?.sendState).toBe("uncertain");
    expect(row?.sgMessageId).toBe("DRAFT-XYZ"); // reconciliation's mailbox lookup key
    expect(row?.dispatchStartedAt).not.toBeNull(); // still holding its allowance slot

    // The step is terminal: a retry (even with a now-working transport) is refused.
    let retried = 0;
    const workingTransport: SendTransport = async () => { retried++; return { sgMessageId: "IMM-NEW" }; };
    expect(await sendExperimentStep({ stepId: s.stepId, transport: workingTransport, dailyCap: 50 })).toBe("already_terminal");
    expect(retried).toBe(0);

    // And its held slot is visible to the allowance: cap 1 admits nothing else.
    const s2 = await mkStep(301, expB);
    expect(await sendExperimentStep({ stepId: s2.stepId, transport: workingTransport, dailyCap: 1 })).toBe("deferred_allowance");
    expect(retried).toBe(0);
  });

  it("a plain pre-acceptance failure stays retryable (the known-not-sent path is unchanged)", async () => {
    await cleanupEmails();
    const s = await mkStep(400, expA);
    const failing: SendTransport = async () => { throw new Error("DNS refused"); };
    expect(await sendExperimentStep({ stepId: s.stepId, transport: failing, dailyCap: 50 })).toBe("failed_before_acceptance");
    const working: SendTransport = async () => ({ sgMessageId: "IMM-RETRY" });
    expect(await sendExperimentStep({ stepId: s.stepId, transport: working, dailyCap: 50 })).toBe("accepted");
  });
});

/** Clear ProspectEmail rows between scenarios (fixtures/prospects are kept). */
async function cleanupEmails() {
  await prisma.prospectEmail.deleteMany({ where: { prospect: { agencyName: { startsWith: TAG } } } });
}
