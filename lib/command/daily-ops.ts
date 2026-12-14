// Daily Operations snapshot (Business OS Batch 6D — the thin "Today" panel,
// doc 09 §9). The founder's morning view: what needs doing (calls), what
// happened automatically (outreach sends), and what needs attention
// (correspondence, support, operational health).
//
// Design rules (founder-mandated, doc 09 §9):
// - COMPOSE existing authoritative records only — no new tracking, no schema
//   change. Every number here is a bounded count over data another feature
//   already writes.
// - Calls accountability is AUTHORITATIVE AND MANUAL: fed solely by
//   "call_logged" ProspectActivity rows (the existing logging path), never
//   auto-inferred from anything else.
// - Outreach is HONEST: today's allowance is the warm-up cap computed through
//   the IDENTICAL path the engine uses (sendingAgeDays → warmupDailyCap);
//   the completion number is the mailbox-confirmed Sent-Items count, never the
//   provider-accepted (Graph 202) count, and there is no fixed daily target.
// - The long-term operating system (weekday responsibilities, miss reasons,
//   carry-forward, monthly targets) is explicitly OUT of this slice.
// - getDailyOps never throws: each section degrades independently to
//   { error: true } so one broken source can't blank the whole panel.
//
// Day boundary: Europe/London throughout, via the same startOfLondonDay the
// send engine counts its daily allowance against.

import { commandDb } from "@/lib/command/prisma";
import { prisma } from "@/lib/prisma";
import { warmupDailyCap, startOfLondonDay } from "@/lib/outreach/send-limits";
import { isDispatchEnabled, outreachMailboxAddress } from "@/lib/outreach/graph-dispatch";
import { sendingAgeDays } from "@/lib/outreach/launch";
import { londonDateStr } from "@/lib/services/metrics-rollup";
import { isBankHolidayKey, isClosureKey } from "@/lib/dates/closed-days";
import { getCronRegistry } from "@/lib/cron/registry";
import { deriveJobStatus } from "@/lib/cron/health";
import { getSentryIssues } from "@/lib/command/sentry-read";
import { getUptimeStatus } from "@/lib/command/betterstack-read";
import {
  collectCronExceptions,
  collectSentryExceptions,
  collectUptimeExceptions,
  type SourceHealth,
} from "@/lib/command/exceptions";
import { cronInfo } from "@/lib/command/cron-info";
import { unreadCountFor } from "@/lib/services/support/service";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SectionError = { error: true };

export type DayInfo = {
  error?: false;
  /** Mon–Fri Europe/London AND not an England & Wales bank holiday or an
   *  explicit closure window (lib/dates/closed-days.ts — the same calendar the
   *  chase/reminder/fee engines use). */
  isWorkingDay: boolean;
  /** e.g. "Saturday 13 December". */
  dateLabel: string;
  nonWorkingReason: "weekend" | "bank_holiday" | "closure" | null;
};

export type CallsInfo = {
  error?: false;
  /** The daily accountability bar. Fixed by the founder (doc 09 §9), not derived. */
  target: number;
  /** call_logged activity ROWS today — one per logged call, no other inference. */
  logged: number;
  /** The subset whose recorded outcome represents an actual conversation. */
  conversations: number;
  link: string;
};

export type OutreachState = "campaigns_off" | "nothing_due" | "in_progress";

export type OutreachInfo = {
  error?: false;
  /** OUTREACH_DISPATCH_ENABLED kill-switch — default off. */
  dispatchEnabled: boolean;
  mailboxConfigured: boolean;
  /** Today's warm-up cap via the engine's own sendingAgeDays → warmupDailyCap
   *  path. Never a fixed target; before any send is ever accepted the engine
   *  treats the age as 0 → tier-1 cap, mirrored exactly here. */
  allowanceToday: number;
  /** Mailbox-confirmed sends today (ledger Sent Items matched to a
   *  ProspectEmail) — the HONEST completion number (§3.2). */
  confirmedToday: number;
  /** Provider-accepted today — Graph said yes; NOT delivery, NOT completion. */
  acceptedToday: number;
  /** Experiment steps currently due (same filter the send processor uses). */
  dueSteps: number;
  state: OutreachState;
  link: string;
};

export type CorrespondenceInfo = {
  error?: false;
  /** Replies with respondedAt null — awaiting a response. When the generated
   *  client doesn't yet carry respondedAt (Batch 6C lands it), this falls back
   *  to ALL ledger replies and respondedAtSupported flips false so the UI
   *  labels it "replies received" rather than claiming an awaiting count. */
  outstandingReplies: number;
  respondedAtSupported: boolean;
  interestedProspects: number;
  /** Prospects whose follow-up is due today or overdue (not archived/opted out). */
  followUpsDue: number;
  inboxLink: string;
  prospectsLink: string;
};

export type SupportInfo = {
  error?: false;
  /** Customer messages newer than the TSP side's read state — the exact unread
   *  derivation the Support workspace uses (unreadCountFor, side "tsp"). */
  unread: number;
  /** waiting_tsp conversations + reopened "open" ones whose latest message is
   *  from the customer — everything where the ball is in our court. */
  waitingOnUs: number;
  link: string;
};

export type HealthInfo = {
  error?: false;
  /** Open operational exceptions at severity "critical" (uptime down/incident,
   *  Sentry fatal) — from the same collectors Monitoring uses. */
  critical: number;
  /** Scheduled jobs failing, interrupted, overdue or never-ran-past-grace —
   *  the cron collector's open-exception count. */
  failedJobs: number;
  /** Sources that are not configured in this environment. NOT failures — but
   *  their silence is not health either, so they surface as a muted note. */
  notConfiguredSources: string[];
  link: string;
};

export type DailyOps = {
  generatedAt: Date;
  day: DayInfo | SectionError;
  calls: CallsInfo | SectionError;
  outreach: OutreachInfo | SectionError;
  correspondence: CorrespondenceInfo | SectionError;
  support: SupportInfo | SectionError;
  health: HealthInfo | SectionError;
};

// ---------------------------------------------------------------------------
// Calls — conversation-outcome mapping
// ---------------------------------------------------------------------------

export const CALLS_DAILY_TARGET = 20;

// Which CALL_OUTCOMES (lib/command/prospect-labels.ts: no_answer | spoke |
// interested | call_back | not_interested | other) count as an actual
// CONVERSATION rather than a mere attempt:
// - "spoke", "interested", "not_interested": a person answered and engaged —
//   unambiguous two-way contact (whatever the commercial result).
// - "call_back": someone answered and asked for a later call — a human was
//   reached and responded, so it is a conversation, not a dead dial.
// - "no_answer": nobody picked up — an attempt only.
// - "other": no evidence either way; honestly EXCLUDED from conversations
//   (it still counts as a logged call).
export const CONVERSATION_OUTCOMES: ReadonlySet<string> = new Set([
  "spoke",
  "interested",
  "call_back",
  "not_interested",
]);

/** Pure: count the rows whose metadata.outcome is a conversation outcome. */
export function countConversations(rows: Array<{ metadata: unknown }>): number {
  let n = 0;
  for (const r of rows) {
    const meta = r.metadata as Record<string, unknown> | null;
    const outcome = meta && typeof meta === "object" ? meta["outcome"] : null;
    if (typeof outcome === "string" && CONVERSATION_OUTCOMES.has(outcome)) n++;
  }
  return n;
}

// ---------------------------------------------------------------------------
// Day — working-day derivation (Europe/London)
// ---------------------------------------------------------------------------

export function deriveDay(now: Date): DayInfo {
  const key = londonDateStr(now); // YYYY-MM-DD in Europe/London
  const weekday = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "long",
  }).format(now);
  const nonWorkingReason =
    weekday === "Saturday" || weekday === "Sunday"
      ? ("weekend" as const)
      : isBankHolidayKey(key)
        ? ("bank_holiday" as const)
        : isClosureKey(key)
          ? ("closure" as const)
          : null;
  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
  return { isWorkingDay: nonWorkingReason === null, dateLabel, nonWorkingReason };
}

// ---------------------------------------------------------------------------
// Outreach — three-state honesty
// ---------------------------------------------------------------------------

// NEVER a fixed completion target: "campaigns_off" when the kill-switch is off
// (whatever the counts say — nothing can send); "in_progress" when anything is
// due or anything has moved today; "nothing_due" when the engine genuinely has
// no work. confirmedToday is the honest number; acceptedToday is labelled
// provider-accepted, never completion.
export function deriveOutreachState(i: {
  dispatchEnabled: boolean;
  dueSteps: number;
  acceptedToday: number;
  confirmedToday: number;
}): OutreachState {
  if (!i.dispatchEnabled) return "campaigns_off";
  if (i.dueSteps > 0 || i.acceptedToday > 0 || i.confirmedToday > 0) return "in_progress";
  return "nothing_due";
}

// ---------------------------------------------------------------------------
// The snapshot
// ---------------------------------------------------------------------------

async function section<T>(fn: () => Promise<T>): Promise<T | SectionError> {
  try {
    return await fn();
  } catch {
    return { error: true };
  }
}

/**
 * The Daily Operations snapshot for the Command Centre overview. Bounded,
 * count-shaped queries only; never throws — a failing section returns
 * { error: true } and every other section still renders.
 *
 * @param userId the signed-in superadmin's user id (session-derived by the
 *               caller — needed to shape the Support actor for unreadCountFor).
 */
export async function getDailyOps(userId: string, now: Date = new Date()): Promise<DailyOps> {
  const dayStart = startOfLondonDay(now);
  // End of today = the NEXT London midnight. dayStart + 36h always lands inside
  // tomorrow regardless of a DST shift; its London midnight is tonight's end.
  const dayEnd = startOfLondonDay(new Date(dayStart.getTime() + 36 * 60 * 60 * 1000));

  const [day, calls, outreach, correspondence, support, health] = await Promise.all([
    section(async () => deriveDay(now)),

    // ── Calls — authoritative, manual, row-per-call ────────────────────────
    section(async (): Promise<CallsInfo> => {
      const [logged, rows] = await Promise.all([
        commandDb.prospectActivity.count({
          where: { type: "call_logged", occurredAt: { gte: dayStart } },
        }),
        // Outcomes live in metadata JSON ({ outcome: <CALL_OUTCOMES> } — see
        // logCallAction in app/actions/prospects.ts), so the conversation
        // subset is mapped in JS over a bounded fetch. 500 comfortably covers
        // any real day against a 20-call target.
        commandDb.prospectActivity.findMany({
          where: { type: "call_logged", occurredAt: { gte: dayStart } },
          select: { metadata: true },
          take: 500,
        }),
      ]);
      return {
        target: CALLS_DAILY_TARGET,
        logged,
        conversations: countConversations(rows),
        link: "/command/prospects",
      };
    }),

    // ── Outreach — allowance vs mailbox-confirmed, three-state ─────────────
    section(async (): Promise<OutreachInfo> => {
      const dispatchEnabled = isDispatchEnabled();
      const mailboxConfigured = outreachMailboxAddress() !== null;
      const [ageDays, confirmedToday, acceptedToday, dueSteps] = await Promise.all([
        sendingAgeDays(now),
        commandDb.outreachMailboxMessage.count({
          where: {
            classification: "sent",
            matchedProspectEmailId: { not: null },
            receivedAt: { gte: dayStart },
          },
        }),
        commandDb.prospectEmail.count({
          where: {
            experimentId: { not: null },
            sendState: "accepted",
            acceptedAt: { gte: dayStart },
          },
        }),
        // Same "due" filter as processExperimentSends (lib/outreach/launch.ts).
        commandDb.prospectFlowStep.count({
          where: {
            status: { in: ["queued", "scheduled"] },
            scheduledFor: { lte: now },
            flow: { status: "active", experimentId: { not: null }, prospect: { archivedAt: null } },
          },
        }),
      ]);
      return {
        dispatchEnabled,
        mailboxConfigured,
        allowanceToday: warmupDailyCap(ageDays),
        confirmedToday,
        acceptedToday,
        dueSteps,
        state: deriveOutreachState({ dispatchEnabled, dueSteps, acceptedToday, confirmedToday }),
        link: "/command/growth",
      };
    }),

    // ── Correspondence — replies, interested, follow-ups due ───────────────
    section(async (): Promise<CorrespondenceInfo> => {
      // DEFENSIVE SEAM (Batch 6C concurrency): OutreachMailboxMessage.respondedAt
      // is being added by a sibling batch. The schema may carry it while the
      // GENERATED CLIENT in a given environment does not — a filter on an
      // unknown column throws a Prisma validation error. Try the honest
      // "awaiting response" count first; on ANY throw fall back to counting all
      // ledger replies and flag respondedAtSupported=false so the UI labels the
      // number "replies received" instead of over-claiming "awaiting response".
      // Remove this seam once Batch 6C's client is everywhere.
      let outstandingReplies: number;
      let respondedAtSupported = true;
      try {
        outstandingReplies = await commandDb.outreachMailboxMessage.count({
          where: { classification: "reply", respondedAt: null },
        });
      } catch {
        respondedAtSupported = false;
        outstandingReplies = await commandDb.outreachMailboxMessage.count({
          where: { classification: "reply" },
        });
      }
      const [interestedProspects, followUpsDue] = await Promise.all([
        commandDb.prospect.count({ where: { status: "interested", archivedAt: null } }),
        commandDb.prospect.count({
          where: {
            nextFollowUpAt: { lte: dayEnd },
            archivedAt: null,
            optedOutAt: null,
          },
        }),
      ]);
      return {
        outstandingReplies,
        respondedAtSupported,
        interestedProspects,
        followUpsDue,
        inboxLink: "/command/growth",
        prospectsLink: "/command/prospects",
      };
    }),

    // ── Support — the exact unread derivation the workspace uses ───────────
    section(async (): Promise<SupportInfo> => {
      // Read state is per SIDE ("tsp"), so the actor only needs superadmin
      // shape; userId is carried for the service's session-derived contract.
      const actor = { userId, agencyId: null, businessId: null, isSuperadmin: true };
      const [unread, waitingTsp, openRows] = await Promise.all([
        unreadCountFor(actor),
        prisma.supportConversation.count({ where: { status: "waiting_tsp" } }),
        // Reopened ("open") conversations whose LATEST message is from the
        // customer are also waiting on us — reopen doesn't restamp waiting_tsp.
        prisma.supportConversation.findMany({
          where: { status: "open" },
          select: {
            id: true,
            messages: { orderBy: { createdAt: "desc" }, take: 1, select: { senderKind: true } },
          },
          take: 200,
        }),
      ]);
      const openWaiting = openRows.filter((r) => r.messages[0]?.senderKind === "customer").length;
      return { unread, waitingOnUs: waitingTsp + openWaiting, link: "/command/support" };
    }),

    // ── Health — criticals + failing jobs, via the Monitoring collectors ───
    section(async (): Promise<HealthInfo> => {
      // Bounded: one JobRun latest-per-job read (same query shape Monitoring
      // uses), one cached Better Stack read, one timeout-bounded Sentry read.
      // The failure-aggregate queries are skipped — counts don't need the
      // per-job error detail. Collectors tolerate failureAgg: null.
      const since60 = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
      const [latestRuns, uptime, sentry] = await Promise.all([
        commandDb.$queryRaw<
          Array<{ jobName: string; startedAt: Date; finishedAt: Date | null; success: boolean | null }>
        >`
          SELECT DISTINCT ON ("jobName") "jobName", "startedAt", "finishedAt", "success"
          FROM "JobRun"
          WHERE "startedAt" >= ${since60}
          ORDER BY "jobName", "startedAt" DESC
        `,
        getUptimeStatus(),
        getSentryIssues({ statsPeriod: "7d", limit: 25 }),
      ]);
      const latestByJob = new Map(latestRuns.map((r) => [r.jobName, r]));
      const jobs = getCronRegistry().map((entry) => {
        const last = latestByJob.get(entry.jobName) ?? null;
        return {
          entry,
          label: cronInfo(entry.name).label,
          status: deriveJobStatus(
            entry,
            last ? { startedAt: last.startedAt, finishedAt: last.finishedAt, success: last.success } : null,
            now,
          ),
          lastRunAt: last?.startedAt ?? null,
          failureAgg: null,
        };
      });
      const cron = collectCronExceptions(jobs, now);
      const uptimeCol = collectUptimeExceptions(uptime, now);
      const sentryCol = collectSentryExceptions(sentry);
      const open = [...cron.exceptions, ...uptimeCol.exceptions, ...sentryCol.exceptions].filter(
        (e) => e.status === "open",
      );
      const healths: SourceHealth[] = [cron.health, uptimeCol.health, sentryCol.health];
      return {
        critical: open.filter((e) => e.severity === "critical").length,
        failedJobs: cron.exceptions.filter((e) => e.status === "open").length,
        notConfiguredSources: healths.filter((h) => h.state === "not_configured").map((h) => h.source),
        link: "/command/system?tab=monitoring",
      };
    }),
  ]);

  return { generatedAt: now, day, calls, outreach, correspondence, support, health };
}
