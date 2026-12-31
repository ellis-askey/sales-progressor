// lib/mcp/exchange-tools-canonical.ts
//
// Phase 4 Batch 4B — MCP EXCHANGE + COMPLETION confirmation with reconciliation sweep
// (preview_confirm_exchange / confirm_exchange, preview_confirm_completion / confirm_completion).
// Runs the canonical confirmExchangeReconciliationFlow behind a bound, single-use, human-confirmed
// approval. No parallel business logic (Law 7): the preview phrases the canonical reconciliation list
// (computeExchangeReconciliationList), the canonical billing outcome (describeExchangeBilling) and the
// canonical consequences; the execute delegates to the lib/services/mcp-exchange bridge (dynamically
// imported so the server-only confirmation graph stays out of the MCP import graph, exactly like
// confirm_milestone). This file imports NO @/lib/prisma (privileged clients live behind the bridge /
// the dynamically-imported canonical helpers), so it stays clean of the no-privileged-fallback list.
//
// Scope + safety: reads are scoped through the restricted role (canonicalMilestones + withScope); the
// bridge re-applies scopeOwnershipWhere at execution, enforces evidence-decision fail-closed (D-6),
// binds a COMPOUND stateVersion (primary status@seq + the reconciliation-set fingerprint + the billing
// fingerprint) so an approval minted for one financial/operational position can never execute a
// different one (ABA), is single-use / connection-bound, and co-commits the approval with the whole
// sweep + confirmation. The human sees the exact outstanding steps + fee BEFORE approving.
import { z } from "zod";
import { planAction } from "@/lib/mcp/actions/exchange-plan";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { randomUUID } from "node:crypto";
import { canonicalMilestones } from "@/lib/mcp/repo/canonical-detail";
import { createPersistentApproval, hashPayload, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import { exchangeCompletionDisclosure } from "@/lib/mcp/preview-disclosure";

type MRow = { code: string; status: string; title: string; side: string; prerequisites: string[] };
type Checklist = { vendor: MRow[]; purchaser: MRow[] };
type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}

const BILATERAL: Record<string, string> = { VM19: "PM26", PM26: "VM19", VM20: "PM27", PM27: "VM20" };
const EXCHANGE_CODES = new Set(["VM19", "PM26"]);
const COMPLETION_CODES = new Set(["VM20", "PM27"]);

export function registerCanonicalExchangeTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const saleRef = { saleRef: z.string().min(1).describe("The sale id") };
  const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };
  const svWith = (base: string, extras: string[]): string => [base, ...extras].join("|");

  // Shared preview + execute body for both exchange and completion (same canonical flow; the only
  // differences are which code is primary and the disclosure 'kind').
  async function buildContext(saleId: string, code: string) {
    const checklist = (await canonicalMilestones(mcp, scope, saleId)) as Checklist | null;
    if (!checklist) return { error: `No sale found for "${saleId}" within your permitted scope.` as const };
    const entry = [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === code);
    if (!entry) return { error: `${code} is not applicable to this sale.` as const };
    if (entry.status !== "available") {
      return { error: `"${entry.title}" cannot be confirmed yet (it is ${entry.status}). ${COMPLETION_CODES.has(code) ? "Completion requires exchange to be recorded first." : "Its prerequisites are not all satisfied."}` as const, soft: true as const };
    }
    const side: "vendor" | "purchaser" = checklist.vendor.some((m) => m.code === code) ? "vendor" : "purchaser";
    const partnerCode = BILATERAL[code] ?? null;
    const partnerEntry = partnerCode ? [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === partnerCode) ?? null : null;

    const def = await mcp.withScope(scope, (tx) => tx.milestoneDefinition.findFirst({ where: { code }, select: { id: true } }));
    if (!def) return { error: `Milestone ${code} not found.` as const };

    // Canonical reconciliation list (server-only; dynamic import keeps it out of the MCP graph).
    const { computeExchangeReconciliationList } = await import("@/app/actions/milestones");
    const recon = await mcp.withScope(scope, (tx) => computeExchangeReconciliationList(saleId, def.id, tx as never));

    // Canonical billing determination for THIS file (read-only, scoped client).
    const { describeExchangeBilling } = await import("@/lib/services/billing-trigger");
    const billing = await mcp.withScope(scope, (tx) => describeExchangeBilling(saleId, tx));

    // Chain membership (read, scoped) — a file is in a chain iff it is linked to a chain node.
    const chainRow = await mcp.withScope(scope, (tx) => tx.propertyTransaction.findFirst({ where: { id: saleId }, select: { chainLinkId: true } }));

    // Counts for disclosure: already complete/not-required among the whole checklist (minus the two
    // primaries), vs the outstanding that WILL be swept.
    const all = [...checklist.vendor, ...checklist.purchaser];
    const alreadyDoneCount = all.filter((m) => (m.status === "complete" || m.status === "not_required") && m.code !== code && m.code !== partnerCode).length;

    return { checklist, entry, side, partnerCode, partnerEntry, defId: def.id, recon, billing, inChain: !!chainRow?.chainLinkId, alreadyDoneCount };
  }

  function registerPair(kind: "exchange" | "completion", codes: string[]) {
    const previewName = kind === "exchange" ? "preview_confirm_exchange" : "preview_confirm_completion";
    const execName = kind === "exchange" ? "confirm_exchange" : "confirm_completion";
    const action = kind === "exchange" ? "confirm_exchange" : "confirm_completion";
    const codeHint = kind === "exchange" ? "VM19 (seller) or PM26 (buyer)" : "VM20 (seller) or PM27 (buyer)";

    server.registerTool(
      previewName,
      {
        title: kind === "exchange" ? "Preview recording exchange of contracts + mint an approval" : "Preview recording completion + mint an approval",
        description:
          `Preview recording ${kind === "exchange" ? "EXCHANGE of contracts" : "COMPLETION"} on a sale through the canonical confirmation + reconciliation sweep, and mint a bound approval the user must confirm (you cannot approve it yourself). Pass the ${kind} milestone code (${codeHint}); the matching step on the other side is confirmed with it. This is how ${kind} is recorded — ordinary confirm_milestone refuses these codes and points here, so the full consequences are always disclosed. The preview shows: the exact OUTSTANDING earlier steps that will be reconciled (marked complete) so the file is consistent, which steps are already done and left untouched, the ${kind === "exchange" ? "exchange-readiness gate + exchange date" : "move to completed"}, the EXACT billing consequence for this file's commercial configuration (reused from the canonical billing logic — the agency fee and amount, first-outsourced-free, self-managed/trial/demo, or an external progression business that is billed separately and never double-charged), chain neighbour notification, and that ${kind} is effectively final (reverse only via undo_milestone). Do NOT treat an anticipated ${kind} as one that has occurred — only confirm when the user says it has. Nothing changes until approved and ${execName} is called.`,
        inputSchema: { ...saleRef, milestoneCode: z.string().min(1).describe(codeHint), eventDate: z.string().optional().describe(`The real-world ${kind} date (ISO), if known`), ...(kind === "exchange" ? { completionDate: z.string().optional().describe("Expected completion date (ISO), if known") } : {}) },
      },
      async (a) => {
        const saleId = String(a.saleRef);
        const code = String(a.milestoneCode);
        if (!codes.includes(code)) return out(`${previewName} is for ${codeHint}. For other milestones use preview_milestone_confirmation. No approval issued.`);
        const ctx = await buildContext(saleId, code);
        if ("error" in ctx) return out(`${String(ctx.error)} No approval issued.`, "soft" in ctx && ctx.soft ? { confirmable: false } : undefined);
        const { entry, side, partnerEntry, recon, billing, inChain } = ctx;

        const reconcileNames = recon.outstanding.map((o) => o.name);
        const { consequence, disclosure } = exchangeCompletionDisclosure({
          kind, primaryName: entry.title, partnerName: partnerEntry?.title ?? null,
          reconcileNames, alreadyDoneCount: ctx.alreadyDoneCount,
          eventDateKnown: !!a.eventDate, billingNote: billing.note,
          willBillAgency: billing.willBillAgency, amountPence: billing.amountPence, inChain,
        });

        // Compound stateVersion: primary status@seq + the reconciliation-set fingerprint + the billing
        // fingerprint. A change to any after approval (another confirm, a new outstanding step, a
        // commercial-config change moving the fee) makes the approval stale.
        const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
        const baseSv = await mcp.withScope(scope, (tx) => milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }));
        const reconFp = hashPayload({ recon: recon.outstanding.map((o) => o.code).sort() }).slice(0, 12);
        const billFp = hashPayload({ bind: billing.bindingKey }).slice(0, 12); // scope-appropriate: no agency figure leaks into a non-agency binding; a material-consequence flip still changes it
        const stateVersion = svWith(baseSv, [`x:${reconFp}`, `b:${billFp}`]);

        const payloadHash = hashPayload({ code, eventDate: a.eventDate ? String(a.eventDate) : null, completionDate: a.completionDate ? String(a.completionDate) : null, outstanding: recon.outstanding.map((o) => o.code).sort() });
        const binding = { action, agencyId, saleId, payloadHash, stateVersion };
        const display = {
          kind: "generic" as const,
          heading: kind === "exchange" ? `Record exchange on ${entry.title.includes("xchange") ? "this sale" : entry.title}` : `Record completion`,
          rows: [
            { label: kind === "exchange" ? "Exchange step" : "Completion step", value: `${entry.title} (${side === "vendor" ? "seller" : "buyer"} side)` },
            ...(partnerEntry ? [{ label: "Other side", value: partnerEntry.title }] : []),
            { label: "Reconciled now", value: reconcileNames.length ? `${reconcileNames.length} step(s): ${reconcileNames.join("; ")}` : "none — all earlier steps already done" },
            ...(a.eventDate ? [{ label: kind === "exchange" ? "Exchange date" : "Completion date", value: String(a.eventDate) }] : []),
            { label: "Billing", value: billing.note },
            ...(inChain ? [{ label: "Chain", value: "neighbouring transactions will be notified" }] : []),
          ],
          body: consequence,
          bodyLabel: "Consequence",
        };
        const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, actor.grantId);
        const url = approvalUrl(ref);
        return out(
          `${consequence}\nNothing is changed yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\nThen call ${execName} with the same arguments and this approvalRef. The approval expires in ${Math.round(expiresInS / 60)} minutes.`,
          { approvalRef: ref, approvalUrl: url, requiresUserConfirmation: true, confirmable: true, reconciliation: { outstanding: recon.outstanding.map((o) => ({ code: o.code, name: o.name })), alreadyDoneCount: ctx.alreadyDoneCount }, billing: { kind: billing.kind, willBillAgency: billing.willBillAgency, amountKnown: billing.amountKnown, amountPence: billing.amountKnown ? billing.amountPence : null, alreadyBilled: billing.alreadyBilled, businessPerSaleAtAdd: billing.businessPerSaleAtAdd, note: billing.note }, [`${kind}`]: disclosure },
        );
      },
    );

    server.registerTool(
      execName,
      {
        title: kind === "exchange" ? "Record exchange of contracts — approved" : "Record completion — approved",
        description:
          `Execute a user-approved ${kind} through the canonical confirmExchangeReconciliationFlow (the outstanding-step sweep + the ${kind} confirmation + its bilateral partner + ${kind === "exchange" ? "exchange date + the canonical exchange billing stamp" : "the move to completed"}, all in ONE transaction), on a bound, single-use, human-confirmed approval. Refused if the position, the reconciliation set OR the billing position changed since preview (compound stateVersion), if replayed, if the evidence-decision log is unavailable (fail-closed), or if the step is not ${codeHint}. The approval + sweep + confirmation co-commit atomically; post-commit the reminder/chase stand-down, client/agent/solicitor notifications (held, never sent in this environment), chain-neighbour notification and completion-pack fan-out run and the response reports the OBSERVED outcome. Billing is the canonical stamp — never a second charge on a re-confirm, and an external progression business is never charged the agency fee.`,
        inputSchema: { ...saleRef, milestoneCode: z.string().min(1), eventDate: z.string().optional(), ...(kind === "exchange" ? { completionDate: z.string().optional() } : {}), approvalRef: z.string().min(1).describe(`From ${previewName} (must be user-confirmed)`) },
      },
      async (a) => {
        const saleId = String(a.saleRef);
        const code = String(a.milestoneCode);
        const approvalRef = String(a.approvalRef);
        if (!codes.includes(code)) return out(`${execName} is for ${codeHint}.`, { executed: false });
        const ctx = await buildContext(saleId, code);
        if ("error" in ctx) return out(String(ctx.error), { executed: false });
        const { entry, side, recon, billing } = ctx;

        const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
        const baseSv = await mcp.withScope(scope, (tx) => milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }));
        const reconFp = hashPayload({ recon: recon.outstanding.map((o) => o.code).sort() }).slice(0, 12);
        const billFp = hashPayload({ bind: billing.bindingKey }).slice(0, 12); // scope-appropriate: no agency figure leaks into a non-agency binding; a material-consequence flip still changes it
        const stateVersion = svWith(baseSv, [`x:${reconFp}`, `b:${billFp}`]);
        const payloadHash = hashPayload({ code, eventDate: a.eventDate ? String(a.eventDate) : null, completionDate: a.completionDate ? String(a.completionDate) : null, outstanding: recon.outstanding.map((o) => o.code).sort() });
        const binding = { action, agencyId, saleId, payloadHash, stateVersion };
        const identity = await mcp.readIdentity(actor.userId);
        const actorName = identity?.name ?? "";
        const actorRole = identity?.role ?? null;
        const corr = randomUUID();
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: execName, action, saleId, outcome: "attempted", resultSummary: `${code} +${recon.outstanding.length} reconciled` }).catch(() => {});
        try {
          const { executeConfirmExchangeReconciliationWithApproval } = await import("@/lib/services/mcp-exchange");
          const res = await executeConfirmExchangeReconciliationWithApproval({
            ref: approvalRef, expected: binding, idempotencyKey: `${action}:${saleId}:${code}:${approvalRef}`,
            actorUserId: actor.userId, actorName, actorRole, grantId: actor.grantId, scope,
            transactionId: saleId, milestoneDefinitionId: ctx.defId,
            eventDate: a.eventDate ? String(a.eventDate) : null,
            outstandingIds: recon.outstanding.map((o) => o.id),
            outstandingDates: {},
            completionDate: a.completionDate ? String(a.completionDate) : undefined,
          });
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: execName, action, saleId, outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : `${code} recorded` }).catch(() => {});
          if ("replay" in res) return out(`That ${kind} was already recorded — nothing changed again.`, { executed: false, duplicate: true });
          // Observed billing outcome (re-read, canonical) so the response reports what actually happened.
          const { describeExchangeBilling } = await import("@/lib/services/billing-trigger");
          const after = await mcp.withScope(scope, (tx) => describeExchangeBilling(saleId, tx)).catch(() => null);
          // ACTUAL runtime delivery mode (ADR-021): "live" only reachable on production; staging/suspended
          // force "intercept". State it accurately instead of a categorical "intercepted, never delivered",
          // and do NOT claim the response returns the actual messages (it does not — point to the record).
          const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
          const deliveryMode = await getMcpDeliveryMode().catch(() => "intercept" as const);
          // Live mode means the platform ATTEMPTS delivery — it is NOT a confirmation that any email
          // actually arrived (delivery status is reported separately by the provider webhooks).
          const deliveryNote = deliveryMode === "live"
            ? "sent for delivery under the platform's live delivery setting (successful delivery is confirmed separately, not here)"
            : "intercepted (held, not sent) in this environment";
          return out(
            `Recorded ${kind} on this sale: confirmed "${entry.title}"${ctx.partnerEntry ? ` and "${ctx.partnerEntry.title}"` : ""}${recon.outstanding.length ? `, reconciled ${recon.outstanding.length} outstanding step(s)` : ""}. ${after?.alreadyBilled ? "Billing is recorded (no second charge)." : billing.note} Reminders/chases on the reconciled steps stood down; any client or solicitor notifications the file's settings trigger were raised and ${deliveryNote}. Which parties are notified depends on the file's configuration; check the file's correspondence for the exact messages. Reverse only via undo_milestone.`,
            { executed: true, kind, milestone: entry.title, reconciled: recon.outstanding.map((o) => o.code), deliveryMode, billingAfter: after ? { kind: after.kind, alreadyBilled: after.alreadyBilled } : null, triggeredCelebration: "triggeredCelebration" in res ? res.triggeredCelebration : undefined },
          );
        } catch (err) {
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: execName, action, saleId, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
          return out(`Not recorded: ${(err as Error).message}. If the sale changed since you previewed, preview again.`, { executed: false });
        }
      },
    );
  }

  const details = { ...saleRef, reviewRef: z.string().min(1).max(150),
    response: z.string().trim().min(1).max(4000).describe("Only the reply requested by TSP. Never include payment details.") };
  server.registerTool("preview_change_exchange_plan", {
    description: "Review an expected exchange date, not actual exchange. Read get_sale_milestones with view exchangePlan first. For overdue revisions the user must already have spoken to both parties. A date can move linked sales and post portal updates. Confirm the rolled date, files and recipients. Clear removes only this file’s override. Recalculate uses the latest managed chain estimate. Snooze hides a Hub reminder for four days or until a working day at 6am UK time.",
    inputSchema: planAction.shape,
  }, async request => {
    const { changeExchangePlan } = await import("@/lib/services/mcp-exchange-plan");
    return changeExchangePlan({ scope, actor, mcp, baseUrl }, request);
  });
  server.registerTool("change_exchange_plan", {
    description: "Apply exactly one approved expected-date or Hub reminder change. Require the same dates, files, recipients and connection.",
    inputSchema: { ...planAction.shape, approvalRef: z.string().min(1) },
  }, async ({ approvalRef, ...request }) => {
    const { changeExchangePlan } = await import("@/lib/services/mcp-exchange-plan");
    return changeExchangePlan({ scope, actor, mcp, baseUrl }, request, approvalRef);
  });

  server.registerTool("preview_reply_to_exchange_fee", {
    description: "Ask an agency user to check a reply about the exchange fee on one sale in TSP. Use the reviewRef in get_sale_milestones with view exchangeFees. No reply is sent until separately approved.",
    inputSchema: details,
  }, async request => {
    const { replyToFeeRequest } = await import("@/lib/services/mcp-billing-adjustment");
    return replyToFeeRequest({ scope, actor, mcp, baseUrl }, request);
  });
  server.registerTool("reply_to_exchange_fee", {
    description: "Send only the approved reply about one exchange fee back to TSP for review. Use the exact details and approvalRef. Charges and decisions stay unchanged.",
    inputSchema: { ...details, approvalRef: z.string().min(1) },
  }, async ({ approvalRef, ...request }) => {
    const { replyToFeeRequest } = await import("@/lib/services/mcp-billing-adjustment");
    return replyToFeeRequest({ scope, actor, mcp, baseUrl }, request, approvalRef);
  });

  registerPair("exchange", ["VM19", "PM26"]);
  registerPair("completion", ["VM20", "PM27"]);
}
