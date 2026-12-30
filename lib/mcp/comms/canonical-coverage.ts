// lib/mcp/comms/canonical-coverage.ts
//
// I-6: per-recipient, per-milestone communication COVERAGE derived from the REAL
// OutboundEmailQueue delivery state (reconciled by the existing SendGrid webhook —
// no new polling). Drives the short-vs-full notification rule. Honours the founder's
// rule that failed / unknown / merely-ACCEPTED communications are NOT confirmed
// delivery: only a webhook `deliveredAt` is "confirmed"; a `sentAt` (handed to the
// provider) is "accepted" (pending — hold, don't shorten); a bounce/block is
// "failed". Evaluated independently per recipient contact.

import { withheldReason } from "@/lib/email/queue-delivery";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { commSourceId, commEmailType } from "@/lib/mcp/comms/canonical-send";

export type CanonicalCoverageState = "none" | "accepted" | "confirmed" | "failed";

export async function canonicalCoverageState(
  mcp: McpPrisma,
  scope: AccessScope,
  saleId: string,
  recipientContactId: string,
  milestoneCode: string,
): Promise<CanonicalCoverageState> {
  return mcp.withScope(scope, async (tx) => {
    const row = await tx.outboundEmailQueue.findFirst({
      // Coverage identity is (recipient + milestone), SEPARATE from a communication's dedup
      // identity. Match the LEGACY/automatic deterministic sourceId `${saleId}:${code}` OR a
      // user-initiated send that tags the milestone in its payload (its sourceId is now the
      // per-approval identity, so it would no longer match by sourceId). recipientContactId pins
      // both the sale and the recipient (a contact belongs to exactly one sale), preserving
      // recipient isolation and historical compatibility.
      where: {
        emailType: commEmailType(milestoneCode),
        recipientContactId,
        OR: [
          { sourceId: commSourceId(saleId, milestoneCode) },
          { payload: { path: ["milestoneCode"], equals: milestoneCode } },
        ],
      },
      orderBy: { createdAt: "desc" },
      select: { errorMessage: true, sentAt: true, deliveredAt: true, bouncedAt: true, blockedAt: true },
    });
    if (!row || withheldReason(row.errorMessage)) return "none";
    if (row.deliveredAt) return "confirmed"; // webhook-confirmed delivery — the ONLY "confirmed"
    if (row.bouncedAt || row.blockedAt) return "failed";
    // queued (not yet sent) OR sent-but-not-yet-delivered: accepted, NOT confirmed —
    // hold the milestone notification (bounded fallback), never shorten on this.
    return "accepted";
  });
}
