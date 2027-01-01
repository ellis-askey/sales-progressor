// lib/mcp/repo/canonical-invite.ts
//
// Phase 3 Batch 3B — client PORTAL invitations (class C).
//
//   preview_invite_to_portal  -> mint a bound approval (emails a contact their portal link)
//   invite_to_portal          -> execute: send/resend the portal invite (held on staging)
//
// Discovery + scope checks run on the RESTRICTED tsp_mcp role (Contact is parent-visible); the
// SEND + the "Portal invite" bookkeeping run through the canonical app-client bridge
// (lib/services/mcp-invite.ts), which re-checks the approval binding AND re-verifies scope. This
// file therefore NEVER imports the privileged client. External delivery is intercepted on every
// non-production environment (reported HELD); the invitation record (read-back) persists regardless.
//
// v1 scope: invite/resend an EXISTING portal-eligible contact. The one-shot "create a new contact
// AND invite" is two canonical steps today (manage_contact create (3A, class D) then this), so it
// is intentionally not a combined tool here — no capability is lost.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { liveContacts } from "./current-buyer";
import { createPersistentApproval, hashPayload, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import { extractFirstName } from "@/lib/contacts/displayName";
import { emailPreviewPayload, portalInviteReuseNote } from "@/lib/mcp/preview-disclosure";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}
function agencyOf(scope: AccessScope): string {
  return scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
}

type PortalContact = { id: string; name: string; email: string | null; roleType: string; portalToken: string | null; portalEligible: boolean; suppressed: boolean; propertyAddress: string };

export function registerCanonicalInviteTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const agencyId = agencyOf(scope);
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };

  // Resolve a contact on an in-scope sale, SERVER-SIDE through the restricted role (Contact is
  // parent-transaction-visible, so an out-of-scope contact simply isn't found). Returns null when
  // the sale isn't in scope or the contact isn't on it.
  async function loadContact(saleRef: string, contactId: string): Promise<PortalContact | null> {
    return mcp.withScope(scope, async (tx) => {
      const sale = await tx.propertyTransaction.findFirst({ where: scopeOwnershipWhere(scope, saleRef), select: { id: true, propertyAddress: true, activeBuyerRoundId: true } });
      if (!sale) return null;
      const c = await tx.contact.findFirst({
        where: { id: contactId, propertyTransactionId: sale.id, ...liveContacts(sale.activeBuyerRoundId) },
        select: { id: true, name: true, email: true, roleType: true, portalToken: true, portalEligible: true, unsubscribedAt: true, emailBouncedAt: true },
      });
      if (!c) return null;
      return { id: c.id, name: c.name, email: c.email, roleType: c.roleType, portalToken: c.portalToken, portalEligible: c.portalEligible, suppressed: !!c.unsubscribedAt || !!c.emailBouncedAt, propertyAddress: sale.propertyAddress };
    }).catch(() => null);
  }

  server.registerTool(
    "preview_invite_to_portal",
    {
      title: "Preview emailing a client their portal link + mint an approval",
      description:
        "Preview sending (action:invite) or re-sending (action:resend) a client their secure portal link by email, and mint a bound approval the user must independently confirm. Pass the contact's ref (from get_sale_contacts). The contact must already exist and be portal-eligible with an email on record (to add a brand-new client first, use manage_contact create). Nothing is sent here. On staging the send is intercepted (held); the invitation is still recorded so you can read it back.",
      inputSchema: {
        saleRef: z.string().min(1),
        contactRef: z.string().min(1).describe("The contact id (ref) from get_sale_contacts (the client to invite)"),
        action: z.enum(["invite", "resend"]).describe("invite = first send; resend = send the link again"),
      },
    },
    async (a) => {
      const action = String(a.action) as "invite" | "resend";
      const c = await loadContact(String(a.saleRef), String(a.contactRef));
      if (!c) return out("No such client on that sale within your permitted scope. No approval issued.");
      if (!c.portalEligible) return out(`${extractFirstName(c.name) || "That contact"} isn't set up for portal access, so there's no link to send. No approval issued.`);
      if (!c.email) return out(`${extractFirstName(c.name) || "That contact"} has no email on record, so a portal link can't be sent. No approval issued.`);
      if (c.suppressed) return out(`${extractFirstName(c.name) || "That contact"} has opted out or their address previously bounced, so we won't email them. No approval issued.`);
      const { preparePortalInvite } = await import("@/lib/services/mcp-invite");
      const { isMcpDeliveryLive } = await import("@/lib/services/mcp-controls");
      const deliveryLive = await isMcpDeliveryLive().catch(() => false);
      const origin = process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";
      const saleId = String(a.saleRef);
      const plan = await preparePortalInvite({ saleId, contactId: c.id, action }, scope, origin, deliveryLive).catch(() => null);
      if (!plan || plan.token !== c.portalToken || plan.rendered.contact.email !== c.email || plan.rendered.contact.name !== c.name)
        return out("Check portal access, the current recipient and the invitation in TSP. No approval issued.");
      const payloadHash = hashPayload({ contactId: c.id, action });
      const appr = await createPersistentApproval(mcp, actor.userId, {
        action: "invite_to_portal", agencyId, saleId, payloadHash, stateVersion: plan.stateVersion,
      }, plan.display, undefined, actor.grantId);
      const url = approvalUrl(appr.ref);
      const result = deliveryLive ? "TSP will try to send the email after approval." : "Delivery will be HELD. No external email.";
      return out("Review the portal invitation for " + c.name + " (" + c.email + "). " + result + portalInviteReuseNote(action) +
        (url ? "\n[Open for approval](" + url + ")" : "") +
        "\nAfter approval call invite_to_portal with the same saleRef, contactRef and action. Nothing has been sent.",
        { approvalRef: appr.ref, approvalUrl: url, expiresInS: appr.expiresInS, requiresUserConfirmation: true,
          ...emailPreviewPayload(plan.preview, "portal") });
    },
  );

  server.registerTool(
    "invite_to_portal",
    {
      title: "Send an approved portal invite",
      description:
        "Send (or re-send) a client their portal link using an approvalRef from preview_invite_to_portal. Succeeds only if the user independently confirmed this exact invite; refused if the recipient's email changed since preview. On staging delivery is INTERCEPTED (held, never sent); the invitation is still RECORDED on the file so it reads back. Acceptance is never confirmed delivery. Idempotent: a retry cannot send or record a second invite.",
      inputSchema: {
        saleRef: z.string().min(1),
        contactRef: z.string().min(1),
        action: z.enum(["invite", "resend"]),
        approvalRef: z.string().min(1).describe("From preview_invite_to_portal (must be user-confirmed)"),
      },
    },
    async (a) => {
      const action = String(a.action) as "invite" | "resend";
      const approvalRef = String(a.approvalRef);
      const corr = `invite_to_portal:${action}:${approvalRef}`;
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "invite_to_portal", action, outcome: "attempted" }).catch(() => {});
      try {
        const c = await loadContact(String(a.saleRef), String(a.contactRef));
        if (!c) return out("No such client on that sale within your permitted scope.");
        if (!c.portalEligible || !c.email || !c.portalToken || c.suppressed) {
          return out("Check portal access and the current email address in TSP. No invitation sent.", { recorded: false, sentExternally: false });
        }
        const { isMcpDeliveryLive } = await import("@/lib/services/mcp-controls");
        const deliveryLive = await isMcpDeliveryLive().catch(() => false);
        const origin = process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";
        const { executePortalInviteWithApproval, preparePortalInvite } = await import("@/lib/services/mcp-invite");
        const saleId = String(a.saleRef);
        const plan = await preparePortalInvite({ saleId, contactId: c.id, action }, scope, origin, deliveryLive);
        if (!plan || plan.token !== c.portalToken) throw new Error("Review expired");
        const binding = { action: "invite_to_portal", agencyId, saleId,
          payloadHash: hashPayload({ contactId: c.id, action }), stateVersion: plan.stateVersion };
        const res = await executePortalInviteWithApproval({
          ref: approvalRef, expected: binding, idempotencyKey: `inviteportal:${approvalRef}`, actorUserId: actor.userId,
          actorRole: null, grantId: actor.grantId, action, contactId: c.id, token: c.portalToken, saleId, scope, origin, deliveryLive,
        });
        if ("error" in res) {
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId,
            tool: "invite_to_portal", action, saleId, outcome: "failed" }).catch(() => {});
          return out(res.error, { sentExternally: false, delivered: false, delivery: "failed" });
        }
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "invite_to_portal", action, saleId: String(a.saleRef), outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : res.held ? "recorded HELD" : "sent" }).catch(() => {});
        if ("replay" in res) return out("This approval was already used. Check the file for the outcome. No second email sent.", { duplicate: true });
        const name = extractFirstName(c.name) || c.name;
        const reuse = portalInviteReuseNote(action);
        const receipt = res.recorded ? "Recorded on the file." : "The file record could not be confirmed. Check before retrying.";
        return out(
          res.held
            ? "Recorded the invitation for " + name + ". Delivery is held. No email has been sent." + reuse
            : "The email service accepted the invitation for " + name + ". Delivery is unconfirmed. " + receipt + reuse,
          { recorded: res.recorded, delivery: res.held ? "intercepted_held" : "queued", delivered: false,
            sentExternally: !res.held, credentialReused: action === "resend" },
        );
      } catch {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId,
          tool: "invite_to_portal", action, outcome: "failed" }).catch(() => {});
        return out("Could not confirm this invitation. Check the file and recipient before requesting a fresh review.", { delivery: "unconfirmed" });
      }
    },
  );
}
