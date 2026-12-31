// Platform-wide automated emails listing service.
//
// Powers /agent/automated-emails — flattens automated email records across
// every transaction in the caller's scope into a single feed, with KPI
// counts and four tab views: pending now, sent last 30 days, errored,
// upcoming (predicted next 14 days).
//
// Two sources, unified here (2026-08-11, PR 1):
//   1. OutboundEmailQueue — client chases (CLIENT_CHASE) plus milestone /
//      exchange / completion / celebration mail. One row is both "queued"
//      and "sent" (distinguished by sentAt); delivery truth lives in the
//      deliveredAt / deferredAt / bouncedAt / blockedAt / errorAt columns
//      written back by the SendGrid webhook.
//   2. OutboundMessage — SOLICITOR chases. These send directly (they never
//      pass through the queue) and are logged here with purpose="chase",
//      isAutomated=true, createdByRole="director" (the solicitor-chase mirror
//      writes exactly that). Two other automated chase shapes live in this
//      table and must be excluded: the queue drain's CLIENT-chase mirrors
//      (createdByRole="system") and historical/imported chase rows
//      (createdByRole=null, no subject). Verified against prod 2026-08-11:
//      464 system mirrors, 1291 null historical, 0 director rows today — the
//      seam is real and will populate as solicitor chase runs.
//      Known limitation: the mirror only writes when the file has an assigned
//      agent (agentId), so agent-less solicitor sends aren't captured here.
//      That's a pre-existing gap in the send pipeline (off-limits for PR 1).
//
// Scope handling (single resolver — buildTxWhere → txIds feeds BOTH sources):
//   - admin / superadmin → see all transactions platform-wide
//   - sales_progressor   → only their assigned files
//   - negotiator         → only files where they're the agentUser (self-managed)
//   - director           → all agency self-managed files by default, narrow to
//                          own files via mineOnly (segment-pill toggle in UI)
//
// ChainNotificationQueue (LOST_BUYER / ASKED_TO_WAIT / …) has a different
// mechanic and stays on its own surface — not part of this feed.

import { prisma } from "@/lib/prisma";
import type { Prisma, ContactRole } from "@prisma/client";
import { londonDayBounds } from "@/lib/utils";
import { getAutomatedEmailsForTransaction } from "@/lib/services/automated-emails-preview";
import { queueProblemOr, solicitorProblemWhere } from "@/lib/services/automated-emails-overview";
import { mapLimit } from "@/lib/services/automated-emails-upcoming";
import { resolveEmailScope, type EmailScopeInput, type ResolvedEmailScope } from "@/lib/services/automated-emails-scope";
import { signPhotosByTx } from "@/lib/services/property-photos";

export type EmailListTab = "pending" | "sent" | "errored" | "upcoming";

// Fine-grained delivery state, derived from the timestamp columns (queue) or
// the status enum + timestamps (message). Distinct from the tab bucket in
// `status` — a "sent"-tab row can be delivered, deferred, bounced, etc.
export type EmailDeliveryStatus =
  | "pending"
  | "sent"
  | "delivered"
  | "deferred"
  | "bounced"
  | "blocked"
  | "errored"
  | "failed";

// Server-side search + filters. Applied to BOTH sources and to the tab counts,
// always ANDed on top of the caller's scope so they can only ever narrow what
// the viewer is already allowed to see — never widen it.
export type EmailFilters = {
  search?: string;                           // address / recipient / email / subject
  categories?: ("chase" | "notification")[]; // email type — OR within the group
  recipientRoles?: string[];                 // vendor / purchaser / solicitor / ... — OR within
  deliveryStatuses?: EmailDeliveryStatus[];  // delivered / bounced / ... — OR within
  fromDate?: Date;                           // records created on or after
};

export type EmailListInput = EmailScopeInput & EmailFilters & {
  tab: EmailListTab;
  limit?: number;   // page size; "load more" grows this via the URL. Default 200.
  // Window for the Problems ("errored") tab — the SAME period the overview's
  // problem predicate uses, so the tab, the banner and the needs-attention
  // panel can never disagree on what counts as a problem. Default 30.
  periodDays?: number;
};

export type EmailRow = {
  id: string;
  source: "queue" | "message";  // which table it came from (drives detail routing)
  emailType: string;
  category: "chase" | "notification";
  transactionId: string;
  transactionAddress: string;
  photoUrl?: string | null;    // signed property photo (null → house fallback)
  recipientName: string;
  recipientRole: string;       // "vendor" | "purchaser" | "solicitor" etc
  subject: string;
  status: "pending" | "sent" | "errored" | "upcoming";  // tab bucket
  deliveryStatus: EmailDeliveryStatus;                  // fine-grained state
  scheduledFor: Date | null;
  sentAt: Date | null;
  errorAt: Date | null;
  errorMessage: string | null;
  chaseNumber?: number;        // upcoming only — "chase X of 2"
  chaseMax?: number;
  bundleCount?: number;        // milestone digests: N updates delivered as 1 email
  // Predicted rows only (upgrade phase 2): the identity previewChaseEmailAction
  // needs to compose the real email this prediction will send — powers the
  // true-to-send preview and the move-the-chase control in the drawer.
  predictedTarget?:
    | { kind: "client"; contactId: string; milestoneCode: string }
    | { kind: "solicitor"; side: "vendor" | "purchaser"; milestoneCode: string };
};

export type EmailListResponse = {
  rows: EmailRow[];
  counts: {
    pending: number;
    sentLast7d: number;   // KPI strip — "what happened lately"
    sentLast30d: number;  // Sent-tab label — matches the tab's 30-day window
    errored: number;
  };
  // True when the current tab has more rows than the page returned. The row
  // UI ("load more") lands in PR 3; the service returns the signal now.
  hasMore: boolean;
};

// One page of the feed. Pre-launch volumes are small; PR 3 introduces proper
// cursor pagination + a "load more" control that consumes `hasMore`.
const PAGE_SIZE = 200;

function categoriseEmailType(emailType: string): "chase" | "notification" {
  return emailType === "CLIENT_CHASE" || emailType === "SOLICITOR_CHASE" ? "chase" : "notification";
}

// ── Queue rows (OutboundEmailQueue) ─────────────────────────────────────────

type QueueRowWithContact = {
  id: string;
  emailType: string;
  recipientContactId: string | null;
  scheduledFor: Date;
  sentAt: Date | null;
  errorAt: Date | null;
  errorMessage: string | null;
  deliveredAt: Date | null;
  deferredAt: Date | null;
  bouncedAt: Date | null;
  blockedAt: Date | null;
  payload: Prisma.JsonValue;
  recipientContact: {
    name: string;
    roleType: string;
    propertyTransactionId: string;
  } | null;
};

// Derive the fine-grained delivery state from the queue's timestamp columns.
// Order matters: terminal problems (error/bounce/block) win over softer
// signals (deferred), and any of those win over a plain "delivered"/"sent".
function deriveQueueDeliveryStatus(r: QueueRowWithContact): EmailDeliveryStatus {
  if (r.errorAt) return "errored";
  if (!r.sentAt) return "pending";
  if (r.bouncedAt) return "bounced";
  if (r.blockedAt) return "blocked";
  if (r.deferredAt && !r.deliveredAt) return "deferred";
  if (r.deliveredAt) return "delivered";
  return "sent";
}

function mapQueueRow(
  r: QueueRowWithContact,
  status: "pending" | "sent" | "errored",
  txAddressById: Map<string, string>,
  bundleCount = 1,
): EmailRow {
  const payload = (r.payload ?? {}) as { subject?: string };
  const txId = r.recipientContact?.propertyTransactionId ?? "";
  return {
    id: r.id,
    source: "queue",
    emailType: r.emailType,
    category: categoriseEmailType(r.emailType),
    transactionId: txId,
    transactionAddress: txAddressById.get(txId) ?? "(unknown file)",
    recipientName: r.recipientContact?.name ?? "(unknown)",
    recipientRole: r.recipientContact?.roleType ?? "",
    subject: payload.subject ?? "(no subject)",
    status,
    deliveryStatus: deriveQueueDeliveryStatus(r),
    scheduledFor: r.scheduledFor,
    sentAt: r.sentAt,
    errorAt: r.errorAt,
    errorMessage: r.errorMessage,
    ...(bundleCount > 1 ? { bundleCount } : {}),
  };
}

// Milestone confirmations sent as one digest share (recipientContactId,
// timestamp) — the drain stamps them together. Collapse each such group into a
// single feed row carrying bundleCount, so the feed reflects the ONE email the
// client actually received rather than N pre-digest rows. Non-milestone rows
// pass through untouched.
function mapQueueRowsCollapsed(
  rows: QueueRowWithContact[],
  status: "pending" | "sent" | "errored",
  ts: (r: QueueRowWithContact) => Date | null,
  txAddressById: Map<string, string>,
): EmailRow[] {
  const out: EmailRow[] = [];
  const groupIdx = new Map<string, number>();
  for (const r of rows) {
    const stamp = ts(r);
    if (r.emailType === "MILESTONE_CONFIRMATION" && r.recipientContactId && stamp) {
      const key = `${r.recipientContactId}|${stamp.getTime()}`;
      const at = groupIdx.get(key);
      if (at !== undefined) {
        const row = out[at];
        row.bundleCount = (row.bundleCount ?? 1) + 1;
        continue;
      }
      groupIdx.set(key, out.length);
    }
    out.push(mapQueueRow(r, status, txAddressById));
  }
  return out;
}

const queueRowSelect = {
  id: true,
  emailType: true,
  recipientContactId: true,
  scheduledFor: true,
  sentAt: true,
  errorAt: true,
  errorMessage: true,
  deliveredAt: true,
  deferredAt: true,
  bouncedAt: true,
  blockedAt: true,
  payload: true,
  recipientContact: { select: { name: true, roleType: true, propertyTransactionId: true } },
} satisfies Prisma.OutboundEmailQueueSelect;

// ── Solicitor rows (OutboundMessage) ────────────────────────────────────────

type MessageRow = {
  id: string;
  transactionId: string | null;
  subject: string | null;
  recipientName: string | null;
  status: string;
  sentAt: Date | null;
  scheduledFor: Date | null;
  deliveredAt: Date | null;
  failedAt: Date | null;
  failureReason: string | null;
};

const messageRowSelect = {
  id: true,
  transactionId: true,
  subject: true,
  recipientName: true,
  status: true,
  sentAt: true,
  scheduledFor: true,
  deliveredAt: true,
  failedAt: true,
  failureReason: true,
} satisfies Prisma.OutboundMessageSelect;

function deriveMessageDeliveryStatus(m: MessageRow): EmailDeliveryStatus {
  if (m.status === "failed" || m.failedAt) return "failed";
  if (m.status === "bounced") return "bounced";
  if (m.status === "delivered" || m.status === "opened" || m.status === "clicked" || m.deliveredAt) return "delivered";
  return "sent";
}

function mapMessageRow(
  m: MessageRow,
  status: "sent" | "errored",
  txAddressById: Map<string, string>,
): EmailRow {
  const txId = m.transactionId ?? "";
  return {
    id: m.id,
    source: "message",
    emailType: "SOLICITOR_CHASE",
    category: "chase",
    transactionId: txId,
    transactionAddress: txAddressById.get(txId) ?? "(unknown file)",
    recipientName: m.recipientName ?? "(solicitor)",
    recipientRole: "solicitor",
    subject: m.subject ?? "(no subject)",
    status,
    deliveryStatus: deriveMessageDeliveryStatus(m),
    scheduledFor: m.scheduledFor,
    sentAt: m.sentAt,
    errorAt: m.failedAt,
    errorMessage: m.failureReason,
  };
}

// ── Filter translation ──────────────────────────────────────────────────────

const contains = (s: string): Prisma.StringFilter => ({ contains: s, mode: "insensitive" });

// Map a fine-grained delivery status to a queue timestamp predicate.
function queueStatusWhere(status: EmailDeliveryStatus): Prisma.OutboundEmailQueueWhereInput {
  switch (status) {
    case "pending":   return { sentAt: null, errorAt: null };
    case "delivered": return { deliveredAt: { not: null } };
    case "deferred":  return { deferredAt: { not: null }, deliveredAt: null };
    case "bounced":   return { bouncedAt: { not: null } };
    case "blocked":   return { blockedAt: { not: null } };
    case "errored":
    case "failed":    return { errorAt: { not: null } };
    case "sent":      return { sentAt: { not: null }, deliveredAt: null, deferredAt: null, bouncedAt: null, blockedAt: null, errorAt: null };
  }
}

// Map a delivery status to a solicitor (OutboundMessage) predicate, or null
// when the status can't apply to a solicitor send (so the source is excluded).
function messageStatusWhere(status: EmailDeliveryStatus): Prisma.OutboundMessageWhereInput | null {
  switch (status) {
    case "delivered": return { OR: [{ status: { in: ["delivered", "opened", "clicked"] } }, { deliveredAt: { not: null } }] };
    case "bounced":   return { status: "bounced" };
    case "errored":
    case "failed":    return { OR: [{ status: "failed" }, { failedAt: { not: null } }] };
    case "sent":      return { status: "sent" };
    case "pending":
    case "deferred":
    case "blocked":   return null; // solicitor sends have no such state
  }
}

// AND-able filter clause for the queue. Excludes nothing on its own.
function buildQueueFilter(f: EmailFilters): Prisma.OutboundEmailQueueWhereInput {
  const and: Prisma.OutboundEmailQueueWhereInput[] = [];
  if (f.search) {
    const s = f.search.trim();
    and.push({
      OR: [
        { recipientEmail: contains(s) },
        { recipientContact: { name: contains(s) } },
        { recipientContact: { transaction: { propertyAddress: contains(s) } } },
        { payload: { path: ["subject"], string_contains: s } },
      ],
    });
  }
  if (f.categories?.length) {
    // OR within the Type group: Chase ⇒ CLIENT_CHASE, Notification ⇒ everything else.
    const cats: Prisma.OutboundEmailQueueWhereInput[] = [];
    if (f.categories.includes("chase")) cats.push({ emailType: "CLIENT_CHASE" });
    if (f.categories.includes("notification")) cats.push({ emailType: { not: "CLIENT_CHASE" } });
    if (cats.length) and.push(cats.length === 1 ? cats[0]! : { OR: cats });
  }
  if (f.recipientRoles?.length) and.push({ recipientContact: { roleType: { in: f.recipientRoles as ContactRole[] } } });
  if (f.deliveryStatuses?.length) {
    const sts = f.deliveryStatuses.map(queueStatusWhere);
    and.push(sts.length === 1 ? sts[0]! : { OR: sts });
  }
  if (f.fromDate) and.push({ createdAt: { gte: f.fromDate } });
  return and.length ? { AND: and } : {};
}

// AND-able filter clause for solicitor sends, or null to exclude the source
// entirely (e.g. filtering to notifications, or a non-solicitor recipient role).
function buildSolicitorFilter(f: EmailFilters): Prisma.OutboundMessageWhereInput | null {
  // Solicitor sends are always a chase, to a solicitor. Exclude the source when
  // the Type filter excludes chases, or the recipient filter excludes solicitors.
  if (f.categories?.length && !f.categories.includes("chase")) return null;
  if (f.recipientRoles?.length && !f.recipientRoles.includes("solicitor")) return null;
  const and: Prisma.OutboundMessageWhereInput[] = [];
  if (f.search) {
    const s = f.search.trim();
    and.push({
      OR: [
        { recipientEmail: contains(s) },
        { recipientName: contains(s) },
        { subject: contains(s) },
        { transaction: { propertyAddress: contains(s) } },
      ],
    });
  }
  if (f.deliveryStatuses?.length) {
    // OR the representable statuses; if none of the selected apply to a
    // solicitor send, the source drops out entirely.
    const ws = f.deliveryStatuses.map(messageStatusWhere).filter((w): w is Prisma.OutboundMessageWhereInput => w !== null);
    if (!ws.length) return null;
    and.push(ws.length === 1 ? ws[0]! : { OR: ws });
  }
  if (f.fromDate) and.push({ createdAt: { gte: f.fromDate } });
  return and.length ? { AND: and } : {};
}

export async function listAutomatedEmails(input: EmailListInput): Promise<EmailListResponse> {
  const visible = await resolveEmailScope(input);
  const result = await scopedAutoEmails(prisma, visible, input);
  if (!visible.txIds.length) return result;
  const photoByTx = await signPhotosByTx([...new Set(result.rows.map(r => r.transactionId))]);
  return { ...result, rows: result.rows.map(r => ({ ...r, photoUrl: photoByTx.get(r.transactionId) ?? null })) };
}

// Share the screen's history, digest counts, problem windows and filters.
// Use only the caller's scoped database and files. Photo signing is UI-only.
export async function scopedAutoEmails(db: Prisma.TransactionClient, visible: ResolvedEmailScope,
  input: EmailFilters & Pick<EmailListInput, "tab" | "periodDays" | "limit">): Promise<EmailListResponse> {
  const { txIds, txAddressById, queueScope, solicitorScope } = visible;

  const pageSize = Math.min(Math.max(input.limit ?? PAGE_SIZE, PAGE_SIZE), 2000);

  // Search + filters, ANDed on top of scope (narrow-only). sFilter === null
  // means the current filters exclude solicitor sends entirely.
  const qFilter = buildQueueFilter(input);
  const sFilter = buildSolicitorFilter(input);
  const qWhere = (pred: Prisma.OutboundEmailQueueWhereInput): Prisma.OutboundEmailQueueWhereInput =>
    ({ AND: [queueScope, qFilter, pred] });
  const sWhere = (pred: Prisma.OutboundMessageWhereInput): Prisma.OutboundMessageWhereInput | null =>
    (sFilter === null ? null : { AND: [solicitorScope, sFilter, pred] });

  // Empty-scope short-circuit. Avoids the count fan-out with `in: []`.
  if (txIds.length === 0) {
    return { rows: [], counts: { pending: 0, sentLast7d: 0, sentLast30d: 0, errored: 0 }, hasMore: false };
  }

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);
  // Problems window — matches the overview/needs-attention period exactly, so
  // "a problem" is one definition over one window everywhere (truth pass,
  // founder 2026-10-21; previously this tab was all-time + errorAt-only, which
  // produced a 355 next to the overview's 25).
  const problemsFrom = new Date(now.getTime() - (input.periodDays ?? 30) * 86400000);

  // One problem predicate, shared with the overview (bounced / blocked /
  // genuinely errored / repeatedly deferred; solicitor failed / bounced).
  const solProblemPred = solicitorProblemWhere({}, problemsFrom, now);
  const queueProblemPred: Prisma.OutboundEmailQueueWhereInput = { OR: queueProblemOr(problemsFrom, now) };

  const solSent7dWhere = sWhere({ sentAt: { gte: sevenDaysAgo } });
  const solSent30dWhere = sWhere({ sentAt: { gte: thirtyDaysAgo } });
  const solErroredWhere = sWhere(solProblemPred);

  // Sent-email count that treats a milestone digest (N confirmations delivered
  // to one recipient in one send) as ONE email, matching what the client got.
  const sentEmailCount = async (since: Date): Promise<number> => {
    const [nonMilestone, digests] = await Promise.all([
      db.outboundEmailQueue.count({ where: qWhere({ emailType: { not: "MILESTONE_CONFIRMATION" }, sentAt: { gte: since } }) }),
      db.outboundEmailQueue.groupBy({
        by: ["recipientContactId", "sentAt"],
        where: { AND: [queueScope, qFilter, { emailType: "MILESTONE_CONFIRMATION", sentAt: { gte: since } }] },
      }),
    ]);
    return nonMilestone + digests.length;
  };

  // KPI + tab-label counts across BOTH sources, in parallel. Pending is
  // queue-only (solicitor chases send synchronously). A null solicitor where
  // means the active filters exclude solicitor sends → that count is 0.
  const [qPending, qSent7d, qSent30d, qErrored, sSent7d, sSent30d, sErrored] = await Promise.all([
    db.outboundEmailQueue.count({ where: qWhere({ sentAt: null, errorAt: null }) }),
    sentEmailCount(sevenDaysAgo),
    sentEmailCount(thirtyDaysAgo),
    db.outboundEmailQueue.count({ where: qWhere(queueProblemPred) }),
    solSent7dWhere ? db.outboundMessage.count({ where: solSent7dWhere }) : 0,
    solSent30dWhere ? db.outboundMessage.count({ where: solSent30dWhere }) : 0,
    solErroredWhere ? db.outboundMessage.count({ where: solErroredWhere }) : 0,
  ]);
  const counts = {
    pending: qPending,
    sentLast7d: qSent7d + sSent7d,
    sentLast30d: qSent30d + sSent30d,
    errored: qErrored + sErrored,
  };

  // Tab-specific row fetch (filters ANDed via qWhere/sWhere). Queue rows are
  // digest-collapsed so milestone bundles show as one row.
  let rows: EmailRow[] = [];
  let hasMore = false;

  if (input.tab === "pending") {
    const queueRows = await db.outboundEmailQueue.findMany({
      where: qWhere({ sentAt: null, errorAt: null }),
      select: queueRowSelect,
      orderBy: { scheduledFor: "asc" },
      take: pageSize + 1,
    });
    const collapsed = mapQueueRowsCollapsed(queueRows, "pending", (r) => r.scheduledFor, txAddressById);
    hasMore = collapsed.length > pageSize;
    rows = collapsed.slice(0, pageSize);
  } else if (input.tab === "sent") {
    const sentSol = sWhere({ sentAt: { gte: thirtyDaysAgo } });
    const [queueRows, messageRows] = await Promise.all([
      db.outboundEmailQueue.findMany({
        where: qWhere({ sentAt: { gte: thirtyDaysAgo } }),
        select: queueRowSelect, orderBy: { sentAt: "desc" }, take: pageSize + 1,
      }),
      sentSol ? db.outboundMessage.findMany({ where: sentSol, select: messageRowSelect, orderBy: { sentAt: "desc" }, take: pageSize + 1 }) : [],
    ]);
    const merged = [
      ...mapQueueRowsCollapsed(queueRows, "sent", (r) => r.sentAt, txAddressById),
      ...messageRows.map((m) => mapMessageRow(m, "sent", txAddressById)),
    ].sort((a, b) => (b.sentAt?.getTime() ?? 0) - (a.sentAt?.getTime() ?? 0));
    hasMore = merged.length > pageSize;
    rows = merged.slice(0, pageSize);
  } else if (input.tab === "errored") {
    // Problems tab = the same windowed problem predicate as the overview, so a
    // bounced/blocked/deferred send appears here too, not just hard errors.
    const [queueRows, messageRows] = await Promise.all([
      db.outboundEmailQueue.findMany({
        where: qWhere(queueProblemPred),
        select: queueRowSelect,
        orderBy: [{ bouncedAt: "desc" }, { blockedAt: "desc" }, { errorAt: "desc" }, { deferredAt: "desc" }],
        take: pageSize + 1,
      }),
      solErroredWhere ? db.outboundMessage.findMany({ where: solErroredWhere, select: messageRowSelect, orderBy: { sentAt: "desc" }, take: pageSize + 1 }) : [],
    ]);
    const problemAt = (r: EmailRow) => (r.errorAt ?? r.sentAt)?.getTime() ?? 0;
    const merged = [
      ...mapQueueRowsCollapsed(queueRows, "errored", (r) => r.errorAt ?? r.bouncedAt ?? r.blockedAt ?? r.deferredAt ?? r.sentAt, txAddressById),
      ...messageRows.map((m) => mapMessageRow(m, "errored", txAddressById)),
    ].sort((a, b) => problemAt(b) - problemAt(a));
    hasMore = merged.length > pageSize;
    rows = merged.slice(0, pageSize);
  } else {
    if (db !== prisma) throw new Error("Forecasts require the TSP screen.");
    rows = await buildUpcomingRows(txIds, txAddressById, input);
  }

  return { rows, counts, hasMore };
}

// ── Sending today ────────────────────────────────────────────────────────────
//
// A short, action-focused list of queued sends due to go out by end of today
// (including any overdue-but-not-yet-drained), so an agent can intercept an
// imminent send at a glance. Distinct from the Pending tab (all queued, any
// date) the way Needs-attention is distinct from the Issues tab. Queue-only —
// solicitor chases send synchronously and never sit in a queue to intercept.

export type SendingTodayRow = {
  id: string;
  transactionId: string;
  address: string;
  recipientName: string;
  recipientRole: string;
  subject: string;
  category: "chase" | "notification";
  scheduledFor: Date;
};

export async function getSendingToday(input: EmailScopeInput, limit = 8): Promise<SendingTodayRow[]> {
  const { txIds, txAddressById, queueScope } = await resolveEmailScope(input);
  if (txIds.length === 0) return [];

  // DST-correct London end-of-today (truth pass 2026-10-21 — the old UTC
  // approximation ran an hour out during BST).
  const { end: endOfToday } = londonDayBounds();

  const rows = await prisma.outboundEmailQueue.findMany({
    where: { ...queueScope, sentAt: null, errorAt: null, scheduledFor: { lt: endOfToday } },
    select: {
      id: true, emailType: true, scheduledFor: true, payload: true,
      recipientContact: { select: { name: true, roleType: true, propertyTransactionId: true } },
    },
    orderBy: { scheduledFor: "asc" },
    take: limit,
  });

  return rows.map((r) => {
    const payload = (r.payload ?? {}) as { subject?: string };
    const txId = r.recipientContact?.propertyTransactionId ?? "";
    return {
      id: r.id,
      transactionId: txId,
      address: txAddressById.get(txId) ?? "(unknown file)",
      recipientName: r.recipientContact?.name ?? "(unknown)",
      recipientRole: r.recipientContact?.roleType ?? "",
      subject: payload.subject ?? "(no subject)",
      category: categoriseEmailType(r.emailType),
      scheduledFor: r.scheduledFor,
    };
  });
}

// ── Sent today (Outbox) ──────────────────────────────────────────────────────
//
// Everything that actually went out today (queue + solicitor, digest-collapsed),
// oldest first — the top of the Outbox schedule. Distinct from getSendingToday,
// which is the REMAINING queue for today.
export async function getSentTodayRows(input: EmailScopeInput): Promise<EmailRow[]> {
  const { txIds, txAddressById, queueScope, solicitorScope } = await resolveEmailScope(input);
  if (txIds.length === 0) return [];
  const { start } = londonDayBounds();

  const [queueRows, messageRows] = await Promise.all([
    prisma.outboundEmailQueue.findMany({
      where: { ...queueScope, sentAt: { gte: start } },
      select: queueRowSelect, orderBy: { sentAt: "asc" }, take: 500,
    }),
    prisma.outboundMessage.findMany({
      where: { ...solicitorScope, sentAt: { gte: start } },
      select: messageRowSelect, orderBy: { sentAt: "asc" }, take: 500,
    }),
  ]);
  return [
    ...mapQueueRowsCollapsed(queueRows, "sent", (r) => r.sentAt, txAddressById),
    ...messageRows.map((m) => mapMessageRow(m, "sent", txAddressById)),
  ].sort((a, b) => (a.sentAt?.getTime() ?? 0) - (b.sentAt?.getTime() ?? 0));
}

// Upcoming = predictions (client chases only in this feed; solicitor prediction
// + "automation exhausted" live in the Upcoming forecast). Filters are applied
// in memory — predictions are synthetic, not DB rows.
async function buildUpcomingRows(
  txIds: string[],
  txAddressById: Map<string, string>,
  f: EmailFilters,
): Promise<EmailRow[]> {
  // Predictions are pending client chases to a vendor/purchaser; any filter that
  // excludes that shape short-circuits the whole synthetic set.
  if (f.categories?.length && !f.categories.includes("chase")) return [];
  if (f.deliveryStatuses?.length && !f.deliveryStatuses.includes("pending")) return [];
  if (f.recipientRoles?.length && !f.recipientRoles.some((r) => r === "vendor" || r === "purchaser")) return [];

  // Bounded fan-out (upgrade phase 5): same file cap + wave size as the
  // forecast, so a huge book can't stampede the database from the export path.
  const boundedTxIds = txIds.slice(0, 300);
  const previews = await mapLimit(boundedTxIds, 2, (id) =>
    getAutomatedEmailsForTransaction(id).catch(() => ({
      pending: [], sentToday: [], upcoming: [],
      pauseState: { globalDisabled: false, agencyDisabled: false, fileDisabled: false, activePauseReason: null as string | null, agencyName: null as string | null },
    })),
  );
  const search = f.search?.trim().toLowerCase();
  const rows = previews.flatMap((preview, idx) => {
    const txId = boundedTxIds[idx];
    const address = txAddressById.get(txId) ?? "(unknown file)";
    return preview.upcoming
      .filter((u) => !f.recipientRoles?.length || f.recipientRoles.includes(u.contactRole))
      .filter((u) => {
        if (!search) return true;
        return (
          address.toLowerCase().includes(search) ||
          u.contactName.toLowerCase().includes(search) ||
          u.milestoneLabel.toLowerCase().includes(search)
        );
      })
      .map((u): EmailRow => ({
        id: `upcoming-${txId}-${u.contactId}-${u.milestoneCode}`,
        source: "queue",
        emailType: "CLIENT_CHASE",
        category: "chase",
        transactionId: txId,
        transactionAddress: address,
        recipientName: u.contactName,
        recipientRole: u.contactRole,
        subject: `${u.milestoneLabel} chase`,
        status: "upcoming",
        deliveryStatus: "pending",
        scheduledFor: u.predictedFireDate,
        sentAt: null,
        errorAt: null,
        errorMessage: null,
        chaseNumber: u.chaseNumber,
        predictedTarget: { kind: "client", contactId: u.contactId, milestoneCode: u.milestoneCode },
      }));
  });
  rows.sort((a, b) => (a.scheduledFor?.getTime() ?? 0) - (b.scheduledFor?.getTime() ?? 0));
  return rows;
}
