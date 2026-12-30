// lib/services/mcp-sale.ts
//
// Phase 3 Batch 3E — the privileged bridge for the MCP create_sale write. It runs the canonical
// createSaleFlow (the exact flow the new-sale wizard triggers) on the app client, with the bound MCP
// approval consumed ATOMICALLY with the core insert (via createTransaction's opt-in coreTxHook), and
// reports partial setup accurately when the post-core seed fails (recovery is MANUAL, not automatic).
//
// Safety model:
//   • Atomic approval-consume + core insert: the coreTxHook consumes the approval + its idempotency key
//     INSIDE createTransaction's create $transaction (after the insert/round, before commit), so a
//     committed file always has its approval consumed exactly once; a crash rolls BOTH back.
//   • No double-create on retry: the canonical dedupeGuard (advisory lock + re-check) catches a repeat
//     of the same address (the first file exists) and returns the duplicate payload — no second insert,
//     hook never runs. A pre-execute approval-status check refuses a stale/executed approval before any
//     insert. The hook throws on a replay to roll back a pathological concurrent double.
//   • Accurate partial-setup reporting: createSaleFlow commits the core (incl. the approval consume)
//     then seeds milestones/reminders/chain AFTER commit. If the seed throws, the file EXISTS but is
//     incomplete; we detect "the approval was consumed" ⇒ a file was created ⇒ report
//     created-but-setup-incomplete (needs manual recovery), never false success or false no-sale.

import { prisma } from "@/lib/prisma";
import type { PrismaClient, Prisma } from "@prisma/client";
import type { Session } from "next-auth";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { consumeApprovalOnTx, readPersistentApprovalStatus, type ApprovalBinding } from "@/lib/mcp/actions/persistence";
import { createSaleFlow } from "@/app/actions/transactions";

export interface SaleIdentity {
  id: string;
  name: string | null;
  role: string | null;
  agencyId: string | null;
  progressionBusinessId: string | null;
  progressionBusinessRole: string | null;
  canViewAllFiles?: boolean;
}

// Build the session-shaped actor createSaleFlow expects, ENTIRELY from the authenticated MCP identity
// (never from tool args). createSaleFlow + its helpers read only user.{id,name,role,agencyId,
// progressionBusinessId,progressionBusinessRole,canViewAllFiles} — all present here.
export function saleActorFromIdentity(identity: SaleIdentity): Session {
  return { user: { id: identity.id, name: identity.name, email: null, role: identity.role, agencyId: identity.agencyId, progressionBusinessId: identity.progressionBusinessId, progressionBusinessRole: identity.progressionBusinessRole, canViewAllFiles: identity.canViewAllFiles ?? false } } as unknown as Session;
}

export type CreateSaleInput = Parameters<typeof createSaleFlow>[1];

export interface CreateSaleExecParams {
  mcp: McpPrisma;
  actorUserId: string;
  grantId?: string | null;
  agencyId: string; // the EFFECTIVE (file-owning) agency — the client agency for an external-business create
  identity: SaleIdentity;
  input: CreateSaleInput; // forceCreate already set per the approval's bound duplicate decision
  approval: { ref: string; expected: ApprovalBinding; idempotencyKey: string };
  normalisedAddress: string; // agency-scoped dedupe form, for the post-failure file lookup
  // Delivery mode for the post-commit external send on an OUTSOURCED create (the white-labelled
  // intro email). Non-production is always intercept (held); live only on production. The file +
  // its £5-at-add stamp commit regardless; this governs the EMAIL, never the business operation.
  deliveryLive?: boolean;
}

export type CreateSaleExecResult =
  | { kind: "created"; id: string; setupComplete: true; mosAutoConfirmed: boolean; chainFailed: boolean; introHeld: boolean; introSent: false | null }
  | { kind: "created_setup_incomplete"; id: string; setupComplete: false; error: string } // file exists; needs MANUAL recovery
  | { kind: "duplicate"; payload: Record<string, unknown> } // a live file at this address already exists; approval NOT consumed
  | { kind: "already_executed"; id: string | null } // this approval already created the sale (idempotent)
  | { kind: "refused"; error: string };

export async function executeCreateSaleWithApproval(params: CreateSaleExecParams, db: PrismaClient = prisma): Promise<CreateSaleExecResult> {
  // 1. Pre-execute approval gate (before ANY insert): only an APPROVED, not-yet-executed approval may
  //    proceed. An already-executed one means this approval already created its sale — report
  //    idempotently (find the file by its bound address), never create a second.
  const status = await readPersistentApprovalStatus(params.mcp, params.actorUserId, params.approval.ref);
  if (status.action !== "create_sale" || status.saleId !== params.approval.expected.saleId) {
    return { kind: "refused", error: "This approval does not match the sale. Request a new preview." };
  }
  if (status.status === "executed") {
    return { kind: "already_executed", id: await findByNorm(db, params.agencyId, params.normalisedAddress) };
  }
  if (status.status !== "approved") {
    return { kind: "refused", error: status.status === "pending" ? "awaiting the user's approval" : status.status === "rejected" ? "the user rejected this" : status.status === "expired" ? "the approval expired; re-preview" : "unknown approval" };
  }

  const actor = saleActorFromIdentity(params.identity);
  // The hook runs inside createTransaction's core $transaction (after the insert, before commit),
  // consuming the approval + idempotency key so they co-commit with the file. A replay (approval
  // already consumed) throws, rolling back the pathological second insert.
  const coreTxHook = async (tx: Prisma.TransactionClient) => {
    const res = await consumeApprovalOnTx(tx, { ref: params.approval.ref, expected: params.approval.expected, idempotencyKey: params.approval.idempotencyKey, actorUserId: params.actorUserId, executingGrantId: params.grantId }, async () => undefined);
    if ("replay" in res) throw new Error("approval already consumed (concurrent create); refused");
  };

  // The MCP path governs the post-commit external sends itself (suppressPostCommitSends), so the
  // outsourced white-labelled intro email is NEVER fired by the flow — it is dispatched here only on
  // production-live, and HELD (not enqueued, not sent) on every other environment. The £5-at-add
  // stamp co-commits with the file inside the core transaction regardless (it is a DB write, not a
  // Stripe call), so billing is unaffected by the delivery mode.
  const isOutsourced = params.input.progressedBy === "progressor";
  try {
    const result = await createSaleFlow(actor, params.input, { coreTxHook, suppressPostCommitSends: true });
    if (result && typeof result === "object" && "id" in result) {
      const id = (result as { id: string }).id;
      // The shared sender can skip recipients or catch an enqueue error. A resolved
      // promise does not confirm sending. Null means the outcome is unknown.
      let introSent: false | null = false;
      if (isOutsourced && params.deliveryLive) {
        // Production-live only: dispatch the EXACT canonical intro (enqueue → drain), byte-identical
        // to the UI outsourced create. Fire-and-forget (the canonical trigger is fire-and-forget too).
        const { sendOutsourceIntroForTransaction } = await import("@/lib/emails/send-outsource-intro");
        await sendOutsourceIntroForTransaction(id, params.actorUserId).catch(() => {});
        introSent = null;
      } else if (isOutsourced) {
        // HELD intro: record a HELD OutboundMessage (status 'queued', no sentAt) so the held intro
        // shows in get_sale_activity as a held item — accurately represented, NEVER implying delivery
        // (deliveryOf reads queued+no-sentAt => state "held"). Best-effort; a failure here never
        // affects the created file. Mirrors recordPortalInviteOutbound's held shape.
        const names = (params.input.contacts ?? []).map((c) => c.name).filter(Boolean);
        await prisma.outboundMessage.create({
          data: {
            transactionId: id, agencyId: params.agencyId, type: "outbound", channel: "email", method: "email", purpose: "notification",
            status: "queued", isAutomated: false,
            subject: "Buyer and seller introduction",
            content: "White-labelled buyer/seller introduction prepared on outsourced create. HELD on this environment — not sent or delivered.",
            contactIds: [], recipientName: names.join(" and ") || "buyer and seller",
            createdById: params.actorUserId, createdByRole: params.identity.role,
          },
        }).catch(() => {});
      }
      return { kind: "created", id, setupComplete: true, mosAutoConfirmed: !!(result as { mosAutoConfirmed?: boolean }).mosAutoConfirmed, chainFailed: !!(result as { chainFailed?: boolean }).chainFailed, introHeld: isOutsourced && !params.deliveryLive, introSent };
    }
    // A { duplicate } / { contact } return: the insert never happened (dedupeGuard / conflict), the
    // hook never ran, the approval is still unused — surface the duplicate for a fresh decision.
    return { kind: "duplicate", payload: result as Record<string, unknown> };
  } catch (err) {
    // Did the core commit (approval consumed via the hook)? If so, a file exists but the post-core seed
    // failed — report created-but-incomplete (MANUAL recovery), never success, never no-sale.
    const after = await readPersistentApprovalStatus(params.mcp, params.actorUserId, params.approval.ref);
    if (after.status === "executed") {
      const id = await findByNorm(db, params.agencyId, params.normalisedAddress);
      return { kind: "created_setup_incomplete", id: id ?? "(file created; id unresolved)", setupComplete: false, error: (err as Error).message };
    }
    return { kind: "refused", error: (err as Error).message };
  }
}

// Find the (most recent) live file at the agency-scoped normalised address — used only on the
// idempotent / partial-setup paths to resolve the created file's id.
async function findByNorm(db: PrismaClient, agencyId: string, normalisedAddress: string): Promise<string | null> {
  const rows = await db.propertyTransaction.findMany({ where: { agencyId, status: { in: ["active", "on_hold", "withdrawn"] } }, select: { id: true, propertyAddress: true, createdAt: true }, orderBy: { createdAt: "desc" } });
  const hit = rows.find((r) => r.propertyAddress.toLowerCase().replace(/\s+/g, " ").trim() === normalisedAddress);
  return hit?.id ?? null;
}
