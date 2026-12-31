import { z } from "zod";
import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { touchLastActivity } from "@/lib/services/activity";
import { hashPayload } from "@/lib/mcp/actions/persistence";

const part = z.string().trim();
export const addressChange = z.object({
  street: part.min(1), town: part, postcode: part,
}).strict().describe("Complete replacement address. Keep every part that should remain. Use an empty string only to clear the town or postcode.");
export const feeChange = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("fixed"), pounds: z.number().positive().max(21474836.47).multipleOf(0.01), vatInclusive: z.boolean() }).strict(),
  z.object({ kind: z.literal("percentage"), percent: z.number().positive().max(100), vatInclusive: z.boolean() }).strict(),
  z.object({ kind: z.literal("clear") }).strict(),
]).describe("Selling agent fee only. Enter pounds or a percentage with the agreed VAT setting, or explicitly clear the fee.");

type Address = z.infer<typeof addressChange>;
type Fee = z.infer<typeof feeChange>;
type Tx = Prisma.TransactionClient;
type FeeRecord = { agentFeeAmount: number | null; agentFeePercent: Prisma.Decimal | number | null; agentFeeIsVatInclusive: boolean | null };

function feeText(fee: FeeRecord) {
  if (fee.agentFeeAmount === null && fee.agentFeePercent === null) return "No fee recorded";
  const value = fee.agentFeeAmount != null ? "£" + (fee.agentFeeAmount / 100).toFixed(2) : Number(fee.agentFeePercent) + "%";
  return value + (fee.agentFeeIsVatInclusive == null ? " (VAT setting missing)" : fee.agentFeeIsVatInclusive ? " including VAT" : " plus VAT");
}

// Agency sales staff can record the agency's own fee. The director-only
// referral ledger and the progression company's invoices are separate.
async function readAgentFee(tx: Tx, scope: AccessScope, userId: string, ref: string) {
  if (scope.kind !== "agency" || !scope.mcpFile || scope.mcpFile.id !== userId) return null;
  const who = await tx.user.findFirst({ where: { id: userId, deactivatedAt: null, role: { in: ["director", "negotiator"] } },
    select: { agencyId: true } });
  if (!who?.agencyId) return null;
  return tx.propertyTransaction.findFirst({
    where: { AND: [scopeOwnershipWhere(scope, ref), { agencyId: who.agencyId }] },
    select: { agentFeeAmount: true, agentFeePercent: true, agentFeeIsVatInclusive: true },
  });
}

export async function describeAgentFee(tx: Tx, scope: AccessScope, userId: string, ref: string) {
  const fee = await readAgentFee(tx, scope, userId, ref);
  return fee ? { agentFee: feeText(fee) } : {};
}

// Mirrors the address editor and AgentFeeInline. One reviewed change per
// approval. Rebuild under the restricted actor and consume in the same write.
export async function fileChangePlan(tx: Tx, scope: AccessScope, userId: string, ref: string, address?: Address, fee?: Fee) {
  if (!!address === !!fee) return null;
  const file = await tx.propertyTransaction.findFirst({ where: scopeOwnershipWhere(scope, ref),
    select: { propertyAddress: true, purchasePrice: true, activeBuyerRoundId: true, status: true, updatedAt: true } });
  if (!file) return null;
  const old = fee ? await readAgentFee(tx, scope, userId, ref) : null;
  if (fee && !old) return null;
  const newAddress = address && [address.street.trim(), address.town.trim(), address.postcode.trim()].filter(Boolean).join(", ");
  const nextFee = fee && {
    agentFeeAmount: fee.kind === "fixed" ? Math.round(fee.pounds * 100) : null,
    agentFeePercent: fee.kind === "percentage" ? fee.percent : null,
    agentFeeIsVatInclusive: fee.kind === "clear" ? old!.agentFeeIsVatInclusive : fee.vatInclusive,
  };
  const current = old ? feeText(old) : file.propertyAddress;
  const proposed = nextFee ? feeText(nextFee) : newAddress!;
  if (!proposed || current === proposed) return null;
  const data = nextFee ?? { propertyAddress: newAddress! };
  const heading = nextFee ? "Change the selling agent fee" : "Correct the property address";
  const rows = [{ label: "Sale", value: file.propertyAddress }, { label: "Current", value: current }, { label: "Proposed", value: proposed }];
  if (nextFee) rows.push({ label: "Effect", value: "Changes the fee on this sale. No invoice, payment or referral changes." });
  const version = hashPayload({ ...file, updatedAt: file.updatedAt.toISOString(), old });
  return {
    display: { kind: "generic" as const, heading, rows },
    stateVersion: version, payloadHash: hashPayload({ kind: nextFee ? "agentFee" : "address", data }),
    apply: async () => {
      const saved = await tx.propertyTransaction.updateMany({
        where: { AND: [scopeOwnershipWhere(scope, ref), { updatedAt: file.updatedAt }] }, data,
      });
      if (saved.count !== 1) throw new Error("The sale changed. Review it again.");
      await tx.outboundMessage.create({ data: { transactionId: ref, type: "internal_note", contactIds: [], isAuditNote: true,
        createdById: userId, content: nextFee ? "Agent fee updated." : `Property address updated to ${newAddress}.` }, select: { id: true } });
      await touchLastActivity(ref, tx);
    },
  };
}
