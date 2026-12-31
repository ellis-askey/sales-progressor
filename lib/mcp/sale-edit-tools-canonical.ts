// lib/mcp/sale-edit-tools-canonical.ts
//
// Phase 3 — MCP sale-AMENDMENT write tools (all class C: a consequential change the user must
// confirm). Each tool pair previews (mints a bound approval disclosing the exact consequence)
// then executes via a canonical service with the approval consumed ATOMICALLY with the write:
//   • amend_sale_price        -> savePriceForScope (PriceHistory + audit note; no milestone move)
//   • amend_sale_details      -> confirmSaleDetailsAction (tenure / purchase method / shared
//                                ownership / managed-development — the FULL milestone + reminder
//                                + exchange-gate cascade; previewed via getSaleDetailsDelta)
//   • amend_share_of_freehold -> saveIsShareOfFreeholdForScope (leasehold-only; clears SO)
//   • amend_referral_fee      -> saveReferralForScope (DIRECTOR-ONLY; ledger dual-write)
// No business logic is recreated here — these call the SAME canonical services the UI uses, via
// their scope-cores / additive ctx. Isolation: the approval binding + scopeOwnershipWhere in the
// core. Money is taken in POUNDS at the tool boundary (what the user says) and converted to the
// PENCE the store uses — the exact class of bug that persisted £425,000 as £4,250.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { createPersistentApproval, consumeAndExecute, readPersistentApprovalStatus, hashPayload } from "@/lib/mcp/actions/persistence";
import { clientSetting, changeClientSettings } from "@/lib/services/mcp-file-settings";
import { recoverSetup, currentDetailsReview } from "@/lib/services/mcp-sale-setup";
import { addressChange, feeChange, fileChangePlan } from "@/lib/services/mcp-property-edits";
import { amendDownstreamDisclosure, commercialFeeGateMessage } from "@/lib/mcp/preview-disclosure";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}
const gbp = (pence: number | null | undefined) => (pence == null ? "not set" : `£${(pence / 100).toLocaleString("en-GB")}`);
const toPence = (pounds: number) => Math.round(pounds * 100);

const tenureEnum = z.enum(["freehold", "leasehold"]);
const purchaseTypeEnum = z.enum(["mortgage", "cash_buyer", "cash_from_proceeds"]);

type SaleRow = {
  id: string; agencyId: string | null; status: string;
  purchasePrice: number | null; tenure: string | null; purchaseType: string | null;
  isShareOfFreehold: boolean; isSharedOwnership: boolean; hasManagementPack: boolean;
  referredFirmId: string | null; referralFee: number | null; referralFeeReceived: boolean; referralFeeVat: string | null;
};

export function registerCanonicalSaleEditTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const saleRef = { saleRef: z.string().min(1).describe("The sale id (from list_sales / get_sale_details)") };
  const bindingAgencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };
  const approvalLinkNote = (ref: string, tail: string): string => {
    const url = approvalUrl(ref);
    return `Nothing is changed yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\n${tail}`;
  };

  // Scoped read of the one in-scope sale (RLS returns null when out of scope). Restricted role.
  async function loadSale(id: string): Promise<SaleRow | null> {
    return mcp.withScope(scope, async (tx) => {
      const rows = await tx.$queryRaw<SaleRow[]>`
        SELECT id, "agencyId", status, "purchasePrice", tenure, "purchaseType",
               "isShareOfFreehold", "isSharedOwnership", "hasManagementPack",
               "referredFirmId", "referralFee", "referralFeeReceived", "referralFeeVat"
        FROM "PropertyTransaction" WHERE id = ${id}`;
      return rows[0] ?? null;
    }).catch(() => null);
  }
  async function firmName(id: string | null): Promise<string | null> {
    if (!id) return null;
    return mcp.withScope(scope, async (tx) => {
      const r = await tx.solicitorFirm.findFirst({ where: { id }, select: { name: true } });
      return r?.name ?? null;
    }).catch(() => null);
  }

  // ── Sale price ────────────────────────────────────────────────────────────────
  const priceArgs = { ...saleRef, newPriceInPounds: z.number().positive().describe("The agreed purchase price in POUNDS (e.g. 425000 for £425,000). Converted to pence on write.") };

  server.registerTool(
    "preview_amend_sale_price",
    {
      title: "Preview amending the purchase price + mint an approval",
      description: "Preview correcting/updating a sale's agreed purchase price and mint a bound approval the user must confirm. Discloses the current → new figure. The price is entered in POUNDS and stored correctly in pence. Records a price-history entry and an audit note; does NOT move milestones or change billing. Nothing changes here.",
      inputSchema: priceArgs,
    },
    async (a) => {
      const sale = await loadSale(String(a.saleRef));
      if (!sale) return out(`No sale found for "${a.saleRef}" within your permitted scope. No approval issued.`);
      const newPence = toPence(Number(a.newPriceInPounds));
      if (newPence === sale.purchasePrice) return out(`The price is already ${gbp(sale.purchasePrice)} — nothing to change. No approval issued.`);
      const consequence = `Updates the recorded purchase price from ${gbp(sale.purchasePrice)} to ${gbp(newPence)}. Records a price-history entry and an internal audit note. No milestone, reminder or billing recalculation.`;
      const display = { kind: "generic" as const, heading: "Amend purchase price", rows: [{ label: "From", value: gbp(sale.purchasePrice) }, { label: "To", value: gbp(newPence) }], body: consequence, bodyLabel: "Consequence" };
      const binding = { action: "amend_sale_price", agencyId: bindingAgencyId, saleId: sale.id, payloadHash: hashPayload({ newPence }), stateVersion: `price:${sale.purchasePrice ?? "none"}` };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, actor.grantId);
      return out(`${consequence} ${approvalLinkNote(ref, `Then call amend_sale_price with the same newPriceInPounds and this approvalRef. The link expires in ${Math.round(expiresInS / 60)} minutes.`)}`, { approvalRef: ref, approvalUrl: approvalUrl(ref), requiresUserConfirmation: true });
    },
  );

  server.registerTool(
    "amend_sale_price",
    {
      title: "Amend the purchase price (approved)",
      description: "Apply a user-approved purchase-price change using an approvalRef from preview_amend_sale_price. The price is entered in POUNDS. The approval is consumed atomically with the write (idempotent; a replay changes nothing again). Refused if the price changed since you previewed (re-preview).",
      inputSchema: { ...priceArgs, approvalRef: z.string().min(1).describe("From preview_amend_sale_price (user-confirmed)") },
    },
    async (a) => {
      const sale = await loadSale(String(a.saleRef));
      if (!sale) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      const newPence = toPence(Number(a.newPriceInPounds));
      const binding = { action: "amend_sale_price", agencyId: bindingAgencyId, saleId: sale.id, payloadHash: hashPayload({ newPence }), stateVersion: `price:${sale.purchasePrice ?? "none"}` };
      try {
        const { executePriceChangeWithApproval } = await import("@/lib/services/mcp-sale-edit");
        const res = await executePriceChangeWithApproval({ ref: String(a.approvalRef), expected: binding, idempotencyKey: `amendprice:${String(a.approvalRef)}`, actorUserId: actor.userId, grantId: actor.grantId, transactionId: sale.id, purchasePrice: newPence, scope });
        if ("replay" in res) return out("That price change was already applied; nothing changed again.", { changed: false, duplicate: true });
        return out(`Updated the purchase price to ${gbp(newPence)} (was ${gbp(res.oldPence)}).`, { changed: res.changed, newPrice: gbp(newPence), oldPrice: gbp(res.oldPence) });
      } catch (err) {
        return out(`Not changed: ${(err as Error).message}. If the price changed since you previewed, preview again.`, { changed: false });
      }
    },
  );

  // ── Sale details (tenure / purchase method / shared ownership / managed development) ──
  type Special = {
    saleRef: string; address?: z.infer<typeof addressChange>; agentFee?: z.infer<typeof feeChange>;
    tenure?: string; purchaseMethod?: string; sharedOwnership?: boolean; managedDevelopment?: boolean;
  };
  async function propertyChange(a: Special, approvalRef?: string): Promise<ToolOutput> {
    if ((a.address && a.agentFee) || [a.tenure, a.purchaseMethod, a.sharedOwnership, a.managedDevelopment].some(v => v !== undefined)) {
      return out("Review the property address, agent fee and tenure or purchase settings separately.", { changed: false });
    }
    const ref = String(a.saleRef);
    const prepare = (tx: import("@prisma/client").Prisma.TransactionClient) =>
      fileChangePlan(tx, scope, actor.userId, ref, a.address, a.agentFee);
    try {
      const plan = await mcp.withScopeAndActor(scope, actor.userId, prepare);
      if (!plan) return out("No available change. Check your file access, role and the current value.", { changed: false });
      const expected = { action: "amend_sale_details", agencyId: bindingAgencyId, saleId: ref,
        payloadHash: plan.payloadHash, stateVersion: plan.stateVersion };
      if (!approvalRef) {
        const { ref: review } = await createPersistentApproval(mcp, actor.userId, expected, plan.display, undefined, actor.grantId);
        return out(plan.display.heading + ". " + approvalLinkNote(review, "After confirmation use amend_sale_details with the same values and approvalRef."),
          { ...plan.display, approvalRef: review, approvalUrl: approvalUrl(review), requiresUserConfirmation: true });
      }
      await consumeAndExecute(mcp, scope, actor.userId, { ref: approvalRef, expected, idempotencyKey: "property-edit:" + approvalRef,
        executingGrantId: actor.grantId }, async tx => {
        const fresh = await prepare(tx);
        if (!fresh || fresh.stateVersion !== expected.stateVersion || fresh.payloadHash !== expected.payloadHash) throw new Error("Review again");
        await fresh.apply();
        return { result: true, summary: a.agentFee ? "agent fee changed" : "property address changed" };
      });
      return out(a.agentFee ? "Agent fee saved. No payment or invoice changed." : "Property address saved.", { changed: true });
    } catch {
      return out("Nothing was changed. Check access and review the current value in TSP before trying again.", { changed: false });
    }
  }

  const detailArgs = {
    ...saleRef,
    recoverSetup: z.literal(true).optional().describe("Only to add one missing tenure or purchaseMethod before exchange. Check get_sale_details view setup first."),
    clientSetting: clientSetting.optional(),
    address: addressChange.optional(),
    agentFee: feeChange.optional(),
    tenure: tenureEnum.optional().describe("New tenure (omit to leave unchanged)"),
    purchaseMethod: purchaseTypeEnum.optional().describe("New purchase method: mortgage | cash_buyer | cash_from_proceeds (omit to leave unchanged)"),
    sharedOwnership: z.boolean().optional().describe("Shared-ownership flag (omit to leave unchanged)"),
    managedDevelopment: z.boolean().optional().describe("Managed-development / management-pack flag, freehold (omit to leave unchanged)"),
  };
  // Resolve the full target tuple from the partial args + current state.
  const resolveTarget = (sale: SaleRow, a: Record<string, unknown>) => ({
    transactionId: sale.id,
    newTenure: (a.tenure as "freehold" | "leasehold" | undefined) ?? (sale.tenure as "freehold" | "leasehold"),
    newPurchaseType: (a.purchaseMethod as "mortgage" | "cash_buyer" | "cash_from_proceeds" | undefined) ?? (sale.purchaseType as "mortgage" | "cash_buyer" | "cash_from_proceeds"),
    newHasManagementPack: (a.managedDevelopment as boolean | undefined) ?? sale.hasManagementPack,
    newIsSharedOwnership: (a.sharedOwnership as boolean | undefined) ?? sale.isSharedOwnership,
  });

  const detailsPayloadHash = (t: ReturnType<typeof resolveTarget>) => hashPayload({ newTenure: t.newTenure, newPurchaseType: t.newPurchaseType, newHasManagementPack: t.newHasManagementPack, newIsSharedOwnership: t.newIsSharedOwnership });

  server.registerTool(
    "preview_amend_sale_details",
    {
      title: "Preview a change to property details, address or selling agent fee",
      description: "When a tenure or purchase method is missing, use recoverSetup true with one missing value. Never infer a missing value. For a single Client settings change use clientSetting alone. Check get_automation_state view clientSettings first. Use stepEmails for one contact or the whole file and keyDates for one portal side. Preview a full replacement property address or an agency user's selling agent fee, each separately. No referral, payment or invoice changes. For milestone changes, preview the sale's tenure, purchase method, shared-ownership or managed-development setting, and mint a bound approval the user must confirm. This is CONSEQUENTIAL: it runs the canonical milestone cascade — milestones that no longer apply become not-required (completed ones are reversed), ones that apply again return, their reminders/chases are deactivated/reactivated, and the exchange gate re-syncs. The preview discloses exactly which milestones change and the before/after progress. Pass only the setting(s) you want to change. Nothing changes here.",
      inputSchema: detailArgs,
    },
    async (a) => {
      if (a.recoverSetup) return recoverSetup({ mcp, actor, scope, baseUrl }, a);
      if (a.clientSetting) return changeClientSettings({ mcp, actor, scope, baseUrl }, a);
      if (a.address || a.agentFee) return propertyChange(a);
      const sale = await loadSale(String(a.saleRef));
      if (!sale) return out(`No sale found for "${a.saleRef}" within your permitted scope. No approval issued.`);
      if (!sale.tenure || !sale.purchaseType) return out("Open File setup with get_sale_details and view setup. Choose recoverSetup for one missing value.", { changed: false });
      const details = await currentDetailsReview({ mcp, actor, scope }, sale.id, sale);
      if (!details) return out("Check File setup, exchange and access on the current sale before editing.", { changed: false });
      const t = resolveTarget(sale, a as Record<string, unknown>);
      let delta;
      try {
        const { getSaleDetailsDelta } = await import("@/app/actions/transactions");
        delta = await getSaleDetailsDelta(t, { scope });
        const after = await currentDetailsReview({ mcp, actor, scope }, sale.id, sale);
        if (after?.snapshot !== details.snapshot) return out("The file changed during review. Check the latest sale and preview again.");
      } catch {
        return out("Check the current sale and preview again. No approval issued.");
      }
      if (delta.noChange) return out("Those settings already match the file — nothing to change. No approval issued.");
      const label = (items: typeof delta.becomingNr) => items.map((i) => `${i.name}${i.wasComplete ? " (currently complete — will be reversed)" : ""}`);
      const changes: string[] = [];
      if ((a.tenure as string | undefined) && a.tenure !== sale.tenure) changes.push(`tenure ${sale.tenure ?? "unset"} -> ${a.tenure}`);
      if ((a.purchaseMethod as string | undefined) && a.purchaseMethod !== sale.purchaseType) changes.push(`purchase method ${sale.purchaseType ?? "unset"} -> ${a.purchaseMethod}`);
      if (a.sharedOwnership !== undefined && a.sharedOwnership !== sale.isSharedOwnership) changes.push(`shared ownership ${sale.isSharedOwnership ? "on" : "off"} -> ${a.sharedOwnership ? "on" : "off"}`);
      if (a.managedDevelopment !== undefined && a.managedDevelopment !== sale.hasManagementPack) changes.push(`managed development ${sale.hasManagementPack ? "on" : "off"} -> ${a.managedDevelopment ? "on" : "off"}`);
      // §2g — DOWNSTREAM dependencies, not just milestone status: each now-not-required step's
      // active reminder/chase is stood down (and reactivated ones re-materialise), and the
      // exchange-readiness gate re-checks for every affected side. Named (no raw codes, Law 21).
      const sideLabel = (s: string) => (s === "vendor" ? "seller" : "buyer");
      const affectedSides = [...new Set([...delta.becomingNr, ...delta.becomingRequired].map((i) => sideLabel(i.side)))];
      const downstream = {
        remindersStoodDown: delta.becomingNr.map((i) => i.name),
        remindersReactivated: delta.becomingRequired.map((i) => i.name),
        exchangeGateResyncSides: affectedSides,
      };
      const downstreamText = amendDownstreamDisclosure({ becomingNotRequired: downstream.remindersStoodDown, becomingRequired: downstream.remindersReactivated, affectedSides });
      const consequence = `Changes ${changes.join(", ")}. Progress ${delta.currentPercent}% -> ${delta.projectedPercent}% (${delta.currentRemaining} -> ${delta.projectedRemaining} steps remaining). ${delta.becomingNr.length ? `No longer required: ${label(delta.becomingNr).join("; ")}. ` : ""}${delta.becomingRequired.length ? `Becomes required again: ${label(delta.becomingRequired).join("; ")}. ` : ""}${downstreamText} This is the canonical recalculation, not an estimate.`;
      const display = {
        kind: "generic" as const,
        heading: "Amend sale details",
        detailsReview: { saleRef: sale.id, snapshot: details.snapshot },
        rows: [
          { label: "Property", value: details.property },
          { label: "Changes", value: changes.join(", ") },
          { label: "Progress", value: `${delta.currentPercent}% -> ${delta.projectedPercent}%` },
          ...(delta.becomingNr.length ? [{ label: "No longer required", value: String(delta.becomingNr.length) }] : []),
          ...(delta.becomingRequired.length ? [{ label: "Required again", value: String(delta.becomingRequired.length) }] : []),
          { label: "Downstream", value: `reminders/chases stood down + exchange gate re-syncs (${affectedSides.join(" + ") || "none"})` },
        ],
        body: consequence,
        bodyLabel: "Consequence",
      };
      const binding = { action: "amend_sale_details", agencyId: bindingAgencyId, saleId: sale.id, payloadHash: detailsPayloadHash(t), stateVersion: details.snapshot };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, actor.grantId);
      return out(`${consequence} ${approvalLinkNote(ref, `Then call amend_sale_details with the same arguments and this approvalRef. The link expires in ${Math.round(expiresInS / 60)} minutes.`)}`, {
        approvalRef: ref, approvalUrl: approvalUrl(ref), requiresUserConfirmation: true,
        recalculation: { becomingNotRequired: delta.becomingNr.map((i) => i.name), becomingRequired: delta.becomingRequired.map((i) => i.name), currentPercent: delta.currentPercent, projectedPercent: delta.projectedPercent },
        downstream,
      });
    },
  );

  server.registerTool(
    "amend_sale_details",
    {
      title: "Amend property details, address or selling agent fee (approved)",
      description: "Apply a user-approved sale-details change using an approvalRef from preview_amend_sale_details. Use clientSetting, address or agentFee separately. Only milestone-related settings run the canonical confirmSaleDetailsAction cascade (milestones/reminders/exchange gate) with the approval consumed ATOMICALLY (a crash rolls back both; a replay changes nothing again). Refused if the settings changed since you previewed (re-preview).",
      inputSchema: { ...detailArgs, approvalRef: z.string().min(1).describe("From preview_amend_sale_details (user-confirmed)") },
    },
    async (a) => {
      if (a.recoverSetup) return recoverSetup({ mcp, actor, scope, baseUrl }, a, a.approvalRef);
      if (a.clientSetting) return changeClientSettings({ mcp, actor, scope, baseUrl }, a, a.approvalRef);
      if (a.address || a.agentFee) return propertyChange(a, a.approvalRef);
      const sale = await loadSale(String(a.saleRef));
      if (!sale) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      if (!sale.tenure || !sale.purchaseType) return out("Open File setup with get_sale_details and view setup. Choose recoverSetup for one missing value.", { changed: false });
      const details = await currentDetailsReview({ mcp, actor, scope }, sale.id, sale);
      if (!details) return out("Check File setup, exchange and access on the current sale before editing.", { changed: false });
      const t = resolveTarget(sale, a as Record<string, unknown>);
      if (t.newTenure === sale.tenure && t.newPurchaseType === sale.purchaseType && t.newHasManagementPack === sale.hasManagementPack && t.newIsSharedOwnership === sale.isSharedOwnership) {
        return out("Those settings already match the file — nothing changed.", { changed: false });
      }
      const binding = { action: "amend_sale_details", agencyId: bindingAgencyId, saleId: sale.id, payloadHash: detailsPayloadHash(t), stateVersion: details.snapshot };
      const actorName = (await mcp.readIdentity(actor.userId))?.name ?? null;
      let replay = false;
      const REPLAY = "__amend_sale_details_replay__";
      let reviewMatched = false;
      try {
        const { consumeApprovalOnTx } = await import("@/lib/mcp/actions/persistence");
        const { confirmSaleDetailsAction } = await import("@/app/actions/transactions");
        const coreTxHook = async (ptx: import("@prisma/client").Prisma.TransactionClient) => {
          const current = await currentDetailsReview({ mcp, actor, scope }, sale.id, sale, ptx);
          if (current?.snapshot !== details.snapshot) throw new Error("Review the current file before applying this change.");
          const res = await consumeApprovalOnTx(ptx, { ref: String(a.approvalRef), expected: binding, idempotencyKey: `amenddetails:${String(a.approvalRef)}`, actorUserId: actor.userId, executingGrantId: actor.grantId }, async () => undefined);
          if ("replay" in res) { replay = true; throw new Error(REPLAY); }
          reviewMatched = true;
        };
        await confirmSaleDetailsAction({ transactionId: t.transactionId, newTenure: t.newTenure, newPurchaseType: t.newPurchaseType, newHasManagementPack: t.newHasManagementPack, newIsSharedOwnership: t.newIsSharedOwnership }, { scope, actorUserId: actor.userId, actorName, coreTxHook });
        if (!reviewMatched) return out("The settings have already changed. Check the latest file.", { changed: false });
        return out(`Updated the sale details and recalculated the milestone checklist, reminders and exchange gate accordingly.`, { changed: true });
      } catch (err) {
        if (replay) return out("That change was already applied; nothing changed again.", { changed: false, duplicate: true });
        // The app refreshes the page after the database commit. A standalone
        // connector can lack that request context. Verify the same connection,
        // consumed approval and current values before reporting a saved edit.
        if (reviewMatched) {
          const status = await readPersistentApprovalStatus(mcp, actor.userId, String(a.approvalRef), {
            scope, grantId: actor.grantId,
          }).catch(() => null);
          if (status?.status === "executed" && status.action === binding.action && status.saleId === sale.id) {
            const saved = await loadSale(sale.id);
            if (saved && saved.tenure === t.newTenure && saved.purchaseType === t.newPurchaseType &&
              saved.hasManagementPack === t.newHasManagementPack && saved.isSharedOwnership === t.newIsSharedOwnership) {
              return out("TSP saved the reviewed settings. Refresh the file to check its activity and steps. Do not repeat the edit.",
                { changed: true, refreshRequired: true });
            }
          }
          if (!status || status.status === "unknown" || status.status === "executed") {
            return out("Could not verify the current settings. Check the sale in TSP before retrying.", { changed: null });
          }
        }
        return out("The settings were not changed. Check access and preview the latest file again.", { changed: false });
      }
    },
  );

  // ── Share of freehold (leasehold-only) ──────────────────────────────────────────
  const sofArgs = { ...saleRef, shareOfFreehold: z.boolean().describe("true = share of freehold, false = standard leasehold") };
  server.registerTool(
    "preview_amend_share_of_freehold",
    {
      title: "Preview the share-of-freehold setting + mint an approval",
      description: "Preview changing a leasehold sale's share-of-freehold setting and mint a bound approval the user must confirm. Share of freehold only applies to leasehold; turning it on clears the shared-ownership flag (mutually exclusive). Milestone-safe (no step moves). Nothing changes here.",
      inputSchema: sofArgs,
    },
    async (a) => {
      const sale = await loadSale(String(a.saleRef));
      if (!sale) return out(`No sale found for "${a.saleRef}" within your permitted scope. No approval issued.`);
      const next = !!a.shareOfFreehold;
      if (sale.isShareOfFreehold === next) return out(`Share of freehold is already ${next ? "on" : "off"} — nothing to change. No approval issued.`);
      if (next && sale.tenure !== "leasehold") return out("Share of freehold only applies to leasehold properties. No approval issued.");
      const consequence = `Marks this leasehold as ${next ? "share of freehold" : "standard leasehold"}.${next && sale.isSharedOwnership ? " Clears the shared-ownership flag (mutually exclusive)." : ""} No milestone moves.`;
      const display = { kind: "generic" as const, heading: "Amend share of freehold", rows: [{ label: "Share of freehold", value: `${sale.isShareOfFreehold ? "on" : "off"} -> ${next ? "on" : "off"}` }], body: consequence, bodyLabel: "Consequence" };
      const binding = { action: "amend_share_of_freehold", agencyId: bindingAgencyId, saleId: sale.id, payloadHash: hashPayload({ next }), stateVersion: `sof:${sale.isShareOfFreehold ? 1 : 0}:${sale.tenure ?? ""}` };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, actor.grantId);
      return out(`${consequence} ${approvalLinkNote(ref, `Then call amend_share_of_freehold with the same shareOfFreehold value and this approvalRef. The link expires in ${Math.round(expiresInS / 60)} minutes.`)}`, { approvalRef: ref, approvalUrl: approvalUrl(ref), requiresUserConfirmation: true });
    },
  );

  server.registerTool(
    "amend_share_of_freehold",
    {
      title: "Amend the share-of-freehold setting (approved)",
      description: "Apply a user-approved share-of-freehold change using an approvalRef from preview_amend_share_of_freehold. Approval consumed atomically; idempotent. Refused if the setting changed since you previewed.",
      inputSchema: { ...sofArgs, approvalRef: z.string().min(1).describe("From preview_amend_share_of_freehold (user-confirmed)") },
    },
    async (a) => {
      const sale = await loadSale(String(a.saleRef));
      if (!sale) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      const next = !!a.shareOfFreehold;
      const binding = { action: "amend_share_of_freehold", agencyId: bindingAgencyId, saleId: sale.id, payloadHash: hashPayload({ next }), stateVersion: `sof:${sale.isShareOfFreehold ? 1 : 0}:${sale.tenure ?? ""}` };
      try {
        const { executeShareOfFreeholdChangeWithApproval } = await import("@/lib/services/mcp-sale-edit");
        const res = await executeShareOfFreeholdChangeWithApproval({ ref: String(a.approvalRef), expected: binding, idempotencyKey: `amendsof:${String(a.approvalRef)}`, actorUserId: actor.userId, grantId: actor.grantId, transactionId: sale.id, isShareOfFreehold: next, scope });
        if ("replay" in res) return out("That change was already applied; nothing changed again.", { changed: false, duplicate: true });
        return out(`Marked this leasehold as ${next ? "share of freehold" : "standard leasehold"}.`, { changed: res.changed });
      } catch (err) {
        return out(`Not changed: ${(err as Error).message}. If the setting changed since you previewed, preview again.`, { changed: false });
      }
    },
  );

  // ── Director-only referral fee ──────────────────────────────────────────────────
  // Amends the FEE amount and/or received flag on the EXISTING referred solicitor firm (no firm
  // id surfaced — attaching a firm is an app action). Fee entered in POUNDS. Director-only.
  const referralArgs = {
    ...saleRef,
    feeInPounds: z.number().min(0).optional().describe("The referral fee in POUNDS (omit to leave the amount unchanged)"),
    received: z.boolean().optional().describe("Mark the referral fee as received (omit to leave unchanged)"),
  };
  // Role-NEUTRAL refusal: state the required permission, not the caller's role. `purpose` picks the
  // verb so a READ (get_referral) is refused with "Reading…", not the amend tools' "Amending…".
  async function directorGate(purpose: "amend" | "read" = "amend"): Promise<string | null> {
    const role = (await mcp.readIdentity(actor.userId))?.role ?? null;
    return commercialFeeGateMessage(role, purpose);
  }

  server.registerTool(
    "preview_amend_referral_fee",
    {
      title: "Preview amending the solicitor referral fee (director-only) + mint an approval",
      description: "DIRECTOR-ONLY. Preview changing the referral fee (amount in POUNDS and/or received flag) on the solicitor firm already referred on this sale, and mint a bound approval the user must confirm. If no referred firm is set, attach one in the app first. Updates the referral ledger. Nothing changes here.",
      inputSchema: referralArgs,
    },
    async (a) => {
      const gate = await directorGate();
      if (gate) return out(`${gate} No approval issued.`);
      const sale = await loadSale(String(a.saleRef));
      if (!sale) return out(`No sale found for "${a.saleRef}" within your permitted scope. No approval issued.`);
      if (!sale.referredFirmId) return out("No referred solicitor firm is set on this sale, so there is no referral fee to amend. Attach a referred firm in the app first. No approval issued.");
      const newFee = a.feeInPounds !== undefined ? toPence(Number(a.feeInPounds)) : sale.referralFee;
      const newReceived = a.received !== undefined ? !!a.received : sale.referralFeeReceived;
      if (newFee === sale.referralFee && newReceived === sale.referralFeeReceived) return out("The referral fee and received flag already match — nothing to change. No approval issued.");
      const name = await firmName(sale.referredFirmId);
      const vatLabel = sale.referralFeeVat === "inclusive" ? "VAT inclusive" : sale.referralFeeVat === "none" ? "no VAT" : "plus VAT";
      // §2f — disclose VAT treatment, the exact ledger change, received status, and billing impact.
      // VAT is NOT changed here (it is snapshotted at firm-attach time); amending the fee/received
      // re-syncs the solicitor-referral ledger row (agency income, earns on completion — no charge now).
      const consequence = `Updates the solicitor referral fee on ${name ?? "the referred firm"} from ${gbp(sale.referralFee)} to ${gbp(newFee)} (${vatLabel}, unchanged)${newReceived !== sale.referralFeeReceived ? `, and marks it ${newReceived ? "received" : "not received"}` : `, received status unchanged (${sale.referralFeeReceived ? "received" : "not received"})`}. Ledger: the buyer/seller-solicitor Referral row's fee becomes ${gbp(newFee)} (${vatLabel}); it is agency referral income that EARNS on completion, so nothing is charged now and no invoice is raised by this change. No milestone effect.`;
      const display = { kind: "generic" as const, heading: "Amend referral fee", rows: [{ label: "Firm", value: name ?? "referred firm" }, { label: "Fee", value: `${gbp(sale.referralFee)} -> ${gbp(newFee)}` }, { label: "VAT", value: `${vatLabel} (unchanged)` }, { label: "Received", value: `${sale.referralFeeReceived ? "yes" : "no"} -> ${newReceived ? "yes" : "no"}` }, { label: "Ledger", value: `Referral row fee -> ${gbp(newFee)} (earns on completion)` }, { label: "Billing", value: "no charge/invoice now" }], body: consequence, bodyLabel: "Consequence" };
      const binding = { action: "amend_referral_fee", agencyId: bindingAgencyId, saleId: sale.id, payloadHash: hashPayload({ newFee, newReceived, firmId: sale.referredFirmId }), stateVersion: `referral:${sale.referredFirmId}:${sale.referralFee ?? "none"}:${sale.referralFeeReceived ? 1 : 0}` };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, actor.grantId);
      return out(`${consequence} ${approvalLinkNote(ref, `Then call amend_referral_fee with the same arguments and this approvalRef. The link expires in ${Math.round(expiresInS / 60)} minutes.`)}`, { approvalRef: ref, approvalUrl: approvalUrl(ref), requiresUserConfirmation: true });
    },
  );

  server.registerTool(
    "amend_referral_fee",
    {
      title: "Amend the solicitor referral fee (director-only, approved)",
      description: "DIRECTOR-ONLY. Apply a user-approved referral-fee change using an approvalRef from preview_amend_referral_fee. Updates the fee/received on the already-referred firm and the referral ledger, with the approval consumed atomically; idempotent. Refused if the referral changed since you previewed.",
      inputSchema: { ...referralArgs, approvalRef: z.string().min(1).describe("From preview_amend_referral_fee (user-confirmed)") },
    },
    async (a) => {
      const gate = await directorGate();
      if (gate) return out(gate);
      const sale = await loadSale(String(a.saleRef));
      if (!sale) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      if (!sale.referredFirmId) return out("No referred solicitor firm is set on this sale. Attach one in the app first.");
      const newFee = a.feeInPounds !== undefined ? toPence(Number(a.feeInPounds)) : sale.referralFee;
      const newReceived = a.received !== undefined ? !!a.received : sale.referralFeeReceived;
      const binding = { action: "amend_referral_fee", agencyId: bindingAgencyId, saleId: sale.id, payloadHash: hashPayload({ newFee, newReceived, firmId: sale.referredFirmId }), stateVersion: `referral:${sale.referredFirmId}:${sale.referralFee ?? "none"}:${sale.referralFeeReceived ? 1 : 0}` };
      try {
        const { executeReferralChangeWithApproval } = await import("@/lib/services/mcp-sale-edit");
        const res = await executeReferralChangeWithApproval({ ref: String(a.approvalRef), expected: binding, idempotencyKey: `amendreferral:${String(a.approvalRef)}`, actorUserId: actor.userId, grantId: actor.grantId, transactionId: sale.id, data: { referredFirmId: sale.referredFirmId, referralFee: newFee, referralFeeReceived: newReceived }, scope });
        if ("replay" in res) return out("That referral change was already applied; nothing changed again.", { changed: false, duplicate: true });
        return out(`Updated the referral fee to ${gbp(newFee)}${newReceived ? " (received)" : ""}.`, { changed: true });
      } catch (err) {
        return out(`Not changed: ${(err as Error).message}. If the referral changed since you previewed, preview again.`, { changed: false });
      }
    },
  );

  // §1e — director-only solicitor referral READ-BACK: firm, fee, VAT treatment, received status,
  // and the matching Referral ledger entry. Read-only; Referral is parent-visible to the restricted
  // role. A non-director is refused with role-neutral wording.
  server.registerTool(
    "get_referral",
    {
      title: "Read the solicitor referral (director-only)",
      description: "DIRECTOR-ONLY. Read the solicitor referral recorded on a sale: the referred firm, fee, VAT treatment, received status, and the matching referral-ledger entry (kind, firm snapshot, fee, VAT, status, received). Read-only — amend with preview_amend_referral_fee.",
      inputSchema: { ...saleRef },
    },
    async (a) => {
      const gate = await directorGate("read");
      if (gate) return out(gate);
      const sale = await loadSale(String(a.saleRef));
      if (!sale) return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      if (!sale.referredFirmId) return out("No solicitor referral is recorded on this sale.", { referral: null });
      const name = await firmName(sale.referredFirmId);
      const vatLabel = sale.referralFeeVat === "inclusive" ? "VAT inclusive" : sale.referralFeeVat === "none" ? "no VAT" : "plus VAT";
      const ledgerRows = await mcp.withScope(scope, (tx) => tx.referral.findMany({ where: { transactionId: sale.id, solicitorFirmId: sale.referredFirmId! }, select: { kind: true, firmNameSnapshot: true, feePence: true, vat: true, status: true, receivedAt: true } })).catch(() => [] as Array<{ kind: string; firmNameSnapshot: string; feePence: number | null; vat: string; status: string; receivedAt: Date | null }>);
      return out(
        `Solicitor referral on this sale: ${name ?? "the referred firm"} — fee ${gbp(sale.referralFee)} (${vatLabel}), ${sale.referralFeeReceived ? "received" : "not received"}. ${ledgerRows.length ? `${ledgerRows.length} ledger entr${ledgerRows.length === 1 ? "y" : "ies"} recorded.` : "No ledger entry recorded yet."}`,
        {
          referral: {
            firm: name,
            fee: gbp(sale.referralFee),
            vat: sale.referralFeeVat,
            received: sale.referralFeeReceived,
            ledger: ledgerRows.map((l) => ({ kind: l.kind, firm: l.firmNameSnapshot, fee: gbp(l.feePence), vat: l.vat, status: l.status, received: !!l.receivedAt })),
          },
        },
      );
    },
  );
}
