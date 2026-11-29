// lib/mcp/comms-tools.ts
//
// Communication tools for P-H: prepare_email (drafting context), preview_email
// (render the exact email + mint a PENDING approval the user must independently
// confirm), send_email (send only after human confirmation, via the durable
// outbox + captured transport). Agency isolation is the same real scope guard;
// the sender + recipient address are resolved SERVER-SIDE (never AI-supplied);
// acceptance is never reported as delivery.
//
// Reuse note: resolveSender here stands in for resolveAgencySenderForTransaction
// and the outbox stands in for the canonical OutboundEmailQueue (ADR-006). The
// approval + guarded-write pipeline is exactly the one P-F/P-G already use — a
// milestone preview token is NOT a human approval, so Claude cannot approve the
// email it just drafted.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { SyntheticSale } from "@/lib/mcp/synthetic/fixtures";
import { readableSaleByRef } from "@/lib/mcp/scope";
import { recordAudit, type McpActor } from "@/lib/mcp/audit";
import { runGuardedWrite, type WriteCtx } from "@/lib/mcp/actions/execute";
import { createPendingApproval, hashPayload } from "@/lib/mcp/actions/approval";
import { getContacts } from "@/lib/mcp/synthetic/detail";
import { resolveSender, resolveRecipientAddress, isSuppressed } from "@/lib/mcp/comms/recipients";
import { enqueue, drain, getIntent, type Provider } from "@/lib/mcp/comms/outbox";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}

// Server-decided provider (never AI-chosen). Synthetic: agency-b uses the
// platform sender (SendGrid, webhook-confirmed); the rest use the agency's
// connected mailbox (Graph, Sent-Items-confirmed with ingestion delay).
function resolveProvider(sale: SyntheticSale): Provider {
  return sale.agencyId === "agency-b" ? "sendgrid" : "graph";
}
const providerNote: Record<Provider, string> = {
  graph: "accepted by the connected mailbox (Graph 202); sending is confirmed later by Sent-Items ingestion",
  smtp: "accepted by SMTP relay; sending confirmed by the Sent-Items copy",
  sendgrid: "accepted by SendGrid (202); delivery confirmed later by the webhook",
};

// The exact-email payload bound into the approval. Identical construction in
// preview_email and send_email so the hash matches only for the SAME email.
function emailPayload(recipientRef: string, subject: string, body: string, from: string) {
  return { recipientRef, subject, body, from };
}
const EMAIL_STATE_VERSION = "email-v1";

export function registerCommsTools(server: McpServer, scope: AccessScope, sales: SyntheticSale[], actor: McpActor): void {
  const ctx: WriteCtx = { actor, scope, sales };
  const saleRef = { saleRef: z.string().min(1).describe("The sale reference, e.g. SALE-A1") };

  // ── prepare_email: context for drafting a personalised email ──
  server.registerTool(
    "prepare_email",
    {
      title: "Prepare to email a client",
      description: "Gather the context to draft a personalised email to one party on a sale: their preferred name, the resolved sender identity, the relevant facts, and whether they've opted out. Returns NO raw address. After drafting, call preview_email.",
      inputSchema: { ...saleRef, recipientRef: z.string().min(1).describe("A recipient reference from get_sale_contacts, e.g. PURCHASER_A1") },
    },
    async (a) => {
      const input = { saleRef: a.saleRef, recipientRef: a.recipientRef };
      const sale = readableSaleByRef(scope, sales, String(a.saleRef));
      if (!sale) {
        recordAudit({ actor, tool: "prepare_email", input, outcome: "not_found", resultSummary: "not found / out of scope" });
        return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      }
      const contact = getContacts(sale.id).find((c) => c.ref === String(a.recipientRef));
      if (!contact) {
        recordAudit({ actor, tool: "prepare_email", input, outcome: "error", resultSummary: "no such recipient" });
        return out(`No recipient "${a.recipientRef}" on ${sale.saleRef}.`);
      }
      const suppressed = isSuppressed(contact.ref);
      recordAudit({ actor, tool: "prepare_email", input, outcome: "ok", resultSummary: `context for ${contact.ref}` });
      return out(
        `Context for drafting an email to ${contact.preferredName} on ${sale.saleRef}. Draft the subject and body yourself, then call preview_email. We resolve the real address and authorised sender when sending — you never supply them.${suppressed ? " NOTE: this recipient has opted out of client emails; do not send." : ""}${!contact.hasEmail ? " NOTE: no email on record for this recipient — a send will be refused." : ""}`,
        {
          recipient: { ref: contact.ref, preferredName: contact.preferredName, hasEmail: contact.hasEmail, suppressed },
          resolvedSender: resolveSender(sale).display,
          facts: { address: sale.address, stage: sale.stage, currentMilestone: sale.currentMilestoneCode, nextAction: sale.nextAction, tenure: sale.tenure, purchaseMethod: sale.purchaseMethod },
          guidance: "Personalised, plain English, no exclamation marks, no system self-references (VOICE.md). Keep it specific to this sale.",
        },
      );
    },
  );

  // ── preview_email: render the exact email + mint a PENDING approval ──
  server.registerTool(
    "preview_email",
    {
      title: "Preview an email before sending",
      description: "Render the exact email (resolved recipient, authorised sender, subject, body) and, if sendable, return a one-time approvalRef bound to this exact content. This is NOT approval — the user must independently confirm the recipient, sender and content in TSP (you cannot approve your own email). Pass milestoneCode to link the email to a milestone's notification coverage.",
      inputSchema: { ...saleRef, recipientRef: z.string().min(1), subject: z.string().min(1), body: z.string().min(1), milestoneCode: z.string().optional().describe("Link this email to a milestone, e.g. PM14") },
    },
    async (a) => {
      const input = { saleRef: a.saleRef, recipientRef: a.recipientRef, subject: a.subject, milestoneCode: a.milestoneCode };
      const sale = readableSaleByRef(scope, sales, String(a.saleRef));
      if (!sale) {
        recordAudit({ actor, tool: "preview_email", input, outcome: "not_found", resultSummary: "not found / out of scope" });
        return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      }
      const contact = getContacts(sale.id).find((c) => c.ref === String(a.recipientRef));
      if (!contact) {
        recordAudit({ actor, tool: "preview_email", input, outcome: "error", resultSummary: "no such recipient" });
        return out(`No recipient "${a.recipientRef}" on ${sale.saleRef}. No approval issued.`);
      }
      if (!contact.hasEmail) {
        recordAudit({ actor, tool: "preview_email", input, outcome: "error", resultSummary: "recipient has no email" });
        return out(`${contact.preferredName} has no email address on record, so this email cannot be sent. No approval issued.`);
      }
      if (isSuppressed(contact.ref)) {
        recordAudit({ actor, tool: "preview_email", input, outcome: "error", resultSummary: "recipient opted out" });
        return out(`${contact.preferredName} has opted out of client emails. We won't send this. No approval issued.`);
      }
      const from = resolveSender(sale).from;
      const payload = emailPayload(String(a.recipientRef), String(a.subject), String(a.body), from);
      const pending = createPendingApproval({ action: "send_email", actorUserId: actor.userId, saleId: sale.id, payloadHash: hashPayload(payload), stateVersion: EMAIL_STATE_VERSION });
      recordAudit({ actor, tool: "preview_email", input, outcome: "proposed", resultSummary: `pending approval to ${contact.ref} (awaiting user confirmation)` });
      return out(
        `Preview of the email to ${contact.preferredName} on ${sale.saleRef}. This is NOT approved. The user must INDEPENDENTLY confirm the exact recipient, sender and content in TSP — you cannot approve it yourself. Once they have, call send_email with this approvalRef (single use, expires in ${pending.expiresInS}s, bound to this exact email).`,
        {
          email: { toName: contact.preferredName, toAddress: "resolved server-side on send", from, subject: a.subject, body: a.body, milestoneCode: a.milestoneCode ?? null, provider: resolveProvider(sale) },
          approvalRef: pending.ref,
          requiresUserConfirmation: true,
        },
      );
    },
  );

  // ── send_email: send ONLY after human confirmation; durable + captured ──
  server.registerTool(
    "send_email",
    {
      title: "Send an approved email",
      description: "Send the previewed email using its approvalRef. Succeeds only if the USER independently confirmed this exact email in TSP — you cannot approve it yourself. Durable + idempotent: a retry with the same content cannot send a second email. Returns the send status (e.g. accepted); acceptance is NOT delivery — delivery/confirmation follow via reconciliation.",
      inputSchema: { ...saleRef, recipientRef: z.string().min(1), subject: z.string().min(1), body: z.string().min(1), milestoneCode: z.string().optional(), approvalRef: z.string().min(1).describe("From preview_email (must be user-confirmed)"), idempotencyKey: z.string().optional() },
    },
    async (a) => {
      const sale = readableSaleByRef(scope, sales, String(a.saleRef));
      if (!sale) {
        recordAudit({ actor, tool: "send_email", input: { saleRef: a.saleRef }, outcome: "denied", resultSummary: "not found / out of scope" });
        return out(`No sale found for "${a.saleRef}" within your permitted scope.`);
      }
      const contact = getContacts(sale.id).find((c) => c.ref === String(a.recipientRef));
      if (!contact || !contact.hasEmail) {
        recordAudit({ actor, tool: "send_email", input: { saleRef: a.saleRef, recipientRef: a.recipientRef }, outcome: "denied", resultSummary: contact ? "recipient has no email" : "no such recipient" });
        return out(contact ? `${contact.preferredName} has no email on record — cannot send.` : `No recipient "${a.recipientRef}" on ${sale.saleRef}.`);
      }
      const from = resolveSender(sale).from;
      const payload = emailPayload(String(a.recipientRef), String(a.subject), String(a.body), from);
      return runGuardedWrite(ctx, {
        tool: "send_email",
        action: "send_email",
        saleRef: String(a.saleRef),
        payload,
        idempotencyKey: a.idempotencyKey ? String(a.idempotencyKey) : undefined,
        approval: { ref: String(a.approvalRef), stateVersion: () => EMAIL_STATE_VERSION },
        apply: (s) => {
          const provider = resolveProvider(s);
          const mcode = a.milestoneCode ? String(a.milestoneCode) : undefined;
          const key = `bespoke:${s.id}:${mcode ?? "adhoc"}:${contact.ref}`;
          const { created } = enqueue({
            key, emailType: "bespoke", saleId: s.id, recipientRef: contact.ref, milestoneCode: mcode,
            provider, from, to: resolveRecipientAddress(contact.ref), subject: String(a.subject), body: String(a.body),
          });
          drain(); // captured send -> accepted (+ coverage markAccepted if linked to a milestone)
          const i = getIntent(key)!;
          return {
            output: out(
              created
                ? `Email to ${contact.preferredName} handed to the ${provider} sender — status: ${i.status}. This is acceptance, NOT confirmed delivery (${providerNote[provider]}).`
                : `An identical email to ${contact.preferredName} was already sent — not duplicated. Status: ${i.status}.`,
              { sendIntentId: key, status: i.status, provider, milestoneCode: mcode ?? null, confirmedDelivery: false, note: "Delivery is only ever the queue/webhook truth; never inferred from acceptance." },
            ),
            summary: `send ${i.status} (${provider})`,
          };
        },
      });
    },
  );
}
