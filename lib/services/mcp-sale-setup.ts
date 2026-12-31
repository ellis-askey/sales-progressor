import "server-only";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { fileReply, FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { currentSale, reviewedState, reviewSaleChange, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";
import { getFileSetup } from "./file-setup";
import { initializeMilestoneCompletions } from "./milestones";
import { logActivity } from "./activity";

export async function readSaleSetup(ctx: SaleClient, saleRef: string) {
  try {
    const { sale } = await currentSale(prisma, ctx, saleRef);
    const setup = await getFileSetup(sale.id, { scope: ctx.scope, buyerRoundId: sale.activeBuyerRoundId });
    if (!setup.values) return null;
    const fresh = await currentSale(prisma, ctx, saleRef);
    if (hashPayload(sale) !== hashPayload(fresh.sale)) return null;
    const { tenure, purchaseType, exchanged, isShareOfFreehold } = setup.values;
    const missing = [...(tenure ? [] : ["tenure"]), ...(purchaseType ? [] : ["purchaseMethod"])];
    return {
      saleRef, tenure, purchaseMethod: purchaseType, isShareOfFreehold, exchanged, missing,
      done: setup.doneCount, total: setup.totalCount, remaining: setup.remaining, setupPercent: setup.pct,
      items: setup.items.map(({ key, label, done, hint }) => ({ key, label, done, hint })),
    };
  } catch {
    return null;
  }
}

const request = z.object({
  saleRef: z.string().min(1),
  recoverSetup: z.literal(true),
  tenure: z.enum(["freehold", "leasehold"]).optional(),
  purchaseMethod: z.enum(["mortgage","cash_buyer","cash_from_proceeds"]).optional(),
}).strict().refine(r => Number(!!r.tenure) + Number(!!r.purchaseMethod) === 1);
export type SetupChoice = z.infer<typeof request>;

async function prepare(db: SaleDb, ctx: SaleClient, input: SetupChoice): Promise<SaleReview> {
  const { sale } = await currentSale(db, ctx, input.saleRef);
  const unavailable = () => new FileRefusal("Check the missing details and current buyer on File setup. Review one missing detail at a time before exchange.");
  const where = scopeOwnershipWhere(ctx.scope, sale.id);
  const file = await db.propertyTransaction.findFirst({ where, select: {
    tenure: true, purchaseType: true, isShareOfFreehold: true, isSharedOwnership: true,
    hasManagementPack: true, exchangedAt: true, activeBuyerRoundId: true, updatedAt: true,
  } });
  if (!file || file.exchangedAt || sale.status !== "active" || file.activeBuyerRoundId !== sale.activeBuyerRoundId ||
      (input.tenure && file.tenure) || (input.purchaseMethod && file.purchaseType)) throw unavailable();

  const tenure = file.tenure ?? input.tenure;
  const method = file.purchaseType ?? input.purchaseMethod;
  const complete = !!tenure && !!method;
  const methodLabel = method ? { mortgage: "Mortgage", cash_buyer: "Cash buyer", cash_from_proceeds: "Cash from proceeds" }[method] : "Still missing";
  const tenureLabel = tenure === "freehold" ? "Freehold" : tenure === "leasehold" ? "Leasehold" : "Still missing";
  const existing = await db.milestoneCompletion.findMany({ where: { transactionId: sale.id },
    select: { id: true, buyerRoundId: true, milestoneDefinitionId: true, state: true }, orderBy: { id: "asc" } });
  // The shared initialiser matches existing steps by file and definition.
  // Never use a previous buyer’s steps to initialise a new buyer.
  if (complete && existing.some(s => s.buyerRoundId && s.buyerRoundId !== sale.activeBuyerRoundId)) throw unavailable();
  const definitions = complete ? await db.milestoneDefinition.findMany({
    select: { id: true, code: true, side: true }, orderBy: { id: "asc" },
  }) : [];
  if (complete && !definitions.length) throw unavailable();

  return {
    setupChoice: input,
    heading: input.tenure ? "Add the missing tenure" : "Add the missing purchase method",
    rows: [{ label: "Property", value: sale.propertyAddress }, { label: "Tenure", value: tenureLabel },
      { label: "Purchase method", value: methodLabel }],
    body: complete
      ? "Complete these details on the existing sale. TSP sets up missing steps and checks the usual reminders. This can affect future automatic chases."
      : "Save just this detail on the existing sale. The other detail stays blank. The checklist of sale steps waits until both details are present.",
    state: { sale, file, existing, definitions },
    async save() {
      const saved = await db.propertyTransaction.updateMany({
        where: { AND: [where, { status: "active", exchangedAt: null, activeBuyerRoundId: sale.activeBuyerRoundId,
          purchaseType: file.purchaseType, tenure: file.tenure, updatedAt: file.updatedAt }] },
        data: input.tenure ? { tenure: input.tenure, isShareOfFreehold: false } : { purchaseType: input.purchaseMethod },
      });
      if (saved.count !== 1) throw unavailable();
      if (tenure && method) {
        await initializeMilestoneCompletions(sale.id, tenure, method, ctx.actor.userId, sale.activeBuyerRoundId, db);
      }
      await logActivity(sale.id, "Sale details added.", ctx.actor.userId, db);
      return { note: complete ? "Saved both details on the existing sale. Check File setup and reminders." :
        "Saved one detail. The other is still missing.", result: { changed: true, detailsComplete: complete } };
    },
  };
}

export async function currentSetupChoice(ctx: SaleClient, input: SetupChoice) {
  return reviewedState(await prepare(prisma, ctx, request.parse(input))).display;
}

export async function recoverSetup(ctx: SaleClient, args: Record<string, unknown>, ref?: string) {
  const { approvalRef, ...values } = args;
  const parsed = request.safeParse(values);
  if (!parsed.success || approvalRef !== ref) return fileReply("Choose only the missing tenure or purchase method.", { changed: false });
  const input = parsed.data;
  const result = await reviewSaleChange(ctx, "amend_sale_details", input, ref, (db, fresh) => prepare(db, fresh, input));
  if (ref) {
    const saved = JSON.parse(result.content[1].text);
    if (saved.changed && saved.detailsComplete) {
      try {
        const { evaluateTransactionReminders } = await import("./reminders");
        await evaluateTransactionReminders(input.saleRef);
      } catch {
        return fileReply("TSP saved the details. Check reminders on the sale before relying on them.", { ...saved, checkReminders: true });
      }
    }
    if (saved.changed) {
      try { revalidatePath("/agent/transactions/" + input.saleRef, "layout"); } catch { /* Standalone runner. */ }
    }
  }
  return result;
}


type ExistingDetails = {
  id: string;
  tenure: string | null;
  purchaseType: string | null;
  hasManagementPack: boolean;
  isSharedOwnership: boolean;
  isShareOfFreehold: boolean;
};

function fields(s: ExistingDetails) {
  return { tenure: s.tenure, purchaseType: s.purchaseType, hasManagementPack: s.hasManagementPack,
    isSharedOwnership: s.isSharedOwnership, isShareOfFreehold: s.isShareOfFreehold };
}

// A correction to an already populated setup can reverse completed steps.
// Confirm the same property, buyer, inputs and steps before using the preview.
export async function currentDetailsReview(ctx: SaleClient, id: string, expected?: ExistingDetails, transaction?: SaleDb) {
  try {
    const db = transaction ?? prisma;
    const { sale } = await currentSale(db, ctx, id);
    if (sale.status !== "active") return null;
    if (transaction) {
      // Use the ID from the scoped lookup. Competing sales and milestone edits
      // must finish before checking the version inside the existing cascade.
      await transaction.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${sale.id} FOR UPDATE`;
      await transaction.$queryRaw`SELECT id FROM "MilestoneCompletion" WHERE "transactionId" = ${sale.id} ORDER BY id FOR UPDATE`;
    }
    const file = await db.propertyTransaction.findFirst({
      where: { AND: [scopeOwnershipWhere(ctx.scope, sale.id), { status: "active", exchangedAt: null, activeBuyerRoundId: sale.activeBuyerRoundId }] },
      select: { id: true, propertyAddress: true, tenure: true, purchaseType: true, hasManagementPack: true,
        isSharedOwnership: true, isShareOfFreehold: true, updatedAt: true },
    });
    if (!file?.tenure || !file.purchaseType || file.propertyAddress !== sale.propertyAddress ||
        (expected && hashPayload(fields(file)) !== hashPayload(fields(expected)))) return null;
    const steps = await db.milestoneCompletion.findMany({
      where: { transactionId: sale.id, OR: [{ buyerRoundId: null }, { buyerRoundId: sale.activeBuyerRoundId }] },
      select: { id: true, buyerRoundId: true, state: true, milestoneDefinitionId: true },
      orderBy: { id: "asc" },
    });
    return { property: sale.propertyAddress, snapshot: hashPayload({ sale, file, steps }) };
  } catch {
    return null;
  }
}
