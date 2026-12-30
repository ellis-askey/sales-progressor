import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { consumeApprovalOnTx, hashPayload } from "@/lib/mcp/actions/persistence";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { titleCase } from "@/lib/utils";
import { cleanPhone, formatUKPhone } from "@/lib/utils/address";
import { isMcpDeliveryLive } from "@/lib/services/mcp-controls";
import { relistTransactionImpl } from "@/lib/services/relist-transaction";
import type { ReplacementContext as Context, ReplacementRequest as Request } from "@/lib/mcp/replacement-tools-canonical";

type Tx = Prisma.TransactionClient;
function refuse(reason = "This file is unavailable for buyer replacement."): never {
  throw new FileRefusal(reason);
}

async function eligible(ctx: Context, saleRef: string) {
  if (!ctx.actor.grantId || ctx.actor.userId !== ctx.identity.id ||
      !["director", "negotiator", "sales_progressor"].includes(ctx.identity.role)) refuse();
  const file = await ctx.mcp.withScope(ctx.scope, tx => tx.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(ctx.scope, saleRef),
    select: { id: true, agentUserId: true, assignedUserId: true },
  }));
  if (!file || !await ctx.canOpen(file)) refuse();
}

function prepareInput(r: Request) {
  const price = r.pricePounds == null ? null : Math.round(r.pricePounds * 100);
  if (price !== null && (price < 1 || price > 2147483647 || price / 100 !== r.pricePounds)) {
    refuse("Enter the price in pounds with no more than two decimal places.");
  }
  const onward = r.onwardSale;
  const phone = r.buyer.phone ? formatUKPhone(cleanPhone(r.buyer.phone)) : null;
  if (r.buyer.phone && !phone) refuse("Check the buyer’s phone number.");
  return {
    transactionId: r.saleRef, newPurchasePrice: price, newPurchaseType: r.purchaseType,
    newBuyer: { name: titleCase(r.buyer.name), email: r.buyer.email ?? null, phone },
    newPurchaserSolicitorFirmId: r.solicitor?.firmId ?? null,
    newPurchaserSolicitorContactId: r.solicitor?.handlerId ?? null,
    newBrokerFirmId: r.broker?.firmId ?? null, newBrokerContactId: r.broker?.handlerId ?? null,
    onwardSale: onward?.kind === "related" ? {
      kind: onward.kind, stubPropertyAddress: [onward.street, onward.town, onward.postcode].join(", "),
      stubAgencyName: onward.agency, stubAgentName: onward.agent ?? null,
      stubAgentEmail: onward.email?.toLowerCase() ?? null, stubAgentPhone: onward.phone ?? null,
    } : onward ?? null,
  };
}

const pounds = (value: number | null) => value == null ? "Unset"
  : (value / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" });

async function plan(db: Tx, ctx: Context, request: Request) {
  const input = prepareInput(request);
  const file = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(ctx.scope, request.saleRef),
    select: {
      id: true, status: true, agentUserId: true, assignedUserId: true, agencyId: true, progressionBusinessId: true,
      propertyAddress: true, purchasePrice: true, tenure: true, purchaseType: true, exchangedAt: true,
      activeBuyerRoundId: true, serviceType: true, chainLinkId: true, updatedAt: true,
    },
  });
  if (!file || !file.activeBuyerRoundId || !file.purchaseType || !file.tenure) refuse();
  if (file.exchangedAt || !["on_hold", "withdrawn"].includes(file.status)) {
    refuse("Only a sale already on hold or withdrawn before exchange can take a replacement buyer.");
  }
  if (!!file.chainLinkId !== !!input.onwardSale) {
    refuse(file.chainLinkId ? "Confirm whether the new buyer has a related sale. Use unknown if you are unsure."
      : "Leave out the onward sale for a file outside a chain.");
  }
  const round = await db.buyerRound.findFirst({
    where: { id: file.activeBuyerRoundId, transactionId: file.id, archivedAt: null },
    select: { id: true, roundNumber: true },
  });
  if (!round) refuse();
  // Never silently cancel, retarget or release messages to a previous party.
  // The connector must not disclose their contents, including intercepted mail.
  const queued = await db.outboundEmailQueue.findFirst({
    where: { sentAt: null, errorAt: null, OR: [
      { recipientContact: { propertyTransactionId: file.id, roleType: "purchaser" } },
      { sourceId: file.id }, { sourceId: round.id },
    ] }, select: { id: true },
  });
  if (queued) refuse("Review outstanding buyer or file emails in TSP before replacing the buyer. No messages were changed.");
  const people = await db.contact.findMany({
    where: { propertyTransactionId: file.id, OR: [
      { roleType: "vendor" }, { roleType: "purchaser", buyerRoundId: round.id },
    ] },
    orderBy: { id: "asc" }, select: { id: true, name: true, roleType: true, updatedAt: true },
  });
  const handler = { id: true, name: true, updatedAt: true, firm: { select: { name: true } } } as const;
  const solicitor = request.solicitor && await db.solicitorContact.findFirst({
    where: { id: request.solicitor.handlerId, firmId: request.solicitor.firmId, firm: { isDemo: false } }, select: handler,
  });
  const broker = request.broker && await db.brokerContact.findFirst({
    where: { id: request.broker.handlerId, firmId: request.broker.firmId }, select: handler,
  });
  if ((request.solicitor && !solicitor) || (request.broker && !broker)) {
    refuse("Check each professional and their firm in the directory.");
  }
  const link = file.chainLinkId ? await db.chainLink.findFirst({
    where: { id: file.chainLinkId, transactionId: file.id },
    select: { chainId: true, position: true },
  }) : null;
  if (file.chainLinkId && !link) refuse("Check the chain in TSP.");
  // Use internal versions for concurrency only. No neighbouring file details
  // or private notes appear in the response, approval display or audit.
  const chain = link && await db.chainLink.findMany({ where: { chainId: link.chainId },
    orderBy: { id: "asc" }, select: { id: true, position: true, updatedAt: true } });
  const milestones = await db.milestoneCompletion.findMany({
    where: { transactionId: file.id, OR: [{ buyerRoundId: null }, { buyerRoundId: round.id }] },
    orderBy: { id: "asc" }, select: { id: true, updatedAt: true },
  });
  const holdNotifications = !await isMcpDeliveryLive();
  const related = input.onwardSale;
  const rows = [
    { label: "Property", value: file.propertyAddress },
    { label: "Replacing", value: people.filter(p => p.roleType === "purchaser").map(p => p.name).join(", ") || "Buyer round " + round.roundNumber },
    { label: "New buyer", value: [input.newBuyer.name, input.newBuyer.email, input.newBuyer.phone].filter(Boolean).join(", ") },
    { label: "Price", value: pounds(file.purchasePrice) + " to " + pounds(input.newPurchasePrice ?? file.purchasePrice) },
    { label: "Method", value: ({ mortgage: "Mortgage", cash_buyer: "Cash", cash_from_proceeds: "Cash from proceeds" })[input.newPurchaseType] },
    { label: "Solicitor", value: solicitor ? solicitor.name + ", " + solicitor.firm.name : "Unassigned" },
    { label: "Broker", value: broker ? broker.name + ", " + broker.firm.name : "Unassigned" },
    { label: "Related sale", value: !related ? "Outside a chain" : related.kind === "related"
      ? [related.stubPropertyAddress, related.stubAgencyName, related.stubAgentName, related.stubAgentEmail, related.stubAgentPhone].filter(Boolean).join(", ")
      : related.kind === "none" ? "None" : "Unknown, follow up in TSP" },
  ];
  const consequence = "Restart the sale with this buyer. Archive the previous round and its introduction notes. " +
    "Reset buyer details, milestones, referrals and reminders under TSP’s relisting rules. The seller stays on the file and can see the restart. " +
    (link ? "Update the chain and detach the previous buyer’s related sale where applicable. " : "") +
    (holdNotifications ? "External notifications for this change are held."
      : "Notify the file owner." + (file.serviceType === "outsourced" ? " TSP can send the new buyer an introduction." : "") +
        (link ? " Affected chain members can be notified." : "") +
        (related?.kind === "related" && related.stubAgentEmail ? " Invite the listed agent by email." : ""));
  const binding = {
    action: "replace_buyer", saleId: file.id, agencyId: file.agencyId ?? file.progressionBusinessId ?? ctx.actor.agency,
    payloadHash: hashPayload({ request, input, rows, consequence }),
    stateVersion: hashPayload({ file, round, people, milestones, link, chain, solicitor, broker, holdNotifications }),
  };
  return { binding, input, holdNotifications, propertyAddress: file.propertyAddress, rows, consequence,
    heading: "Replace the buyer on " + file.propertyAddress + "?" };
}

export async function reviewReplacement(ctx: Context, request: Request) {
  await eligible(ctx, request.saleRef);
  return plan(prisma, ctx, request);
}

export async function replaceBuyer(ctx: Context, request: Request, ref: string) {
  const before = await reviewReplacement(ctx, request);
  const result = await relistTransactionImpl(before.input, {
    userId: ctx.actor.userId, userName: ctx.identity.name ?? "", agencyId: ctx.identity.agencyId, scope: ctx.scope,
  }, {
    holdNotifications: before.holdNotifications,
    async authorize(db) {
      await db.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${request.saleRef} FOR UPDATE`;
      await eligible(ctx, request.saleRef);
      const fresh = await plan(db, ctx, request);
      if (hashPayload(fresh.binding) !== hashPayload(before.binding)) refuse("The file changed. Start a fresh review.");
      const consumed = await consumeApprovalOnTx(db, {
        actorUserId: ctx.actor.userId, executingGrantId: ctx.actor.grantId, ref, expected: fresh.binding,
        idempotencyKey: "replacement:" + ref,
      }, async () => true);
      if ("replay" in consumed) refuse("This approval has already been used.");
    },
  });
  return { round: result.newRoundNumber, buyerRef: result.newContactId, notificationsHeld: before.holdNotifications };
}
