// lib/mcp/repo/canonical-contact.ts
//
// Phase 3 Batch 3A — contact management, run through the SAME canonical contact services
// the UI uses (createContactForScope / updateContactForScope / reissuePortalTokenForScope,
// extracted verbatim in commit 1), never reimplemented.
//
//   manage_contact(action:"create")            -> class D (internal, no send, no approval)
//   preview_contact_change(action:edit|reissue) -> mints a bound approval
//   manage_contact(action:"edit"|"reissue_portal_link", approvalRef) -> class C execute
//
// Why create is class D (not C): adding a contact sends NOTHING, is reversible, and mints a
// portal token that is NOT delivered (an invite is a separate class-C tool). Why edit +
// reissue are class C: editing a principal's email REDIRECTS an existing client's future
// comms, and reissuing the portal link INVALIDATES the live link the client already holds —
// both are client-relied-upon changes. (Doc 45 §2.2, founder decision 5.)
//
// create NEVER silently replaces an existing principal (it INSERTs a new row; the canonical
// dedupe refuses a duplicate phone/email on the same file), NEVER redirects existing comms
// (it touches no existing row), NEVER grants unintended portal access (a non-principal is
// portal-eligible only when explicitly opted in), and sends nothing (founder decision 5).
//
// Directory additions and agency variations use the reviewed sale service with
// a fresh signed-in approval and no new grants. Ordinary contact changes
// run on the restricted tsp_mcp role inside one scoped transaction. The internal
// activity note is written INLINE in that tx (the manage_chase precedent — logActivity keeps
// its god-mode branch on the UI path, which MCP actors can never be). Idempotent + audited.

import { z } from "zod";
import { directoryEdit } from "@/lib/mcp/actions/professional-directory";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { isLiveContact } from "./current-buyer";
import {
  createPersistentApproval,
  consumeAndExecute,
  hashPayload,
  recordPersistentAudit,
  executeIdempotentWrite,
} from "@/lib/mcp/actions/persistence";
import {
  createContactForScope,
  updateContactForScope,
  reissuePortalTokenForScope,
} from "@/lib/services/contacts";
import { touchLastActivity } from "@/lib/services/activity";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}
function agencyOf(scope: AccessScope): string {
  return scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
}

// A dedupe conflict is a friendly refusal, not a 500. Thrown inside the write tx so the
// transaction (and any idempotency key) rolls back cleanly, then mapped to a plain message.
class ContactDuplicateError extends Error {
  constructor(public readonly kind: "phone" | "email", public readonly withName: string) {
    super(`duplicate ${kind}`);
  }
}

type ContactRow = { id: string; name: string; email: string | null; phone: string | null; isPrincipal: boolean; portalEligible: boolean; transactionId: string };

export function registerCanonicalContactTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const agencyId = agencyOf(scope);
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };

  async function ownsSale(saleId: string): Promise<boolean> {
    return !!(await mcp.withScope(scope, (tx) => tx.propertyTransaction.findFirst({ where: scopeOwnershipWhere(scope, saleId), select: { id: true } })).catch(() => null));
  }
  // Restricted-role read of a contact (parent-visible RLS => only in-scope rows).
  async function loadContact(contactId: string): Promise<ContactRow | null> {
    return mcp.withScope(scope, async (tx) => {
      // Under tsp_mcp the mcp_contact_read RLS is parent-transaction-visible, so a contact
      // outside the caller's scope is simply not returned (id-only lookup is fail-closed).
      const c = await tx.contact.findFirst({
        where: { id: contactId },
        select: { id: true, name: true, email: true, phone: true, isPrincipal: true, portalEligible: true, propertyTransactionId: true },
      });
      if (!c?.propertyTransactionId || !await isLiveContact(tx, scope, c.propertyTransactionId, c.id)) return null;
      return { id: c.id, name: c.name, email: c.email, phone: c.phone, isPrincipal: c.isPrincipal, portalEligible: c.portalEligible, transactionId: c.propertyTransactionId };
    }).catch(() => null);
  }
  // The live contact signature bound into an edit/reissue approval; a drift (the contact was
  // edited, made (in)eligible, or the portal link rotated since preview) changes it ->
  // consumeAndExecute refuses the stale approval and a fresh preview is required.
  const contactStateVersion = (c: ContactRow): string => `name:${c.name}|email:${c.email ?? ""}|phone:${c.phone ?? ""}|principal:${c.isPrincipal}|eligible:${c.portalEligible}`;

  server.registerTool(
    "preview_contact_change",
    {
      title: "Review a contact or professional directory change",
      description:
        "For action directory use only transactionId and directory. Search first. Use new_firm or add_handler for shared professional details, never clients. A new solicitor needs a direct phone and email. For private details use agency_details for the named solicitor on this file. This affects the agency’s other files too. Review each change independently in TSP. " +
        "To remove a contact use remove with transactionId and contactId from the same file. This permanently removes an unused contact. File history and the last principal client are protected. Use buyer replacement separately. " +
        "Show the consequence of editing a contact's details or resetting their portal link WITHOUT changing anything, and mint a bound approval the user must independently confirm. " +
        "Actions: edit (change name/phone/email - note: changing the email REDIRECTS where this client's future emails go; the existing portal link keeps working); " +
        "reissue_portal_link (mint a fresh portal link - the client's EXISTING link stops working immediately). " +
        "To ADD a contact use manage_contact(action:\"create\") directly (that needs no approval). Nothing is changed here.",
      inputSchema: {
        action: z.enum(["edit", "reissue_portal_link", "remove", "directory"]),
        directory: directoryEdit.optional(),
        transactionId: z.string().min(1).max(128).optional().describe("Required for removal and directory. Use the same sale as get_sale_contacts."),
        contactId: z.string().min(1).optional().describe("Contact id (from get_sale_contacts)"),
        name: z.string().optional().describe("New name (edit)"),
        phone: z.string().nullable().optional().describe("New phone, or null to clear (edit)"),
        email: z.string().nullable().optional().describe("New email, or null to clear (edit)"),
      },
    },
    async (a) => {
      if (a.action === "directory") {
        const { action, transactionId, ...input } = a;
        const { changeProfessional } = await import("@/lib/services/mcp-professional-directory");
        return changeProfessional({ mcp, scope, actor, baseUrl }, { saleRef: transactionId, ...input });
      }
      if (a.directory !== undefined || !a.contactId) return out("Use directory only for a professional. Other contact changes need the contact details.");
      if (a.action==="remove") {
        const {action,transactionId,...input}=a;
        const {removeParty}=await import("@/lib/services/mcp-sale-parties");
        return removeParty({mcp,scope,actor,baseUrl},{saleRef:transactionId,...input});
      }
      if (a.transactionId!==undefined) return out("Give a sale reference here only for removal.");
      const action = String(a.action) as "edit" | "reissue_portal_link";
      const cp = await loadContact(String(a.contactId));
      if (!cp) return out("No contact found for that contactId within your permitted scope.");
      if (action === "edit") {
        const name = a.name !== undefined ? String(a.name) : cp.name;
        const phone = a.phone !== undefined ? (a.phone === null ? null : String(a.phone)) : cp.phone;
        const email = a.email !== undefined ? (a.email === null ? null : String(a.email)) : cp.email;
        const emailChanged = (email ?? "") !== (cp.email ?? "");
        const consequence = emailChanged
          ? `Changing the email to ${email ?? "(none)"} redirects where ${cp.name}'s future emails are sent. Their existing portal link keeps working.`
          : "Updates the contact's details. No email is sent and the portal link is unchanged.";
        const payloadHash = hashPayload({ contactId: cp.id, name: name.trim(), phone: phone?.trim() || null, email: email?.trim() || null });
        const display = { kind: "generic" as const, heading: `Edit contact: ${cp.name}`, rows: [{ label: "Name", value: name.trim() }, { label: "Phone", value: phone?.trim() || "(none)" }, { label: "Email", value: email?.trim() || "(none)" }], body: consequence, bodyLabel: "Consequence" };
        const appr = await createPersistentApproval(mcp, actor.userId, { action: "contact_edit", agencyId, saleId: cp.transactionId, payloadHash, stateVersion: contactStateVersion(cp) }, display, undefined, actor.grantId);
        const url = approvalUrl(appr.ref);
        return out(`${consequence} Nothing is changed yet.${url ? `\n[Open for approval](${url})` : ""}\nThen call manage_contact(action:"edit") with the same contactId, the SAME fields, and this approvalRef.`, { approvalRef: appr.ref, approvalUrl: url, requiresUserConfirmation: true });
      }
      // reissue_portal_link
      const consequence = `Resets ${cp.name}'s portal link. Their EXISTING link stops working immediately; you must share the new one. No email is sent by this action.`;
      const payloadHash = hashPayload({ contactId: cp.id, op: "reissue" });
      const display = { kind: "generic" as const, heading: `Reset portal link: ${cp.name}`, rows: [{ label: "Contact", value: cp.name }], body: consequence, bodyLabel: "Consequence" };
      const appr = await createPersistentApproval(mcp, actor.userId, { action: "contact_reissue_link", agencyId, saleId: cp.transactionId, payloadHash, stateVersion: contactStateVersion(cp) }, display, undefined, actor.grantId);
      const url = approvalUrl(appr.ref);
      return out(`${consequence} Nothing is changed yet.${url ? `\n[Open for approval](${url})` : ""}\nThen call manage_contact(action:"reissue_portal_link") with the same contactId and this approvalRef.`, { approvalRef: appr.ref, approvalUrl: url, requiresUserConfirmation: true });
    },
  );

  server.registerTool(
    "manage_contact",
    {
      title: "Save a contact or approved directory change",
      description:
        "For directory use the same transactionId and exact directory object from preview_contact_change and its separately confirmed approvalRef. A directory addition does not assign the firm. " +
        "Use remove with the exact transactionId and contactId after separate approval in preview_contact_change. Removal is permanent. " +
        "create (ADD a new vendor/purchaser contact - internal, no approval needed; sends NOTHING; mints a portal link that is NOT sent until you invite_to_portal; refused if another contact on the file already has that phone/email - it never edits an existing contact); " +
        "edit (change name/phone/email - REQUIRES an approvalRef from preview_contact_change because changing an email redirects the client's comms); " +
        "reissue_portal_link (reset the portal link - REQUIRES an approvalRef because it invalidates the client's existing link). " +
        "Ordinary changes use idempotencyKey. Removal and directory changes use the exact approval once.",
      inputSchema: {
        action: z.enum(["create", "edit", "reissue_portal_link", "remove", "directory"]),
        directory: directoryEdit.optional(),
        transactionId: z.string().optional().describe("Sale id for create, remove or directory"),
        contactId: z.string().optional().describe("Contact id (edit / reissue_portal_link), from get_sale_contacts"),
        role: z.enum(["vendor", "purchaser"]).optional().describe("Which client (create). Solicitors/brokers are set with assign_solicitor / assign_broker, not here."),
        name: z.string().optional().describe("Contact name (create / edit)"),
        phone: z.string().nullable().optional().describe("Phone (create / edit)"),
        email: z.string().nullable().optional().describe("Email (create / edit)"),
        isPrincipal: z.boolean().optional().describe("Create: a principal (the real client) is portal-eligible; a helper (false) is not unless portalEligible is set."),
        portalEligible: z.boolean().optional().describe("Create: give a non-principal helper portal/email access (default false)."),
        approvalRef: z.string().optional().describe("Required for directory, remove, edit or reissue_portal_link - from preview_contact_change."),
        idempotencyKey: z.string().optional().describe("Pass so a retry cannot double-apply"),
      },
    },
    async (a) => {
      if (a.action === "directory") {
        if (!a.approvalRef) return out("Approve this directory change in TSP first.");
        const { action, transactionId, approvalRef, ...input } = a;
        const { changeProfessional } = await import("@/lib/services/mcp-professional-directory");
        return changeProfessional({ mcp, scope, actor, baseUrl }, { saleRef: transactionId, ...input }, approvalRef);
      }
      if (a.directory !== undefined) return out("Use directory only for a professional. Other contact changes need the contact details.");
      if (a.action==="remove") {
        if (!a.approvalRef) return out("Review and approve the exact removal in TSP first.");
        const {action,transactionId,approvalRef,...input}=a;
        const {removeParty}=await import("@/lib/services/mcp-sale-parties");
        return removeParty({mcp,scope,actor,baseUrl},{saleRef:transactionId,...input},approvalRef);
      }
      const action = String(a.action) as "create" | "edit" | "reissue_portal_link";
      const idempotencyKey = a.idempotencyKey ? String(a.idempotencyKey) : undefined;

      if (action === "create") {
        if (!a.transactionId || !a.role || !a.name) return out("create needs transactionId, role (vendor | purchaser) and name.");
        if (!(await ownsSale(String(a.transactionId)))) return out("No sale found for that transactionId within your permitted scope.");
        const roleType = a.role === "vendor" ? "vendor" : "purchaser";
        const corr = idempotencyKey ?? `manage_contact:create:${a.transactionId}:${String(a.name)}`;
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_contact", action, saleId: String(a.transactionId), outcome: "attempted" }).catch(() => {});
        try {
          const input = {
            propertyTransactionId: String(a.transactionId),
            name: String(a.name),
            phone: a.phone != null ? String(a.phone) : null,
            email: a.email != null ? String(a.email) : null,
            roleType: roleType as "vendor" | "purchaser",
            isPrincipal: a.isPrincipal,
            portalEligible: a.portalEligible,
          };
          const { duplicate: idemReplay, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, async (tx) => {
            const r = await createContactForScope(input, scope, tx);
            if (!r.ok) throw new ContactDuplicateError(r.duplicate.kind, r.duplicate.withName);
            // Internal activity note inline in the restricted tx (the manage_chase precedent).
            await tx.outboundMessage.create({ data: { transactionId: input.propertyTransactionId, type: "internal_note", contactIds: [], content: `${input.name} added as ${roleType}.`, createdById: actor.userId, isAuditNote: true } });
            await touchLastActivity(input.propertyTransactionId, tx);
            return r.contact;
          });
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_contact", action, saleId: String(a.transactionId), outcome: "completed", resultSummary: idemReplay ? "idempotent replay" : `created contact ${(result as { id?: string })?.id ?? "?"}` }).catch(() => {});
          if (idemReplay) return out("That contact was already added - nothing changed.", { duplicate: true });
          return out(`Added ${input.name} as the ${roleType}. A portal link was created but NOT sent - use invite_to_portal to send it. No email was sent.`, { contactId: (result as { id?: string })?.id ?? null, portalInviteSent: false });
        } catch (err) {
          if (err instanceof ContactDuplicateError) {
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_contact", action, saleId: String(a.transactionId), outcome: "failed", resultSummary: `duplicate ${err.kind}` }).catch(() => {});
            return out(`Not added: a contact on this file already has that ${err.kind} (${err.withName}). I did not change the existing contact. Use manage_contact(action:"edit") to update that contact, or supply a different ${err.kind}.`);
          }
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_contact", action, saleId: String(a.transactionId), outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
          return out(`Could not add the contact: ${(err as Error).message}`);
        }
      }

      // edit / reissue_portal_link — class C, require an approvalRef
      if (!a.approvalRef) return out(`${action} needs an approvalRef from preview_contact_change.`);
      if (!a.contactId) return out(`${action} needs a contactId.`);
      const approvalRef = String(a.approvalRef);
      const corr = `manage_contact:${action}:${approvalRef}`;
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_contact", action, outcome: "attempted" }).catch(() => {});
      try {
        const cp = await loadContact(String(a.contactId));
        if (!cp) return out("No contact found for that contactId within your permitted scope.");
        if (action === "edit") {
          const name = a.name !== undefined ? String(a.name) : cp.name;
          const phone = a.phone !== undefined ? (a.phone === null ? null : String(a.phone)) : cp.phone;
          const email = a.email !== undefined ? (a.email === null ? null : String(a.email)) : cp.email;
          const payloadHash = hashPayload({ contactId: cp.id, name: name.trim(), phone: phone?.trim() || null, email: email?.trim() || null });
          const binding = { action: "contact_edit", agencyId, saleId: cp.transactionId, payloadHash, stateVersion: contactStateVersion(cp) };
          await consumeAndExecute(mcp, scope, actor.userId, { ref: approvalRef, expected: binding, idempotencyKey: `contact:edit:${approvalRef}`, executingGrantId: actor.grantId }, async (tx) => {
            if (!await isLiveContact(tx, scope, cp.transactionId, cp.id)) throw new Error("This contact is no longer on the current sale.");
            const r = await updateContactForScope({ id: cp.id, transactionId: cp.transactionId, name, phone, email }, scope, tx);
            if (!r.ok) throw new ContactDuplicateError(r.duplicate.kind, r.duplicate.withName);
            await tx.outboundMessage.create({ data: { transactionId: cp.transactionId, type: "internal_note", contactIds: [], content: `${r.name}'s contact details updated.`, createdById: actor.userId, isAuditNote: true } });
            await touchLastActivity(cp.transactionId, tx);
            return { result: r, summary: `edited ${cp.id}` };
          });
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_contact", action, saleId: cp.transactionId, outcome: "completed", resultSummary: "edited" }).catch(() => {});
          const emailChanged = (email ?? "") !== (cp.email ?? "");
          return out(`Updated ${cp.name}'s details.${emailChanged ? " Future emails to this client now go to the new address; their existing portal link still works." : ""}`, { contactId: cp.id, emailChanged });
        }
        // reissue_portal_link
        const payloadHash = hashPayload({ contactId: cp.id, op: "reissue" });
        const binding = { action: "contact_reissue_link", agencyId, saleId: cp.transactionId, payloadHash, stateVersion: contactStateVersion(cp) };
        await consumeAndExecute(mcp, scope, actor.userId, { ref: approvalRef, expected: binding, idempotencyKey: `contact:reissue:${approvalRef}`, executingGrantId: actor.grantId }, async (tx) => {
          if (!await isLiveContact(tx, scope, cp.transactionId, cp.id)) throw new Error("This contact is no longer on the current sale.");
          const r = await reissuePortalTokenForScope(cp.id, cp.transactionId, scope, tx);
          await tx.outboundMessage.create({ data: { transactionId: cp.transactionId, type: "internal_note", contactIds: [], content: `Portal access link reset for ${r.name}.`, createdById: actor.userId, isAuditNote: true } });
          await touchLastActivity(cp.transactionId, tx);
          return { result: r, summary: `reissued ${cp.id}` };
        });
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_contact", action, saleId: cp.transactionId, outcome: "completed", resultSummary: "portal link reset" }).catch(() => {});
        return out(`Reset ${cp.name}'s portal link. Their previous link no longer works - share the new one with them. No email was sent.`, { contactId: cp.id, portalLinkReset: true });
      } catch (err) {
        if (err instanceof ContactDuplicateError) {
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_contact", action, outcome: "failed", resultSummary: `duplicate ${err.kind}` }).catch(() => {});
          return out(`Not changed: another contact on this file already has that ${err.kind} (${err.withName}).`);
        }
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_contact", action, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not done: ${(err as Error).message}. If the contact changed since you previewed, preview again.`);
      }
    },
  );
}
