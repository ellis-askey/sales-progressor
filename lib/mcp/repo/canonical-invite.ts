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
const PORTAL_INVITE_STATE = "invite-portal-v1";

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
      const label = c.roleType === "vendor" ? "seller" : "buyer";
      // Render the ACTUAL email (sender, subject, body) for the approval, redacting the secure
      // link, so the user sees exactly what would be sent before approving.
      let rendered: { from: string; replyTo: string | null; subject: string; bodyPreview: string } | null = null;
      if (c.portalToken) {
        const origin = process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";
        const { renderPortalInvitePreview } = await import("@/lib/services/mcp-invite");
        const r = await renderPortalInvitePreview(c.portalToken, origin).catch(() => null);
        if (r && !("error" in r)) rendered = r;
      }
      const consequence = `Emails ${c.name} (${c.email}), the ${label}, their secure portal link for ${c.propertyAddress}.${rendered ? ` Sender: ${rendered.from}. Subject: "${rendered.subject}".` : ""}${portalInviteReuseNote(action)} It's recorded on the file as an invite. On staging the email is HELD (not delivered).`;
      const payloadHash = hashPayload({ contactId: c.id, action });
      const display = { kind: "email" as const, heading: `${action === "resend" ? "Re-send" : "Send"} the portal link to ${extractFirstName(c.name) || c.name}`, rows: [{ label: "Property", value: c.propertyAddress }, { label: "From", value: rendered?.from ?? "the agency's authorised sender" }, ...(rendered?.replyTo ? [{ label: "Reply-to", value: rendered.replyTo }] : []), { label: "To", value: `${c.name} <${c.email}>` }, { label: "Side", value: label }, { label: "Subject", value: rendered?.subject ?? "Your secure portal link" }], body: rendered?.bodyPreview ?? consequence, bodyLabel: rendered ? "Email (secure link redacted)" : "Consequence" };
      const appr = await createPersistentApproval(mcp, actor.userId, { action: "invite_to_portal", agencyId, saleId: String(a.saleRef), payloadHash, stateVersion: `${PORTAL_INVITE_STATE}:${c.email}` }, display, undefined, actor.grantId);
      const url = approvalUrl(appr.ref);
      return out(`${consequence} Nothing is sent yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\nThen call invite_to_portal with the same saleRef/contactRef/action and this approvalRef.`, { approvalRef: appr.ref, approvalUrl: url, requiresUserConfirmation: true, ...emailPreviewPayload(rendered) });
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
        if (!c.email || !c.portalToken) return out(`${extractFirstName(c.name) || "That contact"} has no portal link to send.`);
        if (c.suppressed) return out(`${extractFirstName(c.name) || "That contact"} has opted out or bounced; not sent.`);
        const payloadHash = hashPayload({ contactId: c.id, action });
        const binding = { action: "invite_to_portal", agencyId, saleId: String(a.saleRef), payloadHash, stateVersion: `${PORTAL_INVITE_STATE}:${c.email}` };
        const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
        const deliveryLive = (await getMcpDeliveryMode().catch(() => "intercept")) === "live";
        const origin = process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";
        const { executePortalInviteWithApproval } = await import("@/lib/services/mcp-invite");
        const res = await executePortalInviteWithApproval({
          ref: approvalRef, expected: binding, idempotencyKey: `inviteportal:${approvalRef}`, actorUserId: actor.userId, actorRole: null, grantId: actor.grantId,
          token: c.portalToken, saleId: String(a.saleRef), scope, origin, deliveryLive,
        });
        if ("error" in res) throw new Error(res.error);
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "invite_to_portal", action, saleId: String(a.saleRef), outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : res.held ? "recorded HELD" : "sent" }).catch(() => {});
        if ("replay" in res) return out(`That invite was already sent — nothing changed.`, { duplicate: true });
        const name = extractFirstName(c.name) || c.name;
        const reuse = portalInviteReuseNote(action);
        return out(
          res.held
            ? `Recorded a portal invite to ${name} on the file. Delivery is INTERCEPTED on this environment — the email is HELD and has NOT been sent or delivered. Never report it as sent/delivered.${reuse}`
            : `Sent ${name} their portal link and recorded it on the file. This is acceptance, not confirmed delivery.${reuse}`,
          { recorded: true, delivery: res.held ? "intercepted_held" : "queued", delivered: false, sentExternally: !res.held, credentialReused: action === "resend" },
        );
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "invite_to_portal", action, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not sent: ${(err as Error).message}. If the client's email changed since you previewed, preview again.`);
      }
    },
  );
}
