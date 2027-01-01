import "server-only";
import type { Prisma, WithdrawalReason } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { consumeApprovalOnTx, hashPayload } from "@/lib/mcp/actions/persistence";
import { changeStatusFlow, CHAIN_CASCADE_RULES } from "@/lib/services/sale-status";
import { getMcpDeliveryMode } from "@/lib/services/mcp-controls";
import { forRound, milestoneScopeWhere } from "@/lib/services/milestone-scope";
import { findNearestClaimedLink } from "@/lib/chain/withdrawal";
import { displayChainPosition } from "@/lib/chain/positions";

export type StatusRequest = {
  saleRef: string;
  operation: "hold" | "withdraw" | "resume";
  reason?: string;
  withdrawalReason?: WithdrawalReason;
  returnDate?: string;
};

function refuse(message: string): never { throw new StatusRefusal(message); }
export class StatusRefusal extends Error {}

const reasonLabels: Record<WithdrawalReason, string> = {
  BUYER_WITHDREW: "Buyer withdrew", SELLER_WITHDREW: "Seller withdrew",
  CHAIN_COLLAPSE_ABOVE: "Chain collapsed above", OTHER: "Other",
};

async function inspect(db: Prisma.TransactionClient, scope: AccessScope, request: StatusRequest, live: boolean, lock = false) {
  const { operation, saleRef: id, reason, returnDate, withdrawalReason } = request;
  const where = scopeOwnershipWhere(scope, id);
  if (lock) {
    if (!await db.propertyTransaction.findFirst({ where, select: { id: true } })) refuse("Sale unavailable.");
    await db.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${id} FOR UPDATE`;
  }
  const sale = await db.propertyTransaction.findFirst({ where, select: {
    id: true, agencyId: true, status: true, exchangedAt: true, activeBuyerRoundId: true, propertyAddress: true,
    updatedAt: true, withdrawnAt: true, chainLinkId: true, assignedUserId: true, progressionBusinessId: true,
  } });
  if (!sale) refuse("This sale is unavailable.");
  if (sale.exchangedAt || !sale.activeBuyerRoundId) refuse("Check the exchange and buyer details in the app before changing status.");
  const from = sale.status;
  if (operation === "hold" ? from !== "active" : operation === "resume" ? from !== "on_hold" && from !== "withdrawn" : from !== "active" && from !== "on_hold")
    refuse("This change does not apply to the current sale status.");
  if (operation === "withdraw" && sale.chainLinkId && !withdrawalReason) refuse("Choose the withdrawal reason so the correct neighbours can be identified.");
  if (operation !== "withdraw" && withdrawalReason) refuse("Only a withdrawal needs a withdrawal reason.");
  if (operation !== "hold" && returnDate) refuse("Only a hold needs a return date.");
  if (operation === "resume" && reason) refuse("A resume does not record a reason. Add a separate note if needed.");
  if (returnDate && (!/^\d{4}-\d{2}-\d{2}$/.test(returnDate) || !Number.isFinite(Date.parse(returnDate)) || new Date(returnDate).toISOString().slice(0,10) !== returnDate)) refuse("Use a valid return date in YYYY-MM-DD format.");
  const active = sale.activeBuyerRoundId;
  const round = milestoneScopeWhere(forRound(active, id));
  const [commCount, milestoneCount, exchange, reminders, chases] = await Promise.all([
    db.outboundMessage.count({ where: { transactionId: id } }),
    db.milestoneCompletion.count({ where: { transactionId: id, state: "complete", ...round } }),
    db.milestoneCompletion.count({ where: { transactionId: id, state: "complete", ...round, milestoneDefinition: { code: { in: ["VM19", "PM26"] } } } }),
    db.reminderLog.findMany({
      where: { transactionId: id, ...(from === "withdrawn"
        ? { status: "cancelled" as const, statusReason: "sale fell through" }
        : { status: "active" as const, buyerRoundId: active, reminderRule: { targetMilestoneCode: { startsWith: "PM" } } }) },
      select: { id: true, buyerRoundId: true, nextDueDate: true }, orderBy: { id: "asc" },
    }),
    db.clientChaseState.findMany({
      where: { transactionId: id, ...(from === "withdrawn"
        ? { status: "cancelled", statusReason: "sale fell through" }
        : { status: { in: ["active", "escalated"] } }) },
      select: { id: true, buyerRoundId: true, status: true, contact: { select: { buyerRoundId: true } } },
      orderBy: { id: "asc" },
    }),
  ]);
  if (exchange) refuse("Exchange has been confirmed. Check the sale in the app.");
  if (from === "withdrawn" && (reminders.some(r => r.buyerRoundId !== active) ||
      chases.some(c => [c.buyerRoundId, c.contact.buyerRoundId].some(r => r && r !== active)))) {
    refuse("Older buyer chases need review before you resume this sale.");
  }
  const statusRows = [
    { label: "Status", value: `${from === "on_hold" ? "On hold" : from === "withdrawn" ? "Withdrawn" : "Active"} to ${operation === "hold" ? "on hold" : operation === "withdraw" ? "withdrawn" : "active"}` },
    { label: "History retained", value: `${commCount} communications and ${milestoneCount} completed steps` },
  ];
  const rows = [{ label: "Property", value: sale.propertyAddress }, ...statusRows];
  if (reason) rows.push({ label: "Reason", value: reason });
  if (withdrawalReason) rows.push({ label: "Withdrawal", value: reasonLabels[withdrawalReason] });
  if (operation === "hold") rows.push({ label: "Expected return", value: returnDate ?? "No date set" });
  let consequence = operation === "hold"
    ? "Open a hold period. A return date flags the sale for review. It does not resume the sale."
    : operation === "withdraw"
    ? `Close open enquiries and any hold. Cancel ${reminders.length} buyer reminders, their pending tasks and ${chases.length} client chases across the file. No exchange fee is triggered.`
    : from === "withdrawn"
    ? `Resume with the same buyer. Restore ${reminders.length} reminders, their tasks and ${chases.length} client chases. Reopen enquiries closed by withdrawal. Shift due dates by the time withdrawn.${sale.chainLinkId ? " The chain will need reconnecting." : ""}`
    : "Close the hold and restart enquiry timing. Review any paused client emails separately.";
  const fileImpact = { rows: statusRows, consequence };
  // Only the owned link grants access to shared chain structure. Never return contacts or private notes.
  let fingerprint: string | null = null;
  if (sale.chainLinkId && operation === "withdraw") {
    const link = await db.chainLink.findFirst({ where: { id: sale.chainLinkId, transactionId: id }, select: { position: true, chainId: true } });
    if (!link) refuse("Check the chain link before withdrawing.");
    if (lock) await db.$queryRaw`SELECT id FROM "ChainLink" WHERE "chainId" = ${link.chainId} ORDER BY id FOR UPDATE`;
    const links = await db.chainLink.findMany({ where: { chainId: link.chainId }, orderBy: { position: "asc" },
      select: { id: true, position: true, branchKey: true, withdrawalStatus: true, claimedByUserId: true, transactionId: true, claimedBy: { select: { email: true } } } });
    if (links.some((l, i) => l.branchKey || l.position !== i)) refuse("Review this chain layout in the app before withdrawing.");
    const display = (position: number) => displayChainPosition(position, links.length);
    fingerprint = hashPayload({ link, links });
    const rule = CHAIN_CASCADE_RULES[withdrawalReason!];
    const recipients: number[] = [];
    for (const direction of rule.cascadeDirections) {
      const target = await findNearestClaimedLink(link.chainId, link.position, direction, db);
      if (target) recipients.push(display(target.position));
    }
    const detached = links.filter(l => rule.orphanDirection === "UPWARD" ? l.position < link.position : rule.orphanDirection === "DOWNWARD" && l.position > link.position);
    if (rule.orphanDirection === "UPWARD") detached.reverse();
    const nearest = detached.find(l => l.claimedByUserId && l.claimedBy?.email);
    if (nearest) recipients.push(display(nearest.position));
    const positions = recipients.length ? recipients.join(", ") : "none";
    rows.push({ label: "Positions detached from the chain", value: detached.map(l => display(l.position)).join(", ") || "None" });
    rows.push({ label: "Neighbour notifications by position", value: live ? positions : `Delivery paused. No messages queued. Would affect positions ${positions}.` });
    consequence += " Mark this link withdrawn. Any detached section becomes a separate chain.";
  }
  const binding = { action: "change_status", agencyId: sale.agencyId ?? "", saleId: id,
    payloadHash: hashPayload({ operation, reason, withdrawalReason, returnDate }),
    stateVersion: hashPayload({ sale, fingerprint, commCount, milestoneCount, reminders, chases, live }) };
  return { binding, rows, consequence, live, from, fileImpact };
}

// A chain reply follows the original two-way cascade, with no orphan split.
// The response itself supplies the context, never a guessed reason.
export async function inspectResponseWithdrawal(db: Prisma.TransactionClient, scope: AccessScope, saleRef: string, live: boolean) {
  const { binding, fileImpact } = await inspect(db, scope, { saleRef, operation: "withdraw", withdrawalReason: "OTHER" }, live);
  return { binding, ...fileImpact };
}

export async function previewStatus(scope: AccessScope, request: StatusRequest) {
  const live = (await getMcpDeliveryMode()) === "live";
  return prisma.$transaction(tx => inspect(tx, scope, request, live), { isolationLevel: "RepeatableRead" });
}

export async function executeStatus(scope: AccessScope, userId: string, grantId: string | null, request: StatusRequest, ref: string) {
  const before = await previewStatus(scope, request);
  const { saleRef: transactionId, operation, withdrawalReason, reason, returnDate } = request;
  const status = operation === "withdraw" ? "withdrawn" : operation === "hold" ? "on_hold" : "active";
  const user = { id: userId, agencyId: scope.kind === "agency" ? scope.agencyIds[0] : null };
  await changeStatusFlow({ user, scope }, { transactionId, status, withdrawalReason,
    fallThroughReason: status === "withdrawn" ? reason : undefined, holdReason: status === "on_hold" ? reason : undefined,
    plannedEndAt: returnDate,
  }, {
    live: before.live,
    consume: async tx => {
      const fresh = await inspect(tx, scope, request, await getMcpDeliveryMode() === "live", true);
      if (fresh.binding.stateVersion !== before.binding.stateVersion) refuse("Sale changed. Request a new preview.");
      const result = await consumeApprovalOnTx(tx, { ref, expected: fresh.binding, actorUserId: userId,
        executingGrantId: grantId, idempotencyKey: `change_status:${ref}` }, async () => undefined);
      if ("replay" in result) refuse("This approval has already been used.");
    },
  });
  return { status, from: before.from };
}
