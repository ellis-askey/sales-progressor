// Outreach mailbox ingestion foundations (Business OS Batch 2B).
//
// Pure, Graph-mockable building blocks for synchronising the dedicated
// cold-outreach mailbox (OutlookConnection.purpose === "outreach") into the
// OutreachMailboxMessage reconciliation ledger. NOTHING here sends email,
// connects a mailbox, or touches the customer filing pipeline — that
// isolation is enforced at the routing layer (the filing sync and the
// send-connection picker both filter purpose === "filing").
//
// Design rules (doc 00 decision history 2026-12-13, §6.3–6.5):
// - Stable identity: Graph message id per mailbox is the idempotency key
//   (DB-unique [connectionId, providerMessageId]); internetMessageId and
//   conversationId are kept for cross-system correlation and reply matching.
// - Idempotent ingestion: re-ingesting the same page is a no-op (skipDuplicates).
// - Nothing silently dropped: inbound that matches nothing is classified
//   "unmatched" and surfaced for triage, never discarded.
// - Honest lifecycle: Graph 202 ≠ delivery. The eventual dispatch states are
//   planned → queued → submitted → provider_accepted → confirmed_in_sent →
//   (replied | bounced | failed | unknown); this module only ever OBSERVES the
//   mailbox (confirmed_in_sent, replied, ndr) — it never asserts delivery.

import type { PrismaClient } from "@prisma/client";

export type IngestDb = Pick<PrismaClient, "outreachMailboxMessage" | "outlookConnection">;

/** The subset of a Graph message this pipeline consumes (mock-friendly). */
export type GraphMessageLike = {
  id: string;
  internetMessageId?: string | null;
  conversationId?: string | null;
  subject?: string | null;
  receivedDateTime?: string | null; // ISO
  sentDateTime?: string | null;     // ISO (Sent Items)
  from?: { emailAddress?: { address?: string | null } | null } | null;
  toRecipients?: Array<{ emailAddress?: { address?: string | null } | null }> | null;
};

export type InboundClassification = "reply" | "ndr" | "unmatched" | "ignored";

const NDR_SENDERS = /^(postmaster|mailer-daemon|microsoftexchange)/i;
const NDR_SUBJECTS = /(undeliverable|delivery has failed|delivery status notification|mail delivery failed|returned mail)/i;

/**
 * Classify an INBOUND mailbox item. `knownConversationIds` = conversations this
 * mailbox has sent in (from the ledger's outbound rows) — a message in one of
 * those threads is a reply. Everything that is neither a reply nor an NDR is
 * "unmatched": a triage state, not a bin.
 */
export function classifyInbound(
  msg: GraphMessageLike,
  knownConversationIds: ReadonlySet<string>,
  ownMailbox: string,
): InboundClassification {
  const from = msg.from?.emailAddress?.address?.toLowerCase() ?? "";
  if (from && from === ownMailbox.toLowerCase()) return "ignored"; // self-copy
  const local = from.split("@")[0] ?? "";
  if (NDR_SENDERS.test(local) || NDR_SUBJECTS.test(msg.subject ?? "")) return "ndr";
  if (msg.conversationId && knownConversationIds.has(msg.conversationId)) return "reply";
  return "unmatched";
}

export type IngestResult = { ingested: number; duplicates: number };

/**
 * Idempotently land a page of mailbox items in the ledger. The DB-unique
 * (connectionId, providerMessageId) makes re-ingestion a no-op — safe after a
 * missed run, a cursor replay, or an overlapping worker.
 */
export async function ingestMailboxMessages(
  db: IngestDb,
  connectionId: string,
  folder: "inbox" | "sentitems",
  messages: GraphMessageLike[],
  classify: (m: GraphMessageLike) => InboundClassification | "sent",
): Promise<IngestResult> {
  if (messages.length === 0) return { ingested: 0, duplicates: 0 };
  const rows = messages
    .filter((m) => m.id)
    .map((m) => ({
      connectionId,
      folder,
      direction: folder === "sentitems" ? "outbound" : "inbound",
      providerMessageId: m.id,
      internetMessageId: m.internetMessageId ?? null,
      conversationId: m.conversationId ?? null,
      fromEmail: m.from?.emailAddress?.address?.toLowerCase() ?? "",
      toEmail: m.toRecipients?.[0]?.emailAddress?.address?.toLowerCase() ?? null,
      subject: m.subject?.slice(0, 300) ?? null,
      receivedAt: new Date(m.receivedDateTime ?? m.sentDateTime ?? Date.now()),
      classification: classify(m),
    }));
  const res = await db.outreachMailboxMessage.createMany({ data: rows, skipDuplicates: true });
  return { ingested: res.count, duplicates: rows.length - res.count };
}

/**
 * Persist folder cursors after a successful page. Graph delta links are the
 * primary mechanism (no mailbox re-scan per run); when a delta token is
 * rejected (HTTP 410 Gone), callers clear the link and re-baseline from a
 * bounded window — cursor RECOVERY, not a silent full-history replay.
 *
 * Correctness contract (§3.3):
 * - ORDER: callers MUST ingest the page (idempotently) BEFORE advancing the
 *   cursor. A crash between ingest and advance replays the page next run —
 *   which the unique (connectionId, providerMessageId) makes a no-op. The
 *   reverse order could silently skip messages; this function cannot be the
 *   first call of a cycle.
 * - CONCURRENCY: the advance is CONDITIONAL on the cursor still being the one
 *   this worker started from (`expected`), so an overlapping or delayed worker
 *   can never regress the cursor to an older token. On a lost race the update
 *   matches zero rows and returns false — the loser's page was still ingested
 *   idempotently, so no data is lost and no cursor moves backwards.
 * Returns true when the cursor advanced, false when the guard lost the race.
 */
export async function advanceCursors(
  db: IngestDb,
  connectionId: string,
  cursors: {
    inboxDeltaLink?: string | null;
    sentDeltaLink?: string | null;
    syncedAt: Date;
    /** The cursor values this worker read at cycle start (race guard). */
    expected: { inboxDeltaLink: string | null; sentDeltaLink: string | null };
  },
): Promise<boolean> {
  const res = await db.outlookConnection.updateMany({
    where: {
      id: connectionId,
      inboxDeltaLink: cursors.expected.inboxDeltaLink,
      sentDeltaLink: cursors.expected.sentDeltaLink,
    },
    data: {
      ...(cursors.inboxDeltaLink !== undefined ? { inboxDeltaLink: cursors.inboxDeltaLink } : {}),
      ...(cursors.sentDeltaLink !== undefined ? { sentDeltaLink: cursors.sentDeltaLink } : {}),
      lastInboxSyncAt: cursors.syncedAt,
      lastSyncedAt: cursors.syncedAt,
      lastError: null,
    },
  });
  return res.count === 1;
}

/**
 * Documented limitations (§3.3 — honest, with mitigations; none silently green):
 * - Inbox RULES that move a reply to another folder before the delta sees it:
 *   an Inbox-only delta can miss it. Mitigation now: the dedicated outreach
 *   mailbox must have NO move rules (operational requirement, recorded in
 *   ELLIS_MANUAL_TODO); mitigation later: per-conversation lookups at dispatch
 *   time or an all-folders delta. Never assumed away.
 * - Message deletions/moves after ingestion: the ledger row is retained (it is
 *   a reconciliation LEDGER, not a mailbox mirror).
 * - A reply arriving between the last sync and a dispatch decision: cannot be
 *   fully eliminated; the dispatch design (doc 05 §3) therefore requires a
 *   sync-before-batch plus a freshness gate, and never claims zero race.
 */
export const INGEST_LIMITATIONS_DOC = true;

// ---------------------------------------------------------------------------
// Health (pure — feeds the Batch 1 operational exceptions system)
// ---------------------------------------------------------------------------

export type OutreachMailboxHealth = {
  state: "healthy" | "degraded" | "failed" | "stale" | "not_configured";
  detail: string;
  checkedAt: Date | null;
};

/** Sync staleness ceiling: 2× the 15-min poll + slack. Past this, we say so. */
export const SYNC_STALE_MS = 35 * 60 * 1000;

export function deriveOutreachMailboxHealth(
  conn: {
    email: string;
    needsReconnect: boolean;
    lastError: string | null;
    lastInboxSyncAt: Date | null;
  } | null,
  unmatchedCount: number,
  now: Date,
): OutreachMailboxHealth {
  if (!conn) {
    return {
      state: "not_configured",
      detail: "No dedicated outreach mailbox is connected — outreach sync is OFF, not clean.",
      checkedAt: null,
    };
  }
  if (conn.needsReconnect) {
    return {
      state: "failed",
      detail: `${conn.email}: sign-in expired or revoked — reconnect required. No mail is being synchronised.`,
      checkedAt: conn.lastInboxSyncAt,
    };
  }
  if (conn.lastError) {
    return { state: "degraded", detail: `${conn.email}: last sync failed — ${conn.lastError}`, checkedAt: conn.lastInboxSyncAt };
  }
  if (!conn.lastInboxSyncAt || now.getTime() - conn.lastInboxSyncAt.getTime() > SYNC_STALE_MS) {
    return {
      state: "stale",
      detail: `${conn.email}: no successful sync ${conn.lastInboxSyncAt ? `since ${conn.lastInboxSyncAt.toISOString().slice(0, 16).replace("T", " ")} UTC` : "yet"} — current mailbox state unknown. Dispatch must treat this as blocking.`,
      checkedAt: conn.lastInboxSyncAt,
    };
  }
  if (unmatchedCount > 0) {
    return {
      state: "degraded",
      detail: `${conn.email}: ${unmatchedCount} unmatched message${unmatchedCount > 1 ? "s" : ""} awaiting triage.`,
      checkedAt: conn.lastInboxSyncAt,
    };
  }
  return { state: "healthy", detail: `${conn.email}: synchronised and fully reconciled.`, checkedAt: conn.lastInboxSyncAt };
}
