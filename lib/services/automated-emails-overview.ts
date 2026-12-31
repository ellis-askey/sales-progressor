// Automation overview + needs-attention service for /agent/automated-emails.
//
// Powers the "Automation activity" panel (KPIs + per-day chase/notification
// chart) and the "Needs attention" panel (actionable delivery problems).
// Scoped through resolveEmailScope so every number here matches the feed's
// visibility exactly — no aggregate can leak across a viewer's scope.
//
// Honesty rules (per the brief): metrics are only shown when they can be
// derived reliably. Delivery rate = (sent − known failures) / sent — i.e. the
// share not known to have failed (webhook delivery confirmation is partial, so
// we do NOT claim a hard "delivered" percentage). Deltas are real comparisons
// against the immediately-preceding equal-length period.

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { toUKDateStr, londonDayBounds } from "@/lib/utils";
import { resolveEmailScope, type EmailScopeInput, type ResolvedEmailScope } from "@/lib/services/automated-emails-scope";
import { sidesWithNoEmail, isActiveRoundContact } from "@/lib/contacts/round-scope";

// Join contact names into a readable phrase: "Jane", "Jane and John",
// "Jane, John and Sam". Used to NAME the people on a side we can't reach.
function joinNames(names: string[]): string {
  const ns = names.filter((n) => n && n.trim());
  if (ns.length === 0) return "";
  if (ns.length === 1) return ns[0];
  return `${ns.slice(0, -1).join(", ")} and ${ns[ns.length - 1]}`;
}

const DAY = 86_400_000;

// The chase cron's own global gate (lib/services/automated-emails-preview.ts
// mirrors this exact check). Anything other than the literal "true" leaves
// every file's chases dormant — so the banner must read "paused", not "healthy".
function chaseGloballyPaused(): boolean {
  return process.env.CLIENT_CHASE_ENABLED !== "true";
}

export type OverviewInput = EmailScopeInput & { periodDays: number };

export type AutomationMetrics = {
  emailsSent: number;
  emailsSentDeltaPct: number | null; // vs previous equal-length period
  deliveryRatePct: number | null;    // (sent − known failures) / sent
  queuedNow: number;
  filesContacted: number;
  chasesSent: number;
  notificationsSent: number;
  // True when the in-memory aggregation hit its row cap — the figures are a
  // floor, not a total, and the UI says so with a "+" (upgrade phase 5;
  // previously the cap truncated silently).
  capped: boolean;
};

export type DayBucket = { key: string; label: string; chase: number; notification: number };

// At-a-glance health strip that leads the page. Every figure is scope-derived
// like the rest of this service, so it can never show more than the viewer may
// see. `automationPaused` reflects the global chase gate only — per-agency and
// per-file pauses are surfaced in the coverage rollup, not here.
//
// Truth pass (founder, 2026-10-21): the old "Chasing today" stat counted only
// what was STILL WAITING to send (and client chases only), so it read 0 every
// afternoon while sends had clearly gone out. Replaced with the honest pair:
// what actually went today + what's still to go today (all email types).
export type AutomationBanner = {
  activeFiles: number;         // active transactions in scope (what we're watching)
  automationPaused: boolean;   // global chase gate is off → nothing sends anywhere
  nextSendAt: Date | null;     // earliest still-pending queued send
  sentToday: number;           // emails that actually went out today (digest-collapsed, queue + solicitor)
  stillToGoToday: number;      // queued sends due by end of today, not yet gone
};

export type AutomationOverview = {
  periodDays: number;
  metrics: AutomationMetrics;
  perDay: DayBucket[];
  banner: AutomationBanner;
};

const dayLabelFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });

// Period-bounded problem predicate for the queue (post-send delivery issues +
// hard send errors + repeated deferrals). from inclusive, to exclusive.
// Non-failures that also stamp errorAt — excluded from "issues" everywhere:
// dead-round skips (system correctly refused to email a fell-through buyer)
// and manual cancellations.
const NON_FAILURE_ERROR: Prisma.OutboundEmailQueueWhereInput = {
  NOT: { OR: [{ errorMessage: { in: ["recipient_round_archived"] } }, { errorMessage: { startsWith: "Cancelled" } }] },
};

// Exported: the ONE problem predicate. The Problems tab (automated-emails-list)
// reuses it so "a problem" is one definition, one window, everywhere.
export function queueProblemOr(from: Date, to: Date): Prisma.OutboundEmailQueueWhereInput[] {
  return [
    { bouncedAt: { gte: from, lt: to } },
    { blockedAt: { gte: from, lt: to } },
    { AND: [{ errorAt: { gte: from, lt: to } }, NON_FAILURE_ERROR] },
    { AND: [{ deferredCount: { gte: 2 } }, { deferredAt: { gte: from, lt: to } }, { deliveredAt: null }] },
  ];
}

export function solicitorProblemWhere(scope: Prisma.OutboundMessageWhereInput, from: Date, to: Date): Prisma.OutboundMessageWhereInput {
  return {
    ...scope,
    sentAt: { gte: from, lt: to },
    OR: [{ status: { in: ["failed", "bounced"] } }, { failedAt: { not: null } }],
  };
}

export async function getAutomationOverview(input: OverviewInput, visible?: ResolvedEmailScope): Promise<AutomationOverview> {
  const { txIds, queueScope, solicitorScope } = visible ?? await resolveEmailScope(input);

  const now = new Date();
  const periodStart = new Date(now.getTime() - input.periodDays * DAY);
  const prevStart = new Date(now.getTime() - 2 * input.periodDays * DAY);

  const emptyMetrics: AutomationMetrics = {
    emailsSent: 0, emailsSentDeltaPct: null, deliveryRatePct: null,
    queuedNow: 0, filesContacted: 0, chasesSent: 0, notificationsSent: 0,
    capped: false,
  };
  const emptyBanner: AutomationBanner = {
    activeFiles: 0, automationPaused: chaseGloballyPaused(), nextSendAt: null,
    sentToday: 0, stillToGoToday: 0,
  };
  if (txIds.length === 0) {
    return { periodDays: input.periodDays, metrics: emptyMetrics, perDay: buildEmptyDays(periodStart, now), banner: emptyBanner };
  }

  const { start: startOfToday, end: endOfToday } = londonDayBounds(now);

  // Load current-period sent rows once (bounded) — perDay + category counts +
  // filesContacted + delivery failures all derive from these in memory.
  const [queueSent, solSent, queuedNow, emailsSentPrev, activeFiles, nextSend, stillToGoToday, sentTodaySol] = await Promise.all([
    prisma.outboundEmailQueue.findMany({
      where: { ...queueScope, sentAt: { gte: periodStart } },
      select: {
        sentAt: true, emailType: true, recipientContactId: true, deliveredAt: true, bouncedAt: true, blockedAt: true,
        recipientContact: { select: { propertyTransactionId: true } },
      },
      take: 20000,
    }),
    prisma.outboundMessage.findMany({
      where: { ...solicitorScope, sentAt: { gte: periodStart } },
      select: { sentAt: true, transactionId: true, status: true, failedAt: true },
      take: 20000,
    }),
    prisma.outboundEmailQueue.count({ where: { ...queueScope, sentAt: null, errorAt: null } }),
    // previous equal period sent total (digest-aware, queue + solicitor)
    Promise.all([
      prisma.outboundEmailQueue.count({ where: { ...queueScope, emailType: { not: "MILESTONE_CONFIRMATION" }, sentAt: { gte: prevStart, lt: periodStart } } }),
      prisma.outboundEmailQueue.groupBy({ by: ["recipientContactId", "sentAt"], where: { ...queueScope, emailType: "MILESTONE_CONFIRMATION", sentAt: { gte: prevStart, lt: periodStart } } }),
      prisma.outboundMessage.count({ where: { ...solicitorScope, sentAt: { gte: prevStart, lt: periodStart } } }),
    ]).then(([a, b, c]) => a + b.length + c),
    // Banner — active files we're watching
    prisma.propertyTransaction.count({ where: { id: { in: txIds }, status: "active" } }),
    // Banner — earliest still-pending queued send (the "next in …" countdown)
    prisma.outboundEmailQueue.findFirst({
      where: { ...queueScope, sentAt: null, errorAt: null },
      orderBy: { scheduledFor: "asc" },
      select: { scheduledFor: true },
    }),
    // Banner — queued sends (any type) still due to go out by end of today.
    prisma.outboundEmailQueue.count({
      // Genuinely-today only (>= start of today): real queued sends due to go
      // out today. Previously had no lower bound, so an overdue backlog counted
      // as "today" too — misleading. 2026-10-26.
      where: { ...queueScope, sentAt: null, errorAt: null, scheduledFor: { gte: startOfToday, lt: endOfToday } },
    }),
    // Banner — solicitor sends that went today (queue sends-today are derived
    // from the period rows below, digest-collapsed, so bundles count once).
    prisma.outboundMessage.count({ where: { ...solicitorScope, sentAt: { gte: startOfToday } } }),
  ]);

  // Aggregate the sent rows in memory.
  const days = buildEmptyDays(periodStart, now);
  const dayByKey = new Map(days.map((d) => [d.key, d]));
  const files = new Set<string>();
  let chasesSent = 0;
  let notificationsSent = 0;
  let failures = 0;

  // Milestone confirmations delivered as one digest count once. Track seen
  // (recipientContactId, sentAt) groups so a bundle is a single email.
  const seenDigest = new Set<string>();
  let queueEmails = 0;
  let sentTodayQueue = 0;
  for (const r of queueSent) {
    if (r.recipientContact?.propertyTransactionId) files.add(r.recipientContact.propertyTransactionId);
    if (r.emailType === "MILESTONE_CONFIRMATION" && r.recipientContactId && r.sentAt) {
      const key = `${r.recipientContactId}|${r.sentAt.getTime()}`;
      if (seenDigest.has(key)) continue; // already counted this digest
      seenDigest.add(key);
    }
    queueEmails++;
    if (r.sentAt && r.sentAt >= startOfToday) sentTodayQueue++;
    const isChase = r.emailType === "CLIENT_CHASE";
    if (isChase) chasesSent++; else notificationsSent++;
    if (r.bouncedAt || r.blockedAt) failures++;
    if (r.sentAt) {
      const bucket = dayByKey.get(toUKDateStr(r.sentAt));
      if (bucket) { if (isChase) bucket.chase++; else bucket.notification++; }
    }
  }
  for (const m of solSent) {
    chasesSent++; // solicitor sends are chases
    if (m.transactionId) files.add(m.transactionId);
    if (m.status === "failed" || m.status === "bounced" || m.failedAt) failures++;
    if (m.sentAt) {
      const bucket = dayByKey.get(toUKDateStr(m.sentAt));
      if (bucket) bucket.chase++;
    }
  }

  const emailsSent = queueEmails + solSent.length;
  const deliveryRatePct = emailsSent > 0
    ? Math.round(((emailsSent - failures) / emailsSent) * 1000) / 10
    : null;

  const metrics: AutomationMetrics = {
    emailsSent,
    emailsSentDeltaPct: pctDelta(emailsSent, emailsSentPrev),
    deliveryRatePct,
    queuedNow,
    filesContacted: files.size,
    chasesSent,
    notificationsSent,
    capped: queueSent.length === 20000 || solSent.length === 20000,
  };

  const banner: AutomationBanner = {
    activeFiles,
    automationPaused: chaseGloballyPaused(),
    nextSendAt: nextSend?.scheduledFor ?? null,
    sentToday: sentTodayQueue + sentTodaySol,
    stillToGoToday,
  };

  return { periodDays: input.periodDays, metrics, perDay: days, banner };
}

function buildEmptyDays(from: Date, to: Date): DayBucket[] {
  const out: DayBucket[] = [];
  // Walk London-day keys from `from` to `to` inclusive.
  const cursor = new Date(from.getTime());
  const seen = new Set<string>();
  while (cursor.getTime() <= to.getTime() + DAY) {
    const key = toUKDateStr(cursor);
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ key, label: dayLabelFmt.format(cursor), chase: 0, notification: 0 });
    }
    cursor.setTime(cursor.getTime() + DAY);
  }
  // Guard against the trailing +DAY producing a future day beyond `to`.
  const todayKey = toUKDateStr(to);
  const idx = out.findIndex((d) => d.key === todayKey);
  return idx >= 0 ? out.slice(0, idx + 1) : out;
}

function pctDelta(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

// ── Needs attention ─────────────────────────────────────────────────────────

// "missing" is a setup gap, not a delivery failure: a client contact on an
// active file has no email address at all, so the chase engine has never queued
// anything for them (it requires email + portalToken). Bounce/block/fail
// detection can't see it — nothing was ever sent to fail. Surfaced here so the
// silent gap becomes visible and fixable.
export type IssueStatus = "bounced" | "blocked" | "deferred" | "errored" | "failed" | "missing";
export type IssueAction = "update_contact" | "review";

export type NeedsAttentionItem = {
  emailId: string;
  source: "queue" | "message";
  status: IssueStatus;
  transactionId: string;
  transactionAddress: string;
  recipientName: string;
  recipientEmail: string;
  recipientRole: string;
  recipientImage: string | null; // contact photo, for the per-side avatar
  reason: string | null;
  deferredCount: number;
  action: IssueAction; // safe, link-only actions (no send/retry here)
  count: number;       // occurrences deduped into this item (e.g. a bad address hit N times)
};

export type NeedsAttention = {
  total: number;
  affectedFiles: number;
  byStatus: Record<IssueStatus, number>;
  items: NeedsAttentionItem[]; // highest-priority first, FULL list (panels cap their own display)
  // True when any source query hit its row cap — the total is a floor, shown
  // with a "+" rather than silently under-counting (upgrade phase 5).
  truncated: boolean;
};

// The compact panel caps its own display (NeedsAttentionPanel keeps a local
// copy of the cap — a runtime import from this server-only module would break
// the client bundle). The service returns the FULL list.

const EMPTY_BY_STATUS = (): Record<IssueStatus, number> =>
  ({ bounced: 0, blocked: 0, missing: 0, failed: 0, errored: 0, deferred: 0 });

export async function getNeedsAttention(input: OverviewInput): Promise<NeedsAttention> {
  const { txIds, txAddressById, queueScope, solicitorScope } = await resolveEmailScope(input);
  const empty: NeedsAttention = {
    total: 0, affectedFiles: 0,
    byStatus: EMPTY_BY_STATUS(),
    items: [],
    truncated: false,
  };
  if (txIds.length === 0) return empty;

  const now = new Date();
  const from = new Date(now.getTime() - input.periodDays * DAY);

  const [queueProblems, solProblems, coverageTxs] = await Promise.all([
    prisma.outboundEmailQueue.findMany({
      // Only ACTIVE files: a historical bounce/block/error on a file that has
      // since completed or been withdrawn must not surface as a live "needs
      // attention" item (critique #295B — a completed sale read "we can't reach
      // the buyer"). Mirrors the missingContacts query below, which already
      // scopes to active files.
      where: { ...queueScope, AND: [{ recipientContact: { transaction: { status: "active" } } }], OR: queueProblemOr(from, now) },
      select: {
        id: true, bouncedAt: true, bouncedReason: true, blockedAt: true, blockedReason: true,
        errorAt: true, errorMessage: true, deferredAt: true, deferredCount: true, deliveredAt: true,
        recipientEmail: true,
        recipientContact: { select: { name: true, roleType: true, propertyTransactionId: true, image: true, email: true } },
      },
      orderBy: [{ bouncedAt: "desc" }, { blockedAt: "desc" }, { errorAt: "desc" }],
      take: 200,
    }),
    prisma.outboundMessage.findMany({
      // Same active-file scope as above — don't flag a solicitor send failure on
      // a completed/withdrawn file (critique #295B).
      where: { ...solicitorProblemWhere(solicitorScope, from, now), transaction: { status: "active" } },
      select: { id: true, transactionId: true, recipientName: true, recipientEmail: true, failedAt: true, failureReason: true, status: true },
      orderBy: { failedAt: "desc" },
      take: 200,
    }),
    // Missing-email gap: active files whose client contacts we read per-SIDE
    // (seller / buyer) to find a side the chase engine can't reach at all. Not
    // time-bounded (a setup gap doesn't age out like a delivery event does).
    // We pull every vendor/purchaser contact — not just the email-less ones —
    // because a side is only a gap when NO contact on it has an address (a
    // couple with one email between them is reachable, critique below).
    prisma.propertyTransaction.findMany({
      where: { id: { in: txIds }, status: "active" },
      select: {
        id: true,
        activeBuyerRoundId: true,
        contacts: {
          where: { roleType: { in: ["vendor", "purchaser"] } },
          select: { id: true, name: true, roleType: true, email: true, buyerRoundId: true, image: true },
        },
      },
    }),
  ]);

  const files = new Set<string>();
  // Dedupe by (status, recipientEmail): a single bad address that bounced N
  // times is ONE thing to fix, shown with count = N, not N separate rows.
  const byKey = new Map<string, NeedsAttentionItem>();

  // Priority: bounced > blocked > missing > failed > errored > deferred.
  const rank: Record<IssueStatus, number> = { bounced: 0, blocked: 1, missing: 2, failed: 3, errored: 4, deferred: 5 };

  for (const r of queueProblems) {
    let status: IssueStatus;
    let reason: string | null;
    if (r.bouncedAt) { status = "bounced"; reason = r.bouncedReason; }
    else if (r.blockedAt) { status = "blocked"; reason = r.blockedReason; }
    else if (r.errorAt) { status = "errored"; reason = r.errorMessage; }
    else { status = "deferred"; reason = "Repeatedly deferred by the recipient's mail server"; }
    // A bounce/block to an address the agent has SINCE corrected is already
    // resolved: the contact now holds a different, deliverable email (the same
    // edit cleared the live bounce flag and resumed chasing). Suppress it so the
    // warning clears the moment the address is fixed, instead of lingering until
    // the historical send ages out of the window (Annalise, 2026-11-06). A fresh
    // bounce to the NEW address keeps recipientEmail == current, so a genuinely
    // still-failing address is untouched.
    if (status === "bounced" || status === "blocked") {
      const current = r.recipientContact?.email?.trim().toLowerCase() ?? "";
      const bounced = (r.recipientEmail ?? "").trim().toLowerCase();
      if (current && bounced && current !== bounced) continue;
    }
    const txId = r.recipientContact?.propertyTransactionId ?? "";
    if (txId) files.add(txId);
    const key = `${status}|${r.recipientEmail}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.count++;
      if (r.deferredCount > existing.deferredCount) existing.deferredCount = r.deferredCount;
      continue;
    }
    byKey.set(key, {
      emailId: r.id,
      source: "queue",
      status,
      transactionId: txId,
      transactionAddress: txAddressById.get(txId) ?? "(unknown file)",
      recipientName: r.recipientContact?.name ?? "(unknown)",
      recipientEmail: r.recipientEmail,
      recipientRole: r.recipientContact?.roleType ?? "",
      recipientImage: r.recipientContact?.image ?? null,
      reason,
      deferredCount: r.deferredCount,
      // A bad address is fixable by updating the contact; deferrals/errors are
      // for a human to review (no safe auto-action).
      action: status === "bounced" || status === "blocked" ? "update_contact" : "review",
      count: 1,
    });
  }

  for (const m of solProblems) {
    const txId = m.transactionId ?? "";
    if (txId) files.add(txId);
    byKey.set(`failed-msg|${m.id}`, {
      emailId: m.id,
      source: "message",
      status: "failed",
      transactionId: txId,
      transactionAddress: txAddressById.get(txId) ?? "(unknown file)",
      recipientName: m.recipientName ?? "(solicitor)",
      recipientEmail: m.recipientEmail ?? "",
      recipientRole: "solicitor",
      recipientImage: null,
      reason: m.failureReason,
      deferredCount: 0,
      action: "review",
      count: 1,
    });
  }

  // One item per unreachable SIDE (not per email-less contact), naming the
  // people on it so the card reads "Missing David and Jennifer Robinson's
  // email" and the avatar matches. A side is a gap only when none of its
  // active-round contacts has an address.
  for (const tx of coverageTxs) {
    for (const side of sidesWithNoEmail(tx.contacts, tx.activeBuyerRoundId)) {
      const onSide = tx.contacts.filter((c) => c.roleType === side && isActiveRoundContact(c, tx.activeBuyerRoundId));
      files.add(tx.id);
      const named = joinNames(onSide.map((c) => c.name));
      const rep = onSide.find((c) => c.image) ?? onSide[0];
      byKey.set(`missing|${tx.id}|${side}`, {
        emailId: rep?.id ?? `${tx.id}:${side}`,
        source: "queue",
        status: "missing",
        transactionId: tx.id,
        transactionAddress: txAddressById.get(tx.id) ?? "(unknown file)",
        recipientName: named || (side === "vendor" ? "the seller" : "the buyer"),
        recipientEmail: "",
        recipientRole: side,
        recipientImage: rep?.image ?? null,
        reason: "No email address on file",
        deferredCount: 0,
        action: "update_contact",
        count: 1,
      });
    }
  }

  const items = [...byKey.values()].sort((a, b) => rank[a.status] - rank[b.status]);
  const byStatus: Record<IssueStatus, number> = EMPTY_BY_STATUS();
  for (const it of items) byStatus[it.status]++;

  return {
    total: items.length,
    affectedFiles: files.size,
    byStatus,
    items,
    truncated: queueProblems.length === 200 || solProblems.length === 200,
  };
}
