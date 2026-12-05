// lib/mcp/repo/canonical-checkpoint.ts
//
// Phase 2 Batch 2C write tools — checkpoint operations, ALL class C (bound approval +
// full exchange-gate consequence preview), run through the SAME canonical checkpoints
// services the UI uses (made injectable in commit 1), never reimplemented.
//
//   preview_checkpoint(action) -> mints a bound approval showing the gate consequence
//   manage_checkpoint(action, approvalRef) -> executes: create | confirm | nudge | archive
//
// Why class C (not D): creating a blocking checkpoint RE-LOCKS the exchange gate; confirming
// the last required party on a blocking checkpoint OPENS it; archiving a blocking checkpoint can
// UNBLOCK it; nudge sends a real client push. Each is consequential / client-relied-upon.
//
// Where things run: create / confirm / archive are pure DB writes + the gate effect, so they run
// INSIDE the restricted consume transaction (RLS-enforced; the gate helper takes the same tx, sees
// the just-written confirmation, and still accounts for every other blocker). The cross-user bell
// Notification (a client-confirm rings the file people) and the nudge PUSH cannot run as the
// restricted role / are external, so they run POST-COMMIT on the privileged client, with the push
// honouring the staging delivery intercept (held). No external I/O ever runs inside a DB tx.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { createPersistentApproval, consumeAndExecute, hashPayload, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { describeCreateGate, describeConfirmGate, describeArchiveGate } from "@/lib/mcp/response-accuracy";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}
function agencyOf(scope: AccessScope): string {
  return scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
}

const CP_ACTIONS = ["create", "confirm", "nudge", "archive"] as const;

type CpRow = {
  id: string;
  label: string;
  showTo: string;
  blocksExchange: boolean;
  transactionId: string;
  confirmedParties: string[];
  requiredParties: string[];
  isComplete: boolean;
};

export function registerCanonicalCheckpointTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const agencyId = agencyOf(scope);
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };

  // Restricted-role read of a checkpoint (parent-visible RLS => only in-scope rows). Null if out
  // of scope / missing / archived. Resolves the required-vs-done parties for the consequence.
  async function loadCheckpoint(checkpointId: string): Promise<CpRow | null> {
    const { requiredParties } = await import("@/lib/checkpoints/blocking");
    return mcp.withScope(scope, async (tx) => {
      const cp = await tx.checkpoint.findFirst({
        where: { id: checkpointId, archivedAt: null },
        select: { id: true, label: true, showTo: true, blocksExchange: true, transactionId: true, confirmations: { select: { party: true } } },
      });
      if (!cp) return null;
      const req = requiredParties(cp.showTo) as string[];
      const done = cp.confirmations.map((c) => String(c.party));
      return { id: cp.id, label: cp.label, showTo: String(cp.showTo), blocksExchange: cp.blocksExchange, transactionId: cp.transactionId, confirmedParties: done, requiredParties: req, isComplete: req.every((p) => done.includes(p)) };
    }).catch(() => null);
  }
  async function ownsSale(saleId: string): Promise<boolean> {
    return !!(await mcp.withScope(scope, (tx) => tx.propertyTransaction.findFirst({ where: scopeOwnershipWhere(scope, saleId), select: { id: true } })).catch(() => null));
  }
  // The CANONICAL exchange-readiness context for a sale: the gate milestone states (VM18 vendor /
  // PM25 purchaser) and whether any blocking checkpoint is still unconfirmed (the shared
  // hasOpenBlockingCheckpoints helper). Read before/after a checkpoint op so the response reports the
  // ACTUAL outcome — reading canonical state, NOT recomputing the gate rule. gateLocked = exchange is
  // not ready because at least one side's gate milestone is still locked.
  async function gateContext(saleId: string): Promise<{ gateLocked: boolean; openBlockingCheckpoints: boolean }> {
    const { hasOpenBlockingCheckpoints } = await import("@/lib/checkpoints/blocking");
    return mcp.withScope(scope, async (tx) => {
      const gates = await tx.milestoneCompletion.findMany({
        where: { transactionId: saleId, milestoneDefinition: { code: { in: ["VM18", "PM25"] } } },
        select: { state: true },
      });
      const gateLocked = gates.some((g) => g.state === "locked");
      const openBlockingCheckpoints = await hasOpenBlockingCheckpoints(saleId, tx);
      return { gateLocked, openBlockingCheckpoints };
    }).catch(() => ({ gateLocked: false, openBlockingCheckpoints: false }));
  }
  // The live state signature bound into the approval; a drift (another party confirmed, blocking
  // toggled, archived) changes it -> consumeAndExecute refuses the stale approval.
  const cpStateVersion = (cp: CpRow): string => `cp:${cp.confirmedParties.slice().sort().join(",")}|blocks:${cp.blocksExchange}|req:${cp.requiredParties.slice().sort().join(",")}`;

  server.registerTool(
    "preview_checkpoint",
    {
      title: "Preview a checkpoint operation + its exchange-gate effect",
      description:
        "Show the exchange-gate consequence of a checkpoint operation WITHOUT changing anything, and mint a bound approval the user must independently confirm. Actions: create (add a checkpoint; a blocking one RE-LOCKS the exchange gate until confirmed); confirm (confirm a party - team or on behalf of a client; completing the last required party on a blocking checkpoint OPENS the gate, only if no OTHER blocker remains); nudge (push the client to confirm - held on staging); archive (soft-remove; archiving a blocking checkpoint can UNBLOCK the gate). Nothing is changed here.",
      inputSchema: {
        action: z.enum(CP_ACTIONS),
        saleRef: z.string().optional().describe("Sale id (create)"),
        checkpointId: z.string().optional().describe("Checkpoint id (confirm / nudge / archive)"),
        label: z.string().optional().describe("Checkpoint label (create)"),
        showTo: z.enum(["none", "vendor", "purchaser", "both"]).optional().describe("Who confirms it (create)"),
        blocksExchange: z.boolean().optional().describe("Whether it blocks exchange until confirmed (create)"),
        targetDate: z.string().optional().describe("Optional target date (create)"),
        party: z.enum(["agent", "vendor", "purchaser"]).optional().describe("Which party to confirm (confirm)"),
        onBehalfOfContactId: z.string().optional().describe("Confirm as this client contact rather than the team (confirm)"),
        eventDate: z.string().optional().describe("Optional event date recorded on the confirmation (confirm)"),
        side: z.enum(["vendor", "purchaser"]).optional().describe("Which client to nudge (nudge)"),
      },
    },
    async (a) => {
      const action = String(a.action) as (typeof CP_ACTIONS)[number];
      if (action === "create") {
        if (!a.saleRef || !a.label || !a.showTo) return out("create needs saleRef, label and showTo.");
        if (!(await ownsSale(String(a.saleRef)))) return out("No sale found for that saleRef within your permitted scope.");
        const blocks = Boolean(a.blocksExchange);
        const payloadHash = hashPayload({ label: String(a.label).trim(), showTo: String(a.showTo), blocksExchange: blocks, targetDate: a.targetDate ? String(a.targetDate) : null });
        const consequence = blocks ? "This checkpoint BLOCKS exchange: if the exchange gate is currently open it will be RE-LOCKED until the checkpoint is confirmed." : "This checkpoint does not block exchange.";
        const display = { kind: "checkpoint" as const, heading: `Create checkpoint: ${String(a.label).trim()}`, rows: [{ label: "Label", value: String(a.label).trim() }, { label: "Shown to", value: String(a.showTo) }, { label: "Blocks exchange", value: blocks ? "Yes" : "No" }], body: consequence, bodyLabel: "Exchange-gate effect" };
        const appr = await createPersistentApproval(mcp, actor.userId, { action: "checkpoint_create", agencyId, saleId: String(a.saleRef), payloadHash, stateVersion: "create" }, display, undefined, actor.grantId);
        const url = approvalUrl(appr.ref);
        return out(`${consequence} Nothing is created yet.${url ? ` Give the user this approval link (Markdown, labelled "Open for approval"):\n[Open for approval](${url})` : ""}\nThen call manage_checkpoint(action:"create") with the SAME label/showTo/blocksExchange and this approvalRef.`, { approvalRef: appr.ref, approvalUrl: url, requiresUserConfirmation: true });
      }
      // confirm / nudge / archive need a checkpointId
      const cp = a.checkpointId ? await loadCheckpoint(String(a.checkpointId)) : null;
      if (!cp) return out("No open checkpoint found for that checkpointId within your permitted scope.");
      if (action === "confirm") {
        if (!a.party) return out("confirm needs a party (agent | vendor | purchaser).");
        const party = String(a.party);
        const willComplete = cp.requiredParties.every((p) => p === party || cp.confirmedParties.includes(p));
        const gateNote = cp.blocksExchange
          ? (willComplete ? "This is the LAST required party: confirming it completes the checkpoint and MAY OPEN the exchange gate (only if no other blocking checkpoint or unmet prerequisite remains)." : `Other parties still outstanding (${cp.requiredParties.filter((p) => p !== party && !cp.confirmedParties.includes(p)).join(", ")}); the exchange gate will NOT open yet.`)
          : "This checkpoint does not block exchange.";
        const payloadHash = hashPayload({ checkpointId: cp.id, party, onBehalfOfContactId: a.onBehalfOfContactId ? String(a.onBehalfOfContactId) : null, eventDate: a.eventDate ? String(a.eventDate) : null });
        const display = { kind: "checkpoint" as const, propertyAddress: undefined, heading: `Confirm: ${cp.label}`, rows: [{ label: "Checkpoint", value: cp.label }, { label: "Party", value: party }, { label: "Blocks exchange", value: cp.blocksExchange ? "Yes" : "No" }], body: gateNote, bodyLabel: "Exchange-gate effect" };
        const appr = await createPersistentApproval(mcp, actor.userId, { action: "checkpoint_confirm", agencyId, saleId: cp.transactionId, payloadHash, stateVersion: cpStateVersion(cp) }, display, undefined, actor.grantId);
        const url = approvalUrl(appr.ref);
        return out(`${gateNote} Nothing is confirmed yet.${url ? `\n[Open for approval](${url})` : ""}\nThen call manage_checkpoint(action:"confirm") with the same checkpointId, party and this approvalRef.`, { approvalRef: appr.ref, approvalUrl: url, willComplete, requiresUserConfirmation: true });
      }
      if (action === "archive") {
        const gateNote = cp.blocksExchange ? "Archiving this BLOCKING checkpoint removes it as a blocker; the exchange gate MAY UNBLOCK (if it was the last blocker)." : "This checkpoint does not block exchange; archiving it has no gate effect.";
        const payloadHash = hashPayload({ checkpointId: cp.id });
        const display = { kind: "checkpoint" as const, heading: `Archive: ${cp.label}`, rows: [{ label: "Checkpoint", value: cp.label }, { label: "Blocks exchange", value: cp.blocksExchange ? "Yes" : "No" }], body: gateNote, bodyLabel: "Exchange-gate effect" };
        const appr = await createPersistentApproval(mcp, actor.userId, { action: "checkpoint_archive", agencyId, saleId: cp.transactionId, payloadHash, stateVersion: cpStateVersion(cp) }, display, undefined, actor.grantId);
        const url = approvalUrl(appr.ref);
        return out(`${gateNote} Nothing is archived yet.${url ? `\n[Open for approval](${url})` : ""}\nThen call manage_checkpoint(action:"archive") with the same checkpointId and this approvalRef.`, { approvalRef: appr.ref, approvalUrl: url, requiresUserConfirmation: true });
      }
      // nudge
      if (!a.side) return out("nudge needs a side (vendor | purchaser).");
      const payloadHash = hashPayload({ checkpointId: cp.id, side: String(a.side) });
      const display = { kind: "checkpoint" as const, heading: `Nudge the ${a.side} to confirm: ${cp.label}`, rows: [{ label: "Checkpoint", value: cp.label }, { label: "Client", value: String(a.side) }], body: "Sends a push to that client asking them to confirm. On staging this is HELD (not sent).", bodyLabel: "What happens" };
      const appr = await createPersistentApproval(mcp, actor.userId, { action: "checkpoint_nudge", agencyId, saleId: cp.transactionId, payloadHash, stateVersion: "nudge" }, display, undefined, actor.grantId);
      const url = approvalUrl(appr.ref);
      return out(`This sends a confirmation push to the ${a.side} client (held on staging). Nothing is sent yet.${url ? `\n[Open for approval](${url})` : ""}\nThen call manage_checkpoint(action:"nudge") with the same checkpointId, side and this approvalRef.`, { approvalRef: appr.ref, approvalUrl: url, requiresUserConfirmation: true });
    },
  );

  server.registerTool(
    "manage_checkpoint",
    {
      title: "Execute an approved checkpoint operation",
      description:
        "Execute a user-approved checkpoint operation (create | confirm | nudge | archive) using its approvalRef from preview_checkpoint. Succeeds only if the user independently confirmed this exact operation, and is REFUSED if the checkpoint's state changed since preview (another party confirmed, blocking toggled, archived). create / confirm / archive run on the restricted role and open/re-lock/unblock the exchange gate atomically; the client-confirm bell notification and the nudge push run after commit, with the push HELD on staging. Idempotent: a retry cannot double-apply.",
      inputSchema: {
        action: z.enum(CP_ACTIONS),
        approvalRef: z.string().min(1),
        saleRef: z.string().optional(),
        checkpointId: z.string().optional(),
        label: z.string().optional(),
        showTo: z.enum(["none", "vendor", "purchaser", "both"]).optional(),
        blocksExchange: z.boolean().optional(),
        targetDate: z.string().optional(),
        party: z.enum(["agent", "vendor", "purchaser"]).optional(),
        onBehalfOfContactId: z.string().optional(),
        eventDate: z.string().optional(),
        side: z.enum(["vendor", "purchaser"]).optional(),
      },
    },
    async (a) => {
      const action = String(a.action) as (typeof CP_ACTIONS)[number];
      const approvalRef = String(a.approvalRef);
      const corr = `manage_checkpoint:${action}:${approvalRef}`;
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_checkpoint", action, outcome: "attempted" }).catch(() => {});
      try {
        const svc = await import("@/lib/services/checkpoints");
        if (action === "create") {
          if (!a.saleRef || !a.label || !a.showTo) return out("create needs saleRef, label and showTo.");
          if (!(await ownsSale(String(a.saleRef)))) return out("No sale found for that saleRef within your permitted scope.");
          const blocks = Boolean(a.blocksExchange);
          const payloadHash = hashPayload({ label: String(a.label).trim(), showTo: String(a.showTo), blocksExchange: blocks, targetDate: a.targetDate ? String(a.targetDate) : null });
          const binding = { action: "checkpoint_create", agencyId, saleId: String(a.saleRef), payloadHash, stateVersion: "create" };
          // Capture the gate state BEFORE so we can report whether this checkpoint actually re-locked
          // the gate or merely added a restriction to an already-locked gate.
          const beforeCtx = blocks ? await gateContext(String(a.saleRef)) : null;
          const res = await consumeAndExecute(mcp, scope, actor.userId, { ref: approvalRef, expected: binding, idempotencyKey: `cp:create:${approvalRef}`, executingGrantId: actor.grantId }, async (tx) => {
            const r = await svc.createCheckpoint({ transactionId: String(a.saleRef), label: String(a.label), showTo: a.showTo as never, blocksExchange: blocks, targetDate: a.targetDate ? String(a.targetDate) : null, createdById: actor.userId }, tx);
            return { result: r, summary: `checkpoint ${r.id}` };
          });
          const afterCtx = blocks ? await gateContext(String(a.saleRef)) : null;
          const { line: gateLine, summary: gateSummary } = describeCreateGate(blocks, beforeCtx, afterCtx);
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_checkpoint", action, saleId: String(a.saleRef), outcome: "completed", resultSummary: `created ${(res as { id: string }).id}${gateSummary}` }).catch(() => {});
          return out(`Created the checkpoint.${gateLine}`, { checkpointId: (res as { id: string }).id, blocksExchange: blocks, exchangeGateLocked: afterCtx?.gateLocked ?? null, outstandingBlockingCheckpoints: afterCtx?.openBlockingCheckpoints ?? null });
        }
        if (action === "confirm") {
          if (!a.checkpointId || !a.party) return out("confirm needs checkpointId and party.");
          const cp = await loadCheckpoint(String(a.checkpointId));
          if (!cp) return out("No open checkpoint found for that checkpointId within your permitted scope.", { sent: false });
          const party = String(a.party);
          const payloadHash = hashPayload({ checkpointId: cp.id, party, onBehalfOfContactId: a.onBehalfOfContactId ? String(a.onBehalfOfContactId) : null, eventDate: a.eventDate ? String(a.eventDate) : null });
          const binding = { action: "checkpoint_confirm", agencyId, saleId: cp.transactionId, payloadHash, stateVersion: cpStateVersion(cp) };
          const by = a.onBehalfOfContactId
            ? { kind: "contact" as const, id: String(a.onBehalfOfContactId), name: "the client" }
            : { kind: "user" as const, id: actor.userId, name: (await mcp.readIdentity(actor.userId))?.name ?? "the team" };
          const res = await consumeAndExecute(mcp, scope, actor.userId, { ref: approvalRef, expected: binding, idempotencyKey: `cp:confirm:${approvalRef}`, executingGrantId: actor.grantId }, async (tx) => {
            const r = await svc.confirmCheckpoint({ checkpointId: cp.id, party: party as never, by, eventDate: a.eventDate ? String(a.eventDate) : null }, tx, { deferNotifications: true });
            return { result: r, summary: `confirmed ${cp.id}/${party}` };
          }) as Awaited<ReturnType<typeof svc.confirmCheckpoint>>;
          // Post-commit: the client-confirm bell notification (cross-user; can't run as tsp_mcp).
          if (res.pendingClientNotify) {
            const { createNotification } = await import("@/lib/services/notifications");
            for (const uid of res.pendingClientNotify.userIds) {
              await createNotification({ userId: uid, type: "checkpoint_confirmed", transactionId: res.pendingClientNotify.transactionId, payload: { contactName: res.pendingClientNotify.contactName, checkpointLabel: res.pendingClientNotify.label } }).catch(() => {});
            }
          }
          // When this completed the checkpoint but the gate did NOT open, read the canonical context
          // to say WHY it stays locked: another blocking checkpoint, or milestone prerequisites.
          const stuckCtx = res.nowComplete && res.blocksExchange && !res.gateOpened ? await gateContext(cp.transactionId) : null;
          const { line: gateMsg, summary: gateSummary } = describeConfirmGate(res.nowComplete, res.blocksExchange, res.gateOpened, stuckCtx);
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_checkpoint", action, saleId: cp.transactionId, outcome: "completed", resultSummary: `${res.changed ? "confirmed" : "already confirmed"}${gateSummary}` }).catch(() => {});
          if (!res.changed) return out("That party had already confirmed this checkpoint - nothing changed.", { changed: false });
          return out(`Confirmed ${party} on "${cp.label}".${res.nowComplete ? " The checkpoint is now complete." : ""}${gateMsg}`, { changed: true, nowComplete: res.nowComplete, gateOpened: res.gateOpened, exchangeGateLocked: res.gateOpened ? false : stuckCtx ? stuckCtx.gateLocked : null, outstandingBlockingCheckpoints: stuckCtx?.openBlockingCheckpoints ?? null });
        }
        if (action === "archive") {
          if (!a.checkpointId) return out("archive needs a checkpointId.");
          const cp = await loadCheckpoint(String(a.checkpointId));
          if (!cp) return out("No open checkpoint found for that checkpointId within your permitted scope.");
          const payloadHash = hashPayload({ checkpointId: cp.id });
          const binding = { action: "checkpoint_archive", agencyId, saleId: cp.transactionId, payloadHash, stateVersion: cpStateVersion(cp) };
          const beforeCtx = cp.blocksExchange ? await gateContext(cp.transactionId) : null;
          const res = await consumeAndExecute(mcp, scope, actor.userId, { ref: approvalRef, expected: binding, idempotencyKey: `cp:archive:${approvalRef}`, executingGrantId: actor.grantId }, async (tx) => {
            const r = await svc.archiveCheckpoint(cp.id, tx);
            return { result: r, summary: `archived ${cp.id}` };
          }) as Awaited<ReturnType<typeof svc.archiveCheckpoint>>;
          const afterCtx = res.blocksExchange ? await gateContext(cp.transactionId) : null;
          const { line: gateLine, summary: gateSummary } = describeArchiveGate(res.blocksExchange, beforeCtx, afterCtx);
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_checkpoint", action, saleId: cp.transactionId, outcome: "completed", resultSummary: `archived${gateSummary}` }).catch(() => {});
          return out(`Archived "${cp.label}".${res.blocksExchange ? " Removed its blocking-checkpoint restriction." : ""}${gateLine}`, { archived: res.archived, blocksExchange: res.blocksExchange, exchangeGateLocked: afterCtx?.gateLocked ?? null, outstandingBlockingCheckpoints: afterCtx?.openBlockingCheckpoints ?? null });
        }
        // nudge — approval claimed on the restricted role; the push runs POST-COMMIT (external),
        // honouring the staging intercept. Never inside a DB tx.
        if (!a.checkpointId || !a.side) return out("nudge needs checkpointId and side.");
        const cp = await loadCheckpoint(String(a.checkpointId));
        if (!cp) return out("No open checkpoint found for that checkpointId within your permitted scope.");
        const payloadHash = hashPayload({ checkpointId: cp.id, side: String(a.side) });
        const binding = { action: "checkpoint_nudge", agencyId, saleId: cp.transactionId, payloadHash, stateVersion: "nudge" };
        await consumeAndExecute(mcp, scope, actor.userId, { ref: approvalRef, expected: binding, idempotencyKey: `cp:nudge:${approvalRef}`, executingGrantId: actor.grantId }, async () => ({ result: null, summary: "approved nudge" }));
        const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
        const mode = await getMcpDeliveryMode().catch(() => "intercept");
        const r = await svc.nudgeCheckpoint({ checkpointId: cp.id, side: a.side as "vendor" | "purchaser" }, undefined, { deliver: mode === "live" });
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_checkpoint", action, saleId: cp.transactionId, outcome: "completed", resultSummary: r.held ? "nudge held" : `nudge delivered ${r.delivered}` }).catch(() => {});
        if (r.hadSubscription === false) return out(`The ${a.side} client has no live portal subscription, so there is nothing to push. Nothing sent.`, { delivered: 0 });
        return out(r.held ? `Prepared the confirmation nudge to the ${a.side} client, but delivery is INTERCEPTED on this environment - the push is HELD and was NOT sent.` : `Sent a confirmation nudge to the ${a.side} client.`, { delivered: r.delivered, held: !!r.held });
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_checkpoint", action, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not done: ${(err as Error).message}. If the checkpoint has changed since you previewed, preview again.`, { done: false });
      }
    },
  );
}
