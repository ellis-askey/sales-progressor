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
  sender: string | null;
  receivedAt: Date | null;
  subject: string | null;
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
    const rows = await tx.$queryRaw<Array<{ id: string; recipientEmail: string | null; subject: string | null; providerWebhookData: unknown }>>`
      SELECT id, "recipientEmail", subject, "providerWebhookData"
      FROM "OutboundMessage" WHERE id = ${correspondenceRef} AND type::text = 'inbound' LIMIT 1`;
    const r = rows[0];
    if (!r) return null;
    const received = (r.providerWebhookData as { receivedDateTime?: string } | null)?.receivedDateTime;
    return {
      correspondenceKey: r.id,
      correspondenceId: r.id,
      sender: r.recipientEmail, // inbound convention: recipientEmail holds the SENDER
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
  const when = source.receivedAt ? `, received ${source.receivedAt.toISOString().slice(0, 10)}` : "";
  return `Attributed to ${from}${subj}${when}.`;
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
