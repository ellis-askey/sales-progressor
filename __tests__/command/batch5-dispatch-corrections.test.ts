/**
 * Business OS Batch 5 §3 — dispatch correctness corrections:
 * §3.1 conservative + post-claim-atomic daily allowance (behavioural DB test in
 *      __tests__/mcp/outreach-allowance.int.test.ts; wiring verified here),
 * §3.2 "contacted" is a mailbox-confirmed fact, never a Graph 202,
 * §3.3 an uncertain send with no provider id is NEVER resolved by timeout,
 * §3.4 sync-before-batch is a mandatory production path, not an optional hook.
 * Mocked Graph + mocked DB only — no live Microsoft calls by authorisation.
 */
import fs from "fs";
import path from "path";
import {
  reconcileUncertainSends,
  resolveUncertainSend,
  syncOutreachMailbox,
  runGraphDispatchCycle,
  processOutreachInbox,
  type GraphMailClient,
  type DispatchDb,
} from "@/lib/outreach/graph-dispatch";

jest.mock("@/lib/outreach/launch", () => ({
  processExperimentSends: jest.fn(async () => ({ accepted: 1, failed: 0, uncertain: 0, suppressed: 0, pending: 0, sentThisRun: 1, withinHours: true })),
}));
jest.mock("@/lib/prospects/flow-ops", () => ({
  haltActiveFlows: jest.fn(async () => {}),
  advanceFlowAfterSend: jest.fn(async () => {}),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { processExperimentSends } = require("@/lib/outreach/launch") as { processExperimentSends: jest.Mock };

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, ...p.split("/")), "utf8");

const now = new Date("2026-12-15T10:00:00Z"); // Tuesday, business hours
const LONG_AGO = new Date(now.getTime() - 2 * 60 * 60 * 1000); // well past any window

const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of ["OUTREACH_DISPATCH_ENABLED", "OUTREACH_MAILBOX_ADDRESS"]) saved[k] = process.env[k];
  process.env.OUTREACH_DISPATCH_ENABLED = "true";
  process.env.OUTREACH_MAILBOX_ADDRESS = "hello@salesprogressorapp.co.uk";
  processExperimentSends.mockClear();
});
afterEach(() => {
  for (const k of Object.keys(saved)) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

type AnyRec = Record<string, unknown>;
function makeDb(over: AnyRec = {}): DispatchDb & AnyRec {
  const base: AnyRec = {
    outlookConnection: {
      findFirst: jest.fn(async () => ({
        id: "c1", needsReconnect: false, lastError: null,
        lastInboxSyncAt: new Date(now.getTime() - 60_000),
        inboxDeltaLink: "https://graph.microsoft.com/v1.0/old-inbox-delta",
        sentDeltaLink: "https://graph.microsoft.com/v1.0/old-sent-delta",
      })),
      update: jest.fn(async (_args: unknown) => ({})),
      updateMany: jest.fn(async (_args: unknown) => ({ count: 1 })),
    },
    prospectEmail: {
      findMany: jest.fn(async () => []),
      findFirst: jest.fn(async () => null),
      update: jest.fn(async (_args: unknown) => ({})),
      updateMany: jest.fn(async () => ({ count: 0 })),
      count: jest.fn(async () => 0),
    },
    outreachMailboxMessage: {
      findMany: jest.fn(async () => []),
      createMany: jest.fn(async (a: { data: unknown[] }) => ({ count: a.data.length })),
      update: jest.fn(async (_args: unknown) => ({})),
      // Batch 7 §2.2: resolving an uncertain send to accepted/not-sent now also
      // stamps/releases any conversational-reply ledger claim pointing at it.
      updateMany: jest.fn(async (_args: unknown) => ({ count: 0 })),
      count: jest.fn(async () => 0),
      groupBy: jest.fn(async () => []),
    },
    prospect: {
      findFirst: jest.fn(async () => null),
      update: jest.fn(async (_args: unknown) => ({})),
      updateMany: jest.fn(async (_args: unknown) => ({ count: 1 })),
    },
    prospectActivity: { create: jest.fn(async (_args: unknown) => ({})) },
    prospectFlowStep: {},
    prospectFlow: {},
  };
  for (const key of Object.keys(over)) base[key] = { ...(base[key] as AnyRec), ...(over[key] as AnyRec) };
  return base as DispatchDb & AnyRec;
}

const emptyDeltaClient: GraphMailClient = {
  createDraft: async () => ({ id: "d" }),
  createReplyDraft: async () => ({ id: "rd" }),
  sendDraft: async () => {},
  getMessage: async () => null,
  getMessageContent: async () => null,
  listDelta: async () => ({ messages: [], cursor: "https://graph.microsoft.com/v1.0/new-delta", reset: false }),
};

describe("§3.3 — reconciliation is evidence-based, never timeout-based", () => {
  it("a row with NO provider id stays uncertain forever (no timeout flip), marked for human resolution", async () => {
    const update = jest.fn(async (_args: unknown) => ({}));
    const db = makeDb({
      prospectEmail: {
        findMany: jest.fn(async () => [{ id: "pe1", sgMessageId: null, dispatchStartedAt: LONG_AGO, failReason: "UNCERTAIN_SEND" }]),
        update,
      },
    });
    const res = await reconcileUncertainSends(db, emptyDeltaClient, { now });
    expect(res).toEqual({ resolvedAccepted: 0, resolvedFailed: 0, stillUncertain: 0, needsHumanResolution: 1 });
    // The ONLY write is the UNRESOLVABLE marker — sendState is never touched.
    expect(update).toHaveBeenCalledTimes(1);
    const arg = update.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(arg.data.sendState).toBeUndefined();
    expect(String(arg.data.failReason)).toContain("UNRESOLVABLE");
  });

  it("the UNRESOLVABLE marker is written once, not re-stamped every cycle", async () => {
    const update = jest.fn(async (_args: unknown) => ({}));
    const db = makeDb({
      prospectEmail: {
        findMany: jest.fn(async () => [{ id: "pe1", sgMessageId: null, dispatchStartedAt: LONG_AGO, failReason: "UNRESOLVABLE: no provider id captured" }]),
        update,
      },
    });
    const res = await reconcileUncertainSends(db, emptyDeltaClient, { now });
    expect(res.needsHumanResolution).toBe(1);
    expect(update).not.toHaveBeenCalled();
  });

  it("message found and NOT a draft → accepted (evidence of sending)", async () => {
    const update = jest.fn(async (_args: unknown) => ({}));
    const db = makeDb({
      prospectEmail: {
        findMany: jest.fn(async () => [{ id: "pe1", sgMessageId: "IMM-1", dispatchStartedAt: LONG_AGO, failReason: null }]),
        update,
      },
    });
    const client = { ...emptyDeltaClient, getMessage: async () => ({ id: "IMM-1", sentDateTime: "2026-12-15T09:59:00Z", isDraft: false }) };
    const res = await reconcileUncertainSends(db, client, { now });
    expect(res.resolvedAccepted).toBe(1);
    expect((update.mock.calls[0][0] as { data: Record<string, unknown> }).data.sendState).toBe("accepted");
  });

  it("Batch 6 §3.2: STILL A DRAFT past the window is NOT evidence of non-sending — parked, never auto-retried; within the window → still uncertain", async () => {
    const update = jest.fn(async (_args: unknown) => ({}));
    const db = makeDb({
      prospectEmail: {
        findMany: jest.fn(async () => [
          { id: "peOld", sgMessageId: "IMM-old", dispatchStartedAt: LONG_AGO, failReason: null },
          { id: "peNew", sgMessageId: "IMM-new", dispatchStartedAt: new Date(now.getTime() - 60_000), failReason: null },
        ]),
        update,
      },
    });
    const client = { ...emptyDeltaClient, getMessage: async (_m: string, id: string) => ({ id, sentDateTime: null, isDraft: true }) };
    const res = await reconcileUncertainSends(db, client, { now });
    expect(res.resolvedFailed).toBe(0); // NO automatic path to retryable exists any more
    expect(res.needsHumanResolution).toBe(1);
    expect(res.stillUncertain).toBe(1);
    // The only write is the parking marker — sendState untouched, provider id intact.
    const parkWrite = update.mock.calls.find((c) => (c[0] as { where: { id: string } }).where.id === "peOld")![0] as { data: Record<string, unknown> };
    expect(parkWrite.data.sendState).toBeUndefined();
    expect(parkWrite.data.sgMessageId).toBeUndefined();
    expect(String(parkWrite.data.failReason)).toContain("UNRESOLVABLE");
    expect(String(parkWrite.data.failReason)).toContain("MAY still complete");
  });

  it("Batch 6 §3.2: NOT FOUND past the window is also parked (a 404 can follow a deleted-after-send item — auto-retry = duplicate)", async () => {
    const update = jest.fn(async (_args: unknown) => ({}));
    const db = makeDb({
      prospectEmail: {
        findMany: jest.fn(async () => [{ id: "pe1", sgMessageId: "IMM-GONE", dispatchStartedAt: LONG_AGO, failReason: null }]),
        update,
      },
    });
    const res = await reconcileUncertainSends(db, emptyDeltaClient, { now }); // getMessage → null
    expect(res.resolvedFailed).toBe(0);
    expect(res.needsHumanResolution).toBe(1);
    const parkWrite = update.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(parkWrite.data.sendState).toBeUndefined();
    expect(String(parkWrite.data.failReason)).toContain("UNRESOLVABLE");
  });

  it("explicit controlled resolution: confirmed_not_sent requires a note, flips atomically, and only from uncertain", async () => {
    const updateMany = jest.fn(async (_args: unknown) => ({ count: 1 }));
    const db = makeDb({
      prospectEmail: {
        findFirst: jest.fn(async () => ({ id: "pe1", sendDedupeKey: "exp1:pr1:0", prospectId: "pr1" })),
        updateMany,
      },
    });
    // Note is mandatory — no silent resolutions.
    expect((await resolveUncertainSend(db, "pe1", { outcome: "confirmed_not_sent", note: "   " })).ok).toBe(false);
    const res = await resolveUncertainSend(db, "pe1", { outcome: "confirmed_not_sent", note: "checked Sent+Deleted — absent" });
    expect(res).toEqual({ ok: true, outcome: "confirmed_not_sent" });
    const write = updateMany.mock.calls[0][0] as { where: Record<string, unknown>; data: Record<string, unknown> };
    expect(write.where.sendState).toBe("uncertain"); // atomic guard: lost race = no-op
    expect(write.data.sendState).toBe("failed_before_acceptance");
    expect(String(write.data.failReason)).toContain("manually resolved");
  });

  it("explicit controlled resolution: confirmed_sent flips to accepted, marks the owning flow step sent and advances the sequence", async () => {
    const stepUpdate = jest.fn(async (_args: unknown) => ({}));
    const db = makeDb({
      prospectEmail: {
        findFirst: jest.fn(async () => ({ id: "pe1", sendDedupeKey: "exp1:pr1:0", prospectId: "pr1" })),
        updateMany: jest.fn(async (_args: unknown) => ({ count: 1 })),
      },
      prospectFlowStep: {
        findFirst: jest.fn(async () => ({ id: "step1", flowId: "flow1" })),
        update: stepUpdate,
      },
    });
    const res = await resolveUncertainSend(db, "pe1", { outcome: "confirmed_sent", note: "visible in Sent Items 10:04" });
    expect(res).toEqual({ ok: true, outcome: "confirmed_sent" });
    const stepWrite = stepUpdate.mock.calls[0][0] as { data: Record<string, unknown> };
    expect(stepWrite.data.status).toBe("sent");
    expect(stepWrite.data.prospectEmailId).toBe("pe1");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { advanceFlowAfterSend } = require("@/lib/prospects/flow-ops") as { advanceFlowAfterSend: jest.Mock };
    expect(advanceFlowAfterSend).toHaveBeenCalledWith("flow1", 0);
  });

  it("a Graph lookup FAILURE is not evidence: row stays uncertain even past the window", async () => {
    const update = jest.fn(async (_args: unknown) => ({}));
    const db = makeDb({
      prospectEmail: {
        findMany: jest.fn(async () => [{ id: "pe1", sgMessageId: "IMM-1", dispatchStartedAt: LONG_AGO, failReason: null }]),
        update,
      },
    });
    const client = { ...emptyDeltaClient, getMessage: async () => { throw new Error("503"); } };
    const res = await reconcileUncertainSends(db, client, { now });
    expect(res.stillUncertain).toBe(1);
    expect(update).not.toHaveBeenCalled();
  });
});

describe("§3.4 — sync-before-batch is a REAL, mandatory execution path", () => {
  it("a failed delta sync blocks the batch and records lastError (fail closed, honest health)", async () => {
    const connUpdate = jest.fn(async (_args: unknown) => ({}));
    const db = makeDb({ outlookConnection: { update: connUpdate } });
    const client = { ...emptyDeltaClient, listDelta: async () => { throw new Error("429 throttled"); } };
    const cycle = await runGraphDispatchCycle(db, client, { now });
    expect(cycle.ran).toBe(false);
    if (!cycle.ran) expect(cycle.blocked).toContain("sync_failed");
    expect(processExperimentSends).not.toHaveBeenCalled();
    expect(String((connUpdate.mock.calls[0][0] as { data: { lastError: string } }).data.lastError)).toContain("outreach sync failed");
  });

  it("a PARTIAL sync (sent ok, inbox fails) blocks dispatch and advances no cursor", async () => {
    const updateMany = jest.fn(async (_args: unknown) => ({ count: 1 }));
    const db = makeDb({ outlookConnection: { updateMany } });
    const client = {
      ...emptyDeltaClient,
      listDelta: async (_m: string, folder: string) => {
        if (folder === "inbox") throw new Error("inbox delta failed");
        return { messages: [], cursor: "https://graph.microsoft.com/v1.0/new-sent", reset: false };
      },
    };
    const sync = await syncOutreachMailbox(db, client, now);
    expect(sync.ok).toBe(false);
    expect(updateMany).not.toHaveBeenCalled(); // no cursor advance, no freshness stamp
    const cycle = await runGraphDispatchCycle(db, client, { now });
    expect(cycle.ran).toBe(false);
    expect(processExperimentSends).not.toHaveBeenCalled();
  });

  it("a successful sync ingests both folders, advances cursors under the race guard, then dispatch runs", async () => {
    const createMany = jest.fn(async (a: { data: unknown[] }) => ({ count: a.data.length }));
    const updateMany = jest.fn(async (_args: unknown) => ({ count: 1 }));
    const db = makeDb({
      outreachMailboxMessage: { createMany },
      outlookConnection: {
        updateMany,
        // The post-sync freshness gate measures against wall-clock time. In prod the
        // sync stamps lastInboxSyncAt fresh; the static mock can't, so simulate a
        // just-synced connection here so this "dispatch runs" case isn't blocked as
        // stale under the fixed test `now`. (Business-hours logic still uses `now`.)
        findFirst: jest.fn(async () => ({
          id: "c1", needsReconnect: false, lastError: null,
          lastInboxSyncAt: new Date(Date.now() - 1000),
          inboxDeltaLink: "https://graph.microsoft.com/v1.0/old-inbox-delta",
          sentDeltaLink: "https://graph.microsoft.com/v1.0/old-sent-delta",
        })),
      },
    });
    const client = {
      ...emptyDeltaClient,
      listDelta: async (_m: string, folder: string) => ({
        messages: [{ id: `${folder}-msg-1`, subject: "x", from: { emailAddress: { address: "a@b.c" } } }],
        cursor: `https://graph.microsoft.com/v1.0/new-${folder}`,
        reset: false,
      }),
    };
    const cycle = await runGraphDispatchCycle(db, client, { now });
    expect(cycle.ran).toBe(true);
    expect(createMany).toHaveBeenCalledTimes(2); // sentitems + inbox
    expect(processExperimentSends).toHaveBeenCalledTimes(1);
    // Cursor advance is conditional on the cursors this worker started from.
    const guard = updateMany.mock.calls[0][0] as { where: Record<string, unknown> };
    expect(guard.where.inboxDeltaLink).toBe("https://graph.microsoft.com/v1.0/old-inbox-delta");
    expect(guard.where.sentDeltaLink).toBe("https://graph.microsoft.com/v1.0/old-sent-delta");
  });

  it("the optional syncInbox hook is GONE: the cycle source calls syncOutreachMailbox unconditionally", () => {
    const src = read("lib/outreach/graph-dispatch.ts");
    expect(src).not.toContain("opts.syncInbox");
    expect(src).not.toContain("syncInbox?:");
    const cycleFn = src.slice(src.indexOf("export async function runGraphDispatchCycle"), src.indexOf("export async function reconcileUncertainSends"));
    expect(cycleFn).toContain("await syncOutreachMailbox(");
    expect(cycleFn).toContain("sync_failed");
    expect(cycleFn).toContain("await processOutreachInbox(");
  });
});

describe("§3.2 — contacted is a MAILBOX-CONFIRMED fact, never a 202", () => {
  it("a matched Sent Items row stamps lastContactedAt and upgrades new → contacted", async () => {
    const prospectUpdateMany = jest.fn(async (_args: unknown) => ({ count: 1 }));
    const db = makeDb({
      outreachMailboxMessage: {
        findMany: jest.fn(async (q: { where: { folder?: string } }) =>
          q.where.folder === "sentitems" ? [{ id: "led1", providerMessageId: "IMM-1", conversationId: "conv1" }] : [],
        ),
      },
      prospectEmail: { findFirst: jest.fn(async () => ({ id: "pe1", prospectId: "pr1" })) },
      prospect: { updateMany: prospectUpdateMany },
    });
    const res = await processOutreachInbox(db, now);
    expect(res.sentMatched).toBe(1);
    const first = prospectUpdateMany.mock.calls[0][0] as { where: Record<string, unknown>; data: Record<string, unknown> };
    expect(first.where).toEqual({ id: "pr1", status: "new" });
    expect(first.data.status).toBe("contacted");
    expect(first.data.lastContactedAt).toEqual(now);
  });

  it("the provider-accepted path (engine success) does NOT touch prospect status or lastContactedAt", () => {
    const src = read("lib/outreach/experiment-send.ts");
    const successPath = src.slice(src.indexOf('sendState: "accepted"'), src.indexOf('return "accepted"'));
    expect(successPath).not.toContain("lastContactedAt");
    expect(successPath).not.toContain('"contacted"');
  });
});

describe("§3.1 — allowance wiring (behavioural concurrency proof lives in the isolated-DB int test)", () => {
  it("the planner counts CONSERVATIVELY (sending + uncertain + accepted) and hands the cap to the step", () => {
    const src = read("lib/outreach/launch.ts");
    const start = src.indexOf("async function dailyAcceptedCount");
    expect(start).toBeGreaterThan(-1);
    const countFn = src.slice(start, start + 800);
    expect(countFn).toContain('sendState: { in: ["sending", "uncertain"] }');
    expect(src).toContain("dailyCap });"); // passed into sendExperimentStep
  });

  it("the step enforces the post-claim atomic check and self-reverts to pending on loss", () => {
    const src = read("lib/outreach/experiment-send.ts");
    const afterClaim = src.slice(src.indexOf("if (claim.count === 0)"));
    expect(afterClaim).toContain("enforceAllowanceAfterClaim");
    expect(afterClaim.indexOf("enforceAllowanceAfterClaim")).toBeLessThan(afterClaim.indexOf("await transport("));
    const helper = src.slice(src.indexOf("export async function enforceAllowanceAfterClaim"), src.indexOf("function personalise"));
    expect(helper).toContain('sendState: "pending"');
    expect(helper).toContain('sendState: { in: ["sending", "uncertain"] }');
  });

  it("an UncertainSendError parks the row as uncertain WITH its draft id — never the retryable state", () => {
    const src = read("lib/outreach/experiment-send.ts");
    const catchBlock = src.slice(src.indexOf("} catch (e) {"), src.indexOf("export async function recoverStaleSending"));
    expect(catchBlock).toContain('e.name === "UncertainSendError"');
    const uncertainIdx = catchBlock.indexOf('sendState: "uncertain"');
    const failedIdx = catchBlock.indexOf('sendState: "failed_before_acceptance"');
    expect(uncertainIdx).toBeGreaterThan(-1);
    expect(uncertainIdx).toBeLessThan(failedIdx); // uncertain branch guards the retryable one
    expect(catchBlock).toContain('return "uncertain_submission"');
  });
});
