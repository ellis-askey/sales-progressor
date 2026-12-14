// Command Centre → Customer health (Business OS Batch 8C).
//
// Explainable onboarding progress + health for ONE customer org (an estate
// agency or a progression business), derived ENTIRELY from authoritative
// existing records — no new tracking, no schema change, no numeric score.
// Extends the honesty discipline of lib/command/adoption.ts (signal = a real
// record or it isn't claimed) and the query style of daily-ops.ts/retention.ts.
//
// Three layers:
//   1. PURE rules — classifyCustomerHealth() turns a HealthInputs snapshot into
//      exactly one HealthState plus the REASONS (each with a human evidence
//      sentence). Unit-testable with no DB.
//   2. QUERY layer — getOnboardingState / getCustomerHealth assemble the
//      snapshot from authoritative rows for one org; getCustomersNeedingAttention
//      is the bounded cross-org list for the overview band.
//   3. DRAFT seam — prepareRetentionDraft builds a founder-review check-in
//      email via an injected generator (same seam pattern as
//      lib/services/support/drafts.ts). Never sent automatically.
//
// SEAM NOTE (Batch 8B): if/when lib/command/customer-provisioning* lands an org
// lifecycle derivation, these onboarding reads should reconcile with it. Today
// no such module exists, so this file derives lifecycle directly from
// DirectorInvitation / User / PropertyTransaction rows and labels every proxy.

import { commandDb } from "@/lib/command/prisma";
import { startOfLondonDay } from "@/lib/outreach/send-limits";

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

export type OrgRef =
  | { kind: "agency"; id: string }
  | { kind: "business"; id: string };

export type OnboardingMilestone = {
  key: string;
  label: string;
  done: boolean;
  at?: Date | null;
  mandatory: boolean;
  /** Honest provenance note — set when `at`/`done` rests on a labelled proxy
   *  (e.g. User.lastLoginAt is the LATEST sign-in, not the first). */
  note?: string;
};

export type OnboardingState = {
  org: OrgRef;
  orgName: string;
  milestones: OnboardingMilestone[];
  mandatoryOutstanding: OnboardingMilestone[];
};

export type HealthState =
  | "healthy"
  | "needs_onboarding"
  | "reduced_engagement"
  | "technical_attention"
  | "commercial_attention"
  | "retention_risk"
  | "insufficient_data";

export type HealthSeverity = "info" | "attention" | "serious";

export type HealthReason = {
  code: string;
  label: string;
  /** A human sentence with the numbers/dates behind the reason. */
  evidence: string;
  severity: HealthSeverity;
};

export type CustomerHealth = {
  org: OrgRef;
  orgName: string;
  state: HealthState;
  reasons: HealthReason[];
  onboarding: OnboardingState;
  generatedAt: Date;
};

// ---------------------------------------------------------------------------
// Pure rules
// ---------------------------------------------------------------------------

/** An account younger than this is never judged at-risk or disengaged —
 *  there is not enough history for either claim. */
export const FRESH_ACCOUNT_DAYS = 14;
/** No recorded activity for this long counts as extended inactivity. */
export const INACTIVITY_DAYS = 21;
/** Declining-usage needs a real prior baseline: at least this many recorded
 *  actions in the PRIOR 30-day window before a drop can mean anything. */
export const DECLINE_BASELINE_ACTIONS = 5;
/** Bug-kind support conversations in 30 days at or above this = repeated
 *  technical problems. */
export const REPEAT_BUG_THRESHOLD = 2;

const DAY_MS = 86_400_000;

export type HealthInputs = {
  now: Date;
  orgCreatedAt: Date;
  /** For evidence sentences: "agency" | "business". */
  orgNoun: string;
  /** Live (active/on_hold) non-demo sales right now. */
  activeTransactionCount: number;
  /** Latest authoritative activity: newest of sale updates, recorded sign-ins
   *  and activity events. Null = nothing recorded at all. */
  lastActivityAt: Date | null;
  /** Recorded activity events in the last 30 days / the 30 days before that. */
  activityLast30: number;
  activityPrior30: number;
  /** Support conversations currently waiting on TSP. */
  supportWaitingOnTsp: number;
  /** Bug-kind support conversations opened in the last 30 days. */
  bugConversationsLast30: number;
  paymentFailedAt: Date | null;
  blockedAt: Date | null;
  /** Mandatory onboarding milestones still outstanding. */
  mandatoryOutstanding: { key: string; label: string }[];
};

/** Classification precedence — the first triggered state in this order wins.
 *  Commercial and technical problems always outrank engagement signals; a
 *  retention risk outranks onboarding gaps; "insufficient data" is honest,
 *  never a fallback for a signal we do have. */
export const HEALTH_PRECEDENCE: HealthState[] = [
  "commercial_attention",
  "technical_attention",
  "retention_risk",
  "needs_onboarding",
  "reduced_engagement",
  "insufficient_data",
  "healthy",
];

const fmtDate = (d: Date): string =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/**
 * The explicit rule table (state ← triggering reasons):
 *
 *   commercial_attention ← payment_failed (paymentFailedAt set)
 *                        ← account_blocked (newFileCreationBlockedAt set)
 *   technical_attention  ← repeated_bugs (>= REPEAT_BUG_THRESHOLD bug-kind
 *                          support conversations in 30d)
 *   retention_risk       ← inactive_with_live_sales (no activity for
 *                          >= INACTIVITY_DAYS days AND live sales > 0 AND the
 *                          account is not fresh)
 *   needs_onboarding     ← onboarding_incomplete (any MANDATORY milestone
 *                          outstanding; optional ones never trigger)
 *   reduced_engagement   ← declining_usage (prior-30 baseline >=
 *                          DECLINE_BASELINE_ACTIONS and last-30 at or below
 *                          half of it, account not fresh)
 *                        ← quiet_no_live_sales (no activity for
 *                          >= INACTIVITY_DAYS, ZERO live sales, but a real
 *                          prior baseline exists — a quiet period, not a risk)
 *   insufficient_data    ← quiet_without_baseline (quiet, zero live sales,
 *                          no prior baseline)
 *                        ← fresh_account (< FRESH_ACCOUNT_DAYS old with no
 *                          recorded activity yet)
 *                        ← no_recorded_signals (nothing recorded at all)
 *   healthy              ← recent_activity (none of the above and activity
 *                          within INACTIVITY_DAYS)
 *
 * support_waiting is attached as a reason wherever it holds but never drives
 * the state by itself (the Support workspace owns that queue).
 */
export function classifyCustomerHealth(i: HealthInputs): { state: HealthState; reasons: HealthReason[] } {
  const reasons: HealthReason[] = [];
  const candidates = new Set<HealthState>();

  const ageDays = Math.floor((i.now.getTime() - i.orgCreatedAt.getTime()) / DAY_MS);
  const fresh = ageDays < FRESH_ACCOUNT_DAYS;
  const daysSinceActivity =
    i.lastActivityAt == null ? null : Math.floor((i.now.getTime() - i.lastActivityAt.getTime()) / DAY_MS);

  // ── Commercial ──
  if (i.paymentFailedAt != null) {
    candidates.add("commercial_attention");
    reasons.push({
      code: "payment_failed",
      label: "Payment failed",
      evidence: `A payment failed on ${fmtDate(i.paymentFailedAt)} and has not been resolved.`,
      severity: "serious",
    });
  }
  if (i.blockedAt != null) {
    candidates.add("commercial_attention");
    reasons.push({
      code: "account_blocked",
      label: "New sales blocked",
      evidence: `Blocked from creating new sales since ${fmtDate(i.blockedAt)} (payment overdue past grace).`,
      severity: "serious",
    });
  }

  // ── Technical ──
  if (i.bugConversationsLast30 >= REPEAT_BUG_THRESHOLD) {
    candidates.add("technical_attention");
    reasons.push({
      code: "repeated_bugs",
      label: "Repeated technical problems",
      evidence: `${i.bugConversationsLast30} bug reports opened in the last 30 days.`,
      severity: "serious",
    });
  }
  if (i.supportWaitingOnTsp >= 1) {
    // Informational — never drives the state alone (Support owns the queue).
    reasons.push({
      code: "support_waiting",
      label: "Support waiting on us",
      evidence: `${i.supportWaitingOnTsp} support conversation${i.supportWaitingOnTsp === 1 ? " is" : "s are"} waiting on TSP.`,
      severity: "attention",
    });
  }

  // ── Engagement / retention (never for fresh accounts) ──
  if (!fresh && daysSinceActivity != null && daysSinceActivity >= INACTIVITY_DAYS && i.activeTransactionCount > 0) {
    candidates.add("retention_risk");
    reasons.push({
      code: "inactive_with_live_sales",
      label: "Inactive with live sales",
      evidence: `No recorded activity for ${daysSinceActivity} days while ${i.activeTransactionCount} sale${i.activeTransactionCount === 1 ? " is" : "s are"} live.`,
      severity: "serious",
    });
  }

  const hasBaseline = i.activityPrior30 >= DECLINE_BASELINE_ACTIONS;
  const quiet = daysSinceActivity == null || daysSinceActivity >= INACTIVITY_DAYS;
  if (!fresh && quiet && i.activeTransactionCount === 0) {
    if (hasBaseline) {
      // A quiet period with no live sales is NOT automatically at-risk — but a
      // real prior baseline makes "they've gone quiet" a true, evidenced claim.
      candidates.add("reduced_engagement");
      reasons.push({
        code: "quiet_no_live_sales",
        label: "Gone quiet, no live sales",
        evidence: `No live sales and ${daysSinceActivity == null ? "no recorded activity" : `no activity for ${daysSinceActivity} days`}, after ${i.activityPrior30} recorded actions in the prior 30-day window. Possibly a quiet period between sales.`,
        severity: "attention",
      });
    } else {
      candidates.add("insufficient_data");
      reasons.push({
        code: "quiet_without_baseline",
        label: "Quiet, little history",
        evidence: `No live sales and no recent activity, but there is no prior activity baseline to judge against.`,
        severity: "info",
      });
    }
  }

  if (!fresh && hasBaseline && i.activityLast30 * 2 <= i.activityPrior30) {
    candidates.add("reduced_engagement");
    reasons.push({
      code: "declining_usage",
      label: "Usage declining",
      evidence: `${i.activityLast30} recorded action${i.activityLast30 === 1 ? "" : "s"} in the last 30 days, down from ${i.activityPrior30} in the 30 days before.`,
      severity: "attention",
    });
  }

  // ── Onboarding ──
  if (i.mandatoryOutstanding.length > 0) {
    candidates.add("needs_onboarding");
    reasons.push({
      code: "onboarding_incomplete",
      label: "Onboarding incomplete",
      evidence: `Still outstanding: ${i.mandatoryOutstanding.map((m) => m.label.toLowerCase()).join("; ")}.`,
      severity: "attention",
    });
  }

  // ── Fresh account honesty ──
  if (fresh && i.mandatoryOutstanding.length === 0 && i.lastActivityAt == null) {
    candidates.add("insufficient_data");
    reasons.push({
      code: "fresh_account",
      label: "New account",
      evidence: `The account is only ${ageDays} day${ageDays === 1 ? "" : "s"} old — not enough history to judge health yet.`,
      severity: "info",
    });
  }

  // ── Fallbacks ──
  if (candidates.size === 0) {
    if (i.lastActivityAt != null && daysSinceActivity != null && daysSinceActivity < INACTIVITY_DAYS) {
      candidates.add("healthy");
      reasons.push({
        code: "recent_activity",
        label: "Active recently",
        evidence:
          daysSinceActivity === 0
            ? `Activity recorded today, with ${i.activeTransactionCount} live sale${i.activeTransactionCount === 1 ? "" : "s"}.`
            : `Last activity ${daysSinceActivity} day${daysSinceActivity === 1 ? "" : "s"} ago, with ${i.activeTransactionCount} live sale${i.activeTransactionCount === 1 ? "" : "s"}.`,
        severity: "info",
      });
    } else {
      candidates.add("insufficient_data");
      reasons.push({
        code: "no_recorded_signals",
        label: "No recorded signals",
        evidence: "No sign-ins, sale updates or activity events are recorded for this account.",
        severity: "info",
      });
    }
  }

  const state = HEALTH_PRECEDENCE.find((s) => candidates.has(s)) ?? "insufficient_data";
  return { state, reasons };
}

// ---------------------------------------------------------------------------
// Query layer — onboarding
// ---------------------------------------------------------------------------

const LIVE_TX_STATUSES = ["active", "on_hold"] as const;
/** Exchange milestone codes (vendor/purchaser) — see prisma comment on
 *  billedAtExchange and lib/milestones/reconcile.ts. */
const EXCHANGE_CODES = ["VM19", "PM26"];

/**
 * Onboarding milestones from AUTHORITATIVE records only.
 *
 * Mandatory/optional matrix (encoded here):
 *   Estate agency:            Progression business:
 *     account created   M       account created    M
 *     signed in         M       signed in          M
 *     first sale added  M       client agency      M
 *     first activity    M       first sale added   M
 *     team member       O       first activity     M
 *     chase timings     O       team member        O
 *     sender set up     O       sender verified    O
 *     first exchange    O       first exchange     O
 *
 * Optional milestones NEVER count against the account — an agency that never
 * customises chase timings or connects a sender is simply not using those
 * features, not "incomplete".
 */
export async function getOnboardingState(org: OrgRef): Promise<OnboardingState | null> {
  if (org.kind === "agency") return agencyOnboarding(org.id);
  return businessOnboarding(org.id);
}

type FirstActivity = { at: Date; what: string } | null;

/** Earliest "first meaningful activity" across the real work tables:
 *  a confirmed milestone, a recorded chase, or an issued portal invite. */
async function firstMeaningfulActivity(txWhere: { agencyId?: string; progressionBusinessId?: string }): Promise<FirstActivity> {
  const [milestone, chase, invite] = await Promise.all([
    commandDb.milestoneCompletion.findFirst({
      where: { completedAt: { not: null }, transaction: txWhere },
      orderBy: { completedAt: "asc" },
      select: { completedAt: true },
    }),
    commandDb.chaseTask.findFirst({
      where: { lastChasedAt: { not: null }, transaction: txWhere },
      orderBy: { lastChasedAt: "asc" },
      select: { lastChasedAt: true },
    }),
    commandDb.contact.findFirst({
      where: { portalToken: { not: null }, transaction: txWhere },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
  ]);
  const options: { at: Date; what: string }[] = [];
  if (milestone?.completedAt) options.push({ at: milestone.completedAt, what: "milestone confirmed" });
  if (chase?.lastChasedAt) options.push({ at: chase.lastChasedAt, what: "chase recorded" });
  if (invite?.createdAt) options.push({ at: invite.createdAt, what: "portal invite issued" });
  if (options.length === 0) return null;
  options.sort((a, b) => a.at.getTime() - b.at.getTime());
  return options[0];
}

/** Earliest exchange evidence: a billed exchange stamp, else the exchange
 *  milestone itself (trial files exchange without billing). */
async function firstExchange(txWhere: { agencyId?: string; progressionBusinessId?: string }): Promise<Date | null> {
  const [billed, milestone] = await Promise.all([
    commandDb.propertyTransaction.findFirst({
      where: { ...txWhere, billedAtExchange: { not: null } },
      orderBy: { billedAtExchange: "asc" },
      select: { billedAtExchange: true },
    }),
    commandDb.milestoneCompletion.findFirst({
      where: {
        completedAt: { not: null },
        milestoneDefinition: { code: { in: EXCHANGE_CODES } },
        transaction: txWhere,
      },
      orderBy: { completedAt: "asc" },
      select: { completedAt: true },
    }),
  ]);
  const dates = [billed?.billedAtExchange, milestone?.completedAt].filter((d): d is Date => d != null);
  if (dates.length === 0) return null;
  return dates.sort((a, b) => a.getTime() - b.getTime())[0];
}

async function agencyOnboarding(agencyId: string): Promise<OnboardingState | null> {
  const agency = await commandDb.agency.findUnique({
    where: { id: agencyId },
    select: { id: true, name: true, createdAt: true, quoteSenderEmail: true },
  });
  if (!agency) return null;

  const txWhere = { agencyId };
  const [users, invitation, firstSale, activity, exchangeAt, chaseOverrides, verifiedDomains] = await Promise.all([
    commandDb.user.findMany({
      where: { agencyId, isDemo: false, deactivatedAt: null },
      select: { id: true, lastLoginAt: true },
    }),
    commandDb.directorInvitation.findFirst({
      where: { agencyId, acceptedAt: { not: null } },
      orderBy: { acceptedAt: "asc" },
      select: { acceptedAt: true },
    }),
    commandDb.propertyTransaction.findFirst({
      where: { agencyId, isDemo: false, isMigrated: false },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    firstMeaningfulActivity(txWhere),
    firstExchange(txWhere),
    commandDb.agencyChaseRuleOverride.count({ where: { agencyId } }),
    commandDb.verifiedDomain.count({ where: { agencyId } }),
  ]);

  const loginDates = users.map((u) => u.lastLoginAt).filter((d): d is Date => d != null);
  const signedIn = invitation?.acceptedAt != null || loginDates.length > 0;
  const signedInAt =
    invitation?.acceptedAt ?? (loginDates.length ? loginDates.sort((a, b) => a.getTime() - b.getTime())[0] : null);

  const milestones: OnboardingMilestone[] = [
    { key: "account_created", label: "Account created", done: true, at: agency.createdAt, mandatory: true },
    {
      key: "signed_in",
      label: "Signed in",
      done: signedIn,
      at: signedInAt,
      mandatory: true,
      note: invitation?.acceptedAt
        ? "from the accepted director invitation"
        : signedIn
          ? "proxy: latest recorded sign-in (first sign-in is not stored)"
          : undefined,
    },
    {
      key: "first_sale",
      label: "First sale added",
      done: firstSale != null,
      at: firstSale?.createdAt ?? null,
      mandatory: true,
      note: "excludes demo and bulk-imported sales",
    },
    {
      key: "first_activity",
      label: "First activity on a sale",
      done: activity != null,
      at: activity?.at ?? null,
      mandatory: true,
      note: activity ? `first ${activity.what}` : "a confirmed milestone, recorded chase or portal invite",
    },
    {
      key: "team_member",
      label: "Team member beyond the director",
      done: users.length >= 2,
      mandatory: false,
    },
    {
      key: "chase_timings",
      label: "Chase timings customised",
      done: chaseOverrides >= 1,
      mandatory: false,
    },
    {
      key: "sender_setup",
      label: "Own sending address set up",
      done: agency.quoteSenderEmail != null || verifiedDomains >= 1,
      mandatory: false,
    },
    {
      key: "first_exchange",
      label: "First exchange",
      done: exchangeAt != null,
      at: exchangeAt,
      mandatory: false,
    },
  ];

  return {
    org: { kind: "agency", id: agencyId },
    orgName: agency.name,
    milestones,
    mandatoryOutstanding: milestones.filter((m) => m.mandatory && !m.done),
  };
}

async function businessOnboarding(businessId: string): Promise<OnboardingState | null> {
  const business = await commandDb.progressionBusiness.findUnique({
    where: { id: businessId },
    select: { id: true, name: true, createdAt: true, senderVerified: true },
  });
  if (!business) return null;

  const txWhere = { progressionBusinessId: businessId };
  const [members, clients, firstSale, activity, exchangeAt, verifiedDomains] = await Promise.all([
    commandDb.user.findMany({
      where: { progressionBusinessId: businessId, isDemo: false, deactivatedAt: null },
      select: { id: true, lastLoginAt: true },
    }),
    commandDb.progressionBusinessClient.count({ where: { progressionBusinessId: businessId } }),
    commandDb.propertyTransaction.findFirst({
      where: { progressionBusinessId: businessId, isDemo: false, isMigrated: false },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    firstMeaningfulActivity(txWhere),
    firstExchange(txWhere),
    commandDb.verifiedDomain.count({ where: { progressionBusinessId: businessId } }),
  ]);

  const loginDates = members.map((u) => u.lastLoginAt).filter((d): d is Date => d != null);
  const milestones: OnboardingMilestone[] = [
    { key: "account_created", label: "Account created", done: true, at: business.createdAt, mandatory: true },
    {
      key: "signed_in",
      label: "Signed in",
      done: loginDates.length > 0,
      at: loginDates.length ? loginDates.sort((a, b) => a.getTime() - b.getTime())[0] : null,
      mandatory: true,
      note: loginDates.length ? "proxy: latest recorded sign-in (first sign-in is not stored)" : undefined,
    },
    {
      key: "client_agency",
      label: "First client agency connected",
      done: clients >= 1,
      mandatory: true,
    },
    {
      key: "first_sale",
      label: "First sale added",
      done: firstSale != null,
      at: firstSale?.createdAt ?? null,
      mandatory: true,
      note: "excludes demo and bulk-imported sales",
    },
    {
      key: "first_activity",
      label: "First activity on a sale",
      done: activity != null,
      at: activity?.at ?? null,
      mandatory: true,
      note: activity ? `first ${activity.what}` : "a confirmed milestone, recorded chase or portal invite",
    },
    {
      key: "team_member",
      label: "Team member beyond the owner",
      done: members.length >= 2,
      mandatory: false,
    },
    {
      key: "sender_verified",
      label: "Own sending identity verified",
      done: business.senderVerified || verifiedDomains >= 1,
      mandatory: false,
    },
    {
      key: "first_exchange",
      label: "First exchange",
      done: exchangeAt != null,
      at: exchangeAt,
      mandatory: false,
    },
  ];

  return {
    org: { kind: "business", id: businessId },
    orgName: business.name,
    milestones,
    mandatoryOutstanding: milestones.filter((m) => m.mandatory && !m.done),
  };
}

// ---------------------------------------------------------------------------
// Query layer — health
// ---------------------------------------------------------------------------

export async function getCustomerHealth(org: OrgRef, now: Date = new Date()): Promise<CustomerHealth | null> {
  const onboarding = await getOnboardingState(org);
  if (!onboarding) return null;

  const since30 = new Date(now.getTime() - 30 * DAY_MS);
  const since60 = new Date(now.getTime() - 60 * DAY_MS);

  let orgCreatedAt: Date;
  let paymentFailedAt: Date | null;
  let blockedAt: Date | null;
  let memberIds: string[] = [];
  let txWhere: { agencyId?: string; progressionBusinessId?: string };
  let orgNoun: string;

  if (org.kind === "agency") {
    const a = await commandDb.agency.findUnique({
      where: { id: org.id },
      select: { createdAt: true, paymentFailedAt: true, newFileCreationBlockedAt: true },
    });
    if (!a) return null;
    orgCreatedAt = a.createdAt;
    paymentFailedAt = a.paymentFailedAt;
    blockedAt = a.newFileCreationBlockedAt;
    txWhere = { agencyId: org.id };
    orgNoun = "agency";
  } else {
    const b = await commandDb.progressionBusiness.findUnique({
      where: { id: org.id },
      select: { createdAt: true, paymentFailedAt: true, newFileCreationBlockedAt: true },
    });
    if (!b) return null;
    orgCreatedAt = b.createdAt;
    paymentFailedAt = b.paymentFailedAt;
    blockedAt = b.newFileCreationBlockedAt;
    const members = await commandDb.user.findMany({
      where: { progressionBusinessId: org.id },
      select: { id: true },
    });
    memberIds = members.map((m) => m.id);
    txWhere = { progressionBusinessId: org.id };
    orgNoun = "business";
  }

  // Activity events: for an agency the Event rows carry agencyId directly; a
  // business's activity is its members' events (Event has no businessId).
  const eventWhere =
    org.kind === "agency"
      ? { agencyId: org.id, isInternalUser: false }
      : memberIds.length > 0
        ? { userId: { in: memberIds } }
        : null;

  const supportOrgWhere = org.kind === "agency" ? { agencyId: org.id } : { businessId: org.id };

  const [activeTx, latestTx, latestLogin, latestEvent, events30, eventsPrior30, waitingTsp, bugs30] =
    await Promise.all([
      commandDb.propertyTransaction.count({
        where: { ...txWhere, status: { in: [...LIVE_TX_STATUSES] }, isDemo: false },
      }),
      commandDb.propertyTransaction.findFirst({
        where: { ...txWhere, isDemo: false },
        orderBy: { updatedAt: "desc" },
        select: { updatedAt: true },
      }),
      commandDb.user.findFirst({
        where:
          org.kind === "agency"
            ? { agencyId: org.id, isDemo: false, lastLoginAt: { not: null } }
            : { progressionBusinessId: org.id, isDemo: false, lastLoginAt: { not: null } },
        orderBy: { lastLoginAt: "desc" },
        select: { lastLoginAt: true },
      }),
      eventWhere
        ? commandDb.event.findFirst({
            where: eventWhere,
            orderBy: { occurredAt: "desc" },
            select: { occurredAt: true },
          })
        : Promise.resolve(null),
      eventWhere
        ? commandDb.event.count({ where: { ...eventWhere, occurredAt: { gte: since30 } } })
        : Promise.resolve(0),
      eventWhere
        ? commandDb.event.count({ where: { ...eventWhere, occurredAt: { gte: since60, lt: since30 } } })
        : Promise.resolve(0),
      commandDb.supportConversation.count({ where: { ...supportOrgWhere, status: "waiting_tsp" } }),
      commandDb.supportConversation.count({
        where: { ...supportOrgWhere, kind: "bug", createdAt: { gte: since30 } },
      }),
    ]);

  const activityDates = [latestTx?.updatedAt, latestLogin?.lastLoginAt, latestEvent?.occurredAt].filter(
    (d): d is Date => d != null,
  );
  const lastActivityAt = activityDates.length
    ? activityDates.sort((a, b) => b.getTime() - a.getTime())[0]
    : null;

  const { state, reasons } = classifyCustomerHealth({
    now,
    orgCreatedAt,
    orgNoun,
    activeTransactionCount: activeTx,
    lastActivityAt,
    activityLast30: events30,
    activityPrior30: eventsPrior30,
    supportWaitingOnTsp: waitingTsp,
    bugConversationsLast30: bugs30,
    paymentFailedAt,
    blockedAt,
    mandatoryOutstanding: onboarding.mandatoryOutstanding.map((m) => ({ key: m.key, label: m.label })),
  });

  return { org, orgName: onboarding.orgName, state, reasons, onboarding, generatedAt: now };
}

// ---------------------------------------------------------------------------
// Query layer — bounded cross-org attention list (overview hook)
// ---------------------------------------------------------------------------

export type AttentionCustomer = {
  org: OrgRef;
  name: string;
  state: HealthState;
  /** One human sentence — the strongest reason. */
  reason: string;
  link: string;
};

const ATTENTION_LIMIT_DEFAULT = 20;

/**
 * A BOUNDED list of customers whose strongest signals need the founder's
 * attention — cheap aggregate queries over the SAME triggers the per-org
 * classifier uses (billing failed, repeated bugs, extended inactivity with
 * live sales). This is an approximation for the overview count, not a
 * replacement for the per-org view: it intentionally reads only the strong,
 * cheaply-indexable signals.
 */
export async function getCustomersNeedingAttention(
  now: Date = new Date(),
  limit: number = ATTENTION_LIMIT_DEFAULT,
): Promise<AttentionCustomer[]> {
  const since30 = new Date(now.getTime() - 30 * DAY_MS);
  const inactivityCutoff = new Date(now.getTime() - INACTIVITY_DAYS * DAY_MS);
  const freshCutoff = new Date(now.getTime() - FRESH_ACCOUNT_DAYS * DAY_MS);

  const [billingAgencies, billingBusinesses, bugGroups, inactiveAgencies] = await Promise.all([
    commandDb.agency.findMany({
      where: { isInternal: false, archivedAt: null, paymentFailedAt: { not: null } },
      select: { id: true, name: true, paymentFailedAt: true, newFileCreationBlockedAt: true },
      take: limit,
    }),
    commandDb.progressionBusiness.findMany({
      where: { isTsp: false, paymentFailedAt: { not: null } },
      select: { id: true, name: true, paymentFailedAt: true },
      take: limit,
    }),
    commandDb.supportConversation.groupBy({
      by: ["agencyId", "businessId"],
      where: { kind: "bug", createdAt: { gte: since30 } },
      _count: { _all: true },
    }),
    // Extended inactivity WITH live sales (the retention_risk trigger): a live
    // sale exists, nothing updated and nobody signed in within the window, and
    // the account is past the fresh-account grace.
    commandDb.agency.findMany({
      where: {
        isInternal: false,
        archivedAt: null,
        createdAt: { lt: freshCutoff },
        transactions: {
          some: { status: { in: [...LIVE_TX_STATUSES] }, isDemo: false },
          none: { updatedAt: { gte: inactivityCutoff } },
        },
        users: { none: { lastLoginAt: { gte: inactivityCutoff } } },
      },
      select: { id: true, name: true },
      take: limit,
    }),
  ]);

  const out: AttentionCustomer[] = [];
  const seen = new Set<string>();
  const push = (c: AttentionCustomer) => {
    const key = `${c.org.kind}:${c.org.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(c);
  };

  for (const a of billingAgencies) {
    push({
      org: { kind: "agency", id: a.id },
      name: a.name,
      state: "commercial_attention",
      reason: a.newFileCreationBlockedAt
        ? `Blocked from new sales since ${fmtDate(a.newFileCreationBlockedAt)}.`
        : `A payment failed on ${fmtDate(a.paymentFailedAt as Date)}.`,
      link: `/command/agency/${a.id}`,
    });
  }
  for (const b of billingBusinesses) {
    push({
      org: { kind: "business", id: b.id },
      name: b.name,
      state: "commercial_attention",
      reason: `A payment failed on ${fmtDate(b.paymentFailedAt as Date)}.`,
      link: `/command/businesses/${b.id}`,
    });
  }

  // Repeated bugs — resolve names only for the orgs over the threshold.
  const bugAgencyIds = bugGroups
    .filter((g) => g.agencyId != null && g._count._all >= REPEAT_BUG_THRESHOLD)
    .map((g) => ({ id: g.agencyId as string, n: g._count._all }));
  const bugBusinessIds = bugGroups
    .filter((g) => g.businessId != null && g._count._all >= REPEAT_BUG_THRESHOLD)
    .map((g) => ({ id: g.businessId as string, n: g._count._all }));
  const [bugAgencyNames, bugBusinessNames] = await Promise.all([
    bugAgencyIds.length
      ? commandDb.agency.findMany({
          where: { id: { in: bugAgencyIds.map((x) => x.id) }, isInternal: false },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    bugBusinessIds.length
      ? commandDb.progressionBusiness.findMany({
          where: { id: { in: bugBusinessIds.map((x) => x.id) }, isTsp: false },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
  ]);
  const agencyNameById = new Map(bugAgencyNames.map((a) => [a.id, a.name] as const));
  const businessNameById = new Map(bugBusinessNames.map((b) => [b.id, b.name] as const));
  for (const x of bugAgencyIds) {
    const name = agencyNameById.get(x.id);
    if (!name) continue; // internal or missing — excluded
    push({
      org: { kind: "agency", id: x.id },
      name,
      state: "technical_attention",
      reason: `${x.n} bug reports opened in the last 30 days.`,
      link: `/command/agency/${x.id}`,
    });
  }
  for (const x of bugBusinessIds) {
    const name = businessNameById.get(x.id);
    if (!name) continue;
    push({
      org: { kind: "business", id: x.id },
      name,
      state: "technical_attention",
      reason: `${x.n} bug reports opened in the last 30 days.`,
      link: `/command/businesses/${x.id}`,
    });
  }

  for (const a of inactiveAgencies) {
    push({
      org: { kind: "agency", id: a.id },
      name: a.name,
      state: "retention_risk",
      reason: `Live sales but no sale updates or sign-ins for ${INACTIVITY_DAYS}+ days.`,
      link: `/command/agency/${a.id}`,
    });
  }

  // Strongest first (precedence order), bounded.
  const rank = new Map(HEALTH_PRECEDENCE.map((s, i) => [s, i] as const));
  out.sort((a, b) => (rank.get(a.state) ?? 99) - (rank.get(b.state) ?? 99));
  return out.slice(0, limit);
}

// ---------------------------------------------------------------------------
// AI-suggested correspondence (founder-review draft — NEVER sent)
// ---------------------------------------------------------------------------

/** Model-call seam — mirrors lib/services/support/drafts.ts DraftGenerator. */
export type RetentionDraftGenerator = (args: {
  system: string;
  user: string;
}) => Promise<{ text: string; model: string }>;

export type RetentionDraftResult =
  | { ok: true; draft: string; model: string; preparedAt: Date }
  | { ok: false; reason: "not_found" | "not_configured" | "cap_reached" };

const DEFAULT_CUSTOMER_DRAFT_DAILY_CAP = 20;

/** Hard ceiling on retention drafts per Europe/London day (cost control).
 *  Configurable via CUSTOMER_DRAFT_DAILY_CAP (default 20). */
export function customerDraftDailyCap(): number {
  const raw = Number(process.env.CUSTOMER_DRAFT_DAILY_CAP);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_CUSTOMER_DRAFT_DAILY_CAP;
}

// NO SCHEMA CHANGE is available for persisting draft counts, so the cap is an
// in-memory per-process counter keyed to the Europe/London day (the same
// startOfLondonDay boundary the support-draft cap uses). HONEST LIMITATION: on
// serverless each warm instance counts separately, so the cap bounds cost per
// instance rather than globally. Good enough for a founder-triggered,
// low-volume action; a global cap needs a table (deferred, needs schema).
let draftDayKey = "";
let draftDayCount = 0;

function underDraftCap(now: Date): boolean {
  const key = startOfLondonDay(now).toISOString();
  if (key !== draftDayKey) {
    draftDayKey = key;
    draftDayCount = 0;
  }
  return draftDayCount < customerDraftDailyCap();
}

function bumpDraftCount(): void {
  draftDayCount += 1;
}

/** Test seam only. */
export function __resetCustomerDraftCountForTests(): void {
  draftDayKey = "";
  draftDayCount = 0;
}

export const RETENTION_DRAFT_SYSTEM_PROMPT = `You draft a short, warm check-in email from The Sales Progressor (TSP) team to one of its customers — a UK estate agency or sales-progression business using TSP to run residential sales through to exchange. The founder reviews, edits and sends every draft personally; nothing you write reaches the customer directly.

Hard rules:
1. EVIDENCE: only mention facts that appear in the context you are given. Never invent account specifics, names or numbers.
2. TONE: warm, plain UK English, from one person to another. Offer help; never scold, never pressure, never mention "health states", internal classifications or monitoring.
3. VOICE: say "we'll" rather than "the system" or "automatically". No em dashes. No exclamation marks. Brief and specific; no hedging. Say "sale" not "transaction".
4. OUTPUT: respond with ONLY the body text of the email. No subject line, no signature, no markdown.`;

/** Assemble the generation context for ONE org. Every fact derives from the
 *  org's own rows via getCustomerHealth — this function takes no free-text
 *  caller input, so the context is tenant-scoped by construction. */
export async function buildRetentionDraftContext(
  org: OrgRef,
  now: Date = new Date(),
): Promise<{ system: string; user: string; health: CustomerHealth } | null> {
  const health = await getCustomerHealth(org, now);
  if (!health) return null;

  const outstanding = health.onboarding.mandatoryOutstanding.map((m) => m.label);
  const done = health.onboarding.milestones.filter((m) => m.done).map((m) => m.label);
  const lines: string[] = [
    `Customer: ${health.orgName} (${org.kind === "agency" ? "estate agency" : "progression business"})`,
    `Current picture (internal, for your context only — do not quote labels):`,
    ...health.reasons.map((r) => `- ${r.evidence}`),
    done.length ? `They have already: ${done.join("; ").toLowerCase()}.` : "",
    outstanding.length ? `Not yet done: ${outstanding.join("; ").toLowerCase()}.` : "",
    "",
    "Draft a short check-in email (3 to 6 sentences) the founder can review, edit and send. Reference at most one or two specifics, offer concrete help, and invite a reply.",
  ].filter((l) => l !== "");

  return { system: RETENTION_DRAFT_SYSTEM_PROMPT, user: lines.join("\n"), health };
}

/** Same model as the other Command Centre drafting features. */
const RETENTION_DRAFT_MODEL = "claude-haiku-4-5-20251001";

/** Live generator, or null when AI drafting is not configured here (no
 *  ANTHROPIC_API_KEY). Lazy import so this module loads cleanly without keys. */
export async function createLiveRetentionDraftGenerator(): Promise<RetentionDraftGenerator | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  let anthropicMod: typeof import("@/lib/anthropic");
  try {
    anthropicMod = await import("@/lib/anthropic");
  } catch {
    return null;
  }
  return async ({ system, user }) => {
    const msg = await anthropicMod.anthropic.messages.create({
      model: RETENTION_DRAFT_MODEL,
      max_tokens: 400,
      system,
      messages: [{ role: "user", content: user }],
    });
    const text = msg.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    if (!text) throw new Error("The model returned an empty draft");
    return { text, model: RETENTION_DRAFT_MODEL };
  };
}

export interface PrepareRetentionDraftOptions {
  now?: Date;
  /** Test seam. undefined → live generator; null → honest "not configured". */
  generator?: RetentionDraftGenerator | null;
}

/** Prepare a founder-review check-in draft for one org. NEVER sends anything.
 *  Honest failures: missing org, AI not configured, daily cap reached. */
export async function prepareRetentionDraft(
  org: OrgRef,
  opts: PrepareRetentionDraftOptions = {},
): Promise<RetentionDraftResult> {
  const now = opts.now ?? new Date();
  if (!underDraftCap(now)) return { ok: false, reason: "cap_reached" };

  const generator = opts.generator !== undefined ? opts.generator : await createLiveRetentionDraftGenerator();
  if (!generator) return { ok: false, reason: "not_configured" };

  const context = await buildRetentionDraftContext(org, now);
  if (!context) return { ok: false, reason: "not_found" };

  const result = await generator({ system: context.system, user: context.user });
  bumpDraftCount();
  return { ok: true, draft: result.text, model: result.model, preparedAt: now };
}
