import { canReadTransaction } from "@/lib/security/access-scope";
// lib/chain/intel.ts
// Who may SEE and who may EDIT a chain node's private "intel" (break-chain
// stance / conditions, expected timescale, chain notes, last-checked date).
//
// The trust boundary, agreed with Ellis 2026-08-28 (docs/active/chain-overhaul/
// 00-spec.md, Decisions 2/3/6):
//   - VISIBLE to our internal team + the agency that OWNS that node's file only.
//     Never another agency in the chain, never the client.
//   - EDITABLE by the file's owning agent, the assigned negotiator (overseer),
//     the agency director, and internal team handling the file. On an unclaimed
//     stub, only whoever added it (or internal team).
//
// Pure functions, no server-only imports, so this module is safe to import from
// client components for the shared input type.

import type { AccessScope } from "@/lib/security/access-scope";

export type IntelViewer = {
  userId: string;
  role: string | null;
  agencyId: string | null;
  // The viewer's progression business (internal/business users). With agencyId
  // this gives the viewer's "side key" for the private chase-log filter (#chain-checkins).
  businessId?: string | null;
  // Agency "see-all" flag — lets a trusted non-director (a senior negotiator /
  // progressor set to see the whole agency book) edit the agency's chain stubs,
  // not just a director or the person who added the stub. Omitted = treated as
  // false, so any caller that doesn't pass it keeps the stricter director-only
  // behaviour (no regression).
  canViewAllFiles?: boolean;
  scope: AccessScope;
};

// The ownership facts a permission decision needs, pulled from the link + its
// claimed transaction (null transaction = unclaimed stub).
export type ChainNodeOwnership = {
  transactionId: string | null;
  linkCreatedByUserId: string | null;
  // Agency of whoever ADDED this link (the stub creator). Used to scope an
  // unclaimed placeholder's intel to that agency — never the chain's agency,
  // which would leak to a different agency that added its own stubs.
  linkCreatedByAgencyId: string | null;
  txAgencyId: string | null;
  txAssignedUserId: string | null;
  txAgentUserId: string | null;
  // The node's progression business (null = TSP / agency file). A TSP "all" viewer
  // may VIEW any node (read-only across a shared chain they coordinate) but may NOT
  // EDIT an external progression business's node — that stays theirs to change.
  txProgressionBusinessId: string | null;
  txIsDemo?: boolean;
  txIsTsp?: boolean;
};

// The shape a client sends when saving intel (dates as ISO strings). Kept here so
// both the server action and the client form import one definition.
export type ChainNodeIntelInput = {
  breakChainStance: "PREPARED" | "IF_REQUIRED" | "UNWILLING" | null;
  breakChainConditions: string | null;
  expectedTimescale: string | null;
  chainNotes: string | null;
};

// The TEAM-side key for a chain-node chase-log note: the OWNING AGENCY of the
// file the note belongs to. Everyone who works that file — the owning agency's
// staff AND whoever progresses it (TSP or an external business) — resolves to the
// same key, so they share one notes log (shared-on-outsourced, 2026-10-08). A
// neighbour agency in the chain resolves to ITS own key and stays separate: it
// never sees your notes, you never see theirs. Used symmetrically — tag the entry
// by the file-in-context's agency on write, match the viewer's own file's agency
// on read. (#chain-checkins)
export function agencySideKey(agencyId: string): string {
  return `agency:${agencyId}`;
}

// Fallback identity key, used only when a note can't be tied to a file's owning
// agency (e.g. logged with no file context). Non-null so the filter never
// collapses to "show nothing": a progression business by its id, else the shared
// internal TSP team. (Agency users always resolve to agencySideKey above.)
export function noteSideKey(v: { agencyId: string | null; businessId?: string | null; scope: AccessScope }): string {
  if (v.agencyId) return `agency:${v.agencyId}`;
  if (v.businessId) return `business:${v.businessId}`;
  if (v.scope.kind === "business") return `business:${v.scope.businessId}`;
  return "tsp-internal";
}

function canReadAssignedNode(scope: Extract<AccessScope, { kind: "assigned" }>, o: ChainNodeOwnership) {
  return canReadTransaction(scope, {
    agencyId: o.txAgencyId ?? "",
    assignedUserId: o.txAssignedUserId,
    progressionBusinessId: o.txProgressionBusinessId,
    progressionBusiness: { isTsp: o.txIsTsp === true },
    isDemo: o.txIsDemo,
  });
}

export function canViewNodeIntel(v: IntelViewer, o: ChainNodeOwnership): boolean {
  // TSP internal team (platform-wide "all" or "assigned" scope) see the intel on
  // any chain they can already access. Distinguished by SCOPE, not role, so an
  // external progression-business member (also role sales_progressor) is NOT
  // treated as TSP internal.
  if (v.scope.kind === "all" || (v.scope.kind === "assigned" && !v.scope.businessId)) return true;
  if (v.scope.kind === "assigned") {
    if (o.transactionId === null) return o.linkCreatedByUserId === v.userId;
    return canReadAssignedNode(v.scope, o);
  }
  // External progression-business member: bounded to nodes they personally
  // progress (their own assigned file) or an unclaimed stub they created. Never
  // another agency's or another business's node. (Cross-member visibility within
  // a single business is a Phase 7 refinement.)
  if (v.scope.kind === "business") {
    if (o.transactionId === null) return o.linkCreatedByUserId === v.userId;
    return o.txAssignedUserId === v.userId;
  }
  if (o.transactionId === null) {
    // Unclaimed placeholder: the whole agency that ADDED it (a director /
    // colleague), not just the person who typed it. Never another agency.
    return (
      o.linkCreatedByUserId === v.userId ||
      (!!o.linkCreatedByAgencyId && o.linkCreatedByAgencyId === v.agencyId)
    );
  }
  // Claimed node: anyone in the owning agency.
  return !!o.txAgencyId && o.txAgencyId === v.agencyId;
}

// Optional chain-level context for an edit decision. `viewerProgressesChain` is
// true when the viewer progresses a claimed file somewhere in the SAME chain —
// which lets an outsourced progressor manage the placeholder rows around the
// sale they run, even ones another party added (critique #300). Computed once
// per chain by the caller via viewerProgressesChainFromTxs below.
export type ChainEditContext = { viewerProgressesChain?: boolean };

export function canEditNodeIntel(
  v: IntelViewer,
  o: ChainNodeOwnership,
  ctx?: ChainEditContext,
): boolean {
  // TSP internal team — by scope, not role (see canViewNodeIntel). The founder
  // (superadmin → "platform") is the platform operator and must have the fullest
  // reach, not the least: an earlier gap left "platform" with no branch at all, so
  // it fell through to false everywhere (critique #300).
  const tspInternal = v.scope.kind === "all" || v.scope.kind === "platform" || (v.scope.kind === "assigned" && !v.scope.businessId);
  if (o.transactionId === null) {
    // Unclaimed placeholder: TSP internal team, whoever added it, a director in
    // the same agency (mirrors the claimed-node rule: creator / director / us), or
    // an external progression business that runs a sale in this chain — whether or
    // not they built the chain (critique #300). A business member who progresses
    // no file here still only gets a stub they created themselves.
    if (tspInternal) return true;
    if (o.linkCreatedByUserId === v.userId) return true;
    // A director OR a trusted see-all agency member (a senior negotiator /
    // progressor) edits any stub their OWN agency created — not just the person
    // who added it. Mirrors "manages the whole agency book".
    if ((v.role === "director" || v.canViewAllFiles === true) && !!o.linkCreatedByAgencyId && o.linkCreatedByAgencyId === v.agencyId) return true;
    return v.scope.kind === "business" && ctx?.viewerProgressesChain === true;
  }
  // Claimed node.
  // The founder edits every claimed node, including an external business's.
  if (v.scope.kind === "platform") return true;
  // TSP ("all") edits only its OWN nodes; an external business's node is read-only
  // to TSP (view stays open above). admin / hybrid.
  if (v.scope.kind === "all") return o.txProgressionBusinessId == null;
  if (v.scope.kind === "assigned") {
    // sales_progressor: only on the file assigned to them.
    return canReadAssignedNode(v.scope, o);
  }
  if (v.scope.kind === "business") {
    // External progression-business member: only their own assigned file. Never
    // another agency's or another business's node.
    return o.txAssignedUserId === v.userId;
  }
  // Agency scope: a director OR a trusted see-all member (a senior negotiator /
  // progressor who manages the whole agency book) edits any file in the agency —
  // including a second sale they run in the same chain. A plain negotiator only
  // edits a file they are the assigned overseer or the owning agent of. Another
  // agency's file never passes (read-only view is a separate, broader gate).
  if (!o.txAgencyId || o.txAgencyId !== v.agencyId) return false;
  if (v.role === "director" || v.canViewAllFiles === true) return true;
  return o.txAssignedUserId === v.userId || o.txAgentUserId === v.userId;
}

// Does this viewer progress a claimed file somewhere in the chain? Powers the
// outsourced-progressor stub reach in canEditNodeIntel (critique #300). Only the
// "business" scope needs it — internal TSP (platform/all/assigned) is already an
// editor via tspInternal, and agency viewers keep the creator/director rule. Pure
// so both the read path (chains.ts, for the canEditStub flag) and the write guard
// (stub-permissions.ts, for the mutation routes) agree on one answer.
export function viewerProgressesChainFromTxs(
  v: IntelViewer,
  claimedTxs: { agencyId: string | null; progressionBusinessId: string | null }[],
): boolean {
  if (v.scope.kind !== "business") return false;
  const businessId = v.scope.businessId;
  return claimedTxs.some((tx) => tx.progressionBusinessId === businessId);
}
