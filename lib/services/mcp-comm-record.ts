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

/**
 * Ensure the canonical correspondence exists for one MCP queue row. Idempotent + safe to call
 * inline (at execution) and from the drain (recovery). Returns the OutboundMessage id, or null
 * when it was not an MCP comm row it can record (delivery intent stays on the queue row).
 */
export async function ensureMcpCorrespondence(queueRowId: string): Promise<string | null> {
  const row = await prisma.outboundEmailQueue.findUnique({
    where: { id: queueRowId },
    select: { id: true, outboundMessageId: true, recipientContactId: true, payload: true },
  });
  if (!row) return null;
  if (row.outboundMessageId) return row.outboundMessageId; // already recorded (idempotent)
  const p = (row.payload ?? {}) as McpQueuePayload;
  if (!p.mcp || !p.mcpSaleId || !p.mcpActorUserId || !row.recipientContactId) return null;

  // The sale's agency → the scope createCommunicationRecord re-validates (ownership was already
  // enforced under tsp_mcp at approval time; this is belt-and-braces on the privileged write).
  const sale = await prisma.propertyTransaction.findUnique({ where: { id: p.mcpSaleId }, select: { agencyId: true } });
  if (!sale?.agencyId) return null;
  const scope = { kind: "agency", agencyIds: [sale.agencyId] } as AccessScope;
  const actor = await prisma.user.findUnique({ where: { id: p.mcpActorUserId }, select: { role: true } });

  try {
    const record = await createCommunicationRecord({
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
      chaseTaskId: p.mcpChaseTaskId ?? undefined,
    });
    // Subject isn't part of createCommunicationRecord's input — set it on the record.
    if (p.subject) await prisma.outboundMessage.update({ where: { id: record.id }, data: { subject: p.subject } }).catch(() => {});
    // Link the queue row ⇄ the correspondence (single-winner: only if still unlinked). If a
    // concurrent caller linked first, our record is a duplicate — remove it + return theirs.
    const link = await prisma.outboundEmailQueue.updateMany({ where: { id: row.id, outboundMessageId: null }, data: { outboundMessageId: record.id } });
    if (link.count === 0) {
      await prisma.outboundMessage.delete({ where: { id: record.id } }).catch(() => {});
      const again = await prisma.outboundEmailQueue.findUnique({ where: { id: row.id }, select: { outboundMessageId: true } });
      return again?.outboundMessageId ?? null;
    }
    return record.id;
  } catch (err) {
    // Delivery intent is preserved on the queue row; the drain's recovery sweep retries this.
    console.log(`[MCP_COMM_RECORD] failed queueRow=${row.id}: ${(err as Error).message}`);
    return null;
  }
}
