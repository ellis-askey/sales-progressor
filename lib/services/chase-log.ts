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