// lib/services/mcp-invite.ts
//
// Phase 3 Batch 3B — the privileged app-client bridge for MCP INVITATIONS (portal invite).
// The canonical portal-invite service (lib/services/portal-invite.ts) renders + records on the
// app client and dispatches the external email directly (not via the MCP outbound queue), so the
// MCP path runs it through the app client here — exactly as the broker-assign bridge does
// (lib/services/professional-assign.ts). Isolation is the app-layer gate: the bound approval is
// re-checked inside the SAME transaction (consumeApprovalOnTx) AND the contact's sale is
// re-verified in the actor's scope (scopeOwnershipWhere) here, so a cross-scope contact writes
// and sends nothing — it NEVER relies solely on a check the MCP tool did earlier (plan §7).
//
// DELIVERY vs the BUSINESS OPERATION (founder's particular attention, plan §2.5):
//   • The invitation BOOKKEEPING (the "Portal invite" OutboundMessage marker the link-sent signal
//     reads) is a STATE CHANGE that must persist so read-back works — it is recorded regardless of
//     delivery mode.
//   • The external SendGrid DELIVERY is suppressed on any non-production environment (intercept):
//     we record the issuance in-transaction and do NOT dispatch. On production-live we dispatch
//     through the EXACT canonical send path post-commit (byte-identical to the UI invite). The
//     tool response is the honesty gate: held-not-delivered vs accepted.
//   • Idempotency (McpIdempotencyKey, keyed on the approval) guarantees one-time either way.

import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { isLiveContact } from "@/lib/mcp/repo/current-buyer";
import { agentAddressState, agentInviteState } from "@/lib/mcp/actions/chain-agent-mail";
import type { PrismaClient } from "@prisma/client";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { consumeApprovalOnTx, hashPayload, type ApprovalBinding } from "@/lib/mcp/actions/persistence";
import { renderPortalInviteByToken, recordPortalInviteOutbound, sendPortalInviteByToken } from "@/lib/services/portal-invite";
import { requireActorStubManage, canActorManageChain, chainHasForeignClaimedNode, type ChainActor } from "@/lib/services/chain-intel";
import { markChainLinkInvited, loadChainLinkForInvite, dispatchChainInviteEmail, renderChainInviteEmail } from "@/lib/chain/invite";
import { removeChainLink, updateChainLinkStub, moveChainLinkAdjacent, applyCreateChainV2, applyAddChainLink, applyInsertLinkAdjacent, applyAddChainBranch, applySelfLinkOwnSale, MAX_ONWARD_BRANCHES, type SelfLinkFailReason } from "@/lib/services/chains";

// ── Preview renders (privileged, READ-ONLY) ──────────────────────────────────────
// Render the ACTUAL email a portal/chain invite would send, for the approval preview, so the
// user sees the real sender, subject and body BEFORE approving — not just "an invite will be
// sent". renderPortalInviteByToken / renderChainInviteEmail are pure no-write renders on the
// app client (they read agency sender config the restricted role isn't granted), so the MCP
// invite previews reach them through this bridge, exactly as the SEND reaches the executors
// below. The secure link (the credential) is REDACTED from the disclosed body.

export async function renderPortalInvitePreview(token: string, origin: string): Promise<{ from: string; replyTo: string | null; subject: string; bodyPreview: string } | { error: string }> {
  const r = await renderPortalInviteByToken(token, origin);
  if ("error" in r) return r;
  const bodyPreview = r.text.split(token).join("[secure portal link]").replace(/\n{3,}/g, "\n\n").trim().slice(0, 800);
  return { from: r.fromAddr, replyTo: r.replyTo ?? null, subject: r.subject, bodyPreview };
}

export async function renderChainInvitePreview(linkId: string, sentByName: string): Promise<{ from: string; replyTo: string; to: string; subject: string; bodyPreview: string; originatorAgency: string } | { error: string }> {
  const link = await loadChainLinkForInvite(linkId);
  if (!link) return { error: "That chain placeholder was not found." };
  const PLACEHOLDER = "PREVIEW_ONLY_TOKEN";
  const rendered = await renderChainInviteEmail(link, PLACEHOLDER, sentByName);
  if (!rendered) return { error: "That placeholder has no agent email, so no invite can be rendered." };
  const bodyPreview = rendered.text.split(PLACEHOLDER).join("[secure claim link]").replace(/\n{3,}/g, "\n\n").trim().slice(0, 800);
  return { from: rendered.from, replyTo: rendered.replyTo, to: rendered.to, subject: rendered.subject, bodyPreview, originatorAgency: rendered.originatorAgency };
}

export interface PortalInviteExecParams {
  ref: string;
  expected: ApprovalBinding;
  idempotencyKey: string;
  actorUserId: string;
  actorRole: string | null;
  grantId?: string | null;
  token: string;
  saleId: string; // the in-scope sale id the tool verified; re-verified here
  scope: AccessScope;
  origin: string;
  deliveryLive: boolean;
}

export type PortalInviteExecResult =
  | { ok: true; firstName: string; held: boolean }
  | { replay: true }
  | { error: string };

/**
 * Execute an approved portal invite. Renders (read-only), re-verifies scope independently, consumes
 * the bound approval atomically, records the issuance bookkeeping (intercept) or dispatches the
 * canonical send (production-live) post-commit. `db` is injected in tests (the embedded DB).
 */
export async function executePortalInviteWithApproval(params: PortalInviteExecParams, db: PrismaClient = prisma): Promise<PortalInviteExecResult> {
  const rendered = await renderPortalInviteByToken(params.token, params.origin, db);
  if ("error" in rendered) return { error: rendered.error };

  // Independent re-gate (plan §7): the contact's sale must be in the actor's scope, re-checked here
  // from the actor's own scope — not trusting the tool's earlier read. Also pins it to the previewed sale.
  if (rendered.contact.transaction.id !== params.saleId) return { error: "That contact is not on the sale you previewed." };
  const inScope = await db.propertyTransaction.findFirst({ where: scopeOwnershipWhere(params.scope, rendered.contact.transaction.id), select: { id: true } });
  if (!inScope) return { error: "That contact is not on a sale in your scope." };

  const res = await db.$transaction((tx) =>
    consumeApprovalOnTx(
      tx,
      { ref: params.ref, expected: params.expected, idempotencyKey: params.idempotencyKey, actorUserId: params.actorUserId, executingGrantId: params.grantId },
      async (innerTx) => {
        if (!await isLiveContact(innerTx, params.scope, params.saleId, rendered.contact.id)) {
          throw new Error("This contact is no longer on the current sale.");
        }
        // INTERCEPT: record the issuance bookkeeping now so read-back works, as HELD (status
        // 'queued', no sentAt) so the canonical delivery reader reports it HELD, never
        // "sent"/"accepted"/"delivered". LIVE: record nothing here — the canonical send path
        // records its own OutboundMessage post-commit (no double record) with sentAt stamped.
        if (!params.deliveryLive) {
          await recordPortalInviteOutbound(innerTx, rendered, { status: "held", actingUserId: params.actorUserId, actingUserRole: params.actorRole });
        }
      },
    ),
  );
  if ("replay" in res) return { replay: true };

  if (params.deliveryLive) {
    // Production-live: dispatch through the EXACT canonical path (render + send + record), so the
    // MCP send is byte-identical to the UI invite. Idempotency already consumed, so a retry can't
    // reach here twice. A send failure is recorded as 'failed' by the canonical path (re-preview to retry).
    await sendPortalInviteByToken(params.token, { origin: params.origin, actingUserId: params.actorUserId, actingUserRole: params.actorRole });
  }
  return { ok: true, firstName: rendered.firstName, held: !params.deliveryLive };
}

// ── Chain-neighbour invitations (email_invite / resend / share_link / revoke_share) ──
// ChainLink is NOT granted to the restricted role, so this runs on the app client (like the
// existing chain controlled-reapplication bridge). The approval is consumed AND the actor-built
// canManageStub gate (requireActorStubManage) is re-applied INSIDE the same transaction — never
// trusting the tool's earlier check. The invite credential + SENT state (markChainLinkInvited) and
// the share-link mint/revoke are STATE CHANGES recorded in-tx, so they persist even when the
// external email is intercepted on staging; the email dispatches POST-COMMIT, live only.

export type ChainInviteAction = "email_invite" | "resend" | "share_link" | "revoke_share";

export interface ChainInviteExecParams {
  ref: string;
  expected: ApprovalBinding;
  idempotencyKey: string;
  actorUserId: string;
  grantId?: string | null;
  actor: ChainActor;
  nodeRef: string;
  action: ChainInviteAction;
  inviteToken: string | null; // minted by the caller for email_invite/resend; null otherwise
  deliveryLive: boolean;
  shareBaseUrl: string;
}

export type ChainInviteExecResult =
  | { ok: true; shareUrl: string | null; held: boolean }
  | { replay: true; shareUrl: string | null }
  | { error: string };

export async function executeChainInviteWithApproval(params: ChainInviteExecParams, db: PrismaClient = prisma): Promise<ChainInviteExecResult> {
  const { actor, nodeRef, action } = params;
  const res = await db.$transaction((tx) =>
    consumeApprovalOnTx(
      tx,
      { ref: params.ref, expected: params.expected, idempotencyKey: params.idempotencyKey, actorUserId: params.actorUserId, executingGrantId: params.grantId },
      async (t) => {
        // Re-gate in-tx: actor-built canManageStub (claimed-since-preview, permission, cross-agency).
        const link = await requireActorStubManage(actor, nodeRef, t);
        if (action !== "revoke_share" && !link.stubPropertyAddress?.trim()) throw new Error("Add a property before inviting an agent.");
        if (action === "share_link") {
          const token = link.shareToken ?? crypto.randomBytes(32).toString("hex");
          if (!link.shareToken) await t.chainLink.update({ where: { id: link.id }, data: { shareToken: token, shareTokenCreatedAt: new Date() } });
          return { shareUrl: `${params.shareBaseUrl}/claim?token=${token}` };
        }
        if (action === "revoke_share") {
          await t.chainLink.update({ where: { id: link.id }, data: { shareToken: null, shareTokenCreatedAt: null, shareLinkFirstViewedAt: null } });
          return { shareUrl: null };
        }
        if (!link.stubAgentEmail) throw new Error("That placeholder has no agent email recorded.");
        if (params.expected.stateVersion !== agentInviteState(link)) throw new Error("Review the current agent and property first.");
        await markChainLinkInvited(t, link.id, params.inviteToken!, actor.userId);
        return { shareUrl: null, recipient: agentAddressState(link) };
      },
    ),
  );
  if ("replay" in res) {
    if (action === "share_link") {
      const fresh = await db.chainLink.findUnique({ where: { id: nodeRef }, select: { shareToken: true } });
      return { replay: true, shareUrl: fresh?.shareToken ? `${params.shareBaseUrl}/claim?token=${fresh.shareToken}` : null };
    }
    return { replay: true, shareUrl: null };
  }
  // email_invite / resend: dispatch POST-COMMIT, live only. The invite record (SENT + token) already
  // persisted in-tx, so read-back works even though delivery is held on staging.
  let held = true;
  if ((action === "email_invite" || action === "resend") && params.deliveryLive) {
    const forInvite = await loadChainLinkForInvite(nodeRef);
    if (!forInvite || !("recipient" in res.result) || agentAddressState(forInvite) !== res.result.recipient)
      return { error: "The chain changed. The invitation was recorded without sending an email. Check it in TSP." };
    await dispatchChainInviteEmail(forInvite, params.inviteToken!, actor.userName ?? "Your agent");
    held = false;
  }
  return { ok: true, shareUrl: res.result.shareUrl, held };
}

// ── Chain STRUCTURE management (edit_stub / move / remove) ──
// ChainLink is not granted to the restricted role, so this runs on the app client (the chain
// bridge). The actor-built permission gate is re-applied INSIDE the write path (never trusting the
// tool's earlier read). Dynamic class split (plan §2.6/§4): `remove` is always class C (it changes
// shared/claimed structure other participants rely on); `edit_stub` is class C when the chain holds
// a foreign claimed node, else class D; `move` is class D (the canonical service LOCKS it the moment
// any other party has claimed, so it can never touch shared structure). Class C runs atomically
// (approval consume + the structure write co-commit in ONE transaction); class D is approval-free
// like the other internal chain writes. `db` is injected in tests (the embedded DB).

export type ChainStructureAction = "edit_stub" | "move" | "remove";
export interface ChainStructureStub {
  stubPropertyAddress?: string;
  stubAgencyName?: string;
  stubAgentEmail?: string | null;
  stubAgentName?: string | null;
  stubAgentPhone?: string | null;
  stubNotes?: string | null;
}
export interface ChainStructureExecParams {
  actor: ChainActor;
  nodeRef: string;
  action: ChainStructureAction;
  stub?: ChainStructureStub;
  direction?: "up" | "down";
  // Present for class-C actions (remove always; edit_stub when the structure is shared). Absent for
  // class-D actions (move; edit_stub on a wholly-unclaimed / actor-only structure).
  approval?: { ref: string; expected: ApprovalBinding; idempotencyKey: string; grantId?: string | null };
}
export type ChainStructureExecResult =
  | { ok: true; note: string }
  | { replay: true }
  | { locked: true }
  | { noNeighbour: true }
  | { error: string };

// The gate + the canonical write, re-gating from the actor INSIDE the given client/transaction.
async function applyChainStructure(db: PrismaClient | import("@prisma/client").Prisma.TransactionClient, params: ChainStructureExecParams): Promise<ChainStructureExecResult> {
  const { actor, nodeRef, action } = params;
  if (action === "remove") {
    const link = await requireActorStubManage(actor, nodeRef, db); // stub-only + permission, re-checked here
    await removeChainLink(nodeRef, (link as { chainId: string }).chainId, db);
    return { ok: true, note: "Removed the placeholder from the chain and repacked the positions." };
  }
  if (action === "edit_stub") {
    const current = await requireActorStubManage(actor, nodeRef, db);
    if (!current.stubPropertyAddress?.trim()) {
      const search = await db.chainLink.findFirstOrThrow({ where: { id: nodeRef, chainId: current.chainId },
        select: { stubAgentName:true, stubAgentPhone:true, stubAgentEmail:true } });
      if (params.stub?.stubPropertyAddress?.trim()) {
        if (search.stubAgentName || search.stubAgentEmail || search.stubAgentPhone)
          throw new Error("Clear the searching client’s contact details with a separate chainSearch approval before adding a property and agent.");
      } else if (params.stub?.stubAgentName !== undefined || params.stub?.stubAgentPhone !== undefined || params.stub?.stubAgentEmail !== undefined) {
        throw new Error("Use chainSearch for the contact on a link without a property.");
      }
    }
    await updateChainLinkStub(nodeRef, params.stub ?? {}, db);
    return { ok: true, note: "Updated the placeholder's details." };
  }
  // move: agency-aware manage gate + the canonical locked-once-claimed rule.
  const link = await db.chainLink.findUnique({ where: { id: nodeRef }, select: { chainId: true } });
  if (!link) throw new Error("That chain node was not found.");
  if (!(await canActorManageChain(actor, link.chainId, db))) throw new Error("You don't have permission to reorder this chain.");
  // move opens its own swap $transaction, so it needs a full client (class-D path always passes one).
  const r = await moveChainLinkAdjacent(link.chainId, nodeRef, params.direction ?? "up", actor.userId, db as PrismaClient);
  if (!r.ok) {
    if (r.reason === "locked") return { locked: true };
    if (r.reason === "no_neighbour") return { noNeighbour: true };
    throw new Error("That chain node was not found.");
  }
  return { ok: true, note: `Moved the placeholder one step ${params.direction === "down" ? "down" : "up"} the chain.` };
}

export async function executeChainStructureChange(params: ChainStructureExecParams, db: PrismaClient = prisma): Promise<ChainStructureExecResult> {
  if (params.approval) {
    // Class C: atomic — the approval consume + the structure write co-commit in ONE transaction, so a
    // write failure rolls the approval back (retryable) and a replay never re-applies.
    const res = await db.$transaction((tx) =>
      consumeApprovalOnTx(
        tx,
        { ref: params.approval!.ref, expected: params.approval!.expected, idempotencyKey: params.approval!.idempotencyKey, actorUserId: params.actor.userId, executingGrantId: params.approval!.grantId },
        (t) => applyChainStructure(t, params),
      ),
    );
    if ("replay" in res) return { replay: true };
    return res.result;
  }
  // Class D: approval-free internal write (like the other chain writes), gate applied in applyChainStructure.
  return applyChainStructure(db, params);
}

// ── Chain STRUCTURE growth (create / add_node / add_branch / insert / self_link) ──
// Growing a chain (adding placeholders, forking a branch, inserting a middle node), creating a
// brand-new chain around the actor's own sale, and linking/merging the actor's own sale into an
// existing chain. ChainLink is not granted to the restricted role, so this runs on the app client
// (the chain bridge), with the actor-built permission gate re-applied INSIDE the write path (never
// trusting the tool's earlier read, plan §7). Dynamic class split (plan §2.6/§4):
//   • create      -> class D (a wholly-new chain around the actor's own sale; nothing shared yet)
//   • add_node / add_branch / insert -> class D on a wholly-unclaimed/actor-only chain; class C when
//                    the chain already holds a foreign claimed node (shared structure others rely on)
//   • self_link   -> ALWAYS class C (joins/merges into an existing chain other parties may see)
// Class C co-commits the approval consume + the structure write in ONE transaction; class D is
// approval-free. The apply-core extractions (applyCreateChainV2 / applyAddChainLink /
// applyInsertLinkAdjacent / applyAddChainBranch / applySelfLinkOwnSale) run the EXACT canonical
// mutation on the given tx (no getChainV2 read-back needed here). `db` is injected in tests.

const stubIn = (s?: ChainStructureStub) => ({
  stubPropertyAddress: s?.stubPropertyAddress ?? "",
  stubAgencyName: s?.stubAgencyName ?? "",
  stubAgentEmail: s?.stubAgentEmail ?? null,
  stubAgentName: s?.stubAgentName ?? null,
  stubAgentPhone: s?.stubAgentPhone ?? null,
  stubNotes: s?.stubNotes ?? null,
});

export function selfLinkReason(reason: SelfLinkFailReason): string {
  switch (reason) {
    case "same_chain": return "That sale is already in this chain.";
    case "chain_shared": return "That sale's own chain includes another agent's sale, so it can't be merged in here (we never restructure another agent's chain).";
    case "chain_shape": return "That sale sits on a branch of its own chain, so it can't be folded in here.";
    case "at_limit": return `A sale can fork into at most ${MAX_ONWARD_BRANCHES} onward purchases; this one is already at the limit.`;
    case "not_found": return "The anchor node wasn't found in this chain.";
    default: return "That sale can't be linked here.";
  }
}

export type ChainGrowthOp =
  | { kind: "create"; saleId: string; stub?: { direction: "above" | "below" } & ChainStructureStub }
  | { kind: "add_node"; chainId: string; direction: "above" | "below"; stub?: ChainStructureStub }
  | { kind: "add_branch"; chainId: string; forkFromLinkId: string; stub?: ChainStructureStub }
  | { kind: "insert"; chainId: string; anchorLinkId: string; placement: "above" | "below"; stub?: ChainStructureStub }
  | { kind: "self_link"; chainId: string; saleId: string; anchorLinkId: string; placement: "above" | "below" };

export interface ChainGrowthExecParams {
  actor: ChainActor;
  op: ChainGrowthOp;
  // Present for a class-C change (self_link always; add_* when the chain is shared). Absent for class D.
  approval?: { ref: string; expected: ApprovalBinding; idempotencyKey: string; grantId?: string | null };
}
export type ChainGrowthExecResult =
  | { ok: true; note: string }
  | { replay: true }
  | { error: string };

// Gate (built from the actor, re-checked here) + the canonical apply, on the given tx. THROWS on a
// refusal so a class-C path rolls the approval back (it stays usable) and the tool surfaces the reason.
async function applyChainGrowth(tx: import("@prisma/client").Prisma.TransactionClient, actor: ChainActor, op: ChainGrowthOp): Promise<{ note: string }> {
  if (op.kind === "create") {
    const sale = await tx.propertyTransaction.findFirst({ where: scopeOwnershipWhere(actor.scope, op.saleId), select: { id: true, agencyId: true, chainLinkId: true } });
    if (!sale) throw new Error("That sale isn't in your scope.");
    if (sale.chainLinkId) throw new Error("That sale is already in a chain. Add nodes to its existing chain, or use self_link to join it to another chain.");
    if (!sale.agencyId) throw new Error("That sale has no owning agency, so a chain can't be created for it here.");
    const hasStub = !!op.stub && !!(op.stub.stubPropertyAddress || op.stub.stubAgencyName || op.stub.stubAgentEmail);
    const stubs = hasStub ? [{ direction: op.stub!.direction, ...stubIn(op.stub) }] : [];
    await applyCreateChainV2(tx, { transactionId: sale.id, agencyId: sale.agencyId, userId: actor.userId, stubs });
    return { note: `Created a new chain for this sale${hasStub ? ` with one placeholder ${op.stub!.direction} it` : ""}.` };
  }
  if (op.kind === "add_node") {
    if (!(await canActorManageChain(actor, op.chainId, tx))) throw new Error("You don't have permission to add to this chain.");
    await applyAddChainLink(tx, { chainId: op.chainId, userId: actor.userId, direction: op.direction, ...stubIn(op.stub) });
    return { note: `Added a placeholder ${op.direction === "above" ? "above (up the chain)" : "below (down the chain)"}.` };
  }
  if (op.kind === "insert") {
    if (!(await canActorManageChain(actor, op.chainId, tx))) throw new Error("You don't have permission to add to this chain.");
    const r = await applyInsertLinkAdjacent(tx, { chainId: op.chainId, userId: actor.userId, anchorLinkId: op.anchorLinkId, placement: op.placement, ...stubIn(op.stub) });
    if (!r.ok) throw new Error("The anchor node wasn't found in this chain.");
    return { note: `Inserted a placeholder ${op.placement} the anchor node.` };
  }
  if (op.kind === "add_branch") {
    if (!(await canActorManageChain(actor, op.chainId, tx))) throw new Error("You don't have permission to add to this chain.");
    const r = await applyAddChainBranch(tx, { chainId: op.chainId, forkFromLinkId: op.forkFromLinkId, userId: actor.userId, ...stubIn(op.stub) });
    if (!r.ok) throw new Error(r.reason === "at_limit" ? `A sale can fork into at most ${MAX_ONWARD_BRANCHES} onward purchases; this one is already at the limit.` : "That fork node wasn't found in this chain.");
    return { note: "Added an onward-purchase branch." };
  }
  // self_link (always class C): join/merge the actor's OWN sale into an existing chain.
  const sale = await tx.propertyTransaction.findFirst({ where: scopeOwnershipWhere(actor.scope, op.saleId), select: { id: true, chainLinkId: true } });
  if (!sale) throw new Error("That sale isn't in your scope.");
  if (!(await canActorManageChain(actor, op.chainId, tx))) throw new Error("You don't have permission to link into this chain.");
  const willMerge = !!sale.chainLinkId;
  const r = await applySelfLinkOwnSale(tx, { chainId: op.chainId, userId: actor.userId, transactionId: op.saleId, context: { kind: "between", anchorLinkId: op.anchorLinkId, placement: op.placement }, scope: actor.scope });
  if (!r.ok) throw new Error(selfLinkReason(r.reason));
  return { note: willMerge ? `Merged your sale's chain into this chain, ${op.placement} the anchor node.` : `Linked your sale into this chain, ${op.placement} the anchor node.` };
}

// Bind both the destination and the file being joined. A single sale can
// acquire an entire chain between preview and approval. A count alone also
// misses reordering, substitutions and address changes.
export async function chainGrowthVersion(
  db: import("@prisma/client").Prisma.TransactionClient, actor: ChainActor,
  action: string, saleId: string, target: string,
) {
  const source = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(actor.scope, saleId),
    select: { id: true, propertyAddress: true, activeBuyerRoundId: true, status: true,
      chainLinkId: true, chainLink: { select: { chainId: true } } },
  });
  if (!source) throw new Error("This sale is no longer available.");
  const incoming = source.chainLink?.chainId;
  const ids = action === "self_link" && incoming ? [target, incoming] : [target];
  const links = await db.chainLink.findMany({
    where: { chainId: { in: ids } },
    orderBy: [{ chainId: "asc" }, { branchKey: "asc" }, { position: "asc" }, { id: "asc" }],
    select: { id: true, chainId: true, position: true, branchKey: true, forkFromLinkId: true,
      transactionId: true, claimedByUserId: true, stubPropertyAddress: true, stubAgencyName: true,
      transaction: { select: { propertyAddress: true, agencyId: true, progressionBusinessId: true } } },
  });
  return "chain-review-v2:" + hashPayload({ action, target, source, links });
}

export async function executeChainGrowth(params: ChainGrowthExecParams, db: PrismaClient = prisma): Promise<ChainGrowthExecResult> {
  const txOpts = { timeout: 20_000, maxWait: 10_000, isolationLevel: "Serializable" } as const;
  try {
    if (params.approval) {
      // Class C: atomic — approval consume + the structure write co-commit in ONE transaction.
      const res = await db.$transaction((tx) =>
        consumeApprovalOnTx(
          tx,
          { ref: params.approval!.ref, expected: params.approval!.expected, idempotencyKey: params.approval!.idempotencyKey, actorUserId: params.actor.userId, executingGrantId: params.approval!.grantId },
          async t => {
            const { expected } = params.approval!;
            const { op, actor } = params;
            if (op.kind === "create" || (op.kind === "self_link" && op.saleId !== expected.saleId) ||
                expected.stateVersion !== await chainGrowthVersion(t, actor, op.kind, expected.saleId, op.chainId)) {
              throw new Error("The chain changed. Review both sales again in TSP.");
            }
            return applyChainGrowth(t, actor, op);
          },
        ),
      txOpts);
      if ("replay" in res) return { replay: true };
      return { ok: true, note: res.result.note };
    }
    // Class D: approval-free internal write; the actor gate is applied inside applyChainGrowth.
    const r = await db.$transaction(async tx => {
      const { op, actor } = params;
      if (op.kind === "self_link" || (op.kind !== "create" && await chainHasForeignClaimedNode(actor, op.chainId, tx))) {
        throw new Error("Review and approve this chain change in TSP first.");
      }
      return applyChainGrowth(tx, actor, op);
    }, txOpts);
    return { ok: true, note: r.note };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
