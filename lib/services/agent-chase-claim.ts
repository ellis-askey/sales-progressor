import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { hashPayload } from "@/lib/mcp/actions/approval";

type Store = Pick<Prisma.TransactionClient, "mcpIdempotencyKey">;

// Both TSP buttons and approved assistant actions compete for the same link
// and previous chase. A later, explicitly confirmed resend has a new stamp.
export async function claimAgentChase(db: Store, link: string, last: Date | null,
  actorUserId: string, agencyId: string) {
  const claim = { id: randomUUID(), key: "agent-chase:" + hashPayload([link, last]), actorUserId, agencyId };
  const reserved = await db.mcpIdempotencyKey.createMany({ data: [claim], skipDuplicates: true });
  return reserved.count === 1 ? claim : null;
}
