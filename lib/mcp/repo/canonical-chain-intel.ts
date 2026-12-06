// lib/mcp/repo/canonical-chain-intel.ts
//
// C1, private chain-intelligence READ bridge for MCP. Reuses the EXACT canonical read
// (`getChainTabPayload`) + the pure trust gate (`lib/chain/intel.ts`, applied inside it via the
// viewer), so the assistant sees only the authenticated agency's OWN private chain intelligence , 
// never another agency's private marks, never their real file. Not a parallel implementation.
//
// SECURITY: the viewer (userId/role/agency/business/sideKey/permissions) is derived ENTIRELY
// server-side from the authenticated actor via mcp.readIdentity, never from tool arguments. The
// only tool-supplied value is the saleRef, which is first verified to be IN the actor's scope
// (restricted-role RLS read); agency/sideKey/permissions come from the actor's own identity. So a
// manipulated saleRef can at most name a sale the actor already owns, and can never widen scope or
// reach another agency's private chain data.

import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import type { IntelViewer } from "@/lib/chain/intel";
import type { ChainV2, ChainLinkV2 } from "@/lib/services/chains";
import type { ChainActor } from "@/lib/services/chain-intel";
import { CHECK_IN_STEPS } from "@/lib/chain/check-in-steps";
import type { DecisionHistoryRow } from "@/lib/mcp/repo/evidence-decisions";

const STEP_LABEL = new Map(CHECK_IN_STEPS.map((s) => [s.key, s.label] as const));

// Human position label for a decision's state. done/confirmed -> "confirmed"; undone/reversed -> "not
// confirmed". Never leaks the raw enum to the reader.
function positionLabel(state: string): string {
  return state === "done" || state === "confirmed" ? "confirmed" : state === "undone" || state === "reversed" ? "not confirmed" : state;
}

// Context-aware basis label. A `manual` decision that is approval-gated AND cites a correspondence is
// the retain-position resolution (obs #4): a person's independently-approved decision to KEEP the
// current position and dismiss a contradiction — distinct from a plain manual tick.
function basisLabelFor(row: { basisKind: string; approvalRef: string | null; basisCorrespondenceKey: string | null }): string {
  switch (row.basisKind) {
    case "evidence": return "recorded from correspondence";
    case "manual":
      return row.approvalRef && row.basisCorrespondenceKey
        ? "a person's independently-approved decision to KEEP the current position, dismissing a contradiction"
        : "set by a person (no correspondence cited)";
    case "reapplication": return "authorised resolution of a held conflict, applying the correction (independently approved)";
    case "conflict_unresolved": return "a contradiction that was HELD, not applied";
    default: return row.basisKind;
  }
}

export interface ChainStepDecisionView {
  step: string;              // human step label
  current: string;           // "confirmed" | "not confirmed" | "no recorded decision"
  currentBasis: string | null;
  unresolvedConflict: ChainUnresolvedConflict | null;
  // Each entry exposes the DISTINCT times at full precision (obs #6/#7): recordedAt = when WE recorded
  // the decision; receivedAt = when the grounding email was received; eventAt = the event date it
  // asserts. None of these ranks authority — they describe chronology, not reliability. `approved`
  // flags a decision that required independent human approval (a reapplication); `correspondenceRef`
  // is the grounding email it cites, so the resolution's approved nature + evidence relationship are
  // visible in the authoritative history (obs #9).
  trail: Array<{ seq: number; recordedAt: string; receivedAt: string | null; eventAt: string | null; position: string; basis: string; applied: boolean; approved: boolean; correspondenceRef: string | null; note: string | null }>;
}

// Everything a fresh conversation needs to DISCOVER a held contradiction and (if the user wants) drive
// preview_chain_resolution — the opaque correction/superseded handles are the correspondenceRefs the
// resolution tools take back, exactly as other refs are passed back into tools (never read aloud).
export interface ChainUnresolvedConflict {
  nodeRef: string;
  step: string;
  heldPosition: string;      // the position still standing (pre-correction)
  proposedDone: boolean;     // the position the held correction would establish
  contradiction: string;     // the recorded reason the correction was held
  correctionRef: string | null;   // the held correction email (-> correspondenceRef)
  supersededRef: string | null;   // the earlier email it supersedes (-> supersedesRef)
}

// Summarise one node's decision history into a per-step view + the list of unresolved conflicts. Pure.
// "Unresolved" = the LATEST row by seq is a conflict_unresolved annotation (no applied decision came
// after it); once an authorised reapplication lands, that later applied row makes it resolved. Authority
// is NEVER taken from a conflict annotation (readCurrentDecision excludes them) — here the current
// position is the latest APPLIED (non-conflict) decision.
function summariseNodeDecisions(nodeRef: string, rows: DecisionHistoryRow[]): { perStep: ChainStepDecisionView[]; conflicts: ChainUnresolvedConflict[] } {
  const byFamily = new Map<string, DecisionHistoryRow[]>();
  for (const r of rows) {
    if (!r.positionFamily.startsWith("chain_step:")) continue; // step positions only in the check-ins view
    const arr = byFamily.get(r.positionFamily) ?? [];
    arr.push(r);
    byFamily.set(r.positionFamily, arr);
  }
  const perStep: ChainStepDecisionView[] = [];
  const conflicts: ChainUnresolvedConflict[] = [];
  for (const [family, famRows] of byFamily) {
    famRows.sort((a, b) => a.seq - b.seq);
    const stepKey = family.slice("chain_step:".length);
    const stepLabel = STEP_LABEL.get(stepKey) ?? stepKey;
    const applied = famRows.filter((r) => r.basisKind !== "conflict_unresolved");
    const currentApplied = applied.length ? applied[applied.length - 1] : null;
    const latest = famRows[famRows.length - 1];
    const held = latest && latest.basisKind === "conflict_unresolved";
    let unresolved: ChainUnresolvedConflict | null = null;
    if (held) {
      const heldState = currentApplied?.decidedState ?? latest.decidedState; // the position still standing
      unresolved = {
        nodeRef,
        step: stepLabel,
        heldPosition: positionLabel(heldState),
        proposedDone: !(heldState === "done" || heldState === "confirmed"),
        contradiction: latest.reason ?? "A contradicting email was recorded and held for you to resolve.",
        correctionRef: latest.basisCorrespondenceKey,
        supersededRef: currentApplied?.basisCorrespondenceKey ?? null,
      };
      conflicts.push(unresolved);
    }
    perStep.push({
      step: stepLabel,
      current: currentApplied ? positionLabel(currentApplied.decidedState) : "no recorded decision",
      currentBasis: currentApplied ? basisLabelFor(currentApplied) : null,
      unresolvedConflict: unresolved,
      trail: famRows.map((r) => ({
        seq: r.seq,
        recordedAt: new Date(r.createdAt).toISOString(),
        receivedAt: r.sourceReceivedAt ? new Date(r.sourceReceivedAt).toISOString() : null,
        eventAt: r.sourceEventAt ? new Date(r.sourceEventAt).toISOString() : null,
        position: positionLabel(r.decidedState),
        basis: basisLabelFor(r),
        applied: r.basisKind !== "conflict_unresolved",
        approved: !!r.approvalRef,
        correspondenceRef: r.basisCorrespondenceKey,
        note: r.reason ?? null,
      })),
    });
  }
  return { perStep, conflicts };
}

// Freshness thresholds mirror the Check-ins UI tone (7d amber / 14d red).
const AMBER_DAYS = 7;
const RED_DAYS = 14;
const AT_RISK = new Set(["withdrawn", "fell_through", "fallen_through", "on_hold", "stalled"]);

// Build the IntelViewer from the AUTHENTICATED actor (never from args). Returns null when the
// actor's own identity row can't be read.
async function viewerFromActor(mcp: McpPrisma, scope: AccessScope, actorUserId: string): Promise<IntelViewer | null> {
  const id = await mcp.readIdentity(actorUserId);
  if (!id) return null;
  return {
    userId: id.id,
    role: id.role,
    agencyId: id.agencyId,
    businessId: id.progressionBusinessId,
    canViewAllFiles: id.canViewAllFiles,
    scope,
  };
}

// Verify the saleRef is within the actor's scope BEFORE any privileged chain read, the restricted
// role's RLS admits only owned rows, so an out-of-scope / another-agency / fabricated id reads as
// not-found here and the privileged read never runs for it.
async function assertSaleInScope(mcp: McpPrisma, scope: AccessScope, saleRef: string): Promise<boolean> {
  return mcp.withScope(scope, async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "PropertyTransaction" WHERE id = ${saleRef} LIMIT 1`;
    return rows.length > 0;
  });
}

// Exported for the write tools: verify a sale is in the actor's scope (restricted-role RLS).
export function saleInScope(mcp: McpPrisma, scope: AccessScope, saleRef: string): Promise<boolean> {
  return assertSaleInScope(mcp, scope, saleRef);
}

// Build the ChainActor the write SERVICES take, ENTIRELY from the authenticated actor's own
// identity row (never from tool args). The services then apply their own access checks + side-key.
export async function mcpChainActor(mcp: McpPrisma, scope: AccessScope, actorUserId: string): Promise<ChainActor | null> {
  const id = await mcp.readIdentity(actorUserId);
  if (!id) return null;
  return { userId: id.id, userName: id.name, role: id.role, agencyId: id.agencyId, businessId: id.progressionBusinessId, scope };
}

const STANCE_LABEL: Record<string, string> = {
  PREPARED: "Prepared to break the chain",
  IF_REQUIRED: "May break the chain if required",
  UNWILLING: "Will not break the chain",
};

function daysSince(d: Date | null | undefined, nowMs: number): number | null {
  if (!d) return null;
  return Math.floor((nowMs - new Date(d).getTime()) / 864e5);
}

function stalenessLabel(days: number | null): "fresh" | "getting stale" | "stale" | "never checked" {
  if (days === null) return "never checked";
  if (days >= RED_DAYS) return "stale";
  if (days >= AMBER_DAYS) return "getting stale";
  return "fresh";
}

// Shape ONE node for the assistant: plain English, explicit confirmed/unconfirmed, freshness,
// and any conflict. Missing information is NEVER presented as evidence something hasn't happened.
function shapeNode(l: ChainLinkV2, direction: string, nowMs: number, decisions: DecisionHistoryRow[] = []) {
  const claimed = !!l.transactionId;
  const address = l.transaction?.propertyAddress ?? l.stubPropertyAddress ?? "(address not recorded)";
  const agency = l.stubAgencyName ?? l.claimedBy?.firmName ?? null;
  const claimState = claimed
    ? "connected (a TSP file)"
    : l.inviteDeclinedAt
      ? "declined (the agent declined to join)"
      : l.inviteStatus === "SENT" || l.inviteSentAt
        ? "invited (not yet joined)"
        : "unclaimed (placeholder we added)";

  const confirmedSet = new Set(l.steps ?? []);
  const progress = CHECK_IN_STEPS.map((s) => ({
    step: s.label,
    // CONFIRMED = we've recorded this beat; UNCONFIRMED = we have NOT recorded it, which is NOT
    // evidence it hasn't happened, only that it isn't confirmed on our side yet.
    status: confirmedSet.has(s.key) ? ("confirmed" as const) : ("unconfirmed" as const),
  }));
  const confirmedCount = confirmedSet.size;
  const readyToExchange = confirmedCount === CHECK_IN_STEPS.length; // all nine = the canonical readiness signal

  const entries = (l.entries ?? []).map((e) => ({ at: new Date(e.createdAt).toISOString().slice(0, 10), recordedAt: new Date(e.createdAt).toISOString(), by: e.authorName ?? "your team", note: e.body }));
  const lastUpdateDays = entries.length ? daysSince(new Date((l.entries ?? [])[0].createdAt), nowMs) : null;
  const lastCheckedDays = daysSince(l.intel?.lastChainCheckAt ?? null, nowMs);
  const lastChasedDays = daysSince(l.lastAgentChasedAt ?? null, nowMs);
  // Freshness = the most recent of any check-in signal. Logging an update and chasing the agent are
  // DISTINCT: lastUpdate/lastChecked come from notes + intel saves; lastChased is the chase stamp.
  const freshestDays = [lastUpdateDays, lastCheckedDays].filter((x): x is number => x !== null).sort((a, b) => a - b)[0] ?? null;

  const intel = l.intel
    ? {
        breakChain: l.intel.breakChainStance ? (STANCE_LABEL[l.intel.breakChainStance] ?? l.intel.breakChainStance) : null,
        breakChainConditions: l.intel.breakChainConditions,
        expectedTimescale: l.intel.expectedTimescale,
      }
    : null;

  const solicitors = l.solicitors
    ? {
        buyer: l.solicitors.buyer ? { firm: l.solicitors.buyer.firm, handler: l.solicitors.buyer.handler } : null,
        seller: l.solicitors.seller ? { firm: l.solicitors.seller.firm, handler: l.solicitors.seller.handler } : null,
      }
    : null;

  // Conflict: the sale's shared status says it's in trouble, yet we've recorded progress on it.
  // (DISTINCT from an evidence decision conflict below: this is the canonical shared-status vs recorded
  // progress discrepancy; evidence conflicts live in `decisionLog` / `unresolvedConflicts`.)
  const sharedStatus = l.transaction?.status ?? null;
  const conflict = sharedStatus && AT_RISK.has(String(sharedStatus)) && confirmedCount > 0
    ? `This sale's status shows "${sharedStatus}", but you've recorded progress on it, worth reconciling.`
    : null;

  // Evidence-chronology read-back (doc 31 v2): the per-step decision history + any HELD contradictions,
  // all from the append-only decision log in this agency's own private scope. Lets a fresh conversation
  // reconstruct how each position came to be, and discover an unresolved conflict with no prior context.
  const { perStep, conflicts } = summariseNodeDecisions(l.id, decisions);

  return {
    // Opaque node handle (like a contact ref) for the write tools, not shown in prose.
    nodeRef: l.id,
    canUpdate: l.canEditIntel ?? false,
    address,
    agency,
    direction,
    isOurSale: !!l.isOwnFile && direction === "our sale",
    claimState,
    progressPercent: l.progressPercent, // claimed + cross-agency-safe; null for a stub
    checkIn: {
      confirmedOfNine: confirmedCount,
      readyToExchange,
      steps: progress,
      stepsNote: "confirmed = you've recorded this step; unconfirmed = not recorded by you yet (NOT evidence it hasn't happened).",
    },
    intel,
    solicitors,
    chaseLog: entries,
    freshness: {
      lastUpdate: lastUpdateDays === null ? "never" : lastUpdateDays === 0 ? "today" : `${lastUpdateDays}d ago`,
      lastChecked: lastCheckedDays === null ? "never" : lastCheckedDays === 0 ? "today" : `${lastCheckedDays}d ago`,
      lastChased: lastChasedDays === null ? "never chased" : lastChasedDays === 0 ? "chased today" : `chased ${lastChasedDays}d ago`,
      state: stalenessLabel(freshestDays),
    },
    conflict,
    // Per-step authority history (empty until the decision log has rows for this node). The reader uses
    // this to explain the CURRENT position and its basis, and to narrate the original -> correction ->
    // held sequence. `unresolvedConflicts` surfaces any contradiction still awaiting resolution, carrying
    // the opaque correction/superseded handles that preview_chain_resolution takes back.
    decisionLog: perStep,
    unresolvedConflicts: conflicts,
  };
}

// Plain-English direction for every node relative to our sale. Spine positions are 0-indexed with
// 0 = TOP of chain (lib/chain/positions.ts), so a LOWER position is higher up (above our sale).
function directionsFor(chain: ChainV2, saleRef: string): Map<string, string> {
  const spine = chain.links.filter((l) => (l.branchKey ?? "") === "");
  const positions = spine.map((l) => l.position);
  const minPos = positions.length ? Math.min(...positions) : 0; // top
  const maxPos = positions.length ? Math.max(...positions) : 0; // bottom
  const ourNode = chain.links.find((l) => l.isOwnFile && l.transactionId === saleRef) ?? chain.links.find((l) => l.isOwnFile);
  const ourPos = ourNode?.position ?? null;
  const out = new Map<string, string>();
  for (const l of chain.links) {
    const onSpine = (l.branchKey ?? "") === "";
    if (l.id === ourNode?.id) { out.set(l.id, "our sale"); continue; }
    if (onSpine && l.position === minPos) { out.set(l.id, "top of chain"); continue; }
    if (onSpine && l.position === maxPos) { out.set(l.id, "bottom of chain"); continue; }
    if (ourPos === null) { out.set(l.id, onSpine ? "in the chain" : "onward branch"); continue; }
    out.set(l.id, l.position < ourPos ? "above our sale" : l.position > ourPos ? "below our sale" : "same level as our sale");
  }
  return out;
}

export interface ChainCheckinsResult {
  inChain: boolean;
  note: string;
  chain?: {
    size: number;
    ourPositionFromTop: number | null; // STANDARD: top of chain = 1 (matches get_chain_status/workspace)
    ourPositionFromBottom: number | null; // bottom of chain = 1 (kept for back-compat)
    complete: boolean;
    nodes: ReturnType<typeof shapeNode>[];
  };
}

export async function mcpChainCheckins(mcp: McpPrisma, scope: AccessScope, actorUserId: string, saleRef: string, nowMs: number): Promise<ChainCheckinsResult | null> {
  if (!(await assertSaleInScope(mcp, scope, saleRef))) return null; // out of scope / not found
  const viewer = await viewerFromActor(mcp, scope, actorUserId);
  if (!viewer) return null;
  const { getChainTabPayload } = await import("@/lib/services/chains");
  const payload = await getChainTabPayload(saleRef, viewer);
  if (!payload.chain) {
    return { inChain: false, note: payload.notAParticipant ? "This sale isn't one you participate in, so no chain intelligence is available." : "This sale isn't in a chain yet." };
  }
  const chain = payload.chain;
  const dirs = directionsFor(chain, saleRef);
  const spine = chain.links.filter((l) => (l.branchKey ?? "") === "");
  const ourNode = chain.links.find((l) => l.isOwnFile && l.transactionId === saleRef) ?? chain.links.find((l) => l.isOwnFile);
  const ourPositionFromBottom = ourNode && (ourNode.branchKey ?? "") === "" ? spine.length - ourNode.position : null;
  // §3b — the STANDARD position (1-based from the TOP) that every chain tool now exposes, so a
  // caller never has to reconcile from-top vs from-bottom conventions. ourPositionFromBottom is kept
  // for back-compat. (positionFromTop matches get_chain_status + get_chain_workspace.)
  const ourPositionFromTop = ourNode && (ourNode.branchKey ?? "") === "" ? ourNode.position + 1 : null;
  // Decision-log read-back: fetch this agency's OWN append-only step decisions for every node, via the
  // sanctioned app-client bridge (the restricted role is fail-closed on the decision log for chain
  // targets). sideKey is derived server-side inside the service from the authenticated actor, never args.
  const decisionsByNode = new Map<string, DecisionHistoryRow[]>();
  const actorForHistory = await mcpChainActor(mcp, scope, actorUserId);
  if (actorForHistory) {
    const { readChainDecisionHistorySvc } = await import("@/lib/services/chain-intel");
    const rows = await readChainDecisionHistorySvc(actorForHistory, chain.links.map((l) => l.id));
    for (const r of rows) {
      const arr = decisionsByNode.get(r.targetId) ?? [];
      arr.push(r);
      decisionsByNode.set(r.targetId, arr);
    }
  }
  const nodes = chain.links.map((l) => shapeNode(l, dirs.get(l.id) ?? "in the chain", nowMs, decisionsByNode.get(l.id) ?? []));
  return {
    inChain: true,
    note: "Your agency's PRIVATE chain intelligence for this chain. Each node mixes two DISTINCT layers that must not be conflated: (1) SHARED chain STRUCTURE visible to all participants — address, agency, claimState, position/direction, and the sale's shared status; and (2) YOUR agency's PRIVATE intelligence — checkIn, decisionLog, unresolvedConflicts, chaseLog, intel and solicitors — which only you see and which never replaces another agency's private records or their underlying file. 'unconfirmed' means you haven't recorded a step, NOT that it hasn't happened. Each node's decisionLog is the append-only history of how each step's position was decided (from correspondence, by a person, or an independently-approved resolution); unresolvedConflicts lists any contradicting email that was HELD, not applied, and is awaiting resolution. A held conflict means the recorded position is UNCHANGED and a correction is outstanding: surface it, and only preview_chain_resolution (which needs the user's independent approval) can resolve it. Where chain intelligence is recorded differs by kind: chain-step confirmations, corrections and resolutions live HERE in chain history (they are deliberately NOT mirrored to the sale's own activity feed), whereas a logged chain update NOTE additionally mirrors a line to the sale's activity (get_sale_activity). So a step change not appearing in get_sale_activity is expected, not missing.",
    chain: { size: chain.links.length, ourPositionFromTop, ourPositionFromBottom, complete: chain.complete, nodes },
  };
}

export interface ChainAssessmentResult {
  inChain: boolean;
  note: string;
  assessment?: {
    size: number;
    ourPositionFromBottom: number | null;
    chainValue: string | null;
    connectedOfTotal: string;
    readyToExchange: string; // "N of M nodes"
    atRisk: { address: string; status: string }[];
    needAttention: { address: string; direction: string; reason: string }[];
    // obs #3: unresolved EVIDENCE contradictions (held corrections awaiting resolution), surfaced
    // chain-wide and kept DISTINCT from `atRisk` (shared-status) and the shared-status `conflict` field.
    unresolvedContradictions: { address: string; direction: string; step: string; heldPosition: string; proposedDone: boolean; nodeRef: string }[];
    completeForUs: boolean;
  };
}

export async function mcpChainAssessment(mcp: McpPrisma, scope: AccessScope, actorUserId: string, saleRef: string, nowMs: number): Promise<ChainAssessmentResult | null> {
  const checkins = await mcpChainCheckins(mcp, scope, actorUserId, saleRef, nowMs);
  if (checkins === null) return null;
  if (!checkins.inChain || !checkins.chain) return { inChain: false, note: checkins.note };
  // Re-read the raw chain once for aggregates not in the shaped nodes (value, claim rate).
  const viewer = await viewerFromActor(mcp, scope, actorUserId);
  const { getChainTabPayload } = await import("@/lib/services/chains");
  const payload = await getChainTabPayload(saleRef, viewer!);
  const chain = payload.chain!;
  const total = chain.links.length;
  const connected = chain.links.filter((l) => !!l.transactionId).length;
  const nodes = checkins.chain.nodes;
  const ready = nodes.filter((n) => n.checkIn.readyToExchange).length;
  const atRisk = chain.links
    .filter((l) => l.transaction && AT_RISK.has(String(l.transaction.status)))
    .map((l) => ({ address: l.transaction!.propertyAddress, status: String(l.transaction!.status) }));
  // "Needs attention" = a neighbour (not our sale) that is stale or never checked, or conflicting.
  const needAttention = nodes
    .filter((n) => !n.isOurSale && (n.freshness.state === "stale" || n.freshness.state === "never checked" || !!n.conflict))
    .map((n) => ({ address: n.address, direction: n.direction, reason: n.conflict ?? (n.freshness.state === "never checked" ? "no check-in recorded yet" : "check-in is stale") }));
  // Unresolved evidence contradictions across EVERY node (incl. our own) — a held correction is
  // attention-worthy wherever it sits. DISTINCT concept from atRisk / shared-status conflict (obs #3).
  const unresolvedContradictions = nodes.flatMap((n) =>
    n.unresolvedConflicts.map((uc) => ({ address: n.address, direction: n.direction, step: uc.step, heldPosition: uc.heldPosition, proposedDone: uc.proposedDone, nodeRef: n.nodeRef })));
  const chainValue = chain.valuePence != null ? `£${Math.round(chain.valuePence / 100).toLocaleString("en-GB")}` : null;
  return {
    inChain: true,
    note: "A chain-wide read from your agency's own entitled data (shared status + your private check-ins). Readiness/progress reflect what YOU have recorded; gaps mean 'not recorded', not 'not done'.",
    assessment: {
      size: total,
      ourPositionFromBottom: checkins.chain.ourPositionFromBottom,
      chainValue,
      connectedOfTotal: `${connected} of ${total} connected as TSP files`,
      readyToExchange: `${ready} of ${total} nodes`,
      atRisk,
      needAttention,
      unresolvedContradictions,
      completeForUs: chain.complete,
    },
  };
}
