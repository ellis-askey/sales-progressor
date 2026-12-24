"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere, scopeTransactionWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/services/activity";
import { type ChainActor, markChainChasedSvc, setChainLinkExchangeReadySvc } from "@/lib/services/chain-intel";

async function chainActor(): Promise<ChainActor> {
  const session = await requireSession();
  return { userId: session.user.id, userName: session.user.name ?? null, role: session.user.role, agencyId: session.user.agencyId ?? null, businessId: session.user.progressionBusinessId ?? null, scope: getAccessScope(session) };
}

// Confirm a live sale needs no chain — it leaves the "Needs chain setup" queue
// and lands in the "No chain" tab, so the queue can reach zero. Reversible via
// undoNoChainAction. Scope-guarded (Law 7): only a file in the caller's access
// scope can be marked, so an agency user can only ever touch their own sales.
export async function confirmNoChainAction(transactionId: string): Promise<void> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, chainLinkId: true, noChainNeededAt: true, purchaseType:true,
      clientMoveInfos:{select:{side:true,buyingOnward:true,sellingRelated:true,fundsSource:true}} },
  });
  if (!tx) throw new Error("Transaction not found");
  if (tx.chainLinkId) throw new Error("This sale is already in a chain");
  if (tx.purchaseType==="cash_from_proceeds" || tx.clientMoveInfos.some(m=>m.side==="vendor"
    ? m.buyingOnward===true : m.sellingRelated===true || m.fundsSource==="sale")) {
    throw new Error("Review the linked sale or onward purchase before confirming.");
  }
  if (tx.noChainNeededAt) return; // already confirmed — idempotent

  const result=await prisma.propertyTransaction.updateMany({
    where:{AND:[scopeOwnershipWhere(scope,transactionId),{chainLinkId:null,noChainNeededAt:null,purchaseType:tx.purchaseType,
      clientMoveInfos:{none:{OR:[{side:"vendor",buyingOnward:true},{side:"purchaser",sellingRelated:true},{side:"purchaser",fundsSource:"sale"}]}}}]},
    data:{noChainNeededAt:new Date(),noChainNeededById:session.user.id,chainSetupPending:false},
  });
  if(!result.count)throw new Error("The chain position changed. Refresh and try again.");
  await logActivity(transactionId, `No chain required.`, session.user.id);
  revalidatePath("/agent/hub");
  revalidatePath("/agent/chains");
  // The file's Overview chain card reads this flag too — keep an open file tab in sync.
  revalidatePath(`/agent/transactions/${transactionId}`, "page");
  revalidatePath(`/transactions/${transactionId}`, "page");
}

// Undo — put the sale back in the setup queue.
export async function undoNoChainAction(transactionId: string): Promise<void> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, noChainNeededAt: true },
  });
  if (!tx) throw new Error("Transaction not found");
  if (!tx.noChainNeededAt) return; // already open — idempotent

  const reopened = await prisma.propertyTransaction.updateMany({
    where: { AND: [scopeOwnershipWhere(scope, transactionId), { noChainNeededAt: tx.noChainNeededAt, chainLinkId: null }] },
    data: { noChainNeededAt: null, noChainNeededById: null },
  });
  if (!reopened.count) throw new Error("The chain position changed. Refresh and try again.");
  await logActivity(transactionId, `Sale reopened for chain setup.`, session.user.id);
  revalidatePath("/agent/hub");
  revalidatePath("/agent/chains");
  // The file's Overview chain card reads this flag too — keep an open file tab in sync.
  revalidatePath(`/agent/transactions/${transactionId}`, "page");
  revalidatePath(`/transactions/${transactionId}`, "page");
}

// Mark that we've chased another agent about their sale in one of our chains —
// stamps ChainLink.lastAgentChasedAt so it drops down the Check-ins list and the
// "chased N ago" reads true. Scope-guarded: the link's chain must contain one of
// the caller's in-scope sales, so you can only touch chains you're actually in.
// (critique 2026-10-02)
export async function markChainLinkChasedAction(
  chainLinkId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await markChainChasedSvc(await chainActor(), chainLinkId);
  if (res.ok) revalidatePath("/agent/chains");
  return res;
}

// Exchange-push: confirm (or un-confirm) that another sale in one of our chains
// is ready to exchange — our manual override, set as we chase round. Stamps
// ChainLink.exchangeReadyConfirmedAt. Scope-guarded to chains the caller is in.
// Used by both the file Overview panel and the chains "Push to exchange" tab, so
// a tick in one shows in the other. (critique 2026-10-02)
export async function setChainLinkExchangeReadyAction(
  chainLinkId: string,
  ready: boolean,
  fileTransactionId?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await setChainLinkExchangeReadySvc(await chainActor(), chainLinkId, ready, fileTransactionId);
  if (res.ok) {
    if (ready && fileTransactionId) revalidatePath(`/agent/transactions/${fileTransactionId}`);
    revalidatePath("/agent/chains");
  }
  return res;
}
