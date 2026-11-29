// scripts/mcp-comms-demo.ts
//
// P-H end-to-end DEMONSTRATION of the communications + milestone-notification
// workflow the founder specified: a progressor dictates a call -> Claude identifies
// the property -> records the conversation -> prepares a milestone confirmation ->
// drafts a personalised buyer update -> the user INDEPENDENTLY approves it ->
// sends it (captured transport) -> confirms the milestone -> the notification rules
// apply (the emailed buyer gets a SHORT notification, the seller gets the FULL
// template) -> a follow-up reminder is created. Everything is recorded + audited.
//
// Run in-process (not over stdio) so it can simulate the human confirmation step
// (activateApproval), which is deliberately NOT an MCP tool — Claude cannot approve
// its own proposed action. Synthetic data, captured transport, NO real email.
// Run: npx tsx scripts/mcp-comms-demo.ts
//
// SCRIPTS_REGISTRY: one-shot demonstration for package P-H. Delete once the pilot
// gateway has an equivalent e2e test. Author: Connected Intelligence. Date: 2026-11-28.

// Set a DUMMY database url BEFORE the module graph evaluates, so the transitive
// Prisma construct in the real access-scope chain is harmless (this demo never
// queries a DB). Dynamic imports below defer evaluation until after this runs.
process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@localhost:5432/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;
process.env.NEXTAUTH_SECRET ??= "synthetic-dev-only";
process.env.NODE_ENV ??= "development";

type Handler = (args: Record<string, unknown>) => Promise<{ content: Array<{ type: string; text: string }> }>;
const say = (s: string) => process.stdout.write(s + "\n");
const step = (n: number, s: string) => say(`\n── ${n}. ${s} ──`);
const textOf = (r: { content: Array<{ text: string }> }) => r.content[0].text;
const jsonOf = (r: { content: Array<{ text: string }> }) => JSON.parse(r.content[1].text);

async function main(): Promise<void> {
  const { registerReadTools } = await import("@/lib/mcp/tools");
  const { registerWriteTools } = await import("@/lib/mcp/write-tools");
  const { registerCommsTools } = await import("@/lib/mcp/comms-tools");
  const { resolveScope } = await import("@/lib/mcp/scope");
  const { SYNTHETIC_USERS, allSyntheticSales } = await import("@/lib/mcp/synthetic/fixtures");
  const { activateApproval } = await import("@/lib/mcp/actions/approval");
  const { ingestSentItems, capturedEmails } = await import("@/lib/mcp/comms/outbox");
  const { getAuditEntries } = await import("@/lib/mcp/audit");

  const USER = "user-tsp-prog"; // Pat Progressor — the TSP progressor assigned to SALE-A1
  const tools = new Map<string, Handler>();
  const register = (n: string, _c: unknown, h: Handler) => tools.set(n, h);
  const scope = resolveScope({ ...SYNTHETIC_USERS[USER] });
  const actor = { userId: USER, agency: "(TSP internal)", scopeKind: scope.kind };
  registerReadTools({ registerTool: register } as never, scope, allSyntheticSales(), actor);
  registerWriteTools({ registerTool: register } as never, scope, allSyntheticSales(), actor);
  registerCommsTools({ registerTool: register } as never, scope, allSyntheticSales(), actor);

  const call = (t: string, a: Record<string, unknown> = {}) => tools.get(t)!(a);

  say("TSP Connected Intelligence — P-H communications demo (synthetic, captured transport)\n");
  say('Progressor dictates: "Just had a call with Sophie, the buyer at 12 Oak Avenue. Reassured');
  say(' her the enquiries are moving. The seller\'s solicitor has now sent their replies across,');
  say(' so that milestone\'s done — can you let Sophie know and set me a reminder to check in."');

  step(1, "Claude identifies the property");
  const sales = jsonOf(await call("list_sales")).sales as Array<{ saleRef: string; address: string }>;
  const sale = sales.find((s) => s.address.includes("12 Oak Avenue"))!;
  say(`   → ${sale.saleRef} — ${sale.address}`);

  step(2, "Claude reads the whole transaction (both sides of the checklist)");
  const milestones = jsonOf(await call("get_sale_milestones", { saleRef: sale.saleRef }));
  const contacts = jsonOf(await call("get_sale_contacts", { saleRef: sale.saleRef }));
  const buyer = (contacts.contacts as Array<{ ref: string; kind: string; preferredName: string }>).find((c) => c.kind === "purchaser")!;
  say(`   → ${milestones.summary.complete}/${milestones.summary.total} milestones complete; buyer is ${buyer.preferredName} (${buyer.ref})`);

  step(3, "Claude records the dictated call");
  const note = jsonOf(await call("add_sale_note", { saleRef: sale.saleRef, kind: "call", content: "Call with the buyer — reassured enquiries are progressing; seller's replies now received.", idempotencyKey: "demo-call-1" }));
  say(`   → recorded ${note.kind} ${note.noteId}`);

  // Choose the next available buyer-side milestone that is actually confirmable.
  const candidates = (milestones.purchaser as Array<{ code: string; status: string; title: string }>)
    .filter((m) => m.status === "available");
  let chosen: { code: string; title: string } | null = null;
  let milestoneApprovalRef = "";
  for (const c of candidates) {
    const p = jsonOf(await call("preview_milestone_confirmation", { saleRef: sale.saleRef, milestoneCode: c.code }));
    if (p.preview.confirmable) {
      chosen = { code: c.code, title: c.title };
      milestoneApprovalRef = p.approvalRef;
      step(4, `Claude prepares the milestone confirmation — ${c.code} "${c.title}"`);
      const cons = p.preview.consequences;
      say(`   → counterpart ${cons.counterpartMilestone?.code ?? "(none)"}; notifications to ${cons.notifications.map((n: { recipientRole: string }) => n.recipientRole).join(" + ")}`);
      say(`   → preview is NOT approval — a one-time approvalRef is issued, pending the user's independent confirmation`);
      break;
    }
  }
  if (!chosen) {
    say("\n   (No confirmable buyer milestone available in this synthetic state — demo stops here.)");
    return;
  }

  step(5, `Claude drafts a personalised update to ${buyer.preferredName}`);
  const prep = jsonOf(await call("prepare_email", { saleRef: sale.saleRef, recipientRef: buyer.ref }));
  say(`   → drafting context: sender ${prep.resolvedSender}; stage "${prep.facts.stage}"`);
  const subject = `An update on your purchase of ${sale.address.split(",")[0]}`;
  const body = `Hi ${buyer.preferredName}, a quick update following our call. The seller's solicitor has now sent their replies to the outstanding enquiries, so your solicitor can press on toward exchange. We'll keep chasing and let you know as soon as there's another meaningful step.`;
  const prev = jsonOf(await call("preview_email", { saleRef: sale.saleRef, recipientRef: buyer.ref, subject, body, milestoneCode: chosen.code }));
  say(`   → previewed email via ${prev.email.provider}; approvalRef issued, requiresUserConfirmation=${prev.requiresUserConfirmation}`);

  step(6, "The user independently approves — in TSP, not through Claude");
  // Prove Claude can't send on its own first:
  const blocked = textOf(await call("send_email", { saleRef: sale.saleRef, recipientRef: buyer.ref, subject, body, milestoneCode: chosen.code, approvalRef: prev.approvalRef }));
  say(`   → send attempt BEFORE confirmation: ${/awaiting independent/i.test(blocked) ? "DENIED (as designed)" : blocked}`);
  activateApproval(prev.approvalRef, USER); // the human confirmation step (TSP UI / link)
  activateApproval(milestoneApprovalRef, USER);
  say("   → user confirmed both the email and the milestone in TSP");

  step(7, "Claude sends the approved email (captured transport)");
  const sent = jsonOf(await call("send_email", { saleRef: sale.saleRef, recipientRef: buyer.ref, subject, body, milestoneCode: chosen.code, approvalRef: prev.approvalRef }));
  say(`   → status: ${sent.status} via ${sent.provider} (confirmedDelivery=${sent.confirmedDelivery}) — acceptance is NOT delivery`);
  ingestSentItems(); // the connected mailbox's Sent-Items ingestion later confirms the send
  say("   → later: Sent-Items ingestion confirms the send → buyer now has confirmed coverage for this milestone");

  step(8, `Claude confirms the milestone — notification rules apply`);
  const done = jsonOf(await call("confirm_milestone", { saleRef: sale.saleRef, milestoneCode: chosen.code, approvalRef: milestoneApprovalRef, idempotencyKey: "demo-ms-1" }));
  for (const n of done.notifications as Array<{ side: string; decision: string }>) {
    say(`   → ${n.side}: ${n.decision.toUpperCase()}${n.decision === "short" ? "  (already emailed personally → short notification)" : n.decision === "full" ? "  (no bespoke comm → full milestone template)" : ""}`);
  }

  step(9, "Claude sets the follow-up reminder");
  const rem = jsonOf(await call("create_task", { saleRef: sale.saleRef, kind: "reminder", title: "Check in with the buyer on enquiry progress", dueDate: "2026-12-05", idempotencyKey: "demo-rem-1" }));
  say(`   → created ${rem.kind} ${rem.taskId} due ${rem.dueDate}`);

  say("\n── Captured emails (NONE real) ──");
  for (const e of capturedEmails()) say(`   ${e.provider.padEnd(8)} ${e.variant ? `[${e.variant}] ` : ""}${e.subject}`);

  say("\n── Audit trail (every action recorded) ──");
  for (const a of getAuditEntries()) say(`   ${a.tool.padEnd(30)} ${a.outcome}`);

  say("\nDemo complete. Synthetic throughout; no real email, data, or infrastructure touched.");
}

main().catch((err) => {
  process.stderr.write(`demo fatal: ${(err as Error).stack ?? err}\n`);
  process.exit(1);
});
