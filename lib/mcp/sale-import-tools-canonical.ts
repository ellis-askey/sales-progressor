import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fileReply, type FileContext } from "./actions/reviewed-file";
import { createPersistentApproval, recordPersistentAudit } from "./actions/persistence";
import { importType, saleImport, type SaleImport } from "./actions/sale-import";
import type { McpIdentityRow } from "./oauth/identity";
import { importSteps, ImportRefusal, mayImport, prepareImport } from "@/lib/services/mcp-sale-import";
import { clientImport, clientImportType, type ClientImport } from "./actions/sale-import";
import { getClientImportSteps, importClientSale, mayImportClientSale, reviewClientImport } from "@/lib/services/mcp-client-import";
import { HistoryRefusal } from "@/lib/services/mcp-claim-history";

export function registerSaleImportTools(server: McpServer, ctx: FileContext & { identity: McpIdentityRow; permissions: string[] }) {
  const { actor, identity, mcp, baseUrl } = ctx;
  if (!actor.grantId || actor.userId !== identity.id) return;
  const subject = { identity, grantId: actor.grantId, permissions: ctx.permissions };
  const client = ctx.scope.kind === "business" && ctx.scope.businessId === identity.progressionBusinessId &&
    mayImportClientSale(subject);
  if (!client && (!mayImport(identity) || ctx.scope.kind !== "agency" ||
      !ctx.scope.agencyIds.includes(identity.agencyId!))) return;
  const run = async (tool: string, work: () => Promise<ReturnType<typeof fileReply>>) => {
    const correlationId = randomUUID();
    const audit = (outcome: string) => recordPersistentAudit(mcp, {
      correlationId, actorUserId: actor.userId, agencyId: identity.progressionBusinessId ?? actor.agency, tool, outcome,
    });
    try {
      await audit("attempted");
      const response = await work();
      const result = JSON.parse(response.content[1].text);
      await audit(result.setupComplete === false ? "pending" : result.approvalRef ? "proposed" : "ok").catch(() => {});
      return response;
    } catch (err) {
      await audit("denied").catch(() => {});
      if (client) return fileReply(err instanceof HistoryRefusal ? err.message :
        "Check the client, import window and approval in TSP. Check existing sales before trying again.",
        { created: tool === "import_existing_sale" ? null : false });
      return fileReply(err instanceof ImportRefusal ? err.message :
        "Check the file and your access in TSP before trying again. No successful import confirmed.", { created: false });
    }
  };
  if (client) {
    const reviewClient = (sale: ClientImport, ref?: string) =>
      run(ref ? "import_existing_sale" : "preview_import_existing_sale", async () => {
        if (ref) {
          const saved = await importClientSale(subject, sale, ref);
          return fileReply("Existing client sale created. Check the history, contacts and reminders in TSP. No invitations sent.", saved);
        }
        const { binding, display } = await reviewClientImport(subject, sale);
        const approval = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, subject.grantId);
        return fileReply("Check the client, price, past steps and 48-hour window in TSP. Nothing created yet.", {
          created: false, approvalRef: approval.ref, expiresInS: approval.expiresInS,
          approvalUrl: baseUrl + "/confirm-action?ref=" + approval.ref,
        });
      });
    server.registerTool("get_import_steps", {
      title: "Check past steps for a client sale",
      description: "For a business owner. Check client eligibility, import window, earlier steps and linked events. Use clientAgencyId from list_client_agencies. Reading starts no timer.",
      inputSchema: clientImportType.shape,
    }, async args => run("get_import_steps", async () =>
      fileReply("Check dates and paired steps before bringing in a sale.", await getClientImportSteps(subject, args))));
    server.registerTool("preview_import_existing_sale", {
      title: "Review an existing client sale",
      description: "Only for a progression business owner importing an existing sale for a client. Enter the agreed price in pence or null if unknown. Do not omit a known price. Use get_import_steps first. Order past steps by prerequisites. No exchange or completion. This can start the business’s 48-hour window. Review separately in TSP.",
      inputSchema: { sale: clientImport },
    }, async ({ sale }) => reviewClient(sale));
    server.registerTool("import_existing_sale", {
      title: "Bring in an existing client sale",
      description: "Only after separate signed approval. Reuse exactly the client sale and connection from preview_import_existing_sale once. Check saved progress and add contacts separately.",
      inputSchema: { sale: clientImport, approvalRef: z.string().uuid() },
    }, async ({ sale, approvalRef }) => reviewClient(sale, approvalRef));
    return;
  }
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
