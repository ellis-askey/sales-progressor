import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { documentObjectVersion, downloadDocument } from "@/lib/supabase-storage";
import { consumeApprovalOnTx, hashPayload } from "@/lib/mcp/actions/persistence";
import type { ApprovalDisplay } from "@/lib/mcp/http/confirm-page";
import { isMcpEnabledForUser, isMcpSuspended } from "./mcp-controls";
import { account, type Subject } from "./mcp-account";

type Tx = Prisma.TransactionClient;
type Context = Awaited<ReturnType<typeof account>>;
type Destination = { org: Context["org"]; destination: string; stateVersion: string };
const serial = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };

// A single reviewed file on a workspace connection. Each source must enforce
// its own audience, object path and file limits on every lookup.
export function accountFile<Ref, Row>(
  action: "read_support_attachment" | "read_draft_memo",
  locate: (db: Tx, ctx: Context, ref: Ref) => Promise<Row>,
  fileOf: (row: Row) => { path: string; size: number; type: string },
  describe: (row: Row, ref: Ref, context: Destination) => ApprovalDisplay,
) {
  async function lookup(db: Tx, subject: Subject, ref: Ref) {
    const ctx = await account(db, subject, action, true);
    const { me, org, grantId, binding } = ctx;
    const grant = await db.mcpOAuthGrant.findFirstOrThrow({
      where: { id: grantId, userId: me.id, revokedAt: null, status: "consumed", realm: "tsp" },
      select: { redirectUri: true, clientId: true },
    });
    const destination = new URL(grant.redirectUri).origin;
    if (!destination || destination === "null") throw new Error();
    const row = await locate(db, ctx, ref);
    return { grantId, clientId: grant.clientId, binding, org, row, destination };
  }

  async function inspect(subject: Subject, ref: Ref) {
    if (await isMcpSuspended() || !await isMcpEnabledForUser(subject.identity.id)) throw new Error();
    return prisma.$transaction(tx => lookup(tx, subject, ref), serial);
  }

  async function review(subject: Subject, ref: Ref) {
    const current = await inspect(subject, ref);
    const { row, org, destination } = current;
    const file = fileOf(row);
    const version = await documentObjectVersion(file.path, file.size, file.type);
    const stateVersion = hashPayload({ current, version });
    if (hashPayload(await inspect(subject, ref)) !== hashPayload(current)) throw new Error();
    const display = describe(row, ref, { org, destination, stateVersion });
    return { display, binding: { action, agencyId: org.id, saleId: "account:" + action, stateVersion,
      payloadHash: hashPayload({ display, grant: current.grantId }) }, version };
  }

  async function share(subject: Subject, ref: Ref, approvalRef: string) {
    const { binding: expected, version } = await review(subject, ref);
    // Spend the approval before downloading. Require fresh approval even if
    // storage fails, access changes, or the object changes during transfer.
    const file = await prisma.$transaction(async db => {
      const current = await lookup(db, subject, ref);
      if (hashPayload({ current, version }) !== expected.stateVersion) throw new Error();
      const used = await consumeApprovalOnTx(db, { ref: approvalRef, actorUserId: subject.identity.id, expected,
        executingGrantId: current.grantId, idempotencyKey: action + ":" + approvalRef }, async () => true);
      if ("replay" in used) throw new Error();
      return fileOf(current.row);
    }, serial);
    const blob = await downloadDocument(file.path);
    if (blob.type !== file.type || blob.size !== file.size) throw new Error();
    const bytes = Buffer.from(await blob.arrayBuffer()).toString("base64");
    const actualVersion = await documentObjectVersion(file.path, file.size, file.type);
    const current = await inspect(subject, ref);
    if (hashPayload({ current, version: actualVersion }) !== expected.stateVersion) throw new Error();
    return { bytes, mimeType: file.type };
  }
  return { review, share };
}
