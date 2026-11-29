// scripts/mcp-db-verify.ts
//
// P-G demonstration + verification: proves the DATABASE itself enforces agency
// isolation and write protection for the MCP role, independently of any
// application-level check. Spins up a disposable local Postgres (synthetic),
// then asserts reads/writes are permitted or REFUSED by Postgres (RLS + triggers).
// Run: npm run mcp:db-verify
//
// SCRIPTS_REGISTRY: ongoing dev tooling for the MCP DB-isolation package (P-G).
// Delete when the production restricted-role migration supersedes it.
// Author: Connected Intelligence. Date: 2026-11-28.

import { Pool } from "pg";
import { startDisposablePg } from "@/lib/mcp/db/harness";
import { McpDb } from "@/lib/mcp/db/mcp-client";

const REJECTED = /rejected|security context|row-level security/i;

async function main(): Promise<void> {
  let fails = 0;
  const check = (label: string, ok: boolean, extra?: string) => {
    process.stdout.write(`  ${ok ? "PASS" : "FAIL"}  ${label}${extra ? ` — ${extra}` : ""}\n`);
    if (!ok) fails++;
  };
  const ids = (rows: Array<{ id: string }>) => rows.map((r) => r.id).sort().join(",");

  process.stdout.write("Starting disposable local Postgres (synthetic, embedded)...\n\n");
  const pg = await startDisposablePg();
  const mcp = new McpDb(pg.mcpUrl);
  const mcp1 = new McpDb(pg.mcpUrl, 1); // max:1 → the same physical connection is reused
  const app = new Pool({ connectionString: pg.appUrl });

  try {
    const roles = Object.fromEntries((await app.query("select rolname, rolbypassrls from pg_roles where rolname in ('tsp_app','tsp_mcp')")).rows.map((r) => [r.rolname, r.rolbypassrls]));
    check("tsp_mcp is NOT BYPASSRLS, tsp_app IS (MCP distinguished from ordinary app by role)", roles.tsp_mcp === false && roles.tsp_app === true);

    const appAll = ids((await app.query("select id from property_transaction")).rows);
    check("ordinary app (tsp_app) sees every transaction", appAll === "A1,A2,B1,B2", appAll);

    const aTx = await mcp.withContext({ scope: "agency", agency: "agency-a" }, async (c) => ids((await c.query("select id from property_transaction")).rows));
    check("MCP agency-a reads A1,A2 + B1 (shared chain), NOT B2", aTx === "A1,A2,B1", aTx);

    const aNotes = await mcp.withContext({ scope: "agency", agency: "agency-a" }, async (c) => (await c.query("select transaction_id from sale_note")).rows.map((r) => r.transaction_id).sort().join(","));
    check("MCP agency-a reads only A1's note (private notes NOT shared via the chain)", aNotes === "A1", aNotes);

    const bTx = await mcp.withContext({ scope: "agency", agency: "agency-b" }, async (c) => ids((await c.query("select id from property_transaction")).rows));
    check("MCP agency-b reads B1,B2 + A1 (shared chain), NOT A2", bTx === "A1,B1,B2", bTx);

    const pTx = await mcp.withContext({ scope: "assigned", user: "prog-1" }, async (c) => ids((await c.query("select id from property_transaction")).rows));
    check("MCP assigned progressor reads only its assigned A1 (no chain inheritance)", pTx === "A1", pTx);

    const wA1 = await mcp
      .withContext({ scope: "agency", agency: "agency-a" }, async (c) => {
        await c.query("insert into sale_note(transaction_id, content, kind, created_by) values('A1','logged via mcp','call','mcp')");
      })
      .then(() => "ok")
      .catch((e) => e.message as string);
    check("MCP agency-a WRITE a note to A1 succeeds (trigger stamps agency)", wA1 === "ok", wA1 === "ok" ? undefined : wA1);

    const wB1 = await mcp
      .withContext({ scope: "agency", agency: "agency-a" }, async (c) => { await c.query("insert into sale_note(transaction_id, content) values('B1','should fail')"); })
      .then(() => "write-succeeded-UNEXPECTED")
      .catch((e) => e.message as string);
    check("MCP agency-a WRITE to B1 is REJECTED by the DB (write stricter than read)", REJECTED.test(wB1), wB1.split("\n")[0]);

    const wB2 = await mcp
      .withContext({ scope: "agency", agency: "agency-a" }, async (c) => { await c.query("insert into sale_note(transaction_id, content) values('B2','should fail')"); })
      .then(() => "write-succeeded-UNEXPECTED")
      .catch((e) => e.message as string);
    check("MCP agency-a WRITE to B2 is REJECTED by the DB", REJECTED.test(wB2), wB2.split("\n")[0]);

    const wMs = await mcp
      .withContext({ scope: "agency", agency: "agency-a" }, async (c) => { await c.query("insert into milestone_completion(transaction_id, code, state) values('B1','PM1','complete')"); })
      .then(() => "write-succeeded-UNEXPECTED")
      .catch((e) => e.message as string);
    check("MCP agency-a milestone WRITE to B1 is REJECTED by the DB", REJECTED.test(wMs), wMs.split("\n")[0]);

    const noCtxRead = await mcp.withoutContext(async (c) => (await c.query("select id from property_transaction")).rows.length);
    check("MCP with NO security context reads 0 rows (fail-closed)", noCtxRead === 0, String(noCtxRead));

    const noCtxWrite = await mcp
      .withoutContext(async (c) => { await c.query("insert into sale_note(transaction_id, content) values('A1','no ctx')"); })
      .then(() => "write-succeeded-UNEXPECTED")
      .catch((e) => e.message as string);
    check("MCP with NO security context WRITE is REJECTED (fail-closed)", REJECTED.test(noCtxWrite), noCtxWrite.split("\n")[0]);

    await mcp1.withContext({ scope: "agency", agency: "agency-a" }, async (c) => { await c.query("select id from property_transaction"); });
    const carry = await mcp1.withoutContext(async (c) => (await c.query("select id from property_transaction")).rows.length);
    check("transaction-local context does NOT carry over to a reused pooled connection", carry === 0, String(carry));

    const raw = await mcp.withContext({ scope: "agency", agency: "agency-a" }, async (c) => ids((await c.query("select * from property_transaction")).rows));
    check("even a raw SELECT * (no WHERE) is DB-filtered for the MCP role — no app-level reliance", raw === "A1,A2,B1", raw);
  } finally {
    await mcp.end();
    await mcp1.end();
    await app.end();
    await pg.stop();
  }

  process.stdout.write(`\n${fails === 0 ? "ALL DATABASE-LEVEL CHECKS PASSED" : `${fails} CHECK(S) FAILED`}\n`);
  process.exit(fails === 0 ? 0 : 1);
}

main().catch((e) => {
  process.stderr.write(`db-verify fatal: ${(e as Error).stack ?? e}\n`);
  process.exit(1);
});
