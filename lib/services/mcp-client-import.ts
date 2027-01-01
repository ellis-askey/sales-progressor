import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { consumeApprovalOnTx, hashPayload } from "@/lib/mcp/actions/persistence";
import type { ClientImport, ClientImportType } from "@/lib/mcp/actions/sale-import";
import { BUSINESS } from "@/lib/mcp/oauth/permissions";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { normaliseAddressString, saleAddressKey } from "@/lib/utils/address";
import { progressionBusinessesEnabled, progressionBillingCollectEnabled } from "@/lib/progression/flags";
import { validatedFeeTerms } from "@/lib/progression/client-fees";
import { resolveBusinessSaleGate } from "@/lib/progression/business-sale-gate";
import { getMigrationWindow, MIGRATION_WINDOW_HOURS } from "@/lib/progression/business-migration";
import { saleEligibility } from "@/lib/progression/sale-eligibility";
import { account, type Subject } from "./mcp-account";
import { claimSteps, historyRows, planHistory, publicSteps, recordHistory, HistoryRefusal } from "./mcp-claim-history";
import { isMcpEnabledForUser } from "./mcp-controls";
import { createTransaction } from "./transactions";
import { evaluateTransactionReminders } from "./reminders";

type Tx = Prisma.TransactionClient;

// Match the signed-in Clients workspace. Its action is member-capable,
// but only an owner can open the business client's import screen.
export function mayImportClientSale({identity: user, permissions, grantId}: Subject) {
  return !!grantId && permissions.includes(BUSINESS) && progressionBusinessesEnabled() &&
    !user.agencyId && user.role === "sales_progressor" && !!user.progressionBusinessId &&
    user.progressionBusinessRole === "owner";
}

async function ownerGate(db: Tx, subject: Subject, input: ClientImportType, write: boolean, createdId?: string) {
  if (!mayImportClientSale(subject) || !await isMcpEnabledForUser(subject.identity.id)) throw new Error();
  const { me, org } = await account(db, subject, write ? "change_business_settings" : "get_business_settings", write);
  const businessId = me.progressionBusinessId;
  if (!businessId || businessId !== subject.identity.progressionBusinessId || me.progressionBusinessRole !== "owner" ||
      me.role !== "sales_progressor" || me.agencyId) throw new Error();
  const agencyId = input.clientAgencyId;
  if (createdId) {
    // Serialize the business's first migration and protect the active fee terms.
    await db.$queryRaw`SELECT id FROM "ProgressionBusiness" WHERE id=${businessId} FOR NO KEY UPDATE`;
    await db.$queryRaw`SELECT id FROM "ProgressionBusinessClient" WHERE "progressionBusinessId"=${businessId}
      AND "agencyId"=${agencyId} AND "removedAt" IS NULL FOR SHARE`;
  }
  const client = await db.progressionBusinessClient.findFirst({
    where: { progressionBusinessId: businessId, agencyId, removedAt: null },
    select: { id: true, updatedAt: true, feeModel: true, agency: { select: { name: true } } },
  });
  if (!client) throw new HistoryRefusal("Choose a current client agency in TSP.");
  const plan = await resolveBusinessSaleGate(businessId, true, db);
  const window = await getMigrationWindow(businessId, new Date(), createdId ? { db, id: createdId } : undefined);
  const eligibility = saleEligibility({ priced: !!validatedFeeTerms(client.feeModel), ...plan, importOpen: window.open });
  if (!eligibility.canAdd) throw new HistoryRefusal(eligibility.reason === "pricing"
    ? "Confirm pricing for this client in TSP first." : "Check your plan in TSP before bringing in sales.");
  if (!eligibility.canImport) throw new HistoryRefusal("The 48-hour window has closed. Contact support in TSP.");
  const closesAt = window.startedAt ? new Date(window.startedAt.getTime() + MIGRATION_WINDOW_HOURS * 3600000).toISOString() : null;
  return { client, agencyId, businessId, org, owner: me.id, closesAt, collecting: progressionBillingCollectEnabled() };
}

export async function getClientImportSteps(subject: Subject, input: ClientImportType) {
  const gate = await ownerGate(prisma, subject, input, false);
  return { agency: gate.client.agency.name, closesAt: gate.closesAt,
    startsOnFirstImport: !gate.closesAt, steps: publicSteps(await claimSteps(prisma, input)) };
}

async function planImport(db: Tx, subject: Subject, change: ClientImport, createdId?: string) {
  const gate = await ownerGate(db, subject, change, true, createdId);
  const { client, agencyId, businessId, org, owner, closesAt } = gate;
  const propertyAddress = normaliseAddressString(change.propertyAddress);
  const address = saleAddressKey(propertyAddress);
  if (!address || !safeActivityInput(propertyAddress) || /[<>]/.test(propertyAddress))
    throw new HistoryRefusal("Check the property address.");
  // Only the verified active client, and no disclosure of an existing file.
  // createTransaction repeats the same check under its address lock.
  if (!createdId) {
    const files = await db.propertyTransaction.findMany({
      where: { agencyId, status: { in: ["active", "on_hold", "withdrawn"] } },
      select: { propertyAddress: true },
    });
    if (files.some(f => saleAddressKey(f.propertyAddress) === address))
      throw new HistoryRefusal("Check for an existing file in TSP before importing.");
  }
  // Match migrateSaleAction's earliest director, then agency fallback.
  // Never silently attribute a sale to a deactivated or demo account.
  const select = { id: true, role: true, name: true, isDemo: true, deactivatedAt: true } as const;
  const agent = await db.user.findFirst({ where: { agencyId, role: "director" }, orderBy: { createdAt: "asc" }, select })
    ?? await db.user.findFirst({ where: { agencyId }, orderBy: { createdAt: "asc" }, select });
  if (agent && (agent.isDemo || agent.deactivatedAt)) throw new HistoryRefusal("Check the client contact in TSP.");
  const steps = await claimSteps(db, change);
  const history = planHistory(steps, change.history);
  const rows = [
    { label: "Progression business", value: org.name },
    { label: "Client agency", value: client.agency.name },
    { label: "Agency contact", value: agent?.name || (agent ? "Agency contact" : "Unassigned") },
    { label: "Assigned to", value: subject.identity.name || "You" },
    { label: "Property", value: propertyAddress },
    { label: "Price", value: change.purchasePricePence === null ? "No price entered" :
      (change.purchasePricePence / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" }) },
    { label: "Tenure", value: change.tenure === "leasehold" ? "Leasehold" : "Freehold" },
    { label: "Purchase", value: ({ mortgage: "Mortgage", cash_buyer: "Cash", cash_from_proceeds: "Cash from a sale" })[change.purchaseType] },
    { label: "Import window", value: closesAt ? "Closes " + closesAt : "Starts your business’s 48-hour window" },
    { label: "Charge", value: "No charge now. TSP’s £5 sale fee applies if this sale exchanges." },
    { label: "Past steps", value: String(history.length) + " to record. Check dates and any paired steps." },
    ...historyRows(history),
    { label: "Next", value: "Add contacts separately. No invitations now. TSP can schedule reminders." },
  ];
  if (rows.some(r => !safeActivityInput(r.value) || /[<>\r\n]/.test(r.value))) throw new Error();
  const state = hashPayload({ gate, agent, steps });
  const display = { kind:"account" as const, propertyAddress, heading:"Bring in an existing client sale",
    rows, clientImportReview:{ change, state } };
  const binding = { action:"import_existing_sale", agencyId:businessId, saleId:"client-import:" + hashPayload({agencyId,address}),
    payloadHash:hashPayload(display), stateVersion:state };
  return { binding, display, history, agencyId, businessId, owner, agentUserId:agent?.id ?? null };
}

export async function reviewClientImport(subject: Subject, change: ClientImport) {
  const { binding, display } = await planImport(prisma, subject, change);
  return { binding, display };
}

export async function importClientSale(subject: Subject, change: ClientImport, ref: string) {
  const before = await planImport(prisma, subject, change);
  const { agencyId, businessId, owner, agentUserId, display } = before;
  const sale = await createTransaction({
    propertyAddress: display.propertyAddress, agencyId, progressionBusinessId: businessId,
    assignedUserId: owner, agentUserId, progressedBy: "progressor",
    purchasePrice: change.purchasePricePence, tenure: change.tenure, isShareOfFreehold: false,
    purchaseType: change.purchaseType, isMigrated: true,
    migrationIdempotencyKey: "client-import:" + ref,
    dedupeGuard: { normalisedAddress: saleAddressKey(display.propertyAddress), forceCreate: false },
    coreTxHook: async (db, createdId) => {
      const fresh = await planImport(db, subject, change, createdId);
      if (hashPayload(fresh.binding) !== hashPayload(before.binding)) throw new Error();
      const saved = await db.propertyTransaction.findFirstOrThrow({
        where: { id: createdId, agencyId, progressionBusinessId: businessId, assignedUserId: owner,
          agentUserId, isMigrated: true, businessPerSaleChargedAt: null, purchasePrice: change.purchasePricePence,
          serviceType: "outsourced", isDemo: false, activeBuyerRound: { roundNumber: 1, transactionId: createdId } },
        select: { activeBuyerRoundId: true },
      });
      const buyerRoundId = saved.activeBuyerRoundId;
      if (!buyerRoundId) throw new Error();
      const used = await consumeApprovalOnTx(db, { actorUserId: owner, ref, executingGrantId: subject.grantId,
        expected: fresh.binding, idempotencyKey: "client-import:" + ref }, async () => {
        await recordHistory(db, { agencyId, transactionId: createdId, actorUserId: owner, approvalRef: ref, buyerRoundId },
          fresh.history);
        return createdId;
      });
      if ("replay" in used) throw new Error();
    },
  });
  const reminders = before.history.length
    ? await evaluateTransactionReminders(sale.id).then(() => "checked", () => "checkInTsp")
    : "noHistory";
  return { created: true, saleRef: sale.id, recorded: before.history.length, chargedOnImport: false, reminders };
}
