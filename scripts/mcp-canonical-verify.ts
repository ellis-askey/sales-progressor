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
  // Load services that capture the app singleton only after the disposable
  // database exists. Tool reads still use the restricted connection below.
  say("\nBringing up the isolated dev DB (real TSP schema, embedded-postgres)...");
  const pg = await startCanonicalPg({ log: (s) => say("  " + s) });
  process.env.DATABASE_URL = pg.appUrl;
  process.env.DIRECT_URL = pg.superuserUrl;
  process.env.MCP_DATABASE_URL = pg.mcpUrl;
  process.env.MCP_DELIVERY_MODE = "intercept";
  const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
  const { CanonicalSaleReader } = await import("@/lib/mcp/repo/sale-reader");
  const { registerReadTools } = await import("@/lib/mcp/tools");
  const { FIC } = await import("@/lib/mcp/db/seed-canonical");
  const { Client } = await import("pg");
  const type = await import("@/lib/security/access-scope");

  type AccessScope = import("@/lib/security/access-scope").AccessScope;
  const scopeAgencyA: AccessScope = { kind: "agency", agencyIds: [FIC.agencyA], mcpFile: { id: FIC.userADirector, owners: null } };
  const scopeAssigned: AccessScope = { kind: "assigned", userId: FIC.userTspProgressor };
  void type;

  let failures = 0;
  const check = (label: string, ok: boolean, detail = "") => {
    say(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
    if (!ok) failures++;
  };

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

    const t1 = await canonicalCreateTask(mcp, scopeAgencyA, actorA, { saleId: FIC.saleA1, title: "Chase the solicitor", dueDate: "2099-12-05", kind: "reminder" });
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

    say("\n=== Phase 1 Batch 1: get_work_queue / get_enquiries / get_checkpoints (attention surface) ===");
    const { canonicalWorkQueue, canonicalEnquiries, canonicalCheckpoints, registerCanonicalAttentionTools } = await import("@/lib/mcp/repo/canonical-attention");

    // Fixtures (privileged seed): an OPEN, gone-dark enquiry loop + a blocking,
    // half-confirmed checkpoint on BOTH an in-scope sale (A1, agency A) and an
    // out-of-scope sale (B1, agency B), so correctness AND isolation are both provable.
    await admin.query(
      `INSERT INTO "EnquiryTracker" (id, "transactionId", "currentlyWith", "openedAt", "lastMovementAt", "chaseCount", "updatedAt")
       VALUES ('fic-et-a1', $1, 'seller_solicitor'::"EnquiryCourt", now() - interval '40 days', now() - interval '30 days', 0, now()),
              ('fic-et-b1', $2, 'seller_solicitor'::"EnquiryCourt", now() - interval '40 days', now() - interval '30 days', 0, now())`,
      [FIC.saleA1, FIC.saleB1],
    );
    await admin.query(
      `INSERT INTO "EnquiryMovement" (id, "trackerId", note, "occurredAt", source, status)
       VALUES ('fic-em-a1', 'fic-et-a1', 'Enquiries raised with the seller''s solicitor', now() - interval '30 days', 'progressor'::"EnquiryMovementSource", 'accepted'::"EnquiryMovementStatus"),
              ('fic-em-b1', 'fic-et-b1', 'Enquiries raised (B1)', now() - interval '30 days', 'progressor'::"EnquiryMovementSource", 'accepted'::"EnquiryMovementStatus")`,
    );
    await admin.query(
      `INSERT INTO "Checkpoint" (id, "transactionId", label, "showTo", "blocksExchange", "updatedAt")
       VALUES ('fic-cp-a1', $1, 'Probate grant received', 'both'::"CheckpointAudience", true, now()),
              ('fic-cp-b1', $2, 'Probate grant received (B1)', 'both'::"CheckpointAudience", true, now())`,
      [FIC.saleA1, FIC.saleB1],
    );
    await admin.query(
      `INSERT INTO "CheckpointConfirmation" (id, "checkpointId", party, "confirmedByName")
       VALUES ('fic-cpc-a1', 'fic-cp-a1', 'vendor'::"CheckpointParty", 'Dana Director')`,
    );

    const nowMs = Date.now();

    // get_enquiries — per sale (A1, in scope): the loop + history, derived status.
    const enqA1 = (await canonicalEnquiries(mcp, scopeAgencyA, { saleRef: FIC.saleA1, nowMs })) as { hasTracker: boolean; needsAttention?: boolean; stalled?: boolean; history?: unknown[]; saleRef?: string } | null;
    check("get_enquiries(A1): has the open loop, derived needs-attention + stalled, with history", !!enqA1 && enqA1.hasTracker === true && enqA1.needsAttention === true && enqA1.stalled === true && Array.isArray(enqA1.history) && enqA1.history.length >= 1);
    // get_enquiries — per sale (B1, out of scope): not-found (null), never B's data.
    check("get_enquiries(B1) is null (out of scope — DB-refused)", (await canonicalEnquiries(mcp, scopeAgencyA, { saleRef: FIC.saleB1, nowMs })) === null);
    // get_enquiries — agency-wide: A1 present, B1 absent.
    const enqAll = (await canonicalEnquiries(mcp, scopeAgencyA, { nowMs })) as { enquiries: Array<{ saleRef: string }>; needingAttention: number };
    const enqAllJson = JSON.stringify(enqAll);
    check("get_enquiries(agency-wide) lists A1's open loop, needs-attention counted", enqAll.enquiries.some((e) => e.saleRef === FIC.saleA1) && enqAll.needingAttention >= 1);
    check("get_enquiries(agency-wide) NEVER leaks B1/B2 (cross-tenant isolation)", !enqAllJson.includes(FIC.saleB1) && !enqAllJson.includes(FIC.saleB2));

    // get_checkpoints — per sale (A1): the blocking, half-confirmed checkpoint.
    const cpA1 = (await canonicalCheckpoints(mcp, scopeAgencyA, { saleRef: FIC.saleA1 })) as { count: number; openBlocking: number; checkpoints: Array<{ label: string; isComplete: boolean; outstandingParties: string[]; requiredParties: string[] }> } | null;
    check("get_checkpoints(A1): blocking checkpoint, not complete, purchaser still outstanding", !!cpA1 && cpA1.openBlocking >= 1 && cpA1.checkpoints.some((c) => c.label.includes("Probate") && !c.isComplete && c.outstandingParties.includes("purchaser") && c.requiredParties.length === 2));
    check("get_checkpoints(B1) is null (out of scope)", (await canonicalCheckpoints(mcp, scopeAgencyA, { saleRef: FIC.saleB1 })) === null);
    const cpAll = (await canonicalCheckpoints(mcp, scopeAgencyA, {})) as { totalOpen: number; blocking: number; checkpoints: Array<{ saleRef: string }> };
    const cpAllJson = JSON.stringify(cpAll);
    check("get_checkpoints(agency-wide) lists A1's open blocking checkpoint", cpAll.blocking >= 1 && cpAll.checkpoints.some((c) => c.saleRef === FIC.saleA1));
    check("get_checkpoints(agency-wide) NEVER leaks B1/B2 (cross-tenant isolation)", !cpAllJson.includes(FIC.saleB1) && !cpAllJson.includes(FIC.saleB2));

    // RLS at the raw-table level for the three newly-granted child tables.
    const emA1Raw = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "EnquiryMovement" WHERE "trackerId" = 'fic-et-a1'`);
    const emB1Raw = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "EnquiryMovement" WHERE "trackerId" = 'fic-et-b1'`);
    check("RLS: EnquiryMovement readable for an in-scope loop (A1), refused for B1", emA1Raw[0].n >= 1 && emB1Raw[0].n === 0);
    const cpB1Raw = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "Checkpoint" WHERE "transactionId" = ${FIC.saleB1}`);
    const cpA1Raw = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "Checkpoint" WHERE "transactionId" = ${FIC.saleA1}`);
    check("RLS: Checkpoint readable for A1, refused for B1", cpA1Raw[0].n >= 1 && cpB1Raw[0].n === 0);
    const cpcB1Raw = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "CheckpointConfirmation" c JOIN "Checkpoint" k ON k.id = c."checkpointId" WHERE k."transactionId" = ${FIC.saleB1}`);
    check("RLS: CheckpointConfirmation refused for B1 (join-through parent visibility)", cpcB1Raw[0].n === 0);
    // Checkpoint is WRITABLE in-scope as of Batch 2C (manage_checkpoint); the protection is
    // parent-visible RLS. A cross-tenant UPDATE (B1 under agency A) must write NOTHING (DB-filtered).
    const cpXUpd = await mcp.withScope(scopeAgencyA, (tx) => tx.$executeRaw`UPDATE "Checkpoint" SET label = 'tamper' WHERE id = 'fic-cp-b1'`);
    const cpB1Label = (await admin.query(`SELECT label FROM "Checkpoint" WHERE id='fic-cp-b1'`)).rows[0].label;
    check("Checkpoint UPDATE is parent-visible (cross-tenant B1 writes NOTHING)", cpXUpd === 0 && cpB1Label !== "tamper", `rows=${cpXUpd}`);

    // get_work_queue — agency-wide risk + cross-feature signals, fully isolated.
    const wq = (await canonicalWorkQueue(mcp, scopeAgencyA, { nowMs })) as {
      totalLive: number; counts: Record<string, number>; lensTotals: Record<string, number>; lenses?: unknown;
      prioritised: Array<{ saleRef: string; risk: { level: string }; enquiry: { needsAttention: boolean }; checkpoints: { openBlocking: number } }>;
    };
    const wqJson = JSON.stringify(wq);
    check("get_work_queue: itemises A's live book", wq.totalLive >= 1 && Array.isArray(wq.prioritised));
    check("get_work_queue: every file carries a canonical risk level", wq.prioritised.every((p) => typeof p.risk.level === "string"));
    const a1Item = wq.prioritised.find((p) => p.saleRef === FIC.saleA1);
    check("get_work_queue: A1 surfaces its cross-feature signals (enquiry needs-attention + blocking checkpoint)", !!a1Item && a1Item.enquiry.needsAttention === true && a1Item.checkpoints.openBlocking >= 1);
    check("get_work_queue: exact lensTotals present + NO redundant per-lens lists by default", typeof wq.counts.atRisk === "number" && typeof wq.lensTotals.no_solicitor === "number" && wq.lenses === undefined);
    check("get_work_queue NEVER leaks B1/B2 (cross-tenant isolation)", !wqJson.includes(FIC.saleB1) && !wqJson.includes(FIC.saleB2));
    // Lens drill-down: a specific lens returns its own highest-priority files on demand.
    const wqLens = (await canonicalWorkQueue(mcp, scopeAgencyA, { nowMs, lens: "no_solicitor", limit: 5 })) as { lens?: string; lensFiles?: Array<{ saleRef: string }>; counts: Record<string, number> };
    check("get_work_queue(lens=no_solicitor): returns that lens's files, bounded by limit, counts still exact", wqLens.lens === "no_solicitor" && Array.isArray(wqLens.lensFiles) && wqLens.lensFiles.length <= 5 && typeof wqLens.counts.noSolicitor === "number");

    // Assigned (sales-progressor) scope: sees only A1 — the attention queue must narrow too.
    const wqAssigned = (await canonicalWorkQueue(mcp, scopeAssigned, { nowMs })) as { prioritised: Array<{ saleRef: string }>; totalLive: number };
    const wqAssignedJson = JSON.stringify(wqAssigned);
    check("get_work_queue(assigned scope) narrows to the assigned file only (A1; no A2/B*)", wqAssignedJson.includes(FIC.saleA1) && !wqAssignedJson.includes(FIC.saleA2) && !wqAssignedJson.includes(FIC.saleB1));

    // Full tool path: register the attention tools and drive get_work_queue end-to-end.
    const attnHandlers = new Map<string, Handler>();
    registerCanonicalAttentionTools({ registerTool: (n: string, _c: unknown, h: Handler) => attnHandlers.set(n, h) } as never, scopeAgencyA, { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" }, mcp);
    const wqToolRes = await attnHandlers.get("get_work_queue")!({});
    const wqToolText = wqToolRes.content.map((c) => c.text).join("\n");
    check("get_work_queue runs end-to-end through the registered tool handler", /attention queue/i.test(wqToolText) && wqToolText.includes(FIC.saleA1) && !wqToolText.includes(FIC.saleB1));
    // Read tools audit IN-MEMORY (recordAudit — the McpAuditEntry log), the same sink
    // list_sales / get_pipeline_overview use; only the WRITE path persists to the
    // McpIntegrationAudit table. Assert the correct sink.
    const { getAuditEntries } = await import("@/lib/mcp/audit");
    const wqAudited = getAuditEntries().some((e) => e.tool === "get_work_queue" && e.outcome === "ok");
    check("get_work_queue is recorded in the (in-memory) integration audit log", wqAudited);

    // Clean up Batch-1 fixtures so re-runs stay deterministic.
    await admin.query(`DELETE FROM "CheckpointConfirmation" WHERE id='fic-cpc-a1'`);
    await admin.query(`DELETE FROM "Checkpoint" WHERE id IN ('fic-cp-a1','fic-cp-b1')`);
    await admin.query(`DELETE FROM "EnquiryMovement" WHERE id IN ('fic-em-a1','fic-em-b1')`);
    await admin.query(`DELETE FROM "EnquiryTracker" WHERE id IN ('fic-et-a1','fic-et-b1')`);

    say("\n=== Phase 1 consolidation: large-portfolio scalability (>500 / >1,000 / >10,000 live) ===");
    // Bulk-seed a big synthetic LIVE book on agency A (bare rows — no children needed:
    // the point is to prove the whole-book sweep stays correct + bounded at scale, not to
    // exercise child joins, which the fixture tests above already cover). ONE statement.
    const SCALE_N = 10_500; // exceeds 500, 1,000 AND 10,000 in a single portfolio
    await admin.query(
      `INSERT INTO "PropertyTransaction"(id, "propertyAddress", "agencyId", status, "isDemo", "createdAt", "updatedAt")
       SELECT 'fic-scale-'||g, 'Scale '||g||' Road', $1, 'active'::"TransactionStatus", false, now() - interval '30 days', now()
       FROM generate_series(1, $2) g`,
      [FIC.agencyA, SCALE_N],
    );
    const adminLive = (await admin.query(`SELECT count(*)::int n FROM "PropertyTransaction" WHERE "agencyId"=$1 AND status IN ('active','on_hold')`, [FIC.agencyA])).rows[0].n;
    const t0 = Date.now();
    const wqScale = (await canonicalWorkQueue(mcp, scopeAgencyA, { nowMs })) as {
      totalLive: number; counts: Record<string, number>; lensTotals: Record<string, number>;
      lenses?: unknown; prioritised: unknown[];
    };
    const elapsedMs = Date.now() - t0;
    say(`  (swept ${wqScale.totalLive} live files in ${elapsedMs}ms)`);
    // EXACT whole-book count past the 500 itemisation cap — ground-truth tied.
    check(`scale: totalLive EXACT == DB live count (${adminLive}) despite >10k rows`, wqScale.totalLive === adminLive && adminLive >= SCALE_N);
    // Counts accumulate across ALL chunks, NOT capped at the itemisation threshold.
    check("scale: a lens count exceeds the 500 cap (quiet counted across the whole book)", wqScale.counts.quiet >= SCALE_N && wqScale.lensTotals.quiet === wqScale.counts.quiet);
    // Returned LIST stays bounded (default ~30) regardless of how many match; no redundant lens lists.
    check("scale: prioritised list bounded (<= 30 default) while counts are whole-book", wqScale.prioritised.length <= 30 && wqScale.lenses === undefined);
    // Completed within a sane budget (no timeout / no unbounded scan). Generous ceiling
    // for a loaded CI box; the real guard is that it terminates + stays bounded.
    check(`scale: whole-book sweep completed in bounded time (${elapsedMs}ms < 60s)`, elapsedMs < 60_000);
    // Tenant isolation holds at scale: agency B never sees agency A's 10k scale rows.
    const scopeAgencyB = { kind: "agency" as const, agencyIds: [FIC.agencyB], mcpFile: { id: FIC.userBDirector, owners: null } };
    const wqB = (await canonicalWorkQueue(mcp, scopeAgencyB, { nowMs })) as { totalLive: number };
    const wqBJson = JSON.stringify(wqB);
    check("scale: agency B's queue excludes A's 10k scale rows (isolation holds at scale)", wqB.totalLive < SCALE_N && !wqBJson.includes("fic-scale-"));
    // get_enquiries / get_checkpoints agency-wide also sweep the big live book without blowup
    // (0 open loops/checkpoints on the bare scale rows → bounded, fast).
    const enqScale = (await canonicalEnquiries(mcp, scopeAgencyA, { nowMs })) as { totalOpen: number; enquiries: unknown[] };
    check("scale: get_enquiries sweeps the big live book, bounded list", Array.isArray(enqScale.enquiries) && enqScale.enquiries.length <= 200);
    const cpScale = (await canonicalCheckpoints(mcp, scopeAgencyA, {})) as { totalOpen: number; checkpoints: unknown[] };
    check("scale: get_checkpoints sweeps the big live book, bounded list", Array.isArray(cpScale.checkpoints) && cpScale.checkpoints.length <= 200);

    // get_pipeline_overview refinement: terminal counts via group-by (no full-history scan),
    // EXACT stageCounts/flags past the 500 cap, bounded prioritised list.
    const { canonicalPipelineOverview } = await import("@/lib/mcp/repo/canonical-pipeline");
    const pov = (await canonicalPipelineOverview(mcp, scopeAgencyA, { includeAll: false, nowMs })) as {
      shown: number; flags: Record<string, number>; prioritised: unknown[];
      terminalCounts: { completed: number; withdrawn: number }; stageCounts: Record<string, number>;
    };
    check("pipeline-overview: shown EXACT == live count past 10k (no partial-count truncation)", pov.shown === adminLive);
    check("pipeline-overview: flags EXACT across the whole book past the 500 cap", pov.flags.stalled >= SCALE_N && pov.flags.needsAttention >= SCALE_N);
    check("pipeline-overview: prioritised list bounded (<= 200) while flags are whole-book", pov.prioritised.length <= 200);
    check("pipeline-overview: terminalCounts come from the DB group-by (numbers present)", typeof pov.terminalCounts.completed === "number" && typeof pov.terminalCounts.withdrawn === "number");
    check("pipeline-overview: stageCounts sum to shown (exact whole-book stage histogram)", Object.values(pov.stageCounts).reduce((a, b) => a + b, 0) === pov.shown);

    await admin.query(`DELETE FROM "PropertyTransaction" WHERE "agencyId"=$1 AND id LIKE 'fic-scale-%'`, [FIC.agencyA]);

    say("\n=== Phase 1 Batch 2: get_portal_engagement / get_documents / get_notifications (client intelligence) ===");
    const { canonicalPortalEngagement, canonicalDocuments, canonicalNotifications } = await import("@/lib/mcp/repo/canonical-client");

    const cA1 = (await admin.query(`SELECT id FROM "Contact" WHERE "propertyTransactionId"=$1 AND "roleType" IN ('vendor','purchaser') LIMIT 1`, [FIC.saleA1])).rows[0]?.id as string | undefined;
    const cB1 = (await admin.query(`SELECT id FROM "Contact" WHERE "propertyTransactionId"=$1 AND "roleType" IN ('vendor','purchaser') LIMIT 1`, [FIC.saleB1])).rows[0]?.id as string | undefined;
    // Client-intelligence fixtures on A1 (in scope) + B1 (out of scope) + a notification per director.
    if (cA1) await admin.query(`INSERT INTO "PortalVisit" (id, "contactId", day) VALUES ('fic-pv-a1', $1, to_char(now() - interval '20 days','YYYY-MM-DD'))`, [cA1]);
    if (cB1) await admin.query(`INSERT INTO "PortalVisit" (id, "contactId", day) VALUES ('fic-pv-b1', $1, to_char(now() - interval '20 days','YYYY-MM-DD'))`, [cB1]);
    if (cA1) await admin.query(`INSERT INTO "PortalMessage" (id, "transactionId", "contactId", content, "fromClient") VALUES ('fic-pm-a1', $1, $2, 'Any update on our purchase?', true)`, [FIC.saleA1, cA1]);
    if (cB1) await admin.query(`INSERT INTO "PortalMessage" (id, "transactionId", "contactId", content, "fromClient") VALUES ('fic-pm-b1', $1, $2, 'B side message', true)`, [FIC.saleB1, cB1]);
    await admin.query(`INSERT INTO "TransactionDocument" (id, "transactionId", "contactId", filename, "storagePath", "fileSize", "mimeType", source) VALUES ('fic-doc-a1', $1, $2, 'searches.pdf', 'secret/storage/path/a1.pdf', 12345, 'application/pdf', 'portal')`, [FIC.saleA1, cA1 ?? null]);
    await admin.query(`INSERT INTO "TransactionDocument" (id, "transactionId", filename, "storagePath", "fileSize", "mimeType", source) VALUES ('fic-doc-b1', $1, 'b-searches.pdf', 'secret/storage/path/b1.pdf', 999, 'application/pdf', 'agent')`, [FIC.saleB1]);
    await admin.query(`INSERT INTO "ClientMoveInfo" (id, "transactionId", side, "preferredCompletionDate", "updatedAt") VALUES ('fic-move-a1', $1, 'purchaser'::"ContactRole", now() + interval '60 days', now())`, [FIC.saleA1]);
    await admin.query(`INSERT INTO "Notification" (id, "userId", type, "transactionId", payload) VALUES ('fic-notif-a', $1, 'solicitor_update', $2, '{"message":"fic_a_notif"}'::jsonb)`, [FIC.userADirector, FIC.saleA1]);
    await admin.query(`INSERT INTO "Notification" (id, "userId", type, payload) VALUES ('fic-notif-b', $1, 'solicitor_update', '{"message":"fic_b_notif"}'::jsonb)`, [FIC.userBDirector]);

    // get_portal_engagement — per sale + agency-wide.
    const peA1 = (await canonicalPortalEngagement(mcp, scopeAgencyA, { saleRef: FIC.saleA1, nowMs })) as { clients: Array<{ portalVisits: number }>; messages: { total: number }; expected: { purchaser: { date: string | null } | null } } | null;
    check("get_portal_engagement(A1): clients + message thread + expected completion date", !!peA1 && peA1.clients.length >= 1 && peA1.messages.total >= 1 && !!peA1.expected.purchaser?.date);
    check("get_portal_engagement(B1) is null (out of scope)", (await canonicalPortalEngagement(mcp, scopeAgencyA, { saleRef: FIC.saleB1, nowMs })) === null);
    const peAll = (await canonicalPortalEngagement(mcp, scopeAgencyA, { nowMs })) as { totalLive: number; files: Array<{ saleRef: string }> };
    const peAllJson = JSON.stringify(peAll);
    check("get_portal_engagement(agency-wide) lists A's live files, excludes B1/B2", peAll.files.some((f) => f.saleRef === FIC.saleA1) && !peAllJson.includes(FIC.saleB1) && !peAllJson.includes(FIC.saleB2));

    // get_documents — metadata only; storage path NEVER exposed.
    const docA1 = (await canonicalDocuments(mcp, scopeAgencyA, { saleRef: FIC.saleA1 })) as { count: number; documents: Array<{ filename: string }> } | null;
    const docA1Json = JSON.stringify(docA1);
    check("get_documents(A1): metadata present, storage path NOT exposed", !!docA1 && docA1.count >= 1 && docA1.documents.some((d) => d.filename === "searches.pdf") && !docA1Json.includes("secret/storage/path"));
    check("get_documents(B1) is null (out of scope)", (await canonicalDocuments(mcp, scopeAgencyA, { saleRef: FIC.saleB1 })) === null);
    const docAll = (await canonicalDocuments(mcp, scopeAgencyA, {})) as { total: number; documents: Array<{ address: string }> };
    const docAllJson = JSON.stringify(docAll);
    check("get_documents(agency-wide) excludes B1/B2 + never leaks storage paths", !docAllJson.includes(FIC.saleB1) && !docAllJson.includes("secret/storage/path"));

    // get_notifications — the caller's OWN feed only.
    const notifA = (await canonicalNotifications(mcp, scopeAgencyA, FIC.userADirector, {})) as { total: number; notifications: unknown[] };
    const notifAJson = JSON.stringify(notifA);
    check("get_notifications: returns MY notifications (fic_a_notif), not another user's (fic_b_notif)", notifAJson.includes("fic_a_notif") && !notifAJson.includes("fic_b_notif") && notifA.total >= 1);

    // RLS at the raw-table level for the newly-granted child tables + user-owned Notification.
    const pmB1Raw = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "PortalMessage" WHERE "transactionId" = ${FIC.saleB1}`);
    const docB1Raw = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "TransactionDocument" WHERE "transactionId" = ${FIC.saleB1}`);
    const pvB1Raw = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "PortalVisit" WHERE id = 'fic-pv-b1'`);
    check("RLS: PortalMessage / TransactionDocument / PortalVisit for B1 all refused under agency A", pmB1Raw[0].n === 0 && docB1Raw[0].n === 0 && pvB1Raw[0].n === 0);
    const notifBRaw = await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "Notification" WHERE "userId" = ${FIC.userBDirector}`);
    check("RLS: another user's Notification refused (user-owned feed, keyed on app.user_id)", notifBRaw[0].n === 0);
    // SELECT-only — a write to a Batch-2 table is DB-refused.
    let docWriteRejected = "";
    try { await mcp.withScope(scopeAgencyA, (tx) => tx.$executeRaw`UPDATE "TransactionDocument" SET filename = 'tamper' WHERE id = 'fic-doc-a1'`); } catch (err) { docWriteRejected = (err as Error).message; }
    const docName = (await admin.query(`SELECT filename FROM "TransactionDocument" WHERE id='fic-doc-a1'`)).rows[0].filename;
    check("TransactionDocument is SELECT-only for tsp_mcp (write refused, row unchanged)", docName === "searches.pdf", docWriteRejected.split("\n")[0]?.slice(0, 60));

    await admin.query(`DELETE FROM "Notification" WHERE id IN ('fic-notif-a','fic-notif-b')`);
    await admin.query(`DELETE FROM "ClientMoveInfo" WHERE id='fic-move-a1'`);
    await admin.query(`DELETE FROM "TransactionDocument" WHERE id IN ('fic-doc-a1','fic-doc-b1')`);
    await admin.query(`DELETE FROM "PortalMessage" WHERE id IN ('fic-pm-a1','fic-pm-b1')`);
    await admin.query(`DELETE FROM "PortalVisit" WHERE id IN ('fic-pv-a1','fic-pv-b1')`);

    say("\n=== Phase 1 Batch 3: get_billing / get_reporting / get_chain_workspace (business oversight) ===");
    const { canonicalBilling, canonicalReporting, canonicalChainWorkspace } = await import("@/lib/mcp/repo/canonical-business");

    // Billing fixtures: an invoice + line for agency A (in scope) and agency B (isolation).
    await admin.query(`INSERT INTO "Invoice" (id, "agencyId", "monthStart", status, "updatedAt") VALUES ('fic-inv-a', $1, date_trunc('month', now()), 'issued'::"InvoiceStatus", now())`, [FIC.agencyA]);
    await admin.query(`INSERT INTO "InvoiceLine" (id, "invoiceId", kind, description, "amountPence", "totalPence") VALUES ('fic-il-a', 'fic-inv-a', 'outsourced_fee'::"InvoiceLineKind", 'FIC_A_LINE', 5000, 5000)`);
    await admin.query(`INSERT INTO "Invoice" (id, "agencyId", "monthStart", status, "updatedAt") VALUES ('fic-inv-b', $1, date_trunc('month', now()), 'issued'::"InvoiceStatus", now())`, [FIC.agencyB]);
    await admin.query(`INSERT INTO "InvoiceLine" (id, "invoiceId", kind, description, "amountPence", "totalPence") VALUES ('fic-il-b', 'fic-inv-b', 'outsourced_fee'::"InvoiceLineKind", 'FIC_B_LINE', 7000, 7000)`);

    // get_billing — director sees their agency's invoices; a non-director is restricted.
    const bill = (await canonicalBilling(mcp, scopeAgencyA, FIC.userADirector, {})) as { restricted?: boolean; invoices?: Array<{ totalPence: number }>; outstandingCount?: number } | null;
    check("get_billing(director): returns agency A's invoice (£50), NEVER agency B's (£70)", !!bill && !bill.restricted && !!bill.invoices?.some((i) => i.totalPence === 5000) && !bill.invoices.some((i) => i.totalPence === 7000));
    const billNonDir = (await canonicalBilling(mcp, scopeAgencyA, FIC.userTspProgressor, {})) as { restricted?: boolean } | null;
    check("get_billing: a non-director caller is restricted (director-only gate)", !!billNonDir && billNonDir.restricted === true);
    // RLS: agency B's Invoice is DB-refused under agency A regardless of the app gate.
    const invBRaw = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "Invoice" WHERE "agencyId" = ${FIC.agencyB}`);
    check("RLS: agency B's Invoice refused under agency A (agency-scoped billing isolation)", invBRaw[0].n === 0);
    // SELECT-only — a write to Invoice is DB-refused.
    let invWriteRejected = "";
    try { await mcp.withScope(scopeAgencyA, (tx) => tx.$executeRaw`UPDATE "Invoice" SET status = 'paid'::"InvoiceStatus" WHERE id = 'fic-inv-a'`); } catch (err) { invWriteRejected = (err as Error).message; }
    const invStatus = (await admin.query(`SELECT status FROM "Invoice" WHERE id='fic-inv-a'`)).rows[0].status;
    check("Invoice is SELECT-only for tsp_mcp (write refused, row unchanged)", invStatus === "issued", invWriteRejected.split("\n")[0]?.slice(0, 60));

    // get_reporting — exact live count + canonical risk distribution + fee pipeline.
    const adminLiveA = (await admin.query(`SELECT count(*)::int n FROM "PropertyTransaction" WHERE "agencyId"=$1 AND status IN ('active','on_hold') AND "isDemo"=false`, [FIC.agencyA])).rows[0].n;
    const rep = (await canonicalReporting(mcp, scopeAgencyA, { nowMs })) as { liveFiles: number; risk: Record<string, number>; fees: { pipelinePence: number } };
    const riskSum = Object.values(rep.risk).reduce((a, b) => a + b, 0);
    check("get_reporting: liveFiles EXACT == DB live count, risk distribution sums to it", rep.liveFiles === adminLiveA && riskSum === rep.liveFiles && typeof rep.fees.pipelinePence === "number");

    // get_chain_workspace — our chained files; counterpart B1 is a member/count, never an entry.
    const cw = (await canonicalChainWorkspace(mcp, scopeAgencyA, { nowMs })) as { totalChainedFiles: number; chains: Array<{ saleRef: string; chainSize: number; checkInStale: boolean | null; freshnessKnown: boolean }> };
    check("get_chain_workspace: lists A1 (chained) with chainSize>=2; B1 is a counterpart, not an entry", cw.chains.some((c) => c.saleRef === FIC.saleA1 && c.chainSize >= 2) && !cw.chains.some((c) => c.saleRef === FIC.saleB1));
    // Unavailable freshness must read as UNKNOWN (null), never as a stale check-in.
    check("get_chain_workspace: unknown check-in freshness is null (never misreported as stale)", cw.chains.every((c) => (c.freshnessKnown === false ? c.checkInStale === null : (c.checkInStale === true || c.checkInStale === false))));

    await admin.query(`DELETE FROM "InvoiceLine" WHERE id IN ('fic-il-a','fic-il-b')`);
    await admin.query(`DELETE FROM "Invoice" WHERE id IN ('fic-inv-a','fic-inv-b')`);

    say("\n=== Phase 2 Batch 2A: manage_chase + manage_task (internal class-D writes) ===");
    const { registerCanonicalChaseTools } = await import("@/lib/mcp/repo/canonical-chase");
    const chaseHandlers = new Map<string, Handler>();
    registerCanonicalChaseTools(
      { registerTool: (n: string, _c: unknown, h: Handler) => chaseHandlers.set(n, h) } as never,
      scopeAgencyA, { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" }, mcp,
    );
    const manageChase = chaseHandlers.get("manage_chase")!;
    const manageTask = chaseHandlers.get("manage_task")!;
    const txt = (r: { content: Array<{ type: string; text: string }> }) => r.content.map((c) => c.text).join("\n");

    // Fixtures: A1's seeded chase (ReminderLog + ChaseTask, PM5) + a matching one on B1
    // for cross-tenant refusal; A1's + B1's client contacts; A1 agent owner for assignee eligibility.
    const a1Chase = (await admin.query(`SELECT ct.id AS task, ct."reminderLogId" AS log FROM "ChaseTask" ct WHERE ct."transactionId"=$1 LIMIT 1`, [FIC.saleA1])).rows[0] as { task: string; log: string };
    const ruleId = (await admin.query(`SELECT id FROM "ReminderRule" WHERE name='PM5 chase (fictitious)' LIMIT 1`)).rows[0].id as string;
    await admin.query(`INSERT INTO "ReminderLog"(id,"transactionId","reminderRuleId",status,"nextDueDate","updatedAt") VALUES ('fic-rl-b1',$1,$2,'active','2026-12-01',now()) ON CONFLICT (id) DO NOTHING`, [FIC.saleB1, ruleId]);
    await admin.query(`INSERT INTO "ChaseTask"(id,"transactionId","reminderLogId",status,"dueDate","chaseCount","manualChaseCount","updatedAt") VALUES ('fic-ct-b1',$1,'fic-rl-b1','pending','2026-12-01',0,0,now()) ON CONFLICT (id) DO NOTHING`, [FIC.saleB1]);
    const a1Contact = (await admin.query(`SELECT id FROM "Contact" WHERE "propertyTransactionId"=$1 AND "roleType" IN ('vendor','purchaser') LIMIT 1`, [FIC.saleA1])).rows[0].id as string;
    const b1Contact = (await admin.query(`SELECT id FROM "Contact" WHERE "propertyTransactionId"=$1 AND "roleType" IN ('vendor','purchaser') LIMIT 1`, [FIC.saleB1])).rows[0]?.id as string | undefined;
    // NOTE (point 1): userADirector is NOT the agent/assigned user on ANY agency-A file
    // (A1.assignedUserId = userTspProgressor, agentUserId null). So assigning to them exercises the
    // canonical-pool eligibility (same-agency director/negotiator) rather than the old "works a file
    // I can see" proxy — the very teammate the old mcp_user_sender check would have wrongly excluded.

    // ── record (ChaseTask UPDATE + internal OutboundMessage INSERT; no send) ──
    const beforeCount = (await admin.query(`SELECT "chaseCount" c FROM "ChaseTask" WHERE id=$1`, [a1Chase.task])).rows[0].c as number;
    const recRes = txt(await manageChase({ action: "record", taskId: a1Chase.task, idempotencyKey: "fic-rec-1" }));
    const afterCount = (await admin.query(`SELECT "chaseCount" c FROM "ChaseTask" WHERE id=$1`, [a1Chase.task])).rows[0].c as number;
    const recMsg = (await admin.query(`SELECT count(*)::int n FROM "OutboundMessage" WHERE "chaseTaskId"=$1 AND content='Manual chase recorded.'`, [a1Chase.task])).rows[0].n as number;
    check("manage_chase record: in-scope PERMITTED — chaseCount++ and an internal record written, no send", afterCount === beforeCount + 1 && recMsg === 1 && /Recorded/.test(recRes));
    const recDup = txt(await manageChase({ action: "record", taskId: a1Chase.task, idempotencyKey: "fic-rec-1" }));
    const afterDup = (await admin.query(`SELECT "chaseCount" c FROM "ChaseTask" WHERE id=$1`, [a1Chase.task])).rows[0].c as number;
    check("manage_chase record: idempotent — same key does not double-apply", afterDup === afterCount && /already recorded/i.test(recDup));
    const recB1 = txt(await manageChase({ action: "record", taskId: "fic-ct-b1" }));
    const b1CountAfter = (await admin.query(`SELECT "chaseCount" c FROM "ChaseTask" WHERE id='fic-ct-b1'`)).rows[0].c as number;
    check("manage_chase record: cross-tenant (B1 task) REFUSED — nothing changed", b1CountAfter === 0 && /Could not|not found/i.test(recB1));

    // ── escalate (post-commit push HELD under intercept; internal note written) ──
    const escRes = txt(await manageChase({ action: "escalate", taskId: a1Chase.task, reason: "no reply after 3 chases", idempotencyKey: "fic-esc-1" }));
    const escRow = (await admin.query(`SELECT priority, "escalationReason" r FROM "ChaseTask" WHERE id=$1`, [a1Chase.task])).rows[0];
    const escNote = (await admin.query(`SELECT count(*)::int n FROM "OutboundMessage" WHERE "transactionId"=$1 AND type='internal_note' AND content LIKE '%escalated%'`, [FIC.saleA1])).rows[0].n as number;
    check("manage_chase escalate: priority=escalated + reason stored + internal note written", escRow.priority === "escalated" && escRow.r === "no reply after 3 chases" && escNote >= 1);
    check("manage_chase escalate: the file-owner push is HELD on this environment (nothing sent)", /HELD/i.test(escRes));

    // ── snooze + wake ──
    const snoozeRes = txt(await manageChase({ action: "snooze", taskId: a1Chase.task, days: 5, reason: "awaiting pack" }));
    const snoozeRow = (await admin.query(`SELECT ct.status s, rl."snoozedUntil" su FROM "ChaseTask" ct JOIN "ReminderLog" rl ON rl.id=ct."reminderLogId" WHERE ct.id=$1`, [a1Chase.task])).rows[0];
    check("manage_chase snooze: chase task cancelled + reminder snoozedUntil set", snoozeRow.s === "cancelled" && !!snoozeRow.su && /Snoozed/.test(snoozeRes));
    const wakeResult = await manageChase({ action: "wake", logId: a1Chase.log });
    const wokeRow = (await admin.query(`SELECT "snoozedUntil" su, "nextDueDate" AT TIME ZONE 'UTC' AS due FROM "ReminderLog" WHERE id=$1`, [a1Chase.log])).rows[0];
    const wakeData = JSON.parse(wakeResult.content[1]?.text ?? "{}");
    check("manage_chase wake: snooze cleared and reply reports the stored due time", wokeRow.su === null &&
      wakeData.nextDueDate === wokeRow.due.toISOString() && /6 am UK time/.test(txt(wakeResult)));

    // ── hold_lane (solicitor lane → SolicitorChaseState upsert, a NEW write grant) ──
    const holdRes = txt(await manageChase({ action: "hold_lane", transactionId: FIC.saleA1, side: "vendor", milestoneCode: "VM7", dateISO: "2029-07-07" }));
    // Prisma timestamps store UTC wall time without a zone. Read the stored
    // day directly so pg cannot reinterpret a summer midnight as local time.
    const scsRow = (await admin.query(`SELECT "snoozeUntil" su, to_char("snoozeUntil", 'YYYY-MM-DD HH24:MI:SS') AS stored FROM "SolicitorChaseState" WHERE "transactionId"=$1 AND side='vendor' AND "milestoneCode"='VM7'`, [FIC.saleA1])).rows[0];
    say("  hold verification " + JSON.stringify({ stored: scsRow?.stored, driver: scsRow?.su?.toISOString(), reply: holdRes }));
    check("manage_chase hold_lane: a Saturday reports the Monday actually saved", scsRow?.stored === "2029-07-09 00:00:00" && holdRes.includes("2029-07-09"));
    const pastHold = txt(await manageChase({ action: "hold_lane", transactionId: FIC.saleA1, side: "vendor", milestoneCode: "VM7", dateISO: "2020-02-01" }));
    const unchangedDate = (await admin.query(`SELECT "snoozeUntil" su FROM "SolicitorChaseState" WHERE "transactionId"=$1 AND side='vendor' AND "milestoneCode"='VM7'`, [FIC.saleA1])).rows[0];
    check("manage_chase hold_lane: a past date cannot reset an existing hold", pastHold.includes("after today") && unchangedDate.su.getTime() === scsRow.su.getTime());
    const holdB1 = txt(await manageChase({ action: "hold_lane", transactionId: FIC.saleB1, side: "vendor", milestoneCode: "VM7", dateISO: "2029-07-07" }));
    const scsB1 = (await admin.query(`SELECT count(*)::int n FROM "SolicitorChaseState" WHERE "transactionId"=$1`, [FIC.saleB1])).rows[0].n as number;
    check("manage_chase hold_lane: cross-tenant (B1) REFUSED — no SolicitorChaseState row", scsB1 === 0 && /Could not|not found|finished/i.test(holdB1));

    // ── pause/resume: file (master) ── symmetry + isolation ──
    await manageChase({ action: "pause_file", transactionId: FIC.saleA1 });
    const pfOn = (await admin.query(`SELECT "clientEmailsPaused" p, "pausedById" b FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0];
    check("manage_chase pause_file: file master paused + pausedById stamped", pfOn.p === true && pfOn.b === FIC.userADirector);
    await manageChase({ action: "resume_file", transactionId: FIC.saleA1 });
    const pfOff = (await admin.query(`SELECT "clientEmailsPaused" p, "pausedById" b FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0];
    check("manage_chase resume_file: master cleared, pausedById audit trail LEFT in place (symmetry)", pfOff.p === false && pfOff.b === FIC.userADirector);
    const pfB1 = txt(await manageChase({ action: "pause_file", transactionId: FIC.saleB1 }));
    const b1Paused = (await admin.query(`SELECT "clientEmailsPaused" p FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleB1])).rows[0].p as boolean;
    check("manage_chase pause_file: cross-tenant (B1) REFUSED — B1 not paused", b1Paused === false && /Not found/i.test(pfB1));

    // ── pause/resume: party (audience) ── ONE flag only, master + other parties untouched ──
    await manageChase({ action: "pause_party", transactionId: FIC.saleA1, audience: "vendor" });
    const ppOn = (await admin.query(`SELECT "vendorEmailsPaused" v, "purchaserEmailsPaused" p, "clientEmailsPaused" m FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0];
    check("manage_chase pause_party(vendor): ONLY vendorEmailsPaused set; purchaser + file master untouched (isolation)", ppOn.v === true && ppOn.p === false && ppOn.m === false);
    await manageChase({ action: "resume_party", transactionId: FIC.saleA1, audience: "vendor" });
    const ppOff = (await admin.query(`SELECT "vendorEmailsPaused" v FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0];
    check("manage_chase resume_party(vendor): vendor flag cleared (symmetry)", ppOff.v === false);

    // ── pause/resume: contact (Contact.emailsPausedAt — a NEW column-level UPDATE grant) ──
    await manageChase({ action: "pause_contact", transactionId: FIC.saleA1, contactId: a1Contact });
    const pcOn = (await admin.query(`SELECT "emailsPausedAt" e FROM "Contact" WHERE id=$1`, [a1Contact])).rows[0].e;
    check("manage_chase pause_contact: Contact.emailsPausedAt set (new column-level grant)", !!pcOn);
    await manageChase({ action: "resume_contact", transactionId: FIC.saleA1, contactId: a1Contact });
    const pcOff = (await admin.query(`SELECT "emailsPausedAt" e FROM "Contact" WHERE id=$1`, [a1Contact])).rows[0].e;
    check("manage_chase resume_contact: Contact.emailsPausedAt cleared (symmetry)", pcOff === null);
    if (b1Contact) {
      const pcB1 = txt(await manageChase({ action: "pause_contact", transactionId: FIC.saleB1, contactId: b1Contact }));
      const b1cPaused = (await admin.query(`SELECT "emailsPausedAt" e FROM "Contact" WHERE id=$1`, [b1Contact])).rows[0].e;
      check("manage_chase pause_contact: cross-tenant (B1 contact) REFUSED — not paused", b1cPaused === null && /Not found/i.test(pcB1));
    }

    // ── raw-level RLS for the three NEW write grants + no-context fail-closed ──
    let scsNoCtx = "";
    try { await mcp.withoutScope((tx) => tx.$executeRaw`INSERT INTO "SolicitorChaseState"(id,"transactionId",side,"milestoneCode","snoozeUntil") VALUES ('fic-scs-x',${FIC.saleA1},'vendor','VM7','2027-01-01')`); } catch (err) { scsNoCtx = (err as Error).message; }
    check("RLS: no-context write to SolicitorChaseState REFUSED (fail-closed)", /row-level security|policy/i.test(scsNoCtx));
    const omB1 = await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, async (tx) => {
      try { await tx.$executeRaw`INSERT INTO "OutboundMessage"(id,"transactionId","contactIds",type,content) VALUES ('fic-om-x',${FIC.saleB1},ARRAY[]::text[],'outbound','x')`; return "allowed"; } catch (e) { return (e as Error).message; }
    });
    check("RLS: OutboundMessage INSERT onto a B1 (out-of-scope) parent REFUSED", /row-level security|policy/i.test(omB1));
    const contactB1Upd = b1Contact ? await mcp.withScope(scopeAgencyA, (tx) => tx.$executeRaw`UPDATE "Contact" SET "emailsPausedAt"=now() WHERE id=${b1Contact}`) : 0;
    check("RLS: Contact UPDATE on a B1 contact writes NOTHING (DB-filtered)", contactB1Upd === 0);

    // ── point 2: EFFECTIVE privileges are exactly the intended ops/columns (negative proofs) ──
    // The hold_lane test above left an in-scope SolicitorChaseState on A1; DELETE must be refused
    // (the FOR ALL policy does NOT grant DELETE — the table privilege is SELECT/INSERT/UPDATE only).
    let scsDelRejected = "";
    try { await mcp.withScope(scopeAgencyA, (tx) => tx.$executeRaw`DELETE FROM "SolicitorChaseState" WHERE "transactionId"=${FIC.saleA1}`); } catch (err) { scsDelRejected = (err as Error).message; }
    const scsStillThere = (await admin.query(`SELECT count(*)::int n FROM "SolicitorChaseState" WHERE "transactionId"=$1`, [FIC.saleA1])).rows[0].n as number;
    check("point-2: SolicitorChaseState DELETE REFUSED despite FOR ALL policy (no DELETE privilege), row intact", /permission denied|denied for/i.test(scsDelRejected) && scsStillThere >= 1);
    // OutboundMessage is INSERT-only for MCP — UPDATE of an in-scope row is refused.
    let omUpdRejected = "";
    try { await mcp.withScope(scopeAgencyA, (tx) => tx.$executeRaw`UPDATE "OutboundMessage" SET content='tamper' WHERE "chaseTaskId"=${a1Chase.task}`); } catch (err) { omUpdRejected = (err as Error).message; }
    check("point-2: OutboundMessage is INSERT-only (UPDATE refused)", /permission denied|denied for/i.test(omUpdRejected));
    // Contact UPDATE is column-SCOPED. Phase 3 Batch 3A broadened the grant to the identity + portal
    // fields (name/phone/email/isPrincipal/portalEligible/isBusiness/companyName/portalToken) for
    // manage_contact edit/reissue, so `name` is now writable — but roleType stays UN-granted, so MCP
    // can never reclassify a contact's side. (The in-scope manage_contact edit of name/email is proven
    // end-to-end in the Batch 3A section below; here we prove the column scope still holds.)
    const contactRoleBefore = (await admin.query(`SELECT "roleType" r FROM "Contact" WHERE id=$1`, [a1Contact])).rows[0].r as string;
    let contactRoleRejected = "";
    try { await mcp.withScope(scopeAgencyA, (tx) => tx.$executeRaw`UPDATE "Contact" SET "roleType"='purchaser'::"ContactRole" WHERE id=${a1Contact}`); } catch (err) { contactRoleRejected = (err as Error).message; }
    const contactRoleAfter = (await admin.query(`SELECT "roleType" r FROM "Contact" WHERE id=$1`, [a1Contact])).rows[0].r as string;
    check("point-2: Contact UPDATE stays column-scoped (roleType ungranted => refused, side unchanged)", /permission denied|denied for/i.test(contactRoleRejected) && contactRoleAfter === contactRoleBefore);

    // ── manage_task: reopen + assign (eligibility validated) ──
    const mt = (await admin.query(`SELECT id FROM "ManualTask" WHERE "transactionId"=$1 AND "isInternalSelfAssigned"=false AND id=$2`, [FIC.saleA1, t1.taskId])).rows[0]?.id as string | undefined;
    if (mt) {
      await admin.query(`UPDATE "ManualTask" SET status='done', "completedAt"=now() WHERE id=$1`, [mt]);
      const reopenRes = txt(await manageTask({ action: "reopen", taskId: mt }));
      const reopened = (await admin.query(`SELECT status s, "completedAt" c FROM "ManualTask" WHERE id=$1`, [mt])).rows[0];
      check("manage_task reopen: done -> open, completedAt cleared", reopened.s === "open" && reopened.c === null && /Reopened/.test(reopenRes));
      // assign to the eligible same-agency director who works NO visible file (point-1 canonical pool)
      const assignOk = txt(await manageTask({ action: "assign", taskId: mt, assigneeUserId: FIC.user2fa }));
      const assigned = (await admin.query(`SELECT "assignedToId" a FROM "ManualTask" WHERE id=$1`, [mt])).rows[0].a;
      check("manage_task assign: eligible same-agency teammate NOT on any visible file is PERMITTED (canonical pool, point 1)", assigned === FIC.user2fa && /Assigned the task/.test(assignOk) && !/Reassigned/.test(assignOk));
      // point-1 negative security: the teammate lookup never leaks ANOTHER agency's users.
      const teammateLeak = await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "User" WHERE "agencyId" = ${FIC.agencyB}`);
      check("point-1 security: mcp_user_teammate exposes ONLY the caller's agency (agency B users invisible)", teammateLeak[0].n === 0);
      // reassign to a DIFFERENT-agency user (B's director) → refused (eligibility, not mere existence)
      const assignBad = txt(await manageTask({ action: "reassign", taskId: mt, assigneeUserId: FIC.userBDirector }));
      const stillA = (await admin.query(`SELECT "assignedToId" a FROM "ManualTask" WHERE id=$1`, [mt])).rows[0].a;
      check("manage_task reassign: ineligible (cross-agency / not-visible) assignee REFUSED, unchanged", stillA === FIC.user2fa && /not an eligible assignee|different agency|Could not/i.test(assignBad));
      // deactivated assignee → refused (active-membership check)
      await admin.query(`UPDATE "User" SET "deactivatedAt"=now() WHERE id=$1`, [FIC.user2fa]);
      const assignDeact = txt(await manageTask({ action: "assign", taskId: mt, assigneeUserId: FIC.user2fa }));
      check("manage_task assign: a DEACTIVATED teammate is REFUSED (active-membership check)", /deactivated|Could not/i.test(assignDeact));
      await admin.query(`UPDATE "User" SET "deactivatedAt"=NULL WHERE id=$1`, [FIC.user2fa]);
    } else {
      check("manage_task reopen/assign fixture present", false, "no ManualTask on A1 to exercise");
    }

    // ── Acceptance A: discovery + read-back completeness for the Phase 2 writes ──
    // A connected assistant must discover valid targets, read current state, act, and verify.
    // These prove the reads expose exactly that for the chase/task/automation/checkpoint writes.
    const { canonicalTasks, canonicalAutomationState } = await import("@/lib/mcp/repo/canonical-detail");
    const { canonicalCheckpoints: cpRead, canonicalWorkQueue: wqRead } = await import("@/lib/mcp/repo/canonical-attention");

    // get_sale_tasks read-back: teammates discoverable (minimised, no email), chase row carries
    // the escalate/record/snooze state + its logId, the manual task carries its assignee.
    type TaskRow = { id: string; kind: string; logId?: string; priority?: string; escalated?: boolean; manualChaseCount?: number; snoozedUntil?: string | null; assignedTo?: { ref: string; name: string } | null };
    const tasksA1 = (await canonicalTasks(mcp, scopeAgencyA, FIC.saleA1)) as { tasks: TaskRow[]; assignableTeammates: Array<{ ref: string; name: string; role: string }> } | null;
    const teammates = tasksA1?.assignableTeammates ?? [];
    check("GAP1 get_sale_tasks: assignableTeammates discoverable (same-agency pool, non-empty)", teammates.length > 0 && teammates.some((u) => u.ref === FIC.userADirector));
    check("GAP1 get_sale_tasks: teammate pool is MINIMISED (ref+name+role only — no email/credentials)", teammates.every((u) => Object.keys(u).sort().join(",") === "name,ref,role"));
    const chaseRow = tasksA1?.tasks.find((t) => t.id === a1Chase.task);
    check("GAP3 get_sale_tasks: chase row carries priority/escalated + manualChaseCount + logId (verify escalate/record)", !!chaseRow && chaseRow.priority === "escalated" && chaseRow.escalated === true && typeof chaseRow.manualChaseCount === "number" && chaseRow.logId === a1Chase.log);
    check("GAP3 get_sale_tasks: chase row exposes snoozedUntil (verify snooze/wake — null after wake above)", !!chaseRow && chaseRow.snoozedUntil === null);
    const mtRow = mt ? tasksA1?.tasks.find((t) => t.id === mt) : undefined;
    if (mt) check("GAP3 get_sale_tasks: manual task carries the assigned teammate", !!mtRow && mtRow.assignedTo?.ref === FIC.user2fa);

    // get_automation_state: CONFIGURED vs EFFECTIVE, mirroring the canonical global>agency>file gate.
    const origChaseEnv = process.env.CLIENT_CHASE_ENABLED;
    const origAgencyFlag = (await admin.query(`SELECT "chaseEmailsEnabled" e FROM "Agency" WHERE id=$1`, [FIC.agencyA])).rows[0]?.e as boolean | undefined;
    process.env.CLIENT_CHASE_ENABLED = "true"; // isolate file-level precedence from the global gate
    await admin.query(`UPDATE "Agency" SET "chaseEmailsEnabled"=true WHERE id=$1`, [FIC.agencyA]);
    type AutoState = { file: { clientEmailsPaused: boolean }; effective: { chasingActive: boolean; pausedReason: string | null }; contacts: Array<{ ref: string; configured: { emailsPausedAt: string | null }; effectivePaused: boolean; effectiveReason: string | null }>; laneHolds: unknown } | null;
    const autoBase = (await canonicalAutomationState(mcp, scopeAgencyA, FIC.saleA1)) as AutoState;
    check("GAP2 get_automation_state: baseline (nothing paused) EFFECTIVE chasing active", !!autoBase && autoBase.effective.chasingActive === true && autoBase.effective.pausedReason === null);
    await manageChase({ action: "pause_file", transactionId: FIC.saleA1 });
    const autoFile = (await canonicalAutomationState(mcp, scopeAgencyA, FIC.saleA1)) as AutoState;
    const cA1Auto = autoFile?.contacts.find((c) => c.ref === a1Contact);
    check("GAP2 get_automation_state: file pause flips EFFECTIVE chasing off with reason 'file'", !!autoFile && autoFile.effective.chasingActive === false && autoFile.effective.pausedReason === "file");
    check("GAP2 get_automation_state: CONFIGURED≠EFFECTIVE — a contact NOT individually paused is EFFECTIVE-paused by the file-wide pause", !!cA1Auto && cA1Auto.configured.emailsPausedAt === null && cA1Auto.effectivePaused === true && cA1Auto.effectiveReason === "file");
    await manageChase({ action: "resume_file", transactionId: FIC.saleA1 });
    process.env.CLIENT_CHASE_ENABLED = "false"; // prove the global gate mirror wins
    const autoGlobal = (await canonicalAutomationState(mcp, scopeAgencyA, FIC.saleA1)) as AutoState;
    check("GAP2 get_automation_state: global chase-disabled mirror → EFFECTIVE reason 'global' (precedence)", !!autoGlobal && autoGlobal.effective.chasingActive === false && autoGlobal.effective.pausedReason === "global");
    process.env.CLIENT_CHASE_ENABLED = origChaseEnv; // restore
    if (origAgencyFlag !== undefined) await admin.query(`UPDATE "Agency" SET "chaseEmailsEnabled"=$2 WHERE id=$1`, [FIC.agencyA, origAgencyFlag]);
    check("GAP2 get_automation_state: cross-tenant (B1) is null (RLS isolation)", (await canonicalAutomationState(mcp, scopeAgencyA, FIC.saleB1)) === null);

    // get_checkpoints: the checkpoint id (ref) must be discoverable to confirm/nudge/archive it,
    // and lastNudgedAt must be exposed to verify a nudge. Seed one on A1 (nudged) for the read.
    await admin.query(`INSERT INTO "Checkpoint"(id,"transactionId",label,"showTo","blocksExchange","lastNudgedAt","updatedAt") VALUES ('fic-cp-readback',$1,'readback','none'::"CheckpointAudience",false,now(),now()) ON CONFLICT (id) DO UPDATE SET "lastNudgedAt"=now()`, [FIC.saleA1]);
    const cpReadA1 = (await cpRead(mcp, scopeAgencyA, { saleRef: FIC.saleA1 })) as { checkpoints: Array<{ ref?: string; lastNudgedAt?: string | null }> } | null;
    const cp0 = cpReadA1?.checkpoints.find((c) => c.ref === "fic-cp-readback");
    check("GAP3 get_checkpoints: checkpoint ref is discoverable (target for confirm/nudge/archive)", !!cp0 && typeof cp0.ref === "string" && cp0.ref.length > 0);
    check("GAP3 get_checkpoints: lastNudgedAt exposed + populated (verify nudge)", !!cp0 && typeof cp0.lastNudgedAt === "string");
    await admin.query(`DELETE FROM "Checkpoint" WHERE id='fic-cp-readback'`);

    // ── Acceptance A (2nd pass) findings: lifecycle, attribution, freshness label, lane-aware effective ──
    type FullTasks = {
      tasks: Array<{ id: string; kind: string; logId?: string; dueNow?: boolean; escalatedBy?: { ref: string; name: string } | null }>;
      awaitingChaseRegeneration: Array<{ logId: string }>;
    } | null;
    const taskReadAt = Date.now();
    const fullTasks = (await canonicalTasks(mcp, scopeAgencyA, FIC.saleA1)) as FullTasks;
    // The cancelled task only awaits regeneration from 6 am UK on the wake day.
    const wokenReminder = fullTasks?.tasks.find((t) => t.kind === "reminder" && t.logId === a1Chase.log);
    const expectedDue = wokeRow.due.getTime() <= taskReadAt;
    check("FindingA get_sale_tasks: dueNow follows the saved 6 am wake time", !!wokenReminder && wokenReminder.dueNow === expectedDue);
    check("FindingA get_sale_tasks: regeneration waits for the due time", !!fullTasks && fullTasks.awaitingChaseRegeneration.some((r) => r.logId === a1Chase.log) === expectedDue);
    // Finding C: escalation attribution is exposed on the read-back.
    const escChase = fullTasks?.tasks.find((t) => t.id === a1Chase.task);
    check("FindingC get_sale_tasks: escalatedBy attribution exposed (ref+name)", !!escChase?.escalatedBy && typeof escChase.escalatedBy.ref === "string" && typeof escChase.escalatedBy.name === "string");

    // Finding B: the manual-chase record is an INTERNAL outbound record with NO delivery artifact —
    // it legitimately affects contact-freshness but must NEVER imply a sent/delivered email.
    const recRow = (await admin.query(`SELECT type, "sentAt" s, "deliveredAt" d FROM "OutboundMessage" WHERE "chaseTaskId"=$1 AND content='Manual chase recorded.' LIMIT 1`, [a1Chase.task])).rows[0];
    check("FindingB record is type 'outbound' with NO delivery (sentAt/deliveredAt null) — contact recorded, not an email sent", !!recRow && recRow.type === "outbound" && recRow.s === null && recRow.d === null);
    const wqFreshness = await wqRead(mcp, scopeAgencyA, { nowMs: Date.now() });
    const wqFreshnessJson = JSON.stringify(wqFreshness);
    check("FindingB get_work_queue: misleading 'lastClientEmailDays' is GONE (renamed to the honest lastClientContactDays)", !wqFreshnessJson.includes("lastClientEmailDays") && wqFreshnessJson.includes("lastClientContactDays"));
    check("FindingB get_work_queue: note states the contact clock is NOT proof of delivery", /NOT proof/i.test(wqFreshnessJson));

    // Review 1: effective-state honours party pausedUntil-expiry + contact chasesPausedUntil (not just master).
    process.env.CLIENT_CHASE_ENABLED = "true";
    await admin.query(`UPDATE "Agency" SET "chaseEmailsEnabled"=true WHERE id=$1`, [FIC.agencyA]);
    type AutoFull = { parties: Array<{ audience: string; configuredPaused: boolean; effectivePaused: boolean; effectiveReason: string | null }>; contacts: Array<{ ref: string; effectivePaused: boolean; effectiveReason: string | null }> } | null;
    // Solicitor audience paused only via a FUTURE pausedUntil (flag false) → effectively paused.
    await admin.query(`UPDATE "PropertyTransaction" SET "vendorSolicitorEmailsPaused"=false, "vendorSolicitorEmailsPausedUntil"=now() + interval '3 days' WHERE id=$1`, [FIC.saleA1]);
    const autoSol = (await canonicalAutomationState(mcp, scopeAgencyA, FIC.saleA1)) as AutoFull;
    const vSol = autoSol?.parties.find((p) => p.audience === "vendorSolicitor");
    check("Review1 effective: solicitor party with FUTURE pausedUntil (flag false) is EFFECTIVE-paused (mirrors cron)", !!vSol && vSol.configuredPaused === false && vSol.effectivePaused === true && vSol.effectiveReason === "party");
    await admin.query(`UPDATE "PropertyTransaction" SET "vendorSolicitorEmailsPausedUntil"=NULL WHERE id=$1`, [FIC.saleA1]);
    // Contact paused only via a FUTURE chasesPausedUntil (emailsPausedAt null) → effectively paused, reason contact.
    await admin.query(`UPDATE "Contact" SET "chasesPausedUntil"=now() + interval '2 days' WHERE id=$1`, [a1Contact]);
    const autoCt = (await canonicalAutomationState(mcp, scopeAgencyA, FIC.saleA1)) as AutoFull;
    const ctEff = autoCt?.contacts.find((c) => c.ref === a1Contact);
    check("Review1 effective: contact with FUTURE chasesPausedUntil (emailsPausedAt null) is EFFECTIVE-paused, reason 'contact'", !!ctEff && ctEff.effectivePaused === true && ctEff.effectiveReason === "contact");
    await admin.query(`UPDATE "Contact" SET "chasesPausedUntil"=NULL WHERE id=$1`, [a1Contact]);
    process.env.CLIENT_CHASE_ENABLED = origChaseEnv;
    if (origAgencyFlag !== undefined) await admin.query(`UPDATE "Agency" SET "chaseEmailsEnabled"=$2 WHERE id=$1`, [FIC.agencyA, origAgencyFlag]);

    // ── Acceptance A (3rd pass) findings: attribution scope, enquiry-lane clarity, provenance, wording ──
    const { canonicalActivity } = await import("@/lib/mcp/repo/canonical-detail");
    // F2: parties lists ONLY the 4 master-gated, MCP-pausable audiences (no broker); attribution
    // is the historical lastAutomationPause trail (file OR party), not a file-specific field.
    type AutoShape = { file: Record<string, unknown>; lastAutomationPause?: { at: string | null; by: unknown }; parties: Array<{ audience: string }> } | null;
    const autoF2 = (await canonicalAutomationState(mcp, scopeAgencyA, FIC.saleA1)) as AutoShape;
    const auds = (autoF2?.parties ?? []).map((p) => p.audience).sort();
    check("F2 get_automation_state: parties = the 4 master-gated audiences only (no broker)", JSON.stringify(auds) === JSON.stringify(["purchaser", "purchaserSolicitor", "vendor", "vendorSolicitor"]));
    check("F2 get_automation_state: attribution is lastAutomationPause (trail), NOT file.pausedBy", !!autoF2 && "lastAutomationPause" in autoF2 && !("pausedBy" in autoF2.file) && !("pausedAt" in autoF2.file));

    // F3: milestoneCode required for the CLIENT lane, NOT for the enquiry lane; refusals are lane-aware.
    const f3client = txt(await manageChase({ action: "hold_lane", transactionId: FIC.saleA1, contactId: a1Contact, dateISO: "2029-07-07" }));
    check("F3 hold_lane client WITHOUT milestoneCode → asks for a milestoneCode", /needs a milestoneCode/i.test(f3client));
    const f3enq = txt(await manageChase({ action: "hold_lane", transactionId: FIC.saleA1, enquiryScope: "raise", dateISO: "2029-07-07" }));
    check("F3 hold_lane enquiry raise WITHOUT milestoneCode → NOT rejected for missing milestoneCode (optional there), lane-aware outcome", !/needs a milestoneCode/i.test(f3enq) && /(PM14|raise|Moved that one chase lane)/i.test(f3enq));

    // F4: a manual-chase record surfaces with provenance + no delivery (never reads as a sent email).
    const actF4 = (await canonicalActivity(mcp, scopeAgencyA, FIC.saleA1, 50)) as { items: Array<{ id: string; provenance?: string; delivery?: unknown; summary?: string }> } | null;
    const rec = actF4?.items.find((i) => i.provenance === "manual_chase_record");
    check("F4 get_sale_activity: manual-chase record carries provenance 'manual_chase_record'", !!rec);
    check("F4 get_sale_activity: that record has NO delivery object (not a sent email)", !!rec && rec.delivery === undefined);

    // F5: reassign wording distinct from assign.
    const f5reassign = txt(await manageTask({ action: "reassign", taskId: mt ?? "x", assigneeUserId: FIC.userADirector }));
    if (mt) check("F5 manage_task reassign → 'Reassigned the task.' (distinct from assign)", /Reassigned the task/.test(f5reassign));

    // ── Acceptance B findings: blocker exposure, activity pagination determinism, solicitor presence ──
    const { canonicalMilestones: milesRead, canonicalContacts: contactsRead } = await import("@/lib/mcp/repo/canonical-detail");
    // Item 3: every milestone row carries outstandingPrerequisites; a LOCKED step with unmet prereqs
    // lists exactly what's missing (not the full prereq list), and a locked step whose direct prereqs
    // ARE all met gets a lockedReason (deeper/recorded gate). Seed VM7 locked with its prereqs met.
    const milesA1 = (await milesRead(mcp, scopeAgencyA, FIC.saleA1)) as { vendor: Array<{ code: string; status: string; outstandingPrerequisites?: string[]; lockedReason?: string }>; purchaser: Array<{ code: string; status: string; outstandingPrerequisites?: string[] }> } | null;
    const allMiles = [...(milesA1?.vendor ?? []), ...(milesA1?.purchaser ?? [])];
    check("Item3 get_sale_milestones: every row carries outstandingPrerequisites", allMiles.length > 0 && allMiles.every((m) => Array.isArray(m.outstandingPrerequisites)));
    const lockedWithUnmet = allMiles.find((m) => m.status === "locked" && (m.outstandingPrerequisites?.length ?? 0) > 0);
    check("Item3: a locked step exposes its UNMET prerequisites (actual blockers, not the full list)", !!lockedWithUnmet);

    // Item 6a: activity pagination is deterministic for identical timestamps + the cursor tie-breaks
    // without dupes/skips. Seed three notes sharing one (future) timestamp so they sort first.
    const tieTs = "2027-06-01T12:00:00.000Z";
    for (const sfx of ["a", "b", "c"]) await admin.query(`INSERT INTO "TransactionNote"(id,"transactionId",content,"createdById","createdAt") VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING`, [`fic-tie-${sfx}`, FIC.saleA1, `tie ${sfx}`, FIC.userADirector, tieTs]);
    type Act = { items: Array<{ id: string; at: string }>; nextCursor: string | null } | null;
    const p1 = (await canonicalActivity(mcp, scopeAgencyA, FIC.saleA1, 2)) as Act;
    const p2 = (await canonicalActivity(mcp, scopeAgencyA, FIC.saleA1, 2, p1?.nextCursor)) as Act;
    const ids1 = (p1?.items ?? []).map((i) => i.id);
    const ids2 = (p2?.items ?? []).map((i) => i.id);
    check("Item6a activity: first page is the two newest tie rows, id-DESC tie-break (deterministic order)", ids1[0] === "fic-tie-c" && ids1[1] === "fic-tie-b");
    check("Item6a activity: cursor continues to the third tie row — no duplicate, no skip across the tie", ids2[0] === "fic-tie-a" && !ids1.includes("fic-tie-a") && !ids2.some((x) => ids1.includes(x)));

    // Phase 2 defect 2: page-by-page traversal MUST equal one large page — no omissions, no
    // duplicates — even when a timestamp tie is WIDER than the page size AND milestone items are
    // ordered below the tied notes. This is the real multi-source failure the page-size-2 check above
    // never hit (take+1=3 covered the 3-tie in one fetch, and it stopped before the confirmations).
    // At page size 1 the OLD lte+in-memory-filter code dropped the third tie row (unreachable within
    // the tie) AND halted before the milestone confirmations (hasMore went false early) — here saleA1
    // has the three fic-tie notes PLUS milestone confirmations (VM1/PM1, completedAt set) ordered
    // after them, exercising both failure modes.
    type ActFull = { items: Array<{ id: string; at: string }>; nextCursor: string | null } | null;
    const bigPage = (await canonicalActivity(mcp, scopeAgencyA, FIC.saleA1, 100)) as ActFull;
    const bigIds = (bigPage?.items ?? []).map((i) => i.id);
    const walked: string[] = [];
    let cur: string | null = null;
    for (let i = 0; i < 500; i++) {
      const pg = (await canonicalActivity(mcp, scopeAgencyA, FIC.saleA1, 1, cur)) as ActFull;
      if (!pg || pg.items.length === 0) break;
      walked.push(pg.items[0].id);
      if (!pg.nextCursor) break;
      cur = pg.nextCursor;
    }
    check("Item6a (defect 2) page-size-1 traversal returns EVERY item (no omissions — was dropping a tie row + the milestone rows)", bigIds.length > 0 && walked.length === bigIds.length && bigIds.every((id) => walked.includes(id)), `walked ${walked.length} vs single-page ${bigIds.length}`);
    check("Item6a (defect 2) page-size-1 order == single-page order exactly (no duplicates, no reordering)", JSON.stringify(walked) === JSON.stringify(bigIds) && new Set(walked).size === walked.length);
    await admin.query(`DELETE FROM "TransactionNote" WHERE id IN ('fic-tie-a','fic-tie-b','fic-tie-c')`);

    // Item 6b: get_sale_contacts reports solicitor PRESENCE (no new grant; name/email not exposed).
    // Part 1 (solicitor discovery): seed an in-scope solicitor on A1, an out-of-scope one on B1,
    // and an agency-A override, then verify transaction-derived access + isolation + override + minimisation.
    await admin.query(`INSERT INTO "SolicitorFirm"(id,name,"updatedAt") VALUES ('fic-solfirm-a','Hartwell Conveyancing (fixture)',now()) ON CONFLICT (id) DO NOTHING`);
    await admin.query(`INSERT INTO "SolicitorContact"(id,"firmId",name,email,phone,role,"secondaryEmail","updatedAt") VALUES ('fic-solc-a','fic-solfirm-a','Dana Handler','dana@hartwellconv.example','020 7000 0000','Conveyancer','assistant@hartwellconv.example',now()) ON CONFLICT (id) DO NOTHING`);
    await admin.query(`UPDATE "PropertyTransaction" SET "purchaserSolicitorFirmId"='fic-solfirm-a', "purchaserSolicitorContactId"='fic-solc-a' WHERE id=$1`, [FIC.saleA1]);
    await admin.query(`INSERT INTO "SolicitorFirm"(id,name,"updatedAt") VALUES ('fic-solfirm-b','Rival Legal (fixture, out of scope)',now()) ON CONFLICT (id) DO NOTHING`);
    await admin.query(`INSERT INTO "SolicitorContact"(id,"firmId",name,email,"updatedAt") VALUES ('fic-solc-b','fic-solfirm-b','Bee Handler','bee@rival.example',now()) ON CONFLICT (id) DO NOTHING`);
    await admin.query(`UPDATE "PropertyTransaction" SET "purchaserSolicitorFirmId"='fic-solfirm-b', "purchaserSolicitorContactId"='fic-solc-b' WHERE id=$1`, [FIC.saleB1]);
    await admin.query(`INSERT INTO "SolicitorContactAgencyOverride"(id,"agencyId","solicitorContactId",email,"updatedAt") VALUES ('fic-ov-a',$1,'fic-solc-a','dana.override@hartwell.example',now()) ON CONFLICT (id) DO NOTHING`, [FIC.agencyA]);
    type SolOut = { solicitors?: Array<{ representedParty: string; firm: string | null; handler: { name: string; email: string | null; phone: string | null; role: string | null; assistantCc: string | null } | null }> } | null;
    const contA1 = (await contactsRead(mcp, scopeAgencyA, FIC.saleA1)) as SolOut;
    const vSolDisc = contA1?.solicitors?.find((s) => s.representedParty === "purchaser");
    check("Part1 get_sale_contacts: in-scope solicitor firm + handler discovered (transaction-derived)", vSolDisc?.firm === "Hartwell Conveyancing (fixture)" && vSolDisc?.handler?.name === "Dana Handler" && vSolDisc?.handler?.phone === "020 7000 0000" && vSolDisc?.handler?.role === "Conveyancer");
    check("Part1: agency override wins (effective email = override, matching canonical chase precedence)", vSolDisc?.handler?.email === "dana.override@hartwell.example");
    check("Part1: isolation — A1's solicitors do NOT include the out-of-scope B1 firm/handler", !JSON.stringify(contA1?.solicitors ?? []).includes("Rival Legal") && !JSON.stringify(contA1?.solicitors ?? []).includes("Bee Handler"));
    check("Part1: minimisation — no profile image field exposed on the handler", !JSON.stringify(contA1?.solicitors ?? []).includes("image"));
    const leakFirm = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int n FROM "SolicitorFirm" WHERE id='fic-solfirm-b'`);
    check("Part1: cross-tenant/unrelated denial — a firm attached only to an out-of-scope sale is INVISIBLE (RLS)", leakFirm[0].n === 0);
    let solWriteRejected = "";
    try { await mcp.withScope(scopeAgencyA, (tx) => tx.$executeRaw`UPDATE "SolicitorFirm" SET name='tamper' WHERE id='fic-solfirm-a'`); } catch (e) { solWriteRejected = (e as Error).message; }
    check("Part1: no write — SolicitorFirm UPDATE under the restricted role is REFUSED (SELECT-only grant)", /permission denied|denied for/i.test(solWriteRejected));
    await admin.query(`UPDATE "PropertyTransaction" SET "purchaserSolicitorFirmId"=NULL,"purchaserSolicitorContactId"=NULL WHERE id IN ($1,$2)`, [FIC.saleA1, FIC.saleB1]);
    await admin.query(`DELETE FROM "SolicitorContactAgencyOverride" WHERE id='fic-ov-a'`);
    await admin.query(`DELETE FROM "SolicitorContact" WHERE id IN ('fic-solc-a','fic-solc-b')`);
    await admin.query(`DELETE FROM "SolicitorFirm" WHERE id IN ('fic-solfirm-a','fic-solfirm-b')`);

    // Batch-2A fixture cleanup (deterministic re-runs).
    await admin.query(`DELETE FROM "OutboundMessage" WHERE "transactionId"=$1 AND ("content"='Manual chase recorded.' OR (type='internal_note' AND content LIKE '%escalated%'))`, [FIC.saleA1]);
    await admin.query(`DELETE FROM "SolicitorChaseState" WHERE "transactionId"=$1`, [FIC.saleA1]);
    await admin.query(`DELETE FROM "ChaseTask" WHERE id='fic-ct-b1'`);
    await admin.query(`DELETE FROM "ReminderLog" WHERE id='fic-rl-b1'`);

    say("\n=== Phase 2 Batch 2B: manage_enquiry (internal class-D reply-loop ops) ===");
    const { registerCanonicalEnquiryTools } = await import("@/lib/mcp/repo/canonical-enquiry");
    const enqHandlers = new Map<string, Handler>();
    registerCanonicalEnquiryTools(
      { registerTool: (n: string, _c: unknown, h: Handler) => enqHandlers.set(n, h) } as never,
      scopeAgencyA, { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" }, mcp, "https://staging.example",
    );
    const manageEnq = enqHandlers.get("manage_enquiry")!;

    // Open enquiry trackers: A1 (in scope) + B1 (out of scope).
    await admin.query(
      `INSERT INTO "EnquiryTracker" (id, "transactionId", "currentlyWith", "openedAt", "lastMovementAt", "chaseCount", "updatedAt")
       VALUES ('fic-et2-a1', $1, 'seller_solicitor'::"EnquiryCourt", now() - interval '40 days', now() - interval '30 days', 0, now()),
              ('fic-et2-b1', $2, 'seller_solicitor'::"EnquiryCourt", now() - interval '40 days', now() - interval '30 days', 0, now())`,
      [FIC.saleA1, FIC.saleB1],
    );

    // ── record_chase (EnquiryTracker UPDATE + a 'chased' EnquiryMovement; no send) ──
    const recEnq = txt(await manageEnq({ action: "record_chase", transactionId: FIC.saleA1, idempotencyKey: "fic-enqrec-1" }));
    const enqChaseCount = (await admin.query(`SELECT "chaseCount" c FROM "EnquiryTracker" WHERE id='fic-et2-a1'`)).rows[0].c as number;
    const enqChaseMove = (await admin.query(`SELECT count(*)::int n FROM "EnquiryMovement" WHERE "trackerId"='fic-et2-a1' AND kind='chased'`)).rows[0].n as number;
    check("manage_enquiry record_chase: chaseCount++ + a 'chased' movement, no send", enqChaseCount === 1 && enqChaseMove === 1 && /Recorded/.test(recEnq));
    const recEnqDup = txt(await manageEnq({ action: "record_chase", transactionId: FIC.saleA1, idempotencyKey: "fic-enqrec-1" }));
    const enqChaseCount2 = (await admin.query(`SELECT "chaseCount" c FROM "EnquiryTracker" WHERE id='fic-et2-a1'`)).rows[0].c as number;
    check("manage_enquiry record_chase: idempotent (same key, no double-apply)", enqChaseCount2 === 1 && /already recorded/i.test(recEnqDup));

    // Only internal events can be saved without the signed-in review context.
    const mvInternal = txt(await manageEnq({ action: "log_movement", transactionId: FIC.saleA1, kind: "update", note: "Spoke to the solicitor, chasing outstanding items" }));
    const mvInternalRow = (await admin.query(`SELECT count(*)::int n FROM "EnquiryMovement" WHERE "trackerId"='fic-et2-a1' AND kind='update'`)).rows[0].n as number;
    check("manage_enquiry log_movement (update): movement recorded, no client mirror", mvInternalRow === 1 && /Client portal mirror: none/.test(mvInternal));
    const mvReplies = txt(await manageEnq({ action: "log_movement", transactionId: FIC.saleA1, kind: "replies_sent", flipsCourtTo: "buyer_solicitor", note: "Replies received, now with the buyer's solicitor" }));
    const courtAfter = (await admin.query(`SELECT "currentlyWith" c FROM "EnquiryTracker" WHERE id='fic-et2-a1'`)).rows[0].c as string;
    check("manage_enquiry: client-facing replies need a connected review. No change without it", courtAfter === "seller_solicitor" && /review the client update/i.test(mvReplies));
    await manageEnq({ action: "log_movement", transactionId: FIC.saleA1, kind: "correction", flipsCourtTo: "buyer_solicitor" });
    check("manage_enquiry: a correction only relabels the responsible side", (await admin.query(`SELECT "currentlyWith" c FROM "EnquiryTracker" WHERE id='fic-et2-a1'`)).rows[0].c === "buyer_solicitor");

    // ── touch (soft signal; lastTouchAt set; no court flip; no echo) ──
    await manageEnq({ action: "touch", transactionId: FIC.saleA1 });
    const touchRow = (await admin.query(`SELECT "lastTouchAt" t, "currentlyWith" c FROM "EnquiryTracker" WHERE id='fic-et2-a1'`)).rows[0];
    check("manage_enquiry touch: lastTouchAt set, court unchanged (buyer_solicitor)", !!touchRow.t && touchRow.c === "buyer_solicitor");

    // ── set_expected + clear ──
    const future = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
    await manageEnq({ action: "set_expected", transactionId: FIC.saleA1, dateISO: future });
    const expSet = (await admin.query(`SELECT "snoozedUntil" s FROM "EnquiryTracker" WHERE id='fic-et2-a1'`)).rows[0].s;
    check("manage_enquiry set_expected: snoozedUntil set to the expected date", !!expSet);
    await manageEnq({ action: "set_expected", transactionId: FIC.saleA1 });
    const expClear = (await admin.query(`SELECT "snoozedUntil" s FROM "EnquiryTracker" WHERE id='fic-et2-a1'`)).rows[0].s;
    check("manage_enquiry set_expected (clear): snoozedUntil cleared", expClear === null);

    // ── pack_hold on + off (awaitingPackAt + a movement) ──
    await manageEnq({ action: "pack_hold", transactionId: FIC.saleA1, held: true });
    const packOn = (await admin.query(`SELECT "awaitingPackAt" a FROM "EnquiryTracker" WHERE id='fic-et2-a1'`)).rows[0].a;
    check("manage_enquiry pack_hold(true): awaitingPackAt set (loop paused for the pack)", !!packOn);
    await manageEnq({ action: "pack_hold", transactionId: FIC.saleA1, held: false });
    const packOff = (await admin.query(`SELECT "awaitingPackAt" a FROM "EnquiryTracker" WHERE id='fic-et2-a1'`)).rows[0].a;
    check("manage_enquiry pack_hold(false): awaitingPackAt cleared (loop resumes)", packOff === null);

    // ── cross-tenant: B1's loop is invisible under agency A (RLS) → refused, no write ──
    const enqB1 = txt(await manageEnq({ action: "record_chase", transactionId: FIC.saleB1 }));
    const b1Moves = (await admin.query(`SELECT count(*)::int n FROM "EnquiryMovement" WHERE "trackerId"='fic-et2-b1'`)).rows[0].n as number;
    check("manage_enquiry record_chase: cross-tenant (B1) REFUSED — loop not visible, no movement", b1Moves === 0 && /isn't open/i.test(enqB1));

    // ── RLS raw: EnquiryMovement INSERT permit A1 / refuse B1 / no-context ──
    const emInsA1 = await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, async (tx) => {
      try { await tx.$executeRaw`INSERT INTO "EnquiryMovement"(id,"trackerId",note,"occurredAt",source,status,kind) VALUES ('fic-em2-a1','fic-et2-a1','raw in-scope',now(),'progressor'::"EnquiryMovementSource",'accepted'::"EnquiryMovementStatus",'update'::"EnquiryMovementKind")`; return "allowed"; } catch (e) { return (e as Error).message; }
    });
    check("RLS: EnquiryMovement INSERT PERMITTED for an in-scope loop (A1)", emInsA1 === "allowed");
    const emInsB1 = await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, async (tx) => {
      try { await tx.$executeRaw`INSERT INTO "EnquiryMovement"(id,"trackerId",note,"occurredAt",source,status,kind) VALUES ('fic-em2-b1','fic-et2-b1','raw cross-tenant',now(),'progressor'::"EnquiryMovementSource",'accepted'::"EnquiryMovementStatus",'update'::"EnquiryMovementKind")`; return "allowed"; } catch (e) { return (e as Error).message; }
    });
    check("RLS: EnquiryMovement INSERT onto a B1 (out-of-scope) loop REFUSED", /row-level security|policy/i.test(emInsB1));
    let emNoCtx = "";
    try { await mcp.withoutScope((tx) => tx.$executeRaw`INSERT INTO "EnquiryMovement"(id,"trackerId",note,"occurredAt",source,status,kind) VALUES ('fic-em2-x','fic-et2-a1','no ctx',now(),'progressor'::"EnquiryMovementSource",'accepted'::"EnquiryMovementStatus",'update'::"EnquiryMovementKind")`); } catch (err) { emNoCtx = (err as Error).message; }
    check("RLS: no-context EnquiryMovement INSERT REFUSED (fail-closed)", /row-level security|policy/i.test(emNoCtx));

    // ── Enquiry chase SEND (class C) — restricted-role scope gate ──
    // The full preview -> approve -> send flow uses the app client (resolveEnquiryChaseContext +
    // sendEnquiryChase), verified in native acceptance (like send_email). Here we prove the
    // restricted-role OWNERSHIP gate that both tools apply before any compose/send.
    const previewEnqChase = enqHandlers.get("preview_enquiry_chase")!;
    const sendEnqChase = enqHandlers.get("send_enquiry_chase")!;
    const pecB1 = txt(await previewEnqChase({ saleRef: FIC.saleB1, body: "Please send the outstanding replies." }));
    check("preview_enquiry_chase: out-of-scope (B1) REFUSED before any compose/send", /no sale in your scope/i.test(pecB1));
    const secB1 = txt(await sendEnqChase({ saleRef: FIC.saleB1, body: "x", approvalRef: "bogus-ref" }));
    check("send_enquiry_chase: out-of-scope (B1) REFUSED", /no sale in your scope/i.test(secB1));

    // ── Additional security check (founder): the teammate RLS exposes same-agency ROWS, but the
    // User grant is COLUMN-level — a non-granted column must be refused even on a visible teammate
    // row (RLS restricts rows; GRANT restricts columns). Proven for `password`.
    let pwCol = "";
    try { await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw`SELECT password FROM "User" WHERE "agencyId" = ${FIC.agencyA} LIMIT 1`); } catch (e) { pwCol = (e as Error).message; }
    check("security: teammate rows cannot expose a non-granted User column (password SELECT refused)", /permission denied/i.test(pwCol));

    // Batch-2B cleanup.
    await admin.query(`DELETE FROM "EnquiryMovement" WHERE "trackerId" IN ('fic-et2-a1','fic-et2-b1')`);
    await admin.query(`DELETE FROM "EnquiryTracker" WHERE id IN ('fic-et2-a1','fic-et2-b1')`);

    say("\n=== Phase 2 Batch 2C: manage_checkpoint (class C, exchange-gate ops) ===");
    const { registerCanonicalCheckpointTools } = await import("@/lib/mcp/repo/canonical-checkpoint");
    const cpHandlers = new Map<string, Handler>();
    registerCanonicalCheckpointTools(
      { registerTool: (n: string, _c: unknown, h: Handler) => cpHandlers.set(n, h) } as never,
      scopeAgencyA, { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" }, mcp, "https://staging.example",
    );
    const previewCp = cpHandlers.get("preview_checkpoint")!;
    const manageCp = cpHandlers.get("manage_checkpoint")!;
    const refOf = (r: { content: Array<{ type: string; text: string }> }): string | null => {
      try { return JSON.parse(r.content[r.content.length - 1].text).approvalRef ?? null; } catch { return null; }
    };
    // NOTE: the full approved-execute of a class-C checkpoint op needs the HUMAN approval step
    // (the confirm-page flips the approval pending -> approved), which the harness can't perform —
    // exactly like confirm_milestone / send_email / the enquiry chase send. So the harness proves
    // (a) preview mints a bound approval, (b) execute REFUSES an unapproved/bogus ref, (c) the
    // restricted-role WRITE GRANTS behave (permit in-scope, refuse cross-tenant + no-context). The
    // gate open/re-lock/unblock + nudge-held + confirm/archive effects are native-acceptance items.

    // ── preview mints a bound approval (create, in scope) ──
    const cpCreatePrev = await previewCp({ action: "create", saleRef: FIC.saleA1, label: "FIC team cp", showTo: "none", blocksExchange: true });
    check("preview_checkpoint create: mints a bound approval + previews the gate re-lock", !!refOf(cpCreatePrev) && /RE-LOCKED/i.test(txt(cpCreatePrev)));
    // ── preview out-of-scope (B1) refused before minting ──
    const cpB1Prev = txt(await previewCp({ action: "create", saleRef: FIC.saleB1, label: "x", showTo: "none" }));
    check("preview_checkpoint create: out-of-scope (B1) REFUSED (no approval minted)", /No sale found/i.test(cpB1Prev));
    // ── execute refuses an unapproved / bogus ref ──
    const cpBogus = txt(await manageCp({ action: "create", saleRef: FIC.saleA1, label: "FIC team cp", showTo: "none", blocksExchange: true, approvalRef: "bogus-ref" }));
    const cpBogusRow = (await admin.query(`SELECT count(*)::int n FROM "Checkpoint" WHERE "transactionId"=$1 AND label='FIC team cp'`, [FIC.saleA1])).rows[0].n as number;
    check("manage_checkpoint create: an unapproved/bogus approvalRef is REFUSED (no checkpoint created)", cpBogusRow === 0 && /Not done/i.test(cpBogus));

    // ── restricted-role WRITE GRANTS (the new 2C surface) proven directly ──
    // Checkpoint INSERT permitted in-scope (A1), refused cross-tenant (B1) + no-context.
    const cpInsA1 = await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, async (tx) => {
      try { await tx.$executeRaw`INSERT INTO "Checkpoint"(id,"transactionId",label,"showTo","blocksExchange","updatedAt") VALUES ('fic-cp2-a1',${FIC.saleA1},'raw in-scope','none'::"CheckpointAudience",false,now())`; return "allowed"; } catch (e) { return (e as Error).message; }
    });
    check("RLS: Checkpoint INSERT PERMITTED for an in-scope sale (A1)", cpInsA1 === "allowed");
    // CheckpointConfirmation INSERT permitted on that in-scope checkpoint.
    const cpcInsA1 = await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, async (tx) => {
      try { await tx.$executeRaw`INSERT INTO "CheckpointConfirmation"(id,"checkpointId",party,"confirmedByName","createdAt") VALUES ('fic-cpc2-a1','fic-cp2-a1','agent'::"CheckpointParty",'team',now())`; return "allowed"; } catch (e) { return (e as Error).message; }
    });
    check("RLS: CheckpointConfirmation INSERT PERMITTED for an in-scope checkpoint (A1)", cpcInsA1 === "allowed");
    const cpInsB1 = await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, async (tx) => {
      try { await tx.$executeRaw`INSERT INTO "Checkpoint"(id,"transactionId",label,"showTo","blocksExchange","updatedAt") VALUES ('fic-cp-x',${FIC.saleB1},'x','none'::"CheckpointAudience",false,now())`; return "allowed"; } catch (e) { return (e as Error).message; }
    });
    check("RLS: Checkpoint INSERT onto a B1 (out-of-scope) parent REFUSED", /row-level security|policy/i.test(cpInsB1));
    let cpNoCtx = "";
    try { await mcp.withoutScope((tx) => tx.$executeRaw`INSERT INTO "Checkpoint"(id,"transactionId",label,"showTo","blocksExchange","updatedAt") VALUES ('fic-cp-y',${FIC.saleA1},'y','none'::"CheckpointAudience",false,now())`); } catch (e) { cpNoCtx = (e as Error).message; }
    check("RLS: no-context Checkpoint INSERT REFUSED (fail-closed)", /row-level security|policy/i.test(cpNoCtx));

    // ── Class-C APPROVAL-CONSUMPTION machinery (shared by EVERY class-C tool) ──
    // The tool-specific approved EXECUTE bodies (checkpoint gate via milestones.ts; enquiry/email
    // sends via the email stack) import `server-only` modules that load ONLY in a server runtime, so
    // they cannot run in this node harness — the full approved execute + gate/send is a
    // native-acceptance item (the same reason confirm_milestone's execute is native-only). What IS
    // automated here is the shared machinery every class-C tool depends on: consumeAndExecute's
    // unapproved-refuse / approved-execute / single-use-replay-refuse / stale-stateVersion-refuse,
    // driven with a trivial restricted-tx apply (a granted Checkpoint INSERT — no server-only).
    // The human approval is simulated via the ADMIN (superuser, non-tsp_mcp) connection — the DB
    // trigger blocks tsp_mcp from self-approving, mirroring the real out-of-band confirm-page step.
    const approve = async (ref: string): Promise<void> => {
      await admin.query(`UPDATE "McpApproval" SET status='approved', confirmed_at=now(), confirmed_by_user_id=$1 WHERE id=$2 AND status='proposed'`, [FIC.userADirector, ref]);
    };
    const { createPersistentApproval, consumeAndExecute } = await import("@/lib/mcp/actions/persistence");
    const mBind = { action: "fic_machinery", agencyId: FIC.agencyA, saleId: FIC.saleA1, payloadHash: "ph-1", stateVersion: "sv-1" };
    const trivialApply = (id: string) => async (tx: import("@prisma/client").Prisma.TransactionClient) => {
      await tx.$executeRaw`INSERT INTO "Checkpoint"(id,"transactionId",label,"showTo","blocksExchange","updatedAt") VALUES (${id},${FIC.saleA1},'machinery','none'::"CheckpointAudience",false,now())`;
      return { result: "ok" as const, summary: "machinery apply" };
    };
    const mA = await createPersistentApproval(mcp, FIC.userADirector, mBind, { kind: "test" });
    let mUnapproved = "";
    try { await consumeAndExecute(mcp, scopeAgencyA, FIC.userADirector, { ref: mA.ref, expected: mBind, idempotencyKey: `m:${mA.ref}` }, trivialApply("fic-cp-m0")); } catch (e) { mUnapproved = (e as Error).message; }
    check("class-C machinery: an UNAPPROVED (proposed) approval cannot execute", /awaiting independent user confirmation/i.test(mUnapproved) && (await admin.query(`SELECT count(*)::int n FROM "Checkpoint" WHERE id='fic-cp-m0'`)).rows[0].n === 0);
    await approve(mA.ref);
    const mExec = await consumeAndExecute(mcp, scopeAgencyA, FIC.userADirector, { ref: mA.ref, expected: mBind, idempotencyKey: `m:${mA.ref}` }, trivialApply("fic-cp-m1"));
    check("class-C machinery: APPROVED execute runs the apply atomically on the restricted tx", mExec === "ok" && (await admin.query(`SELECT count(*)::int n FROM "Checkpoint" WHERE id='fic-cp-m1'`)).rows[0].n === 1);
    let mReplay = "";
    try { await consumeAndExecute(mcp, scopeAgencyA, FIC.userADirector, { ref: mA.ref, expected: mBind, idempotencyKey: `m:${mA.ref}` }, trivialApply("fic-cp-m2")); } catch (e) { mReplay = (e as Error).message; }
    check("class-C machinery: replay of a consumed approval REFUSED (single-use), no second apply", /already used|replay/i.test(mReplay) && (await admin.query(`SELECT count(*)::int n FROM "Checkpoint" WHERE id='fic-cp-m2'`)).rows[0].n === 0);
    const mB = await createPersistentApproval(mcp, FIC.userADirector, mBind, { kind: "test" });
    await approve(mB.ref);
    let mStale = "";
    try { await consumeAndExecute(mcp, scopeAgencyA, FIC.userADirector, { ref: mB.ref, expected: { ...mBind, stateVersion: "sv-DRIFTED" }, idempotencyKey: `m3:${mB.ref}` }, trivialApply("fic-cp-m3")); } catch (e) { mStale = (e as Error).message; }
    check("class-C machinery: a DRIFTED stateVersion REFUSES execution (stale approval)", /stale|authority state changed/i.test(mStale) && (await admin.query(`SELECT count(*)::int n FROM "Checkpoint" WHERE id='fic-cp-m3'`)).rows[0].n === 0);

    // Batch-2C cleanup.
    await admin.query(`DELETE FROM "CheckpointConfirmation" WHERE "checkpointId" IN (SELECT id FROM "Checkpoint" WHERE "transactionId"=$1 AND (label LIKE 'FIC %' OR label='machinery' OR id LIKE 'fic-cp%'))`, [FIC.saleA1]);
    await admin.query(`DELETE FROM "Checkpoint" WHERE "transactionId"=$1 AND (label LIKE 'FIC %' OR label='machinery' OR id LIKE 'fic-cp%')`, [FIC.saleA1]);
    await admin.query(`DELETE FROM "McpApproval" WHERE action='fic_machinery'`).catch(() => {});

    // ── Phase 2 defect 1 — EnquiryRaiseChase grant + PM14 enquiry-loop OPEN preview ──
    // Root cause: completeMilestone's in-tx syncRaiseChase OPENS the "get enquiries raised"
    // chase on PM8 (upsert) and CLOSES it on PM14 (updateMany). EnquiryRaiseChase had no
    // restricted-role grant, so that write was permission-denied, aborting the confirm tx
    // and surfacing a masking 25P02 downstream. These checks exercise the EXACT failing
    // function on the restricted role (not a standalone helper) + prove the grant shape
    // (parent-visible, SELECT/INSERT/UPDATE, NO DELETE) + the preview now reports the loop
    // OPENING on PM14 (was null). The full confirm lifecycle (VM10 counterpart, tracker
    // open-on-confirm, PM20 availability, atomic rollback, cross-tenant denial, with/without
    // solicitors) remains a native-acceptance item — same boundary as confirm_milestone's
    // approved execute — because it fires module-`prisma` reflections that only belong in a
    // server runtime; here we prove the specific step that aborted the transaction.
    say("\n=== Phase 2 defect 1 — EnquiryRaiseChase grant (restricted role) + PM14 enquiryLoop preview ===");
    // NOTE: the exact function syncRaiseChase lives in lib/services/milestones.ts, which transitively
    // imports `server-only` and so cannot load in this node harness (the same reason confirm_milestone's
    // execute is native-only). We therefore exercise the EXACT database operations syncRaiseChase performs
    // on the restricted role — the INSERT it does on PM8 (open) and the closedAt UPDATE it does on PM14
    // (close) — which are the writes that were permission-denied before the grant. The full confirm
    // lifecycle (VM10 counterpart, tracker open-on-confirm, PM20 availability, atomic rollback) is a
    // native-acceptance item, called out in the report.

    // (1) OPEN: the INSERT syncRaiseChase(PM8) performs, on the restricted role (was permission-denied).
    await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, (tx) => tx.$executeRaw`INSERT INTO "EnquiryRaiseChase"(id,"transactionId","openedAt","createdAt","updatedAt") VALUES ('fic-erc-a1',${FIC.saleA1},now(),now(),now())`);
    const ercOpen = (await admin.query(`SELECT "closedAt" c FROM "EnquiryRaiseChase" WHERE "transactionId"=$1`, [FIC.saleA1])).rows as Array<{ c: Date | null }>;
    check("EnquiryRaiseChase INSERT (the PM8 open write) PERMITTED on the restricted role (grant present; was permission-denied)", ercOpen.length === 1 && ercOpen[0].c === null);

    // (1b) SELECT visibility under the restricted role (parent-visible read).
    const ercReadable = await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, (tx) => tx.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int n FROM "EnquiryRaiseChase" WHERE "transactionId"=${FIC.saleA1}`);
    check("EnquiryRaiseChase SELECT visible to the restricted role for an in-scope sale", ercReadable[0].n === 1);

    // (2) CLOSE: the exact closedAt UPDATE syncRaiseChase(PM14) performs — the write that aborted the confirm tx.
    await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, (tx) => tx.$executeRaw`UPDATE "EnquiryRaiseChase" SET "closedAt"=now(),"updatedAt"=now() WHERE "transactionId"=${FIC.saleA1} AND "closedAt" IS NULL`);
    const ercClosed = (await admin.query(`SELECT "closedAt" c FROM "EnquiryRaiseChase" WHERE "transactionId"=$1`, [FIC.saleA1])).rows as Array<{ c: Date | null }>;
    check("EnquiryRaiseChase closedAt UPDATE (the PM14 close write) PERMITTED on the restricted role — previously permission-denied, aborting the confirm", ercClosed.length === 1 && ercClosed[0].c !== null);

    // (3) NO DELETE grant.
    let ercDeleteRefused = false;
    try { await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, (tx) => tx.$executeRaw`DELETE FROM "EnquiryRaiseChase" WHERE "transactionId"=${FIC.saleA1}`); }
    catch { ercDeleteRefused = true; }
    const ercStill = (await admin.query(`SELECT count(*)::int n FROM "EnquiryRaiseChase" WHERE "transactionId"=$1`, [FIC.saleA1])).rows[0].n;
    check("EnquiryRaiseChase DELETE refused on the restricted role (no DELETE grant); row survives", ercDeleteRefused && ercStill === 1);

    // (4) Cross-tenant INSERT refused by the parent-visible WITH CHECK (saleB1 = agency B).
    let ercCrossRefused = false;
    try { await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, (tx) => tx.$executeRaw`INSERT INTO "EnquiryRaiseChase"(id,"transactionId","openedAt","createdAt","updatedAt") VALUES ('fic-erc-x',${FIC.saleB1},now(),now(),now())`); }
    catch { ercCrossRefused = true; }
    const ercLeak = (await admin.query(`SELECT count(*)::int n FROM "EnquiryRaiseChase" WHERE "transactionId"=$1`, [FIC.saleB1])).rows[0].n;
    check("EnquiryRaiseChase cross-tenant INSERT refused (parent-visible WITH CHECK); no row", ercCrossRefused && ercLeak === 0);

    // (5) No-context INSERT refused (fail-closed).
    let ercNoCtxRefused = false;
    try { await mcp.withoutScope((tx) => tx.$executeRaw`INSERT INTO "EnquiryRaiseChase"(id,"transactionId","openedAt","createdAt","updatedAt") VALUES ('fic-erc-nc',${FIC.saleA2},now(),now(),now())`); }
    catch { ercNoCtxRefused = true; }
    check("EnquiryRaiseChase INSERT with NO MCP context refused (fail-closed)", ercNoCtxRefused);

    // (6) Preview enquiry-loop OPEN consequence (was null for PM14). Make PM14 available by
    //     completing its only prereq (PM7) via the privileged EMBEDDED client, then preview.
    const { PrismaClient: AdminPrisma } = await import("@prisma/client");
    const adminPrisma = new AdminPrisma({ datasources: { db: { url: pg.superuserUrl } } });
    try {
      const pm7 = await adminPrisma.milestoneDefinition.findFirst({ where: { code: "PM7" }, select: { id: true } });
      if (pm7) {
        await adminPrisma.milestoneCompletion.create({ data: { transactionId: FIC.saleA1, milestoneDefinitionId: pm7.id, state: "complete", completedAt: new Date() } });
      }
      const pv14 = (await canonicalMilestonePreview(mcp, scopeAgencyA, actorA, { saleId: FIC.saleA1, milestoneCode: "PM14" })) as
        | { found: boolean; confirmable: boolean; blockedReason?: string; consequences?: { enquiryLoop: { opens: boolean; closes: boolean } | null } }
        | null;
      check("PM14 preview is confirmable once PM7 is complete", !!pv14 && pv14.found && pv14.confirmable === true, pv14?.blockedReason ?? "");
      check("PM14 preview reports the enquiry reply-loop OPENING (was enquiryLoop:null before the fix)", !!pv14?.consequences?.enquiryLoop && pv14.consequences.enquiryLoop.opens === true && pv14.consequences.enquiryLoop.closes === false);

      // ── Phase 2 defect 3 — held enquiry chase provenance + chase-in-history + snoozed-vs-chasing ──
      // A HELD (staging-intercepted) enquiry chase is persisted as a status:"queued" OutboundMessage with
      // NO sentAt, and the canonical send records NO EnquiryMovement. Before the fixes: the held row
      // carried sentAt=now so activity read it as "sent"; the per-sale `history` (movements only) showed
      // no chase; and the post-chase leash made status read "snoozed" though snoozedUntil was null. This
      // seeds exactly that persisted shape on saleA2 and reads it back through the real MCP reads.
      const { canonicalEnquiries } = await import("@/lib/mcp/repo/canonical-attention");
      await adminPrisma.outboundMessage.deleteMany({ where: { transactionId: FIC.saleA2, isEnquiryChase: true } });
      await adminPrisma.enquiryTracker.deleteMany({ where: { transactionId: FIC.saleA2 } });
      const t3 = new Date();
      await adminPrisma.enquiryTracker.create({ data: { transactionId: FIC.saleA2, currentlyWith: "seller_solicitor", openedAt: new Date(t3.getTime() - 2 * 3600_000), lastChasedAt: t3, chaseCount: 1 } });
      const omBase = { transactionId: FIC.saleA2, type: "outbound", method: "email", channel: "email", purpose: "chase", isAutomated: true, visibleToClient: false, recipientEmail: "sol@acc.example", contactIds: [], createdByRole: "system", isEnquiryChase: true } as const;
      await adminPrisma.outboundMessage.create({ data: { ...omBase, status: "queued", sentAt: null, recipientName: "ACC Sol (held)", subject: "Enquiry chase (held)", content: "held body" } });
      await adminPrisma.outboundMessage.create({ data: { ...omBase, status: "sent", sentAt: t3, recipientName: "ACC Sol (sent)", subject: "Enquiry chase (sent)", content: "sent body" } });

      type ActItem = { type: string; subject?: string; delivery?: { state: string; verified: boolean } };
      const act3 = (await canonicalActivity(mcp, scopeAgencyA, FIC.saleA2, 50)) as { items: ActItem[] } | null;
      const heldItem = act3?.items.find((i) => i.type === "correspondence" && i.subject === "Enquiry chase (held)");
      const sentItem = act3?.items.find((i) => i.type === "correspondence" && i.subject === "Enquiry chase (sent)");
      check("defect 3 activity: a HELD (intercepted) enquiry chase reads delivery.state 'held' — NEVER 'sent'", !!heldItem && heldItem.delivery?.state === "held", heldItem ? `state=${heldItem.delivery?.state}` : "item not found");
      check("defect 3 activity: an actually-SENT enquiry chase still reads delivery.state 'sent' (ordinary behaviour preserved)", !!sentItem && sentItem.delivery?.state === "sent");

      type EnqOut = { status?: string; restingReason?: string | null; snoozedUntil?: string | null; history?: Array<{ source: string; delivery?: string }> } | null;
      const enq3 = (await canonicalEnquiries(mcp, scopeAgencyA, { saleRef: FIC.saleA2, nowMs: Date.now() })) as EnqOut;
      check("defect 3 enquiry status: resting on the chase leash reads 'chasing' + restingReason 'chased', NOT 'snoozed' (snoozedUntil is null)", enq3?.status === "chasing" && enq3?.restingReason === "chased" && enq3?.snoozedUntil == null, `status=${enq3?.status} restingReason=${enq3?.restingReason} snoozedUntil=${enq3?.snoozedUntil}`);
      const histSends = (enq3?.history ?? []).filter((h) => h.source === "chase_send");
      check("defect 3 enquiry history: the chase SENDS appear in history (persisted as OutboundMessage; previously not retrieved)", histSends.length === 2, `chase_send rows=${histSends.length}`);
      check("defect 3 enquiry history: the held chase is marked delivery 'held' (never sent), the sent one 'sent'", histSends.some((h) => h.delivery === "held") && histSends.some((h) => h.delivery === "sent"));

      // ── Closure item 3 — closing an enquiry tracker PRESERVES existing chase + movement history ──
      // Native Acceptance Rise had no enquiry history before PM20 closed its tracker; this proves the
      // CLOSE operation (the exact canonical updateMany syncEnquiryTracker runs on PM20/VM21) does not
      // drop pre-existing movements OR chase sends, and the per-sale read still returns the full history.
      const trk = await adminPrisma.enquiryTracker.findFirst({ where: { transactionId: FIC.saleA2 }, select: { id: true } });
      await adminPrisma.enquiryMovement.create({ data: { trackerId: trk!.id, note: "Replies received, under review", kind: "replies_received", source: "solicitor_reply", status: "accepted" } });
      await adminPrisma.enquiryMovement.create({ data: { trackerId: trk!.id, note: "Chased the seller's solicitor by phone", kind: "chased", source: "progressor", status: "accepted" } });
      type HistOut = { open?: boolean; history?: Array<{ source: string; kind: string }> } | null;
      const beforeClose = (await canonicalEnquiries(mcp, scopeAgencyA, { saleRef: FIC.saleA2, nowMs: Date.now() })) as HistOut;
      const beforeMovements = (beforeClose?.history ?? []).filter((h) => h.source !== "chase_send").length;
      const beforeChases = (beforeClose?.history ?? []).filter((h) => h.source === "chase_send").length;
      check("item3 pre-close: history has the 2 movements + 2 chase sends", beforeMovements === 2 && beforeChases === 2, `movements=${beforeMovements} chases=${beforeChases}`);
      // Close via the EXACT canonical close operation (updateMany closedAt) — what syncEnquiryTracker does.
      await adminPrisma.enquiryTracker.updateMany({ where: { transactionId: FIC.saleA2, closedAt: null }, data: { closedAt: new Date() } });
      const afterClose = (await canonicalEnquiries(mcp, scopeAgencyA, { saleRef: FIC.saleA2, nowMs: Date.now() })) as HistOut;
      const afterMovements = (afterClose?.history ?? []).filter((h) => h.source !== "chase_send").length;
      const afterChases = (afterClose?.history ?? []).filter((h) => h.source === "chase_send").length;
      check("item3 CLOSE preserves history: same 2 movements + 2 chase sends still returned after the tracker is closed", afterClose?.open === false && afterMovements === 2 && afterChases === 2, `open=${afterClose?.open} movements=${afterMovements} chases=${afterChases}`);

      await adminPrisma.outboundMessage.deleteMany({ where: { transactionId: FIC.saleA2, isEnquiryChase: true } });
      await adminPrisma.enquiryTracker.deleteMany({ where: { transactionId: FIC.saleA2 } });
    } finally {
      await adminPrisma.$disconnect();
    }

    // ───────────────────────────────────────────────────────────────────────
    // Phase 3 Batch 3A — manage_contact (create = class D; edit + reissue = class C)
    // Full lifecycle runs in the harness because the execute bodies are plain Prisma
    // services (no `server-only` imports), unlike checkpoint/milestone.
    // ───────────────────────────────────────────────────────────────────────
    say("\n=== Phase 3 Batch 3A: manage_contact (create D / edit C / reissue C) ===");
    const { registerCanonicalContactTools } = await import("@/lib/mcp/repo/canonical-contact");
    const contactHandlers = new Map<string, Handler>();
    registerCanonicalContactTools(
      { registerTool: (n: string, _c: unknown, h: Handler) => contactHandlers.set(n, h) } as never,
      scopeAgencyA, { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" }, mcp, "https://staging.example",
    );
    const manageContact = contactHandlers.get("manage_contact")!;
    const previewContact = contactHandlers.get("preview_contact_change")!;
    const payloadOf = (r: { content: Array<{ type: string; text: string }> }): Record<string, unknown> => {
      try { return JSON.parse(r.content[r.content.length - 1].text) as Record<string, unknown>; } catch { return {}; }
    };

    // create (D): in-scope PERMITTED — a vendor contact lands + an internal note, no send.
    const createRes = await manageContact({ action: "create", transactionId: FIC.saleA1, role: "vendor", name: "FIC P3 Vendor", phone: "07700900333", email: "fic-p3-vendor@example.com", idempotencyKey: "p3-contact-1" });
    const createdId = String(payloadOf(createRes).contactId ?? "");
    const createdRow = (await admin.query(`SELECT "roleType", "portalToken", "portalEligible" FROM "Contact" WHERE id=$1`, [createdId])).rows[0] as { roleType: string; portalToken: string | null; portalEligible: boolean } | undefined;
    check("manage_contact create: in-scope PERMITTED — contact row created with a portal token (not sent)", !!createdRow && createdRow.roleType === "vendor" && !!createdRow.portalToken && /NOT sent/i.test(txt(createRes)));
    const createdNote = (await admin.query(`SELECT count(*)::int n FROM "OutboundMessage" WHERE "transactionId"=$1 AND content='FIC P3 Vendor added as vendor.' AND type='internal_note'`, [FIC.saleA1])).rows[0].n as number;
    check("manage_contact create: writes an internal activity note (no external send)", createdNote === 1);

    // create (D): idempotent — same key does not create a second row.
    const createDup = await manageContact({ action: "create", transactionId: FIC.saleA1, role: "vendor", name: "FIC P3 Vendor", phone: "07700900333", email: "fic-p3-vendor@example.com", idempotencyKey: "p3-contact-1" });
    const vendorCount = (await admin.query(`SELECT count(*)::int n FROM "Contact" WHERE "propertyTransactionId"=$1 AND email='fic-p3-vendor@example.com'`, [FIC.saleA1])).rows[0].n as number;
    check("manage_contact create: idempotent — same key does not double-create", vendorCount === 1 && /already added/i.test(txt(createDup)));

    // create (D): DEDUPE — a second contact with the same email is REFUSED and the existing one is NOT replaced.
    const createDedupe = await manageContact({ action: "create", transactionId: FIC.saleA1, role: "purchaser", name: "Someone Else", email: "fic-p3-vendor@example.com", idempotencyKey: "p3-contact-dedupe" });
    const dedupeRows = (await admin.query(`SELECT count(*)::int n FROM "Contact" WHERE "propertyTransactionId"=$1 AND email='fic-p3-vendor@example.com'`, [FIC.saleA1])).rows[0].n as number;
    check("manage_contact create: a duplicate email is REFUSED and never replaces the existing principal", dedupeRows === 1 && /already has that email/i.test(txt(createDedupe)));

    // create (D): cross-tenant (B1) REFUSED — no row on B1.
    const createB1 = await manageContact({ action: "create", transactionId: FIC.saleB1, role: "vendor", name: "x", email: "fic-p3-x@example.com", idempotencyKey: "p3-contact-b1" });
    const b1Contacts = (await admin.query(`SELECT count(*)::int n FROM "Contact" WHERE "propertyTransactionId"=$1 AND email='fic-p3-x@example.com'`, [FIC.saleB1])).rows[0].n as number;
    check("manage_contact create: cross-tenant (B1) REFUSED — nothing created", b1Contacts === 0 && /No sale found/i.test(txt(createB1)));

    // edit (C): preview mints an approval; an unapproved ref is REFUSED; approved execute changes the email.
    const editPrev = await previewContact({ action: "edit", contactId: createdId, email: "fic-p3-vendor-new@example.com" });
    const editRef = refOf(editPrev);
    check("preview_contact_change edit: mints a bound approval + discloses the comms redirect", !!editRef && /redirect/i.test(txt(editPrev)));
    const editUnapproved = await manageContact({ action: "edit", contactId: createdId, email: "fic-p3-vendor-new@example.com", approvalRef: editRef! });
    const emailAfterUnapproved = (await admin.query(`SELECT email FROM "Contact" WHERE id=$1`, [createdId])).rows[0].email as string;
    check("manage_contact edit: an UNAPPROVED approval is REFUSED — email unchanged", emailAfterUnapproved === "fic-p3-vendor@example.com" && /Not done/i.test(txt(editUnapproved)));
    await approve(editRef!);
    const editDone = await manageContact({ action: "edit", contactId: createdId, email: "fic-p3-vendor-new@example.com", approvalRef: editRef! });
    const emailAfter = (await admin.query(`SELECT email FROM "Contact" WHERE id=$1`, [createdId])).rows[0].email as string;
    check("manage_contact edit: APPROVED execute updates the email + states the comms redirect", emailAfter === "fic-p3-vendor-new@example.com" && /new address/i.test(txt(editDone)));

    // reissue (C): preview → approve → execute rotates the portal token (old link invalidated).
    const tokenBefore = createdRow?.portalToken ?? "";
    const reissuePrev = await previewContact({ action: "reissue_portal_link", contactId: createdId });
    const reissueRef = refOf(reissuePrev);
    await approve(reissueRef!);
    const reissueDone = await manageContact({ action: "reissue_portal_link", contactId: createdId, approvalRef: reissueRef! });
    const tokenAfter = (await admin.query(`SELECT "portalToken" FROM "Contact" WHERE id=$1`, [createdId])).rows[0].portalToken as string;
    check("manage_contact reissue_portal_link: APPROVED execute rotates the portal token (old link dead)", !!tokenAfter && tokenAfter !== tokenBefore && /no longer works/i.test(txt(reissueDone)));

    // RLS: the broadened Contact UPDATE grant is COLUMN-SCOPED — roleType stays un-granted, so MCP
    // can never reclassify a contact's side even though it can edit its details.
    let roleTypeRefused = false;
    try { await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, (tx) => tx.$executeRaw`UPDATE "Contact" SET "roleType"='purchaser'::"ContactRole" WHERE id=${createdId}`); }
    catch { roleTypeRefused = true; }
    const roleStill = (await admin.query(`SELECT "roleType" FROM "Contact" WHERE id=$1`, [createdId])).rows[0].roleType as string;
    check("RLS: Contact.roleType UPDATE REFUSED on the restricted role (column not granted); side unchanged", roleTypeRefused && roleStill === "vendor");

    // RLS: no-context Contact INSERT refused (fail-closed).
    let contactNoCtx = false;
    try { await mcp.withoutScope((tx) => tx.$executeRaw`INSERT INTO "Contact"(id,"propertyTransactionId",name,"roleType","portalToken","portalEligible","isPrincipal","isBusiness","updatedAt") VALUES ('fic-p3-nc',${FIC.saleA1},'nc','vendor'::"ContactRole",'tok-nc',true,true,false,now())`); }
    catch { contactNoCtx = true; }
    check("RLS: no-context Contact INSERT REFUSED (fail-closed)", contactNoCtx);

    // Batch-3A cleanup.
    await admin.query(`DELETE FROM "OutboundMessage" WHERE "transactionId"=$1 AND (content LIKE 'FIC P3 Vendor%' OR content LIKE 'Portal access link reset for FIC P3%')`, [FIC.saleA1]).catch(() => {});
    await admin.query(`DELETE FROM "Contact" WHERE id=$1`, [createdId]).catch(() => {});
    await admin.query(`DELETE FROM "McpApproval" WHERE action IN ('contact_edit','contact_reissue_link')`).catch(() => {});

    // ───────────────────────────────────────────────────────────────────────
    // Phase 3 Batch 3A — assign_solicitor (class C, restricted-role write).
    // find_solicitor is a privileged directory bridge (app client -> real DB), verified by
    // native acceptance like the chain C1-C3 reads; here we prove the security-critical WRITE:
    // preview mints a bound approval, a bogus ref is refused, an approved execute sets the
    // side's FKs on the restricted role, the firm-needs-a-handler invariant holds, and a
    // cross-tenant write lands nothing.
    // ───────────────────────────────────────────────────────────────────────
    say("\n=== Phase 3 Batch 3A: assign_solicitor (class C, restricted write) ===");
    const { registerCanonicalProfessionalTools } = await import("@/lib/mcp/repo/canonical-professional");
    const profHandlers = new Map<string, Handler>();
    registerCanonicalProfessionalTools(
      { registerTool: (n: string, _c: unknown, h: Handler) => profHandlers.set(n, h) } as never,
      scopeAgencyA, { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" }, mcp, "https://staging.example",
    );
    const previewAssignSol = profHandlers.get("preview_assign_solicitor")!;
    const assignSol = profHandlers.get("assign_solicitor")!;
    // Seed a non-demo directory firm + handler to assign (FK target only; any firm is valid).
    await admin.query(`INSERT INTO "SolicitorFirm"(id,name,"isDemo","createdAt","updatedAt") VALUES ('fic-p3-firm','FIC P3 Law (ACC fixture)',false,now(),now()) ON CONFLICT (id) DO NOTHING`);
    await admin.query(`INSERT INTO "SolicitorContact"(id,"firmId",name,"createdAt","updatedAt") VALUES ('fic-p3-handler','fic-p3-firm','FIC P3 Handler',now(),now()) ON CONFLICT (id) DO NOTHING`);

    // preview mints a bound approval (in scope).
    const solPrev = await previewAssignSol({ saleRef: FIC.saleA1, side: "vendor", firmId: "fic-p3-firm", handlerId: "fic-p3-handler" });
    const solRef = refOf(solPrev);
    check("preview_assign_solicitor: mints a bound approval + states the chase-recipient change", !!solRef && /conveyancing chases/i.test(txt(solPrev)));
    // a firm with no handler is refused BEFORE minting (invariant surfaced early).
    const solNoHandler = await previewAssignSol({ saleRef: FIC.saleA1, side: "vendor", firmId: "fic-p3-firm" });
    check("preview_assign_solicitor: a firm without a named handler is REFUSED (handler-required invariant)", /named case handler/i.test(txt(solNoHandler)));
    // out-of-scope (B1) refused before minting.
    const solB1 = await previewAssignSol({ saleRef: FIC.saleB1, side: "vendor", firmId: "fic-p3-firm", handlerId: "fic-p3-handler" });
    check("preview_assign_solicitor: out-of-scope (B1) REFUSED (no approval minted)", /No sale found/i.test(txt(solB1)));
    // execute refuses a bogus/unapproved ref.
    const solBogus = await assignSol({ saleRef: FIC.saleA1, side: "vendor", firmId: "fic-p3-firm", handlerId: "fic-p3-handler", approvalRef: "bogus-ref" });
    const solAfterBogus = (await admin.query(`SELECT "vendorSolicitorFirmId" f FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0].f as string | null;
    check("assign_solicitor: an unapproved/bogus approvalRef is REFUSED (FK unchanged)", solAfterBogus !== "fic-p3-firm" && /Not done/i.test(txt(solBogus)));
    // approved execute sets the side's FKs on the restricted role.
    await approve(solRef!);
    const solDone = await assignSol({ saleRef: FIC.saleA1, side: "vendor", firmId: "fic-p3-firm", handlerId: "fic-p3-handler", approvalRef: solRef! });
    const solRow = (await admin.query(`SELECT "vendorSolicitorFirmId" f, "vendorSolicitorContactId" c FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0] as { f: string | null; c: string | null };
    check("assign_solicitor: APPROVED execute sets the side's firm + handler on the restricted role", solRow.f === "fic-p3-firm" && solRow.c === "fic-p3-handler" && /go to the assigned handler/i.test(txt(solDone)));
    // the service invariant holds on the restricted role: a firm with no handler throws.
    let solInvariant = "";
    try { await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, async (tx) => { const { saveSolicitorsForScope } = await import("@/lib/services/professional-assign"); await saveSolicitorsForScope(FIC.saleA1, { vendorSolicitorFirmId: "fic-p3-firm", vendorSolicitorContactId: null }, scopeAgencyA, tx); }); }
    catch (e) { solInvariant = (e as Error).message; }
    check("saveSolicitorsForScope: firm-needs-a-handler invariant enforced on the restricted role", /handler|case handler/i.test(solInvariant));
    // cross-tenant raw write lands nothing (write guard).
    await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, (tx) => tx.$executeRaw`UPDATE "PropertyTransaction" SET "vendorSolicitorFirmId"='fic-p3-firm' WHERE id=${FIC.saleB1}`).catch(() => {});
    const solB1Row = (await admin.query(`SELECT "vendorSolicitorFirmId" f FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleB1])).rows[0].f as string | null;
    check("assign_solicitor: cross-tenant (B1) solicitor write lands NOTHING (DB-filtered / guarded)", solB1Row !== "fic-p3-firm");

    // Batch-3A solicitor cleanup.
    await admin.query(`UPDATE "PropertyTransaction" SET "vendorSolicitorFirmId"=NULL,"vendorSolicitorContactId"=NULL WHERE id=$1`, [FIC.saleA1]).catch(() => {});
    await admin.query(`DELETE FROM "OutboundMessage" WHERE "transactionId"=$1 AND content='Solicitor details updated.'`, [FIC.saleA1]).catch(() => {});
    await admin.query(`DELETE FROM "McpApproval" WHERE action='assign_solicitor'`).catch(() => {});
    await admin.query(`DELETE FROM "SolicitorContact" WHERE id='fic-p3-handler'`).catch(() => {});
    await admin.query(`DELETE FROM "SolicitorFirm" WHERE id='fic-p3-firm'`).catch(() => {});

    // ───────────────────────────────────────────────────────────────────────
    // Phase 3 Batch 3A — assign_broker (class C). BrokerFirm is a GLOBAL directory, so the
    // referral-ledger write runs on the app client via consumeApprovalOnTx (not the restricted
    // role). We (1) VERIFY the existing Referral FOR ALL grant exposes NO delete/unintended
    // mutation to the restricted role (founder ask), (2) confirm BrokerFirm was NOT granted to
    // the restricted role, and (3) exercise the real broker write + approval-consume +
    // scopeOwnershipWhere isolation + replay on the embedded DB via the injectable executor.
    // find_broker + the tool wiring are the privileged directory bridge (native-acceptance).
    // ───────────────────────────────────────────────────────────────────────
    say("\n=== Phase 3 Batch 3A: assign_broker (class C) + Referral grant verification ===");
    // (1) Referral FOR ALL grant verification: INSERT permitted in-scope; DELETE + (no) blanket.
    let refInsOk = "";
    try { await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, (tx) => tx.$executeRaw`INSERT INTO "Referral"(id,"transactionId",kind,"firmNameSnapshot",vat,status,"createdAt","updatedAt") VALUES ('fic-p3-ref',${FIC.saleA1},'buyer_broker'::"ReferralKind",'FIC Broker (ACC)','plus'::"FeeVatTreatment",'pending'::"ReferralStatus",now(),now())`); refInsOk = "allowed"; } catch (e) { refInsOk = (e as Error).message; }
    check("Referral: restricted-role INSERT PERMITTED in-scope (FOR ALL grant)", refInsOk === "allowed");
    let refDelRefused = "";
    try { await mcp.withScopeAndActor(scopeAgencyA, FIC.userADirector, (tx) => tx.$executeRaw`DELETE FROM "Referral" WHERE "transactionId"=${FIC.saleA1}`); } catch (e) { refDelRefused = (e as Error).message; }
    const refStill = (await admin.query(`SELECT count(*)::int n FROM "Referral" WHERE id='fic-p3-ref'`)).rows[0].n as number;
    check("Referral: restricted-role DELETE REFUSED (FOR ALL policy grants no DELETE privilege); row intact", /permission denied|denied for/i.test(refDelRefused) && refStill === 1);
    await admin.query(`DELETE FROM "Referral" WHERE id='fic-p3-ref'`).catch(() => {});
    // (2) BrokerFirm is now READABLE by the restricted role (Phase 3 broker read-capability for
    // get_sale_details), but ONLY via the mcp_brokerfirm_read RLS — the SAME shared-catalogue
    // pattern as SolicitorFirm, NOT a blanket global-directory relaxation. Verify a broker firm
    // attached to NO in-scope file is invisible (RLS-scoped: 0 rows, not a permission error) — the
    // security property that matters (no global directory leak).
    await admin.query(`INSERT INTO "BrokerFirm" (id, name, "createdAt", "updatedAt") VALUES ('fic-p3-brokerfirm-unattached', 'Unattached Broker Co', now(), now()) ON CONFLICT (id) DO NOTHING`);
    let brokerFirmLeak = -1; let brokerFirmErr = "";
    try { const r = await mcp.withScope(scopeAgencyA, (tx) => tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "BrokerFirm" WHERE id='fic-p3-brokerfirm-unattached'`); brokerFirmLeak = r.length; } catch (e) { brokerFirmErr = (e as Error).message; }
    check("BrokerFirm: restricted-role SELECT is RLS-scoped — a firm attached to no in-scope file is invisible (0 rows, no leak)", brokerFirmErr === "" && brokerFirmLeak === 0);
    await admin.query(`DELETE FROM "BrokerFirm" WHERE id='fic-p3-brokerfirm-unattached'`).catch(() => {});

    // (3) Real broker write + approval-consume on the embedded DB via the injectable executor.
    const { PrismaClient: EmbeddedPrisma } = await import("@prisma/client");
    const embeddedPrisma = new EmbeddedPrisma({ datasources: { db: { url: pg.superuserUrl } } });
    try {
      await admin.query(`INSERT INTO "BrokerFirm"(id,name,"createdAt","updatedAt") VALUES ('fic-p3-bfirm','FIC P3 Mortgages (ACC fixture)',now(),now()) ON CONFLICT (id) DO NOTHING`);
      await admin.query(`INSERT INTO "BrokerContact"(id,"firmId",name,"createdAt","updatedAt") VALUES ('fic-p3-badviser','fic-p3-bfirm','FIC P3 Adviser',now(),now()) ON CONFLICT (id) DO NOTHING`);
      const { hashPayload, createPersistentApproval } = await import("@/lib/mcp/actions/persistence");
      const { executeBrokerAssignmentWithApproval, saveBrokerReferralForScope } = await import("@/lib/services/professional-assign");
      const { directoryChoice } = await import("@/lib/services/professional-selection");
      const choice = await directoryChoice("broker", "fic-p3-bfirm", "fic-p3-badviser", embeddedPrisma);
      const bData = { brokerFirmId: "fic-p3-bfirm", brokerContactId: "fic-p3-badviser", brokerReferralFee: null, brokerReferralFeeReceived: false };
      const bBinding = { action: "assign_broker", agencyId: FIC.agencyA, saleId: FIC.saleA1, payloadHash: hashPayload({ side: "purchaser", firmId: "fic-p3-bfirm", handlerId: "fic-p3-badviser" }), stateVersion: "by:/" };
      const bAppr = await createPersistentApproval(mcp, FIC.userADirector, bBinding, { kind: "test" });
      // unapproved execute refused.
      let bUnapproved = "";
      try { await executeBrokerAssignmentWithApproval({ choice, ref: bAppr.ref, expected: bBinding, idempotencyKey: `b:${bAppr.ref}`, actorUserId: FIC.userADirector, transactionId: FIC.saleA1, data: bData, side: "purchaser", scope: scopeAgencyA, noteContent: "Broker referral details updated." }, embeddedPrisma); } catch (e) { bUnapproved = (e as Error).message; }
      check("assign_broker: UNAPPROVED approval cannot execute (no broker set)", /independent user confirmation/i.test(bUnapproved) && (await admin.query(`SELECT "brokerFirmId" f FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0].f !== "fic-p3-bfirm");
      await approve(bAppr.ref);
      const bExec = await executeBrokerAssignmentWithApproval({ choice, ref: bAppr.ref, expected: bBinding, idempotencyKey: `b:${bAppr.ref}`, actorUserId: FIC.userADirector, transactionId: FIC.saleA1, data: bData, side: "purchaser", scope: scopeAgencyA, noteContent: "Broker referral details updated." }, embeddedPrisma);
      const bRow = (await admin.query(`SELECT "brokerFirmId" f, "brokerContactId" c, "brokerReferralFee" fee FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0] as { f: string | null; c: string | null; fee: number | null };
      const bLedger = (await admin.query(`SELECT count(*)::int n FROM "Referral" WHERE "transactionId"=$1 AND kind='buyer_broker' AND "brokerFirmId"='fic-p3-bfirm'`, [FIC.saleA1])).rows[0].n as number;
      check("assign_broker: APPROVED execute sets the broker identity + dual-writes the ledger, WITHOUT a fee (attach-only)", "ok" in bExec && bRow.f === "fic-p3-bfirm" && bRow.c === "fic-p3-badviser" && bRow.fee === null && bLedger === 1);
      // replay: a second execute with the same ref is a graceful no-op (single-use).
      const bReplay = await executeBrokerAssignmentWithApproval({ choice, ref: bAppr.ref, expected: bBinding, idempotencyKey: `b:${bAppr.ref}`, actorUserId: FIC.userADirector, transactionId: FIC.saleA1, data: bData, side: "purchaser", scope: scopeAgencyA, noteContent: "Broker referral details updated." }, embeddedPrisma);
      const bLedger2 = (await admin.query(`SELECT count(*)::int n FROM "Referral" WHERE "transactionId"=$1 AND kind='buyer_broker'`, [FIC.saleA1])).rows[0].n as number;
      check("assign_broker: replay of a consumed approval is a graceful no-op (no second ledger row)", "replay" in bReplay && bLedger2 === 1);
      // isolation: the extracted service refuses a cross-scope transactionId (scopeOwnershipWhere).
      let bIso = "";
      try { await saveBrokerReferralForScope(FIC.saleB1, bData, "purchaser", true, scopeAgencyA, embeddedPrisma); } catch (e) { bIso = (e as Error).message; }
      const bB1 = (await admin.query(`SELECT "brokerFirmId" f FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleB1])).rows[0].f as string | null;
      check("saveBrokerReferralForScope: cross-scope (B1) transaction REFUSED by scopeOwnershipWhere; nothing written", /Transaction not found/i.test(bIso) && bB1 !== "fic-p3-bfirm");
      // cleanup
      await admin.query(`UPDATE "PropertyTransaction" SET "brokerFirmId"=NULL,"brokerContactId"=NULL,"brokerReferralFee"=NULL WHERE id=$1`, [FIC.saleA1]).catch(() => {});
      await admin.query(`DELETE FROM "Referral" WHERE "transactionId"=$1 AND "brokerFirmId"='fic-p3-bfirm'`, [FIC.saleA1]).catch(() => {});
      await admin.query(`DELETE FROM "OutboundMessage" WHERE "transactionId"=$1 AND content='Broker referral details updated.'`, [FIC.saleA1]).catch(() => {});
      await admin.query(`DELETE FROM "McpApproval" WHERE action='assign_broker'`).catch(() => {});
      await admin.query(`DELETE FROM "BrokerContact" WHERE id='fic-p3-badviser'`).catch(() => {});
      await admin.query(`DELETE FROM "BrokerFirm" WHERE id='fic-p3-bfirm'`).catch(() => {});
    } finally {
      await embeddedPrisma.$disconnect();
    }

    // ───────────────────────────────────────────────────────────────────────
    // Phase 3 Batch 3B — invitations (portal + chain), all class C.
    //   • The DELIVERY-vs-STATE-CHANGE split (founder's particular attention): under interception
    //     (the harness is non-prod → deliveryLive:false) the invitation BOOKKEEPING + credential
    //     STATE CHANGES must still persist (read-back), while external email is HELD.
    //   • Share-link mint/revoke are state changes (no email) — fully executed under interception.
    //   • The send + ChainLink writes run on the app client (restricted role isn't granted
    //     OutboundMessage-with-send / ChainLink), exercised here via the injectable executors
    //     (executePortalInviteWithApproval / executeChainInviteWithApproval) on the embedded DB,
    //     exactly like the Batch-3A broker executor. The preview paths run on the restricted role.
    // ───────────────────────────────────────────────────────────────────────
    say("\n=== Phase 3 Batch 3B: invite_to_portal + invite_chain_neighbour (class C) ===");
    const { PrismaClient: EmbeddedPrisma3B } = await import("@prisma/client");
    const ep = new EmbeddedPrisma3B({ datasources: { db: { url: pg.superuserUrl } } });
    try {
      const { createPersistentApproval, hashPayload } = await import("@/lib/mcp/actions/persistence");
      const { executePortalInviteWithApproval, executeChainInviteWithApproval } = await import("@/lib/services/mcp-invite");
      const { requireActorStubManage } = await import("@/lib/services/chain-intel");
      const { mcpChainActor } = await import("@/lib/mcp/repo/canonical-chain-intel");

      // ── Portal invite ──
      await ep.contact.create({ data: { id: "fic-p3b-pc", propertyTransactionId: FIC.saleA1, name: "Portal Client", roleType: "purchaser", email: "fic-p3b-pc@example.com", portalToken: "fic-p3b-token", portalEligible: true, isPrincipal: true } }).catch(() => {});
      await ep.contact.create({ data: { id: "fic-p3b-b1c", propertyTransactionId: FIC.saleB1, name: "B1 Client", roleType: "purchaser", email: "fic-p3b-b1@example.com", portalToken: "fic-p3b-b1token", portalEligible: true, isPrincipal: true } }).catch(() => {});

      const { registerCanonicalInviteTools } = await import("@/lib/mcp/repo/canonical-invite");
      const inviteHandlers = new Map<string, Handler>();
      registerCanonicalInviteTools({ registerTool: (n: string, _c: unknown, h: Handler) => inviteHandlers.set(n, h) } as never, scopeAgencyA, { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" }, mcp, "https://staging.example");
      const previewPortal = inviteHandlers.get("preview_invite_to_portal")!;

      const ppPrev = await previewPortal({ saleRef: FIC.saleA1, contactRef: "fic-p3b-pc", action: "invite" });
      const ppRef = refOf(ppPrev);
      check("preview_invite_to_portal: mints a bound approval + discloses recipient + held-on-staging", !!ppRef && /HELD/i.test(txt(ppPrev)));
      const ppB1 = await previewPortal({ saleRef: FIC.saleB1, contactRef: "fic-p3b-b1c", action: "invite" });
      check("preview_invite_to_portal: out-of-scope (B1) REFUSED (no approval)", /No such client/i.test(txt(ppB1)));

      const { preparePortalInvite } = await import("@/lib/services/mcp-invite");
      const inviteOrigin = process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";
      const choice = { action: "invite" as const, saleId: FIC.saleA1, contactId: "fic-p3b-pc" };
      const proposed = await preparePortalInvite(choice, scopeAgencyA, inviteOrigin, false, ep);
      check("Portal preview covers the exact email and redacts the link", !!proposed && !JSON.stringify(proposed.display).includes("fic-p3b-token"));
      const ppBinding = { action: "invite_to_portal", agencyId: FIC.agencyA, saleId: FIC.saleA1, payloadHash: hashPayload({ contactId: "fic-p3b-pc", action: "invite" }), stateVersion: proposed!.stateVersion };
      const ppParams = { ref: ppRef!, expected: ppBinding, idempotencyKey: `ip:${ppRef}`, actorUserId: FIC.userADirector, actorRole: "director", token: "fic-p3b-token", ...choice, scope: scopeAgencyA, origin: inviteOrigin, deliveryLive: false };
      let ppUnapproved = false;
      try { await executePortalInviteWithApproval(ppParams, ep); } catch { ppUnapproved = true; }
      const ppMsgBefore = (await admin.query(`SELECT count(*)::int n FROM "OutboundMessage" WHERE "transactionId"=$1 AND subject='Portal invite'`, [FIC.saleA1])).rows[0].n as number;
      check("invite_to_portal: UNAPPROVED approval cannot execute (no invite recorded)", ppUnapproved && ppMsgBefore === 0);
      await approve(ppRef!);
      const ppExec = await executePortalInviteWithApproval(ppParams, ep);
      const ppMsg = (await admin.query(`SELECT status, "sentAt" FROM "OutboundMessage" WHERE "transactionId"=$1 AND subject='Portal invite'`, [FIC.saleA1])).rows as Array<{ status: string; sentAt: Date | null }>;
      check("invite_to_portal: APPROVED execute RECORDS the invite (bookkeeping persists) under interception", "ok" in ppExec && (ppExec as { held: boolean }).held === true && ppMsg.length === 1);
      // Read-back honesty (founder clarification): a HELD invite must NOT misrepresent delivery.
      // Stored as 'queued' with NO sentAt, so the canonical delivery reader reports it HELD, never 'sent'.
      check("invite_to_portal: HELD invite stored as 'queued' + no sentAt (never 'sent' under interception)", ppMsg.length === 1 && ppMsg[0].status === "queued" && ppMsg[0].sentAt === null);
      const ppAct = (await readerA.getActivity(FIC.saleA1, 50)) as { items: Array<{ subject?: string; delivery?: { state: string; verified: boolean } }> } | null;
      const ppInviteItem = ppAct?.items.find((i) => i.subject === "Portal invite");
      check("invite_to_portal: get_sale_activity reports the HELD invite delivery.state='held' (NOT sent/accepted/delivered)", !!ppInviteItem && ppInviteItem.delivery?.state === "held" && ppInviteItem.delivery?.verified === false, ppInviteItem ? `state=${ppInviteItem.delivery?.state}` : "item not found");
      const ppReplay = await executePortalInviteWithApproval(ppParams, ep);
      const ppMsg2 = (await admin.query(`SELECT count(*)::int n FROM "OutboundMessage" WHERE "transactionId"=$1 AND subject='Portal invite'`, [FIC.saleA1])).rows[0].n as number;
      check("invite_to_portal: replay of a consumed approval is a no-op (no second invite record)", "replay" in ppReplay && ppMsg2 === 1);
      // Independent re-gate: a contact on an OUT-OF-SCOPE sale (B1) is refused even with a bound-looking call.
      const ppCross = await executePortalInviteWithApproval({ ref: "irrelevant", expected: { ...ppBinding, saleId: FIC.saleB1, payloadHash: hashPayload({ contactId: "fic-p3b-b1c", action: "invite" }) }, contactId: "fic-p3b-b1c", action: "invite", idempotencyKey: "x", actorUserId: FIC.userADirector, actorRole: "director", token: "fic-p3b-b1token", saleId: FIC.saleB1, scope: scopeAgencyA, origin: "https://portal.example", deliveryLive: false }, ep);
      check("executePortalInviteWithApproval: a contact on an out-of-scope sale (B1) is REFUSED before any write (independent re-gate)", "error" in ppCross);

      // ── Chain invite + share ──
      await ep.chainLink.create({ data: { id: "fic-p3b-stub-a", chainId: FIC.chainC1, position: 3, createdByUserId: FIC.userADirector, stubAgentEmail: "neighbour@fic.example", stubAgentName: "Nia Neighbour", stubPropertyAddress: "9 Chain Road, Alderford", inviteStatus: "NOT_SENT" } }).catch(() => {});
      await ep.chainLink.create({ data: { id: "fic-p3b-stub-b", chainId: FIC.chainC1, position: 4, createdByUserId: FIC.userBDirector, stubAgentEmail: "other@fic.example", stubPropertyAddress: "11 Chain Road", inviteStatus: "NOT_SENT" } }).catch(() => {});
      const chActor = await mcpChainActor(mcp, scopeAgencyA, FIC.userADirector);

      // requireActorStubManage (the independent, actor-built canManageStub gate).
      let ownStub = false; try { await requireActorStubManage(chActor!, "fic-p3b-stub-a", ep); ownStub = true; } catch { /* */ }
      check("requireActorStubManage: own-agency unclaimed stub PERMITTED", ownStub);
      let claimedRef = ""; try { await requireActorStubManage(chActor!, "fic-link-a1", ep); } catch (e) { claimedRef = (e as Error).message; }
      check("requireActorStubManage: a CLAIMED node is REFUSED (placeholders only)", /claimed sale/i.test(claimedRef));
      let crossRef = ""; try { await requireActorStubManage(chActor!, "fic-p3b-stub-b", ep); } catch (e) { crossRef = (e as Error).message; }
      check("requireActorStubManage: a stub owned by ANOTHER agency is REFUSED (independent re-gate)", /permission/i.test(crossRef));

      // email_invite: unapproved refused, approved execute mints the credential + moves to SENT, held, replay no-op.
      const { agentInviteState } = await import("@/lib/mcp/actions/chain-agent-mail");
      const ciBinding = { action: "invite_chain_neighbour", agencyId: FIC.agencyA, saleId: FIC.saleA1, payloadHash: hashPayload({ nodeRef: "fic-p3b-stub-a", action: "email_invite" }), stateVersion: agentInviteState(await requireActorStubManage(chActor!, "fic-p3b-stub-a", ep)) };
      const ciAppr = await createPersistentApproval(mcp, FIC.userADirector, ciBinding, { kind: "test" });
      const ciParams = { ref: ciAppr.ref, expected: ciBinding, idempotencyKey: `ci:${ciAppr.ref}`, actorUserId: FIC.userADirector, actor: chActor!, nodeRef: "fic-p3b-stub-a", action: "email_invite" as const, inviteToken: "fic-p3b-itok", deliveryLive: false, shareBaseUrl: "https://portal.example" };
      let ciUn = false; try { await executeChainInviteWithApproval(ciParams, ep); } catch { ciUn = true; }
      const ciBefore = (await admin.query(`SELECT "inviteStatus" s, "inviteToken" t FROM "ChainLink" WHERE id='fic-p3b-stub-a'`)).rows[0] as { s: string; t: string | null };
      check("invite_chain_neighbour email_invite: UNAPPROVED cannot execute (link still NOT_SENT, no token)", ciUn && ciBefore.s === "NOT_SENT" && !ciBefore.t);
      await approve(ciAppr.ref);
      const ciExec = await executeChainInviteWithApproval(ciParams, ep);
      const ciAfter = (await admin.query(`SELECT "inviteStatus" s, "inviteToken" t, "inviteResendCount" c FROM "ChainLink" WHERE id='fic-p3b-stub-a'`)).rows[0] as { s: string; t: string | null; c: number };
      check("invite_chain_neighbour email_invite: APPROVED execute mints the credential + moves to SENT (state persists; delivery HELD)", "ok" in ciExec && (ciExec as { held: boolean }).held === true && ciAfter.s === "SENT" && ciAfter.t === "fic-p3b-itok" && ciAfter.c === 1);
      const ciReplay = await executeChainInviteWithApproval(ciParams, ep);
      const ciReplayRow = (await admin.query(`SELECT "inviteResendCount" c FROM "ChainLink" WHERE id='fic-p3b-stub-a'`)).rows[0] as { c: number };
      check("invite_chain_neighbour email_invite: replay is a no-op (resend count unchanged)", "replay" in ciReplay && ciReplayRow.c === 1);

      // share_link: mint a claimable token (NO email), fully executed under interception.
      const shBinding = { action: "invite_chain_neighbour", agencyId: FIC.agencyA, saleId: FIC.saleA1, payloadHash: hashPayload({ nodeRef: "fic-p3b-stub-a", action: "share_link" }), stateVersion: "share:none" };
      const shAppr = await createPersistentApproval(mcp, FIC.userADirector, shBinding, { kind: "test" });
      await approve(shAppr.ref);
      const shExec = await executeChainInviteWithApproval({ ref: shAppr.ref, expected: shBinding, idempotencyKey: `sh:${shAppr.ref}`, actorUserId: FIC.userADirector, actor: chActor!, nodeRef: "fic-p3b-stub-a", action: "share_link", inviteToken: null, deliveryLive: false, shareBaseUrl: "https://portal.example" }, ep);
      const shTok = (await admin.query(`SELECT "shareToken" t FROM "ChainLink" WHERE id='fic-p3b-stub-a'`)).rows[0].t as string | null;
      check("invite_chain_neighbour share_link: mints a shareToken (state change, no email) + returns the claim URL under interception", "ok" in shExec && !!shTok && typeof (shExec as { shareUrl: string | null }).shareUrl === "string" && ((shExec as { shareUrl: string }).shareUrl).includes(shTok!));

      // revoke_share: clear the token, fully executed under interception.
      const rvBinding = { action: "invite_chain_neighbour", agencyId: FIC.agencyA, saleId: FIC.saleA1, payloadHash: hashPayload({ nodeRef: "fic-p3b-stub-a", action: "revoke_share" }), stateVersion: `share:${shTok}` };
      const rvAppr = await createPersistentApproval(mcp, FIC.userADirector, rvBinding, { kind: "test" });
      await approve(rvAppr.ref);
      const rvExec = await executeChainInviteWithApproval({ ref: rvAppr.ref, expected: rvBinding, idempotencyKey: `rv:${rvAppr.ref}`, actorUserId: FIC.userADirector, actor: chActor!, nodeRef: "fic-p3b-stub-a", action: "revoke_share", inviteToken: null, deliveryLive: false, shareBaseUrl: "https://portal.example" }, ep);
      const rvTok = (await admin.query(`SELECT "shareToken" t FROM "ChainLink" WHERE id='fic-p3b-stub-a'`)).rows[0].t as string | null;
      check("invite_chain_neighbour revoke_share: clears the shareToken (fully executed under interception)", "ok" in rvExec && rvTok === null);

      // Batch-3B cleanup.
      await admin.query(`DELETE FROM "OutboundMessage" WHERE "transactionId"=$1 AND subject='Portal invite'`, [FIC.saleA1]).catch(() => {});
      await admin.query(`DELETE FROM "ChainLink" WHERE id IN ('fic-p3b-stub-a','fic-p3b-stub-b')`).catch(() => {});
      await admin.query(`DELETE FROM "Contact" WHERE id IN ('fic-p3b-pc','fic-p3b-b1c')`).catch(() => {});
      await admin.query(`DELETE FROM "McpApproval" WHERE action IN ('invite_to_portal','invite_chain_neighbour')`).catch(() => {});
    } finally {
      await ep.$disconnect();
    }

    // ───────────────────────────────────────────────────────────────────────
    // Phase 3 Batch 3C — chain STRUCTURE management (edit_stub / move / remove).
    //   • Dynamic class split proven from live chain state: shared (a foreign claimed node) → class C;
    //     wholly-own/unclaimed → class D. move is class D + LOCKED on a shared chain.
    //   • Class C runs atomically through the injectable executor on the embedded DB (approval consume
    //     + the structure write co-commit). Class D is approval-free. The preview/execute TOOL
    //     HANDLERS use the module client (native-acceptance, like the chain C1-C3 writes); here we
    //     prove the gates, the D/C determination and the executor end-to-end.
    //   • Private chain intel is untouched (these ops only move/remove/edit placeholders).
    // ───────────────────────────────────────────────────────────────────────
    say("\n=== Phase 3 Batch 3C: manage_chain_structure (edit_stub D/C, move D+locked, remove C) ===");
    const { PrismaClient: EP3C } = await import("@prisma/client");
    const ep3c = new EP3C({ datasources: { db: { url: pg.superuserUrl } } });
    try {
      const { executeChainStructureChange } = await import("@/lib/services/mcp-invite");
      const { chainHasForeignClaimedNode, canActorManageChain } = await import("@/lib/services/chain-intel");
      const { mcpChainActor } = await import("@/lib/mcp/repo/canonical-chain-intel");
      const { createPersistentApproval, hashPayload } = await import("@/lib/mcp/actions/persistence");
      const act3c = (await mcpChainActor(mcp, scopeAgencyA, FIC.userADirector))!;

      // Seed: a stub owned by A in the SHARED chain C1 (A1 claimed by A, B1 claimed by B); and an
      // all-A, wholly-unclaimed MOVE chain with two A-owned stubs.
      await ep3c.chainLink.create({ data: { id: "fic-p3c-c1stub", chainId: FIC.chainC1, position: 3, createdByUserId: FIC.userADirector, stubPropertyAddress: "1 Shared Row", stubAgencyName: "Alderney", inviteStatus: "NOT_SENT" } }).catch(() => {});
      await ep3c.propertyChain.create({ data: { id: "fic-p3c-mvchain", agencyId: FIC.agencyA, createdByUserId: FIC.userADirector, status: "ACTIVE" } }).catch(() => {});
      await ep3c.chainLink.create({ data: { id: "fic-p3c-mv1", chainId: "fic-p3c-mvchain", position: 0, createdByUserId: FIC.userADirector, stubPropertyAddress: "Top Stub", stubAgencyName: "Alderney", inviteStatus: "NOT_SENT" } }).catch(() => {});
      await ep3c.chainLink.create({ data: { id: "fic-p3c-mv2", chainId: "fic-p3c-mvchain", position: 1, createdByUserId: FIC.userADirector, stubPropertyAddress: "Bottom Stub", stubAgencyName: "Alderney", inviteStatus: "NOT_SENT" } }).catch(() => {});

      // D/C determination (the server-side authority for whether approval is required).
      check("3C chainHasForeignClaimedNode: TRUE when another agency has a claimed sale in the chain (C1 → class C)", (await chainHasForeignClaimedNode(act3c, FIC.chainC1, ep3c)) === true);
      check("3C chainHasForeignClaimedNode: FALSE for a wholly-own, unclaimed chain (→ class D)", (await chainHasForeignClaimedNode(act3c, "fic-p3c-mvchain", ep3c)) === false);
      check("3C canActorManageChain: TRUE for the actor's own chain (agency A owns A1 in C1)", (await canActorManageChain(act3c, FIC.chainC1, ep3c)) === true);

      // edit_stub — class D (unshared chain): approval-free update lands.
      const edRes = await executeChainStructureChange({ actor: act3c, nodeRef: "fic-p3c-mv1", action: "edit_stub", stub: { stubAgentName: "Edited Agent" } }, ep3c);
      const edName = (await admin.query(`SELECT "stubAgentName" n FROM "ChainLink" WHERE id='fic-p3c-mv1'`)).rows[0].n as string | null;
      check("3C manage_chain_structure edit_stub (class D, unshared): approval-free update lands", "ok" in edRes && edName === "Edited Agent");

      // move — class D (all-own unclaimed): reorders.
      const mvRes = await executeChainStructureChange({ actor: act3c, nodeRef: "fic-p3c-mv1", action: "move", direction: "down" }, ep3c);
      const mvPos = (await admin.query(`SELECT position FROM "ChainLink" WHERE id='fic-p3c-mv1'`)).rows[0].position as number;
      check("3C manage_chain_structure move (class D): reorders within an all-own unclaimed chain", "ok" in mvRes && mvPos === 1);

      // move — LOCKED on a shared/claimed chain (canonical lock, never touches shared structure).
      const mvLock = await executeChainStructureChange({ actor: act3c, nodeRef: "fic-p3c-c1stub", action: "move", direction: "up" }, ep3c);
      check("3C manage_chain_structure move: LOCKED on a shared/claimed chain (refused, not applied)", "locked" in mvLock);

      // remove — class C (shared chain): unapproved refused; approved execute removes atomically; replay no-op.
      const rmBinding = { action: "manage_chain_structure", agencyId: FIC.agencyA, saleId: FIC.saleA1, payloadHash: hashPayload({ action: "remove", nodeRef: "fic-p3c-c1stub", stub: null, direction: null }), stateVersion: "shared:stub:NOT_SENT" };
      const rmAppr = await createPersistentApproval(mcp, FIC.userADirector, rmBinding, { kind: "test" });
      const rmParams = { actor: act3c, nodeRef: "fic-p3c-c1stub", action: "remove" as const, approval: { ref: rmAppr.ref, expected: rmBinding, idempotencyKey: `cs:${rmAppr.ref}` } };
      let rmUn = false; try { await executeChainStructureChange(rmParams, ep3c); } catch { rmUn = true; }
      const rmBefore = (await admin.query(`SELECT count(*)::int n FROM "ChainLink" WHERE id='fic-p3c-c1stub'`)).rows[0].n as number;
      check("3C manage_chain_structure remove (class C): UNAPPROVED cannot execute (node still present)", rmUn && rmBefore === 1);
      await approve(rmAppr.ref);
      const rmRes = await executeChainStructureChange(rmParams, ep3c);
      const rmAfter = (await admin.query(`SELECT count(*)::int n FROM "ChainLink" WHERE id='fic-p3c-c1stub'`)).rows[0].n as number;
      check("3C manage_chain_structure remove (class C): APPROVED execute removes the node atomically", "ok" in rmRes && rmAfter === 0);
      const rmReplay = await executeChainStructureChange(rmParams, ep3c);
      check("3C manage_chain_structure remove (class C): replay of a consumed approval is a no-op", "replay" in rmReplay);

      // Batch-3C cleanup.
      await admin.query(`DELETE FROM "ChainLink" WHERE id IN ('fic-p3c-c1stub','fic-p3c-mv1','fic-p3c-mv2')`).catch(() => {});
      await admin.query(`DELETE FROM "PropertyChain" WHERE id='fic-p3c-mvchain'`).catch(() => {});
      await admin.query(`DELETE FROM "McpApproval" WHERE action='manage_chain_structure'`).catch(() => {});
    } finally {
      await ep3c.$disconnect();
    }

    // ───────────────────────────────────────────────────────────────────────
    // Phase 3 Batch 3C (follow-up) — chain GROWTH + self-link/merge + standalone create.
    //   • create     → class D (new chain around the actor's OWN sale)
    //   • add_node / add_branch / insert → class D on a wholly-own/unclaimed chain; class C on a
    //     chain holding another party's claimed sale
    //   • self_link  → ALWAYS class C (joins/merges into an existing chain; merge disclosed)
    // The gate (canActorManageChain) is re-applied in-tx; class C co-commits approval + write; a
    // replay never re-applies. Private chain intel is untouched. Proven on the embedded DB via the
    // injectable executeChainGrowth (handler end-to-end stays native-acceptance, like the C1-C3 reads).
    // ───────────────────────────────────────────────────────────────────────
    say("\n=== Phase 3 Batch 3C (follow-up): grow_chain (create D / add_* D-or-C / self_link C + merge) ===");
    const { PrismaClient: EP3CG } = await import("@prisma/client");
    const ep3cg = new EP3CG({ datasources: { db: { url: pg.superuserUrl } } });
    try {
      const { executeChainGrowth, chainGrowthVersion } = await import("@/lib/services/mcp-invite");
      const { chainHasForeignClaimedNode, canActorManageChain } = await import("@/lib/services/chain-intel");
      const { mcpChainActor } = await import("@/lib/mcp/repo/canonical-chain-intel");
      const { createPersistentApproval, hashPayload } = await import("@/lib/mcp/actions/persistence");
      const actg = (await mcpChainActor(mcp, scopeAgencyA, FIC.userADirector))!;
      const linkCount = async (chainId: string): Promise<number> => (await admin.query(`SELECT count(*)::int n FROM "ChainLink" WHERE "chainId"=$1`, [chainId])).rows[0].n as number;
      const growBind = async (action: string, saleId: string, nodeRef: string | null, direction: string | null, chainId: string) => ({ action: "grow_chain", agencyId: FIC.agencyA, saleId, payloadHash: hashPayload({ action, saleRef: saleId, nodeRef, direction, stub: null }), stateVersion: await chainGrowthVersion(ep3cg, actg, action, saleId, chainId) });

      // Seed throwaway agency-A sales (no chain) + a B-only stub chain for the gate test.
      await ep3cg.propertyTransaction.create({ data: { id: "fic-p3cg-s1", propertyAddress: "1 Growth Way, Alderford", agencyId: FIC.agencyA, status: "active", isDemo: false } }).catch(() => {});
      await ep3cg.propertyTransaction.create({ data: { id: "fic-p3cg-s2", propertyAddress: "2 Growth Way, Alderford", agencyId: FIC.agencyA, status: "active", isDemo: false } }).catch(() => {});
      await ep3cg.propertyTransaction.create({ data: { id: "fic-p3cg-s3", propertyAddress: "3 Growth Way, Alderford", agencyId: FIC.agencyA, status: "active", isDemo: false } }).catch(() => {});
      await ep3cg.propertyChain.create({ data: { id: "fic-p3cg-bchain", agencyId: FIC.agencyB, createdByUserId: FIC.userBDirector, status: "ACTIVE" } }).catch(() => {});
      await ep3cg.chainLink.create({ data: { id: "fic-p3cg-bstub", chainId: "fic-p3cg-bchain", position: 0, createdByUserId: FIC.userBDirector, stubPropertyAddress: "B only", stubAgencyName: "Brightwater", inviteStatus: "NOT_SENT" } }).catch(() => {});

      // CREATE (class D): a new chain around the actor's own sale, no approval.
      check("3C-grow create: class D (growthIsClassC false, nothing shared yet)", (await chainHasForeignClaimedNode(actg, FIC.chainCX, ep3cg)) === false);
      const crRes = await executeChainGrowth({ actor: actg, op: { kind: "create", saleId: "fic-p3cg-s1" } }, ep3cg);
      const s1Chain = (await admin.query(`SELECT cl."chainId" c FROM "PropertyTransaction" t JOIN "ChainLink" cl ON cl.id=t."chainLinkId" WHERE t.id='fic-p3cg-s1'`)).rows[0]?.c as string | undefined;
      check("3C-grow create (class D): creates a new chain and claims the sale into it", "ok" in crRes && !!s1Chain && (await linkCount(s1Chain!)) === 1);
      const originLink = (await admin.query(`SELECT id FROM "ChainLink" WHERE "transactionId"='fic-p3cg-s1'`)).rows[0]?.id as string;

      // ADD_NODE (class D) on the wholly-own new chain: a spine placeholder.
      const addRes = await executeChainGrowth({ actor: actg, op: { kind: "add_node", chainId: s1Chain!, direction: "above", stub: { stubPropertyAddress: "Top placeholder", stubAgencyName: "Alderney" } } }, ep3cg);
      check("3C-grow add_node (class D): adds a spine placeholder (chain now 2 links)", "ok" in addRes && (await linkCount(s1Chain!)) === 2);

      // ADD_BRANCH (class D): fork an onward purchase off the origin node.
      const brRes = await executeChainGrowth({ actor: actg, op: { kind: "add_branch", chainId: s1Chain!, forkFromLinkId: originLink, stub: { stubPropertyAddress: "Onward branch", stubAgencyName: "Alderney" } } }, ep3cg);
      check("3C-grow add_branch (class D): forks an onward-purchase branch (chain now 3 links)", "ok" in brRes && (await linkCount(s1Chain!)) === 3);

      // INSERT (class D): slot a placeholder below the origin node.
      const insRes = await executeChainGrowth({ actor: actg, op: { kind: "insert", chainId: s1Chain!, anchorLinkId: originLink, placement: "below", stub: { stubPropertyAddress: "Middle", stubAgencyName: "Alderney" } } }, ep3cg);
      check("3C-grow insert (class D): inserts a placeholder beside the anchor (chain now 4 links)", "ok" in insRes && (await linkCount(s1Chain!)) === 4);

      // GATE: an add to a chain the actor can't manage is REFUSED (B-only chain).
      check("3C-grow gate: canActorManageChain FALSE for a chain the actor doesn't participate in", (await canActorManageChain(actg, "fic-p3cg-bchain", ep3cg)) === false);
      const gateRes = await executeChainGrowth({ actor: actg, op: { kind: "add_node", chainId: "fic-p3cg-bchain", direction: "above", stub: { stubPropertyAddress: "x", stubAgencyName: "y" } } }, ep3cg);
      check("3C-grow gate: add to an unmanageable chain is REFUSED (no write)", "error" in gateRes && /permission/i.test(gateRes.error) && (await linkCount("fic-p3cg-bchain")) === 1);

      // SELF_LINK (class C): join the actor's own sale s2 into s1's chain, beside the origin. Approval required.
      const slBind = await growBind("self_link", "fic-p3cg-s2", originLink, "down", s1Chain!);
      const slAppr = await createPersistentApproval(mcp, FIC.userADirector, slBind, { kind: "test" });
      const slParams = { actor: actg, op: { kind: "self_link" as const, chainId: s1Chain!, saleId: "fic-p3cg-s2", anchorLinkId: originLink, placement: "down" as const }, approval: { ref: slAppr.ref, expected: slBind, idempotencyKey: `gc:${slAppr.ref}` } };
      const slUn = await executeChainGrowth(slParams, ep3cg);
      const s2Chained = (await admin.query(`SELECT "chainLinkId" c FROM "PropertyTransaction" WHERE id='fic-p3cg-s2'`)).rows[0]?.c as string | null;
      check("3C-grow self_link (class C): UNAPPROVED cannot execute (sale not linked)", "error" in slUn && !s2Chained);
      await approve(slAppr.ref);
      const slRes = await executeChainGrowth(slParams, ep3cg);
      const s2After = (await admin.query(`SELECT cl."chainId" c FROM "PropertyTransaction" t JOIN "ChainLink" cl ON cl.id=t."chainLinkId" WHERE t.id='fic-p3cg-s2'`)).rows[0]?.c as string | undefined;
      check("3C-grow self_link (class C): APPROVED execute links the sale into the chain (atomic)", "ok" in slRes && s2After === s1Chain);
      const slReplay = await executeChainGrowth(slParams, ep3cg);
      check("3C-grow self_link (class C): replay of a consumed approval is a no-op", "replay" in slReplay);

      // SELF_LINK MERGE (class C): s3 already heads its own chain → self_link folds its chain in.
      await executeChainGrowth({ actor: actg, op: { kind: "create", saleId: "fic-p3cg-s3" } }, ep3cg);
      const s3Chain = (await admin.query(`SELECT cl."chainId" c FROM "PropertyTransaction" t JOIN "ChainLink" cl ON cl.id=t."chainLinkId" WHERE t.id='fic-p3cg-s3'`)).rows[0]?.c as string;
      // §4e — POPULATE private chain intelligence on the incoming claimed link, so we can prove the
      // merge preserves it (the merge re-points chainId, never recreates the link, so intel that
      // hangs off the ChainLink id must survive). Capture the link id + write intel BEFORE the merge.
      const s3LinkId = (await admin.query(`SELECT t."chainLinkId" id FROM "PropertyTransaction" t WHERE t.id='fic-p3cg-s3'`)).rows[0]?.id as string;
      await admin.query(`UPDATE "ChainLink" SET "chainNotes"=$2 WHERE id=$1`, [s3LinkId, "ACC-MERGE-INTEL: keep this note"]);
      const mgBind = await growBind("self_link", "fic-p3cg-s3", originLink, "down", s1Chain!);
      const mgAppr = await createPersistentApproval(mcp, FIC.userADirector, mgBind, { kind: "test" });
      await approve(mgAppr.ref);
      const mgRes = await executeChainGrowth({ actor: actg, op: { kind: "self_link", chainId: s1Chain!, saleId: "fic-p3cg-s3", anchorLinkId: originLink, placement: "down" }, approval: { ref: mgAppr.ref, expected: mgBind, idempotencyKey: `gc:${mgAppr.ref}` } }, ep3cg);
      const s3Gone = (await admin.query(`SELECT count(*)::int n FROM "PropertyChain" WHERE id=$1`, [s3Chain])).rows[0].n as number;
      const s3Moved = (await admin.query(`SELECT cl."chainId" c FROM "PropertyTransaction" t JOIN "ChainLink" cl ON cl.id=t."chainLinkId" WHERE t.id='fic-p3cg-s3'`)).rows[0]?.c as string | undefined;
      check("3C-grow self_link MERGE (class C): the incoming chain is folded in and its row deleted", "ok" in mgRes && s3Gone === 0 && s3Moved === s1Chain);
      // §4e — intel preservation: the SAME link id survived into the target chain carrying its intel.
      const s3IntelAfter = (await admin.query(`SELECT id, "chainId" c, "chainNotes" n FROM "ChainLink" WHERE id=$1`, [s3LinkId])).rows[0] as { id: string; c: string; n: string | null } | undefined;
      check("3C-grow self_link MERGE: private chain intelligence is PRESERVED (same link id, chainNotes intact, moved into the target chain)", !!s3IntelAfter && s3IntelAfter.c === s1Chain && s3IntelAfter.n === "ACC-MERGE-INTEL: keep this note");
      // (previewSelfLinkMerge's rolled-back dry-run runs on the global app client, so it's exercised in
      // native acceptance, not this embedded harness; the intel-preservation guarantee is proven above.)

      // SHARED-CHAIN ADD (class C): add_node to chainC1 (holds agency B's claimed sale) needs approval.
      check("3C-grow shared add: class C on a chain with a foreign claimed node (chainC1)", (await chainHasForeignClaimedNode(actg, FIC.chainC1, ep3cg)) === true);
      const c1Before = await linkCount(FIC.chainC1);
      const shBind = await growBind("add_node", FIC.saleA1, null, "above", FIC.chainC1);
      const shAppr = await createPersistentApproval(mcp, FIC.userADirector, shBind, { kind: "test" });
      await approve(shAppr.ref);
      const shRes = await executeChainGrowth({ actor: actg, op: { kind: "add_node", chainId: FIC.chainC1, direction: "above", stub: { stubPropertyAddress: "Shared top", stubAgencyName: "Alderney" } }, approval: { ref: shAppr.ref, expected: shBind, idempotencyKey: `gc:${shAppr.ref}` } }, ep3cg);
      check("3C-grow shared add (class C): APPROVED execute adds to the shared chain (atomic)", "ok" in shRes && (await linkCount(FIC.chainC1)) === c1Before + 1);

      // Cleanup: drop the throwaway chains/links/sales + approvals, restore chainC1.
      await admin.query(`DELETE FROM "ChainLink" WHERE "chainId"=$1 AND "stubPropertyAddress"='Shared top'`, [FIC.chainC1]).catch(() => {});
      await admin.query(`UPDATE "PropertyTransaction" SET "chainLinkId"=NULL WHERE id IN ('fic-p3cg-s1','fic-p3cg-s2','fic-p3cg-s3')`).catch(() => {});
      await admin.query(`DELETE FROM "ChainLink" WHERE "chainId" IN ($1,'fic-p3cg-bchain')`, [s1Chain]).catch(() => {});
      await admin.query(`DELETE FROM "PropertyChain" WHERE id IN ($1,'fic-p3cg-bchain')`, [s1Chain]).catch(() => {});
      await admin.query(`DELETE FROM "PropertyTransaction" WHERE id IN ('fic-p3cg-s1','fic-p3cg-s2','fic-p3cg-s3')`).catch(() => {});
      await admin.query(`DELETE FROM "McpApproval" WHERE action='grow_chain'`).catch(() => {});
    } finally {
      await ep3cg.$disconnect();
    }

    // ───────────────────────────────────────────────────────────────────────
    // Phase 3 Batch 3D — file assignment (assign_file). Class C. The security story is NEGATIVE
    // tests: owner-reassign is director-only + same-agency; progressor-assign honours the
    // cross-business boundary + the admin/owner/in-house permission gate. The extracted services +
    // the approval executor run on the embedded DB via the injectable executor.
    // ───────────────────────────────────────────────────────────────────────
    say("\n=== Phase 3 Batch 3D: assign_file (owner director-only + progressor cross-business guard) ===");
    const { PrismaClient: EP3D } = await import("@prisma/client");
    const ep3d = new EP3D({ datasources: { db: { url: pg.superuserUrl } } });
    try {
      const { reassignOwnerForScope, assignProgressorForScope, executeFileAssignWithApproval } = await import("@/lib/services/file-assign");
      const { createPersistentApproval, hashPayload } = await import("@/lib/mcp/actions/persistence");
      type FAActor = import("@/lib/services/file-assign").FileAssignActor;
      const aDirector: FAActor = { userId: FIC.userADirector, name: "Dana", role: "director", agencyId: FIC.agencyA, progressionBusinessId: null, progressionBusinessRole: null, scope: scopeAgencyA };
      const aNegotiator: FAActor = { ...aDirector, userId: FIC.user2fa, role: "negotiator" };
      const adminActor: FAActor = { userId: FIC.userADirector, name: "Admin", role: "admin", agencyId: null, progressionBusinessId: null, progressionBusinessRole: null, scope: { kind: "all" } as AccessScope };

      // Seed an EXTERNAL progression business + member (for the cross-business guard).
      await ep3d.progressionBusiness.create({ data: { id: "fic-p3d-extbiz", name: "External Progression Co (fixture)", isTsp: false } }).catch(() => {});
      await ep3d.user.create({ data: { id: "fic-p3d-extuser", name: "Ext Member", email: "fic-p3d-ext@example.com", role: "sales_progressor", progressionBusinessId: "fic-p3d-extbiz" } }).catch(() => {});

      // ── owner reassign (class C) ──
      // Negative: a non-director (negotiator, agency has no in-house) is REFUSED.
      let ownNonDir = ""; try { await reassignOwnerForScope(FIC.saleA1, FIC.user2fa, aNegotiator, ep3d); } catch (e) { ownNonDir = (e as Error).message; }
      check("assign_file owner: a NON-director is REFUSED (director-only)", /only a director/i.test(ownNonDir));
      // Negative: a target in ANOTHER agency is REFUSED.
      let ownCross = ""; try { await reassignOwnerForScope(FIC.saleA1, FIC.userBDirector, aDirector, ep3d); } catch (e) { ownCross = (e as Error).message; }
      const ownerAfterCross = (await admin.query(`SELECT "agentUserId" a FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0].a as string | null;
      check("assign_file owner: a target in ANOTHER agency is REFUSED (same-agency guard); owner unchanged", /outside your agency/i.test(ownCross) && ownerAfterCross !== FIC.userBDirector);

      // Positive (class-C executor): unapproved refused, approved execute sets agentUserId, replay no-op.
      const ownBinding = { action: "assign_file", agencyId: FIC.agencyA, saleId: FIC.saleA1, payloadHash: hashPayload({ action: "owner", userRef: FIC.user2fa }), stateVersion: "file-assign-v1:owner:" };
      const curOwner = (await admin.query(`SELECT "agentUserId" a FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0].a as string | null;
      const ownBind = { ...ownBinding, stateVersion: `file-assign-v1:owner:${curOwner ?? ""}` };
      const ownAppr = await createPersistentApproval(mcp, FIC.userADirector, ownBind, { kind: "test" });
      const ownParams = { ref: ownAppr.ref, expected: ownBind, idempotencyKey: `af:${ownAppr.ref}`, actor: aDirector, transactionId: FIC.saleA1, action: "owner" as const, userRef: FIC.user2fa, noteContent: "File owner reassigned." };
      let ownUn = false; try { await executeFileAssignWithApproval(ownParams, ep3d); } catch { ownUn = true; }
      const ownBeforeApprove = (await admin.query(`SELECT "agentUserId" a FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0].a as string | null;
      check("assign_file owner: UNAPPROVED cannot execute (owner unchanged)", ownUn && ownBeforeApprove !== FIC.user2fa);
      await approve(ownAppr.ref);
      const ownExec = await executeFileAssignWithApproval(ownParams, ep3d);
      const ownAfter = (await admin.query(`SELECT "agentUserId" a FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0].a as string | null;
      check("assign_file owner: APPROVED execute reassigns the owner (agentUserId)", "ok" in ownExec && ownAfter === FIC.user2fa);
      const ownReplay = await executeFileAssignWithApproval(ownParams, ep3d);
      check("assign_file owner: replay of a consumed approval is a no-op", "replay" in ownReplay);

      // ── progressor assign (class C) ──
      // Negative: a plain agency director (not admin / not business-owner / agency has no in-house) is REFUSED.
      let progPerm = ""; try { await assignProgressorForScope(FIC.saleA1, FIC.userTspProgressor, aDirector, ep3d); } catch (e) { progPerm = (e as Error).message; }
      check("assign_file progressor: a plain agency director (no admin/owner/in-house) is REFUSED", /only an admin or the file's progression-business owner/i.test(progPerm));
      // Negative: cross-business — a TSP/agency file assigned to an EXTERNAL progression-business member is REFUSED.
      let progCross = ""; try { await assignProgressorForScope(FIC.saleA1, "fic-p3d-extuser", adminActor, ep3d); } catch (e) { progCross = (e as Error).message; }
      const progAfterCross = (await admin.query(`SELECT "assignedUserId" a FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0].a as string | null;
      check("assign_file progressor: a TSP/agency file to an EXTERNAL business member is REFUSED (cross-business guard)", /external progression-business user/i.test(progCross) && progAfterCross !== "fic-p3d-extuser");
      // Positive (admin): assign the progressor to a valid (non-external) user.
      const progRes = await assignProgressorForScope(FIC.saleA1, FIC.user2fa, adminActor, ep3d);
      const progAfter = (await admin.query(`SELECT "assignedUserId" a FROM "PropertyTransaction" WHERE id=$1`, [FIC.saleA1])).rows[0].a as string | null;
      check("assign_file progressor: admin assign to a valid user sets assignedUserId (isNewAssignment)", progRes.isNewAssignment === true && progAfter === FIC.user2fa);

      // Restore A1's owner/progressor to the fixture state + cleanup.
      await admin.query(`UPDATE "PropertyTransaction" SET "agentUserId"=NULL, "assignedUserId"=$2 WHERE id=$1`, [FIC.saleA1, FIC.userTspProgressor]).catch(() => {});
      await admin.query(`DELETE FROM "OutboundMessage" WHERE "transactionId"=$1 AND content IN ('File owner reassigned.','Progressor assigned.','Progressor unassigned.')`, [FIC.saleA1]).catch(() => {});
      await admin.query(`DELETE FROM "TransactionNote" WHERE "transactionId"=$1 AND (content LIKE 'File %' OR content LIKE '%assigned%')`, [FIC.saleA1]).catch(() => {});
      await admin.query(`DELETE FROM "McpApproval" WHERE action='assign_file'`).catch(() => {});
      await admin.query(`DELETE FROM "User" WHERE id='fic-p3d-extuser'`).catch(() => {});
      await admin.query(`DELETE FROM "ProgressionBusiness" WHERE id='fic-p3d-extbiz'`).catch(() => {});
    } finally {
      await ep3d.$disconnect();
    }

    // ───────────────────────────────────────────────────────────────────────
    // Phase 3 Batch 3E — CONCURRENCY proof (empirical, SIMULTANEOUS requests, not sequential retry).
    // The canonical createTransaction now takes a transaction-scoped advisory lock keyed on
    // (agency, dedupe-normalised address) + re-checks inside the create transaction (opt-in
    // dedupeGuard). Here we exercise that EXACT mechanism on the embedded DB under genuinely
    // concurrent transactions (createTransaction itself uses the module prisma client, so it can't
    // run in this node harness — the mechanism is identical SQL/logic). A CONTROL proves the race is
    // real without the lock; the GUARDED run proves one create lands and the other is rejected.
    // ───────────────────────────────────────────────────────────────────────
    say("\n=== Phase 3 Batch 3E: create-sale concurrency (advisory-lock dedupe guard, simultaneous) ===");
    const { PrismaClient: EPC } = await import("@prisma/client");
    const epc = new EPC({ datasources: { db: { url: pg.superuserUrl } } });
    const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    const dnorm = (a: string) => a.toLowerCase().replace(/\s+/g, " ").trim();
    try {
      // Control only. Complete both stale reads before either insert. A sleep
      // cannot guarantee that ordering on a slow or cold connection pool.
      const unguardedScan = async (agencyId: string, addr: string, id: string) => {
        const rows = await epc.propertyTransaction.findMany({ where: { agencyId, status: { in: ["active", "on_hold", "withdrawn"] } }, select: { id: true, propertyAddress: true } });
        if (rows.find((t) => dnorm(t.propertyAddress) === dnorm(addr))) throw new Error("DUPLICATE");
        return () => epc.propertyTransaction.create({ data: { id, propertyAddress: addr, agencyId, status: "active", isDemo: false } });
      };
      // GUARDED (the fix): advisory lock FIRST, then scan + insert in ONE transaction — the exact
      // SQL + logic createTransaction's dedupeGuard runs.
      const guardedCreate = async (agencyId: string, addr: string, id: string): Promise<string> => {
        return epc.$transaction(async (tx) => {
          // IDENTICAL lock SQL to createTransaction's dedupeGuard ($executeRaw: void return).
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${agencyId}), hashtext(${dnorm(addr)}))`;
          const rows = await tx.propertyTransaction.findMany({ where: { agencyId, status: { in: ["active", "on_hold", "withdrawn"] } }, select: { id: true, propertyAddress: true } });
          if (rows.find((t) => dnorm(t.propertyAddress) === dnorm(addr))) throw new Error("DUPLICATE");
          await sleep(60); // same window — the lock must hold the loser off until the winner commits
          // Insert on the TRANSACTION client (tx), never the top-level client, so the insert is under
          // the same lock + a single connection (the real createTransaction uses tx throughout too).
          await tx.propertyTransaction.create({ data: { id, propertyAddress: addr, agencyId, status: "active", isDemo: false } });
          return id;
        }, { timeout: 15000 });
      };

      const countAt = async (addr: string): Promise<number> =>
        (await admin.query(`SELECT count(*)::int n FROM "PropertyTransaction" WHERE "agencyId"=$1 AND lower(regexp_replace(trim("propertyAddress"), '\\s+', ' ', 'g'))=$2`, [FIC.agencyA, dnorm(addr)])).rows[0].n as number;

      // CONTROL — two SIMULTANEOUS unguarded creates at the same address: BOTH land (race is real).
      const ctrlAddr = "9 Raceway Terrace, Alderford";
      const scanned = await Promise.all([unguardedScan(FIC.agencyA, ctrlAddr, "fic-conc-u1"), unguardedScan(FIC.agencyA, ctrlAddr, "fic-conc-u2")]);
      const ctrl = await Promise.allSettled(scanned.map(insert => insert()));
      const ctrlLanded = await countAt(ctrlAddr);
      check("3E CONTROL: two SIMULTANEOUS unguarded same-address creates BOTH succeed (TOCTOU is real)", ctrlLanded === 2 && ctrl.every((r) => r.status === "fulfilled"), `landed=${ctrlLanded}`);

      // GUARDED — two SIMULTANEOUS guarded creates at a fresh same address: EXACTLY ONE lands.
      const lockAddr = "11 Lockgate Avenue, Alderford";
      const gd = await Promise.allSettled([guardedCreate(FIC.agencyA, lockAddr, "fic-conc-g1"), guardedCreate(FIC.agencyA, lockAddr, "fic-conc-g2")]);
      const gdLanded = await countAt(lockAddr);
      const gdFulfilled = gd.filter((r) => r.status === "fulfilled").length;
      const gdDup = gd.filter((r) => r.status === "rejected" && /DUPLICATE/.test(String((r as PromiseRejectedResult).reason))).length;
      check("3E GUARDED: two SIMULTANEOUS same-address creates -> EXACTLY ONE lands, ONE rejected duplicate (advisory lock serialises)", gdLanded === 1 && gdFulfilled === 1 && gdDup === 1, `landed=${gdLanded} ok=${gdFulfilled} dup=${gdDup}`);

      // GUARDED cross-address: two SIMULTANEOUS creates at DIFFERENT addresses both land (no false contention).
      const gx = await Promise.allSettled([guardedCreate(FIC.agencyA, "1 Separate Way", "fic-conc-x1"), guardedCreate(FIC.agencyA, "2 Separate Way", "fic-conc-x2")]);
      check("3E GUARDED: two SIMULTANEOUS DIFFERENT-address creates both land (per-address lock, no false contention)", gx.every((r) => r.status === "fulfilled") && (await countAt("1 Separate Way")) === 1 && (await countAt("2 Separate Way")) === 1);

      // Cleanup.
      await admin.query(`DELETE FROM "PropertyTransaction" WHERE id IN ('fic-conc-u1','fic-conc-u2','fic-conc-g1','fic-conc-g2','fic-conc-x1','fic-conc-x2')`).catch(() => {});
    } finally {
      await epc.$disconnect();
    }

    say(`\n${failures === 0 ? "ALL CANONICAL-INTEGRATION CHECKS PASSED" : `${failures} CHECK(S) FAILED`}`);
  } finally {
    await admin.end();
    await mcp.end();
    const { prisma } = await import("@/lib/prisma");
    await prisma.$disconnect();
    await pg.stop();
  }
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  process.stderr.write(`canonical-verify fatal: ${(err as Error).stack ?? err}\n`);
  process.exit(1);
});
