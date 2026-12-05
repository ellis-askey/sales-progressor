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
import { requireActorStubManage, type ChainActor } from "@/lib/services/chain-intel";
import { markChainLinkInvited, loadChainLinkForInvite, dispatchChainInviteEmail } from "@/lib/chain/invite";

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
        // INTERCEPT: record the issuance bookkeeping now so read-back works; delivery is held.
        // LIVE: record nothing here — the canonical send path records its own OutboundMessage
        // post-commit (no double record), with its truthful sent/failed status.
        if (!params.deliveryLive) {
          await recordPortalInviteOutbound(innerTx, rendered, { status: "sent", actingUserId: params.actorUserId, actingUserRole: params.actorRole });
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
