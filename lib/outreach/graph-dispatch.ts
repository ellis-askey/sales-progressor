// TSP-controlled Graph dispatch (Business OS Batch 4B — Option D, G2a).
//
// The cold-outreach sending arm: DRAFT-FIRST through the dedicated shared
// mailbox via an injected Graph client (mockable; the live client is built in
// lib/integrations/outlook/graph-mail-client.ts and is NEVER connected in this
// batch). Plugs into the existing campaign engine through the SendTransport
// seam, so approval, content-hash integrity, sequences, warm-up caps,
// business hours and per-step suppression re-checks all keep working
// unchanged — with the additional Option-D gates layered here.
//
// Safety model (doc 05 §3 + doc 06 §1.4/§1.5, founder §5.3):
// - GLOBAL KILL-SWITCH: OUTREACH_DISPATCH_ENABLED must be exactly "true";
//   the default configuration cannot send.
// - EXPLICIT MAILBOX: every Graph call targets OUTREACH_MAILBOX_ADDRESS
//   (/users/{mailbox}/…). There is no fallback to /me, another mailbox or any
//   other sender; a missing/mismatched mailbox fails closed.
// - FRESHNESS GATE: dispatch refuses when the outreach connection is missing,
//   needs reconnect, errored, or its inbox sync is older than 5 minutes; the
//   cycle syncs-before-batch when a syncInbox hook is provided. The residual
//   reply-vs-send race (seconds) is a documented limitation, not eliminated.
// - DRAFT-FIRST: create draft with Prefer: IdType="ImmutableId" (201 + id that
//   SURVIVES Drafts→Sent Items) → re-check suppression/pause → send (202).
//   Graph 202 = provider_accepted, NEVER recipient delivery.
// - AMBIGUITY: a timeout/unknown outcome parks the row as "uncertain" and is
//   NEVER blind-retried — reconcileUncertainSends resolves it by looking the
//   immutable id up in the mailbox.
// - NO SENDGRID: this module never imports the SendGrid transport, and the
//   legacy cold-outreach SendGrid path is hard-locked out at its chokepoint.

import type { PrismaClient } from "@prisma/client";
import type { SendTransport } from "@/lib/outreach/experiment-send";
import { processExperimentSends, type SendTally } from "@/lib/outreach/launch";
import { haltActiveFlows, advanceFlowAfterSend } from "@/lib/prospects/flow-ops";
import {
  SYNC_STALE_MS as INBOX_STALE_FLOOR,
  classifyInbound,
  ingestMailboxMessages,
  advanceCursors,
  type GraphMessageLike,
} from "@/lib/outreach/mailbox-ingest";

export type DispatchDb = Pick<
  PrismaClient,
  "outlookConnection" | "prospectEmail" | "prospect" | "prospectActivity" | "outreachMailboxMessage" | "prospectFlowStep" | "prospectFlow"
>;

/** Injected Graph mail surface — the ONLY calls dispatch may make. */
export type GraphMailClient = {
  /** POST /users/{mailbox}/messages with Prefer: IdType="ImmutableId" → immutable id. */
  createDraft(mailbox: string, msg: { to: string; subject: string; text: string }): Promise<{ id: string }>;
  /** POST /users/{mailbox}/messages/{id}/send → 202 (returns nothing). */
  sendDraft(mailbox: string, id: string): Promise<void>;
  /**
   * Conversational reply draft (Batch 6C): POST
   * /users/{mailbox}/messages/{providerMessageId}/createReply with
   * Prefer: IdType="ImmutableId", then PATCH the draft body as Text content.
   * Graph's createReply preserves conversation threading (same conversationId,
   * In-Reply-To/References headers) and the shared-mailbox From identity.
   * Returns the reply draft's immutable id; sent via the same sendDraft above.
   */
  createReplyDraft(mailbox: string, providerMessageId: string, body: { text: string }): Promise<{ id: string }>;
  /** GET /users/{mailbox}/messages/{id} (immutable id) → null when 404.
   *  isDraft distinguishes "sitting unsent in Drafts" from "actually sent". */
  getMessage(mailbox: string, id: string): Promise<{ id: string; sentDateTime?: string | null; isDraft?: boolean | null } | null>;
  /**
   * On-demand message content read (Batch 7 §2.2 correction A): GET
   * /users/{mailbox}/messages/{id}?$select=body,uniqueBody with the immutable
   * Prefer header. Prefers uniqueBody (the NEW content without quoted history)
   * and falls back to body. Returns null when the message no longer exists
   * (404). The RAW content crosses this seam exactly once — callers must
   * sanitise before storing or rendering (lib/outreach/message-content.ts).
   */
  getMessageContent(mailbox: string, providerMessageId: string): Promise<{ bodyHtml: string | null; bodyText: string | null } | null>;
  /**
   * Folder delta page (Batch 5 §3.4 — the REAL sync path). `cursor` is the
   * stored delta/next link (null = fresh baseline). Returns the page plus the
   * cursor to persist: a nextLink mid-stream or the final deltaLink. MUST
   * handle a rejected cursor (HTTP 410) by re-baselining, reported via `reset`.
   */
  listDelta(
    mailbox: string,
    folder: "inbox" | "sentitems",
    cursor: string | null,
  ): Promise<{ messages: GraphMessageLike[]; cursor: string | null; reset: boolean }>;
};

export function outreachMailboxAddress(): string | null {
  const v = process.env.OUTREACH_MAILBOX_ADDRESS?.trim().toLowerCase();
  return v && v.includes("@") ? v : null;
}

/** Global kill-switch — default (unset/anything-else) is OFF. */
export function isDispatchEnabled(): boolean {
  return process.env.OUTREACH_DISPATCH_ENABLED === "true";
}

// Dispatch-time freshness: stricter than the ingestion staleness ceiling.
export const DISPATCH_FRESHNESS_MS = 5 * 60 * 1000;

export type DispatchGate =
  | { ok: true; connectionId: string }
  | { ok: false; blocked: string };

/**
 * The fail-closed pre-cycle gate: kill-switch, mailbox identity, health,
 * freshness. `ignoreFreshness` exists ONLY for the pre-sync stage of
 * runGraphDispatchCycle (the sync is what will make the data fresh); the final
 * pre-batch gate always enforces it.
 */
export async function gateDispatchCycle(db: DispatchDb, now: Date, opts: { ignoreFreshness?: boolean } = {}): Promise<DispatchGate> {
  if (!isDispatchEnabled()) return { ok: false, blocked: "kill_switch_off (OUTREACH_DISPATCH_ENABLED !== 'true')" };
  const mailbox = outreachMailboxAddress();
  if (!mailbox) return { ok: false, blocked: "mailbox_not_configured (OUTREACH_MAILBOX_ADDRESS)" };

  // SHARED-MAILBOX MODEL: the connection row holds the MEMBER credential (the
  // founder's licensed account with Full Access + Send As); the shared mailbox
  // itself has no sign-in. The sending identity is therefore enforced by
  // explicitly targeting /users/{OUTREACH_MAILBOX_ADDRESS} on every Graph call
  // (never /me, never another mailbox) — the credential merely authorises it.
  const conn = await db.outlookConnection.findFirst({
    where: { purpose: "outreach" },
    select: { id: true, needsReconnect: true, lastError: true, lastInboxSyncAt: true },
  });
  if (!conn) return { ok: false, blocked: `no_outreach_connection (member credential for ${mailbox} not connected)` };
  if (conn.needsReconnect) return { ok: false, blocked: "connection_needs_reconnect (auth revoked/expired — fail closed)" };
  if (conn.lastError) return { ok: false, blocked: `connection_error: ${conn.lastError.slice(0, 120)}` };
  if (!opts.ignoreFreshness && (!conn.lastInboxSyncAt || now.getTime() - conn.lastInboxSyncAt.getTime() > DISPATCH_FRESHNESS_MS)) {
    return { ok: false, blocked: "sync_stale (inbox sync older than 5 min — an unseen opt-out/reply may exist)" };
  }
  return { ok: true, connectionId: conn.id };
}

// ---------------------------------------------------------------------------
// Mailbox sync — the REAL sync-before-batch execution path (Batch 5 §3.4)
// ---------------------------------------------------------------------------

export type MailboxSyncResult =
  | { ok: true; ingestedSent: number; ingestedInbox: number; cursorAdvanced: boolean }
  | { ok: false; error: string };

/**
 * One full mailbox synchronisation: Sent Items delta + Inbox delta → ledger →
 * conditional cursor advance (+ lastInboxSyncAt). This is a PRODUCTION path,
 * not a test hook: runGraphDispatchCycle calls it unconditionally and refuses
 * to dispatch when it fails or only partially completes. Order inside a folder
 * is ingest-then-advance (crash replays are idempotent via the unique
 * (connectionId, providerMessageId)); cursors only advance when BOTH folders
 * ingested, so a partial sync can never stamp freshness it didn't earn.
 */
export async function syncOutreachMailbox(
  db: DispatchDb,
  client: GraphMailClient,
  now: Date = new Date(),
): Promise<MailboxSyncResult> {
  const mailbox = outreachMailboxAddress();
  if (!mailbox) return { ok: false, error: "mailbox_not_configured" };
  const conn = await db.outlookConnection.findFirst({
    where: { purpose: "outreach" },
    select: { id: true, inboxDeltaLink: true, sentDeltaLink: true },
  });
  if (!conn) return { ok: false, error: "no_outreach_connection" };
  const expected = { inboxDeltaLink: conn.inboxDeltaLink, sentDeltaLink: conn.sentDeltaLink };

  try {
    // Sent Items first: outbound rows seed conversation ids for reply matching.
    const sentPage = await client.listDelta(mailbox, "sentitems", conn.sentDeltaLink);
    const sentRes = await ingestMailboxMessages(db, conn.id, "sentitems", sentPage.messages, () => "sent");

    const inboxPage = await client.listDelta(mailbox, "inbox", conn.inboxDeltaLink);
    // Reply matching context: conversations this mailbox has sent in (ledger
    // outbound rows, bounded — a cold-outreach mailbox's thread set is small).
    const outbound = await db.outreachMailboxMessage.findMany({
      where: { connectionId: conn.id, direction: "outbound", conversationId: { not: null } },
      select: { conversationId: true },
      distinct: ["conversationId"],
      take: 2000,
    });
    const known = new Set(outbound.map((r) => r.conversationId!).filter(Boolean));
    const inboxRes = await ingestMailboxMessages(db, conn.id, "inbox", inboxPage.messages, (m) =>
      classifyInbound(m, known, mailbox),
    );

    // BOTH folders ingested → earn the freshness stamp (race-guarded).
    const advanced = await advanceCursors(db, conn.id, {
      inboxDeltaLink: inboxPage.cursor,
      sentDeltaLink: sentPage.cursor,
      syncedAt: now,
      expected,
    });
    return { ok: true, ingestedSent: sentRes.ingested, ingestedInbox: inboxRes.ingested, cursorAdvanced: advanced };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Record the failure on the connection so health surfaces honestly; the
    // gate's connection_error check then blocks dispatch until a clean sync.
    await db.outlookConnection
      .update({ where: { id: conn.id }, data: { lastError: `outreach sync failed: ${msg}`.slice(0, 300) } })
      .catch(() => {});
    return { ok: false, error: msg };
  }
}

/**
 * The SendTransport implementation: draft-first with the immutable id stored
 * as the provider message id (ProspectEmail.sgMessageId carries the generic
 * provider id under Option D — documented, column rename deferred).
 * Throwing here marks the step failed_before_acceptance in the engine; a
 * send-phase timeout throws a TAGGED error the engine records as uncertain.
 */
export function createGraphTransport(client: GraphMailClient, mailbox: string): SendTransport {
  return async (args) => {
    // 1. Draft (reservation of a provider identity; nothing sent yet).
    const draft = await client.createDraft(mailbox, { to: args.to, subject: args.subject, text: args.text });
    // 2. Send. A failure HERE is ambiguous (the provider may have accepted) —
    //    surface it as an uncertainty, never a silent retry.
    try {
      await client.sendDraft(mailbox, draft.id);
    } catch (err) {
      const e = new Error(`UNCERTAIN_SEND:${draft.id}:${err instanceof Error ? err.message : String(err)}`);
      e.name = "UncertainSendError";
      throw e;
    }
    return { sgMessageId: draft.id };
  };
}

export type DispatchCycleResult =
  | { ran: false; blocked: string }
  | { ran: true; tally: SendTally };

/**
 * One dispatch cycle: pre-gate (kill-switch/mailbox/connection health) →
 * MANDATORY sync-before-batch (§3.4 — a real execution path, not a hook; a
 * failed or partial sync blocks the batch) → fold the synced ledger into
 * prospect truth (replies/opt-outs/NDRs halt flows BEFORE any send decision) →
 * final full gate including freshness → run the existing campaign engine with
 * the Graph transport. The engine itself enforces campaign approval/active/
 * content-hash, the per-day warm-up allowance with the post-claim atomic check
 * (§3.1), business hours, per-step dedupe (DB-unique claim) and the send-time
 * suppression re-check.
 */
export async function runGraphDispatchCycle(
  db: DispatchDb,
  client: GraphMailClient,
  opts: { now?: Date; perRunCap?: number } = {},
): Promise<DispatchCycleResult> {
  const now = opts.now ?? new Date();
  // Stage 1: everything except freshness (the sync below is what earns it).
  const preGate = await gateDispatchCycle(db, now, { ignoreFreshness: true });
  if (!preGate.ok) return { ran: false, blocked: preGate.blocked };

  const sync = await syncOutreachMailbox(db, client, new Date());
  if (!sync.ok) return { ran: false, blocked: `sync_failed: ${sync.error}` };

  // Fold what the sync landed into prospect truth before any send decision —
  // a reply or opt-out ingested seconds ago must halt its flow now.
  await processOutreachInbox(db, new Date());

  // Stage 2: the full gate — freshness (earned by the sync), plus a re-check of
  // the kill-switch and connection state in case either changed mid-cycle.
  const gate = await gateDispatchCycle(db, new Date());
  if (!gate.ok) return { ran: false, blocked: gate.blocked };

  const mailbox = outreachMailboxAddress()!;
  const tally = await processExperimentSends({
    now,
    transport: createGraphTransport(client, mailbox),
    perRunCap: opts.perRunCap,
  });
  return { ran: true, tally };
}

/**
 * Resolve "uncertain" sends by provider lookup. Batch 6 §3.2 HARDENING: the
 * ONLY automatic resolution is POSITIVE evidence of sending (the immutable id
 * resolves to a NON-draft message — it left Drafts). Nothing auto-resolves to
 * a retryable state any more:
 * - still a DRAFT past the window: Microsoft documents send processing and
 *   Sent Items availability as asynchronous and not immediately consistent, so
 *   "still in Drafts after N minutes" is NOT proof the send will never
 *   complete — parked for manual investigation;
 * - immutable id NOT FOUND past the window: usually means the draft never
 *   persisted, but a 404 also follows a manual deletion of an already-SENT
 *   item — auto-retry there is the duplicate-email path. Parked;
 * - NO provider id captured: no evidence either way. Parked.
 * Parked rows keep holding their allowance slot (conservative accounting),
 * keep their reconciliation identity (sgMessageId untouched), stay blocked
 * from re-dispatch (terminal dedupe state), and are surfaced in Growth →
 * Inbox for EXPLICIT controlled resolution (resolveUncertainSend below) —
 * the only route to another attempt.
 */
export async function reconcileUncertainSends(
  db: DispatchDb,
  client: GraphMailClient,
  opts: { now?: Date; resolutionWindowMs?: number } = {},
): Promise<{ resolvedAccepted: number; resolvedFailed: number; stillUncertain: number; needsHumanResolution: number }> {
  const now = opts.now ?? new Date();
  const windowMs = opts.resolutionWindowMs ?? 30 * 60 * 1000;
  const mailbox = outreachMailboxAddress();
  if (!mailbox) return { resolvedAccepted: 0, resolvedFailed: 0, stillUncertain: 0, needsHumanResolution: 0 };

  // Park a row for explicit human resolution: marker written once; the state
  // stays `uncertain` and the provider id (when present) stays intact.
  async function park(rowId: string, prevReason: string | null, why: string): Promise<void> {
    if (prevReason?.startsWith("UNRESOLVABLE:")) return;
    await db.prospectEmail.update({
      where: { id: rowId },
      data: { failReason: `UNRESOLVABLE: ${why} ${prevReason ?? ""}`.trim().slice(0, 300) },
    });
  }

  const uncertain = await db.prospectEmail.findMany({
    where: { sendState: "uncertain" },
    select: { id: true, sgMessageId: true, dispatchStartedAt: true, failReason: true },
    take: 50,
  });
  // resolvedFailed is retained in the return shape for cron-response
  // compatibility; since the Batch 6 hardening no automatic path produces a
  // failure, so it is always 0 — failures now only happen via explicit
  // controlled resolution.
  let resolvedAccepted = 0, stillUncertain = 0, needsHumanResolution = 0;
  for (const row of uncertain) {
    if (!row.sgMessageId) {
      await park(row.id, row.failReason, "no provider id captured — requires manual mailbox check.");
      needsHumanResolution++;
      continue;
    }
    let found: { id: string; sentDateTime?: string | null; isDraft?: boolean | null } | null = null;
    let lookupFailed = false;
    try {
      found = await client.getMessage(mailbox, row.sgMessageId);
    } catch {
      lookupFailed = true; // Graph unreachable ≠ evidence; try again next cycle
    }
    const pastWindow = !!row.dispatchStartedAt && now.getTime() - row.dispatchStartedAt.getTime() > windowMs;
    if (lookupFailed) {
      stillUncertain++;
    } else if (found && found.isDraft !== true) {
      // The ONLY automatic resolution: positive evidence of sending (it left
      // Drafts). Mere existence is not enough — a failed send leaves the
      // draft in place, where the immutable id still resolves.
      const acceptedAt = found.sentDateTime ? new Date(found.sentDateTime) : now;
      await db.prospectEmail.update({ where: { id: row.id }, data: { sendState: "accepted", acceptedAt } });
      // Batch 7 §2.2 correction B: if this row is a conversational REPLY still
      // holding its ledger claim (respondedByEmailId), the inbound message is
      // only now provably answered — stamp respondedAt. Replies never stamp it
      // at claim time; acceptance evidence is the only thing that does. No-op
      // for campaign rows (no ledger claim points at them).
      await db.outreachMailboxMessage.updateMany({
        where: { respondedByEmailId: row.id, respondedAt: null },
        data: { respondedAt: acceptedAt },
      });
      resolvedAccepted++;
    } else if (found && found.isDraft === true && pastWindow) {
      // NOT sufficient evidence of non-sending (async send processing may
      // still complete; see docstring). Parked, never auto-retried.
      await park(row.id, row.failReason, "still in Drafts after the reconciliation window — send MAY still complete; check the mailbox before any resolution.");
      needsHumanResolution++;
    } else if (!found && pastWindow) {
      // A 404 past the window is strong but not conclusive (deleted-after-send
      // also 404s). Parked, never auto-retried.
      await park(row.id, row.failReason, "immutable id not found after the reconciliation window — check Sent Items and Deleted Items before any resolution.");
      needsHumanResolution++;
    } else stillUncertain++;
  }
  return { resolvedAccepted, resolvedFailed: 0, stillUncertain, needsHumanResolution };
}

export type UncertainResolution =
  | { outcome: "confirmed_sent"; note: string }
  | { outcome: "confirmed_not_sent"; note: string };

/**
 * EXPLICIT controlled resolution of a parked uncertain send (Batch 6 §3.2) —
 * the only route from `uncertain` to any other state besides positive
 * mailbox evidence. The caller (a superadmin action) attests to what the
 * mailbox actually shows; the note is recorded on the row.
 * - confirmed_sent: row → accepted (keeps holding allowance), and its flow
 *   step is marked sent + the sequence advances — mirroring the engine's
 *   success path so follow-ups behave identically.
 * - confirmed_not_sent: row → failed_before_acceptance (releases its
 *   allowance slot; the normal claim may re-dispatch the step on a later
 *   cycle, re-subject to every gate and the post-claim allowance check).
 */
export async function resolveUncertainSend(
  db: DispatchDb,
  prospectEmailId: string,
  resolution: UncertainResolution,
  now: Date = new Date(),
): Promise<{ ok: true; outcome: UncertainResolution["outcome"] } | { ok: false; error: string }> {
  const note = resolution.note.trim().slice(0, 180);
  if (!note) return { ok: false, error: "A note describing the mailbox evidence is required." };

  const row = await db.prospectEmail.findFirst({
    where: { id: prospectEmailId, sendState: "uncertain" },
    select: { id: true, sendDedupeKey: true, prospectId: true },
  });
  if (!row) return { ok: false, error: "Not an uncertain submission (already resolved?)." };

  if (resolution.outcome === "confirmed_not_sent") {
    // Atomic: only flips if still uncertain (idempotent under double-click).
    const res = await db.prospectEmail.updateMany({
      where: { id: row.id, sendState: "uncertain" },
      data: { sendState: "failed_before_acceptance", failReason: `manually resolved: confirmed NOT sent — ${note}` },
    });
    if (res.count !== 1) return { ok: false, error: "Already resolved by another session." };
    // Batch 7 §2.2 correction B (mirror of the confirmed_sent hook): a reply
    // confirmed NEVER sent releases its ledger claim, because everywhere in the
    // reply state machine failed_before_acceptance means "claim released, retry
    // possible" (reply-send.ts). respondedAt was never stamped (it only stamps
    // on acceptance evidence), so there is nothing else to undo. No-op for
    // campaign rows.
    await db.outreachMailboxMessage.updateMany({
      where: { respondedByEmailId: row.id, respondedAt: null },
      data: { respondedByEmailId: null },
    });
    return { ok: true, outcome: "confirmed_not_sent" };
  }

  const res = await db.prospectEmail.updateMany({
    where: { id: row.id, sendState: "uncertain" },
    data: { sendState: "accepted", acceptedAt: now, failReason: `manually resolved: confirmed sent — ${note}` },
  });
  if (res.count !== 1) return { ok: false, error: "Already resolved by another session." };

  // Batch 7 §2.2 correction B: a conversational REPLY resolved to "sent" has
  // only now provably answered its inbound message — stamp respondedAt on the
  // ledger row still holding this claim. No-op for campaign rows.
  await db.outreachMailboxMessage.updateMany({
    where: { respondedByEmailId: row.id, respondedAt: null },
    data: { respondedAt: now },
  });

  // Mirror the engine's success path: mark the owning flow step sent and
  // advance the sequence. sendDedupeKey = "<experimentId>:<prospectId>:<stepIndex>".
  const [experimentId, , stepIndexRaw] = (row.sendDedupeKey ?? "").split(":");
  const stepIndex = Number(stepIndexRaw);
  if (experimentId && Number.isInteger(stepIndex)) {
    const step = await db.prospectFlowStep.findFirst({
      where: { stepIndex, flow: { experimentId, prospectId: row.prospectId, status: "active" }, status: { in: ["scheduled", "queued"] } },
      select: { id: true, flowId: true },
    });
    if (step) {
      await db.prospectFlowStep.update({ where: { id: step.id }, data: { status: "sent", sentAt: now, prospectEmailId: row.id } });
      await advanceFlowAfterSend(step.flowId, stepIndex);
    }
  }
  return { ok: true, outcome: "confirmed_sent" };
}

// ---------------------------------------------------------------------------
// Inbox processing — replies / NDRs / opt-outs from the reconciliation ledger
// ---------------------------------------------------------------------------

const OPT_OUT_RE = /(unsubscribe|opt[\s-]?out|remove me|stop email|stop contacting|take me off|no longer contact|do not contact)/i;

export type InboxProcessResult = {
  sentMatched: number;
  replies: number;
  optOuts: number;
  ndrs: number;
  unmatched: number;
};

/**
 * Process unprocessed ledger rows into prospect truth:
 * - outbound (Sent Items) rows link to their ProspectEmail by provider id;
 * - inbound replies (by conversation, else sender address) stamp repliedAt,
 *   flip the prospect to replied, HALT flows; opt-out phrasing additionally
 *   sets optedOutAt (permanent suppression);
 * - NDRs set bouncedAt + halt;
 * - anything unmatchable stays "unmatched" for human triage — never dropped.
 */
export async function processOutreachInbox(db: DispatchDb, now: Date = new Date()): Promise<InboxProcessResult> {
  const result: InboxProcessResult = { sentMatched: 0, replies: 0, optOuts: 0, ndrs: 0, unmatched: 0 };

  // 1. Link Sent Items ledger rows → ProspectEmail (provider id = immutable id).
  const sent = await db.outreachMailboxMessage.findMany({
    where: { folder: "sentitems", processedAt: null },
    select: { id: true, providerMessageId: true, conversationId: true },
    take: 500,
  });
  for (const s of sent) {
    const pe = await db.prospectEmail.findFirst({
      where: { sgMessageId: s.providerMessageId },
      select: { id: true, prospectId: true },
    });
    await db.outreachMailboxMessage.update({
      where: { id: s.id },
      data: {
        classification: "sent",
        matchedProspectEmailId: pe?.id ?? null,
        matchedProspectId: pe?.prospectId ?? null,
        processedAt: now,
      },
    });
    if (pe) {
      result.sentMatched++;
      // §3.2: "contacted" is a MAILBOX-CONFIRMED fact, stamped here and only
      // here for Graph outreach — never on the 202/provider-accepted response.
      // Mirrors the manual path's semantics (lib/prospects/perform-send.ts):
      // lastContactedAt always, status only upgraded from "new".
      const upgraded = await db.prospect.updateMany({
        where: { id: pe.prospectId, status: "new" },
        data: { status: "contacted", lastContactedAt: now },
      });
      if (upgraded.count === 0) {
        await db.prospect.updateMany({ where: { id: pe.prospectId }, data: { lastContactedAt: now } });
      }
    }
  }

  // 2. Inbound rows.
  const inbound = await db.outreachMailboxMessage.findMany({
    where: { folder: "inbox", processedAt: null },
    select: { id: true, classification: true, conversationId: true, fromEmail: true, subject: true },
    take: 500,
  });
  for (const m of inbound) {
    // Resolve the prospect: conversation thread first, sender address fallback.
    let prospectId: string | null = null;
    let prospectEmailId: string | null = null;
    if (m.conversationId) {
      const thread = await db.outreachMailboxMessage.findFirst({
        where: { conversationId: m.conversationId, direction: "outbound", matchedProspectId: { not: null } },
        select: { matchedProspectId: true, matchedProspectEmailId: true },
      });
      prospectId = thread?.matchedProspectId ?? null;
      prospectEmailId = thread?.matchedProspectEmailId ?? null;
    }
    if (!prospectId && m.fromEmail) {
      const viaGeneral = await db.prospect.findFirst({ where: { generalEmail: { equals: m.fromEmail, mode: "insensitive" } }, select: { id: true } });
      prospectId = viaGeneral?.id ?? null;
      if (!prospectId) {
        const viaEmail = await db.prospectEmail.findFirst({ where: { toEmail: { equals: m.fromEmail, mode: "insensitive" } }, orderBy: { sentAt: "desc" }, select: { id: true, prospectId: true } });
        prospectId = viaEmail?.prospectId ?? null;
        prospectEmailId = prospectEmailId ?? viaEmail?.id ?? null;
      }
    }

    if (m.classification === "ndr") {
      if (prospectId) {
        await db.prospect.update({ where: { id: prospectId }, data: { bouncedAt: now } }).catch(() => {});
        await haltActiveFlows(prospectId, "bounced").catch(() => {});
      }
      await db.outreachMailboxMessage.update({ where: { id: m.id }, data: { matchedProspectId: prospectId, processedAt: now } });
      result.ndrs++;
      continue;
    }

    if (!prospectId) {
      // Honest triage state: visible in the Growth inbox, never discarded.
      await db.outreachMailboxMessage.update({ where: { id: m.id }, data: { classification: "unmatched" } });
      result.unmatched++;
      continue;
    }

    const optOut = OPT_OUT_RE.test(m.subject ?? "");
    if (prospectEmailId) {
      await db.prospectEmail.updateMany({ where: { id: prospectEmailId, repliedAt: null }, data: { repliedAt: now } });
    }
    await db.prospect.update({
      where: { id: prospectId },
      data: optOut ? { optedOutAt: now, status: "replied" } : { status: "replied" },
    }).catch(() => {});
    await haltActiveFlows(prospectId, optOut ? "opted_out" : "replied").catch(() => {});
    await db.prospectActivity.create({
      data: {
        prospectId,
        type: optOut ? "opted_out" : "replied",
        summary: optOut ? "Opt-out received — suppressed permanently" : `Reply received${m.subject ? `: ${m.subject.slice(0, 80)}` : ""}`,
        metadata: { ledgerMessageId: m.id },
      },
    }).catch(() => {});
    await db.outreachMailboxMessage.update({
      where: { id: m.id },
      data: { classification: "reply", matchedProspectId: prospectId, matchedProspectEmailId: prospectEmailId, processedAt: now },
    });
    if (optOut) result.optOuts++;
    else result.replies++;
  }

  return result;
}

// ---------------------------------------------------------------------------
// Funnel truth (§3.2) — four DISTINCT counts, never conflated
// ---------------------------------------------------------------------------

export type OutreachFunnel = {
  /** Dispatch attempts: rows ever claimed for sending (any terminal state). */
  attempts: number;
  /** Provider accepted (Graph 202 / draft confirmed) — NOT delivery, NOT contact. */
  providerAccepted: number;
  /** Mailbox-confirmed sends: ledger Sent Items rows matched to a ProspectEmail. */
  mailboxConfirmed: number;
  /** Unique prospects CONTACTED — distinct prospects with a mailbox-confirmed send. */
  uniqueProspectsContacted: number;
  /** Ambiguous submissions awaiting evidence or human resolution. */
  uncertain: number;
};

export async function getOutreachFunnel(db: DispatchDb): Promise<OutreachFunnel> {
  const [attempts, providerAccepted, mailboxConfirmed, uniqueContacted, uncertain] = await Promise.all([
    db.prospectEmail.count({ where: { experimentId: { not: null }, dispatchStartedAt: { not: null } } }),
    db.prospectEmail.count({ where: { experimentId: { not: null }, sendState: "accepted" } }),
    db.outreachMailboxMessage.count({ where: { classification: "sent", matchedProspectEmailId: { not: null } } }),
    db.outreachMailboxMessage.groupBy({
      by: ["matchedProspectId"],
      where: { classification: "sent", matchedProspectId: { not: null } },
    }),
    db.prospectEmail.count({ where: { experimentId: { not: null }, sendState: "uncertain" } }),
  ]);
  return {
    attempts,
    providerAccepted,
    mailboxConfirmed,
    uniqueProspectsContacted: uniqueContacted.length,
    uncertain,
  };
}

export { INBOX_STALE_FLOOR };
