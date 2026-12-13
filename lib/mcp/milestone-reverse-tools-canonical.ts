// lib/mcp/milestone-reverse-tools-canonical.ts
//
// Phase 4 Batch 4A — MCP milestone REVERSAL (preview_reverse_milestone + reverse_milestone).
// Un-completes a COMPLETED milestone through the canonical reverseMilestoneWithCascade, behind a
// bound, single-use, human-confirmed approval. No parallel business logic (Law 7): the preview
// phrases the canonical consequences, the execute delegates to the lib/services/mcp-milestone-reverse
// bridge (dynamically imported so the server-only reversal graph stays out of the MCP import graph,
// exactly like confirm_milestone). This file imports NO @/lib/prisma (the privileged app client lives
// behind the bridge's default param), so it stays clean of the no-privileged-fallback allow-list.
//
// Scope + safety: reads are scoped through the restricted role (canonicalMilestones); the bridge
// re-applies scopeOwnershipWhere at execution, enforces evidence-decision fail-closed (D-6), binds
// status@seq (ABA), is single-use/connection-bound, and co-commits the approval with the reversal.
// Reversal is NOT a route to confirm exchange/completion (it only un-completes) — it cannot bypass the
// 4B exchange/completion safeguards; reversing an exchange step instead un-stamps + credit-notes it.
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { randomUUID } from "node:crypto";
import { canonicalMilestones } from "@/lib/mcp/repo/canonical-detail";
import { createPersistentApproval, hashPayload, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import { reverseMilestoneDisclosure, undoMilestoneDisclosure, notRequiredDisclosure } from "@/lib/mcp/preview-disclosure";
import { NR_CASCADE } from "@/lib/milestone-nr-cascade";

type MRow = { code: string; status: string; title: string; side: string; prerequisites: string[] };
type Checklist = { vendor: MRow[]; purchaser: MRow[] };
type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}

// Milestone-code DISCLOSURE labels (which consequence text to surface) — not business logic; the
// actual billing/reopen cascade lives in the canonical services (billing-trigger EXCHANGE_CODES /
// maybeReopenCompletedTransaction). Kept in sync by the canonical-verify coverage.
const EXCHANGE_CODES = new Set(["VM19", "PM26"]);
const COMPLETION_CODES = new Set(["VM20", "PM27"]);

export function registerCanonicalMilestoneReverseTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const saleRef = { saleRef: z.string().min(1).describe("The sale id") };
  const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };

  async function resolve(saleId: string, code: string): Promise<{ checklist: Checklist; entry: MRow; side: "vendor" | "purchaser" } | { error: string; soft?: boolean }> {
    const checklist = (await canonicalMilestones(mcp, scope, saleId)) as Checklist | null;
    if (!checklist) return { error: `No sale found for "${saleId}" within your permitted scope.` };
    const entry = [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === code);
    if (!entry) return { error: `${code} is not applicable to this sale.` };
    if (entry.status !== "complete") return { error: `"${entry.title}" is ${entry.status}, so there is nothing to reverse.`, soft: true };
    const side = checklist.vendor.some((m) => m.code === code) ? "vendor" : "purchaser";
    return { checklist, entry, side };
  }

  server.registerTool(
    "preview_reverse_milestone",
    {
      title: "Preview reversing (un-completing) a milestone + mint an approval",
      description:
        "Preview reversing a COMPLETED milestone back to incomplete through the canonical reversal, and mint a bound approval the user must confirm (you cannot approve it yourself). Discloses the actual consequences: any not-required steps reinstated, reminders/chases cancelled, the exchange gate re-locking, and — for an exchange step — the exchange un-stamp + credit note (the external £5-at-add is NOT reversed) and any referral un-earned. Reversing only un-completes; it never confirms exchange/completion. Nothing changes until the user approves and you call reverse_milestone.",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1).describe("The milestone code to reverse (e.g. VM7, PM14)"), reason: z.string().optional() },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const code = String(a.milestoneCode);
      const r = await resolve(saleId, code);
      if ("error" in r) return out(`${r.error} No approval issued.`, r.soft ? { reversible: false } : undefined);
      const { checklist, entry, side } = r;

      const cascadeCodes = NR_CASCADE[code] ?? [];
      const reinstated = cascadeCodes.length
        ? [...checklist.vendor, ...checklist.purchaser].filter((m) => cascadeCodes.includes(m.code) && m.status === "not_required")
        : [];
      const { consequence, disclosure } = reverseMilestoneDisclosure({
        name: entry.title,
        side,
        reinstatedNotRequiredNames: reinstated.map((m) => m.title),
        isExchangeCode: EXCHANGE_CODES.has(code),
        isCompletionCode: COMPLETION_CODES.has(code),
      });

      // Bind status@seq so a concurrent confirm/reverse between preview and execute makes this approval
      // stale (ABA), recomputed by the SAME helper the execute path uses.
      const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
      const stateVersion = await mcp.withScope(scope, (tx) =>
        milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }),
      );
      const payloadHash = hashPayload({ code, reason: a.reason ? String(a.reason) : null });
      const binding = { action: "reverse_milestone", agencyId, saleId, payloadHash, stateVersion };
      const display = {
        kind: "generic" as const,
        heading: `Reverse "${entry.title}"`,
        rows: [
          { label: "Milestone", value: entry.title },
          { label: "Side", value: side === "vendor" ? "seller" : "buyer" },
          ...(reinstated.length ? [{ label: "Reinstates", value: `${reinstated.length} not-required step(s)` }] : []),
          ...(EXCHANGE_CODES.has(code) ? [{ label: "Billing", value: "credit note if already invoiced; £5-at-add untouched" }] : []),
          ...(COMPLETION_CODES.has(code) ? [{ label: "File", value: "reopens from completed to active" }] : []),
        ],
        body: consequence,
        bodyLabel: "Consequence",
      };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, actor.grantId);
      const url = approvalUrl(ref);
      return out(
        `${consequence} Nothing is changed yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\nThen call reverse_milestone with the same saleRef + milestoneCode and this approvalRef. The approval link expires in ${Math.round(expiresInS / 60)} minutes.`,
        { approvalRef: ref, approvalUrl: url, requiresUserConfirmation: true, reverse: disclosure },
      );
    },
  );

  server.registerTool(
    "reverse_milestone",
    {
      title: "Reverse (un-complete) a milestone — approved",
      description:
        "Execute a user-approved milestone reversal through the canonical reverseMilestoneWithCascade, on the restricted connection's bound, single-use, human-confirmed approval. Succeeds only if the user independently approved this exact reversal; refused if the position changed since preview (status@seq), if replayed, or if the evidence-decision log is unavailable (fail-closed). Co-commits the reversal + approval atomically; the prior confirmation is preserved in the append-only history. Reversing only un-completes — it is never a way to confirm exchange/completion.",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1), approvalRef: z.string().min(1).describe("From preview_reverse_milestone (must be user-confirmed)"), reason: z.string().optional() },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const code = String(a.milestoneCode);
      const approvalRef = String(a.approvalRef);
      const r = await resolve(saleId, code);
      if ("error" in r) return out(r.error, { executed: false });
      const { entry, side } = r;

      const def = await mcp.withScope(scope, (tx) => tx.milestoneDefinition.findFirst({ where: { code }, select: { id: true } }));
      if (!def) return out(`Milestone ${code} not found.`, { executed: false });
      const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
      const stateVersion = await mcp.withScope(scope, (tx) =>
        milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }),
      );
      const payloadHash = hashPayload({ code, reason: a.reason ? String(a.reason) : null });
      const binding = { action: "reverse_milestone", agencyId, saleId, payloadHash, stateVersion };
      const actorName = (await mcp.readIdentity(actor.userId))?.name ?? "";
      const corr = randomUUID();
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "reverse_milestone", action: "reverse_milestone", saleId, outcome: "attempted", resultSummary: code }).catch(() => {});
      try {
        // Dynamic import keeps the server-only reversal graph out of the MCP server's import graph until
        // a reversal actually executes (same discipline as confirm_milestone).
        const { executeReverseMilestoneWithApproval } = await import("@/lib/services/mcp-milestone-reverse");
        const res = await executeReverseMilestoneWithApproval({
          ref: approvalRef,
          expected: binding,
          idempotencyKey: `reverse:${saleId}:${code}:${approvalRef}`,
          actorUserId: actor.userId,
          actorName,
          grantId: actor.grantId,
          scope,
          transactionId: saleId,
          milestoneDefinitionId: def.id,
          reason: a.reason ? String(a.reason) : undefined,
        });
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "reverse_milestone", action: "reverse_milestone", saleId, outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : `reversed ${code}` }).catch(() => {});
        if ("replay" in res) return out(`That reversal was already applied — nothing changed again.`, { executed: false, duplicate: true });
        return out(
          `Reversed "${entry.title}" (${side === "vendor" ? "seller" : "buyer"} side) back to incomplete. The prior confirmation is preserved in the append-only history; a new reversal decision was recorded.`,
          { executed: true, milestone: entry.title, side: side === "vendor" ? "seller" : "buyer" },
        );
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "reverse_milestone", action: "reverse_milestone", saleId, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not reversed: ${(err as Error).message}. If the milestone changed since you previewed, preview again.`, { executed: false });
      }
    },
  );

  // ── UNDO (target + bilateral partner, target_only vs cascade via canonical getUndoImpact) ──
  const modeArg = { mode: z.enum(["target_only", "cascade"]).describe("cascade: downstream completed steps also reverse; target_only: they stay complete, flagged out-of-order") };

  server.registerTool(
    "preview_undo_milestone",
    {
      title: "Preview undoing a milestone (with its bilateral partner + downstream impact) + mint an approval",
      description:
        "Preview undoing a COMPLETED milestone through the canonical undo (getUndoImpact + executeUndoMilestone) and mint a bound approval the user must confirm (you cannot approve it yourself). Undo differs from reverse_milestone: it also undoes the bilateral counterpart (exchange/completion pairs move together) and offers two canonical modes — cascade (downstream completed steps reverse too) or target_only (they stay complete, flagged out-of-order). Discloses the actual downstream list and before/after progress from the canonical projection, reminders/chases cancelled, gate re-lock, and — for an exchange step — the credit-note consequence (the external £5-at-add is NOT reversed). Nothing changes until approved and undo_milestone is called.",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1), ...modeArg },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const code = String(a.milestoneCode);
      const mode = String(a.mode) as "target_only" | "cascade";
      const r = await resolve(saleId, code);
      if ("error" in r) return out(`${r.error} No approval issued.`, r.soft ? { undoable: false } : undefined);
      const { checklist, entry, side } = r;

      // Canonical projection (server-only import kept out of the MCP graph until used). The sale is
      // already proven in-scope by the restricted-role read above; getUndoImpact is a read-only
      // projection on that in-scope file (same keyed-privileged-read pattern as getSaleDetailsDelta).
      const { getUndoImpact, BILATERAL_UNDO_PAIRS } = await import("@/lib/services/milestones");
      const def = await mcp.withScope(scope, (tx) => tx.milestoneDefinition.findFirst({ where: { code }, select: { id: true } }));
      if (!def) return out(`Milestone ${code} not found. No approval issued.`);
      const impact = await getUndoImpact(saleId, def.id);
      const partnerCode = BILATERAL_UNDO_PAIRS[code] ?? null;
      const partnerName = partnerCode ? ([...checklist.vendor, ...checklist.purchaser].find((m) => m.code === partnerCode)?.title ?? partnerCode) : null;

      const { consequence, disclosure } = undoMilestoneDisclosure({
        name: entry.title,
        side,
        partnerName,
        mode,
        cascadeNames: impact.cascade.map((c) => c.name),
        currentPercent: impact.currentPercent,
        targetOnlyPercent: impact.targetOnlyPercent,
        cascadePercent: impact.cascadePercent,
        isExchangeCode: EXCHANGE_CODES.has(code) || (partnerCode ? EXCHANGE_CODES.has(partnerCode) : false),
        isCompletionCode: COMPLETION_CODES.has(code) || (partnerCode ? COMPLETION_CODES.has(partnerCode) : false),
      });

      const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
      const stateVersion = await mcp.withScope(scope, (tx) =>
        milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }),
      );
      const payloadHash = hashPayload({ code, mode });
      const binding = { action: "undo_milestone", agencyId, saleId, payloadHash, stateVersion };
      const display = {
        kind: "generic" as const,
        heading: `Undo "${entry.title}"${partnerName ? ` (+ "${partnerName}")` : ""}`,
        rows: [
          { label: "Milestone", value: entry.title },
          ...(partnerName ? [{ label: "Bilateral partner", value: partnerName }] : []),
          { label: "Mode", value: mode === "cascade" ? `cascade (${impact.cascade.length} downstream reverse)` : `target-only (${impact.cascade.length} downstream flagged out-of-order)` },
          { label: "Progress", value: `${impact.currentPercent}% -> ${mode === "cascade" ? impact.cascadePercent : impact.targetOnlyPercent}%` },
          ...(disclosure.billing !== "no billing effect" ? [{ label: "Billing", value: "credit note if already invoiced; £5-at-add untouched" }] : []),
          ...(disclosure.fileReopens ? [{ label: "File", value: "reopens from completed to active" }] : []),
        ],
        body: consequence,
        bodyLabel: "Consequence",
      };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, actor.grantId);
      const url = approvalUrl(ref);
      return out(
        `${consequence} Nothing is changed yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\nThen call undo_milestone with the same saleRef + milestoneCode + mode and this approvalRef. The approval link expires in ${Math.round(expiresInS / 60)} minutes.`,
        { approvalRef: ref, approvalUrl: url, requiresUserConfirmation: true, undo: disclosure },
      );
    },
  );

  server.registerTool(
    "undo_milestone",
    {
      title: "Undo a milestone (with bilateral partner) — approved",
      description:
        "Execute a user-approved milestone undo through the canonical executeUndoMilestone (target + bilateral partner; cascade or target-only, exactly as previewed), on a bound, single-use, human-confirmed approval. Refused if the position changed since preview (status@seq), if replayed, or if the evidence-decision log is unavailable (fail-closed). Co-commits atomically; every prior confirmation stays in the append-only history. Undo only un-completes — never a way to confirm exchange/completion.",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1), ...modeArg, approvalRef: z.string().min(1).describe("From preview_undo_milestone (must be user-confirmed)") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const code = String(a.milestoneCode);
      const mode = String(a.mode) as "target_only" | "cascade";
      const approvalRef = String(a.approvalRef);
      const r = await resolve(saleId, code);
      if ("error" in r) return out(r.error, { executed: false });
      const { entry, side } = r;

      const def = await mcp.withScope(scope, (tx) => tx.milestoneDefinition.findFirst({ where: { code }, select: { id: true } }));
      if (!def) return out(`Milestone ${code} not found.`, { executed: false });
      const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
      const stateVersion = await mcp.withScope(scope, (tx) =>
        milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }),
      );
      const payloadHash = hashPayload({ code, mode });
      const binding = { action: "undo_milestone", agencyId, saleId, payloadHash, stateVersion };
      const actorName = (await mcp.readIdentity(actor.userId))?.name ?? "";
      const corr = randomUUID();
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "undo_milestone", action: "undo_milestone", saleId, outcome: "attempted", resultSummary: `${code} ${mode}` }).catch(() => {});
      try {
        const { executeUndoMilestoneWithApproval } = await import("@/lib/services/mcp-milestone-reverse");
        const res = await executeUndoMilestoneWithApproval({
          ref: approvalRef,
          expected: binding,
          idempotencyKey: `undo:${saleId}:${code}:${approvalRef}`,
          actorUserId: actor.userId,
          actorName,
          grantId: actor.grantId,
          scope,
          transactionId: saleId,
          milestoneDefinitionId: def.id,
          mode,
        });
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "undo_milestone", action: "undo_milestone", saleId, outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : `undone ${code} (${mode})` }).catch(() => {});
        if ("replay" in res) return out(`That undo was already applied — nothing changed again.`, { executed: false, duplicate: true });
        return out(
          `Undone "${entry.title}" (${side === "vendor" ? "seller" : "buyer"} side, ${mode === "cascade" ? "with its downstream cascade" : "target only"}). Every prior confirmation is preserved in the append-only history.`,
          { executed: true, milestone: entry.title, mode },
        );
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "undo_milestone", action: "undo_milestone", saleId, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not undone: ${(err as Error).message}. If the milestone changed since you previewed, preview again.`, { executed: false });
      }
    },
  );

  // ── NOT-REQUIRED (applicability change; the server allow-list PM9/PM24 + PM8-on-cash is the real gate) ──
  server.registerTool(
    "preview_set_not_required",
    {
      title: "Preview marking a milestone not required + mint an approval",
      description:
        "Preview marking a milestone NOT REQUIRED through the canonical markNotRequiredWithCascade, and mint a bound approval the user must confirm (you cannot approve it yourself). Only the steps the application itself allows can be marked not required (the survey booking steps, and searches on a cash purchase) — anything else is refused here AND at execution by the canonical allow-list. Not-required counts as SATISFIED: dependent steps unlock and the exchange gate may OPEN, so the disclosures state that explicitly. Optionally change the purchase method in the same action (e.g. switching to cash). This changes applicability — it is not a reversal; use preview_reverse_milestone to un-complete a step. Nothing changes until approved and set_not_required is called.",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1), reason: z.string().min(1).describe("Why the step is not required — recorded on the decision"), newPurchaseType: z.enum(["mortgage", "cash_buyer", "cash_from_proceeds"]).optional() },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const code = String(a.milestoneCode);
      const checklist = (await canonicalMilestones(mcp, scope, saleId)) as Checklist | null;
      if (!checklist) return out(`No sale found for "${saleId}" within your permitted scope. No approval issued.`);
      const entry = [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === code);
      if (!entry) return out(`${code} is not applicable to this sale. No approval issued.`);
      if (entry.status === "not_required") return out(`"${entry.title}" is already marked not required. No approval issued.`, { alreadyNotRequired: true });
      const side = checklist.vendor.some((m) => m.code === code) ? "vendor" : "purchaser";

      // Mirror the canonical allow-list BEFORE minting (never mint an approval the service will
      // refuse). The service re-enforces this at execution — it stays the real gate.
      const sale = await mcp.withScope(scope, (tx) => tx.propertyTransaction.findFirst({ where: { id: saleId }, select: { purchaseType: true } }));
      const effectiveType = (a.newPurchaseType as string | undefined) ?? sale?.purchaseType ?? null;
      const isCash = effectiveType === "cash_buyer" || effectiveType === "cash_from_proceeds";
      const allowed = code === "PM9" || code === "PM24" || (isCash && code === "PM8");
      if (!allowed) {
        return out(`"${entry.title}" cannot be marked not required — the application only allows the survey booking steps (and searches on a cash purchase) to be marked not required, because marking anything else would overstate progress. No approval issued.`, { allowed: false });
      }

      const cascadeCodes = NR_CASCADE[code] ?? [];
      const cascaded = cascadeCodes.length
        ? [...checklist.vendor, ...checklist.purchaser].filter((m) => cascadeCodes.includes(m.code) && m.status !== "not_required")
        : [];
      const { consequence, disclosure } = notRequiredDisclosure({
        name: entry.title,
        side,
        cascadedNames: cascaded.map((m) => m.title),
        newPurchaseType: (a.newPurchaseType as string | undefined) ?? null,
        wasComplete: entry.status === "complete",
      });

      const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
      const stateVersion = await mcp.withScope(scope, (tx) =>
        milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }),
      );
      const payloadHash = hashPayload({ code, reason: String(a.reason), newPurchaseType: (a.newPurchaseType as string | undefined) ?? null });
      const binding = { action: "set_not_required", agencyId, saleId, payloadHash, stateVersion };
      const display = {
        kind: "generic" as const,
        heading: `Mark "${entry.title}" not required`,
        rows: [
          { label: "Milestone", value: entry.title },
          { label: "Side", value: side === "vendor" ? "seller" : "buyer" },
          { label: "Reason", value: String(a.reason) },
          ...(cascaded.length ? [{ label: "Also not required", value: `${cascaded.length} dependent step(s)` }] : []),
          ...(a.newPurchaseType ? [{ label: "Purchase method", value: String(a.newPurchaseType).replace(/_/g, " ") }] : []),
          { label: "Exchange gate", value: "may open (not-required counts as satisfied)" },
        ],
        body: consequence,
        bodyLabel: "Consequence",
      };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, actor.grantId);
      const url = approvalUrl(ref);
      return out(
        `${consequence} Nothing is changed yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\nThen call set_not_required with the same arguments and this approvalRef. The approval link expires in ${Math.round(expiresInS / 60)} minutes.`,
        { approvalRef: ref, approvalUrl: url, requiresUserConfirmation: true, notRequired: disclosure },
      );
    },
  );

  server.registerTool(
    "set_not_required",
    {
      title: "Mark a milestone not required — approved",
      description:
        "Execute a user-approved not-required change through the canonical markNotRequiredWithCascade, on a bound, single-use, human-confirmed approval. The approval consume + the dependent-step cascade + any purchase-method change + the primary not-required decision commit in ONE atomic transaction; the derived side-effects (dependent unlocks, exchange-gate re-check, reminder stand-down) run immediately after commit and are self-healing. Refused if the position changed since preview (status@seq), if replayed, if the evidence-decision log is unavailable (fail-closed), or if the step is outside the application's allow-list. The prior position stays in the append-only history and the change is reversible.",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1), reason: z.string().min(1), newPurchaseType: z.enum(["mortgage", "cash_buyer", "cash_from_proceeds"]).optional(), approvalRef: z.string().min(1).describe("From preview_set_not_required (must be user-confirmed)") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const code = String(a.milestoneCode);
      const approvalRef = String(a.approvalRef);
      const checklist = (await canonicalMilestones(mcp, scope, saleId)) as Checklist | null;
      if (!checklist) return out(`No sale found for "${saleId}" within your permitted scope.`);
      const entry = [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === code);
      if (!entry) return out(`${code} is not applicable to this sale.`, { executed: false });
      if (entry.status === "not_required") return out(`"${entry.title}" is already marked not required — nothing to change.`, { executed: false, alreadyNotRequired: true });
      const side = checklist.vendor.some((m) => m.code === code) ? "vendor" : "purchaser";

      const def = await mcp.withScope(scope, (tx) => tx.milestoneDefinition.findFirst({ where: { code }, select: { id: true } }));
      if (!def) return out(`Milestone ${code} not found.`, { executed: false });
      const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
      const stateVersion = await mcp.withScope(scope, (tx) =>
        milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }),
      );
      const payloadHash = hashPayload({ code, reason: String(a.reason), newPurchaseType: (a.newPurchaseType as string | undefined) ?? null });
      const binding = { action: "set_not_required", agencyId, saleId, payloadHash, stateVersion };
      const actorName = (await mcp.readIdentity(actor.userId))?.name ?? "";
      const corr = randomUUID();
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "set_not_required", action: "set_not_required", saleId, outcome: "attempted", resultSummary: code }).catch(() => {});
      try {
        const { executeMarkNotRequiredWithApproval } = await import("@/lib/services/mcp-milestone-reverse");
        const res = await executeMarkNotRequiredWithApproval({
          ref: approvalRef,
          expected: binding,
          idempotencyKey: `notrequired:${saleId}:${code}:${approvalRef}`,
          actorUserId: actor.userId,
          actorName,
          grantId: actor.grantId,
          scope,
          transactionId: saleId,
          milestoneDefinitionId: def.id,
          reason: String(a.reason),
          purchaseType: a.newPurchaseType as ("mortgage" | "cash_buyer" | "cash_from_proceeds") | undefined,
        });
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "set_not_required", action: "set_not_required", saleId, outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : `not-required ${code}` }).catch(() => {});
        if ("replay" in res) return out(`That change was already applied — nothing changed again.`, { executed: false, duplicate: true });
        return out(
          `Marked "${entry.title}" (${side === "vendor" ? "seller" : "buyer"} side) not required. Dependent steps unlock and the exchange gate re-checks; the prior position is preserved in the append-only history and this is reversible.`,
          { executed: true, milestone: entry.title, side: side === "vendor" ? "seller" : "buyer" },
        );
      } catch (err) {
        const msg = (err as Error).message === "NOT_REQUIRED_NOT_ALLOWED"
          ? "the application only allows the survey booking steps (and searches on a cash purchase) to be marked not required"
          : (err as Error).message;
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "set_not_required", action: "set_not_required", saleId, outcome: "failed", resultSummary: msg }).catch(() => {});
        return out(`Not changed: ${msg}. If the milestone changed since you previewed, preview again.`, { executed: false });
      }
    },
  );
}
