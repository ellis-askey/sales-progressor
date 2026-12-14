/**
 * Business OS Batch 6D — thin Daily Operations snapshot (doc 09 §9).
 *
 * Covers: Europe/London working-day derivation (weekday + bank holiday +
 * closure + the 23:30-UTC-Friday-is-Saturday-in-BST boundary), calls counting
 * and the conversation-outcome mapping, the outreach three-state derivation
 * (kill-switch off always wins; no fixed 100 target anywhere), the defensive
 * respondedAt seam for correspondence, per-section error degradation, and the
 * Support unread/waiting derivation. Mocked DB only — no live services.
 */
import fs from "fs";
import path from "path";

jest.mock("@/lib/command/prisma", () => ({
  commandDb: {
    prospectActivity: { count: jest.fn(), findMany: jest.fn() },
    outreachMailboxMessage: { count: jest.fn() },
    prospectEmail: { count: jest.fn() },
    prospectFlowStep: { count: jest.fn() },
    prospect: { count: jest.fn() },
    $queryRaw: jest.fn(),
  },
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    supportConversation: { count: jest.fn(), findMany: jest.fn() },
  },
}));
jest.mock("@/lib/services/support/service", () => ({
  unreadCountFor: jest.fn(async () => 0),
}));
jest.mock("@/lib/command/sentry-read", () => ({
  getSentryIssues: jest.fn(async () => ({ state: "not_configured", fetchedAt: null, issues: [] })),
}));
jest.mock("@/lib/command/betterstack-read", () => ({
  getUptimeStatus: jest.fn(async () => ({ state: "not_configured", fetchedAt: null, monitors: [], incidents: [] })),
}));
// daily-ops uses sendingAgeDays; graph-dispatch (imported for the env readers)
// pulls processExperimentSends from the same module and flow-ops helpers.
jest.mock("@/lib/outreach/launch", () => ({
  sendingAgeDays: jest.fn(async () => 0),
  processExperimentSends: jest.fn(async () => ({})),
}));
jest.mock("@/lib/prospects/flow-ops", () => ({
  haltActiveFlows: jest.fn(async () => {}),
  advanceFlowAfterSend: jest.fn(async () => {}),
}));

import {
  getDailyOps,
  deriveDay,
  deriveOutreachState,
  countConversations,
  CALLS_DAILY_TARGET,
  CONVERSATION_OUTCOMES,
  type CallsInfo,
  type OutreachInfo,
  type CorrespondenceInfo,
  type SupportInfo,
  type HealthInfo,
} from "@/lib/command/daily-ops";
import { getCronRegistry } from "@/lib/cron/registry";

/* eslint-disable @typescript-eslint/no-require-imports */
const { commandDb } = require("@/lib/command/prisma");
const { prisma } = require("@/lib/prisma");
const { unreadCountFor } = require("@/lib/services/support/service");
const { getUptimeStatus } = require("@/lib/command/betterstack-read");
const { sendingAgeDays } = require("@/lib/outreach/launch");
/* eslint-enable @typescript-eslint/no-require-imports */

const ROOT = process.cwd();
const dailyOpsSource = fs.readFileSync(path.join(ROOT, "lib", "command", "daily-ops.ts"), "utf8");

// A Saturday lunchtime (London) — deterministic default for snapshot tests.
const SAT = new Date("2026-12-12T12:00:00Z");

// JobRun rows that make every SCHEDULED registry job read "ok" (ran a minute
// ago, finished, succeeded) so health defaults to zero failing jobs.
function okJobRows(now: Date) {
  return getCronRegistry()
    .filter((e) => e.schedule)
    .map((e) => ({
      jobName: e.jobName,
      startedAt: new Date(now.getTime() - 60_000),
      finishedAt: new Date(now.getTime() - 30_000),
      success: true,
    }));
}

const savedEnv: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of ["OUTREACH_DISPATCH_ENABLED", "OUTREACH_MAILBOX_ADDRESS"]) {
    savedEnv[k] = process.env[k];
    delete process.env[k];
  }
  jest.clearAllMocks();
  commandDb.prospectActivity.count.mockResolvedValue(0);
  commandDb.prospectActivity.findMany.mockResolvedValue([]);
  commandDb.outreachMailboxMessage.count.mockResolvedValue(0);
  commandDb.prospectEmail.count.mockResolvedValue(0);
  commandDb.prospectFlowStep.count.mockResolvedValue(0);
  commandDb.prospect.count.mockResolvedValue(0);
  commandDb.$queryRaw.mockImplementation(async () => okJobRows(SAT));
  prisma.supportConversation.count.mockResolvedValue(0);
  prisma.supportConversation.findMany.mockResolvedValue([]);
  unreadCountFor.mockResolvedValue(0);
  sendingAgeDays.mockResolvedValue(0);
});
afterEach(() => {
  for (const k of Object.keys(savedEnv)) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
});

// ---------------------------------------------------------------------------
// Working-day derivation (Europe/London)
// ---------------------------------------------------------------------------

describe("deriveDay — Europe/London working days", () => {
  it("weekdays are working days (winter, GMT)", () => {
    // Fri 11 Dec 2026, 23:30 UTC = Fri 23:30 London (GMT) — still Friday.
    const friLate = deriveDay(new Date("2026-12-11T23:30:00Z"));
    expect(friLate.isWorkingDay).toBe(true);
    expect(friLate.nonWorkingReason).toBeNull();
    expect(friLate.dateLabel).toContain("Friday");

    const mon = deriveDay(new Date("2026-12-07T09:00:00Z"));
    expect(mon.isWorkingDay).toBe(true);
  });

  it("23:30 UTC Friday in SUMMER is already Saturday in London (BST)", () => {
    // Fri 17 Jul 2026, 23:30 UTC = Sat 00:30 London (BST).
    const d = deriveDay(new Date("2026-07-17T23:30:00Z"));
    expect(d.isWorkingDay).toBe(false);
    expect(d.nonWorkingReason).toBe("weekend");
    expect(d.dateLabel).toContain("Saturday");
  });

  it("Saturday and Sunday are weekends", () => {
    expect(deriveDay(new Date("2026-12-12T12:00:00Z")).nonWorkingReason).toBe("weekend");
    expect(deriveDay(new Date("2026-12-13T12:00:00Z")).nonWorkingReason).toBe("weekend");
  });

  it("England & Wales bank holidays are non-working (reuses lib/dates/closed-days)", () => {
    // Early May bank holiday Monday 2026.
    const d = deriveDay(new Date("2026-05-04T10:00:00Z"));
    expect(d.isWorkingDay).toBe(false);
    expect(d.nonWorkingReason).toBe("bank_holiday");
  });

  it("explicit closure windows (Christmas shutdown) are non-working", () => {
    // Thu 24 Dec 2026 — inside the Christmas 2026 closure, not a bank holiday.
    const d = deriveDay(new Date("2026-12-24T10:00:00Z"));
    expect(d.isWorkingDay).toBe(false);
    expect(d.nonWorkingReason).toBe("closure");
  });
});

// ---------------------------------------------------------------------------
// Calls — counting + conversation mapping + London day boundary
// ---------------------------------------------------------------------------

describe("calls", () => {
  it("maps conversation outcomes: spoke/interested/call_back/not_interested yes; no_answer/other/absent no", () => {
    expect(CONVERSATION_OUTCOMES.has("spoke")).toBe(true);
    const rows = [
      { metadata: { outcome: "spoke" } },
      { metadata: { outcome: "interested" } },
      { metadata: { outcome: "call_back" } },
      { metadata: { outcome: "not_interested" } },
      { metadata: { outcome: "no_answer" } },
      { metadata: { outcome: "other" } },
      { metadata: {} },
      { metadata: null },
    ];
    expect(countConversations(rows)).toBe(4);
  });

  it("counts call_logged activity ROWS since the London day start (winter boundary)", async () => {
    commandDb.prospectActivity.count.mockResolvedValue(5);
    commandDb.prospectActivity.findMany.mockResolvedValue([
      { metadata: { outcome: "spoke" } },
      { metadata: { outcome: "no_answer" } },
    ]);
    // Fri 11 Dec 23:30 UTC (GMT) → London day start = 00:00 UTC same date.
    const ops = await getDailyOps("u1", new Date("2026-12-11T23:30:00Z"));
    const calls = ops.calls as CallsInfo;
    expect(calls.error).toBeUndefined();
    expect(calls.target).toBe(CALLS_DAILY_TARGET);
    expect(calls.logged).toBe(5);
    expect(calls.conversations).toBe(1);
    expect(calls.link).toBe("/command/prospects");
    const where = commandDb.prospectActivity.count.mock.calls[0][0].where;
    expect(where.type).toBe("call_logged");
    expect(where.occurredAt.gte).toEqual(new Date("2026-12-11T00:00:00Z"));
  });

  it("uses the LONDON midnight in summer (23:00 UTC of the previous day)", async () => {
    // Sat 00:30 London (BST) → London day start Sat = Fri 17 Jul 23:00 UTC.
    await getDailyOps("u1", new Date("2026-07-17T23:30:00Z"));
    const where = commandDb.prospectActivity.count.mock.calls[0][0].where;
    expect(where.occurredAt.gte).toEqual(new Date("2026-07-17T23:00:00Z"));
  });
});

// ---------------------------------------------------------------------------
// Outreach — three-state honesty, never a fixed target
// ---------------------------------------------------------------------------

describe("outreach", () => {
  it("kill-switch off → campaigns_off REGARDLESS of counts", () => {
    expect(
      deriveOutreachState({ dispatchEnabled: false, dueSteps: 40, acceptedToday: 9, confirmedToday: 9 }),
    ).toBe("campaigns_off");
  });

  it("enabled + no work and no movement → nothing_due; any due/accepted/confirmed → in_progress", () => {
    const base = { dispatchEnabled: true, dueSteps: 0, acceptedToday: 0, confirmedToday: 0 };
    expect(deriveOutreachState(base)).toBe("nothing_due");
    expect(deriveOutreachState({ ...base, dueSteps: 1 })).toBe("in_progress");
    expect(deriveOutreachState({ ...base, acceptedToday: 1 })).toBe("in_progress");
    expect(deriveOutreachState({ ...base, confirmedToday: 1 })).toBe("in_progress");
  });

  it("snapshot: kill-switch unset defaults off; allowance mirrors the engine's warm-up path", async () => {
    // sendingAgeDays mocked to 0 (no accepted send ever) → tier-1 cap of 8,
    // exactly what the engine's own planner would allow on day one.
    const ops = await getDailyOps("u1", SAT);
    const o = ops.outreach as OutreachInfo;
    expect(o.error).toBeUndefined();
    expect(o.dispatchEnabled).toBe(false);
    expect(o.state).toBe("campaigns_off");
    expect(o.allowanceToday).toBe(8);
    expect(o.mailboxConfigured).toBe(false);
  });

  it("snapshot: enabled → honest counts; confirmed is the mailbox-matched ledger count", async () => {
    process.env.OUTREACH_DISPATCH_ENABLED = "true";
    process.env.OUTREACH_MAILBOX_ADDRESS = "hello@salesprogressorapp.co.uk";
    sendingAgeDays.mockResolvedValue(10); // tier 2 → cap 15
    commandDb.outreachMailboxMessage.count.mockImplementation(async (args: { where: Record<string, unknown> }) =>
      args.where.classification === "sent" ? 3 : 0,
    );
    commandDb.prospectEmail.count.mockResolvedValue(5);
    const ops = await getDailyOps("u1", SAT);
    const o = ops.outreach as OutreachInfo;
    expect(o.allowanceToday).toBe(15);
    expect(o.confirmedToday).toBe(3);
    expect(o.acceptedToday).toBe(5);
    expect(o.state).toBe("in_progress");
    // The confirmed count comes from the Sent-Items ledger matched to a
    // ProspectEmail — never from provider acceptance.
    const sentCall = commandDb.outreachMailboxMessage.count.mock.calls.find(
      (c: [{ where: Record<string, unknown> }]) => c[0].where.classification === "sent",
    );
    expect(sentCall[0].where.matchedProspectEmailId).toEqual({ not: null });
  });

  it("static: daily-ops never hard-codes a 100 target", () => {
    expect(dailyOpsSource).not.toMatch(/\b100\b/);
    expect(dailyOpsSource).not.toMatch(/target:\s*100/);
  });
});

// ---------------------------------------------------------------------------
// Correspondence — defensive respondedAt seam
// ---------------------------------------------------------------------------

describe("correspondence", () => {
  it("uses the respondedAt-null filter when the client supports it", async () => {
    commandDb.outreachMailboxMessage.count.mockImplementation(async (args: { where: Record<string, unknown> }) =>
      args.where.classification === "reply" ? 4 : 0,
    );
    const ops = await getDailyOps("u1", SAT);
    const c = ops.correspondence as CorrespondenceInfo;
    expect(c.outstandingReplies).toBe(4);
    expect(c.respondedAtSupported).toBe(true);
  });

  it("falls back to counting ALL replies with respondedAtSupported=false when the client lacks respondedAt", async () => {
    commandDb.outreachMailboxMessage.count.mockImplementation(async (args: { where: Record<string, unknown> }) => {
      if (args.where.classification === "reply" && "respondedAt" in args.where) {
        throw new Error("Unknown argument `respondedAt`"); // older generated client
      }
      return args.where.classification === "reply" ? 7 : 0;
    });
    const ops = await getDailyOps("u1", SAT);
    const c = ops.correspondence as CorrespondenceInfo;
    expect(c.outstandingReplies).toBe(7);
    expect(c.respondedAtSupported).toBe(false);
  });

  it("interested + follow-ups due come from live Prospect counts", async () => {
    commandDb.prospect.count.mockImplementation(async (args: { where: Record<string, unknown> }) =>
      args.where.status === "interested" ? 2 : 6,
    );
    const ops = await getDailyOps("u1", SAT);
    const c = ops.correspondence as CorrespondenceInfo;
    expect(c.interestedProspects).toBe(2);
    expect(c.followUpsDue).toBe(6);
    // Follow-ups exclude archived and opted-out prospects.
    const fuCall = commandDb.prospect.count.mock.calls.find(
      (call: [{ where: Record<string, unknown> }]) => "nextFollowUpAt" in call[0].where,
    );
    expect(fuCall[0].where.archivedAt).toBeNull();
    expect(fuCall[0].where.optedOutAt).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Support — reuses the workspace's unread derivation
// ---------------------------------------------------------------------------

describe("support", () => {
  it("unread comes from unreadCountFor with the session-derived superadmin actor", async () => {
    unreadCountFor.mockResolvedValue(4);
    prisma.supportConversation.count.mockResolvedValue(2); // waiting_tsp
    prisma.supportConversation.findMany.mockResolvedValue([
      { id: "a", messages: [{ senderKind: "customer" }] }, // reopened, customer spoke last → ours
      { id: "b", messages: [{ senderKind: "tsp" }] },
      { id: "c", messages: [] },
    ]);
    const ops = await getDailyOps("founder-1", SAT);
    const s = ops.support as SupportInfo;
    expect(s.unread).toBe(4);
    expect(s.waitingOnUs).toBe(3); // 2 waiting_tsp + 1 reopened-with-customer-last
    expect(s.link).toBe("/command/support");
    expect(unreadCountFor).toHaveBeenCalledWith({
      userId: "founder-1",
      agencyId: null,
      businessId: null,
      isSuperadmin: true,
    });
    expect(prisma.supportConversation.count).toHaveBeenCalledWith({ where: { status: "waiting_tsp" } });
  });
});

// ---------------------------------------------------------------------------
// Health — collectors, honesty about not_configured
// ---------------------------------------------------------------------------

describe("health", () => {
  it("all jobs ok + sources not configured → zero critical, sources surfaced as a note (not failures)", async () => {
    const ops = await getDailyOps("u1", SAT);
    const h = ops.health as HealthInfo;
    expect(h.error).toBeUndefined();
    expect(h.critical).toBe(0);
    expect(h.failedJobs).toBe(0);
    expect(h.notConfiguredSources).toEqual(expect.arrayContaining(["Uptime", "Sentry"]));
    expect(h.link).toBe("/command/system?tab=monitoring");
  });

  it("a failed job and a DOWN uptime monitor surface honestly", async () => {
    const rows = okJobRows(SAT);
    rows[0] = { ...rows[0], success: false };
    commandDb.$queryRaw.mockResolvedValue(rows);
    getUptimeStatus.mockResolvedValue({
      state: "ok",
      fetchedAt: SAT,
      monitors: [{ id: "m1", name: "prod", url: "https://example.test", status: "down", lastCheckedAt: SAT.toISOString() }],
      incidents: [],
    });
    const ops = await getDailyOps("u1", SAT);
    const h = ops.health as HealthInfo;
    expect(h.failedJobs).toBeGreaterThanOrEqual(1);
    expect(h.critical).toBe(1); // the down monitor
    expect(h.notConfiguredSources).toEqual(["Sentry"]);
  });
});

// ---------------------------------------------------------------------------
// Degradation — one broken section never blanks the rest
// ---------------------------------------------------------------------------

describe("per-section degradation", () => {
  it("a throwing calls query degrades ONLY the calls section", async () => {
    commandDb.prospectActivity.count.mockRejectedValue(new Error("db down"));
    const ops = await getDailyOps("u1", SAT);
    expect(ops.calls).toEqual({ error: true });
    expect((ops.outreach as OutreachInfo).error).toBeUndefined();
    expect((ops.correspondence as CorrespondenceInfo).error).toBeUndefined();
    expect((ops.support as SupportInfo).error).toBeUndefined();
    expect((ops.health as HealthInfo).error).toBeUndefined();
    expect((ops.day as { isWorkingDay: boolean }).isWorkingDay).toBe(false); // Saturday
  });

  it("never throws even when EVERY source fails", async () => {
    const boom = new Error("everything down");
    commandDb.prospectActivity.count.mockRejectedValue(boom);
    commandDb.prospectActivity.findMany.mockRejectedValue(boom);
    commandDb.outreachMailboxMessage.count.mockRejectedValue(boom);
    commandDb.prospectEmail.count.mockRejectedValue(boom);
    commandDb.prospectFlowStep.count.mockRejectedValue(boom);
    commandDb.prospect.count.mockRejectedValue(boom);
    commandDb.$queryRaw.mockRejectedValue(boom);
    prisma.supportConversation.count.mockRejectedValue(boom);
    prisma.supportConversation.findMany.mockRejectedValue(boom);
    unreadCountFor.mockRejectedValue(boom);
    sendingAgeDays.mockRejectedValue(boom);
    const ops = await getDailyOps("u1", SAT);
    expect(ops.calls).toEqual({ error: true });
    expect(ops.outreach).toEqual({ error: true });
    expect(ops.correspondence).toEqual({ error: true });
    expect(ops.support).toEqual({ error: true });
    expect(ops.health).toEqual({ error: true });
    expect((ops.day as { error?: boolean }).error).toBeUndefined(); // pure, still fine
  });
});
