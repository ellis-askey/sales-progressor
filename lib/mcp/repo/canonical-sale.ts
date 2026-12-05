// lib/mcp/repo/canonical-sale.ts
//
// Phase 3 Batch 3E — sale creation (class C).
//
//   preview_create_sale  -> mandatory duplicate scan + readiness + billing disclosure; mint approval
//   create_sale          -> execute via the canonical createSaleFlow with the approval consumed
//                           ATOMICALLY with the core insert (lib/services/mcp-sale.ts)
//
// v1 scope (safe + bounded): a SELF-MANAGED agency sale created by an agency director/negotiator. This
// has NO per-sale charge at add and fires NO client introduction email, so there is no external money
// movement and no external send on the create path — the billing/comms disclosures are "none apply".
// The OUTSOURCED / external-business create (which stamps the £5-at-add and fires the white-labelled
// outsource-intro email) is a documented follow-up: it needs the £5 verification + the intro email
// brought under the held-delivery seam exactly like the 3B invites. Reads run on the RESTRICTED role;
// the write runs the canonical createSaleFlow on the app client via the bridge, so this file never
// imports @/lib/prisma.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import { createPersistentApproval, hashPayload, recordPersistentAudit } from "@/lib/mcp/actions/persistence";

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
  const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : "";
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };

  // The mandatory duplicate scan (restricted role, agency-scoped, normalised compare) — the same
  // active/on_hold/withdrawn semantics the canonical new-sale flow uses. Returns the matched id (if any).
  async function duplicateScan(normAddress: string): Promise<{ duplicateId: string | null }> {
    const rows = await mcp.withScope(scope, (tx) => tx.propertyTransaction.findMany({ where: { AND: [scopeTransactionWhere(scope), { status: { in: ["active", "on_hold", "withdrawn"] } }] }, select: { id: true, propertyAddress: true } })).catch(() => []);
    const hit = rows.find((r) => dnorm(r.propertyAddress) === normAddress);
    return { duplicateId: hit?.id ?? null };
  }

  // Build the createSaleFlow input (self-managed agency create) from the tool args.
  function buildInput(a: Record<string, unknown>, forceCreate: boolean) {
    const contacts: Array<{ name: string; roleType: "vendor" | "purchaser"; email?: string; phone?: string }> = [];
    if (a.vendorName) contacts.push({ name: String(a.vendorName), roleType: "vendor", email: a.vendorEmail ? String(a.vendorEmail) : undefined, phone: a.vendorPhone ? String(a.vendorPhone) : undefined });
    if (a.purchaserName) contacts.push({ name: String(a.purchaserName), roleType: "purchaser", email: a.purchaserEmail ? String(a.purchaserEmail) : undefined, phone: a.purchaserPhone ? String(a.purchaserPhone) : undefined });
    return {
      propertyAddress: String(a.propertyAddress),
      purchasePrice: a.purchasePrice != null ? Number(a.purchasePrice) : null,
      tenure: a.tenure as "freehold" | "leasehold",
      purchaseType: a.purchaseType as "mortgage" | "cash_buyer" | "cash_from_proceeds",
      notes: null,
      progressedBy: "agent" as const, // self-managed only in v1
      contacts,
      vendorSolicitorFirmId: null, vendorSolicitorContactId: null, purchaserSolicitorFirmId: null, purchaserSolicitorContactId: null,
      forceCreate,
    };
  }
  const payloadHashOf = (normAddress: string, a: Record<string, unknown>, forceCreate: boolean, duplicateId: string | null) =>
    hashPayload({ normAddress, purchasePrice: a.purchasePrice ?? null, tenure: a.tenure, purchaseType: a.purchaseType, vendorName: a.vendorName ?? null, vendorEmail: a.vendorEmail ?? null, purchaserName: a.purchaserName ?? null, purchaserEmail: a.purchaserEmail ?? null, forceCreate, duplicateId });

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
  };

  server.registerTool(
    "preview_create_sale",
    {
      title: "Preview creating a new sale + mint an approval",
      description:
        "Preview creating a new SELF-MANAGED sale for your agency and mint a bound approval the user must confirm. Runs the MANDATORY duplicate check (an existing active/on-hold/withdrawn file at the same address is surfaced, NOT silently skipped), reports what's provided for readiness, and discloses the billing + communication consequences. v1 creates self-managed agency sales only (no per-sale charge, no client intro email); for an outsourced/progressor sale, use the app. If a duplicate exists you must decide: re-preview with confirmDuplicate:true to create anyway (binds that specific existing file), or add the new buyer to the existing file in the app. Nothing is created here.",
      inputSchema: { ...saleArgs, confirmDuplicate: z.boolean().optional().describe("Set true ONLY to deliberately create despite an existing file at this address (binds that specific duplicate)") },
    },
    async (a) => {
      if (scope.kind !== "agency" || !agencyId) return out("create_sale (v1) is for agency users creating their own agency's self-managed sale. No approval issued.");
      const normAddress = dnorm(String(a.propertyAddress));
      const forceCreate = !!a.confirmDuplicate;
      const { duplicateId } = await duplicateScan(normAddress);
      if (duplicateId && !forceCreate) {
        return out(`A file already exists at this address (${a.propertyAddress}). This would be a DUPLICATE. Decide: to add the new buyer onto that existing file, use the app; to create a SEPARATE new sale anyway, call preview_create_sale again with confirmDuplicate:true. No approval issued.`, { duplicate: true, duplicateId });
      }
      // Readiness (informational for self-managed): what's captured.
      const haveVendor = !!a.vendorName, havePurchaser = !!a.purchaserName;
      const payloadHash = payloadHashOf(normAddress, a as Record<string, unknown>, forceCreate, duplicateId);
      const billing = "Self-managed agency file: NO per-sale charge at add, and NO client introduction email is sent on create.";
      const consequence = `Creates a new self-managed ${a.tenure} / ${a.purchaseType} sale at ${a.propertyAddress}${forceCreate && duplicateId ? " (a deliberate DUPLICATE of an existing file)" : ""}. Seeds the milestone checklist + reminders. ${billing}${haveVendor || havePurchaser ? ` Contacts: ${[haveVendor ? "seller" : null, havePurchaser ? "buyer" : null].filter(Boolean).join(" + ")}.` : " No contacts provided yet."}`;
      const display = { kind: "generic" as const, heading: `Create a new sale: ${a.propertyAddress}`, rows: [{ label: "Property", value: String(a.propertyAddress) }, { label: "Type", value: `${a.tenure} / ${a.purchaseType}` }, { label: "Service", value: "self-managed" }, { label: "Billing", value: "no charge at add" }, ...(forceCreate && duplicateId ? [{ label: "Duplicate", value: "deliberate (confirmed)" }] : [])], body: consequence, bodyLabel: "Consequence" };
      // saleId is a pseudo-key (no sale exists yet); it binds the approval to this agency+address.
      const appr = await createPersistentApproval(mcp, actor.userId, { action: "create_sale", agencyId, saleId: `create:${agencyId}:${normAddress}`, payloadHash, stateVersion: `${CREATE_STATE}:${duplicateId ?? "none"}` }, display, undefined, actor.grantId);
      const url = approvalUrl(appr.ref);
      return out(`${consequence} Nothing is created yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\nThen call create_sale with the same arguments and this approvalRef.`, { approvalRef: appr.ref, approvalUrl: url, requiresUserConfirmation: true, duplicateId });
    },
  );

  server.registerTool(
    "create_sale",
    {
      title: "Create a new sale (approved)",
      description:
        "Create the previewed self-managed sale using an approvalRef from preview_create_sale. The approval is consumed ATOMICALLY with the core file insert (a crash creates neither a half-file nor a consumed-but-no-file). A concurrent/repeat create of the same address is caught by the canonical duplicate guard — no second file. If the file is created but its milestone/reminder setup is interrupted, this reports it as CREATED-BUT-SETUP-INCOMPLETE (needs manual recovery in the app) — never as plain success and never as if no sale was created.",
      inputSchema: { ...saleArgs, confirmDuplicate: z.boolean().optional(), approvalRef: z.string().min(1).describe("From preview_create_sale (must be user-confirmed)") },
    },
    async (a) => {
      if (scope.kind !== "agency" || !agencyId) return out("create_sale (v1) is for agency users creating their own agency's self-managed sale.");
      const approvalRef = String(a.approvalRef);
      const normAddress = dnorm(String(a.propertyAddress));
      const forceCreate = !!a.confirmDuplicate;
      const corr = `create_sale:${approvalRef}`;
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "create_sale", action: "create", outcome: "attempted" }).catch(() => {});
      try {
        // Revalidate the duplicate state at EXECUTE: the approval's stateVersion bound the scan result;
        // if a new/different duplicate appeared since preview, the binding is stale and consume refuses.
        const { duplicateId } = await duplicateScan(normAddress);
        const payloadHash = payloadHashOf(normAddress, a as Record<string, unknown>, forceCreate, duplicateId);
        const identity = await mcp.readIdentity(actor.userId);
        if (!identity) return out("Could not resolve your identity.");
        const { executeCreateSaleWithApproval } = await import("@/lib/services/mcp-sale");
        const binding = { action: "create_sale", agencyId, saleId: `create:${agencyId}:${normAddress}`, payloadHash, stateVersion: `${CREATE_STATE}:${duplicateId ?? "none"}` };
        const res = await executeCreateSaleWithApproval({
          mcp, actorUserId: actor.userId, grantId: actor.grantId, agencyId,
          identity: { id: identity.id, name: identity.name, role: identity.role, agencyId: identity.agencyId, progressionBusinessId: identity.progressionBusinessId, progressionBusinessRole: identity.progressionBusinessRole ?? null, canViewAllFiles: identity.canViewAllFiles },
          input: buildInput(a as Record<string, unknown>, forceCreate),
          approval: { ref: approvalRef, expected: binding, idempotencyKey: `createsale:${approvalRef}` },
          normalisedAddress: normAddress,
        });
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "create_sale", action: "create", saleId: res.kind === "created" || res.kind === "created_setup_incomplete" ? res.id : null, outcome: res.kind === "created" ? "completed" : res.kind === "created_setup_incomplete" ? "pending" : "failed", resultSummary: res.kind }).catch(() => {});
        switch (res.kind) {
          case "created":
            return out(`Created the sale${res.chainFailed ? " (note: a chain link couldn't be set up)" : ""}. Its milestone checklist and reminders are seeded. No per-sale charge and no client email on this self-managed file.`, { created: true, saleRef: res.id, setupComplete: true });
          case "created_setup_incomplete":
            return out(`The sale WAS created, but its setup (milestones/reminders) was interrupted and is INCOMPLETE. This needs manual recovery in the app (open the file and confirm its tenure/purchase type to backfill setup) — it will NOT recover automatically. Do not treat this as a clean success.`, { created: true, saleRef: res.id, setupComplete: false, recovery: "manual" });
          case "duplicate":
            return out(`Not created: a file already exists at this address. ${forceCreate ? "The duplicate changed since you previewed — re-preview to bind the current one." : "Re-preview with confirmDuplicate:true to create anyway, or add the buyer to the existing file in the app."}`, { created: false, ...res.payload });
          case "already_executed":
            return out(`This create was already carried out earlier (the sale exists) — nothing created again.`, { created: true, saleRef: res.id, duplicate: true });
          case "refused":
            return out(`Not created: ${res.error}. If a duplicate appeared since you previewed, preview again.`, { created: false });
        }
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "create_sale", action: "create", outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not created: ${(err as Error).message}`, { created: false });
      }
    },
  );
}
