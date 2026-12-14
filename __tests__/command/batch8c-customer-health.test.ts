/**
 * Business OS Batch 8C — customer onboarding visibility, explainable health and
 * proactive retention.
 *
 * Covers: the pure health rule table (every state reachable with the correct
 * reasons; the quiet-agency-not-at-risk rule; fresh-account honesty; declining
 * usage; billing/technical triggers; precedence), per-type mandatory/optional
 * onboarding derivation from authoritative records, the bounded cross-org
 * attention list, and the retention-draft seam (tenant scoping by
 * construction, daily cap, honest not-configured, superadmin gating). Plus
 * static checks: no new page routes, no schema change. Mocked DB only.
 */
import fs from "fs";
import path from "path";

jest.mock("@/lib/command/prisma", () => ({
  commandDb: {
    agency: { findUnique: jest.fn(), findMany: jest.fn() },
    progressionBusiness: { findUnique: jest.fn(), findMany: jest.fn() },
    user: { findMany: jest.fn(), findFirst: jest.fn() },
    directorInvitation: { findFirst: jest.fn() },
    propertyTransaction: { findFirst: jest.fn(), count: jest.fn() },
    milestoneCompletion: { findFirst: jest.fn() },
    chaseTask: { findFirst: jest.fn() },
    contact: { findFirst: jest.fn() },
    verifiedDomain: { count: jest.fn() },
    agencyChaseRuleOverride: { count: jest.fn() },
    progressionBusinessClient: { count: jest.fn() },
    supportConversation: { count: jest.fn(), groupBy: jest.fn() },
    event: { findFirst: jest.fn(), count: jest.fn() },
  },
}));
// Action-layer deps (tested in the gating block below).
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/agent-session", () => ({ hasSuperAdminPowers: jest.fn() }));
jest.mock("next/navigation", () => ({
  redirect: jest.fn(() => {
    throw new Error("REDIRECT");
  }),
}));

import {
  classifyCustomerHealth,
  getOnboardingState,
  getCustomerHealth,
  getCustomersNeedingAttention,
  buildRetentionDraftContext,
  prepareRetentionDraft,
  customerDraftDailyCap,
  __resetCustomerDraftCountForTests,
  HEALTH_PRECEDENCE,
  FRESH_ACCOUNT_DAYS,
  INACTIVITY_DAYS,
  REPEAT_BUG_THRESHOLD,
  type HealthInputs,
} from "@/lib/command/customer-health";
import { prepareRetentionDraftAction } from "@/app/actions/customer-health";

/* eslint-disable @typescript-eslint/no-require-imports */
const { commandDb } = require("@/lib/command/prisma");
const { getServerSession } = require("next-auth");
const { hasSuperAdminPowers } = require("@/lib/agent-session");
/* eslint-enable @typescript-eslint/no-require-imports */

const ROOT = process.cwd();
const NOW = new Date("2026-12-10T12:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

const savedEnv: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of ["CUSTOMER_DRAFT_DAILY_CAP", "ANTHROPIC_API_KEY"]) {
    savedEnv[k] = process.env[k];
    delete process.env[k];
  }
  jest.clearAllMocks();
  __resetCustomerDraftCountForTests();
  // Empty-world defaults — every test sets only what it needs.
  commandDb.agency.findUnique.mockResolvedValue(null);
  commandDb.agency.findMany.mockResolvedValue([]);
  commandDb.progressionBusiness.findUnique.mockResolvedValue(null);
  commandDb.progressionBusiness.findMany.mockResolvedValue([]);
  commandDb.user.findMany.mockResolvedValue([]);
  commandDb.user.findFirst.mockResolvedValue(null);
  commandDb.directorInvitation.findFirst.mockResolvedValue(null);
  commandDb.propertyTransaction.findFirst.mockResolvedValue(null);
  commandDb.propertyTransaction.count.mockResolvedValue(0);
  commandDb.milestoneCompletion.findFirst.mockResolvedValue(null);
  commandDb.chaseTask.findFirst.mockResolvedValue(null);
  commandDb.contact.findFirst.mockResolvedValue(null);
  commandDb.verifiedDomain.count.mockResolvedValue(0);
  commandDb.agencyChaseRuleOverride.count.mockResolvedValue(0);
  commandDb.progressionBusinessClient.count.mockResolvedValue(0);
  commandDb.supportConversation.count.mockResolvedValue(0);
  commandDb.supportConversation.groupBy.mockResolvedValue([]);
  commandDb.event.findFirst.mockResolvedValue(null);
  commandDb.event.count.mockResolvedValue(0);
});
afterEach(() => {
  for (const k of Object.keys(savedEnv)) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
});

// ---------------------------------------------------------------------------
// Pure rules — classifyCustomerHealth
// ---------------------------------------------------------------------------

function baseInputs(over: Partial<HealthInputs> = {}): HealthInputs {
  return {
    now: NOW,
    orgCreatedAt: daysAgo(90),
    orgNoun: "agency",
    activeTransactionCount: 0,
    lastActivityAt: null,
    activityLast30: 0,
    activityPrior30: 0,
    supportWaitingOnTsp: 0,
    bugConversationsLast30: 0,
    paymentFailedAt: null,
    blockedAt: null,
    mandatoryOutstanding: [],
    ...over,
  };
}

describe("classifyCustomerHealth — rule table", () => {
  test("healthy: recent activity, mandatory onboarding complete", () => {
    const r = classifyCustomerHealth(
      baseInputs({ lastActivityAt: daysAgo(2), activeTransactionCount: 3, activityLast30: 12, activityPrior30: 10 }),
    );
    expect(r.state).toBe("healthy");
    expect(r.reasons.map((x) => x.code)).toContain("recent_activity");
    expect(r.reasons.find((x) => x.code === "recent_activity")?.evidence).toMatch(/2 days ago/);
    expect(r.reasons.find((x) => x.code === "recent_activity")?.evidence).toMatch(/3 live sales/);
  });

  test("needs_onboarding: a mandatory milestone outstanding, with the items named", () => {
    const r = classifyCustomerHealth(
      baseInputs({
        lastActivityAt: daysAgo(1),
        mandatoryOutstanding: [{ key: "first_sale", label: "First sale added" }],
      }),
    );
    expect(r.state).toBe("needs_onboarding");
    expect(r.reasons.find((x) => x.code === "onboarding_incomplete")?.evidence).toContain("first sale added");
  });

  test("fresh account (<14d) with little data is insufficient_data or needs_onboarding — NEVER retention_risk", () => {
    // Fresh + mandatory complete + nothing recorded → insufficient_data.
    const a = classifyCustomerHealth(baseInputs({ orgCreatedAt: daysAgo(3) }));
    expect(a.state).toBe("insufficient_data");
    expect(a.reasons.map((x) => x.code)).toContain("fresh_account");

    // Fresh + live sales + zero activity — would be retention_risk if old; isn't.
    const b = classifyCustomerHealth(baseInputs({ orgCreatedAt: daysAgo(3), activeTransactionCount: 4 }));
    expect(b.state).not.toBe("retention_risk");

    // Fresh + mandatory outstanding → needs_onboarding.
    const c = classifyCustomerHealth(
      baseInputs({ orgCreatedAt: daysAgo(3), mandatoryOutstanding: [{ key: "signed_in", label: "Signed in" }] }),
    );
    expect(c.state).toBe("needs_onboarding");
  });

  test("retention_risk: extended inactivity WITH live sales on a non-fresh account", () => {
    const r = classifyCustomerHealth(
      baseInputs({ lastActivityAt: daysAgo(30), activeTransactionCount: 2 }),
    );
    expect(r.state).toBe("retention_risk");
    const reason = r.reasons.find((x) => x.code === "inactive_with_live_sales");
    expect(reason?.severity).toBe("serious");
    expect(reason?.evidence).toMatch(/30 days/);
    expect(reason?.evidence).toMatch(/2 sales are live/);
  });

  test("quiet agency with ZERO live sales is NOT at risk: reduced_engagement with a baseline, insufficient_data without", () => {
    // Recently gone quiet WITH a real prior-activity baseline → a quiet
    // period, reduced_engagement (never retention_risk with zero live sales).
    const quietWithBaseline = classifyCustomerHealth(
      baseInputs({ lastActivityAt: daysAgo(INACTIVITY_DAYS), activeTransactionCount: 0, activityPrior30: 9 }),
    );
    expect(quietWithBaseline.state).toBe("reduced_engagement");
    expect(quietWithBaseline.reasons.map((x) => x.code)).toContain("quiet_no_live_sales");
    expect(quietWithBaseline.reasons.find((x) => x.code === "quiet_no_live_sales")?.evidence).toMatch(/quiet period/i);

    // Long-quiet with NO baseline in the prior window → honest
    // insufficient_data, never a risk claim.
    const quietNoBaseline = classifyCustomerHealth(
      baseInputs({ lastActivityAt: daysAgo(40), activeTransactionCount: 0, activityPrior30: 0, activityLast30: 0 }),
    );
    expect(quietNoBaseline.state).toBe("insufficient_data");
    expect(quietNoBaseline.reasons.map((x) => x.code)).toContain("quiet_without_baseline");
    expect(quietNoBaseline.state).not.toBe("retention_risk");
  });

  test("declining usage: last-30 at or below half of a real prior baseline", () => {
    const r = classifyCustomerHealth(
      baseInputs({ lastActivityAt: daysAgo(5), activeTransactionCount: 1, activityLast30: 4, activityPrior30: 12 }),
    );
    expect(r.state).toBe("reduced_engagement");
    expect(r.reasons.find((x) => x.code === "declining_usage")?.evidence).toContain("4 recorded actions");
    expect(r.reasons.find((x) => x.code === "declining_usage")?.evidence).toContain("down from 12");

    // Below the baseline threshold → no decline claim.
    const noBaseline = classifyCustomerHealth(
      baseInputs({ lastActivityAt: daysAgo(5), activeTransactionCount: 1, activityLast30: 1, activityPrior30: 4 }),
    );
    expect(noBaseline.reasons.map((x) => x.code)).not.toContain("declining_usage");
  });

  test("commercial_attention: failed payment (and block) outrank everything", () => {
    const r = classifyCustomerHealth(
      baseInputs({
        paymentFailedAt: daysAgo(10),
        blockedAt: daysAgo(3),
        lastActivityAt: daysAgo(30),
        activeTransactionCount: 2, // would be retention_risk otherwise
        bugConversationsLast30: 3, // would be technical_attention otherwise
      }),
    );
    expect(r.state).toBe("commercial_attention");
    expect(r.reasons.find((x) => x.code === "payment_failed")?.evidence).toMatch(/\d{1,2} \w{3} \d{4}/);
    expect(r.reasons.map((x) => x.code)).toEqual(
      expect.arrayContaining(["payment_failed", "account_blocked", "repeated_bugs", "inactive_with_live_sales"]),
    );
  });

  test("technical_attention: repeated bug-kind conversations; one bug is not a pattern", () => {
    const two = classifyCustomerHealth(
      baseInputs({ lastActivityAt: daysAgo(1), bugConversationsLast30: REPEAT_BUG_THRESHOLD }),
    );
    expect(two.state).toBe("technical_attention");
    expect(two.reasons.find((x) => x.code === "repeated_bugs")?.evidence).toContain("2 bug reports");

    const one = classifyCustomerHealth(baseInputs({ lastActivityAt: daysAgo(1), bugConversationsLast30: 1 }));
    expect(one.state).toBe("healthy");
  });

  test("support waiting on TSP attaches a reason but never drives the state alone", () => {
    const r = classifyCustomerHealth(baseInputs({ lastActivityAt: daysAgo(1), supportWaitingOnTsp: 2 }));
    expect(r.state).toBe("healthy");
    expect(r.reasons.find((x) => x.code === "support_waiting")?.evidence).toContain("2 support conversations");
  });

  test("no recorded signals at all → insufficient_data, never a fake healthy", () => {
    // Non-fresh, zero live sales, nothing recorded → quiet-without-baseline.
    const quiet = classifyCustomerHealth(baseInputs());
    expect(quiet.state).toBe("insufficient_data");
    expect(quiet.reasons.map((x) => x.code)).toContain("quiet_without_baseline");

    // Live sales exist but literally NOTHING is recorded (no activity date at
    // all) → the honest no-signals fallback, still insufficient_data.
    const noSignals = classifyCustomerHealth(baseInputs({ activeTransactionCount: 2 }));
    expect(noSignals.state).toBe("insufficient_data");
    expect(noSignals.reasons.map((x) => x.code)).toContain("no_recorded_signals");
  });

  test("precedence list covers exactly the seven states", () => {
    expect([...HEALTH_PRECEDENCE].sort()).toEqual(
      [
        "commercial_attention",
        "healthy",
        "insufficient_data",
        "needs_onboarding",
        "reduced_engagement",
        "retention_risk",
        "technical_attention",
      ].sort(),
    );
    expect(FRESH_ACCOUNT_DAYS).toBe(14);
    expect(INACTIVITY_DAYS).toBe(21);
  });
});

// ---------------------------------------------------------------------------
// Onboarding — per-type mandatory/optional from authoritative records
// ---------------------------------------------------------------------------

function mockAgencyRows(opts: {
  createdAt: Date;
  users?: { id: string; lastLoginAt: Date | null }[];
  invitationAcceptedAt?: Date | null;
  firstSaleAt?: Date | null;
  milestoneAt?: Date | null;
  quoteSenderEmail?: string | null;
}) {
  commandDb.agency.findUnique.mockResolvedValue({
    id: "ag1",
    name: "Hartwell & Partners",
    createdAt: opts.createdAt,
    quoteSenderEmail: opts.quoteSenderEmail ?? null,
    paymentFailedAt: null,
    newFileCreationBlockedAt: null,
  });
  commandDb.user.findMany.mockResolvedValue(opts.users ?? []);
  commandDb.directorInvitation.findFirst.mockResolvedValue(
    opts.invitationAcceptedAt ? { acceptedAt: opts.invitationAcceptedAt } : null,
  );
  commandDb.propertyTransaction.findFirst.mockImplementation(async (args: { where?: Record<string, unknown> }) => {
    if (args?.where && "billedAtExchange" in args.where) return null; // no exchange
    if (!opts.firstSaleAt) return null;
    return { createdAt: opts.firstSaleAt, updatedAt: opts.firstSaleAt, billedAtExchange: null };
  });
  commandDb.milestoneCompletion.findFirst.mockImplementation(async (args: { where?: Record<string, unknown> }) => {
    if (args?.where && "milestoneDefinition" in args.where) return null; // exchange milestone
    return opts.milestoneAt ? { completedAt: opts.milestoneAt } : null;
  });
}

describe("getOnboardingState — estate agency", () => {
  test("fully onboarded agency: all mandatory done; unused optional features never count against it", async () => {
    mockAgencyRows({
      createdAt: daysAgo(60),
      users: [{ id: "u1", lastLoginAt: daysAgo(5) }],
      invitationAcceptedAt: daysAgo(59),
      firstSaleAt: daysAgo(50),
      milestoneAt: daysAgo(45),
    });
    const s = await getOnboardingState({ kind: "agency", id: "ag1" });
    expect(s).not.toBeNull();
    expect(s!.orgName).toBe("Hartwell & Partners");
    expect(s!.mandatoryOutstanding).toEqual([]);

    const byKey = new Map(s!.milestones.map((m) => [m.key, m]));
    // Mandatory matrix for an agency.
    for (const k of ["account_created", "signed_in", "first_sale", "first_activity"]) {
      expect(byKey.get(k)?.mandatory).toBe(true);
      expect(byKey.get(k)?.done).toBe(true);
    }
    // Optional matrix — present, not done, and NOT outstanding.
    for (const k of ["team_member", "chase_timings", "sender_setup", "first_exchange"]) {
      expect(byKey.get(k)?.mandatory).toBe(false);
      expect(byKey.get(k)?.done).toBe(false);
    }
    // Sign-in evidence is the accepted invitation (true first acceptance).
    expect(byKey.get("signed_in")?.at).toEqual(daysAgo(59));
    expect(byKey.get("signed_in")?.note).toContain("invitation");
  });

  test("sign-in proxy is labelled when only lastLoginAt exists (no invitation record)", async () => {
    mockAgencyRows({
      createdAt: daysAgo(60),
      users: [{ id: "u1", lastLoginAt: daysAgo(4) }],
      invitationAcceptedAt: null,
      firstSaleAt: daysAgo(50),
      milestoneAt: daysAgo(45),
    });
    const s = await getOnboardingState({ kind: "agency", id: "ag1" });
    const signedIn = s!.milestones.find((m) => m.key === "signed_in");
    expect(signedIn?.done).toBe(true);
    expect(signedIn?.note).toMatch(/proxy.*latest recorded sign-in/i);
  });

  test("brand-new empty agency: the mandatory gaps are exactly sign-in, first sale and first activity", async () => {
    mockAgencyRows({ createdAt: daysAgo(1), users: [{ id: "u1", lastLoginAt: null }] });
    const s = await getOnboardingState({ kind: "agency", id: "ag1" });
    expect(s!.mandatoryOutstanding.map((m) => m.key).sort()).toEqual(
      ["first_activity", "first_sale", "signed_in"].sort(),
    );
  });
});

describe("getOnboardingState — progression business", () => {
  test("business matrix: client agency is mandatory; sender verification is optional", async () => {
    commandDb.progressionBusiness.findUnique.mockResolvedValue({
      id: "biz1",
      name: "Progress Co",
      createdAt: daysAgo(30),
      senderVerified: false,
      paymentFailedAt: null,
      newFileCreationBlockedAt: null,
    });
    commandDb.user.findMany.mockResolvedValue([{ id: "o1", lastLoginAt: daysAgo(2) }]);
    commandDb.progressionBusinessClient.count.mockResolvedValue(1);
    commandDb.propertyTransaction.findFirst.mockImplementation(async (args: { where?: Record<string, unknown> }) => {
      if (args?.where && "billedAtExchange" in args.where) return null;
      return { createdAt: daysAgo(20), updatedAt: daysAgo(2), billedAtExchange: null };
    });
    commandDb.chaseTask.findFirst.mockResolvedValue({ lastChasedAt: daysAgo(15) });

    const s = await getOnboardingState({ kind: "business", id: "biz1" });
    const byKey = new Map(s!.milestones.map((m) => [m.key, m]));
    expect(byKey.get("client_agency")?.mandatory).toBe(true);
    expect(byKey.get("client_agency")?.done).toBe(true);
    expect(byKey.get("sender_verified")?.mandatory).toBe(false);
    expect(byKey.get("first_activity")?.done).toBe(true);
    expect(byKey.get("first_activity")?.note).toContain("chase");
    expect(s!.mandatoryOutstanding).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// getCustomerHealth — composed derivation
// ---------------------------------------------------------------------------

describe("getCustomerHealth", () => {
  test("healthy agency: recent authoritative activity + complete mandatory onboarding", async () => {
    mockAgencyRows({
      createdAt: daysAgo(90),
      users: [{ id: "u1", lastLoginAt: daysAgo(2) }],
      invitationAcceptedAt: daysAgo(89),
      firstSaleAt: daysAgo(80),
      milestoneAt: daysAgo(70),
    });
    commandDb.user.findFirst.mockResolvedValue({ lastLoginAt: daysAgo(2) });
    commandDb.propertyTransaction.count.mockResolvedValue(3);
    commandDb.event.findFirst.mockResolvedValue({ occurredAt: daysAgo(1) });
    commandDb.event.count.mockResolvedValueOnce(10).mockResolvedValueOnce(9);

    const h = await getCustomerHealth({ kind: "agency", id: "ag1" }, NOW);
    expect(h!.state).toBe("healthy");
    expect(h!.orgName).toBe("Hartwell & Partners");
    expect(h!.reasons.length).toBeGreaterThan(0);
  });

  test("gone-quiet agency with live sales derives retention_risk with numeric evidence", async () => {
    mockAgencyRows({
      createdAt: daysAgo(120),
      users: [{ id: "u1", lastLoginAt: daysAgo(40) }],
      invitationAcceptedAt: daysAgo(119),
      firstSaleAt: daysAgo(100),
      milestoneAt: daysAgo(90),
    });
    commandDb.user.findFirst.mockResolvedValue({ lastLoginAt: daysAgo(40) });
    commandDb.propertyTransaction.count.mockResolvedValue(2);
    // Latest tx update also 35d ago.
    commandDb.propertyTransaction.findFirst.mockImplementation(async (args: { where?: Record<string, unknown> }) => {
      if (args?.where && "billedAtExchange" in args.where) return null;
      return { createdAt: daysAgo(100), updatedAt: daysAgo(35), billedAtExchange: null };
    });

    const h = await getCustomerHealth({ kind: "agency", id: "ag1" }, NOW);
    expect(h!.state).toBe("retention_risk");
    expect(h!.reasons.find((r) => r.code === "inactive_with_live_sales")?.evidence).toMatch(/35 days/);
  });

  test("missing org → null, never an invented state", async () => {
    expect(await getCustomerHealth({ kind: "agency", id: "nope" }, NOW)).toBeNull();
    expect(await getCustomerHealth({ kind: "business", id: "nope" }, NOW)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// getCustomersNeedingAttention — bounded cross-org list
// ---------------------------------------------------------------------------

describe("getCustomersNeedingAttention", () => {
  function mockAttentionWorld() {
    commandDb.agency.findMany.mockImplementation(async (args: { where?: Record<string, unknown> }) => {
      const where = args?.where ?? {};
      if ("paymentFailedAt" in where) {
        return [{ id: "a1", name: "Billing Agency", paymentFailedAt: daysAgo(5), newFileCreationBlockedAt: null }];
      }
      if ("transactions" in where) {
        return [{ id: "a2", name: "Quiet Agency" }];
      }
      if ("id" in where) {
        // Name resolution for bug orgs.
        return [
          { id: "a3", name: "Buggy Agency" },
          { id: "a1", name: "Billing Agency" },
        ];
      }
      return [];
    });
    commandDb.supportConversation.groupBy.mockResolvedValue([
      { agencyId: "a3", businessId: null, _count: { _all: 3 } },
      { agencyId: "a1", businessId: null, _count: { _all: 2 } }, // dedupe target
      { agencyId: "a4", businessId: null, _count: { _all: 1 } }, // below threshold
    ]);
  }

  test("merges the strong signals, deduplicates by org, orders by precedence", async () => {
    mockAttentionWorld();
    const list = await getCustomersNeedingAttention(NOW);
    const keys = list.map((c) => `${c.org.kind}:${c.org.id}`);
    expect(new Set(keys).size).toBe(keys.length); // no duplicates
    expect(keys).toEqual(["agency:a1", "agency:a3", "agency:a2"]); // commercial > technical > retention
    expect(list[0].state).toBe("commercial_attention");
    expect(list[1].state).toBe("technical_attention");
    expect(list[1].reason).toContain("3 bug reports");
    expect(list[2].state).toBe("retention_risk");
    expect(list[2].link).toBe("/command/agency/a2");
    // a4 is below the repeated-bug threshold — honestly excluded.
    expect(keys).not.toContain("agency:a4");
  });

  test("is bounded by the limit", async () => {
    mockAttentionWorld();
    const list = await getCustomersNeedingAttention(NOW, 2);
    expect(list).toHaveLength(2);
    expect(list[0].state).toBe("commercial_attention");
  });
});

// ---------------------------------------------------------------------------
// Retention draft — seam, tenant scoping, cap, honesty
// ---------------------------------------------------------------------------

describe("prepareRetentionDraft", () => {
  function mockHealthyAgency() {
    mockAgencyRows({
      createdAt: daysAgo(90),
      users: [{ id: "u1", lastLoginAt: daysAgo(2) }],
      invitationAcceptedAt: daysAgo(89),
      firstSaleAt: daysAgo(80),
      milestoneAt: daysAgo(70),
    });
    commandDb.user.findFirst.mockResolvedValue({ lastLoginAt: daysAgo(2) });
    commandDb.propertyTransaction.count.mockResolvedValue(3);
  }

  test("context is tenant-scoped by construction: everything derives from the org's own rows", async () => {
    mockHealthyAgency();
    const ctx = await buildRetentionDraftContext({ kind: "agency", id: "ag1" }, NOW);
    expect(ctx).not.toBeNull();
    expect(ctx!.user).toContain("Hartwell & Partners");
    expect(ctx!.user).toContain("estate agency");
    // The health evidence sentences feed the prompt.
    expect(ctx!.user).toMatch(/Last activity|Activity recorded/);
    // The system prompt carries the review-only + voice hard rules.
    expect(ctx!.system).toContain("reviews, edits and sends every draft");
    expect(ctx!.system).toContain("No em dashes");
  });

  test("injected generator produces a draft; the cap counts only successes", async () => {
    mockHealthyAgency();
    const seen: string[] = [];
    const generator = async ({ user }: { system: string; user: string }) => {
      seen.push(user);
      return { text: "Hope the sales are moving well. We'll help if anything is stuck.", model: "test" };
    };
    const r = await prepareRetentionDraft({ kind: "agency", id: "ag1" }, { now: NOW, generator });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.draft).toContain("We'll");
    expect(seen[0]).toContain("Hartwell & Partners");
  });

  test("daily cap (CUSTOMER_DRAFT_DAILY_CAP, default 20) stops further drafts honestly", async () => {
    expect(customerDraftDailyCap()).toBe(20);
    process.env.CUSTOMER_DRAFT_DAILY_CAP = "1";
    expect(customerDraftDailyCap()).toBe(1);
    mockHealthyAgency();
    const generator = async () => ({ text: "draft", model: "test" });
    const first = await prepareRetentionDraft({ kind: "agency", id: "ag1" }, { now: NOW, generator });
    expect(first.ok).toBe(true);
    const second = await prepareRetentionDraft({ kind: "agency", id: "ag1" }, { now: NOW, generator });
    expect(second).toEqual({ ok: false, reason: "cap_reached" });
  });

  test("not configured (no generator, no key) is an honest failure, not a fake draft", async () => {
    mockHealthyAgency();
    const r = await prepareRetentionDraft({ kind: "agency", id: "ag1" }, { now: NOW, generator: null });
    expect(r).toEqual({ ok: false, reason: "not_configured" });
  });

  test("missing org → not_found", async () => {
    const generator = async () => ({ text: "draft", model: "test" });
    const r = await prepareRetentionDraft({ kind: "agency", id: "ghost" }, { now: NOW, generator });
    expect(r).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("prepareRetentionDraftAction — superadmin gating", () => {
  test("non-superadmin is redirected away", async () => {
    getServerSession.mockResolvedValue({ user: { id: "u1" } });
    hasSuperAdminPowers.mockReturnValue(false);
    await expect(prepareRetentionDraftAction({ kind: "agency", id: "ag1" })).rejects.toThrow("REDIRECT");
  });

  test("superadmin without ANTHROPIC_API_KEY gets honest not_configured (mock AI only — no live call)", async () => {
    getServerSession.mockResolvedValue({ user: { id: "ellis" } });
    hasSuperAdminPowers.mockReturnValue(true);
    const r = await prepareRetentionDraftAction({ kind: "agency", id: "ag1" });
    expect(r).toEqual({ ok: false, reason: "not_configured" });
  });

  test("malformed org shape is rejected without touching the DB", async () => {
    getServerSession.mockResolvedValue({ user: { id: "ellis" } });
    hasSuperAdminPowers.mockReturnValue(true);
    const r = await prepareRetentionDraftAction({ kind: "nope" as never, id: "" });
    expect(r).toEqual({ ok: false, reason: "not_found" });
    expect(commandDb.agency.findUnique).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Static checks — no new routes, no schema change, honest wiring
// ---------------------------------------------------------------------------

describe("Batch 8C static checks", () => {
  test("no new page route was added for customer health (it lives INSIDE the existing workspaces)", () => {
    const protectedDir = path.join(ROOT, "app", "command", "(protected)");
    expect(fs.existsSync(path.join(protectedDir, "customer-health"))).toBe(false);
    expect(fs.existsSync(path.join(protectedDir, "customers", "health"))).toBe(false);
    // Positive wiring: both existing workspaces render the card.
    const agencyPage = fs.readFileSync(path.join(protectedDir, "agency", "[agencyId]", "page.tsx"), "utf8");
    const businessPage = fs.readFileSync(path.join(protectedDir, "businesses", "[id]", "page.tsx"), "utf8");
    expect(agencyPage).toContain("CustomerHealthCard");
    expect(businessPage).toContain("CustomerHealthCard");
  });

  test("no schema change by this batch: the schema carries NO customer-health artifacts", () => {
    // The shared working tree carries OTHER batches' uncommitted schema work,
    // so a bare `git diff` can't attribute authorship. The honest static check
    // is content-based: Batch 8C derives everything from existing records, so
    // the schema must contain no model/field/enum for customer health or
    // retention drafts.
    const schema = fs.readFileSync(path.join(ROOT, "prisma", "schema.prisma"), "utf8");
    expect(schema).not.toMatch(/model\s+CustomerHealth/);
    expect(schema).not.toMatch(/model\s+RetentionDraft/);
    expect(schema).not.toMatch(/customerHealth|retentionDraft|needsAttention/);
    // And the lib layer READS through commandDb only — no DB writes at all.
    const lib = fs.readFileSync(path.join(ROOT, "lib", "command", "customer-health.ts"), "utf8");
    expect(lib).not.toMatch(/\$executeRaw|commandDb\.\w+\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\(/);
  });

  test("the draft path can never send: no email/send imports in the health module or action", () => {
    const lib = fs.readFileSync(path.join(ROOT, "lib", "command", "customer-health.ts"), "utf8");
    const action = fs.readFileSync(path.join(ROOT, "app", "actions", "customer-health.ts"), "utf8");
    for (const src of [lib, action]) {
      expect(src).not.toMatch(/lib\/email|sendgrid|sendMail|outlook_send/i);
    }
    expect(action).toContain("hasSuperAdminPowers");
    expect(lib).toContain("CUSTOMER_DRAFT_DAILY_CAP");
  });
});
