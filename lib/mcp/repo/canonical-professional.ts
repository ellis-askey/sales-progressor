// lib/mcp/repo/canonical-professional.ts
//
// Phase 3 Batch 3A — professional (solicitor) management.
//
//   find_solicitor({query})  -> bounded directory search (firms) — canonical shared directory
//   find_solicitor({firmId})  -> that firm's handlers — canonical shared directory
//   preview_assign_solicitor  -> mints a bound approval (class C)
//   assign_solicitor          -> execute: set a side's firm + handler (restricted-role write)
//
// Directory DISCOVERY mirrors the ordinary app's agent capability (GET /api/solicitor-firms?q=
// and .../:id/handlers): a bounded, SEARCH-driven lookup of CANONICAL shared directory info
// (firm id/name; handler id/name/role) — never the agency-private CC override, recommendation
// flags, intel/turnaround stats, or transaction relationships. It runs through the canonical
// directory service (app client) because a name-search cannot be expressed as row-level
// security without a blanket all-rows SELECT (the enumeration we must not open). It requires a
// query/firmId (no unbounded enumeration) and returns minimal fields.
//
// The ASSIGN WRITE runs on the restricted tsp_mcp role (PropertyTransaction UPDATE is already
// granted + scope-guarded; the solicitor firm/handler FK references are checked by referential
// integrity, which is independent of the restricted role's SELECT grants). Class C because it
// changes the sale's chase recipient and feeds handover-readiness. The agency-income referral
// (referredFirmId/fee) is director-only in the app and is NOT exposed here.

import { z } from "zod";
import { directoryChoice, withSolicitorChoice } from "@/lib/services/professional-selection";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { createPersistentApproval, consumeAndExecute, hashPayload, recordPersistentAudit } from "@/lib/mcp/actions/persistence";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}
function agencyOf(scope: AccessScope): string {
  return scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
}

type SaleSolicitors = {
  transactionId: string;
  propertyAddress: string;
  vendorSolicitorFirmId: string | null;
  vendorSolicitorContactId: string | null;
  purchaserSolicitorFirmId: string | null;
  purchaserSolicitorContactId: string | null;
};

export function registerCanonicalProfessionalTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const agencyId = agencyOf(scope);
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };
  async function loadSaleSolicitors(saleId: string): Promise<SaleSolicitors | null> {
    return mcp.withScope(scope, async (tx) => {
      const t = await tx.propertyTransaction.findFirst({
        where: { ...scopeOwnershipWhere(scope, saleId), isDemo: false, status: { not: "draft" } },
        select: { id: true, propertyAddress: true, vendorSolicitorFirmId: true, vendorSolicitorContactId: true, purchaserSolicitorFirmId: true, purchaserSolicitorContactId: true },
      });
      if (!t) return null;
      return { transactionId: t.id, propertyAddress: t.propertyAddress, vendorSolicitorFirmId: t.vendorSolicitorFirmId, vendorSolicitorContactId: t.vendorSolicitorContactId, purchaserSolicitorFirmId: t.purchaserSolicitorFirmId, purchaserSolicitorContactId: t.purchaserSolicitorContactId };
    }).catch(() => null);
  }
  const sideVersion = (s: SaleSolicitors, side: "vendor" | "purchaser"): string =>
    side === "vendor" ? `v:${s.vendorSolicitorFirmId ?? ""}/${s.vendorSolicitorContactId ?? ""}` : `p:${s.purchaserSolicitorFirmId ?? ""}/${s.purchaserSolicitorContactId ?? ""}`;

  server.registerTool(
    "find_solicitor",
    {
      title: "Search the solicitor directory (firms + handlers)",
      description:
        "Find an existing solicitor firm or case handler in the shared professional directory, to assign to a sale. " +
        "Pass `query` (part of the firm name) to search firms; returns up to 10 matches as {firmId, name}. " +
        "Pass `firmId` to list that firm's case handlers; returns {handlerId, name, role}. " +
        "This is the same bounded typeahead the app uses; it returns only shared directory details (no private " +
        "agency CC, recommendations or stats). A firm named on a memorandum of sale can be found here even if your " +
        "agency has never used it. If no firm matches, check the name before using preview_contact_change with directory on the relevant sale.",
      inputSchema: {
        query: z.string().optional().describe("Part of the firm name to search (firm search)"),
        firmId: z.string().optional().describe("A firmId from a firm search, to list that firm's handlers"),
      },
    },
    async (a) => {
      try {
        if (a.firmId) {
          const { listSolicitorHandlersDirectory } = await import("@/lib/services/solicitor-directory");
          const handlers = await listSolicitorHandlersDirectory(String(a.firmId));
          if (!handlers.length) return out("That firm has no case handlers on record. Check the firm, then use preview_contact_change with directory to review an addition.", { handlers: [] });
          return out(`Found ${handlers.length} case handler(s) for that firm.`, { handlers: handlers.map((h) => ({ handlerId: h.id, name: h.name, role: h.role })) });
        }
        const q = a.query ? String(a.query).trim() : "";
        if (!q) return out("Provide a `query` (part of a firm name) to search, or a `firmId` to list its handlers. I do not list the whole directory.");
        const { searchSolicitorFirmsDirectory } = await import("@/lib/services/solicitor-directory");
        const firms = await searchSolicitorFirmsDirectory(q);
        if (!firms.length) return out(`No firm in the directory matches "${q}". It may not exist yet, or try a shorter/different part of the name.`, { firms: [] });
        return out(`Found ${firms.length} firm(s) matching "${q}". Use find_solicitor(firmId) to see a firm's handlers, then assign_solicitor.`, { firms: firms.map((f) => ({ firmId: f.id, name: f.name })) });
      } catch (err) {
        return out(`Could not search the directory: ${(err as Error).message}`);
      }
    },
  );

  server.registerTool(
    "preview_assign_solicitor",
    {
      title: "Preview assigning a solicitor to a side + mint an approval",
      description:
        "Show the effect of setting (or clearing) a sale's solicitor on one side WITHOUT changing anything, and mint a bound " +
        "approval the user must independently confirm. A firm MUST be assigned with a named case handler (firmId + handlerId " +
        "from find_solicitor); to clear a side, pass neither. Assigning changes who the conveyancing chase goes to and feeds " +
        "handover readiness. Nothing is changed here.",
      inputSchema: {
        saleRef: z.string().min(1),
        side: z.enum(["vendor", "purchaser"]).describe("Which side's solicitor to set"),
        firmId: z.string().optional().describe("Firm to assign (from find_solicitor). Omit (with handlerId) to CLEAR the side."),
        handlerId: z.string().optional().describe("Case handler on that firm (from find_solicitor). Required when firmId is set."),
      },
    },
    async (a) => {
      const side = String(a.side) as "vendor" | "purchaser";
      const firmId = a.firmId ? String(a.firmId) : null;
      const handlerId = a.handlerId ? String(a.handlerId) : null;
      if (firmId && !handlerId) return out("A firm must be assigned with a named case handler. Use find_solicitor(firmId) to pick a handler, then pass both firmId and handlerId.");
      const s = await loadSaleSolicitors(String(a.saleRef));
      if (!s) return out("No sale found for that saleRef within your permitted scope.");
      const label = side === "vendor" ? "seller's" : "buyer's";
      const consequence = firmId
        ? `Sets the ${label} solicitor on this sale. Future conveyancing chases for this side go to the assigned handler, and handover readiness is re-checked.`
        : `Clears the ${label} solicitor on this sale (firm and handler both removed).`;
      if (!firmId && handlerId) return out("Choose the handler’s firm as well.");
      const choice = firmId && handlerId ? await directoryChoice("solicitor", firmId, handlerId).catch(() => null) : null;
      if (firmId && !choice) return out("Choose a current case handler at this firm.");
      const payloadHash = hashPayload({ side, firmId, handlerId, choice, property: s.propertyAddress });
      const display = { kind: "generic" as const, heading: `${firmId ? "Assign" : "Clear"} the ${label} solicitor`,
        directoryReview: choice, rows: [{ label: "Property", value: s.propertyAddress },
          { label: "Side", value: side === "vendor" ? "Seller" : "Buyer" },
          { label: "Firm", value: choice?.firmName ?? "Remove firm" },
          { label: "Handler", value: choice?.personName ?? "Remove handler" }], body: consequence, bodyLabel: "Consequence" };
      const appr = await createPersistentApproval(mcp, actor.userId, { action: "assign_solicitor", agencyId, saleId: s.transactionId, payloadHash, stateVersion: sideVersion(s, side) }, display, undefined, actor.grantId);
      const url = approvalUrl(appr.ref);
      return out(`${choice ? choice.personName + " at " + choice.firmName + ". " : ""}${consequence} Nothing is changed yet.${url ? `\n[Open for approval](${url})` : ""}\nThen call assign_solicitor with the same saleRef/side/firmId/handlerId and this approvalRef.`, { approvalRef: appr.ref, approvalUrl: url, requiresUserConfirmation: true });
    },
  );

  server.registerTool(
    "assign_solicitor",
    {
      title: "Execute an approved solicitor assignment",
      description:
        "Set (or clear) a sale's solicitor on one side using an approvalRef from preview_assign_solicitor. Runs on the restricted " +
        "role, honouring the firm-needs-a-handler invariant (a firm can never be attached without a named handler). Refused if the " +
        "side's solicitor changed since preview. Idempotent.",
      inputSchema: {
        saleRef: z.string().min(1),
        side: z.enum(["vendor", "purchaser"]),
        firmId: z.string().optional(),
        handlerId: z.string().optional(),
        approvalRef: z.string().min(1),
      },
    },
    async (a) => {
      const side = String(a.side) as "vendor" | "purchaser";
      const firmId = a.firmId ? String(a.firmId) : null;
      const handlerId = a.handlerId ? String(a.handlerId) : null;
      const approvalRef = String(a.approvalRef);
      const corr = `assign_solicitor:${side}:${approvalRef}`;
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "assign_solicitor", action: side, outcome: "attempted" }).catch(() => {});
      try {
        if (firmId && !handlerId) return out("A firm must be assigned with a named case handler (firmId + handlerId).");
        const s = await loadSaleSolicitors(String(a.saleRef));
        if (!s) return out("No sale found for that saleRef within your permitted scope.");
        await withSolicitorChoice(firmId, handlerId, async (choice, directory) => {
          const payloadHash = hashPayload({ side, firmId, handlerId, choice, property: s.propertyAddress });
          const binding = { action: "assign_solicitor", agencyId, saleId: s.transactionId, payloadHash, stateVersion: sideVersion(s, side) };
          const patch = side === "vendor"
            ? { vendorSolicitorFirmId: firmId, vendorSolicitorContactId: handlerId }
            : { purchaserSolicitorFirmId: firmId, purchaserSolicitorContactId: handlerId };
          await consumeAndExecute(mcp, scope, actor.userId, { ref: approvalRef, expected: binding, idempotencyKey: `assignsol:${approvalRef}`, executingGrantId: actor.grantId }, async (tx) => {
            const { saveSolicitorsForScope } = await import("@/lib/services/professional-assign");
            await saveSolicitorsForScope(s.transactionId, patch, scope, tx, directory, { side, version: binding.stateVersion });
            await tx.outboundMessage.create({ data: { transactionId: s.transactionId, type: "internal_note", contactIds: [], content: "Solicitor details updated.", createdById: actor.userId, isAuditNote: true } });
            return { result: null, summary: `assigned ${side} solicitor` };
          });
        });
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "assign_solicitor", action: side, saleId: s.transactionId, outcome: "completed", resultSummary: firmId ? "assigned" : "cleared" }).catch(() => {});
        const label = side === "vendor" ? "seller's" : "buyer's";
        return out(firmId ? `Set the ${label} solicitor on this sale. Conveyancing chases for this side now go to the assigned handler.` : `Cleared the ${label} solicitor on this sale.`, { side, firmId, handlerId });
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "assign_solicitor", action: side, outcome: "failed" }).catch(() => {});
        return out("Not done. Check the sale, solicitor and current case handler before requesting approval again.");
      }
    },
  );

  // ─── Broker (mortgage adviser) — directory discovery + attach-only assignment ───
  // BrokerFirm is a GLOBAL shared directory (no agencyId), like SolicitorFirm. assign_broker is
  // ATTACH-ONLY (sets identity, never the agency referral fee; the fee stays director-controlled
  // in the app) and it runs on the privileged app client via consumeApprovalOnTx, because the
  // referral-ledger sync reads the global BrokerFirm + writes the Referral ledger, which the
  // restricted role is not granted (and must not be, to avoid a blanket directory grant). The
  // app-layer gate is the bound approval re-checked at execute + scopeOwnershipWhere re-applied
  // inside the service, so a cross-scope sale writes nothing.
  async function loadSaleBrokers(saleId: string): Promise<{ transactionId: string; propertyAddress: string; buyerBrokerFirmId: string | null; buyerBrokerContactId: string | null; onwardBrokerFirmId: string | null; onwardBrokerContactId: string | null } | null> {
    return mcp.withScope(scope, async (tx) => {
      const t = await tx.propertyTransaction.findFirst({
        where: { ...scopeOwnershipWhere(scope, saleId), isDemo: false, status: { not: "draft" } },
        select: { id: true, propertyAddress: true, brokerFirmId: true, brokerContactId: true, onwardBrokerFirmId: true, onwardBrokerContactId: true },
      });
      if (!t) return null;
      return { transactionId: t.id, propertyAddress: t.propertyAddress, buyerBrokerFirmId: t.brokerFirmId, buyerBrokerContactId: t.brokerContactId, onwardBrokerFirmId: t.onwardBrokerFirmId, onwardBrokerContactId: t.onwardBrokerContactId };
    }).catch(() => null);
  }
  const brokerSideVersion = (b: NonNullable<Awaited<ReturnType<typeof loadSaleBrokers>>>, side: "purchaser" | "vendor"): string =>
    side === "vendor" ? `on:${b.onwardBrokerFirmId ?? ""}/${b.onwardBrokerContactId ?? ""}` : `by:${b.buyerBrokerFirmId ?? ""}/${b.buyerBrokerContactId ?? ""}`;

  server.registerTool(
    "find_broker",
    {
      title: "Search the mortgage-broker directory (firms + advisers)",
      description:
        "Find an existing mortgage-broker firm or adviser in the shared professional directory, to attach to a sale. " +
        "Pass `query` (part of the firm name) to search firms; returns up to 10 matches as {firmId, name}. " +
        "Pass `firmId` to list that firm's advisers; returns {handlerId, name}. Shared directory details only (no " +
        "private agency CC, preferred-broker flag or fees). A firm can be found even if your agency has never used it.",
      inputSchema: {
        query: z.string().optional().describe("Part of the firm name to search (firm search)"),
        firmId: z.string().optional().describe("A firmId from a firm search, to list that firm's advisers"),
      },
    },
    async (a) => {
      try {
        if (a.firmId) {
          const { listBrokerHandlersDirectory } = await import("@/lib/services/broker-directory");
          const handlers = await listBrokerHandlersDirectory(String(a.firmId));
          if (!handlers.length) return out("That broker firm has no advisers on record. Check the firm, then use preview_contact_change with directory to review an addition.", { handlers: [] });
          return out(`Found ${handlers.length} adviser(s) for that firm.`, { handlers: handlers.map((h) => ({ handlerId: h.id, name: h.name })) });
        }
        const q = a.query ? String(a.query).trim() : "";
        if (!q) return out("Provide a `query` (part of a firm name) to search, or a `firmId` to list its advisers. I do not list the whole directory.");
        const { searchBrokerFirmsDirectory } = await import("@/lib/services/broker-directory");
        const firms = await searchBrokerFirmsDirectory(q);
        if (!firms.length) return out(`No broker firm in the directory matches "${q}". It may not exist yet.`, { firms: [] });
        return out(`Found ${firms.length} broker firm(s) matching "${q}". Use find_broker(firmId) to see its advisers, then assign_broker.`, { firms: firms.map((f) => ({ firmId: f.id, name: f.name })) });
      } catch (err) {
        return out(`Could not search the broker directory: ${(err as Error).message}`);
      }
    },
  );

  server.registerTool(
    "preview_assign_broker",
    {
      title: "Preview attaching a mortgage broker to a sale + mint an approval",
      description:
        "Show the effect of attaching a mortgage broker (buyer's broker, or the seller's onward-purchase broker) to a sale " +
        "WITHOUT changing anything, and mint a bound approval. Pass firmId + handlerId from find_broker. This sets the broker " +
        "IDENTITY only (it lights the portal broker card + enables adviser chasing); it NEVER sets or changes the agency " +
        "referral fee (that stays with a director in the app). To remove a broker, use the app. Nothing is changed here.",
      inputSchema: {
        saleRef: z.string().min(1),
        side: z.enum(["purchaser", "vendor"]).describe("purchaser = the buyer's mortgage broker; vendor = the seller's onward-purchase broker"),
        firmId: z.string().min(1).describe("Broker firm to attach (from find_broker)"),
        handlerId: z.string().min(1).describe("Adviser on that firm (from find_broker)"),
      },
    },
    async (a) => {
      const side = String(a.side) as "purchaser" | "vendor";
      const firmId = String(a.firmId);
      const handlerId = String(a.handlerId);
      const b = await loadSaleBrokers(String(a.saleRef));
      if (!b) return out("No sale found for that saleRef within your permitted scope.");
      const label = side === "vendor" ? "seller's onward broker" : "buyer's mortgage broker";
      const choice = await directoryChoice("broker", firmId, handlerId).catch(() => null);
      if (!choice) return out("Choose a current adviser at this firm.");
      const consequence = `Attaches ${choice.personName} at ${choice.firmName} as the ${label}. The broker appears on the portal and adviser chasing is enabled. The agency referral fee stays the same.`;
      const payloadHash = hashPayload({ side, firmId, handlerId, choice, property: b.propertyAddress });
      const display = { kind: "generic" as const, heading: `Attach the ${label}`, directoryReview: choice,
        rows: [{ label: "Property", value: b.propertyAddress }, { label: "Side", value: side === "vendor" ? "Seller" : "Buyer" },
          { label: "Firm", value: choice.firmName }, { label: "Adviser", value: choice.personName }], body: consequence, bodyLabel: "Consequence" };
      const appr = await createPersistentApproval(mcp, actor.userId, { action: "assign_broker", agencyId, saleId: b.transactionId, payloadHash, stateVersion: brokerSideVersion(b, side) }, display, undefined, actor.grantId);
      const url = approvalUrl(appr.ref);
      return out(`${consequence} Nothing is changed yet.${url ? `\n[Open for approval](${url})` : ""}\nThen call assign_broker with the same saleRef/side/firmId/handlerId and this approvalRef.`, { approvalRef: appr.ref, approvalUrl: url, requiresUserConfirmation: true });
    },
  );

  server.registerTool(
    "assign_broker",
    {
      title: "Execute an approved broker attachment",
      description:
        "Attach a mortgage broker to a sale using an approvalRef from preview_assign_broker. Identity only (never the fee). " +
        "Refused if the side's broker changed since preview. Idempotent.",
      inputSchema: {
        saleRef: z.string().min(1),
        side: z.enum(["purchaser", "vendor"]),
        firmId: z.string().min(1),
        handlerId: z.string().min(1),
        approvalRef: z.string().min(1),
      },
    },
    async (a) => {
      const side = String(a.side) as "purchaser" | "vendor";
      const firmId = String(a.firmId);
      const handlerId = String(a.handlerId);
      const approvalRef = String(a.approvalRef);
      const corr = `assign_broker:${side}:${approvalRef}`;
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "assign_broker", action: side, outcome: "attempted" }).catch(() => {});
      try {
        const b = await loadSaleBrokers(String(a.saleRef));
        if (!b) return out("No sale found for that saleRef within your permitted scope.");
        const choice = await directoryChoice("broker", firmId, handlerId);
        const payloadHash = hashPayload({ side, firmId, handlerId, choice, property: b.propertyAddress });
        const binding = { action: "assign_broker", agencyId, saleId: b.transactionId, payloadHash, stateVersion: brokerSideVersion(b, side) };
        const label = side === "vendor" ? "seller's onward broker" : "buyer's mortgage broker";
        const { executeBrokerAssignmentWithApproval } = await import("@/lib/services/professional-assign");
        const res = await executeBrokerAssignmentWithApproval({
          choice, ref: approvalRef, expected: binding, idempotencyKey: `assignbroker:${approvalRef}`, actorUserId: actor.userId, grantId: actor.grantId,
          transactionId: b.transactionId, data: { brokerFirmId: firmId, brokerContactId: handlerId, brokerReferralFee: null, brokerReferralFeeReceived: false }, side, scope,
          noteContent: `${side === "vendor" ? "Seller's onward broker" : "Broker referral"} details updated.`,
        });
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "assign_broker", action: side, saleId: b.transactionId, outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : "attached" }).catch(() => {});
        if ("replay" in res) return out("That broker was already attached - nothing changed.", { duplicate: true });
        return out(`Attached the ${label} to this sale (identity only; no fee changed). The broker now shows on the portal and adviser chasing is enabled.`, { side, firmId, handlerId });
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "assign_broker", action: side, outcome: "failed" }).catch(() => {});
        return out("Not done. Check the sale, broker and current adviser before requesting approval again.");
      }
    },
  );
}
