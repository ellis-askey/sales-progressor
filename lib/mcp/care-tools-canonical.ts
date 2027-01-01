import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { FileRefusal, fileReply, type FileContext } from "@/lib/mcp/actions/reviewed-file";
import { createPersistentApproval, PersistApprovalError, recordPersistentAudit } from "@/lib/mcp/actions/persistence";
import type { McpIdentityRow } from "@/lib/mcp/oauth/identity";

export type CareContext = FileContext & { identity: McpIdentityRow };
const ref = z.string().min(1).max(128);
const shape = {
  saleRef: ref, side: z.enum(["Seller", "Buyer"]),
  reviewRef: ref.describe("From get_client_care for this side. Read it again if the details changed."),
  operation: z.enum(["pause", "resume", "defer", "set_interval", "use_default", "promise_callback", "update_contacts"]),
  date: z.string().date().optional().describe("For defer, today or a later working day. For a callback, a future working day."),
  interval: z.number().int().min(1).max(90).optional().describe("For set_interval only. Number of working days for this side."),
  note: z.string().trim().min(1).max(2000).optional().describe("Give a reason for a pause or deferral. For a callback, record what was discussed."),
  people: z.array(z.object({
    contactRef: ref.optional(), name: z.string(), email: z.string().optional(), phone: z.string().optional(),
  })).optional().describe("For update_contacts give the person’s name and only the fields to change. Omit an unchanged email or phone. Use an empty string only to remove it deliberately. Use the current contactRef except for the first person on an empty side."),
  contactRefs: z.array(ref).min(1).max(50).optional().describe("Only for a callback. Select the people spoken to on this side."),
};
const requestSchema = z.object(shape);
export type CareRequest = z.infer<typeof requestSchema>;

export function registerCareTools(server: McpServer, ctx: CareContext) {
  function log(tool: string, saleId?: string, operation?: string) {
    const correlationId = randomUUID();
    return (outcome: string) => recordPersistentAudit(ctx.mcp, {
      correlationId, actorUserId: ctx.actor.userId, agencyId: ctx.identity.progressionBusinessId ?? ctx.actor.agency,
      tool, outcome, saleId, resultSummary: operation,
    });
  }

  server.registerTool("get_client_care", {
    description: "Check buyer and seller contact separately using TSP Client Care. " +
      "Includes working-day deadlines, last personal contact, automation, pauses and missing details. Use Everyone before a change. " +
      "Supply saleRef to explain the date for each side, including recorded calls, attempts, automation and email outcomes. " +
      "The recent events are a summary. A personal entry alone does not prove email delivery.",
    inputSchema: {
      saleRef: ref.optional(), view: z.enum(["Due", "Upcoming", "Paused", "Everyone"]).optional(),
      offset: z.number().int().min(0).optional(), limit: z.number().int().min(1).max(100).optional(),
    },
  }, async ({ saleRef, view = "Everyone", offset = 0, limit = 30 }) => {
    const audit = log("get_client_care", saleRef);
    try {
      const { careList } = await import("@/lib/services/mcp-care");
      const data = await careList(ctx, saleRef, view, offset, limit);
      await audit("ok");
      return fileReply("Counts are client sides. A recent automated message is separate from personal contact.", data);
    } catch {
      await audit("failed").catch(() => {});
      return fileReply("Could not read Client Care. Check the file in TSP.", { available: false });
    }
  });

  async function run(request: CareRequest, approvalRef?: string) {
    const audit = log(approvalRef ? "manage_client_care" : "preview_manage_client_care", request.saleRef, request.operation);
    try {
      await audit("attempted");
      if (!ctx.actor.grantId) throw new FileRefusal("Reconnect the assistant.");
      const { planCare, executeCare } = await import("@/lib/services/mcp-care");
      if (approvalRef) {
        const result = await executeCare(ctx, request, approvalRef);
        await audit("completed").catch(() => {});
        return fileReply(result, { executed: true });
      }
      const { lines, binding, consequence } = await planCare(ctx, request);
      const { ref, expiresInS } = await createPersistentApproval(ctx.mcp, ctx.actor.userId, binding, {
        kind: "generic", rows: lines, heading: request.operation === "update_contacts" ? "Review client contact details"
          : request.operation === "promise_callback" ? "Record a promised call" : "Change Client Care",
        body: consequence, bodyLabel: "What will change",
      }, undefined, ctx.actor.grantId);
      const approvalUrl = new URL("/confirm-action?ref=" + encodeURIComponent(ref), ctx.baseUrl).href;
      await audit("proposed");
      return fileReply(consequence + "\nNo change yet. [Open for approval](" + approvalUrl + ")", {
        approvalRef: ref, approvalUrl, expiresInS, rows: request.operation === "update_contacts" ? lines.filter(row => !["Email", "Phone"].includes(row.label)) : lines, requiresUserConfirmation: true,
      });
    } catch (err) {
      const denied = err instanceof FileRefusal || err instanceof PersistApprovalError;
      await audit(denied ? "denied" : "failed").catch(() => {});
      return fileReply(err instanceof FileRefusal ? err.message : "Check Client Care and the approval in TSP before trying again.",
        approvalRef ? { executed: denied ? false : null } : { applicable: false });
    }
  }
  server.registerTool("preview_manage_client_care", {
    description: "Review changing one side’s Client Care plan, correct that side’s current contacts together or record an actual phone call and a promised callback. " +
      "For update_contacts get current refs from get_client_care and check which fields are missing with get_sale_contacts. Never guess missing values. " +
      "Never log a conversation that did not happen. A pause applies to this side’s schedule only.",
    inputSchema: shape,
  }, async args => run(args));
  server.registerTool("manage_client_care", {
    description: "Apply one unchanged preview_manage_client_care request after independent TSP approval.",
    inputSchema: { ...shape, approvalRef: ref },
  }, async ({ approvalRef, ...request }) => run(request, approvalRef));
}
