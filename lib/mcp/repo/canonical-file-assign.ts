// lib/mcp/repo/canonical-file-assign.ts
//
// Phase 3 Batch 3D — file assignment (class C).
//
//   preview_assign_file  -> mint a bound approval (set the file OWNER or the PROGRESSOR)
//   assign_file          -> execute via the privileged bridge (executeFileAssignWithApproval)
//
// DISTINCT from the Phase-2 manage_task assignee (a to-do assignee). This is *file* delegation:
//   action:owner               -> the originating client manager (agentUserId), director-only
//   action:progressor          -> the in-house / SP progressor (assignedUserId)
//   action:unassign_progressor -> clear the progressor
//
// Scope + the current owner/progressor (for the approval stateVersion) are read on the RESTRICTED
// role; the WRITE + its strong cross-business / director-only guards run on the app-client bridge
// (lib/services/file-assign.ts), which re-applies the actor-built permission INSIDE the approval
// transaction. This file therefore never imports @/lib/prisma. The internal push to the new
// assignee is held on non-production environments (fired post-commit, live only).
//
// Discover the assignable pool via the existing reads: get_sale_tasks.assignableTeammates (agency
// teammates) + get_sale_details (current owner/progressor). Validation is the service's job; an
// invalid or cross-business userRef is refused there.

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { createPersistentApproval, hashPayload, recordPersistentAudit } from "@/lib/mcp/actions/persistence";

type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}
function agencyOf(scope: AccessScope): string {
  return scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
}
const FILE_ASSIGN_STATE = "file-assign-v1";

export function registerCanonicalFileAssignTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const agencyId = agencyOf(scope);
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };
  const action = z.enum(["owner", "progressor", "unassign_progressor"]);

  // The sale (in the actor's scope) + its current owner/progressor, read on the restricted role.
  async function loadSale(saleRef: string): Promise<{ id: string; propertyAddress: string; agentUserId: string | null; assignedUserId: string | null } | null> {
    return mcp.withScope(scope, async (tx) => {
      const t = await tx.propertyTransaction.findFirst({
        where: scopeOwnershipWhere(scope, saleRef),
        select: { id: true, propertyAddress: true, agentUserId: true, assignedUserId: true },
      });
      return t ?? null;
    }).catch(() => null);
  }
  // stateVersion binds the current owner/progressor so a change since preview makes the approval stale.
  const stateVersionFor = (act: "owner" | "progressor" | "unassign_progressor", sale: { agentUserId: string | null; assignedUserId: string | null }): string =>
    act === "owner" ? `${FILE_ASSIGN_STATE}:owner:${sale.agentUserId ?? ""}` : `${FILE_ASSIGN_STATE}:prog:${sale.assignedUserId ?? ""}`;

  server.registerTool(
    "preview_assign_file",
    {
      title: "Preview assigning a file's owner or progressor + mint an approval",
      description:
        "Preview changing WHO is responsible for a sale, and mint a bound approval the user must confirm. action:owner sets the file owner (the originating client manager, director-only); action:progressor sets the in-house / SP progressor; action:unassign_progressor clears the progressor. Give the userRef (from get_sale_tasks assignableTeammates or get_sale_details) for owner/progressor. This is file delegation, NOT a to-do assignee (that's manage_task). Nothing changes here. Refused if the sale is out of scope.",
      inputSchema: { saleRef: z.string().min(1), action, userRef: z.string().optional().describe("The new owner/progressor user id (required for owner + progressor; omit for unassign_progressor)") },
    },
    async (a) => {
      const act = String(a.action) as "owner" | "progressor" | "unassign_progressor";
      const userRef = a.userRef ? String(a.userRef) : null;
      if ((act === "owner" || act === "progressor") && !userRef) return out("Provide the userRef of the person to assign. No approval issued.");
      const sale = await loadSale(String(a.saleRef));
      if (!sale) return out("No sale found for that saleRef within your permitted scope. No approval issued.");
      const consequence =
        act === "owner" ? `Reassigns the file OWNER (the originating client manager) for ${sale.propertyAddress}. Director-only; the new owner must be an agent in your agency.`
        : act === "unassign_progressor" ? `Clears the assigned progressor on ${sale.propertyAddress}.`
        : `Sets the assigned progressor on ${sale.propertyAddress}. The cross-business guard applies (an external business's file stays within that business; a TSP file never goes to an external member).`;
      const payloadHash = hashPayload({ action: act, userRef });
      const display = { kind: "generic" as const, heading: act === "owner" ? "Reassign the file owner" : act === "unassign_progressor" ? "Clear the progressor" : "Assign the progressor", rows: [{ label: "Property", value: sale.propertyAddress }, { label: "Action", value: act }, ...(userRef ? [{ label: "User", value: userRef }] : [])], body: consequence, bodyLabel: "Consequence" };
      const appr = await createPersistentApproval(mcp, actor.userId, { action: "assign_file", agencyId, saleId: sale.id, payloadHash, stateVersion: stateVersionFor(act, sale) }, display, undefined, actor.grantId);
      const url = approvalUrl(appr.ref);
      return out(`${consequence} Nothing is changed yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\nThen call assign_file with the same saleRef/action/userRef and this approvalRef.`, { approvalRef: appr.ref, approvalUrl: url, requiresUserConfirmation: true });
    },
  );

  server.registerTool(
    "assign_file",
    {
      title: "Execute an approved file assignment",
      description:
        "Set a sale's owner or progressor using an approvalRef from preview_assign_file. Runs the canonical assignment with its strong guards: owner-reassign is director-only and same-agency; progressor-assign honours the cross-business boundary. Refused if the owner/progressor changed since preview, or if the guard rejects the target. Idempotent. The internal push to the new assignee is held on staging.",
      inputSchema: { saleRef: z.string().min(1), action, userRef: z.string().optional(), approvalRef: z.string().min(1).describe("From preview_assign_file (must be user-confirmed)") },
    },
    async (a) => {
      const act = String(a.action) as "owner" | "progressor" | "unassign_progressor";
      const userRef = a.userRef ? String(a.userRef) : null;
      const approvalRef = String(a.approvalRef);
      const corr = `assign_file:${act}:${approvalRef}`;
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "assign_file", action: act, outcome: "attempted" }).catch(() => {});
      try {
        if ((act === "owner" || act === "progressor") && !userRef) return out("Provide the userRef of the person to assign.");
        const sale = await loadSale(String(a.saleRef));
        if (!sale) return out("No sale found for that saleRef within your permitted scope.");
        // Build the FileAssignActor SERVER-SIDE from the authenticated identity (never from args).
        const identity = await mcp.readIdentity(actor.userId);
        if (!identity) return out("Could not resolve your identity.");
        const fileActor = { userId: identity.id, name: identity.name, role: identity.role, agencyId: identity.agencyId, progressionBusinessId: identity.progressionBusinessId, progressionBusinessRole: identity.progressionBusinessRole ?? null, scope };
        const payloadHash = hashPayload({ action: act, userRef });
        const binding = { action: "assign_file", agencyId, saleId: sale.id, payloadHash, stateVersion: stateVersionFor(act, sale) };
        const noteContent = act === "owner" ? "File owner reassigned." : act === "unassign_progressor" ? "Progressor unassigned." : "Progressor assigned.";
        const { executeFileAssignWithApproval } = await import("@/lib/services/file-assign");
        const res = await executeFileAssignWithApproval({ ref: approvalRef, expected: binding, idempotencyKey: `assignfile:${approvalRef}`, grantId: actor.grantId, actor: fileActor, transactionId: sale.id, action: act, userRef, noteContent });
        if ("replay" in res) {
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "assign_file", action: act, saleId: sale.id, outcome: "completed", resultSummary: "idempotent replay" }).catch(() => {});
          return out("That assignment was already applied; nothing changed.", { duplicate: true });
        }
        // Internal push to the NEW assignee (owner or progressor) — fired post-commit, live only (held on staging).
        let pushHeld = true;
        if (res.isNewAssignment) {
          const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
          const live = (await getMcpDeliveryMode().catch(() => "intercept")) === "live";
          if (live && userRef) {
            const { pushFileAssigned } = await import("@/lib/agent/push-events");
            await pushFileAssigned({ transactionId: sale.id, assigneeUserId: userRef, assignerName: identity.name ?? "Admin" }).catch(() => {});
            pushHeld = false;
          }
        }
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "assign_file", action: act, saleId: sale.id, outcome: "completed", resultSummary: `${act}${res.isNewAssignment ? " changed" : " no-op"}${pushHeld ? " push-held" : " push-sent"}` }).catch(() => {});
        const who = act === "owner" ? (res.targetName ?? "the new owner") : (res.assigneeName ?? "the progressor");
        const base = act === "owner" ? `Reassigned the file owner to ${who}.` : act === "unassign_progressor" ? "Cleared the assigned progressor." : `Assigned the progressor to ${who}.`;
        const pushNote = res.isNewAssignment ? (pushHeld ? " The notification to the new assignee is HELD on this environment (not sent)." : " The new assignee has been notified.") : "";
        return out(base + pushNote, { action: act, isNewAssignment: res.isNewAssignment, pushDelivery: res.isNewAssignment ? (pushHeld ? "held" : "sent") : "none" });
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "assign_file", action: act, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not done: ${(err as Error).message}. If the owner/progressor changed since you previewed, preview again.`);
      }
    },
  );
}
