import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { documentObjectVersion, downloadDocument } from "@/lib/supabase-storage";
import { formatBytes } from "@/lib/upload/document-upload";
import { consumeApprovalOnTx, hashPayload } from "@/lib/mcp/actions/persistence";
import type { DraftMemo } from "@/lib/mcp/actions/sale-draft-requests";
import { isMcpEnabledForUser, isMcpSuspended } from "./mcp-controls";
import { account, type Subject } from "./mcp-account";
import { locateDraftMemo } from "./mcp-sale-drafts";

const action = "read_draft_memo";

// Drafts have no live sale yet. Author, workspace, active client, revision,
// object version, caller and recipient must all match throughout the read.
async function lookup(db: Prisma.TransactionClient, subject: Subject, ref: DraftMemo) {
  const { me, org, grantId, binding } = await account(db, subject, action, true);
  const grant = await db.mcpOAuthGrant.findFirstOrThrow({
    where: { id: grantId, userId: me.id, revokedAt: null, status: "consumed", realm: "tsp" },
    select: { redirectUri: true, clientId: true },
  });
  const destination = new URL(grant.redirectUri).origin;
  if (!destination || destination === "null") throw new Error();
  const row = await locateDraftMemo(db, me, ref);
  return { grantId, clientId: grant.clientId, binding, org, row, destination };
}

async function inspect(subject: Subject, ref: DraftMemo) {
  if (await isMcpSuspended() || !await isMcpEnabledForUser(subject.identity.id)) throw new Error();
  return prisma.$transaction(tx => lookup(tx, subject, ref), { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function reviewDraftMemo(subject: Subject, ref: DraftMemo) {
  const current = await inspect(subject, ref);
  const { row, org, destination } = current;
  const { memo } = row;
  const version = await documentObjectVersion(memo.path, memo.size, memo.type);
  const stateVersion = hashPayload({ current, version });
  if (hashPayload(await inspect(subject, ref)) !== hashPayload(current)) throw new Error();
  const display = {
    kind: "account" as const, propertyAddress: org.name, heading: "Share one memorandum of sale",
    rows: [
      { label: "Connection", value: destination }, { label: "Agency", value: row.client },
      { label: "Property", value: row.address }, { label: "Document", value: memo.name },
      { label: "Type and size", value: memo.type + " · " + formatBytes(memo.size) },
      { label: "Draft version", value: String(row.revision) }, { label: "Last saved", value: row.updatedAt },
    ],
    bodyLabel: "What you are sharing",
    body: "The assistant will receive this whole memorandum. It may include personal information. Only approve if you can share it. The provider may keep a copy. You cannot recall it once shared.",
    memoReview: { ref, stateVersion },
  };
  return { display, binding: { action, agencyId: org.id, saleId: "account:" + action, stateVersion,
    payloadHash: hashPayload({ display, grant: current.grantId }) }, version };
}

export async function shareDraftMemo(subject: Subject, ref: DraftMemo, approvalRef: string) {
  const { binding: expected, version } = await reviewDraftMemo(subject, ref);
  // Consume before downloading. If the transfer fails, never retry it with this approval.
  const memo = await prisma.$transaction(async db => {
    const current = await lookup(db, subject, ref);
    if (hashPayload({ current, version }) !== expected.stateVersion) throw new Error();
    const used = await consumeApprovalOnTx(db, { ref: approvalRef, actorUserId: subject.identity.id, expected,
      executingGrantId: current.grantId, idempotencyKey: action + ":" + approvalRef }, async () => true);
    if ("replay" in used) throw new Error();
    return current.row.memo;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  const blob = await downloadDocument(memo.path);
  if (blob.type !== memo.type || blob.size !== memo.size) throw new Error();
  const bytes = Buffer.from(await blob.arrayBuffer()).toString("base64");
  const actualVersion = await documentObjectVersion(memo.path, memo.size, memo.type);
  const current = await inspect(subject, ref);
  if (hashPayload({ current, version: actualVersion }) !== expected.stateVersion) throw new Error();
  return { bytes, mimeType: memo.type };
}
