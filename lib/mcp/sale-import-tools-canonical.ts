import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fileReply, type FileContext } from "./actions/reviewed-file";
import { createPersistentApproval, recordPersistentAudit } from "./actions/persistence";
import { importType, saleImport, type SaleImport } from "./actions/sale-import";
import type { McpIdentityRow } from "./oauth/identity";
import { importSteps, ImportRefusal, mayImport, prepareImport } from "@/lib/services/mcp-sale-import";

export function registerSaleImportTools(server: McpServer, ctx: FileContext & { identity: McpIdentityRow }) {
  const { actor, identity, mcp, baseUrl } = ctx;
  if (!actor.grantId || !mayImport(identity) || ctx.scope.kind !== "agency" ||
      !ctx.scope.agencyIds.includes(identity.agencyId!) || actor.userId !== identity.id) return;
  const subject = { identity, grantId: actor.grantId };
  const run = async (tool: string, work: () => Promise<ReturnType<typeof fileReply>>) => {
    const correlationId = randomUUID();
    const audit = (outcome: string) => recordPersistentAudit(mcp, {
      correlationId, actorUserId: actor.userId, agencyId: actor.agency, tool, outcome,
    });
    try {
      await audit("attempted");
      const response = await work();
      const result = JSON.parse(response.content[1].text);
      await audit(result.setupComplete === false ? "pending" : result.approvalRef ? "proposed" : "ok").catch(() => {});
      return response;
    } catch (err) {
      await audit("denied").catch(() => {});
      return fileReply(err instanceof ImportRefusal ? err.message :
        "Check the file and your access in TSP before trying again. No successful import confirmed.", { created: false });
    }
  };
  const review = (sale: SaleImport, ref?: string) => run(ref ? "import_existing_sale" : "preview_import_existing_sale", async () => {
    const result = await prepareImport(subject, sale, ref);
    if (result.imported) return fileReply(result.imported.setupComplete
      ? "Existing sale imported with the selected dates. Review remaining steps in TSP. Client emails are paused."
      : "The file was created but setup is incomplete. Open the file in TSP for recovery. Do not import it a second time.",
      { created: true, ...result.imported });
    if (!result.binding || !result.display || ref) throw new Error();
    const approval = await createPersistentApproval(mcp, actor.userId, result.binding, result.display, undefined, subject.grantId);
    return fileReply("Review the people, property and historical dates in TSP. Nothing has been created.", {
      created: false, approvalRef: approval.ref, expiresInS: approval.expiresInS,
      approvalUrl: baseUrl + "/confirm-action?ref=" + approval.ref,
    });
  });
  server.registerTool("get_import_steps", {
    title: "Check historical steps for an existing sale",
    description: "For an enabled agency importing a sale already under way. List applicable milestone codes, earlier steps and paired events. Enter only dates the user can verify.",
    inputSchema: importType.shape,
  }, async args => run("get_import_steps", async () =>
    fileReply("Check the actual dates before importing.", { steps: await importSteps(subject, args) })));
  server.registerTool("preview_import_existing_sale", {
    title: "Review bringing in an existing sale",
    description: "Prepare one existing self-managed sale for your own agency, with you as managing agent. Use get_import_steps first. Enter the agreed price in pence or null if unknown. Use actual historical dates. The sale starts with client emails paused. Duplicate addresses, reassignment, fees, files, chain details and professional contacts require TSP.",
    inputSchema: { sale: saleImport },
  }, async ({ sale }) => review(sale));
  server.registerTool("import_existing_sale", {
    title: "Bring in a reviewed sale",
    description: "Use the exact sale from preview_import_existing_sale after signed-in approval. Check for an incomplete file before retrying. Never import the same file twice.",
    inputSchema: { sale: saleImport, approvalRef: z.string().uuid() },
  }, async ({ sale, approvalRef }) => review(sale, approvalRef));
}
