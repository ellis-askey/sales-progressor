// lib/services/mcp-comm-record.ts
//
// PRIVILEGED (app-layer) recorder that turns an MCP-originated OutboundEmailQueue row into a
// canonical correspondence record via `createCommunicationRecord` — so an MCP email appears in
// activity/history and INHERITS the canonical downstream effects (chase advance when a
// chaseTaskId is bound → applyChaseToTask bumps chaseCount/lastChasedAt + advances the
// ReminderLog; last-activity touch), exactly like a native TSP email action. It is NOT a
// parallel implementation — it calls the same canonical service the native interfaces use.
//
// DECOUPLED from delivery: the correspondence is recorded at EXECUTION; the queue row's
// delivery is held separately (ADR-021 interception) and the record carries no sent/delivered
// state until the drain actually sends — so an intercepted email is recorded as queued, never
// as sent/delivered.
//
// Idempotent via OutboundEmailQueue.outboundMessageId: re-running for the same row (the inline
// call at execution AND the drain's recovery sweep) never double-records. No duplicate
// correspondence/chase on retry is ALSO guaranteed upstream by the approval's one-time gate
// (consumeAndExecute) + the queue's @@unique([emailType, sourceId, recipientContactId]).
//
// Lives OUTSIDE lib/mcp/** (privileged), like the confirmation-effects runner: the restricted
// tsp_mcp role is SELECT-only on OutboundMessage, so recording MUST be privileged. Scope is
// re-validated inside createCommunicationRecord (scopeOwnershipWhere) as defence-in-depth.

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { AccessScope } from "@/lib/security/access-scope";
import { createCommunicationRecord } from "@/lib/services/comms";

interface McpQueuePayload {
  mcp?: boolean;
  body?: string;
  subject?: string;
  mcpSaleId?: string;
  mcpActorUserId?: string;
  mcpChaseTaskId?: string | null;
}

export interface McpCorrespondenceResult {
  outboundMessageId: string;
  /** True ONLY when THIS call created the record (so a chase was advanced exactly once here). */
  created: boolean;
  /** True ONLY when THIS call actually advanced a bound chase — the real persisted outcome. */
  chaseAdvanced: boolean;
}

/**
 * Ensure the canonical correspondence exists for one MCP queue row. Idempotent + safe to call
 * inline (at execution) and from the drain (recovery), and under concurrency. Returns the result,
 * or null when it was not an MCP comm row it can record (delivery intent stays on the queue row).
 *
 * CLAIM-FIRST exactly-once: the record's PK is pre-generated and the queue row is atomically
 * claimed with it (`outboundMessageId` null → id) BEFORE the record is created. Only the single
 * claim winner creates the record and runs its ONE-TIME chase advance (applyChaseToTask lives
 * inside createCommunicationRecord); the inline call, the hourly drain recovery and any concurrent
 * caller converge on that winner — losers no-op. So a chase can NEVER advance twice. Crash-safe:
 * if the record write fails, the claim is reverted ONLY when no record was persisted, so recovery
 * retries without ever double-advancing a chase or leaving a dangling link.
 */
export async function ensureMcpCorrespondence(queueRowId: string): Promise<McpCorrespondenceResult | null> {
  const row = await prisma.outboundEmailQueue.findUnique({
    where: { id: queueRowId },
    select: { id: true, outboundMessageId: true, recipientContactId: true, payload: true },
  });
  if (!row) return null;
  if (row.outboundMessageId) return { outboundMessageId: row.outboundMessageId, created: false, chaseAdvanced: false }; // already recorded
  const p = (row.payload ?? {}) as McpQueuePayload;
  if (!p.mcp || !p.mcpSaleId || !p.mcpActorUserId || !row.recipientContactId) return null;

  // Atomically CLAIM the row with a pre-generated record id. Concurrency-safe: two callers both
  // issue UPDATE … WHERE outboundMessageId IS NULL; Postgres row-locks, and the loser re-evaluates
  // its predicate against the now-claimed row → 0 rows → no-op. Exactly one winner proceeds.
  const recordId = randomUUID();
  const claim = await prisma.outboundEmailQueue.updateMany({ where: { id: row.id, outboundMessageId: null }, data: { outboundMessageId: recordId } });
  if (claim.count === 0) {
    const again = await prisma.outboundEmailQueue.findUnique({ where: { id: row.id }, select: { outboundMessageId: true } });
    return again?.outboundMessageId ? { outboundMessageId: again.outboundMessageId, created: false, chaseAdvanced: false } : null;
  }

  // The sale's agency → the scope createCommunicationRecord re-validates (ownership was already
  // enforced under tsp_mcp at approval time; this is belt-and-braces on the privileged write).
  const sale = await prisma.propertyTransaction.findUnique({ where: { id: p.mcpSaleId }, select: { agencyId: true } });
  if (!sale?.agencyId) {
    await prisma.outboundEmailQueue.updateMany({ where: { id: row.id, outboundMessageId: recordId }, data: { outboundMessageId: null } }).catch(() => {});
    return null;
  }
  const scope = { kind: "agency", agencyIds: [sale.agencyId] } as AccessScope;
  const actor = await prisma.user.findUnique({ where: { id: p.mcpActorUserId }, select: { role: true } });
  const chaseTaskId = p.mcpChaseTaskId ?? undefined;

  try {
    const record = await createCommunicationRecord({
      id: recordId, // use the CLAIMED id, so the row ⇄ record link is already in place
      status: "queued", // handed to the outbound queue + HELD; NOT sent/delivered at record time
      transactionId: p.mcpSaleId,
      type: "outbound",
      method: "email",
      contactIds: [row.recipientContactId],
      content: p.body ?? "",
      visibleToClient: false,
      createdById: p.mcpActorUserId,
      createdByRole: actor?.role ?? null,
      scope,
      // Chase downstream effects (applyChaseToTask) fire ONLY for a genuine chase (a bound
      // chaseTaskId). A bespoke/milestone-coverage email carries no chaseTaskId → no chase
      // advance, matching native semantics (do not advance a chase because of a milestone ref).
      chaseTaskId,
    });
    // Subject isn't part of createCommunicationRecord's input — set it on the record.
    if (p.subject) await prisma.outboundMessage.update({ where: { id: record.id }, data: { subject: p.subject } }).catch(() => {});
    return { outboundMessageId: record.id, created: true, chaseAdvanced: !!chaseTaskId };
  } catch (err) {
    // Revert the claim ONLY if no record persisted (crash between claim and create) so the drain
    // recovery retries. If the record DID persist (a later step threw), keep the claim — never
    // re-run, so the chase can't advance twice; report conservatively (created, chase unknown→false).
    const persisted = await prisma.outboundMessage.findUnique({ where: { id: recordId }, select: { id: true } }).catch(() => null);
    if (!persisted) {
      await prisma.outboundEmailQueue.updateMany({ where: { id: row.id, outboundMessageId: recordId }, data: { outboundMessageId: null } }).catch(() => {});
      console.log(`[MCP_COMM_RECORD] reverted claim (no record) queueRow=${row.id}: ${(err as Error).message}`);
      return null;
    }
    console.log(`[MCP_COMM_RECORD] record persisted but post-step failed queueRow=${row.id}: ${(err as Error).message}`);
    return { outboundMessageId: recordId, created: true, chaseAdvanced: false };
  }
}
