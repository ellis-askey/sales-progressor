import type { OutboundEmailQueue, Prisma } from "@prisma/client";

// Keep both delivery workers and the manual file-level flush on the same
// release check. Unmarked TSP messages retain their existing path.
export function isReviewedRetry(row: Pick<OutboundEmailQueue, "payload">) {
  return !!row.payload && typeof row.payload === "object" && "mcpRetry" in row.payload;
}

export async function releaseReviewedRetry(row: OutboundEmailQueue) {
  if (!isReviewedRetry(row)) return true;
  const { reviewedRetryAllowed } = await import("@/lib/services/mcp-mail-retry");
  if (await reviewedRetryAllowed(row)) return true;
  // A stale retry must neither occupy a worker slot indefinitely nor come
  // back to life if a pause is lifted. Keep a truthful, unsent history entry.
  const { prisma } = await import("@/lib/prisma");
  await prisma.outboundEmailQueue.updateMany({
    where: { id: row.id, sentAt: null, errorAt: null, editedAt: row.editedAt, scheduledFor: row.scheduledFor,
      payload: { equals: row.payload as Prisma.InputJsonValue } },
    data: { errorAt: new Date(), errorMessage: "suppressed:retry_changed" },
  });
  return false;
}

export async function releasableMessages(rows: OutboundEmailQueue[]) {
  if (!rows.some(isReviewedRetry)) return rows;
  const allowed: OutboundEmailQueue[] = [];
  for (const row of rows) {
    if (await releaseReviewedRetry(row)) allowed.push(row);
  }
  return allowed;
}
