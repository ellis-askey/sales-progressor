// lib/mcp/repo/canonical-sale.ts
//
// Phase 3 Batch 3E — sale creation (class C).
//
//   preview_create_sale  -> mandatory duplicate scan + readiness + billing disclosure; mint approval
//   create_sale          -> execute via the canonical createSaleFlow with the approval consumed
//                           ATOMICALLY with the core insert (lib/services/mcp-sale.ts)
//
// Two create modes, both on the SAME canonical createSaleFlow + the SAME coreTxHook atomic-approval:
//   • SELF-MANAGED (agency scope): an agency director/negotiator creates their own agency's file.
//     No per-sale charge at add, no client introduction email. No external money, no external send.
//   • OUTSOURCED / external-business (business scope): a progression-business owner creates a file
//     FOR one of their client agencies (clientAgencyId). This stamps the £5-at-add per-sale charge
//     (a DB billing record co-committed with the file, NOT a Stripe call) and would fire the
//     white-labelled buyer/seller introduction email. The MCP path governs that email under the
//     delivery-intercept story (held on staging, dispatched only on production-live); the file +
//     the £5 record persist regardless. All canonical billing gates (card on file, dunning block,
//     client-link, fee set) are inherited from createSaleFlow — the MCP path calls the same code.
//
// Reads run on the RESTRICTED role; the write runs the canonical createSaleFlow on the app client via
// the bridge, so this file never imports @/lib/prisma.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import { createPersistentApproval, hashPayload, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}
const CREATE_STATE = "create-sale-v1";
const dnorm = (a: string) => a.toLowerCase().replace(/\s+/g, " ").trim();

const tenureEnum = z.enum(["freehold", "leasehold"]);
const purchaseTypeEnum = z.enum(["mortgage", "cash_buyer", "cash_from_proceeds"]);

export function registerCanonicalSaleTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  // Mode: agency scope creates a SELF-MANAGED agency file; business scope creates an OUTSOURCED
  // file for a client agency (the external-business variant). Platform/all/assigned scopes don't
  // create here (admin migration imports are a separate, non-MCP path).
  const mode: "self_managed" | "outsourced" | null = scope.kind === "agency" ? "self_managed" : scope.kind === "business" ? "outsourced" : null;
  const ownAgencyId = scope.kind === "agency" ? scope.agencyIds[0] : "";
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };

  // Resolve the EFFECTIVE (file-owning) agency for a request. Self-managed: the actor's own agency.
  // Outsourced: the clientAgencyId arg (the client the business is creating the file for).
  function effectiveAgency(a: Record<string, unknown>): { agencyId: string } | { error: string } {
    if (mode === "self_managed") return ownAgencyId ? { agencyId: ownAgencyId } : { error: "Your agency could not be resolved." };
    const cid = a.clientAgencyId ? String(a.clientAgencyId) : "";
    if (!cid) return { error: "For an outsourced create, give the clientAgencyId of the client agency this sale is for." };
    return { agencyId: cid };
  }

  // Active-client eligibility (the SAME rule createSaleFlow enforces at execute): for an outsourced
  // create the clientAgencyId MUST be an ACTIVE client of the business WITH a rate card set. Surface
  // it at preview via the canonical getClientAgenciesForBusiness so we never mint an approval for a
  // client the flow would reject ("that chosen agency must be one of your clients"). Returns null when
  // eligible, else a clear refusal. Bridge read (ProgressionBusinessClient isn't granted to tsp_mcp).
  async function outsourcedClientCheck(clientAgencyId: string): Promise<string | null> {
    if (mode !== "outsourced") return null;
    const ownBusinessId = scope.kind === "business" ? scope.businessId : "";
    if (!ownBusinessId) return "Your progression business could not be resolved.";
    const { getClientAgenciesForBusiness } = await import("@/lib/services/progression-clients");
    const clients = await getClientAgenciesForBusiness(ownBusinessId).catch(() => [] as Array<{ id: string; name: string; feeSet: boolean }>);
    const match = clients.find((c) => c.id === clientAgencyId);
    if (!match) return "That agency isn't one of your active client agencies. Use list_client_agencies to see the clients you can create sales for.";
    if (!match.feeSet) return `${match.name} has no rate card set yet, so a sale can't be created for it. Set its rate in the app first.`;
    return null;
  }

  // The mandatory duplicate scan (restricted role, scoped to the EFFECTIVE agency, normalised compare)
  // — the same active/on_hold/withdrawn semantics the canonical new-sale flow uses. Returns the match.
  async function duplicateScan(effAgencyId: string, normAddress: string): Promise<{ duplicateId: string | null }> {
    const rows = await mcp.withScope(scope, (tx) => tx.propertyTransaction.findMany({ where: { AND: [scopeTransactionWhere(scope), { agencyId: effAgencyId }, { status: { in: ["active", "on_hold", "withdrawn"] } }] }, select: { id: true, propertyAddress: true } })).catch(() => []);
    const hit = rows.find((r) => dnorm(r.propertyAddress) === normAddress);
    return { duplicateId: hit?.id ?? null };
  }

  // Build the createSaleFlow input from the tool args, per mode.
  function buildInput(a: Record<string, unknown>, forceCreate: boolean, effAgencyId: string) {
    const contacts: Array<{ name: string; roleType: "vendor" | "purchaser"; email?: string; phone?: string }> = [];
    if (a.vendorName) contacts.push({ name: String(a.vendorName), roleType: "vendor", email: a.vendorEmail ? String(a.vendorEmail) : undefined, phone: a.vendorPhone ? String(a.vendorPhone) : undefined });
    if (a.purchaserName) contacts.push({ name: String(a.purchaserName), roleType: "purchaser", email: a.purchaserEmail ? String(a.purchaserEmail) : undefined, phone: a.purchaserPhone ? String(a.purchaserPhone) : undefined });
    const base = {
      propertyAddress: String(a.propertyAddress),
      // The tool arg is in POUNDS (what the user says: "£425,000" -> 425000); the canonical
      // createSaleFlow + the whole app store purchasePrice in PENCE (savePriceAction divides by 100
      // to display). Convert here or the file persists at 1/100th the agreed price.
      purchasePrice: a.purchasePrice != null ? Math.round(Number(a.purchasePrice) * 100) : null,
      tenure: a.tenure as "freehold" | "leasehold",
      purchaseType: a.purchaseType as "mortgage" | "cash_buyer" | "cash_from_proceeds",
      notes: null,
      contacts,
      vendorSolicitorFirmId: null, vendorSolicitorContactId: null, purchaserSolicitorFirmId: null, purchaserSolicitorContactId: null,
      forceCreate,
    };
    // Outsourced: the business creates FOR a client agency (clientCreate path → progressor + £5-at-add).
    if (mode === "outsourced") return { ...base, progressedBy: "progressor" as const, clientAgencyId: effAgencyId };
    return { ...base, progressedBy: "agent" as const }; // self-managed
  }
  const payloadHashOf = (effAgencyId: string, normAddress: string, a: Record<string, unknown>, forceCreate: boolean, duplicateId: string | null) =>
    hashPayload({ mode, effAgencyId, normAddress, purchasePrice: a.purchasePrice ?? null, tenure: a.tenure, purchaseType: a.purchaseType, vendorName: a.vendorName ?? null, vendorEmail: a.vendorEmail ?? null, purchaserName: a.purchaserName ?? null, purchaserEmail: a.purchaserEmail ?? null, forceCreate, duplicateId });

  const saleArgs = {
    propertyAddress: z.string().min(1).describe("Full property address"),
    purchasePrice: z.number().optional().describe("Agreed price in pounds (optional)"),
    tenure: tenureEnum,
    purchaseType: purchaseTypeEnum.describe("mortgage | cash_buyer | cash_from_proceeds"),
    vendorName: z.string().optional().describe("Seller's name (a principal contact)"),
    vendorEmail: z.string().optional(),
    vendorPhone: z.string().optional(),
    purchaserName: z.string().optional().describe("Buyer's name (a principal contact)"),
    purchaserEmail: z.string().optional(),
    purchaserPhone: z.string().optional(),
    clientAgencyId: z.string().optional().describe("Outsourced create ONLY (progression-business users): the client agency id this sale is for. Ignored for a self-managed agency create."),
  };

  const billingText = (m: "self_managed" | "outsourced"): string =>
    m === "outsourced"
      ? "Outsourced file for your client: your progression business is charged the £5 per-sale fee AT ADD. That is a billing record co-committed with the file (not a card charge taken here). SEPARATELY, the agency's progression fee is charged AT EXCHANGE (not now) per that file's service type — nothing further is taken on create. A white-labelled introduction email is sent to the buyer and seller; on this environment that email is HELD (not delivered) while the file and the £5 record still persist."
      : "Self-managed agency file: NO per-sale charge at add, and NO client introduction email is sent on create. Any agency progression fee (e.g. a flat per-exchange fee where the plan sets one) is charged AT EXCHANGE, not on create — nothing is billed now.";

  server.registerTool(
    "preview_create_sale",
    {
      title: "Preview creating a new sale + mint an approval",
      description:
        "Preview creating a new sale and mint a bound approval the user must confirm. Runs the MANDATORY duplicate check (an existing active/on-hold/withdrawn file at the same address is surfaced, NOT silently skipped) and discloses the billing + communication consequences. Agency users create a SELF-MANAGED sale (no per-sale charge, no client intro email). Progression-business users create an OUTSOURCED sale for a client agency (pass clientAgencyId): this records the £5 per-sale charge at add and would send a white-labelled buyer/seller intro email (HELD on staging). If a duplicate exists you must decide: re-preview with confirmDuplicate:true to create anyway (binds that specific existing file), or add the new buyer to the existing file in the app. Nothing is created here.",
      inputSchema: { ...saleArgs, confirmDuplicate: z.boolean().optional().describe("Set true ONLY to deliberately create despite an existing file at this address (binds that specific duplicate)") },
    },
    async (a) => {
      if (!mode) return out("create_sale is for agency users (self-managed) or progression-business users (outsourced, for a client). No approval issued.");
      // Eligibility pre-check (the gate the canonical createSaleFlow enforces at EXECUTE): an
      // outsourced create-for-client needs the progression-businesses feature enabled. Surface it
      // HERE so we never mint an approval for a create the flow would then reject with
      // "Progression businesses are not enabled" (which stranded an already-approved request).
      if (mode === "outsourced" && !progressionBusinessesEnabled()) return out("Outsourced sale creation (creating a file for a client agency) isn't enabled on this environment yet. No approval issued.");
      const eff = effectiveAgency(a as Record<string, unknown>);
      if ("error" in eff) return out(`${eff.error} No approval issued.`);
      const effAgencyId = eff.agencyId;
      const clientErr = await outsourcedClientCheck(effAgencyId);
      if (clientErr) return out(`${clientErr} No approval issued.`);
      const normAddress = dnorm(String(a.propertyAddress));
      const forceCreate = !!a.confirmDuplicate;
      const { duplicateId } = await duplicateScan(effAgencyId, normAddress);
      if (duplicateId && !forceCreate) {
        return out(`A file already exists at this address (${a.propertyAddress}). This would be a DUPLICATE. Decide: to add the new buyer onto that existing file, use the app; to create a SEPARATE new sale anyway, call preview_create_sale again with confirmDuplicate:true. No approval issued.`, { duplicate: true, duplicateId });
      }
      const haveVendor = !!a.vendorName, havePurchaser = !!a.purchaserName;
      const payloadHash = payloadHashOf(effAgencyId, normAddress, a as Record<string, unknown>, forceCreate, duplicateId);
      const billing = billingText(mode);
      const serviceLabel = mode === "outsourced" ? "outsourced (your progression business progresses it)" : "self-managed";
      // §2a — disclose price, the client agency + progression business, and who will own/progress the
      // file. The price arg is in POUNDS. For an outsourced create the owner is the client agency's
      // director (the file is owned by the client agency) and the progressor is the business; for a
      // self-managed create the owner is the creating agent and there is no separate progressor. The
      // client-agency + business NAMES are read via the privileged bridge (a business-scoped caller
      // can't read the client Agency row under the restricted role), keyed to the ids we resolved.
      const priceStr = a.purchasePrice != null ? `£${Number(a.purchasePrice).toLocaleString("en-GB")}` : "not recorded";
      let agencyName: string | null = null, businessName: string | null = null;
      if (mode === "outsourced") {
        const ownBusinessId = scope.kind === "business" ? scope.businessId : "";
        const { prisma } = await import("@/lib/prisma");
        const [ag, biz] = await Promise.all([
          prisma.agency.findUnique({ where: { id: effAgencyId }, select: { name: true } }).catch(() => null),
          ownBusinessId ? prisma.progressionBusiness.findUnique({ where: { id: ownBusinessId }, select: { name: true } }).catch(() => null) : Promise.resolve(null),
        ]);
        agencyName = ag?.name ?? null;
        businessName = biz?.name ?? null;
      }
      const ownerDisc = mode === "outsourced" ? "the client agency's director (file owned by the client agency)" : "you (the creating agent)";
      const progressorDisc = mode === "outsourced" ? (businessName ?? "your progression business") : "none (self-managed)";
      const consequence = `Creates a new ${serviceLabel} ${a.tenure} / ${a.purchaseType} sale at ${a.propertyAddress} for ${priceStr}${mode === "outsourced" ? ` on behalf of ${agencyName ?? "your client agency"}` : ""}${forceCreate && duplicateId ? " (a deliberate DUPLICATE of an existing file)" : ""}. File owner: ${ownerDisc}; progressor: ${progressorDisc}. Seeds the milestone checklist + reminders. ${billing}${haveVendor || havePurchaser ? ` Contacts: ${[haveVendor ? "seller" : null, havePurchaser ? "buyer" : null].filter(Boolean).join(" + ")}.` : " No contacts provided yet."}`;
      const display = { kind: "generic" as const, heading: `Create a new sale: ${a.propertyAddress}`, rows: [
        { label: "Property", value: String(a.propertyAddress) },
        { label: "Type", value: `${a.tenure} / ${a.purchaseType}` },
        { label: "Price", value: priceStr },
        { label: "Service", value: mode === "outsourced" ? "outsourced (progression business)" : "self-managed" },
        ...(mode === "outsourced" ? [{ label: "Client agency", value: agencyName ?? "(the client you chose)" }, { label: "Progression business", value: businessName ?? "yours" }] : []),
        { label: "File owner", value: ownerDisc },
        { label: "Progressor", value: progressorDisc },
        { label: "At add", value: mode === "outsourced" ? "£5 recorded" : "no charge" },
        { label: "At exchange", value: mode === "outsourced" ? "agency progression fee (per service type)" : "any flat per-exchange fee the plan sets" },
        ...(forceCreate && duplicateId ? [{ label: "Duplicate", value: "deliberate (confirmed)" }] : []),
      ], body: consequence, bodyLabel: "Consequence" };
      // saleId is a pseudo-key (no sale exists yet); it binds the approval to this effective agency+address.
      const appr = await createPersistentApproval(mcp, actor.userId, { action: "create_sale", agencyId: effAgencyId, saleId: `create:${effAgencyId}:${normAddress}`, payloadHash, stateVersion: `${CREATE_STATE}:${mode}:${duplicateId ?? "none"}` }, display, undefined, actor.grantId);
      const url = approvalUrl(appr.ref);
      return out(`${consequence} Nothing is created yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\nThen call create_sale with the same arguments and this approvalRef.`, { approvalRef: appr.ref, approvalUrl: url, requiresUserConfirmation: true, duplicateId });
    },
  );

  server.registerTool(
    "create_sale",
    {
      title: "Create a new sale (approved)",
      description:
        "Create the previewed sale using an approvalRef from preview_create_sale. The approval is consumed ATOMICALLY with the core file insert (a crash creates neither a half-file nor a consumed-but-no-file). A concurrent/repeat create of the same address is caught by the canonical duplicate guard (no second file, and for an outsourced create no second £5 charge). For an outsourced create the £5-at-add charge is recorded with the file and the intro email is HELD on this environment (never reported as sent). If the file is created but its milestone/reminder setup is interrupted, this reports it as CREATED-BUT-SETUP-INCOMPLETE (needs manual recovery in the app); never as plain success and never as if no sale was created.",
      inputSchema: { ...saleArgs, confirmDuplicate: z.boolean().optional(), approvalRef: z.string().min(1).describe("From preview_create_sale (must be user-confirmed)") },
    },
    async (a) => {
      if (!mode) return out("create_sale is for agency users (self-managed) or progression-business users (outsourced, for a client).");
      // Same eligibility gate as the preview + the canonical flow — refuse early with a clear reason
      // (not the late "Progression businesses are not enabled" throw) and leave the approval unused.
      if (mode === "outsourced" && !progressionBusinessesEnabled()) return out("Not created: outsourced sale creation isn't enabled on this environment yet. Your approval is unused.", { created: false });
      const eff = effectiveAgency(a as Record<string, unknown>);
      if ("error" in eff) return out(eff.error);
      const effAgencyId = eff.agencyId;
      const clientErr = await outsourcedClientCheck(effAgencyId);
      if (clientErr) return out(`Not created: ${clientErr} Your approval is unused.`, { created: false });
      const approvalRef = String(a.approvalRef);
      const normAddress = dnorm(String(a.propertyAddress));
      const forceCreate = !!a.confirmDuplicate;
      const corr = `create_sale:${approvalRef}`;
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId: effAgencyId, tool: "create_sale", action: "create", outcome: "attempted" }).catch(() => {});
      try {
        // Revalidate the duplicate state at EXECUTE: the approval's stateVersion bound the scan result;
        // if a new/different duplicate appeared since preview, the binding is stale and consume refuses.
        const { duplicateId } = await duplicateScan(effAgencyId, normAddress);
        const payloadHash = payloadHashOf(effAgencyId, normAddress, a as Record<string, unknown>, forceCreate, duplicateId);
        const identity = await mcp.readIdentity(actor.userId);
        if (!identity) return out("Could not resolve your identity.");
        // Delivery mode governs ONLY the outsourced intro email. Non-production is always intercept.
        const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
        const deliveryLive = mode === "outsourced" ? (await getMcpDeliveryMode().catch(() => "intercept")) === "live" : false;
        const { executeCreateSaleWithApproval } = await import("@/lib/services/mcp-sale");
        const binding = { action: "create_sale", agencyId: effAgencyId, saleId: `create:${effAgencyId}:${normAddress}`, payloadHash, stateVersion: `${CREATE_STATE}:${mode}:${duplicateId ?? "none"}` };
        const res = await executeCreateSaleWithApproval({
          mcp, actorUserId: actor.userId, grantId: actor.grantId, agencyId: effAgencyId,
          identity: { id: identity.id, name: identity.name, role: identity.role, agencyId: identity.agencyId, progressionBusinessId: identity.progressionBusinessId, progressionBusinessRole: identity.progressionBusinessRole ?? null, canViewAllFiles: identity.canViewAllFiles },
          input: buildInput(a as Record<string, unknown>, forceCreate, effAgencyId),
          approval: { ref: approvalRef, expected: binding, idempotencyKey: `createsale:${approvalRef}` },
          normalisedAddress: normAddress,
          deliveryLive,
        });
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId: effAgencyId, tool: "create_sale", action: "create", saleId: res.kind === "created" || res.kind === "created_setup_incomplete" ? res.id : null, outcome: res.kind === "created" ? "completed" : res.kind === "created_setup_incomplete" ? "pending" : "failed", resultSummary: res.kind }).catch(() => {});
        switch (res.kind) {
          case "created": {
            const billingNote = mode === "outsourced"
              ? ` The £5 per-sale charge is recorded against your progression business. ${res.introHeld ? "The buyer/seller introduction email is HELD on this environment and has NOT been sent (never report it as sent)." : "The introduction email has been dispatched."}`
              : " No per-sale charge and no client email on this self-managed file.";
            return out(`Created the sale${res.chainFailed ? " (note: a chain link couldn't be set up)" : ""}. Its milestone checklist and reminders are seeded.${billingNote}`, { created: true, saleRef: res.id, setupComplete: true, service: mode, introHeld: res.introHeld, introSent: res.introSent });
          }
          case "created_setup_incomplete":
            return out(`The sale WAS created${mode === "outsourced" ? " and the £5 per-sale charge recorded" : ""}, but its setup (milestones/reminders) was interrupted and is INCOMPLETE. This needs manual recovery in the app (open the file and confirm its tenure/purchase type to backfill setup); it will NOT recover automatically. Do not treat this as a clean success.`, { created: true, saleRef: res.id, setupComplete: false, recovery: "manual", service: mode });
          case "duplicate":
            return out(`Not created: a file already exists at this address. ${forceCreate ? "The duplicate changed since you previewed; re-preview to bind the current one." : "Re-preview with confirmDuplicate:true to create anyway, or add the buyer to the existing file in the app."}`, { created: false, ...res.payload });
          case "already_executed":
            return out(`This create was already carried out earlier (the sale exists); nothing created again${mode === "outsourced" ? " and no second £5 charge" : ""}.`, { created: true, saleRef: res.id, duplicate: true });
          case "refused":
            return out(`Not created: ${res.error}. If a duplicate appeared since you previewed, preview again.`, { created: false });
        }
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId: effAgencyId, tool: "create_sale", action: "create", outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not created: ${(err as Error).message}`, { created: false });
      }
    },
  );
}
