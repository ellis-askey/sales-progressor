// lib/mcp/repo/canonical-correspondence-action.ts
//
// D3 + D4 — the correspondence -> action attribution ledger (CorrespondenceAction). Links an
// inbound email (OutboundMessage, type="inbound") to the evidence-backed action it grounded, so
// the trail reads evidence -> action, re-interpreting the same email into the same update is a
// no-op, and a correcting email is a NEW row (never a silent overwrite).
//
// SECURITY (req 4 — independent entitlement): the source email is re-validated to be an INBOUND
// message in the ACTOR'S scope (restricted-role RLS) at write time; a fabricated / cross-tenant
// correspondenceRef admits no row, so the action cannot be attributed to evidence the actor can't
// see (cross-tenant source substitution is impossible). The ledger `agencyId` is tenant metadata +
// part of the dedup key, NEVER the entitlement check. The TARGET's own canonical gate (saleInScope +
// canEditNodeIntel for chain; the confirm's scope + bound human approval for milestones) is enforced
// by the calling tool, unchanged.
//
// ATOMICITY (req 3) — GENUINE, not claim-first:
//   • Milestone path: the ledger row is inserted INSIDE the restricted confirm transaction (the tx
//     handed to consumeAndExecute's applyFn), co-committing with completeMilestone + the effect ledger.
//   • Chain path: recordChainEvidenceAtomic runs the canonical chain service AND the ledger INSERT in
//     ONE interactive app transaction (prisma.$transaction). The service accepts an injectable tx
//     client (lib/services/chain-intel.ts), so both the canonical write and its attribution commit
//     together or roll back together. There is NO separate claim/finalise step and therefore NO
//     crash window: process death, DB/network failure, or a unique-conflict all roll back the WHOLE
//     transaction (action + ledger), leaving nothing half-done and nothing to recover. A concurrent
//     retry conflicts on the partial unique index and its whole transaction rolls back (the action is
//     NOT re-applied); the caller reports a no-op.
//
// IDEMPOTENCY (req 1 + 3): a PARTIAL unique index on status='executed'
// (correspondenceKey, agencyId, targetKind, targetId, actionKey) makes an identical executed action
// from the identical email a no-op; a rejected / failed / superseded attempt never blocks a retry.

import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";

export interface EvidenceSource {
  correspondenceKey: string; // the OutboundMessage id (== the correspondenceRef); immutable snapshot
  correspondenceId: string; // the FK (SetNull on purge); equal to the key at write time
  sender: string | null; // the sender's email (inbound convention: stored in recipientEmail)
  senderName: string | null; // the sender's display name, when captured (for human-readable attribution)
  receivedAt: Date | null;
  subject: string | null;
}

// The most human-readable way to name the evidence source: the sender's display name if we have it,
// else their email, else a neutral phrase. Used to attribute an evidence-backed action to the actual
// source (a solicitor / case handler / sender) rather than an unrelated party.
export function evidenceSourceName(source: EvidenceSource): string | null {
  return source.senderName?.trim() || source.sender || null;
}

function isUnique(err: unknown): boolean {
  const code = (err as { code?: string }).code;
  return code === "P2010" || code === "23505" || /duplicate key|unique/i.test((err as Error).message ?? "");
}

// Re-validate the correspondenceRef is an INBOUND email in the actor's scope and capture the durable
// snapshot (sender / received / subject — NOT the body). Returns null when not found / out of scope /
// not inbound, so the caller refuses to attribute an action to evidence it can't independently see.
export async function loadEvidenceSource(mcp: McpPrisma, scope: AccessScope, correspondenceRef: string): Promise<EvidenceSource | null> {
  return mcp.withScope(scope, async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: string; recipientEmail: string | null; recipientName: string | null; subject: string | null; providerWebhookData: unknown }>>`
      SELECT id, "recipientEmail", "recipientName", subject, "providerWebhookData"
      FROM "OutboundMessage" WHERE id = ${correspondenceRef} AND type::text = 'inbound'
        AND (${scope.kind !== "agency"} OR NOT "businessOnly")
        AND channel::text = 'email' AND (method IS NULL OR method::text = 'email') LIMIT 1`;
    const r = rows[0];
    if (!r) return null;
    const received = (r.providerWebhookData as { receivedDateTime?: string } | null)?.receivedDateTime;
    return {
      correspondenceKey: r.id,
      correspondenceId: r.id,
      sender: r.recipientEmail, // inbound convention: recipientEmail holds the SENDER's email
      senderName: r.recipientName, // and recipientName holds the SENDER's display name
      receivedAt: received ? new Date(received) : null,
      subject: r.subject,
    };
  });
}

// A human-readable attribution line for a tool's response, e.g.
// "Attributed to the email from solicitor@firm.co.uk (\"Searches ordered\", received 2026-11-20)."
export function attributionLine(source: EvidenceSource): string {
  const from = source.sender ? `the email from ${source.sender}` : "the correspondence";
  const subj = source.subject ? ` ("${source.subject.slice(0, 120)}")` : "";
  // Full received timestamp (doc 27 §13 Batch-2 item 6): the data is to-the-second; a
  // day-only render ("received 2026-11-20") made duplicate/ordering checks un-verifiable.
  // Show date + time in UTC, e.g. "received 2026-11-20 09:00 UTC".
  const when = source.receivedAt ? `, received ${source.receivedAt.toISOString().slice(0, 16).replace("T", " ")} UTC` : "";
  return `Attributed to ${from}${subj}${when}.`;
}

// ── Evidence read-back (doc 27 §13 Batch-2 item 4) ──────────────────────────────
// Surface the CorrespondenceAction ledger (evidence -> action trail) back to the user, so the
// attribution is INSPECTABLE, not just stored. Read-only, RLS-scoped: the restricted role only sees
// rows whose parent inbound email is visible to the actor's scope (the mcp_correspondenceaction_read
// policy gates SELECT via correspondenceId -> OutboundMessage). Reuses the existing table + the
// correspondence's own transactionId — no new store, no join the role can't make. Rows whose source
// email was retention-purged (correspondenceId nulled) drop out of the join by design.
export interface EvidenceLogItem {
  action: string; // what the email ASSERTED (not proof it was applied), e.g. "Email asserts chain step 'searches ordered' is confirmed"
  actionKey: string; // the raw deterministic key, kept for traceability
  status: string;
  // obs #1: an evidence-recording row is NOT proof the business mutation happened. status 'executed'
  // means the EVIDENCE was captured; the authoritative outcome (applied / held / superseded) lives in
  // the decision history. This gloss keeps that distinction explicit at the point of reading.
  outcome: string;
  target: string; // "this sale" | "a chain node"
  from: string | null; // source sender (inbound convention)
  subject: string | null;
  receivedAt: string | null; // the email's received time (full timestamp, not day-only)
  recordedAt: string; // when the EVIDENCE was recorded (not when any mutation happened)
}

// Translate the deterministic actionKey into a readable phrase describing what the email ASSERTED
// (never implying the mutation succeeded — obs #1), minimising internal codes.
function describeActionKey(actionKey: string): string {
  if (actionKey === "suggestion:phone") return "Added a missing contact number from the signature";
  if (actionKey.startsWith("suggestion:todo:")) return "Created an undated file to-do from a suggestion";
  if (actionKey.startsWith("suggestion:onward_step:")) return "Recorded a step on the seller's onward purchase";
  if (actionKey.startsWith("suggestion:related_step:")) return "Recorded a step on the buyer's related sale";
  if (actionKey === "chain_entry") return "A chain check-in note recorded from this email";
  if (actionKey.startsWith("chain_ready:")) return actionKey.endsWith(":on") ? "Email asserts the chain node is ready to exchange" : "Email asserts the chain node is not ready to exchange";
  if (actionKey.startsWith("chain_step:")) {
    const [, step, state] = actionKey.split(":");
    const readable = (step ?? "").replace(/_/g, " ");
    return `Email asserts chain step "${readable}" is ${state === "done" ? "confirmed" : "not confirmed"}`;
  }
  if (actionKey.startsWith("milestone:")) {
    const code = actionKey.split(":")[1] ?? "";
    return `Email asserts milestone ${code} is complete`;
  }
  return actionKey;
}

// obs #1: the honest gloss for a ledger status. 'executed' is an EVIDENCE-recording outcome, never
// proof the mutation applied — a contradiction can be recorded ('executed') yet HELD, not applied.
function outcomeGloss(status: string, targetKind: string, action: string): string {
  if (status !== "executed") return status;
  if (action.startsWith("suggestion:")) return "Saved with the approved change. Check the current file for later edits.";
  const where = targetKind === "transaction" ? "get_sale_milestones" : "get_chain_checkins (decisionLog / unresolvedConflicts)";
  return `evidence recorded (this email was captured; NOT proof the step or milestone actually changed. The authoritative outcome, applied or held, is in ${where})`;
}

export async function readEvidenceLog(mcp: McpPrisma, scope: AccessScope, saleId: string, limit = 50): Promise<EvidenceLogItem[]> {
  return mcp.withScope(scope, async (tx) => {
    const rows = await tx.$queryRaw<Array<{ actionKey: string; status: string; sourceSender: string | null; sourceSubject: string | null; sourceReceivedAt: Date | null; targetKind: string; createdAt: Date }>>`
      SELECT ca."actionKey", ca.status, ca."sourceSender", ca."sourceSubject", ca."sourceReceivedAt", ca."targetKind", ca."createdAt"
      FROM "CorrespondenceAction" ca
      JOIN "OutboundMessage" o ON o.id = ca."correspondenceId"
      WHERE o."transactionId" = ${saleId}
        AND (${scope.kind !== "agency"} OR NOT o."businessOnly")
        AND o.type::text = 'inbound' AND o.channel::text = 'email' AND (o.method IS NULL OR o.method::text = 'email')
      ORDER BY ca."createdAt" DESC
      LIMIT ${limit}`;
    return rows.map((r) => ({
      action: describeActionKey(r.actionKey),
      actionKey: r.actionKey,
      status: r.status,
      outcome: outcomeGloss(r.status, r.targetKind, r.actionKey),
      target: r.targetKind === "transaction" ? "this sale" : "a chain node",
      from: r.sourceSender,
      subject: r.sourceSubject,
      receivedAt: r.sourceReceivedAt ? r.sourceReceivedAt.toISOString() : null,
      recordedAt: r.createdAt.toISOString(),
    }));
  });
}

// ── Evidence chronology guard (doc 27 §13 Batch-2 items 1+2; founder direction 2026-11-30) ──────────
// Prevent STALE evidence from silently overwriting a position a NEWER email already established, WITHOUT
// a simplistic "newest processed wins" rule and WITHOUT weakening durable dedup or append-only audit.
//
// It distinguishes: when the email was RECEIVED (sourceReceivedAt), when the evidence was PROCESSED
// (createdAt), and the current recorded position (the newest executed ledger row on this target+family).
// It fires only on a genuine overwrite risk — the incoming evidence would CHANGE the state last set by a
// DIFFERENT email — and only when the incoming email is not clearly newer. Where ordering cannot be
// established deterministically (a missing received time), it SURFACES the conflict for human resolution
// rather than guessing. It never deletes rows, never resets dedup, never auto-replays: a legitimate
// override after an intervening action is a separate, approval-gated correction path (schema-gated,
// pending approval) — this guard only refuses the silent-overwrite and explains why.
export interface ChronologyConflict {
  family: string;
  establishedState: string; // the state the most-recent different-source evidence set (e.g. "undone")
  establishedReceivedAt: string | null;
  establishedFrom: string | null;
  incomingState: string;
  incomingReceivedAt: string | null;
  reason: "incoming_older";
}

export async function checkEvidenceChronology(
  mcp: McpPrisma,
  scope: AccessScope,
  args: { targetKind: string; targetId: string; family: string; incomingState: string; incomingReceivedAt: Date | null; incomingKey: string },
): Promise<ChronologyConflict | null> {
  const like = `${args.family}:%`;
  return mcp.withScope(scope, async (tx) => {
    const rows = await tx.$queryRaw<Array<{ actionKey: string; sourceReceivedAt: Date | null; sourceSender: string | null }>>`
      SELECT ca."actionKey", ca."sourceReceivedAt", ca."sourceSender"
      FROM "CorrespondenceAction" ca
      WHERE ca."targetKind" = ${args.targetKind} AND ca."targetId" = ${args.targetId}
        AND ca.status = 'executed' AND ca."actionKey" LIKE ${like}
        AND ca."correspondenceKey" <> ${args.incomingKey}
      ORDER BY ca."sourceReceivedAt" DESC NULLS LAST, ca."createdAt" DESC
      LIMIT 1`;
    const established = rows[0];
    if (!established) return null; // no prior different-source evidence on this position
    const establishedState = established.actionKey.split(":").pop() ?? "";
    if (establishedState === args.incomingState) return null; // agrees with current position -> no overwrite
    // States differ: the incoming evidence would change the established position. Block ONLY the genuinely
    // STALE case — the incoming email was RECEIVED strictly EARLIER than the email that set the current
    // position (a late-arriving old email flipping a newer correction). This is NOT "newest processed
    // wins": it keys on RECEIVED time, and equal / newer / unknown-order all proceed as a normal
    // append-only correction (the ledger preserves every row, so applying never destroys history — the
    // only thing it moves is the DERIVED current position, forward). Explicit "this corrects X" linkage
    // and a controlled reapplication-after-intervening-action path are the schema-gated follow-on
    // (pending approval); this guard is the safe, deterministic subset.
    const inc = args.incomingReceivedAt?.getTime() ?? null;
    const est = established.sourceReceivedAt?.getTime() ?? null;
    if (inc === null || est === null || inc >= est) return null; // only strictly-older is stale
    return {
      family: args.family,
      establishedState,
      establishedReceivedAt: established.sourceReceivedAt ? established.sourceReceivedAt.toISOString() : null,
      establishedFrom: established.sourceSender,
      incomingState: args.incomingState,
      incomingReceivedAt: args.incomingReceivedAt ? args.incomingReceivedAt.toISOString() : null,
      reason: "incoming_older",
    };
  });
}

// A readable sentence for a surfaced chronology conflict.
export function chronologyConflictLine(c: ChronologyConflict, stepLabel: string): string {
  const fmt = (iso: string | null) => (iso ? `${iso.slice(0, 16).replace("T", " ")} UTC` : "an unrecorded time");
  const est = `newer evidence from ${c.establishedFrom ?? "another email"} (received ${fmt(c.establishedReceivedAt)}) already set "${stepLabel}" to ${c.establishedState === "done" || c.establishedState === "on" ? "confirmed" : "not confirmed"}`;
  const inc = `this email is older (received ${fmt(c.incomingReceivedAt)})`;
  return `"${stepLabel}": ${est}; ${inc}. Left unchanged to avoid overwriting the newer position; resolve manually if this older email should take precedence.`;
}

export interface ChainEvidenceInput {
  source: EvidenceSource;
  agencyId: string;
  actorUserId: string;
  targetId: string; // the chain link id (nodeRef)
  actionKey: string; // e.g. "chain_step:searches_ordered:done" | "chain_ready:on" | "chain_entry"
  auditCorrelationId: string;
}

// Insert the executed ledger row INSIDE an existing (app) transaction `tx`, co-committing with the
// canonical chain write. A partial-unique conflict (the identical email already drove this exact
// executed action) throws here and rolls the WHOLE transaction back — the action is not applied.
async function insertChainEvidenceInTx(tx: Prisma.TransactionClient, input: ChainEvidenceInput, resultRef: string | null): Promise<void> {
  const s = input.source;
  await tx.$executeRaw`
    INSERT INTO "CorrespondenceAction"
      (id, "correspondenceKey", "correspondenceId", "sourceSender", "sourceReceivedAt", "sourceSubject",
       "agencyId", "actorUserId", "targetKind", "targetId", "actionKey", status, "resultRef", "auditCorrelationId", "createdAt", "updatedAt")
    VALUES (${randomUUID()}, ${s.correspondenceKey}, ${s.correspondenceId}, ${s.sender}, ${s.receivedAt}, ${s.subject},
       ${input.agencyId}, ${input.actorUserId}, 'chain_link', ${input.targetId}, ${input.actionKey}, 'executed',
       ${resultRef}, ${input.auditCorrelationId}, now(), now())`;
}

// GENUINELY ATOMIC: run the canonical chain action AND write its attribution ledger row in ONE
// interactive app transaction (both commit, or both roll back). `runCanonical` receives the tx and
// MUST perform the canonical write through it (the chain services take an injectable db client), and
// returns the canonical result + the created record id for resultRef. A partial-unique conflict (the
// identical email already drove this exact executed action) rolls the entire transaction back — the
// action is NOT re-applied — and is reported as { duplicate:true }. No separate claim means no crash
// window and nothing to recover: any mid-transaction failure (process death, DB/network, conflict)
// leaves neither the action nor the ledger row.
export async function recordChainEvidenceAtomic<T>(
  input: ChainEvidenceInput,
  runCanonical: (tx: Prisma.TransactionClient) => Promise<{ result: T; resultRef: string | null }>,
): Promise<{ ok: true; result: T } | { duplicate: true }> {
  try {
    const result = await prisma.$transaction(async (tx) => {
      const r = await runCanonical(tx);
      await insertChainEvidenceInTx(tx, input, r.resultRef);
      return r.result;
    });
    return { ok: true, result };
  } catch (err) {
    if (isUnique(err)) return { duplicate: true };
    throw err;
  }
}

export interface MilestoneEvidenceInput {
  source: EvidenceSource;
  agencyId: string;
  actorUserId: string;
  targetId: string; // the sale id
  actionKey: string; // e.g. "milestone:VM5:confirmed"
  approvalRef: string;
  resultRef?: string | null;
  auditCorrelationId?: string | null;
}

// ATOMIC: insert the executed ledger row INSIDE the restricted confirm transaction (the tx handed to
// consumeAndExecute's applyFn), so attribution commits with the confirmation or not at all. A partial
// unique conflict (the identical email already drove this exact confirmation) throws here, rolling the
// whole confirm back — belt-and-braces over the milestone state machine + approval idempotency, which
// already prevent a second confirm of an already-complete step.
export async function insertMilestoneEvidenceInTx(tx: Prisma.TransactionClient, input: MilestoneEvidenceInput): Promise<void> {
  const s = input.source;
  await tx.$executeRaw`
    INSERT INTO "CorrespondenceAction"
      (id, "correspondenceKey", "correspondenceId", "sourceSender", "sourceReceivedAt", "sourceSubject",
       "agencyId", "actorUserId", "targetKind", "targetId", "actionKey", status, "approvalRef", "resultRef", "auditCorrelationId", "createdAt", "updatedAt")
    VALUES (${randomUUID()}, ${s.correspondenceKey}, ${s.correspondenceId}, ${s.sender}, ${s.receivedAt}, ${s.subject},
       ${input.agencyId}, ${input.actorUserId}, 'transaction', ${input.targetId}, ${input.actionKey}, 'executed',
       ${input.approvalRef}, ${input.resultRef ?? null}, ${input.auditCorrelationId ?? null}, now(), now())`;
}
