// scripts/mcp-smoke.ts
//
// End-to-end self-verification of the synthetic MCP server over the REAL stdio
// transport, using the MCP SDK client — no Claude required. Spawns the server as
// a child, connects as Agency A then Agency B, and proves isolation + retrieval.
// Run: npm run mcp:smoke
//
// SCRIPTS_REGISTRY: ongoing dev tooling for the MCP synthetic foundation
// (package P-D). Delete when superseded by e2e tests against the pilot gateway.
// Author: Connected Intelligence. Date: 2026-11-28.

import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mintSyntheticToken } from "@/lib/mcp/auth";
import { SYNTHETIC_USERS } from "@/lib/mcp/synthetic/fixtures";

const LAUNCHER = resolve(process.cwd(), "scripts/mcp-synthetic-launch.ts");
const DUMMY_DB = "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";

function textOf(result: { content?: Array<{ type: string; text?: string }> }): string {
  return (result.content ?? []).map((c) => c.text ?? "").join("\n");
}

async function connectAs(userKey: string): Promise<Client> {
  const token = mintSyntheticToken({ ...SYNTHETIC_USERS[userKey] });
  const transport = new StdioClientTransport({
    command: process.execPath, // the node binary (absolute) — robust on Windows
    args: ["--import", "tsx", LAUNCHER],
    env: {
      ...process.env,
      MCP_SYNTHETIC_TOKEN: token,
      DATABASE_URL: DUMMY_DB, // never a real url
      DIRECT_URL: DUMMY_DB,
      NODE_ENV: "development",
    },
    stderr: "inherit",
  });
  const client = new Client({ name: "mcp-smoke", version: "0.0.0" });
  await client.connect(transport);
  return client;
}

async function main(): Promise<void> {
  let failures = 0;
  const check = (label: string, ok: boolean) => {
    process.stdout.write(`  ${ok ? "PASS" : "FAIL"}  ${label}\n`);
    if (!ok) failures++;
  };

  process.stdout.write("\n=== Connect as Agency A (director) ===\n");
  const a = await connectAs("user-a-director");
  const aTools = await a.listTools();
  const EXPECTED_TOOLS = ["list_sales", "get_sale_details", "get_sale_milestones", "get_sale_activity", "get_sale_tasks", "get_chain_status", "get_sale_contacts"];
  const aNames = aTools.tools.map((t) => t.name);
  check(`advertises all ${EXPECTED_TOOLS.length} read tools`, EXPECTED_TOOLS.every((n) => aNames.includes(n)));
  const aList = textOf(await a.callTool({ name: "list_sales", arguments: {} }));
  check("Agency A list includes SALE-A1 and SALE-A2", aList.includes("SALE-A1") && aList.includes("SALE-A2"));
  check("Agency A list EXCLUDES SALE-B1 (isolation)", !aList.includes("SALE-B1"));
  const aDetail = textOf(await a.callTool({ name: "get_sale_details", arguments: { saleRef: "SALE-A1" } }));
  check("Agency A can retrieve SALE-A1 details (12 Oak Avenue)", aDetail.includes("12 Oak Avenue"));
  const aDenied = textOf(await a.callTool({ name: "get_sale_details", arguments: { saleRef: "SALE-B1" } }));
  check("Agency A denied SALE-B1 (not-found == forbidden)", /no sale found/i.test(aDenied));

  // Communications (P-H) end-to-end over real stdio.
  const COMMS_TOOLS = ["prepare_email", "preview_email", "send_email"];
  check(`advertises the ${COMMS_TOOLS.length} comms tools`, COMMS_TOOLS.every((n) => aNames.includes(n)));
  const prep = textOf(await a.callTool({ name: "prepare_email", arguments: { saleRef: "SALE-A1", recipientRef: "PURCHASER_A1" } }));
  check("prepare_email returns drafting context, no raw address", /Context for drafting/i.test(prep) && !/@recipient\.example/i.test(prep));
  const emailArgs = { saleRef: "SALE-A1", recipientRef: "PURCHASER_A1", subject: "A quick update on your purchase", body: "Hello Sophie, a short update on 12 Oak Avenue.", milestoneCode: "PM14" };
  const prevRes = await a.callTool({ name: "preview_email", arguments: emailArgs });
  const prevText = textOf(prevRes as { content?: Array<{ type: string; text?: string }> });
  const prevPayload = JSON.parse(((prevRes as { content: Array<{ text: string }> }).content[1]).text) as { approvalRef: string; requiresUserConfirmation: boolean };
  check("preview_email mints a pending approval, not an approval", /NOT approved/i.test(prevText) && prevPayload.requiresUserConfirmation === true);
  const sendUnapproved = textOf(await a.callTool({ name: "send_email", arguments: { ...emailArgs, approvalRef: prevPayload.approvalRef } }));
  check("send_email DENIED without independent human confirmation (Claude cannot self-approve)", /awaiting independent user confirmation|not authorised/i.test(sendUnapproved));
  await a.close();

  process.stdout.write("\n=== Connect as Agency B (director) ===\n");
  const b = await connectAs("user-b-director");
  const bList = textOf(await b.callTool({ name: "list_sales", arguments: {} }));
  check("Agency B list includes SALE-B1", bList.includes("SALE-B1"));
  check("Agency B list EXCLUDES SALE-A1 and SALE-A2 (isolation)", !bList.includes("SALE-A1") && !bList.includes("SALE-A2"));
  await b.close();

  process.stdout.write(`\n${failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`}\n`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  process.stderr.write(`smoke fatal: ${(err as Error).stack ?? err}\n`);
  process.exit(1);
});
