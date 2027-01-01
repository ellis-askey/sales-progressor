import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpIdentityRow } from "@/lib/mcp/oauth/identity";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { FileRefusal, fileReply, type FileContext } from "./actions/reviewed-file";
import { createPersistentApproval, PersistApprovalError, recordPersistentAudit } from "./actions/persistence";

import { draftRef } from "./actions/sale-draft-requests";
export type ReplacementContext = FileContext & { identity: McpIdentityRow; permissions: string[] };
const ref = z.string().trim().min(1).max(128);
const name = z.string().trim().min(1).max(200);
const email = z.string().trim().email().max(254);
const phone = z.string().trim().min(1).max(60);
const professional = z.object({ firmId: ref, handlerId: ref }).strict();
const shape = {
  saleRef: ref,
  fromDraft: z.object({
    draftRef: draftRef.refine(id => !id.startsWith("legacy-")),
    revision: z.number().int().positive().max(2147483646),
  }).strict().optional().describe("Only to transfer your matching New sale draft. Use get_sale_drafts with Personal settings. This consumes the draft. Never pass uploads or file paths."),
  buyer: z.object({ name, email: email.optional(), phone: phone.optional() }).strict(),
  purchaseType: z.enum(["mortgage", "cash_buyer", "cash_from_proceeds"]),
  pricePounds: z.number().positive().max(21474836.47).optional().describe("Pounds, at most two decimal places. Omit to keep the current price."),
  solicitor: professional.optional().describe("Choose both references from find_solicitor."),
  broker: professional.optional().describe("Choose both references from find_broker."),
  onwardSale: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("none") }).strict(),
    z.object({ kind: z.literal("unknown") }).strict(),
    z.object({ kind: z.literal("related"), street: name, town: name, postcode: name, agency: name,
      agent: name.optional(), email: email.optional(), phone: phone.optional() }).strict(),
  ]).optional().describe("Required for a chain. Omit for a standalone file. A supplied agent email is an invitation destination."),
};
export const replacementInput = z.object(shape).strict();
export type ReplacementRequest = z.infer<typeof replacementInput>;

export function registerReplacementTools(server: McpServer, ctx: ReplacementContext) {
  async function run(request: ReplacementRequest, approvalRef?: string) {
    const tool = approvalRef ? "replace_buyer" : "preview_replace_buyer";
    const correlationId = randomUUID();
    const audit = (outcome: string) => recordPersistentAudit(ctx.mcp, {
      correlationId, actorUserId: ctx.actor.userId, agencyId: ctx.identity.progressionBusinessId ?? ctx.actor.agency,
      tool, outcome, saleId: request.saleRef,
    });
    try {
      await audit("attempted");
      const { reviewReplacement, replaceBuyer } = await import("@/lib/services/mcp-replacement");
      if (approvalRef) {
        const result = await replaceBuyer(ctx, request, approvalRef);
        await audit("completed").catch(() => {});
        return fileReply("The new buyer is on the active file. Check the chain, reminder settings and memorandum in TSP. " +
          (result.notificationsHeld ? "External notifications were held." : "Check delivery in TSP."), { executed: true, ...result });
      }
      const { binding, display } = await reviewReplacement(ctx, request);
      const { propertyAddress,rows,body:consequence }=display;
      const { ref, expiresInS } = await createPersistentApproval(ctx.mcp, ctx.actor.userId, binding, display, undefined, ctx.actor.grantId);
      const approvalUrl = new URL("/confirm-action?ref=" + encodeURIComponent(ref), ctx.baseUrl).href;
      await audit("proposed");
      return fileReply(consequence + "\nNo change yet. [Review this buyer change](" + approvalUrl + ")", {
        propertyAddress, rows, approvalRef: ref, approvalUrl, expiresInS, requiresUserConfirmation: true,
      });
    } catch (err) {
      const refused = err instanceof FileRefusal || err instanceof PersistApprovalError;
      await audit(refused ? "denied" : "failed").catch(() => {});
      return fileReply(err instanceof FileRefusal ? err.message : refused
        ? "This change needs its own current approval for the same file, connection and details."
        : "Check the file in TSP before retrying this change.",
        approvalRef ? { executed: refused ? false : null } : { applicable: false });
    }
  }
  server.registerTool("preview_replace_buyer", {
    description: "Prepare one replacement on an existing withdrawn or on-hold sale before exchange. Use only on an explicit request. " +
      "Confirm the new buyer, payment method, price, professionals, referral effects and any related sale. Earned or received buyer broker fees stay with the former buyer. Only agency directors see amounts. Never infer consent from a previous approval. With fromDraft, match the first buyer exactly and review joint buyers, file attachments and memorandum receipts. Other draft settings do not transfer.",
    inputSchema: shape,
  }, async request => run(request));
  server.registerTool("replace_buyer", {
    description: "Restart a sale with the new buyer only after approval of this exact preview_replace_buyer request in TSP. Use the original connection and details once.",
    inputSchema: { ...shape, approvalRef: ref },
  }, async ({ approvalRef, ...request }) => run(request, approvalRef));
}
