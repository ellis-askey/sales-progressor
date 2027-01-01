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
// 4B exchange/completion safeguards. D-8: reversing an exchange step corrects the sale position but
// does NOT auto-reverse billing — it raises a TSP billing adjustment request (approve/decline in the
// Command Centre); the agency/business can never approve its own adjustment.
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
import { stepReview } from "@/lib/services/mcp-step-review";

type MRow = { code: string; status: string; title: string; side: string; prerequisites: string[] };
type Checklist = { vendor: MRow[]; purchaser: MRow[] };
type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}

// Permission-aware billing disclosure for an EXECUTE response. `ba` is the PRIVILEGED summary returned by
// the canonical reversal (the request + amount were computed correctly on the executor client — the
// financial transaction is never weakened). What we DISCLOSE back must respect the CALLER's scope, so we
// re-derive describeExchangeReversalBilling on the caller's restricted client: an external-progression /
// business scope that cannot read the agency's fee gets amountKnown=false, so it is told a request was
// raised and awaits TSP review WITHOUT the confidential figure or the request id; an agency-authorised
// scope sees both. Mirrors the preview's permission-aware disclosure exactly.
async function billingDisclosureForScope(
  mcp: McpPrisma,
  scope: AccessScope,
  saleId: string,
  ba: { raised: boolean; requestId: string | null; amountPence: number; amountKnown: boolean; note: string } | null,
): Promise<{ line: string; payload: Record<string, unknown> | null }> {
  if (!ba) return { line: "", payload: null };
  const { describeExchangeReversalBilling } = await import("@/lib/services/billing-adjustment");
  const scoped = await mcp.withScope(scope, (tx) => describeExchangeReversalBilling(tx, saleId)).catch(() => null);
  if (ba.raised) {
    const amt = scoped?.amountKnown ? `£${(scoped.amountPence / 100).toFixed(2)}` : "the exchange fee";
    return {
      line: ` Reversing exchange does NOT remove the charge: a billing adjustment request for ${amt} has been created and is awaiting TSP review — a superadmin approves or declines it in the Command Centre.`,
      payload: scoped?.amountKnown
        ? { raised: true, awaitingReview: true, amountPence: ba.amountPence, requestId: ba.requestId }
        : { raised: true, awaitingReview: true },
    };
  }
  // Exchange reversed but no request (£0 net / first-outsourced-free / external ring-fence). Disclose the
  // SCOPED note ONLY; if the restricted lookup failed/was unavailable, use a generic line — NEVER the
  // privileged ba.note (which was computed on the executor client and could carry detail the caller's
  // scope is not authorised to see).
  return { line: scoped ? ` ${scoped.note}` : " Reversing exchange did not change any agency billing on this sale.", payload: { raised: false } };
}

// Milestone-code DISCLOSURE labels (which consequence text to surface) — not business logic; the
// actual billing/reopen cascade lives in the canonical services (billing-trigger EXCHANGE_CODES /
// maybeReopenCompletedTransaction). Kept in sync by the canonical-verify coverage.
const EXCHANGE_CODES = new Set(["VM19", "PM26"]);
const COMPLETION_CODES = new Set(["VM20", "PM27"]);

export function registerCanonicalMilestoneReverseTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const saleRef = { saleRef: z.string().min(1).describe("The sale id") };
  const mortgage = z.object({ offerAlreadyReceived: z.boolean() }).strict().optional()
    .describe("Only to change a cash buyer to mortgage. Ask if the offer is already in. Never infer an offer.");
  const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };

  async function resolve(saleId: string, code: string, allowed: Array<string> = ["complete"]): Promise<{ checklist: Checklist; entry: MRow; side: "vendor" | "purchaser" } | { error: string; soft?: boolean }> {
    const checklist = (await canonicalMilestones(mcp, scope, saleId)) as Checklist | null;
    if (!checklist) return { error: `No sale found for "${saleId}" within your permitted scope.` };
    const entry = [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === code);
    if (!entry) return { error: `${code} is not applicable to this sale.` };
    if (!allowed.includes(entry.status)) {
      const hint = entry.status === "not_required" && !allowed.includes("not_required")
        ? " To make a not-required step required again, use preview_reverse_milestone (it reinstates it)."
        : "";
      return { error: `"${entry.title}" is ${entry.status}, so this action does not apply.${hint}`, soft: true };
    }
    const side = checklist.vendor.some((m) => m.code === code) ? "vendor" : "purchaser";
    return { checklist, entry, side };
  }

  // Consequence-set fingerprint folded into the approval's stateVersion (correction batch 2026-12-13):
  // binds the MATERIAL consequences shown at preview (bilateral partner position, cascade/reinstate
  // set) so a change to them after approval makes the approval stale, not just the target's own seq.
  const svWith = (base: string, extras: string[]): string => [base, ...extras].join("|");
  const reviewFile = (saleId: string) => mcp.withScope(scope, tx => stepReview(tx, scope, saleId));

  server.registerTool(
    "preview_reverse_milestone",
    {
      title: "Preview reversing (un-completing) or reinstating a milestone + mint an approval",
      description:
        "To change a cash buyer to mortgage, choose one skipped PM5, PM6 or PM11 and specify mortgage.offerAlreadyReceived. False restores the three steps in order. True records them as completed. This requires separate TSP approval and sends no client email. Omit mortgage for ordinary reversals. Preview reversing a milestone through the canonical reversal, and mint a bound approval the user must confirm (you cannot approve it yourself). Two cases, same canonical operation: a COMPLETED step reverses back to incomplete; a NOT-REQUIRED step is REINSTATED (made required again, together with its not-required dependent steps). Discloses the actual consequences: dependent steps reinstated, reminders/chases cancelled plus the whole-file reminder recalculation that follows, the exchange gate re-locking, and — for an exchange step — that reversing corrects the sale position but does NOT automatically reverse billing: a billing adjustment request is submitted to TSP for review (the external £5-at-add is never affected). Completion must be reversed before exchange. Reversing only un-completes or reinstates; it never confirms exchange/completion. Nothing changes until the user approves and you call reverse_milestone.",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1).describe("The milestone code to reverse (e.g. VM7, PM14)"), reason: z.string().optional(), mortgage },
    },
    async (a) => {
      if (a.mortgage) {
        const { reviewMortgage } = await import("@/lib/services/mcp-mortgage-steps");
        return reviewMortgage({ mcp, scope, actor, baseUrl }, a, false);
      }
      const saleId = String(a.saleRef);
      const file = await reviewFile(saleId);
      if (!file) return out("Check the selected sale and your access in TSP.", { executed: false });
      const code = String(a.milestoneCode);
      // complete -> un-complete; not_required -> REINSTATE (the same canonical reversal clears the
      // not-required marking and makes the step required again; its NR_CASCADE dependants reinstate too).
      const r = await resolve(saleId, code, ["complete", "not_required"]);
      if ("error" in r) return out(`${r.error} No approval issued.`, r.soft ? { reversible: false } : undefined);
      const { checklist, entry, side } = r;
      const reinstateFromNotRequired = entry.status === "not_required";

      // D-8: an EXCHANGE reversal must carry a meaningful reason — enforced HERE, BEFORE any approval is
      // minted (not only at execution). No reason → no approval. Ordinary (non-exchange) reversals are
      // unaffected. The same guard runs again at execution (defence in depth).
      const reasonStr = a.reason ? String(a.reason).trim() : "";
      if (EXCHANGE_CODES.has(code) && !reasonStr) {
        return out("A meaningful reason is required to reverse exchange — it is recorded on the billing adjustment request sent to TSP. Ask the user why, then preview again with that reason. No approval issued.", { reasonRequired: true, requiresUserConfirmation: false });
      }
      // D-8.5: refuse reversing EXCHANGE while completion is still recorded — enforced HERE, BEFORE any
      // approval is minted (not only at execution). Same canonical guard + same [code] set as the
      // reverseMilestoneWithCascade execution call site; no bypass via the preview. No-op for non-exchange.
      {
        const { assertCompletionReversedBeforeExchange } = await import("@/lib/services/milestones");
        try {
          await mcp.withScope(scope, (tx) => assertCompletionReversedBeforeExchange(tx, saleId, [code]));
        } catch (e) {
          if ((e as Error).message === "REVERSE_COMPLETION_FIRST") {
            return out((e as { userMessage?: string }).userMessage ?? "Completion is recorded on this sale. Reverse completion first, then reverse exchange. No approval issued.", { reversible: false, requiresUserConfirmation: false });
          }
          throw e;
        }
      }
      // D-8: the ACTUAL permission-aware billing consequence for THIS sale, read on the restricted MCP
      // client so an authorised director sees the real £ figure (and a scope that cannot read it still
      // gets the consequence without the number). Mirrors the exchange-confirm describeExchangeBilling path.
      const reverseBilling = EXCHANGE_CODES.has(code)
        ? await mcp.withScope(scope, async (tx) => {
            const { describeExchangeReversalBilling } = await import("@/lib/services/billing-adjustment");
            return describeExchangeReversalBilling(tx, saleId);
          })
        : null;
      const { exchangeReversalBillingFingerprint } = await import("@/lib/services/billing-adjustment");
      const reverseBillingFp = reverseBilling ? exchangeReversalBillingFingerprint(reverseBilling) : null;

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
        reinstateFromNotRequired,
        billingNote: reverseBilling?.note ?? null,
      });

      // Bind status@seq + the reinstate-set fingerprint so a concurrent confirm/reverse OR a change to
      // the not-required dependants between preview and execute makes this approval stale (ABA),
      // recomputed by the SAME helpers the execute path uses.
      const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
      const baseSv = await mcp.withScope(scope, (tx) =>
        milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }),
      );
      const stateVersion = svWith(baseSv, ["steps:" + file.snapshot, `r:${hashPayload({ reinstated: reinstated.map((m) => m.code).sort() }).slice(0, 12)}`, ...(reverseBillingFp ? [`b:${reverseBillingFp}`] : [])]);
      const payloadHash = hashPayload({ code, reason: a.reason ? String(a.reason) : null });
      const binding = { action: "reverse_milestone", agencyId, saleId, payloadHash, stateVersion };
      if ((await reviewFile(saleId))?.snapshot !== file.snapshot) {
        return out("The file changed. Check the current buyer and steps before requesting approval.");
      }
      const display = {
        stepReview: { snapshot: file.snapshot },
        kind: "generic" as const,
        heading: `Reverse "${entry.title}"`,
        rows: [
          { label: "Property", value: file.address },
          ...(file.buyer ? [{ label: "Current buyer", value: file.buyer }] : []),
          { label: "Milestone", value: entry.title },
          { label: "Side", value: side === "vendor" ? "seller" : "buyer" },
          ...(reinstated.length ? [{ label: "Reinstates", value: reinstated.map(m => m.title).join(", ") }] : []),
          ...(code === "PM9" && file.surveyQuotes ? [{ label: "Survey quotes",
            value: file.surveyQuotes + (file.surveyQuotes === 1 ? " quote reopens" : " quotes reopen") + " for this buyer. Settled fees stay unchanged." }] : []),
          ...(reverseBilling ? [{ label: "Billing", value: reverseBilling.note }] : []),
          ...(reasonStr ? [{ label: "Reason", value: reasonStr }] : []),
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
        "For a mortgage change repeat the reviewed mortgage object exactly. Use the same sale, step and approval. Execute a user-approved milestone reversal through the canonical reverseMilestoneWithCascade, on the restricted connection's bound, single-use, human-confirmed approval. Succeeds only if the user independently approved this exact reversal; refused if the position changed since preview (status@seq), if replayed, or if the evidence-decision log is unavailable (fail-closed). Co-commits the reversal + approval atomically; the prior confirmation is preserved in the append-only history. Reversing only un-completes — it is never a way to confirm exchange/completion.",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1), approvalRef: z.string().min(1).describe("From preview_reverse_milestone (must be user-confirmed)"), reason: z.string().optional(), mortgage },
    },
    async (a) => {
      if (a.mortgage) {
        const { reviewMortgage } = await import("@/lib/services/mcp-mortgage-steps");
        return reviewMortgage({ mcp, scope, actor, baseUrl }, a, true);
      }
      const saleId = String(a.saleRef);
      const file = await reviewFile(saleId);
      if (!file) return out("Check the selected sale and your access in TSP.", { executed: false });
      const code = String(a.milestoneCode);
      const approvalRef = String(a.approvalRef);
      const r = await resolve(saleId, code, ["complete", "not_required"]);
      if ("error" in r) return out(r.error, { executed: false });
      const { checklist, entry, side } = r;
      const reinstateFromNotRequired = entry.status === "not_required";

      const def = await mcp.withScope(scope, (tx) => tx.milestoneDefinition.findFirst({ where: { code }, select: { id: true } }));
      if (!def) return out(`Milestone ${code} not found.`, { executed: false });
      const cascadeCodesX = NR_CASCADE[code] ?? [];
      const reinstatedX = cascadeCodesX.length
        ? [...checklist.vendor, ...checklist.purchaser].filter((m) => cascadeCodesX.includes(m.code) && m.status === "not_required")
        : [];
      // Mirror the preview's billing fingerprint so a material change to the disclosed financial position
      // invalidates this approval.
      const { exchangeReversalBillingFingerprint: revFpFn, describeExchangeReversalBilling: revDescFn } = await import("@/lib/services/billing-adjustment");
      const execReverseBillingFp = EXCHANGE_CODES.has(code)
        ? await mcp.withScope(scope, async (tx) => revFpFn(await revDescFn(tx, saleId)))
        : null;
      const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
      const baseSv = await mcp.withScope(scope, (tx) =>
        milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }),
      );
      const stateVersion = svWith(baseSv, ["steps:" + file.snapshot, `r:${hashPayload({ reinstated: reinstatedX.map((m) => m.code).sort() }).slice(0, 12)}`, ...(execReverseBillingFp ? [`b:${execReverseBillingFp}`] : [])]);
      const payloadHash = hashPayload({ code, reason: a.reason ? String(a.reason) : null });
      const binding = { action: "reverse_milestone", agencyId, saleId, payloadHash, stateVersion };
      const actorName = (await mcp.readIdentity(actor.userId))?.name ?? "";
      const corr = randomUUID();
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "reverse_milestone", action: "reverse_milestone", saleId, outcome: "attempted", resultSummary: code }).catch(() => {});
      try {
        // Dynamic import keeps the server-only reversal graph out of the MCP server's import graph until
        // a reversal actually executes (same discipline as confirm_milestone).
        if (EXCHANGE_CODES.has(code) && !String(a.reason ?? "").trim()) {
          return out("A meaningful reason is required to reverse exchange (recorded on the billing adjustment request sent to TSP). Ask the user why, then retry.", { executed: false, reasonRequired: true });
        }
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
        // Parity with undo_milestone: if this reversal reversed an exchange step, CONFIRM the billing
        // consequence — permission-aware (figure/request id only for an agency-authorised scope). `ba` is
        // null for the NR-reinstate / non-exchange reversal, so the line is empty.
        const { line: revBillingLine, payload: revBillingPayload } = await billingDisclosureForScope(mcp, scope, saleId, res.billingAdjustment);
        return out(
          (reinstateFromNotRequired
            ? `Made "${entry.title}" (${side === "vendor" ? "seller" : "buyer"} side) required again${reinstatedX.length ? `, together with ${reinstatedX.length} dependent step${reinstatedX.length === 1 ? "" : "s"} (${reinstatedX.map((m) => m.title).join("; ")})` : ""}. It returns to the checklist and client portal as outstanding; the prior not-required decision is preserved in the append-only history.`
            : `Reversed "${entry.title}" (${side === "vendor" ? "seller" : "buyer"} side) back to incomplete. The prior confirmation is preserved in the append-only history; a new reversal decision was recorded.`) + revBillingLine,
          { executed: true, milestone: entry.title, side: side === "vendor" ? "seller" : "buyer", reinstated: reinstateFromNotRequired, billingAdjustment: revBillingPayload },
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
        "Preview undoing a COMPLETED milestone through the canonical undo (getUndoImpact + executeUndoMilestone) and mint a bound approval the user must confirm (you cannot approve it yourself). Undo differs from reverse_milestone: it also undoes the bilateral counterpart (exchange/completion pairs move together) and offers two canonical modes — cascade (downstream completed steps reverse too) or target_only (they stay complete, flagged out-of-order). Discloses the actual downstream list and before/after progress from the canonical projection, reminders/chases cancelled, gate re-lock, and — for an exchange step — that reversing corrects the sale position but does NOT auto-reverse billing (a billing adjustment request goes to TSP for review; the external £5-at-add is never affected; completion must be reversed before exchange). Nothing changes until approved and undo_milestone is called.",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1), ...modeArg, reason: z.string().optional().describe("Why you are reversing (MANDATORY for exchange/completion — recorded on the billing adjustment request and audit)") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const file = await reviewFile(saleId);
      if (!file) return out("Check the selected sale and your access in TSP.", { executed: false });
      const code = String(a.milestoneCode);
      const mode = String(a.mode) as "target_only" | "cascade";
      const reasonStr = a.reason ? String(a.reason).trim() : "";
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
      const partnerEntry = partnerCode ? [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === partnerCode) ?? null : null;
      const partnerName = partnerCode ? (partnerEntry?.title ?? partnerCode) : null;
      const partnerAlreadyIncomplete = !!partnerEntry && partnerEntry.status !== "complete" && partnerEntry.status !== "not_required";

      // Undo moves the bilateral exchange pair together, so EITHER side being an exchange code makes this
      // an exchange reversal — AND, in CASCADE mode, a DOWNSTREAM exchange step reversing with it (an
      // indirect cascade reversal) counts too, because raiseExchangeReversalAdjustment keys on the full set.
      const isExchangeUndo = EXCHANGE_CODES.has(code)
        || (partnerCode ? EXCHANGE_CODES.has(partnerCode) : false)
        || (mode === "cascade" && impact.cascade.some((x) => EXCHANGE_CODES.has(x.code)));
      // D-8: refuse an exchange reversal with no meaningful reason BEFORE minting any approval. Ordinary
      // (non-exchange) undos are unaffected. Execution enforces the same again (defence in depth).
      if (isExchangeUndo && !reasonStr) {
        return out("A meaningful reason is required to reverse exchange — it is recorded on the billing adjustment request sent to TSP. Ask the user why, then preview again with that reason. No approval issued.", { reasonRequired: true, requiresUserConfirmation: false });
      }
      // D-8.5: refuse reversing EXCHANGE while completion is still recorded — enforced HERE, BEFORE any
      // approval is minted (not only at execution). Same canonical guard + same [target, bilateral partner]
      // set as the executeUndoMilestone call site; fires in cascade mode too (the target/partner check is
      // mode-independent). No bypass via the preview. No-op for a non-exchange undo.
      {
        const { assertCompletionReversedBeforeExchange } = await import("@/lib/services/milestones");
        try {
          await mcp.withScope(scope, (tx) => assertCompletionReversedBeforeExchange(tx, saleId, [code, partnerCode].filter(Boolean) as string[]));
        } catch (e) {
          if ((e as Error).message === "REVERSE_COMPLETION_FIRST") {
            return out((e as { userMessage?: string }).userMessage ?? "Completion is recorded on this sale. Reverse completion first, then reverse exchange. No approval issued.", { undoable: false, requiresUserConfirmation: false });
          }
          throw e;
        }
      }
      // D-8: actual permission-aware billing consequence for THIS sale (restricted read client) + its
      // fingerprint, bound into stateVersion so a material change to the disclosed financial position
      // (net fee moves / charge cleared) invalidates the approval just like a milestone-position change.
      const undoBilling = isExchangeUndo
        ? await mcp.withScope(scope, async (tx) => {
            const { describeExchangeReversalBilling } = await import("@/lib/services/billing-adjustment");
            return describeExchangeReversalBilling(tx, saleId);
          })
        : null;
      const { exchangeReversalBillingFingerprint } = await import("@/lib/services/billing-adjustment");
      const undoBillingFp = undoBilling ? exchangeReversalBillingFingerprint(undoBilling) : null;

      const { consequence, disclosure } = undoMilestoneDisclosure({
        name: entry.title,
        side,
        partnerName,
        partnerAlreadyIncomplete,
        mode,
        cascadeNames: impact.cascade.map((c) => c.name),
        currentPercent: impact.currentPercent,
        targetOnlyPercent: impact.targetOnlyPercent,
        cascadePercent: impact.cascadePercent,
        isExchangeCode: isExchangeUndo,
        isCompletionCode: COMPLETION_CODES.has(code) || (partnerCode ? COMPLETION_CODES.has(partnerCode) : false),
        billingNote: undoBilling?.note ?? null,
      });

      // Compound stateVersion (2026-12-13): target status@seq + the bilateral partner's status@seq +
      // the canonical cascade-set fingerprint — so a material change to the partner or the downstream
      // consequences after approval refuses execution as stale, not just a change to the target itself.
      const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
      const partnerSide = partnerEntry ? (checklist.vendor.some((m) => m.code === partnerCode) ? "vendor" : "purchaser") : null;
      const stateVersion = await mcp.withScope(scope, async (tx) => {
        const t = await milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status });
        const pSv = partnerEntry && partnerCode && partnerSide
          ? await milestoneConfirmStateVersion(tx, { agencyId, side: partnerSide, transactionId: saleId, code: partnerCode, status: partnerEntry.status })
          : "none";
        return svWith(t, ["steps:" + file.snapshot, `p:${pSv}`, `c:${hashPayload({ cascade: impact.cascade.map((x) => x.code).sort() }).slice(0, 12)}`, ...(undoBillingFp ? [`b:${undoBillingFp}`] : [])]);
      });
      // D-8: bind the reason into the approval payload so a no-reason approval can NEVER be executed with
      // a reason (and vice-versa) — the exact reason the user confirmed is what execution must supply.
      const payloadHash = hashPayload({ code, mode, reason: reasonStr || null });
      const binding = { action: "undo_milestone", agencyId, saleId, payloadHash, stateVersion };
      if ((await reviewFile(saleId))?.snapshot !== file.snapshot) {
        return out("The file changed. Check the current buyer and steps before requesting approval.");
      }
      const display = {
        stepReview: { snapshot: file.snapshot },
        kind: "generic" as const,
        heading: `Undo "${entry.title}"${partnerName ? ` (+ "${partnerName}")` : ""}`,
        rows: [
          { label: "Property", value: file.address },
          ...(file.buyer ? [{ label: "Current buyer", value: file.buyer }] : []),
          { label: "Milestone", value: entry.title },
          ...(partnerName ? [{ label: "Bilateral partner", value: partnerName }] : []),
          { label: "Mode", value: mode === "cascade" ? `cascade (${impact.cascade.length} downstream reverse)` : `target-only (${impact.cascade.length} downstream flagged out-of-order)` },
          ...(impact.cascade.length ? [{ label: mode === "cascade" ? "Also undo" : "Keep completed", value: impact.cascade.map(m => m.name).join(", ") }] : []),
          ...(file.surveyQuotes && (code === "PM9" || (mode === "cascade" && impact.cascade.some(m => m.code === "PM9")))
            ? [{ label: "Survey quotes", value: file.surveyQuotes + (file.surveyQuotes === 1 ? " quote reopens" : " quotes reopen") + " for this buyer. Settled fees stay unchanged." }] : []),
          { label: "Progress", value: `${impact.currentPercent}% -> ${mode === "cascade" ? impact.cascadePercent : impact.targetOnlyPercent}%` },
          ...(undoBilling ? [{ label: "Billing", value: undoBilling.note }] : []),
          ...(reasonStr ? [{ label: "Reason", value: reasonStr }] : []),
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
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1), ...modeArg, reason: z.string().optional().describe("Why you are reversing (MANDATORY for exchange/completion — recorded on the billing adjustment request and audit)"), approvalRef: z.string().min(1).describe("From preview_undo_milestone (must be user-confirmed)") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const file = await reviewFile(saleId);
      if (!file) return out("Check the selected sale and your access in TSP.", { executed: false });
      const code = String(a.milestoneCode);
      const mode = String(a.mode) as "target_only" | "cascade";
      const approvalRef = String(a.approvalRef);
      const reasonStr = a.reason ? String(a.reason).trim() : "";
      // D-8: reversing exchange raises a TSP billing adjustment request — a meaningful reason is
      // mandatory (recorded on the request + audit), enforced INDEPENDENTLY at execution. Ask the user; never invent one.
      if (EXCHANGE_CODES.has(code) && !reasonStr) {
        return out("A meaningful reason is required to reverse exchange (it is recorded on the billing adjustment request sent to TSP). Ask the user why, then retry with that reason.", { executed: false, reasonRequired: true });
      }
      const r = await resolve(saleId, code);
      if ("error" in r) return out(r.error, { executed: false });
      const { checklist, entry, side } = r;

      const def = await mcp.withScope(scope, (tx) => tx.milestoneDefinition.findFirst({ where: { code }, select: { id: true } }));
      if (!def) return out(`Milestone ${code} not found.`, { executed: false });
      const { getUndoImpact: undoImpactFn, BILATERAL_UNDO_PAIRS: PAIRS } = await import("@/lib/services/milestones");
      const impactX = await undoImpactFn(saleId, def.id);
      const partnerCodeX = PAIRS[code] ?? null;
      const partnerEntryX = partnerCodeX ? [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === partnerCodeX) ?? null : null;
      const partnerSideX = partnerEntryX ? (checklist.vendor.some((m) => m.code === partnerCodeX) ? "vendor" : "purchaser") : null;
      // Mirror the preview's cascade-aware exchange determination + billing fingerprint so the bound
      // stateVersion matches — and goes stale if the financial position moved since approval.
      const isExchangeUndoX = EXCHANGE_CODES.has(code)
        || (partnerCodeX ? EXCHANGE_CODES.has(partnerCodeX) : false)
        || (mode === "cascade" && impactX.cascade.some((x) => EXCHANGE_CODES.has(x.code)));
      const { exchangeReversalBillingFingerprint: undoFpFn, describeExchangeReversalBilling: undoDescFn } = await import("@/lib/services/billing-adjustment");
      const execUndoBillingFp = isExchangeUndoX
        ? await mcp.withScope(scope, async (tx) => undoFpFn(await undoDescFn(tx, saleId)))
        : null;
      const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
      const stateVersion = await mcp.withScope(scope, async (tx) => {
        const t = await milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status });
        const pSv = partnerEntryX && partnerCodeX && partnerSideX
          ? await milestoneConfirmStateVersion(tx, { agencyId, side: partnerSideX, transactionId: saleId, code: partnerCodeX, status: partnerEntryX.status })
          : "none";
        return svWith(t, ["steps:" + file.snapshot, `p:${pSv}`, `c:${hashPayload({ cascade: impactX.cascade.map((x) => x.code).sort() }).slice(0, 12)}`, ...(execUndoBillingFp ? [`b:${execUndoBillingFp}`] : [])]);
      });
      // Must MATCH the preview binding exactly (reason included), so a no-reason approval can never be
      // consumed by a reason-bearing execution — invalidating the two approvals minted under the old
      // (reason-free) preview as well.
      const payloadHash = hashPayload({ code, mode, reason: reasonStr || null });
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
          reason: a.reason ? String(a.reason) : undefined,
        });
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "undo_milestone", action: "undo_milestone", saleId, outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : `undone ${code} (${mode})` }).catch(() => {});
        if ("replay" in res) return out(`That undo was already applied — nothing changed again.`, { executed: false, duplicate: true });
        // CONFIRM the financial consequence that actually occurred (F-4B execution-disclosure gap) — but
        // PERMISSION-AWARE: the figure + request id are disclosed only to a scope authorised to see the
        // agency's fee (billingDisclosureForScope re-derives on the caller's restricted client).
        const { line: undoBillingLine, payload: undoBillingPayload } = await billingDisclosureForScope(mcp, scope, saleId, res.billingAdjustment);
        return out(
          `Undone "${entry.title}" (${side === "vendor" ? "seller" : "buyer"} side, ${mode === "cascade" ? "with its downstream cascade" : "target only"}). Every prior confirmation is preserved in the append-only history.${undoBillingLine}`,
          { executed: true, milestone: entry.title, mode, billingAdjustment: undoBillingPayload },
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
        "Preview marking a milestone NOT REQUIRED through the canonical markNotRequiredWithCascade, and mint a bound approval the user must confirm (you cannot approve it yourself). The application's own rule (enforced here AND at execution): PM9 'buyer has booked their private survey' (its dependent PM10 'survey report' goes not-required with it) and PM24 'buyer has transferred the deposit' (legitimate when no separate deposit is transferred — e.g. the buyer's funds are locked in the equity or proceeds of a related sale; a progressor judgment, recorded in the reason) can be marked not required on ANY purchase method; PM8 'searches ordered' (its dependent PM13 goes with it) only on a cash purchase. cash_from_proceeds files auto-skip PM24/PM5/PM6/PM11 separately at configuration level. Anything else is refused — marking other steps not-required would overstate progress. Not-required counts as SATISFIED: dependent steps unlock and the exchange gate may OPEN, so the disclosures state that explicitly. Optionally change the purchase method in the same action. This changes applicability — it is not a reversal; use preview_reverse_milestone to un-complete a step (or to reinstate a not-required one). Nothing changes until approved and set_not_required is called.",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1), reason: z.string().min(1).describe("The USER'S stated reason why the step is not required (MANDATORY, recorded on the decision and audit trail). Ask the user for it — NEVER invent a reason or assume e.g. that no separate deposit transfer is needed."), newPurchaseType: z.enum(["mortgage", "cash_buyer", "cash_from_proceeds"]).optional() },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const file = await reviewFile(saleId);
      if (!file) return out("Check the selected sale and your access in TSP.", { executed: false });
      const code = String(a.milestoneCode);
      // Mandatory meaningful reason (founder decision 2026-12-13) — enforced here, at execution, AND
      // in the shared canonical service. The reason must come from the user; never invented.
      if (!String(a.reason ?? "").trim()) {
        return out("A meaningful reason is required to mark a step not required. Ask the user WHY (e.g. for the deposit step: how the deposit is funded) and pass their reason — do not invent one. No approval issued.", { allowed: false, reasonRequired: true });
      }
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
        return out(`"${entry.title}" cannot be marked not required — the application allows this only for the survey booking step (PM9, with its survey-report dependent), the buyer deposit step (PM24, when no separate deposit is transferred — e.g. funded from a related sale's equity or proceeds), and searches (PM8) on a cash purchase. Marking anything else not-required would overstate progress. No approval issued.`, { allowed: false, eligible: ["PM9", "PM24", "PM8 (cash files only)"] });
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
      const baseSv = await mcp.withScope(scope, (tx) =>
        milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }),
      );
      const stateVersion = svWith(baseSv, ["steps:" + file.snapshot, `c:${hashPayload({ cascaded: cascaded.map((m) => m.code).sort() }).slice(0, 12)}`]);
      const payloadHash = hashPayload({ code, reason: String(a.reason), newPurchaseType: (a.newPurchaseType as string | undefined) ?? null });
      const binding = { action: "set_not_required", agencyId, saleId, payloadHash, stateVersion };
      if ((await reviewFile(saleId))?.snapshot !== file.snapshot) {
        return out("The file changed. Check the current buyer and steps before requesting approval.");
      }
      const display = {
        stepReview: { snapshot: file.snapshot },
        kind: "generic" as const,
        heading: `Mark "${entry.title}" not required`,
        rows: [
          { label: "Property", value: file.address },
          ...(file.buyer ? [{ label: "Current buyer", value: file.buyer }] : []),
          { label: "Milestone", value: entry.title },
          { label: "Side", value: side === "vendor" ? "seller" : "buyer" },
          { label: "Reason", value: String(a.reason) },
          ...(cascaded.length ? [{ label: "Also not required", value: cascaded.map(m => m.title).join(", ") }] : []),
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
        "Execute a user-approved not-required change through the canonical markNotRequiredWithCascade, on a bound, single-use, human-confirmed approval. The approval consume + the dependent-step cascade (PM9->PM10, PM8->PM13) + any purchase-method change + the primary not-required decision commit in ONE atomic transaction; derived side-effects (dependent unlocks, gate re-check, the whole-file reminder recalculation — which may also CREATE or reactivate reminders/chases for other outstanding steps) follow immediately after commit, and the response reports the OBSERVED reminder/chase delta. Refused if the position or its cascade set changed since preview (compound stateVersion), if replayed, if the evidence-decision log is unavailable (fail-closed), or if the step is outside the application's rule (PM9; PM24 — no separate deposit transferred; PM8 on cash files). The prior position stays in the append-only history and is reversible via preview_reverse_milestone.",
      inputSchema: { ...saleRef, milestoneCode: z.string().min(1), reason: z.string().min(1), newPurchaseType: z.enum(["mortgage", "cash_buyer", "cash_from_proceeds"]).optional(), approvalRef: z.string().min(1).describe("From preview_set_not_required (must be user-confirmed)") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const file = await reviewFile(saleId);
      if (!file) return out("Check the selected sale and your access in TSP.", { executed: false });
      const code = String(a.milestoneCode);
      const approvalRef = String(a.approvalRef);
      if (!String(a.reason ?? "").trim()) {
        return out("A meaningful reason is required (the same one the user approved). Nothing was changed.", { executed: false, reasonRequired: true });
      }
      const checklist = (await canonicalMilestones(mcp, scope, saleId)) as Checklist | null;
      if (!checklist) return out(`No sale found for "${saleId}" within your permitted scope.`);
      const entry = [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === code);
      if (!entry) return out(`${code} is not applicable to this sale.`, { executed: false });
      if (entry.status === "not_required") return out(`"${entry.title}" is already marked not required — nothing to change.`, { executed: false, alreadyNotRequired: true });
      const side = checklist.vendor.some((m) => m.code === code) ? "vendor" : "purchaser";

      const def = await mcp.withScope(scope, (tx) => tx.milestoneDefinition.findFirst({ where: { code }, select: { id: true } }));
      if (!def) return out(`Milestone ${code} not found.`, { executed: false });
      const cascadeCodesN = NR_CASCADE[code] ?? [];
      const cascadedN = cascadeCodesN.length
        ? [...checklist.vendor, ...checklist.purchaser].filter((m) => cascadeCodesN.includes(m.code) && m.status !== "not_required")
        : [];
      const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
      const baseSv = await mcp.withScope(scope, (tx) =>
        milestoneConfirmStateVersion(tx, { agencyId, side, transactionId: saleId, code, status: entry.status }),
      );
      const stateVersion = svWith(baseSv, ["steps:" + file.snapshot, `c:${hashPayload({ cascaded: cascadedN.map((m) => m.code).sort() }).slice(0, 12)}`]);
      const payloadHash = hashPayload({ code, reason: String(a.reason), newPurchaseType: (a.newPurchaseType as string | undefined) ?? null });
      const binding = { action: "set_not_required", agencyId, saleId, payloadHash, stateVersion };
      // Snapshot reminder/chase counts BEFORE executing so the response reports the ACTUAL observed
      // recalculation delta (created/reactivated/cancelled), never a guess (correction batch, F5).
      const remindersBefore = await mcp.withScope(scope, async (tx) => ({
        reminders: await tx.reminderLog.count({ where: { transactionId: saleId, status: "active" } }),
        chases: await tx.chaseTask.count({ where: { transactionId: saleId, status: "pending" } }),
      })).catch(() => null);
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
        // Observed recalculation delta (actual, post-commit): active reminders + pending chases now
        // vs before. The engine may CREATE reminders/chases for other outstanding steps as part of
        // its whole-file re-evaluation — report what actually happened.
        const remindersAfter = await mcp.withScope(scope, async (tx) => ({
          reminders: await tx.reminderLog.count({ where: { transactionId: saleId, status: "active" } }),
          chases: await tx.chaseTask.count({ where: { transactionId: saleId, status: "pending" } }),
        })).catch(() => null);
        const delta = remindersBefore && remindersAfter
          ? { activeReminders: `${remindersBefore.reminders} -> ${remindersAfter.reminders}`, pendingChases: `${remindersBefore.chases} -> ${remindersAfter.chases}` }
          : null;
        const deltaLine = delta
          ? ` Reminder recalculation (observed): active reminders ${delta.activeReminders}, pending chases ${delta.pendingChases} — the engine re-evaluated the whole file, so items for other outstanding steps may have been created or reactivated.`
          : "";
        return out(
          `Marked "${entry.title}" (${side === "vendor" ? "seller" : "buyer"} side) not required${cascadedN.length ? `, together with its dependent step${cascadedN.length === 1 ? "" : "s"} (${cascadedN.map((m) => m.title).join("; ")})` : ""}. Dependent steps unlock and the exchange gate re-checks; the prior position is preserved in the append-only history and this is reversible (preview_reverse_milestone reinstates it).${deltaLine}`,
          { executed: true, milestone: entry.title, side: side === "vendor" ? "seller" : "buyer", cascadedNotRequired: cascadedN.map((m) => m.title), observedRecalc: delta },
        );
      } catch (err) {
        const rawMsg = (err as Error).message;
        const msg = rawMsg === "NOT_REQUIRED_NOT_ALLOWED"
          ? "the application allows not-required only for the survey booking step (PM9), the buyer deposit step (PM24 — when no separate deposit is transferred, e.g. funded from a related sale's equity or proceeds), and searches (PM8) on a cash purchase"
          : rawMsg === "NOT_REQUIRED_REASON_REQUIRED"
            ? "a meaningful reason is required — ask the user why the step is not required"
            : rawMsg;
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "set_not_required", action: "set_not_required", saleId, outcome: "failed", resultSummary: msg }).catch(() => {});
        return out(`Not changed: ${msg}. If the milestone changed since you previewed, preview again.`, { executed: false });
      }
    },
  );
}
