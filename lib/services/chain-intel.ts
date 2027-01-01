// lib/services/chain-intel.ts
//
// Canonical chain check-in WRITE services, EXTRACTED verbatim from the server actions
// (app/actions/chain-intel.ts, app/actions/chains.ts) so both the server action (session → actor)
// and the MCP bridge (authenticated MCP actor → actor) call ONE implementation. No business logic
// is duplicated and no behaviour changes: each function is the action body with session.user.*
// replaced by an explicit `actor`, and the Next-only `revalidatePath` left behind in the thin
// action wrapper. Every access check (canEditNodeIntel + the in-chain scope fallback + side-key
// resolution) is identical to the original, so non-MCP users experience no functional change.

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";

// An injectable DB handle so a caller can run a write service INSIDE an interactive transaction
// (genuine atomicity with a co-committed row, e.g. the MCP evidence ledger). Defaults to the module
// `prisma` client, so every existing caller (the UI server actions) is byte-for-byte unchanged. A
// full PrismaClient is assignable to Prisma.TransactionClient (it has all the delegate methods).
type TxClient = Prisma.TransactionClient;
import { scopeOwnershipWhere, scopeTransactionWhere } from "@/lib/security/access-scope";
import { titleCaseKeepAcronyms, normalizePhone } from "@/lib/utils";
import { canEditNodeIntel, viewerProgressesChainFromTxs, noteSideKey, agencySideKey, type IntelViewer, type ChainNodeOwnership, type ChainNodeIntelInput } from "@/lib/chain/intel";
import { isInternalStaff, agencyManagesChain } from "@/lib/chain/permissions";
import { CHECK_IN_STEPS, CHECK_IN_STEP_KEYS, checkInConfirmationLine, checkInCorrectionLine, checkInRetentionLine, checkInUnconfirmationLine, checkInReadyConfirmationLine, checkInRevertReadyLine } from "@/lib/chain/check-in-steps";
import { logActivity } from "@/lib/services/activity";
import { decisionsActive, decideEvidenceTransition, insertDecision, positionKeyOf, readChainDecisionHistory, type EvidenceTransition, type DecisionHistoryRow } from "@/lib/mcp/repo/evidence-decisions";

// Optional evidence context for the decision log (doc 31 v2). Present only on the EVIDENCE path (an MCP
// chain write grounded in an inbound email); absent for ordinary MANUAL updates (which record a 'manual'
// decision). isExplicitCorrection is a VALIDATED same-source correction (the caller resolved supersedesKey).
export interface ChainDecisionEvidence {
  basisCorrespondenceKey: string;
  incomingSource: string | null;
  incomingReceivedAt: Date | null;
  isExplicitCorrection: boolean;
  auditCorrelationId?: string | null;
}

// The already-resolved identity of whoever is acting, built from the NextAuth session in the
// server action, or SERVER-SIDE from the authenticated MCP actor in the bridge. Never from args.
export interface ChainActor {
  userId: string;
  userName: string | null;
  role: string | null;
  agencyId: string | null;
  businessId: string | null;
  scope: AccessScope;
}

function viewerOf(actor: ChainActor): IntelViewer {
  return { userId: actor.userId, role: actor.role, agencyId: actor.agencyId, businessId: actor.businessId, scope: actor.scope };
}

export type ChainSolicitorInput = {
  firm: string;
  firmId?: string | null;
  contactId?: string | null;
  handler?: string | null;
  phone?: string | null;
  email?: string | null;
};

// Strict own-side guard (= requireChainNodeEdit): canEditNodeIntel only.
async function requireChainNodeEditSvc(actor: ChainActor, linkId: string, db: TxClient = prisma) {
  const link = await db.chainLink.findUnique({
    where: { id: linkId },
    select: { id: true, createdByUserId: true, transactionId: true, createdBy: { select: { agencyId: true } }, transaction: { select: { id: true, agencyId: true, assignedUserId: true, agentUserId: true, progressionBusinessId: true } } },
  });
  if (!link) throw new Error("Chain link not found");
  const ownership: ChainNodeOwnership = {
    transactionId: link.transactionId,
    linkCreatedByUserId: link.createdByUserId,
    linkCreatedByAgencyId: link.createdBy?.agencyId ?? null,
    txAgencyId: link.transaction?.agencyId ?? null,
    txAssignedUserId: link.transaction?.assignedUserId ?? null,
    txAgentUserId: link.transaction?.agentUserId ?? null,
    txProgressionBusinessId: link.transaction?.progressionBusinessId ?? null,
  };
  if (!canEditNodeIntel(viewerOf(actor), ownership)) throw new Error("You don't have permission to edit this chain node.");
  return link;
}

// Looser own-side-OR-in-chain guard + side-key (= the inline guard in addChainEntryAction /
// toggleChainStepAction / resolveChainNodeSideScope). Returns the resolved sideKey + whether the
// caller is the node's own side (used for the Activity mirror target).
async function resolveNodeWriteScope(actor: ChainActor, linkId: string, contextTransactionId?: string, db: TxClient = prisma) {
  const link = await db.chainLink.findUnique({
    where: { id: linkId },
    select: { id: true, chainId: true, transactionId: true, createdByUserId: true, createdBy: { select: { agencyId: true } }, transaction: { select: { agencyId: true, assignedUserId: true, agentUserId: true, progressionBusinessId: true } } },
  });
  if (!link) throw new Error("Chain link not found");
  const ownSide = canEditNodeIntel(viewerOf(actor), {
    transactionId: link.transactionId,
    linkCreatedByUserId: link.createdByUserId,
    linkCreatedByAgencyId: link.createdBy?.agencyId ?? null,
    txAgencyId: link.transaction?.agencyId ?? null,
    txAssignedUserId: link.transaction?.assignedUserId ?? null,
    txAgentUserId: link.transaction?.agentUserId ?? null,
    txProgressionBusinessId: link.transaction?.progressionBusinessId ?? null,
  });
  if (!ownSide) {
    const inChain = await db.propertyTransaction.findFirst({ where: { AND: [scopeTransactionWhere(actor.scope), { chainLink: { chainId: link.chainId } }] }, select: { id: true } });
    if (!inChain) throw new Error("You don't have permission to update this chain node.");
  }
  let contextTx: { id: string; agencyId: string } | null = null;
  if (contextTransactionId) {
    contextTx = await db.propertyTransaction.findFirst({ where: scopeOwnershipWhere(actor.scope, contextTransactionId), select: { id: true, agencyId: true } });
  }
  const sideKey = contextTx ? agencySideKey(contextTx.agencyId) : ownSide && link.transaction?.agencyId ? agencySideKey(link.transaction.agencyId) : noteSideKey(viewerOf(actor));
  return { link, ownSide, contextTx, sideKey };
}

// Exported edit-scope check for the controlled-reapplication tools: resolves the private sideKey for a
// node and THROWS (server-enforced) if the actor may not edit it. Reuses the identical canonical gate.
export async function resolveChainNodeEditScope(actor: ChainActor, linkId: string, contextTransactionId: string, db: TxClient = prisma): Promise<{ sideKey: string }> {
  const { sideKey } = await resolveNodeWriteScope(actor, linkId, contextTransactionId, db);
  return { sideKey };
}

// The link fields a stub-management decision needs (= StubLinkRow, resolved actor-side).
const STUB_MANAGE_SELECT = {
  id: true,
  chainId: true,
  transactionId: true,
  createdByUserId: true,
  shareToken: true,
  inviteStatus: true,
  inviteResendCount: true,
  stubAgentEmail: true,
  stubAgentName: true,
  stubPropertyAddress: true,
  stubAgencyName: true,
  createdBy: { select: { agencyId: true } },
  transaction: { select: { agencyId: true, assignedUserId: true, agentUserId: true, progressionBusinessId: true } },
} as const;

export type ActorStubLink = Prisma.ChainLinkGetPayload<{ select: typeof STUB_MANAGE_SELECT }>;

/**
 * Actor-side equivalent of `canManageStub` + `loadChainEditContext` (lib/chain/stub-permissions.ts),
 * built ENTIRELY from the authenticated MCP actor (never from tool args): a link is manageable only
 * when it is an UNCLAIMED stub (transactionId === null) AND the actor could edit it under the exact
 * `canEditNodeIntel` rule the UI routes apply — internal team, the stub's creator, a director in the
 * creating agency, or (business scope) a progression business that runs a claimed sale in the chain.
 * THROWS with a human reason otherwise. This is the independent per-write re-gate the privileged
 * chain-invite / share bridge requires (plan §7): it never relies on a check a tool did earlier.
 */
export async function requireActorStubManage(actor: ChainActor, linkId: string, db: TxClient = prisma): Promise<ActorStubLink> {
  const link = await db.chainLink.findUnique({ where: { id: linkId }, select: STUB_MANAGE_SELECT });
  if (!link) throw new Error("Chain link not found");
  if (link.transactionId !== null) throw new Error("That chain node is a claimed sale, not an unclaimed placeholder; invites and share links are for unclaimed placeholders only.");
  const ownership: ChainNodeOwnership = {
    transactionId: link.transactionId,
    linkCreatedByUserId: link.createdByUserId,
    linkCreatedByAgencyId: link.createdBy?.agencyId ?? null,
    txAgencyId: null,
    txAssignedUserId: null,
    txAgentUserId: null,
    txProgressionBusinessId: null,
  };
  // Business scope: a progression business may manage any placeholder in a chain where it runs a
  // claimed sale (critique #300) — the SAME context the UI's loadChainEditContext computes.
  let ctx: { viewerProgressesChain?: boolean } = {};
  if (actor.scope.kind === "business") {
    const links = await db.chainLink.findMany({ where: { chainId: link.chainId }, select: { transaction: { select: { agencyId: true, progressionBusinessId: true } } } });
    const claimedTxs = links.map((l) => l.transaction).filter((t): t is NonNullable<typeof t> => t != null);
    ctx = { viewerProgressesChain: viewerProgressesChainFromTxs(viewerOf(actor), claimedTxs) };
  }
  if (!canEditNodeIntel(viewerOf(actor), ownership, ctx)) throw new Error("You don't have permission to manage this chain placeholder.");
  return link;
}

// Actor-built equivalent of the links-route `canManageChain` + `externalMemberChainAccess`
// (app/api/chains/[id]/links/route.ts): the agency-aware "can work this chain" gate used for
// add / create-on / self-link / insert / move. Internal staff always; a customer-agency actor
// whose agency owns or created a link in the chain; a business actor that runs a claimed sale in
// the chain. Built ENTIRELY from the authenticated actor (never from tool args). Returns false for
// an empty/unknown chain. THROW at the call site with a human reason when false.
export async function canActorManageChain(actor: ChainActor, chainId: string, db: TxClient = prisma): Promise<boolean> {
  if (isInternalStaff(actor.role)) return true;
  const links = await db.chainLink.findMany({
    where: { chainId },
    select: { createdBy: { select: { agencyId: true } }, transaction: { select: { agencyId: true, progressionBusinessId: true } } },
  });
  if (!links.length) return false;
  // Business actor: participates when any claimed node runs under its business.
  if (actor.scope.kind === "business" && actor.businessId) {
    return links.some((l) => l.transaction?.progressionBusinessId === actor.businessId);
  }
  // Agency actor: the agency owns or created a link.
  return agencyManagesChain(
    links.map((l) => ({ txAgencyId: l.transaction?.agencyId ?? null, createdByAgencyId: l.createdBy?.agencyId ?? null })),
    actor.agencyId ?? undefined,
  );
}

/**
 * Does this chain contain a CLAIMED node owned by a DIFFERENT party than the actor — i.e. is the
 * structure SHARED (another participating business can see/relies on it)? Drives the dynamic
 * class-D-vs-C split (plan §2.6/§4): a structural change touching shared/claimed structure is
 * class C (approval), a change within a wholly-unclaimed (or actor-only-claimed) structure is
 * class D. Fail-safe: ambiguous ownership counts as foreign (→ class C, MORE human oversight).
 */
export async function chainHasForeignClaimedNode(actor: ChainActor, chainId: string, db: TxClient = prisma): Promise<boolean> {
  const links = await db.chainLink.findMany({
    where: { chainId, transactionId: { not: null } },
    select: { transaction: { select: { agencyId: true, progressionBusinessId: true } } },
  });
  if (!links.length) return false; // wholly unclaimed → never shared
  return links.some((l) => {
    const t = l.transaction;
    if (!t) return true; // claimed but unreadable ownership → treat as foreign (fail-safe)
    if (actor.scope.kind === "business") return t.progressionBusinessId !== actor.businessId;
    if (actor.agencyId) return t.agencyId !== actor.agencyId;
    return true; // internal/platform actor: any claimed node is another party's → shared (fail-safe)
  });
}

// Read-back (doc 31 v2): the full append-only decision history for a set of chain nodes, scoped to the
// ACTOR's own private sideKey (server-derived, never from args). The restricted tsp_mcp role is
// fail-closed on the decision log for chain targets, so this runs on the app client — the same sanctioned
// app-client bridge the private chain READ already uses. It exposes NO other agency's decisions: the
// sideKey filter is the identical private key the writes used. Returns [] until the decision table exists.
export async function readChainDecisionHistorySvc(actor: ChainActor, nodeIds: string[], db: TxClient = prisma): Promise<DecisionHistoryRow[]> {
  if (!nodeIds.length) return [];
  const sideKey = noteSideKey(viewerOf(actor));
  return readChainDecisionHistory(db, sideKey, nodeIds);
}

// A, save private chain-node intel (break-chain stance/conditions/timescale + lastChainCheckAt).
export async function saveChainIntelSvc(actor: ChainActor, linkId: string, input: ChainNodeIntelInput): Promise<void> {
  const link = await requireChainNodeEditSvc(actor, linkId);
  const trimOrNull = (s: string | null | undefined): string | null => { const t = (s ?? "").trim(); return t.length ? t : null; };
  await prisma.chainLink.update({
    where: { id: linkId },
    data: { breakChainStance: input.breakChainStance, breakChainConditions: trimOrNull(input.breakChainConditions), expectedTimescale: trimOrNull(input.expectedTimescale), lastChainCheckAt: new Date() },
  });
  if (link.transactionId) {
    await prisma.outboundMessage.create({ data: { transactionId: link.transactionId, type: "internal_note", contactIds: [], content: `Chain details updated.`, createdById: actor.userId, isAuditNote: true } });
  }
}

// Normalise user-entered node tags: trim, drop empties, dedupe case-insensitively
// (keeping first-seen casing), cap each tag to 40 chars and the whole set to 12.
export function normalizeNodeTags(tags: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags ?? []) {
    // Clean-cased so a tag never saves as the user happened to type it: title-case
    // but keep runs of caps (SSTC, AIP, FTB) and name prefixes intact.
    const t = titleCaseKeepAcronyms((raw ?? "").trim().slice(0, 40));
    if (!t) continue;
    const k = t.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length >= 12) break;
  }
  return out;
}

// A2, save this node's own-side tags (short private labels — "Chain-free", "Cash
// buyer", "Mortgage approved", "FTB"). Same strict own-side guard as the intel
// save; mirrors a one-line audit note onto the working file when claimed.
export async function setChainNodeTagsSvc(actor: ChainActor, linkId: string, tags: string[], db: TxClient = prisma): Promise<{ ok: true; tags: string[] }> {
  const link = await requireChainNodeEditSvc(actor, linkId, db);
  const clean = normalizeNodeTags(tags);
  await db.chainLink.update({ where: { id: linkId }, data: { nodeTags: clean } });
  if (link.transactionId) {
    await db.outboundMessage.create({ data: { transactionId: link.transactionId, type: "internal_note", contactIds: [], content: `Chain node tags updated.`, createdById: actor.userId, isAuditNote: true } });
  }
  return { ok: true, tags: clean };
}

// Searching-party placeholder details — a "looking for a property" node's search
// status, brief, and the party's own contact (who to chase). Same strict own-side
// edit guard as the tags/intel. Contact is stored on the existing stubAgent* fields
// (no agent to invite on a placeholder, so they carry the buyer's own details).
export async function setPlaceholderSearchSvc(
  actor: ChainActor,
  linkId: string,
  input: { searchStatus?: string | null; searchBrief?: string | null; partyName?: string | null; contactPhone?: string | null; contactEmail?: string | null },
  db: TxClient = prisma,
): Promise<{ ok: true }> {
  await requireChainNodeEditSvc(actor, linkId, db);
  const data = placeholderFields(input);
  if (Object.keys(data).length) await db.chainLink.update({ where: { id: linkId }, data });
  return { ok: true };
}

export function placeholderFields(input: Parameters<typeof setPlaceholderSearchSvc>[2]) {
  const trim = (v: string | null | undefined) => (typeof v === "string" ? v.trim() || null : undefined);
  const data: Record<string, string | null> = {};
  if (input.searchStatus !== undefined) data.stubSearchStatus = trim(input.searchStatus) ?? null;
  if (input.searchBrief !== undefined) data.stubSearchBrief = trim(input.searchBrief) ?? null;
  // Clean-cased on save, same rules as everywhere else: name title-cased (acronyms
  // kept), phone normalised to UK format, email trimmed + lowercased.
  if (input.partyName !== undefined) { const n = trim(input.partyName); data.stubAgentName = n ? titleCaseKeepAcronyms(n) : null; }
  if (input.contactPhone !== undefined) { const p = trim(input.contactPhone); data.stubAgentPhone = p ? normalizePhone(p) : null; }
  if (input.contactEmail !== undefined) data.stubAgentEmail = (typeof input.contactEmail === "string" ? input.contactEmail.trim().toLowerCase() || null : null);
  return data;
}

// B, add a dated chase-log entry (the free-text "spoke to the agent" log). Mirrors to the working
// file's Activity tab exactly as the native action does.
export async function addChainEntrySvc(actor: ChainActor, linkId: string, body: string, contextTransactionId?: string, db: TxClient = prisma): Promise<{ id: string; body: string; authorName: string | null; createdAt: string }> {
  const { link, ownSide, contextTx, sideKey } = await resolveNodeWriteScope(actor, linkId, contextTransactionId, db);
  const text = body.trim();
  if (!text) throw new Error("Entry can't be empty.");
  if (text.length > 4000) throw new Error("That entry is too long.");
  const entry = await db.chainLinkEntry.create({
    data: { chainLinkId: linkId, body: text, authorId: actor.userId, authorName: actor.userName, authorSideKey: sideKey, authorAgencyId: actor.agencyId, authorBusinessId: actor.businessId },
    select: { id: true, body: true, authorName: true, createdAt: true },
  });
  let activityTxId: string | null = contextTx?.id ?? null;
  if (!activityTxId && ownSide) activityTxId = link.transactionId;
  if (activityTxId) {
    const preview = text.length > 140 ? `${text.slice(0, 140)}…` : text;
    await db.outboundMessage.create({ data: { transactionId: activityTxId, type: "internal_note", contactIds: [], content: `Chain update recorded: ${preview}`, createdById: actor.userId, isAuditNote: true } });
  }
  return { id: entry.id, body: entry.body, authorName: entry.authorName, createdAt: entry.createdAt.toISOString() };
}

// C, toggle one nine-step mark; logs a confirmation/reversal line; sets/clears readiness at all-nine.
// `evidenceAttribution` (optional): when an EVIDENCE-backed update supplies it, the confirmation line
// attributes the confirmation to the actual source (the solicitor firm/case handler, else the sender),
// NOT the claiming estate agency. Ordinary MANUAL updates omit it and keep the agency-name behaviour.
export async function toggleChainStepSvc(actor: ChainActor, linkId: string, stepKey: string, done: boolean, contextTransactionId?: string, db: TxClient = prisma, evidenceAttribution?: string | null, evidenceCtx?: ChainDecisionEvidence): Promise<{ steps: string[]; entry: { at: string; body: string; authorName: string | null } | null; decision?: EvidenceTransition }> {
  if (!CHECK_IN_STEP_KEYS.has(stepKey)) throw new Error("Unknown step.");
  const { sideKey } = await resolveNodeWriteScope(actor, linkId, contextTransactionId, db);
  const link = await db.chainLink.findUnique({ where: { id: linkId }, select: { exchangeReadyConfirmedAt: true, stubAgencyName: true, claimedBy: { select: { firmName: true } } } });
  const authorName = actor.userName;
  const positionFamily = `chain_step:${stepKey}`;
  const targetState = done ? "done" : "undone";

  const existingMark = await db.chainNodeStepMark.findUnique({ where: { chainLinkId_sideKey_stepKey: { chainLinkId: linkId, sideKey, stepKey } }, select: { stepKey: true } });
  const canonicalCurrentState = existingMark ? "done" : "undone";
  const active = await decisionsActive(db);
  const curSteps = async () => (await db.chainNodeStepMark.findMany({ where: { chainLinkId: linkId, sideKey }, select: { stepKey: true } })).map((m) => m.stepKey);

  // DECISION (doc 31 v2). EVIDENCE path: distinguish forward progression from contradiction; never let
  // date alone rank authority; never silently override a manual decision; record a conflict WITHOUT
  // moving the position. MANUAL path falls straight through to the toggle + a 'manual' decision.
  let decision: EvidenceTransition | undefined;
  if (evidenceCtx && active) {
    const positionKey = positionKeyOf(sideKey, "chain_link", linkId, positionFamily);
    decision = await decideEvidenceTransition(db, {
      positionKey, targetState, canonicalCurrentState,
      incomingSource: evidenceCtx.incomingSource, incomingReceivedAt: evidenceCtx.incomingReceivedAt,
      incomingKey: evidenceCtx.basisCorrespondenceKey, isExplicitCorrection: evidenceCtx.isExplicitCorrection,
    });
    if (decision.outcome === "noop_supporting") {
      return { steps: await curSteps(), entry: null, decision };
    }
    if (decision.outcome === "conflict" || decision.outcome === "blocked_manual") {
      // Record the held contradiction / blocked attempt WITHOUT changing the authoritative position
      // (decidedState = the UNCHANGED current state), so it is discoverable in the decision read-back and
      // never replaces the current authoritative decision. The reason distinguishes a plain contradiction
      // from one blocked by a prior manual decision.
      await insertDecision(db, { scopeKey: sideKey, agencyId: actor.agencyId, sideKey, targetKind: "chain_link", targetId: linkId, positionFamily, decidedState: canonicalCurrentState, basisKind: "conflict_unresolved", basisCorrespondenceKey: evidenceCtx.basisCorrespondenceKey, actorUserId: actor.userId, reason: decision.message, auditCorrelationId: evidenceCtx.auditCorrelationId ?? null });
      return { steps: await curSteps(), entry: null, decision };
    }
    // outcome === "apply": fall through to the toggle.
  }

  let entry: { at: string; body: string; authorName: string | null } | null = null;
  // Attribution: the SOURCE is only the solicitor/sender on an evidence-backed update. A manual update
  // supplies no source, so it reads "{who} confirmed that …" — the estate agency is NEVER substituted as
  // the source (EC-05/06). Evidence-backed un-confirms read as a correction FROM the source (EC-07).
  const source = evidenceAttribution ?? null;
  if (done) {
    await db.chainNodeStepMark.upsert({ where: { chainLinkId_sideKey_stepKey: { chainLinkId: linkId, sideKey, stepKey } }, create: { chainLinkId: linkId, sideKey, stepKey, markedById: actor.userId, markedByName: actor.userName }, update: {} });
    const created = await db.chainLinkEntry.create({ data: { chainLinkId: linkId, body: checkInConfirmationLine(stepKey, actor.userName ?? "Your team", source), authorId: actor.userId, authorName, authorSideKey: sideKey, authorAgencyId: actor.agencyId, authorBusinessId: actor.businessId }, select: { body: true, createdAt: true } });
    entry = { at: created.createdAt.toISOString(), body: created.body, authorName };
  } else {
    await db.chainNodeStepMark.deleteMany({ where: { chainLinkId: linkId, sideKey, stepKey } });
    const body = source ? checkInCorrectionLine(stepKey, actor.userName ?? "Your team", source) : checkInUnconfirmationLine(stepKey, actor.userName ?? "Your team");
    const created = await db.chainLinkEntry.create({ data: { chainLinkId: linkId, body, authorId: actor.userId, authorName, authorSideKey: sideKey, authorAgencyId: actor.agencyId, authorBusinessId: actor.businessId }, select: { body: true, createdAt: true } });
    entry = { at: created.createdAt.toISOString(), body: created.body, authorName };
  }
  // Record the authority transition (atomic with the toggle). Only when the state actually CHANGED —
  // a no-op re-toggle writes no decision. 'manual' when no evidence context, else 'evidence'.
  if (active && canonicalCurrentState !== targetState) {
    await insertDecision(db, { scopeKey: sideKey, agencyId: actor.agencyId, sideKey, targetKind: "chain_link", targetId: linkId, positionFamily, decidedState: targetState, basisKind: evidenceCtx ? "evidence" : "manual", basisCorrespondenceKey: evidenceCtx?.basisCorrespondenceKey ?? null, actorUserId: actor.userId, auditCorrelationId: evidenceCtx?.auditCorrelationId ?? null });
  }
  const marks = await db.chainNodeStepMark.findMany({ where: { chainLinkId: linkId, sideKey }, select: { stepKey: true } });
  const steps = marks.map((m) => m.stepKey);
  const allIn = steps.length === CHECK_IN_STEPS.length;
  if (allIn && !link?.exchangeReadyConfirmedAt) {
    await db.chainLink.update({ where: { id: linkId }, data: { exchangeReadyConfirmedAt: new Date(), exchangeReadyConfirmedById: actor.userId } });
  } else if (!allIn && link?.exchangeReadyConfirmedAt) {
    await db.chainLink.update({ where: { id: linkId }, data: { exchangeReadyConfirmedAt: null, exchangeReadyConfirmedById: null } });
  }
  return { steps, entry, decision };
}

// C2, CONTROLLED REAPPLICATION (doc 31 v2 §5 / EC-15). Resolve a HELD conflict by FORCE-applying the
// correction's state and appending a 'reapplication' DECISION that supersedes the held one — WITHOUT
// inserting another evidence row (the correction's CorrespondenceAction already exists; evidence-dedup is a
// SEPARATE responsibility from decision-dedup). Human-approved + idempotent via the caller
// (consumeApprovalOnTx); this is the apply half, run INSIDE that approval transaction on the app client.
// Returns the resolved step set. Does NOT re-validate scope/supersession — the caller does that + binds it.
export async function resolveChainConflictSvc(
  actor: ChainActor,
  args: { linkId: string; stepKey: string; done: boolean; source: string | null; correctionKey: string; prevDecisionId: string | null; approvalRef: string; auditCorrelationId?: string | null; sideKey: string },
  db: TxClient,
): Promise<{ steps: string[] }> {
  const { linkId, stepKey, done, source, correctionKey, prevDecisionId, approvalRef, sideKey } = args;
  const authorName = actor.userName;
  if (done) {
    await db.chainNodeStepMark.upsert({ where: { chainLinkId_sideKey_stepKey: { chainLinkId: linkId, sideKey, stepKey } }, create: { chainLinkId: linkId, sideKey, stepKey, markedById: actor.userId, markedByName: actor.userName }, update: {} });
  } else {
    await db.chainNodeStepMark.deleteMany({ where: { chainLinkId: linkId, sideKey, stepKey } });
  }
  const body = done ? checkInConfirmationLine(stepKey, actor.userName ?? "Your team", source) : checkInCorrectionLine(stepKey, actor.userName ?? "Your team", source ?? "the correspondence");
  await db.chainLinkEntry.create({ data: { chainLinkId: linkId, body, authorId: actor.userId, authorName, authorSideKey: sideKey, authorAgencyId: actor.agencyId, authorBusinessId: actor.businessId } });
  await insertDecision(db, { scopeKey: sideKey, agencyId: actor.agencyId, sideKey, targetKind: "chain_link", targetId: linkId, positionFamily: `chain_step:${stepKey}`, decidedState: done ? "done" : "undone", basisKind: "reapplication", basisCorrespondenceKey: correctionKey, actorUserId: actor.userId, approvalRef, prevDecisionId, reason: "authorised resolution of a held conflict", auditCorrelationId: args.auditCorrelationId ?? null });
  const marks = await db.chainNodeStepMark.findMany({ where: { chainLinkId: linkId, sideKey }, select: { stepKey: true } });
  const steps = marks.map((m) => m.stepKey);
  const allIn = steps.length === CHECK_IN_STEPS.length;
  const link = await db.chainLink.findUnique({ where: { id: linkId }, select: { exchangeReadyConfirmedAt: true } });
  if (allIn && !link?.exchangeReadyConfirmedAt) await db.chainLink.update({ where: { id: linkId }, data: { exchangeReadyConfirmedAt: new Date(), exchangeReadyConfirmedById: actor.userId } });
  else if (!allIn && link?.exchangeReadyConfirmedAt) await db.chainLink.update({ where: { id: linkId }, data: { exchangeReadyConfirmedAt: null, exchangeReadyConfirmedById: null } });
  return { steps };
}

// obs #4 — resolve a held contradiction by RETAINING the current authoritative position (NOT applying
// the correction). Mirrors resolveChainConflictSvc's safeguards (human-approved + idempotent via the
// caller) but performs NO canonical mutation: the mark is unchanged. It appends a `manual` affirmation
// decision (decidedState = the retained state) that cites the DISMISSED contradiction, so the held
// conflict is resolved (the latest decision is no longer a conflict annotation) while the position
// stands. Run INSIDE the approval transaction on the app client. Does NOT re-validate scope — the
// caller binds + re-validates. Never weakens authority: a manual decision is itself override-protected.
export async function resolveChainRetainSvc(
  actor: ChainActor,
  args: { linkId: string; stepKey: string; retainedState: "done" | "undone"; source: string; correctionKey: string; prevDecisionId: string | null; approvalRef: string; auditCorrelationId?: string | null; sideKey: string },
  db: TxClient,
): Promise<{ steps: string[]; retainedState: "done" | "undone" }> {
  const { linkId, stepKey, retainedState, source, correctionKey, prevDecisionId, approvalRef, sideKey } = args;
  const authorName = actor.userName;
  // NO mark change — the position is retained exactly as it stands.
  await db.chainLinkEntry.create({ data: { chainLinkId: linkId, body: checkInRetentionLine(stepKey, actor.userName ?? "Your team", source, retainedState === "done"), authorId: actor.userId, authorName, authorSideKey: sideKey, authorAgencyId: actor.agencyId, authorBusinessId: actor.businessId } });
  await insertDecision(db, { scopeKey: sideKey, agencyId: actor.agencyId, sideKey, targetKind: "chain_link", targetId: linkId, positionFamily: `chain_step:${stepKey}`, decidedState: retainedState, basisKind: "manual", basisCorrespondenceKey: correctionKey, actorUserId: actor.userId, approvalRef, prevDecisionId, reason: `affirmed the current position; the contradicting email from ${source} was reviewed and dismissed`, auditCorrelationId: args.auditCorrelationId ?? null });
  const marks = await db.chainNodeStepMark.findMany({ where: { chainLinkId: linkId, sideKey }, select: { stepKey: true } });
  return { steps: marks.map((m) => m.stepKey), retainedState };
}

// D, bulk confirm-ready / undo. `evidenceAttribution` behaves as in toggleChainStepSvc.
export async function setChainExchangeReadySvc(actor: ChainActor, linkId: string, ready: boolean, priorSteps: string[] | null, contextTransactionId?: string, db: TxClient = prisma, evidenceAttribution?: string | null): Promise<{ steps: string[]; entry: { id: string; at: string; body: string; authorName: string | null } | null }> {
  if (priorSteps) { for (const k of priorSteps) if (!CHECK_IN_STEP_KEYS.has(k)) throw new Error("Unknown step."); }
  const { sideKey } = await resolveNodeWriteScope(actor, linkId, contextTransactionId, db);
  const link = await db.chainLink.findUnique({ where: { id: linkId }, select: { stubAgencyName: true, claimedBy: { select: { firmName: true } } } });
  const desired = ready ? CHECK_IN_STEPS.map((s) => s.key) : (priorSteps ?? []);
  const desiredSet = new Set(desired);
  const current = await db.chainNodeStepMark.findMany({ where: { chainLinkId: linkId, sideKey }, select: { stepKey: true } });
  const currentSet = new Set(current.map((m) => m.stepKey));
  const toAdd = desired.filter((k) => !currentSet.has(k));
  const toRemove = [...currentSet].filter((k) => !desiredSet.has(k));
  for (const stepKey of toAdd) {
    await db.chainNodeStepMark.upsert({ where: { chainLinkId_sideKey_stepKey: { chainLinkId: linkId, sideKey, stepKey } }, create: { chainLinkId: linkId, sideKey, stepKey, markedById: actor.userId, markedByName: actor.userName }, update: {} });
  }
  if (toRemove.length) await db.chainNodeStepMark.deleteMany({ where: { chainLinkId: linkId, sideKey, stepKey: { in: toRemove } } });
  const allIn = desired.length === CHECK_IN_STEPS.length;
  if (allIn) {
    await db.chainLink.update({ where: { id: linkId }, data: { exchangeReadyConfirmedAt: new Date(), exchangeReadyConfirmedById: actor.userId } });
  } else {
    await db.chainLink.updateMany({ where: { id: linkId, exchangeReadyConfirmedAt: { not: null } }, data: { exchangeReadyConfirmedAt: null, exchangeReadyConfirmedById: null } });
  }
  const authorName = actor.userName;
  // Source is the evidence sender only; a manual ready-confirm supplies none (EC-05/06).
  const source = evidenceAttribution ?? null;
  const created = await db.chainLinkEntry.create({ data: { chainLinkId: linkId, body: ready ? checkInReadyConfirmationLine(actor.userName ?? "Your team", source) : checkInRevertReadyLine(actor.userName ?? "Your team"), authorId: actor.userId, authorName, authorSideKey: sideKey, authorAgencyId: actor.agencyId, authorBusinessId: actor.businessId }, select: { id: true, body: true, createdAt: true } });
  return { steps: desired, entry: { id: created.id, at: created.createdAt.toISOString(), body: created.body, authorName } };
}

// E, set/remove a private neighbour-solicitor note.
export async function setChainNodeSolicitorSvc(actor: ChainActor, linkId: string, side: "buyer" | "seller", input: ChainSolicitorInput, contextTransactionId?: string): Promise<{ ok: true }> {
  if (side !== "buyer" && side !== "seller") throw new Error("Unknown side.");
  const firm = input.firm.trim();
  if (!firm) throw new Error("A firm name is required.");
  const { sideKey } = await resolveNodeWriteScope(actor, linkId, contextTransactionId);
  const fields = { firmId: input.firmId?.trim() || null, contactId: input.contactId?.trim() || null, firmName: firm, handlerName: input.handler?.trim() || null, handlerPhone: input.phone?.trim() || null, handlerEmail: input.email?.trim() || null, markedById: actor.userId, markedByName: actor.userName };
  await prisma.chainNodeSolicitor.upsert({ where: { chainLinkId_sideKey_side: { chainLinkId: linkId, sideKey, side } }, create: { chainLinkId: linkId, sideKey, side, ...fields }, update: fields });
  return { ok: true };
}

export async function removeChainNodeSolicitorSvc(actor: ChainActor, linkId: string, side: "buyer" | "seller", contextTransactionId?: string, db: TxClient = prisma): Promise<{ ok: true }> {
  const { sideKey } = await resolveNodeWriteScope(actor, linkId, contextTransactionId, db);
  await db.chainNodeSolicitor.deleteMany({ where: { chainLinkId: linkId, sideKey, side } });
  return { ok: true };
}

// F, per-side completeness mark (authorised via the caller's OWN file, Law 7).
export async function setChainCompleteSvc(actor: ChainActor, transactionId: string, complete: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
  const file = await prisma.propertyTransaction.findFirst({ where: scopeOwnershipWhere(actor.scope, transactionId), select: { agencyId: true, chainLink: { select: { chainId: true } } } });
  if (!file?.chainLink) return { ok: false, error: "This sale isn't in a chain." };
  const chainId = file.chainLink.chainId;
  const sideKey = agencySideKey(file.agencyId);
  if (complete) {
    const topLink = await prisma.chainLink.findFirst({ where: { chainId, branchKey: "" }, orderBy: { position: "asc" }, select: { id: true } });
    if (!topLink) return { ok: false, error: "This chain has no sales yet." };
    await prisma.chainCompletion.upsert({ where: { chainId_sideKey: { chainId, sideKey } }, create: { chainId, sideKey, topConfirmedLinkId: topLink.id, confirmedById: actor.userId }, update: { topConfirmedLinkId: topLink.id, confirmedAt: new Date(), confirmedById: actor.userId } });
  } else {
    await prisma.chainCompletion.deleteMany({ where: { chainId, sideKey } });
  }
  return { ok: true };
}

// G, mark a chain neighbour chased (stamps lastAgentChasedAt). DISTINCT from logging an update.
export async function markChainChasedSvc(actor: ChainActor, chainLinkId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const link = await prisma.chainLink.findUnique({ where: { id: chainLinkId }, select: { chainId: true } });
  if (!link) return { ok: false, error: "That link no longer exists." };
  const inScope = await prisma.propertyTransaction.findFirst({ where: { AND: [scopeTransactionWhere(actor.scope), { chainLink: { chainId: link.chainId } }] }, select: { id: true } });
  if (!inScope) return { ok: false, error: "That chain isn't one of yours." };
  await prisma.chainLink.update({ where: { id: chainLinkId }, data: { lastAgentChasedAt: new Date() } });
  return { ok: true };
}

// H, manual readiness toggle shared by the file Overview + the Push-to-exchange tab.
export async function setChainLinkExchangeReadySvc(actor: ChainActor, chainLinkId: string, ready: boolean, fileTransactionId?: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const link = await prisma.chainLink.findUnique({ where: { id: chainLinkId }, select: { chainId: true, stubPropertyAddress: true, transaction: { select: { propertyAddress: true } } } });
  if (!link) return { ok: false, error: "That link no longer exists." };
  const inScope = await prisma.propertyTransaction.findFirst({ where: { AND: [scopeTransactionWhere(actor.scope), { chainLink: { chainId: link.chainId } }] }, select: { id: true } });
  if (!inScope) return { ok: false, error: "That chain isn't one of yours." };
  await prisma.chainLink.update({ where: { id: chainLinkId }, data: { exchangeReadyConfirmedAt: ready ? new Date() : null, exchangeReadyConfirmedById: ready ? actor.userId : null } });
  if (ready && fileTransactionId) {
    const ownFile = await prisma.propertyTransaction.findFirst({ where: scopeOwnershipWhere(actor.scope, fileTransactionId), select: { id: true } });
    if (ownFile) {
      const address = link.transaction?.propertyAddress ?? link.stubPropertyAddress ?? "another sale in the chain";
      await logActivity(ownFile.id, `${address} ready to exchange. Confirmation received.`, actor.userId).catch(() => {});
    }
  }
  return { ok: true };
}
