// lib/mcp/db/mcp-client.ts
//
// The MCP database client. Bound to the RESTRICTED tsp_mcp role ONLY — there is no
// code path from here to the privileged app connection, so MCP queries can never
// fall back to a trusted connection. Every scoped operation runs inside a
// transaction that first sets the MCP identity/scope as TRANSACTION-LOCAL settings
// (set_config(..., true)), which the RLS policies + write-guard triggers read.
// Because the settings are transaction-local they reset at commit/rollback and
// cannot carry over to the next use of a pooled connection; a query with no
// context set matches no rows and any write RAISEs (fail-closed).

import { Pool, type PoolClient } from "pg";

export interface McpDbContext {
  scope: "agency" | "assigned";
  agency?: string; // for agency scope
  user?: string; // for assigned scope
}

export class McpDb {
  private pool: Pool;
  constructor(connectionString: string, max = 3) {
    this.pool = new Pool({ connectionString, max });
  }

  /** Run `fn` inside a transaction carrying the MCP context (the only safe path). */
  async withContext<T>(ctx: McpDbContext, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('app.mcp', '1', true)");
      await client.query("SELECT set_config('app.mcp_scope', $1, true)", [ctx.scope]);
      await client.query("SELECT set_config('app.mcp_agency', $1, true)", [ctx.agency ?? ""]);
      await client.query("SELECT set_config('app.mcp_user', $1, true)", [ctx.user ?? ""]);
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Run `fn` with NO MCP context set — used to prove fail-closed behaviour and
   * that transaction-local context from a previous use did not carry over to a
   * reused pooled connection. In real use the gateway always uses withContext().
   */
  async withoutContext<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      return await fn(client);
    } finally {
      client.release();
    }
  }

  async end(): Promise<void> {
    await this.pool.end();
  }
}
