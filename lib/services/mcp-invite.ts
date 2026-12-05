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
import type { PrismaClient } from "@prisma/client";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";
import { consumeApprovalOnTx, type ApprovalBinding } from "@/lib/mcp/actions/persistence";
import { renderPortalInviteByToken, recordPortalInviteOutbound, sendPortalInviteByToken } from "@/lib/services/portal-invite";
import { requireActorStubManage, canActorManageChain, type ChainActor } from "@/lib/services/chain-intel";
import { markChainLinkInvited, loadChainLinkForInvite, dispatchChainInviteEmail } from "@/lib/chain/invite";
import { removeChainLink, updateChainLinkStub, moveChainLinkAdjacent } from "@/lib/services/chains";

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
        await markChainLinkInvited(t, link.id, params.inviteToken!, actor.userId);
        return { shareUrl: null };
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
    if (forInvite) await dispatchChainInviteEmail(forInvite, params.inviteToken!, actor.userName ?? "Your agent");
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
    await requireActorStubManage(actor, nodeRef, db);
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
