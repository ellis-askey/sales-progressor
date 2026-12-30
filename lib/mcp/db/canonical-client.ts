// lib/mcp/db/canonical-client.ts
//
// The restricted MCP database client. A Prisma client bound to the tsp_mcp role
// ONLY. It deliberately does NOT import the privileged app client (@/lib/prisma) or
// the Command-Centre client (@/lib/command/prisma) — there is no code path from the
// MCP layer to a trusted connection, so an MCP query can never silently fall back to
// one. Every scoped operation runs inside a transaction that first sets the MCP
// identity/scope as TRANSACTION-LOCAL settings (set_config(..., true)), which the
// RLS policies + write-guard trigger read; they reset at commit/rollback, so they
// cannot carry over to the next use of a pooled connection.

import { PrismaClient, type Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpIdentityRow } from "@/lib/mcp/oauth/identity";

export class McpPrisma {
  readonly client: PrismaClient;
  readonly role = "tsp_mcp";
  constructor(mcpUrl: string) {
    this.client = new PrismaClient({ datasources: { db: { url: mcpUrl } }, log: ["error"] });
  }

  /** The ONLY safe query path: run `fn` inside a transaction carrying the MCP scope. */
  async withScope<T>(scope: AccessScope, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    // MCP must NEVER run as a privileged scope. resolveScope already rejects
    // all/platform; this is the defence-in-depth floor at the DB client itself.
    if (scope.kind !== "agency" && scope.kind !== "assigned" && scope.kind !== "business") {
      throw new Error(`mcpDb refuses scope "${scope.kind}" — only agency / assigned / business are permitted`);
    }
    const kind = scope.kind;
    const agencyIds = scope.kind === "agency" ? scope.agencyIds.join(",") : "";
    const userId = scope.kind === "assigned" ? scope.userId : "";
    const businessId = scope.kind === "business" ? scope.businessId : "";
    const fileActor = scope.mcpFile?.id ?? (scope.kind === "assigned" ? scope.userId : "");
    return this.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.mcp', '1', true)`;
      await tx.$queryRaw`SELECT set_config('app.scope_kind', ${kind}, true)`;
      await tx.$queryRaw`SELECT set_config('app.agency_ids', ${agencyIds}, true)`;
      await tx.$queryRaw`SELECT set_config('app.user_id', ${userId}, true)`;
      await tx.$queryRaw`SELECT set_config('app.business_id', ${businessId}, true)`;
      await tx.$queryRaw`SELECT set_config('app.file_actor', ${fileActor}, true)`;
      return fn(tx);
    });
  }

  /**
   * Transaction carrying BOTH the data scope (so child parent-visibility RLS can
   * see the in-scope PropertyTransaction) AND the acting user id (so the operational
   * tables' RLS applies). Used by the canonical WRITE path, where the write touches
   * scoped child tables and the idempotency/approval tables in one transaction.
   */
  async withScopeAndActor<T>(scope: AccessScope, actorUserId: string, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    if (scope.kind !== "agency" && scope.kind !== "assigned" && scope.kind !== "business") {
      throw new Error(`mcpDb refuses scope "${scope.kind}"`);
    }
    const kind = scope.kind;
    const agencyIds = scope.kind === "agency" ? scope.agencyIds.join(",") : "";
    const businessId = scope.kind === "business" ? scope.businessId : "";
    const fileActor = scope.mcpFile?.id ?? (scope.kind === "assigned" ? scope.userId : "");
    if (fileActor && fileActor !== actorUserId) throw new Error("File identity mismatch");
    return this.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.mcp', '1', true)`;
      await tx.$queryRaw`SELECT set_config('app.scope_kind', ${kind}, true)`;
      await tx.$queryRaw`SELECT set_config('app.agency_ids', ${agencyIds}, true)`;
      await tx.$queryRaw`SELECT set_config('app.business_id', ${businessId}, true)`;
      await tx.$queryRaw`SELECT set_config('app.user_id', ${actorUserId}, true)`;
      await tx.$queryRaw`SELECT set_config('app.file_actor', ${fileActor}, true)`;
      return fn(tx);
    });
  }

  /**
   * Transaction carrying ONLY the acting user's identity (app.mcp + app.user_id),
   * for the MCP-owned operational tables (approvals / idempotency / audit) whose RLS
   * keys on the user, independent of the data scope. One transaction, so SELECT FOR
   * UPDATE + the follow-on writes are atomic.
   */
  async withActor<T>(actorUserId: string, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.mcp', '1', true)`;
      await tx.$queryRaw`SELECT set_config('app.user_id', ${actorUserId}, true)`;
      return fn(tx);
    });
  }

  /**
   * NO context set — only for fail-closed / no-carryover demonstrations. Real use
   * always goes through withScope(). A read here returns 0 rows; a write RAISEs.
   */
  async withoutScope<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.client.$transaction(async (tx) => fn(tx));
  }

  /**
   * Re-read the caller's OWN User identity through the restricted role (RLS limits
   * it to the one row; the column grant hides credentials). Used per request to
   * enforce suspension / role / agency / revocation. No privileged fallback: if
   * this read fails, the caller fails closed.
   */
  async readIdentity(userId: string): Promise<McpIdentityRow | null> {
    return this.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.mcp', '1', true)`;
      await tx.$queryRaw`SELECT set_config('app.user_id', ${userId}, true)`;
      const rows = await tx.$queryRaw<McpIdentityRow[]>`
        SELECT id, name, email, role, "agencyId", "progressionBusinessId", public.mcp_visible_owners() AS "fileOwners",
               "progressionBusinessRole", "canViewAllFiles", "deactivatedAt", "sessionVersion"
        FROM "User" WHERE id = ${userId}`;
      return rows[0] ?? null;
    });
  }

  async end(): Promise<void> {
    await this.client.$disconnect();
  }
}
