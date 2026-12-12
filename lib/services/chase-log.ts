import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { scopeChaseTaskWhere, scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";

export function scopedChaseTask(transactionId: string, taskId: string, scope: AccessScope, db: Prisma.TransactionClient = prisma) {
  return db.chaseTask.findFirst({
    where: { AND: [
      scopeChaseTaskWhere(scope, taskId),
      { transactionId, transaction: scopeOwnershipWhere(scope, transactionId), reminderLog: { transactionId } },
    ] },
    select: { chaseCount: true, reminderLog: { select: { reminderRule: { select: { targetMilestoneCode: true } } } } },
  });
}

// Hash the client operation in an actor, sale and task namespace. The existing
// OutboundMessage primary key is the persistent uniqueness constraint.
export function chaseRecordId(actor: string, transactionId: string, taskId: string, operationId: string) {
  return "chase_" + createHash("sha256").update(JSON.stringify([actor, transactionId, taskId, operationId])).digest("hex");
}

// Deterministic id for the EMAIL SEND claim (the OutboundMessage email-mirror
// row). Distinct "chasesend_" namespace from chaseRecordId ("chase_") so the send
// claim and the comm-log row never collide on the PK for the same operation. A
// send can cover a multi-step "Chase all", so it hashes the SORTED task-id array
// (order-independent). The OutboundMessage primary key is the uniqueness
// constraint that makes claim-before-send idempotent across retries / tabs /
// devices. Actor is the server-resolved session id, never a client value.
export function chaseSendId(actor: string, transactionId: string, taskIds: string[], operationId: string) {
  return "chasesend_" + createHash("sha256").update(JSON.stringify([actor, transactionId, [...taskIds].sort(), operationId])).digest("hex");
}

export async function commitChaseLog<T>(write: (db: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(write, { isolationLevel: "Serializable" });
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
      if (attempt >= 3 || (code !== "P2034" && code !== "P2002")) throw error;
    }
  }
}