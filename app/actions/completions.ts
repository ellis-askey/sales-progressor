"use server";

// Quick-confirm "Mark completed" for the /agent/completions page.
//
// Reuses the EXACT mechanism the milestone row's reconciliation drawer uses —
// no new business logic. It sweeps any earlier un-ticked steps closed, confirms
// completion (VM20, which auto-completes its bilateral partner PM27), syncs the
// completion date, flips the file to "completed", and fires the usual
// completion notifications. Scope is re-derived from the session inside those
// actions, so this is permission-safe.

import { roundScopedOR } from "@/lib/services/round-scope";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { getExchangeReconciliationList, confirmExchangeReconciliationAction } from "@/app/actions/milestones";
import { toUKDateStr } from "@/lib/utils";

export type CompleteFileResult =
  | { ok: true }
  | { ok: false; error: string; reason?: "already_completed" | "invalid_date" | "changed"; currentCompletionDate?: string | null };

// Completion-day: mark (or un-mark) the keys released to the buyer. Scope-checked.
export async function setKeysReleasedAction(transactionId: string, released: boolean): Promise<{ ok: boolean }> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id:true, status:true, completionDate:true, activeBuyerRoundId:true },
  });
  if (!tx) throw new Error("Transaction not found");
  // Only the same two surfaces as the diary: completed files and exchanged sales due today.
  const completed = tx.status === "completed";
  if (!completed && (tx.status !== "active" || !tx.completionDate ||
    toUKDateStr(tx.completionDate) !== toUKDateStr(new Date()))) throw Error("Refresh the completion schedule.");
  const result = await prisma.propertyTransaction.updateMany({
    where: { AND: [scopeOwnershipWhere(scope, transactionId), {
      status: tx.status, activeBuyerRoundId: tx.activeBuyerRoundId, completionDate: tx.completionDate,
      ...(completed ? {} : { milestoneCompletions:{ some:{ state:"complete" as const,
        milestoneDefinition:{code:{in:["VM19","PM26"]}},
        OR:roundScopedOR(tx.activeBuyerRoundId ? [tx.activeBuyerRoundId] : [])
      }}}),
    }] },
    data:{ keysReleasedAt: released ? new Date() : null },
  });
  if (!result.count) throw Error("Refresh the completion schedule.");
  revalidatePath("/agent/completions");
  return { ok: true };
}

export async function completeFileAction(
  transactionId: string,
  dateStr: string,
  opts?: { expectedScheduledDateIso?: string | null },
): Promise<CompleteFileResult> {
  if (!dateStr) return { ok: false, error: "Pick a completion date first." };

  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, status: true, exchangedAt: true, completionDate: true },
  });
  if (!tx) return { ok: false, error: "You don't have access to this file." };

  // 1.4: the file must still be in the state the agent opened. If someone else
  // already completed it, or moved its scheduled date, say so rather than silently
  // overwriting their work.
  if (tx.status === "completed") {
    return { ok: false, reason: "already_completed", error: "This sale has already been completed." };
  }
  if (opts && "expectedScheduledDateIso" in opts) {
    const current = tx.completionDate ? toUKDateStr(tx.completionDate) : null;
    const expected = opts.expectedScheduledDateIso ? toUKDateStr(new Date(opts.expectedScheduledDateIso)) : null;
    if (current !== expected) {
      return { ok: false, reason: "changed", currentCompletionDate: current, error: "The completion date changed since you opened this file." };
    }
  }

  // 1.3: an ACTUAL completion can't be in the future, and can't precede exchange
  // (same-day exchange and completion is allowed). YYYY-MM-DD compares chronologically.
  const todayUK = toUKDateStr(new Date());
  if (dateStr > todayUK) {
    return { ok: false, reason: "invalid_date", error: "A completion date can't be in the future." };
  }
  if (tx.exchangedAt) {
    const exchangeUK = toUKDateStr(tx.exchangedAt);
    if (dateStr < exchangeUK) {
      const shown = new Date(exchangeUK + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
      return { ok: false, reason: "invalid_date", error: `Completion can't be before exchange (${shown}).` };
    }
  }

  const def = await prisma.milestoneDefinition.findFirst({ where: { code: "VM20" }, select: { id: true } });
  if (!def) return { ok: false, error: "Completion milestone not found." };

  try {
    // Any earlier steps still un-ticked get tied off (dated null — we don't
    // invent dates for steps we don't have; completion itself is dated).
    const { outstanding } = await getExchangeReconciliationList({ transactionId, milestoneDefinitionId: def.id });
    const outstandingIds = outstanding.map((o) => o.id);

    await confirmExchangeReconciliationAction({
      transactionId,
      milestoneDefinitionId: def.id,
      eventDate: dateStr,
      outstandingIds,
      outstandingDates: {},
    });
    revalidatePath("/agent/completions");
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Could not complete this file.";
    // Don't leak internals to the UI.
    return { ok: false, error: msg.includes("not found") ? "You don't have access to this file." : "Could not complete this file. Try again." };
  }
}
