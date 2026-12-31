// lib/mcp/repo/canonical-enquiry.ts
//
// Phase 2 Batch 2B write tool — the INTERNAL (class-D) enquiry reply-loop operations,
// run on the restricted tsp_mcp role through the SAME canonical tracker services the UI
// uses (made injectable in commit 1), never reimplemented.
//
//   manage_enquiry: log_movement · touch · record_chase · set_expected · pack_hold (class D)
//   Plus separately reviewed note and reminder actions (class C).
//
// NOT here (by design, same discipline as Batch 2A's chase_now):
//   - raise (PM14) / satisfy (PM20): these ARE milestone confirmations. markEnquiriesRaisedAction
//     and markEnquiriesSatisfiedAction both delegate to confirmMilestoneAction, so the SHIPPED
//     preview_milestone_confirmation + confirm_milestone (class C, approval-gated, gate + client
//     email + evidence) already perform them. Use PM14 to raise, PM20 to satisfy. No parallel tool.
//
// The class-C enquiry chase SEND to the court solicitor lives in THIS file too:
// preview_enquiry_chase + send_enquiry_chase (see below). It reuses the canonical sendEnquiryChase
// (lib/enquiries/manual-chase.ts) via the restricted-role approval + the staging delivery intercept
// (deliver=false -> HELD); no new queue/worker/subsystem, no new RLS grant (the send + downstream run
// post-commit on the privileged client, exactly like send_email's recorder).
//
// The ONLY client-facing effect in the class-D ops is the portal "echo" for replies-in movements; it
// runs AFTER commit and honours the staging delivery intercept (held, never sent), reported honestly.

import { z } from "zod";
import type { FileContext } from "@/lib/mcp/actions/reviewed-file";
import { reviewActions, reviewEnquiry } from "./enquiry-changes";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { executeIdempotentWrite, recordPersistentAudit, createPersistentApproval, consumeAndExecute, hashPayload } from "@/lib/mcp/actions/persistence";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { loadEvidenceSource } from "@/lib/mcp/repo/canonical-correspondence-action";
// manual-chase pulls server-only email deps (@/lib/email etc.), so it is DYNAMICALLY imported
// inside the handlers (like confirm_milestone's chain) to keep it out of the MCP server's static
// import graph. Only the TYPE is imported statically (erased at runtime).
import type { EnquiryChaseContext } from "@/lib/enquiries/manual-chase";
import {
  logEnquiryMovement,
  markEnquiryChased,
  setEnquirySnooze,
  setEnquirySnoozeUntil,
  setEnquiryPackHold,
  type EnquiryCourt,
  type EnquiryMovementKind,
} from "@/lib/enquiries/tracker";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}
function agencyOf(scope: AccessScope): string {
  return scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
}

const ENQ_ACTIONS = ["log_movement", "touch", "record_chase", "set_expected", "pack_hold", ...reviewActions] as const;
type EnqAction = (typeof ENQ_ACTIONS)[number];
// Kinds that mirror to the client portal (replies-in). The others stay internal.
const ECHO_KINDS = new Set<EnquiryMovementKind>(["replies_sent", "partial_replies", "raised"]);

export function registerCanonicalEnquiryTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string, fileContext?: FileContext): void {
  const idem = { idempotencyKey: z.string().optional().describe("Pass so a retry cannot double-apply") };
  const agencyId = agencyOf(scope);
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };
  // Resolve the enquiry chase context under the restricted role's OWNERSHIP first (so an
  // out-of-scope sale never reaches the app-client resolver), then on the app client. Returns
  // null if out of scope / no open loop / no solicitor email. Also returns the drift signature
  // (court + recipient + cc + sender) that binds the approval to the live circumstances.
  async function resolveForChase(saleId: string): Promise<
    | { ok: true; ctx: EnquiryChaseContext; toEmail: string; solCc: string[]; stateVersion: string }
    | { ok: false; reason: string }
  > {
    const owned = await mcp.withScope(scope, (tx) => tx.propertyTransaction.findFirst({ where: scopeOwnershipWhere(scope, saleId), select: { id: true } })).catch(() => null);
    if (!owned) return { ok: false, reason: "no sale in your scope" };
    const { resolveEnquiryChaseContext } = await import("@/lib/enquiries/manual-chase");
    const ctx = await resolveEnquiryChaseContext(saleId);
    if (!ctx) return { ok: false, reason: "this enquiry loop is no longer open" };
    const solEmail = ctx.solContact?.email;
    if (!solEmail) return { ok: false, reason: `no ${ctx.seller ? "seller's" : "buyer's"} solicitor email is on file yet` };
    // Resolve the EFFECTIVE recipient + solicitor CC exactly as sendEnquiryChase does (agency-override
    // aware, via resolveSolicitorContactForAgency), so the approval binds what will ACTUALLY be sent —
    // not the base contact email. This matters because an agency can override the solicitor's recipient
    // email + CC, and a change to that override (or the court / sender) MUST refuse a stale approval.
    const { resolveSolicitorContactForAgency } = await import("@/lib/services/solicitor-cc");
    const eff = await resolveSolicitorContactForAgency(ctx.solContact, ctx.agencyId);
    const toEmail = eff?.email ?? solEmail;
    const solCc = eff?.secondaryEmail ? [eff.secondaryEmail] : [];
    // Drift signature (binds the approval to the live circumstances): court + EFFECTIVE recipient +
    // solicitor CC + sender. The chosen client CC ids are in the payload hash; the resolved client CC
    // emails are appended by the caller (so a comms-pref / round change that alters them also drifts).
    const stateVersion = `enq:${ctx.court}|to:${toEmail}|solcc:${solCc.slice().sort().join(",")}|from:${ctx.from}|rt:${ctx.replyTo ?? ""}`;
    return { ok: true, ctx, toEmail, solCc, stateVersion };
  }
  // Append the resolved client-CC emails (for the chosen contact ids) to the drift signature, so a
  // change to who is actually CC'd refuses the stale approval.
  const bindWithCc = (base: string, ctx: EnquiryChaseContext, ccIds: string[]): string =>
    `${base}|clientcc:${ctx.clients.filter((c) => ccIds.includes(c.contactId)).map((c) => c.email).slice().sort().join(",")}`;

  server.registerTool(
    "manage_enquiry",
    {
      title: "Manage the enquiry reply loop (internal)",
      description:
        "Perform an INTERNAL enquiry reply-loop operation on a sale in your scope. Actions: " +
        "log_movement (record that the ball moved - pass kind: replies_sent | replies_received | partial_replies | update | correction, and flipsCourtTo: seller_solicitor | buyer_solicitor when it changes hands; replies-in movements mirror to the client portal, held on staging); " +
        "touch (a soft 'still with them / solicitors spoken' signal - a short breather, no court flip, no client mirror); " +
        "record_chase (log that you chased the solicitor, e.g. by phone - NO email sent); " +
        "set_expected (hold the chase until a date the solicitor promised replies by - pass dateISO; omit to clear); " +
        "pack_hold (held:true pauses the loop 'waiting on the management pack'; held:false lifts it, which records a 'Management pack received' movement, resets the quiet clock to 0 and restarts the chase cadence from now). " +
        "For set_outstanding (note or null to clear), snooze_replies (personal dateISO), wake_replies (personal only) or snooze_raise (delay the initial PM14 reminder to dateISO), call once to preview. Obtain approval in TSP and repeat only the same action and details with approvalRef. Each snooze can include reason. " +
        "To RAISE enquiries, confirm PM14; to mark enquiries SATISFIED, confirm PM20 - both via preview_milestone_confirmation then confirm_milestone (the approval-gated path, which fires the client email + exchange gate). To SEND a chase email to the court solicitor, that path is handled separately. " +
        "Canonical write through the restricted role; idempotent via idempotencyKey; audited.",
      inputSchema: {
        action: z.enum(ENQ_ACTIONS),
        transactionId: z.string().min(1).describe("The sale id"),
        note: z.string().nullable().optional().describe("Text for log_movement / record_chase / set_outstanding. Null clears the outstanding note."),
        reason: z.string().trim().min(1).max(500).optional().describe("Optional activity reason for a snooze"),
        approvalRef: z.string().min(1).max(128).optional().describe("After separate approval for this same note or reminder change"),
        kind: z.enum(["replies_sent", "replies_received", "partial_replies", "solicitors_spoken", "update", "correction", "raised"]).optional().describe("Movement kind (log_movement)"),
        flipsCourtTo: z.enum(["seller_solicitor", "buyer_solicitor"]).optional().describe("Who now holds the ball (log_movement, when it changes hands)"),
        occurredAt: z.string().optional().describe("Backdate the movement (yyyy-mm-dd)"),
        dateISO: z.string().optional().describe("YYYY-MM-DD for snooze_replies or snooze_raise. An agreed reply date uses set_expected (omit to clear)"),
        held: z.boolean().optional().describe("pack_hold: true to hold for the management pack, false to lift"),
        ...idem,
      },
    },
    async (a) => {
      const action = a.action as EnqAction;
      if (reviewActions.some(item => item === action)) return reviewEnquiry(fileContext, a);
      if (a.approvalRef || a.reason || a.note === null) return out("Check the fields for this enquiry action.");
      const transactionId = String(a.transactionId);
      const idempotencyKey = a.idempotencyKey ? String(a.idempotencyKey) : undefined;
      const corr = idempotencyKey ?? `manage_enquiry:${action}:${transactionId}`;
      const occurredAt = a.occurredAt ? new Date(String(a.occurredAt)) : undefined;
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "attempted" }).catch(() => {});
      try {
        switch (action) {
          case "log_movement": {
            const kind = (a.kind as EnquiryMovementKind | undefined) ?? "update";
            const flips = (a.flipsCourtTo as EnquiryCourt | undefined) ?? null;
            const note = (a.note ? String(a.note) : "").trim() || (flips ? `Now with ${flips === "seller_solicitor" ? "the seller's solicitor" : "the buyer's solicitor"}` : "Enquiry update");
            const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
              logEnquiryMovement({ transactionId, note, flipsCourtTo: flips, mode: "handover", kind, occurredAt, createdByUserId: actor.userId }, tx),
            );
            if (result === false) return out("This enquiry loop isn't open (no tracker, or it's closed) - nothing recorded.");
            // Client portal mirror for replies-in movements: post-commit, intercept-aware.
            let echoOutcome = "none (internal movement)";
            if (!duplicate && ECHO_KINDS.has(kind)) {
              const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
              const mode = await getMcpDeliveryMode().catch(() => "intercept");
              if (mode === "live") {
                const { postEnquiryEcho } = await import("@/lib/services/chase-echo");
                await postEnquiryEcho({ transactionId, kind: kind as "replies_sent" | "partial_replies" | "raised", actorUserId: actor.userId }).catch(() => {});
                echoOutcome = "mirrored to the client portal(s)";
              } else {
                echoOutcome = "HELD on this environment (client portal mirror not sent)";
              }
            }
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "completed", resultSummary: duplicate ? "idempotent replay" : `movement ${kind}; echo ${echoOutcome}` }).catch(() => {});
            return out(duplicate ? "That movement was already recorded - nothing changed." : `Recorded the movement (${kind}). Client portal mirror: ${echoOutcome}.`, { kind, echoOutcome, duplicate });
          }
          case "touch": {
            const note = (a.note ? String(a.note) : "").trim() || "They've been in touch, still with them";
            const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
              logEnquiryMovement({ transactionId, note, flipsCourtTo: null, mode: "touch", kind: "solicitors_spoken", createdByUserId: actor.userId }, tx),
            );
            if (result === false) return out("This enquiry loop isn't open - nothing recorded.");
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "completed", resultSummary: duplicate ? "idempotent replay" : "touch" }).catch(() => {});
            return out(duplicate ? "Already recorded - nothing changed." : "Recorded a soft touch (solicitors_spoken). This schedules a SOONER follow-up than a formal chase (a short breather, not the full chase interval), so the next-chase date may move EARLIER; the escalation clock is untouched and there's no client mirror.", { duplicate });
          }
          case "record_chase": {
            const { duplicate, result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
              markEnquiryChased({ transactionId, createdByUserId: actor.userId, recordMovement: true, note: a.note ? String(a.note) : undefined }, tx),
            );
            if (result === false) return out("This enquiry loop isn't open - nothing recorded.");
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "completed", resultSummary: duplicate ? "idempotent replay" : "chase recorded" }).catch(() => {});
            return out(duplicate ? "That chase was already recorded - nothing changed." : "Recorded that you chased the solicitor. No email was sent.", { duplicate });
          }
          case "set_expected": {
            const dateISO = a.dateISO ? String(a.dateISO) : null;
            await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, (tx) =>
              dateISO ? setEnquirySnoozeUntil(transactionId, new Date(dateISO), tx) : setEnquirySnooze(transactionId, null, tx),
            );
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "completed", resultSummary: dateISO ? `expected ${dateISO}` : "cleared" }).catch(() => {});
            return out(dateISO ? `Holding the enquiry chase until ${dateISO}; it resumes by itself then.` : "Cleared the expected-replies date; the chase cadence resumes.");
          }
          case "pack_hold": {
            if (a.held == null) return out("pack_hold needs held: true (hold for the pack) or false (lift).");
            const held = Boolean(a.held);
            const { result } = await executeIdempotentWrite(mcp, scope, actor.userId, { idempotencyKey, agencyId }, async (tx) => {
              await setEnquiryPackHold(transactionId, held, tx);
              // Mirror the UI action: record the reason as a movement (relabel when holding so the
              // clock is untouched; a handover reset when lifting), kind "update" (no client echo).
              return logEnquiryMovement({
                transactionId,
                note: held ? "On hold: waiting on the management pack" : "Management pack received, resuming",
                createdByUserId: actor.userId,
                mode: held ? "relabel" : "handover",
                kind: "update",
              }, tx);
            });
            if (result === false) return out("This enquiry loop isn't open - nothing changed.");
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "completed", resultSummary: held ? "pack hold on" : "pack hold lifted" }).catch(() => {});
            return out(held ? "Put the enquiry loop on hold for the management pack; the chase clock is paused." : "Lifted the pack hold. This records a 'Management pack received' movement, which RESETS the quiet clock (quiet-days back to 0) and restarts the chase cadence from now — the next chase is scheduled afresh, not resumed from where it paused.");
          }
          default:
            return out(`Unknown action "${action}".`);
        }
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_enquiry", action, saleId: transactionId, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Could not ${action}: ${(err as Error).message}`);
      }
    },
  );

  // ── preview_enquiry_chase (class C): mint a bound approval for the solicitor send ──
  server.registerTool(
    "preview_enquiry_chase",
    {
      title: "Preview an enquiry chase to the court solicitor",
      description:
        "Show exactly the enquiry chase that would go to whichever solicitor currently holds the enquiries (the 'court'), WITHOUT sending. Resolves the recipient from the live court, the CC'd recipient-side clients + agency CC, and the sender identity; the tokenised 'Provide an update' button + your signature are appended at send. If confirmable, mints a bound, persistent approval the user must independently confirm in TSP. Optionally pass correspondenceRef to ground it in an inbound email. Nothing is sent here.",
      inputSchema: {
        saleRef: z.string().min(1).describe("The sale id"),
        body: z.string().min(1).describe("The chase message (plain text; the update button + signature are appended at send)"),
        subject: z.string().optional().describe("Override the default enquiry-chase subject"),
        ccContactIds: z.array(z.string()).optional().describe("Recipient-side client contact ids to CC"),
        correspondenceRef: z.string().optional().describe("An inbound email that grounds this chase (from search_inbound_correspondence)"),
      },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const r = await resolveForChase(saleId);
      if (!r.ok) return out(`Can't prepare an enquiry chase: ${r.reason}.`);
      const ctx = r.ctx;
      const evidence = a.correspondenceRef ? await loadEvidenceSource(mcp, scope, String(a.correspondenceRef)) : null;
      if (a.correspondenceRef && !evidence) return out("I won't bind this to evidence I can't see: that correspondenceRef isn't an inbound email on one of your sales. Open it with get_correspondence first, or omit it.");
      const subject = (a.subject ? String(a.subject) : ctx.mail.subject).trim();
      const body = String(a.body);
      const ccIds = (((a.ccContactIds as string[] | undefined) ?? []).slice()).sort();
      const payloadHash = hashPayload({ subject, body, ccContactIds: ccIds, correspondenceRef: a.correspondenceRef ? String(a.correspondenceRef) : null });
      const sideLabel = ctx.seller ? "seller's solicitor" : "buyer's solicitor";
      const chosenClients = ctx.clients.filter((c) => ccIds.includes(c.contactId));
      const ccNames = chosenClients.map((c) => c.name);
      // EFFECTIVE recipient + CC + sender — the SAME values the approval binds for drift protection
      // (r.toEmail / r.solCc / ctx.from), now DISCLOSED so the assistant and the human can inspect
      // exactly who will be emailed before approving. These are recipient addresses, not secrets.
      const recipientName = ctx.solFirm?.name ?? ctx.solContact?.name ?? sideLabel;
      const clientCcEmails = chosenClients.map((c) => c.email).filter(Boolean) as string[];
      const effectiveCc = [...clientCcEmails, ...r.solCc];
      const ccPairs = chosenClients.map((c) => (c.email ? `${c.name} <${c.email}>` : c.name)).concat(r.solCc.map((e) => `${e} (solicitor CC)`));
      const replyToRow = ctx.replyTo && ctx.replyTo !== ctx.from ? [{ label: "Reply-to", value: ctx.replyTo }] : [];
      // The signature + a tokenised "Provide an update" button are appended at SEND. The token is
      // generated then and is NOT shown here (no secret leaks); disclose its purpose + placement only.
      const appendNote = "Your email signature and a secure “Provide an update” button (a tokenised link to this sale’s update page, generated at send) are appended to the end of this message automatically.";
      const display = {
        kind: "enquiry_chase" as const,
        propertyAddress: ctx.tx.propertyAddress,
        heading: `Chase the ${sideLabel}`,
        rows: [
          { label: "To", value: `${recipientName} <${r.toEmail}>` },
          { label: "Side", value: ctx.seller ? "Seller's solicitor" : "Buyer's solicitor" },
          { label: "From", value: ctx.from },
          ...replyToRow,
          ...(ccPairs.length ? [{ label: "CC", value: ccPairs.join(", ") }] : []),
          { label: "Subject", value: subject },
          ...(evidence ? [{ label: "Evidence", value: `Email from ${evidence.sender ?? "unknown sender"}${evidence.subject ? ` ("${evidence.subject}")` : ""}` }] : []),
        ],
        body,
        bodyLabel: `Message (${appendNote})`,
      };
      const binding = { action: "send_enquiry_chase", agencyId, saleId, payloadHash, stateVersion: bindWithCc(r.stateVersion, ctx, ccIds) };
      const appr = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, actor.grantId);
      const url = approvalUrl(appr.ref);
      const note = `This will chase the ${sideLabel}: ${recipientName} <${r.toEmail}>, from ${ctx.from}${effectiveCc.length ? `, CC ${effectiveCc.join(", ")}` : ""}. Subject: "${subject}". ${appendNote} Nothing is sent yet.${url ? ` Give the user this approval link as a Markdown link labelled "Open for approval" (they confirm it in TSP):\n[Open for approval](${url})` : ""}\nAfter they approve, call send_enquiry_chase with this approvalRef and the SAME subject, body and ccContactIds.`;
      return out(note, {
        approvalRef: appr.ref,
        approvalUrl: url,
        court: ctx.court,
        // Effective send details bound to this approval (inspect before approving):
        recipient: { name: recipientName, email: r.toEmail },
        from: ctx.from,
        replyTo: ctx.replyTo ?? null,
        cc: effectiveCc,
        subject,
        body,
        appended: appendNote,
        requiresUserConfirmation: true,
      });
    },
  );

  // ── send_enquiry_chase (class C): send ONLY after the user confirmed this exact chase ──
  server.registerTool(
    "send_enquiry_chase",
    {
      title: "Send an approved enquiry chase",
      description:
        "Send the previewed enquiry chase using its approvalRef. Succeeds only if the USER independently confirmed this exact chase in TSP, and is REFUSED if the enquiry court, recipient, sender, subject, body or CC changed since preview (re-preview required). On staging, delivery is INTERCEPTED (held, not sent). The chase record + quiet-clock reset happen only on a successful send OR a held send, never on a failed send. Durable + idempotent: a retry cannot send twice or double-advance the chase. Acceptance is NOT delivery.",
      inputSchema: {
        saleRef: z.string().min(1),
        body: z.string().min(1),
        subject: z.string().optional(),
        ccContactIds: z.array(z.string()).optional(),
        correspondenceRef: z.string().optional(),
        approvalRef: z.string().min(1).describe("From preview_enquiry_chase (must be user-confirmed)"),
      },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const approvalRef = String(a.approvalRef);
      const r = await resolveForChase(saleId);
      if (!r.ok) return out(`Can't send the enquiry chase: ${r.reason}.`, { sent: false });
      const ctx = r.ctx;
      const evidence = a.correspondenceRef ? await loadEvidenceSource(mcp, scope, String(a.correspondenceRef)) : null;
      if (a.correspondenceRef && !evidence) return out("I won't attribute this to evidence I can't see. Nothing was sent.", { sent: false });
      const subject = (a.subject ? String(a.subject) : ctx.mail.subject).trim();
      const body = String(a.body);
      const ccIds = (((a.ccContactIds as string[] | undefined) ?? []).slice()).sort();
      const payloadHash = hashPayload({ subject, body, ccContactIds: ccIds, correspondenceRef: a.correspondenceRef ? String(a.correspondenceRef) : null });
      const binding = { action: "send_enquiry_chase", agencyId, saleId, payloadHash, stateVersion: bindWithCc(r.stateVersion, ctx, ccIds) };
      const correlationId = `send_enquiry_chase:${saleId}:${approvalRef}`;
      await recordPersistentAudit(mcp, { correlationId, actorUserId: actor.userId, agencyId, tool: "send_enquiry_chase", action: "send_enquiry_chase", saleId, outcome: "attempted" }).catch(() => {});
      try {
        // Single-use approval claim: validates the payload hash AND the live drift signature
        // (court / recipient / sender). Any material change => stale => this throws. No external
        // I/O inside the claim transaction.
        await consumeAndExecute(mcp, scope, actor.userId, { ref: approvalRef, expected: binding, idempotencyKey: `enqchase:${approvalRef}`, executingGrantId: actor.grantId }, async () => ({ result: null, summary: "approved enquiry chase" }));
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId, actorUserId: actor.userId, agencyId, tool: "send_enquiry_chase", action: "send_enquiry_chase", saleId, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not sent: ${(err as Error).message}. If the enquiry court or recipient has moved on since you previewed, preview again.`, { sent: false });
      }
      // Post-commit external send, honouring the staging delivery intercept. NEVER in a DB tx.
      const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
      const mode = await getMcpDeliveryMode().catch(() => "intercept");
      const name = (await mcp.readIdentity(actor.userId))?.name ?? null;
      const { sendEnquiryChase, enquiryChaseTextToHtml } = await import("@/lib/enquiries/manual-chase");
      const res = await sendEnquiryChase(
        { transactionId: saleId, subject, bodyHtml: enquiryChaseTextToHtml(body), bodyText: body, ccContactIds: ccIds, logOnly: false },
        { userId: actor.userId, name },
        { deliver: mode === "live" },
      );
      const outcome = res.outcome ?? (res.ok ? "sent" : "failed");
      await recordPersistentAudit(mcp, { correlationId, actorUserId: actor.userId, agencyId, tool: "send_enquiry_chase", action: "send_enquiry_chase", saleId, outcome: res.ok ? "completed" : "failed", resultSummary: `${outcome}${evidence ? " evidenced" : ""}` }).catch(() => {});
      if (!res.ok) return out(`The approval was consumed but the send failed: ${res.error}. Preview again to retry.`, { sent: false, outcome });
      const side = ctx.seller ? "seller's" : "buyer's";
      return out(
        outcome === "held"
          ? `Prepared the enquiry chase to the ${side} solicitor and recorded it, but delivery is INTERCEPTED on this environment — the email is HELD and was NOT sent. The quiet clock was reset.`
          : `Sent the enquiry chase to the ${side} solicitor and recorded it; the quiet clock was reset. This is acceptance, not confirmed delivery.`,
        { outcome, court: ctx.court, sent: outcome === "sent", held: outcome === "held" },
      );
    },
  );
}
