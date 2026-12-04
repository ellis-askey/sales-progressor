"use server";

// Thin server-action wrappers over the canonical chain check-in services
// (lib/services/chain-intel.ts). Each resolves the actor from the NextAuth session and delegates —
// the business logic (access checks, side-key resolution, writes, Activity mirror) lives in the
// service and is shared verbatim with the MCP bridge. Signatures + return shapes are unchanged, so
// the agency UI behaves exactly as before.

import { requireSession } from "@/lib/session";
import { getAccessScope } from "@/lib/security/access-scope";
import type { ChainNodeIntelInput } from "@/lib/chain/intel";
import {
  type ChainActor,
  type ChainSolicitorInput,
  saveChainIntelSvc,
  setChainNodeTagsSvc,
  setPlaceholderSearchSvc,
  addChainEntrySvc,
  toggleChainStepSvc,
  setChainExchangeReadySvc,
  setChainNodeSolicitorSvc,
  removeChainNodeSolicitorSvc,
  setChainCompleteSvc,
} from "@/lib/services/chain-intel";

export type { ChainSolicitorInput } from "@/lib/services/chain-intel";

async function actor(): Promise<ChainActor> {
  const session = await requireSession();
  return {
    userId: session.user.id,
    userName: session.user.name ?? null,
    role: session.user.role,
    agencyId: session.user.agencyId ?? null,
    businessId: session.user.progressionBusinessId ?? null,
    scope: getAccessScope(session),
  };
}

export async function saveChainIntelAction(linkId: string, input: ChainNodeIntelInput): Promise<void> {
  return saveChainIntelSvc(await actor(), linkId, input);
}

export async function setChainNodeTagsAction(linkId: string, tags: string[]): Promise<{ ok: true; tags: string[] }> {
  return setChainNodeTagsSvc(await actor(), linkId, tags);
}

export async function setPlaceholderSearchAction(
  linkId: string,
  input: { searchStatus?: string | null; searchBrief?: string | null; partyName?: string | null; contactPhone?: string | null; contactEmail?: string | null },
): Promise<{ ok: true }> {
  return setPlaceholderSearchSvc(await actor(), linkId, input);
}

export async function addChainEntryAction(linkId: string, body: string, contextTransactionId?: string): Promise<{ id: string; body: string; authorName: string | null; createdAt: string }> {
  return addChainEntrySvc(await actor(), linkId, body, contextTransactionId);
}

export async function setChainNodeSolicitorAction(linkId: string, side: "buyer" | "seller", input: ChainSolicitorInput, contextTransactionId?: string): Promise<{ ok: true }> {
  return setChainNodeSolicitorSvc(await actor(), linkId, side, input, contextTransactionId);
}

export async function removeChainNodeSolicitorAction(linkId: string, side: "buyer" | "seller", contextTransactionId?: string): Promise<{ ok: true }> {
  return removeChainNodeSolicitorSvc(await actor(), linkId, side, contextTransactionId);
}

export async function toggleChainStepAction(linkId: string, stepKey: string, done: boolean, contextTransactionId?: string): Promise<{ steps: string[]; entry: { at: string; body: string; authorName: string | null } | null }> {
  return toggleChainStepSvc(await actor(), linkId, stepKey, done, contextTransactionId);
}

export async function setChainExchangeReadyAction(linkId: string, ready: boolean, priorSteps: string[] | null, contextTransactionId?: string): Promise<{ steps: string[]; entry: { id: string; at: string; body: string; authorName: string | null } | null }> {
  return setChainExchangeReadySvc(await actor(), linkId, ready, priorSteps, contextTransactionId);
}

export async function setChainCompleteAction(transactionId: string, complete: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  return setChainCompleteSvc(await actor(), transactionId, complete);
}
