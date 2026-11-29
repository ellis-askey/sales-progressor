// scripts/mcp-canonical-verify.ts
//
// I-1 focused verification: the P-G database-level protections, re-proven against
// the ACTUAL TSP schema + the canonical read path, on an isolated embedded-postgres
// dev DB of fictitious transactions. Proves the MCP layer genuinely uses the
// restricted tsp_mcp role, cannot fall back to a privileged connection, that reads/
// writes/shared-chains/assigned/agency separation are enforced by the DATABASE, and
// that one real canonical property read flows through the complete MCP tool path.
//
// Run: npm run mcp:canonical-verify
//
// SCRIPTS_REGISTRY: dev tooling for Connected-Intelligence package I-1 (canonical
// integration). Delete when the pilot gateway has an equivalent e2e test against a
// shared dev DB. Author: Connected Intelligence. Date: 2026-11-28.

// Dummy app env BEFORE the module graph evaluates (the real connections pass their
// own explicit urls; the harness pushes the schema in a child with its own env).
process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";
process.env.NODE_ENV ??= "development";

type Handler = (args: Record<string, unknown>) => Promise<{ content: Array<{ type: string; text: string }> }>;
const say = (s: string) => process.stdout.write(s + "\n");

async function main(): Promise<void> {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
  const { CanonicalSaleReader } = await import("@/lib/mcp/repo/sale-reader");
  const { registerReadTools } = await import("@/lib/mcp/tools");
  const { FIC } = await import("@/lib/mcp/db/seed-canonical");
  const { Client } = await import("pg");
  const type = await import("@/lib/security/access-scope");

  type AccessScope = import("@/lib/security/access-scope").AccessScope;
  const scopeAgencyA: AccessScope = { kind: "agency", agencyIds: [FIC.agencyA] };
  const scopeAssigned: AccessScope = { kind: "assigned", userId: FIC.userTspProgressor };
  void type;

  let failures = 0;
  const check = (label: string, ok: boolean, detail = "") => {
    say(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
    if (!ok) failures++;
  };

  say("\nBringing up the isolated dev DB (real TSP schema, embedded-postgres)...");
  const pg = await startCanonicalPg({ log: (s) => say("  " + s) });
  const mcp = new McpPrisma(pg.mcpUrl);
  const admin = new Client({ connectionString: pg.superuserUrl });
  await admin.connect();

  try {
    say("\n=== Restricted role + no privileged fallback ===");
    const who = await mcp.withoutScope((tx) => tx.$queryRaw<Array<{ cu: string; su: string }>>`SELECT current_user AS cu, session_user AS su`);
    check("MCP client connects as tsp_mcp (not postgres)", who[0].cu === "tsp_mcp" && who[0].su === "tsp_mcp", `${who[0].su}`);
    const roles = (await admin.query(`SELECT rolname, rolbypassrls FROM pg_roles WHERE rolname IN ('tsp_mcp','tsp_app')`)).rows as Array<{ rolname: string; rolbypassrls: boolean }>;
    const mcpRole = roles.find((r) => r.rolname === "tsp_mcp");
    const appRole = roles.find((r) => r.rolname === "tsp_app");
    check("tsp_mcp is NOT BYPASSRLS; tsp_app IS", mcpRole?.rolbypassrls === false && appRole?.rolbypassrls === true);

    say("\n=== Canonical reads (real PropertyTransaction via tsp_mcp) ===");
    const readerA = new CanonicalSaleReader(mcp, scopeAgencyA);
    const listA = (await readerA.listSales()) as { sales: Array<{ saleRef: string }> };
    const refsA = listA.sales.map((r) => r.saleRef);
    check("Agency A sees A1 + A2", refsA.includes(FIC.saleA1) && refsA.includes(FIC.saleA2), refsA.join(","));
    check("Agency A does NOT see B1 / B2 (DB-enforced isolation)", !refsA.includes(FIC.saleB1) && !refsA.includes(FIC.saleB2));
    const a1 = (await readerA.getSale(FIC.saleA1)) as { address: string } | null;
    check("Agency A retrieves A1 (12 Oak Avenue)", !!a1 && a1.address.includes("12 Oak Avenue"));
    const b1ViaA = await readerA.getSale(FIC.saleB1);
    check("Agency A getSale(B1) is null (not-found == forbidden, DB-refused)", b1ViaA === null);

    const readerAssigned = new CanonicalSaleReader(mcp, scopeAssigned);
    const listAssigned = (await readerAssigned.listSales()) as { sales: Array<{ saleRef: string }> };
    const refsAssigned = listAssigned.sales.map((r) => r.saleRef);
    check("Assigned progressor sees ONLY A1 (no A2/B1)", refsAssigned.length === 1 && refsAssigned[0] === FIC.saleA1, refsAssigned.join(","));

    say("\n=== Shared chain: permitted shared fields only, never the private file ===");
    const shared = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ id: string; propertyAddress: string }>>`SELECT id, "propertyAddress" FROM mcp_chain_shared ORDER BY position`);
    const sharedIds = shared.map((r) => r.id);
    const b1Shared = shared.find((r) => r.id === FIC.saleB1);
    check("Shared-chain view exposes the counterpart B1's shared fields", !!b1Shared && b1Shared.propertyAddress.includes("88 Riverside Walk"));
    check("Shared view is limited to the chain (A1 + B1; not A2/B2)", sharedIds.includes(FIC.saleA1) && sharedIds.includes(FIC.saleB1) && !sharedIds.includes(FIC.saleA2) && !sharedIds.includes(FIC.saleB2));
    check("...but B1's PRIVATE file stays DB-refused via the base table", b1ViaA === null);

    say("\n=== Fail-closed + no context carryover ===");
    const noCtx = await mcp.withoutScope((tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "PropertyTransaction"`);
    check("No MCP context => 0 rows (fail-closed)", noCtx[0].n === 0);
    await readerA.listSales(); // a scoped read on the pool
    const afterScoped = await mcp.withoutScope((tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "PropertyTransaction"`);
    check("Transaction-local context does NOT carry over to a reused connection", afterScoped[0].n === 0);
    const rawAll = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "PropertyTransaction"`);
    const rawIds = rawAll.map((r) => r.id);
    // Agency A's own sales are A1, A2 + the I-5b baseline sales X1, X2 — never B1/B2.
    check("Raw SELECT * (no WHERE) is DB-filtered to agency A's sales only — no app-level reliance", [FIC.saleA1, FIC.saleA2, FIC.saleX1, FIC.saleX2].every((id) => rawIds.includes(id)) && !rawIds.includes(FIC.saleB1) && !rawIds.includes(FIC.saleB2));

    say("\n=== Database-level write protection on the real table ===");
    const inScope = await mcp.withScope(scopeAgencyA, (tx) => tx.$executeRaw`UPDATE "PropertyTransaction" SET status = 'active'::"TransactionStatus" WHERE id = ${FIC.saleA1}`);
    check("In-scope UPDATE (A1 by Agency A) is allowed", inScope === 1, `rows=${inScope}`);
    const outScope = await mcp.withScope(scopeAgencyA, (tx) => tx.$executeRaw`UPDATE "PropertyTransaction" SET status = 'on_hold'::"TransactionStatus" WHERE id = ${FIC.saleB1}`);
    check("Out-of-scope UPDATE (B1 by Agency A) writes NOTHING (DB-refused)", outScope === 0, `rows=${outScope}`);
    const b1Row = (await admin.query(`SELECT status FROM "PropertyTransaction" WHERE id = $1`, [FIC.saleB1])).rows[0] as { status: string };
    check("...and B1 is unchanged", b1Row.status === "active", b1Row.status);

    let outInsertRejected = "";
    try {
      await mcp.withScope(scopeAgencyA, (tx) => tx.$executeRaw`INSERT INTO "PropertyTransaction"(id,"propertyAddress","agencyId",status,"isDemo","updatedAt") VALUES ('fic-x','x',${FIC.agencyB},'active'::"TransactionStatus",false, now())`);
    } catch (err) {
      outInsertRejected = (err as Error).message;
    }
    check("Out-of-scope INSERT is REJECTED by the database", /outside the authorised scope|row-level security/i.test(outInsertRejected), outInsertRejected.split("\n")[0]?.slice(0, 80));

    let noCtxWriteRejected = "";
    try {
      await mcp.withoutScope((tx) => tx.$executeRaw`INSERT INTO "PropertyTransaction"(id,"propertyAddress","agencyId",status,"isDemo","updatedAt") VALUES ('fic-y','y',${FIC.agencyA},'active'::"TransactionStatus",false, now())`);
    } catch (err) {
      noCtxWriteRejected = (err as Error).message;
    }
    check("No-context WRITE is REJECTED (fail-closed)", /no MCP security context|row-level security/i.test(noCtxWriteRejected), noCtxWriteRejected.split("\n")[0]?.slice(0, 80));

    say("\n=== Complete MCP execution path (scope -> tool -> restricted DB -> result) ===");
    const handlers = new Map<string, Handler>();
    registerReadTools(
      { registerTool: (n: string, _c: unknown, h: Handler) => handlers.set(n, h) } as never,
      scopeAgencyA,
      [],
      { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" },
      new CanonicalSaleReader(mcp, scopeAgencyA),
    );
    const listRes = await handlers.get("list_sales")!({});
    const listText = listRes.content.map((c) => c.text).join("\n");
    check("list_sales (canonical) returns A1 through the real tool handler", listText.includes(FIC.saleA1) && /canonical/.test(listText));
    const detailRes = await handlers.get("get_sale_details")!({ saleRef: FIC.saleA1 });
    check("get_sale_details (canonical) returns 12 Oak Avenue", detailRes.content.map((c) => c.text).join("\n").includes("12 Oak Avenue"));
    const deniedRes = await handlers.get("get_sale_details")!({ saleRef: FIC.saleB1 });
    check("get_sale_details (canonical) denies B1 (not-found out of scope)", /No sale found/i.test(deniedRes.content.map((c) => c.text).join("\n")));

    say("\n=== Canonical detail reads (I-3) via the restricted role ===");
    const ms = (await readerA.getMilestones(FIC.saleA1)) as { vendor: Array<{ code: string; status: string }>; purchaser: Array<{ code: string; status: string }> } | null;
    check("milestones: both sides returned from the real catalogue", !!ms && ms.vendor.length > 0 && ms.purchaser.length > 0);
    check("milestones: a completed step reads 'complete'", !!ms && [...ms.vendor, ...ms.purchaser].some((m) => m.status === "complete"));
    check("milestones: VM8 is not_required (freehold NR rule reused)", ms?.vendor.find((m) => m.code === "VM8")?.status === "not_required");
    check("milestones: out-of-scope (B1) => null", (await readerA.getMilestones(FIC.saleB1)) === null);

    const act = (await readerA.getActivity(FIC.saleA1, 5)) as { items: unknown[] } | null;
    check("activity: shows A1's note", !!act && JSON.stringify(act.items).includes("reassured enquiries"));
    check("activity: B1's private notes are NOT reachable (=> null)", (await readerA.getActivity(FIC.saleB1, 5)) === null);

    const con = (await readerA.getContacts(FIC.saleA1)) as { count: number } | null;
    check("contacts: minimised (hasEmail booleans; no raw email leaked)", !!con && con.count >= 2 && !JSON.stringify(con).includes("@fic.example"));
    check("contacts: B1 contacts not reachable (=> null)", (await readerA.getContacts(FIC.saleB1)) === null);

    const tasks = (await readerA.getTasks(FIC.saleA1)) as { count: number } | null;
    check("tasks: query runs under RLS without error", !!tasks && typeof tasks.count === "number");

    const chain = (await readerA.getChain(FIC.saleA1)) as { positions: Array<{ thisSale: boolean }> } | null;
    check("chain: positions include this sale + the shared counterpart", !!chain && chain.positions.some((p) => p.thisSale) && chain.positions.length >= 2);

    const b1child = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "MilestoneCompletion" WHERE "transactionId" = ${FIC.saleB1}`);
    check("DB refuses agency A a raw read of B1's child rows", b1child[0].n === 0);

    say("\n=== Canonical writes (I-5a) via the restricted role ===");
    const { canonicalAddNote, canonicalCreateTask, canonicalMilestonePreview } = await import("@/lib/mcp/repo/canonical-write");
    const { registerCanonicalWriteTools } = await import("@/lib/mcp/write-tools-canonical");
    const actorA = { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" };

    const n1 = await canonicalAddNote(mcp, scopeAgencyA, actorA, { saleId: FIC.saleA1, content: "MCP canonical test note", kind: "note" });
    const noteLanded = (await admin.query(`SELECT count(*)::int AS n FROM "TransactionNote" WHERE "transactionId"=$1 AND content='MCP canonical test note'`, [FIC.saleA1])).rows[0].n;
    check("add note writes a real TransactionNote row", n1.ok && noteLanded === 1);

    await canonicalAddNote(mcp, scopeAgencyA, actorA, { saleId: FIC.saleA1, content: "dup note", kind: "note", idempotencyKey: "wk-1" });
    const dup = await canonicalAddNote(mcp, scopeAgencyA, actorA, { saleId: FIC.saleA1, content: "dup note", kind: "note", idempotencyKey: "wk-1" });
    const dupCount = (await admin.query(`SELECT count(*)::int AS n FROM "TransactionNote" WHERE "transactionId"=$1 AND content='dup note'`, [FIC.saleA1])).rows[0].n;
    check("a duplicate idempotency key does not create a second row", dup.duplicate === true && dupCount === 1);

    await canonicalAddNote(mcp, scopeAgencyA, actorA, { saleId: FIC.saleA1, content: "spoke to the buyer", kind: "call" });
    const callLanded = (await admin.query(`SELECT count(*)::int AS n FROM "TransactionNote" WHERE "transactionId"=$1 AND content LIKE '[Telephone call]%'`, [FIC.saleA1])).rows[0].n;
    check("a telephone record is written (as a call-tagged note)", callLanded === 1);

    const bad = await canonicalAddNote(mcp, scopeAgencyA, actorA, { saleId: FIC.saleB1, content: "should be refused", kind: "note" });
    const leaked = (await admin.query(`SELECT count(*)::int AS n FROM "TransactionNote" WHERE "transactionId"=$1 AND content='should be refused'`, [FIC.saleB1])).rows[0].n;
    check("an out-of-scope note write is DB-refused (no row)", bad.ok === false && leaked === 0);

    const t1 = await canonicalCreateTask(mcp, scopeAgencyA, actorA, { saleId: FIC.saleA1, title: "Chase the solicitor", dueDate: "2026-12-05", kind: "reminder" });
    const taskLanded = (await admin.query(`SELECT count(*)::int AS n FROM "ManualTask" WHERE "transactionId"=$1 AND title='Chase the solicitor'`, [FIC.saleA1])).rows[0].n;
    check("create task/reminder writes a real ManualTask row", t1.ok && taskLanded === 1);
    const tasksRead = (await readerA.getTasks(FIC.saleA1)) as { tasks: Array<{ kind: string }> };
    check("get_sale_tasks now surfaces the manual task", tasksRead.tasks.some((t) => t.kind === "task"));

    const preview = (await canonicalMilestonePreview(mcp, scopeAgencyA, actorA, { saleId: FIC.saleA1, milestoneCode: "PM5" })) as
      | { found: boolean; confirmable: boolean; blockedReason?: string; consequences?: { unlocks: Array<{ certainty: string }>; portal: string }; note: string }
      | null;
    // Grounded + HONEST: a confirmable preview carries real consequences whose unlocks each carry a
    // certainty tag (guaranteed / conditional / undetermined) — nothing uncertain stated as fact; a
    // non-confirmable one gives a real blockedReason. (Updated from the removed canonicalExecutionEnabled
    // / tasksRemindersChase shape — the current preview shape is MilestoneConsequences.)
    check(
      "milestone preview is grounded + honestly tags unestablished consequences",
      !!preview && preview.found && (preview.confirmable
        ? !!preview.consequences && Array.isArray(preview.consequences.unlocks) && preview.consequences.unlocks.every((u) => typeof u.certainty === "string") && typeof preview.consequences.portal === "string"
        : typeof preview.blockedReason === "string"),
    );
    if (preview?.confirmable) {
      const appr = (await admin.query(`SELECT count(*)::int AS n FROM "McpApproval" WHERE sale_id=$1 AND action='confirm_milestone'`, [FIC.saleA1])).rows[0].n;
      check("a confirmable preview mints a persistent approval", !!preview.approvalRef && appr >= 1);
    } else {
      check("a non-confirmable preview issues no approval", preview?.approvalRef == null);
    }

    const auditRows = (await admin.query(`SELECT count(*)::int AS n FROM "McpIntegrationAudit" WHERE tool='add_sale_note'`)).rows[0].n;
    check("writes are recorded in the persistent integration audit", auditRows >= 1);

    // Milestone EXECUTION is enabled (I-5b) but refuses without a valid, independent
    // human confirmation — a bogus approvalRef must NOT execute (Claude can't self-approve).
    const wtools = new Map<string, (a: Record<string, unknown>) => Promise<{ content: Array<{ text: string }> }>>();
    registerCanonicalWriteTools({ registerTool: (n: string, _c: unknown, h: never) => wtools.set(n, h) } as never, scopeAgencyA, actorA, mcp);
    const confRes = await wtools.get("confirm_milestone")!({ saleRef: FIC.saleA1, milestoneCode: "PM5", approvalRef: "not-a-real-approval" });
    const confText = confRes.content.map((c) => c.text).join("\n");
    check("canonical milestone EXECUTION refuses a bogus/unconfirmed approval", /not confirmed|cannot be confirmed/i.test(confText) && !/executed":\s*true/i.test(confText));

    say("\n=== I-6 completion slice 1 (#6 confirmer name, #7 lastActivityAt, #8 chain blockers/holds + inbound/outbound correspondence) ===");

    // #6 — the confirmer's REAL display name is resolvable via the restricted own-row read.
    const ident = await mcp.readIdentity(FIC.userADirector);
    check("#6 confirmer display name resolves (non-empty) via the restricted own-row read", !!ident && typeof ident.name === "string" && ident.name.length > 0);

    // #7 — a manual task created via MCP reliably bumps lastActivityAt (awaited under the
    // restricted tx, not fire-and-forget), matching the UI outcome.
    await admin.query(`UPDATE "PropertyTransaction" SET "lastActivityAt"='2000-01-01T00:00:00Z' WHERE id=$1`, [FIC.saleA1]);
    await canonicalCreateTask(mcp, scopeAgencyA, actorA, { saleId: FIC.saleA1, title: "Activity bump probe", kind: "task", idempotencyKey: "slice1-actbump" }); // gitleaks:allow (test idempotency-key label, not a credential)
    const laRow = (await admin.query(`SELECT "lastActivityAt" AS t FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0];
    check("#7 MCP manual-task write bumps lastActivityAt (committed, not fire-and-forget)", laRow.t && new Date(laRow.t as string).getTime() > new Date("2000-06-01").getTime());

    // #8a — an OWNED sale's active hold + its reason surface via get_chain_status.
    await admin.query(`INSERT INTO "TransactionHoldPeriod" (id, "transactionId", "startedAt", "startedById", reason) VALUES ('hold-slice1', $1, now(), $2, 'awaiting searches')`, [FIC.saleA1, FIC.userADirector]);
    const chainH = (await readerA.getChain(FIC.saleA1)) as { thisSale: { onHold: boolean; holds: Array<{ reason: string | null }>; exchangeBlockers: Array<{ code: string }> } };
    check("#8 chain surfaces an active hold with its reason", chainH.thisSale.onHold === true && chainH.thisSale.holds.some((h) => h.reason === "awaiting searches"));
    check("#8 chain surfaces exchange blockers from real milestone state", Array.isArray(chainH.thisSale.exchangeBlockers) && chainH.thisSale.exchangeBlockers.length > 0);
    await admin.query(`DELETE FROM "TransactionHoldPeriod" WHERE id='hold-slice1'`);

    // #8b — the correspondence read distinguishes inbound vs outbound (both directions).
    await admin.query(
      `INSERT INTO "OutboundMessage" (id, "transactionId", type, method, "contactIds", content, "createdById", "updatedAt")
       VALUES ('om-in-slice1', $1, 'inbound', 'email', '{}', 'buyer replied re searches', $2, now()),
              ('om-out-slice1', $1, 'outbound', 'email', '{}', 'we emailed the solicitor', $2, now())`,
      [FIC.saleA1, FIC.userADirector],
    );
    const actSlice1 = (await readerA.getActivity(FIC.saleA1, 50)) as { items: Array<{ type: string; direction?: string }> };
    check(
      "#8 correspondence read distinguishes inbound + outbound direction",
      actSlice1.items.some((i) => i.type === "correspondence" && i.direction === "inbound") && actSlice1.items.some((i) => i.type === "correspondence" && i.direction === "outbound"),
    );
    await admin.query(`DELETE FROM "OutboundMessage" WHERE id IN ('om-in-slice1','om-out-slice1')`);

    say(`\n${failures === 0 ? "ALL CANONICAL-INTEGRATION CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
  } finally {
    await admin.end();
    await mcp.end();
    await pg.stop();
  }
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  process.stderr.write(`canonical-verify fatal: ${(err as Error).stack ?? err}\n`);
  process.exit(1);
});
