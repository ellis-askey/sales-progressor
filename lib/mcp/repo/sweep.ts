// lib/mcp/repo/sweep.ts
//
// Keyset-paginated whole-book sweep for the MCP agency-wide reads, where EACH chunk runs
// in its OWN short scoped transaction (the RLS GUCs are re-applied per chunk by
// mcp.withScope). This is deliberate:
//   • Prisma interactive transactions have a 5s default timeout. A whole-book sweep of a
//     large live portfolio inside ONE withScope would exceed it (observed: a 10.5k-file
//     pipeline sweep hit 8.2s and the transaction expired). Per-chunk transactions keep
//     every transaction well under the cap regardless of portfolio size.
//   • It RELEASES the restricted tsp_mcp connection between chunks instead of pinning it
//     for the whole sweep — kinder to the restricted-role connection pool under concurrent
//     MCP usage (the concurrency dimension of the scalability model).
// Ordering is by id asc (keyset, no OFFSET), which is stable under concurrent writes. The
// counters `onPage` accumulates are OPERATIONAL (a triage snapshot), not a single-txn
// consistent snapshot — acceptable here, exactly as the app's own pipeline reads are not a
// single snapshot. Per-chunk memory + query size stay bounded (page <= SWEEP_CHUNK; child
// reads inside onPage are IN (<= page ids)).

import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";

export const SWEEP_CHUNK = 500;

export async function sweepByChunks<T extends { id: string }>(
  mcp: McpPrisma,
  scope: AccessScope,
  fetchPage: (tx: Prisma.TransactionClient, afterId: string | null, take: number) => Promise<T[]>,
  onPage: (tx: Prisma.TransactionClient, rows: T[]) => Promise<void> | void,
): Promise<void> {
  let after: string | null = null;
  for (;;) {
    const page = await mcp.withScope(scope, async (tx) => {
      const rows = await fetchPage(tx, after, SWEEP_CHUNK);
      if (rows.length > 0) await onPage(tx, rows);
      return rows;
    });
    if (page.length < SWEEP_CHUNK) break;
    after = page[page.length - 1].id;
  }
}
