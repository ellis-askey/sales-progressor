import { randomUUID } from "node:crypto";
import type { Session } from "next-auth";
import type { Prisma, SaleIntake } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { createSaleFlow } from "@/app/actions/transactions";
import { prisma } from "@/lib/prisma";
import { AgencyCardRequired } from "@/lib/billing/welcome-offer";
import { getAccessScope, scopeTransactionWhere, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { sendPortalInviteByToken } from "@/lib/services/portal-invite";
import { syncReferralRow } from "@/lib/services/referrals";
import { resolveSolicitorReferralVat } from "@/lib/services/referral-vat";
import { validatePortalInvite } from "@/lib/agency-email/templates";
import { storageObjectExists } from "@/lib/supabase-storage";
import { IntakeError, mapSale, submission } from "./input";

export function savedResult(row: SaleIntake) {
  return { id: row.saleId, ...((row.outcome as object) ?? { incomplete: true }) };
}
export function ownsObject(author: string, id: string, path: string) {
  const prefix = "intake/" + author + "/" + id + "/";
  return path.startsWith(prefix) && /^[\da-f-]{36}\.(pdf|jpeg|webp|png)$/.test(path.slice(prefix.length));
}
function checkedCopy(content: unknown) {
  if (!content) return undefined;
  const copy = validatePortalInvite(content);
  if (!copy || /[\r\n]/.test(copy.subject) || Object.values(copy).some((s) => s.length > 5000 || /[<>]/.test(s))) {
    throw new IntakeError("Check the invitation wording. Use plain text only.");
  }
  return copy;
}
export async function submitDraft(session: Session, row: SaleIntake, duplicateId?: string) {
  if (row.saleId) return savedResult(row);
  const state = submission.parse(row.payload);
  const { d } = state;
  const { authorId, workspace, agencyId, revision, id } = row;
  const business = workspace.startsWith("business:");
  const scope = getAccessScope(session);
  const { input, recipients, receiptCodes, inviteIndexes, fees, professionals } = mapSale(
    state,
    business ? agencyId : undefined,
    authorId,
  );
  const copies = new Map(Array.from(recipients, ([email, content]) => [email, checkedCopy(content)]));
  const files = [...(d.papers ?? []), ...(d.memo ? [d.memo] : []), ...(d.picture ? [d.picture] : [])];
  await Promise.all(
    files.map(async (file) => {
      if (!ownsObject(authorId, id, file.path) || !(await storageObjectExists(file.path)))
        throw new IntakeError("A file is missing. Please attach it again.");
    }),
  );
  if (d.picture && !d.picture.type.startsWith("image/")) throw new IntakeError("Choose a photo.");
  await Promise.all(
    professionals.map(async (person, index) => {
      if (!person) return;
      const where = { id: person.contactId, firmId: person.firmId };
      const existing =
        index < 2
          ? await prisma.solicitorContact.findFirst({ where })
          : await prisma.brokerContact.findFirst({ where });
      if (
        !existing ||
        person.handler !== existing.name ||
        (person.email || "").toLowerCase() !== (existing.email || "").toLowerCase() ||
        person.phone.replace(/\D/g, "") !== (existing.phone || "").replace(/\D/g, "")
      ) {
        throw new IntakeError("The firm or contact has changed. Please select them again.");
      }
    }),
  );
  const links = input.chain?.stubs.flatMap((s) => (s.linkTransactionId ? [s.linkTransactionId] : [])) ?? [];
  if (
    links.length &&
    (await prisma.propertyTransaction.count({
      where: {
        AND: [
          scopeTransactionWhere(scope),
          { agencyId, id: { in: links }, isDemo: false, status: "active", chainLinkId: null },
        ],
      },
    })) !== links.length
  )
    throw new IntakeError("A linked sale is no longer available. Check the chain.");
  if (duplicateId) {
    const file = await prisma.propertyTransaction.findFirst({
      where: { AND: [scopeOwnershipWhere(scope, duplicateId), { agencyId }] },
      select: { propertyAddress: true },
    });
    const normal = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
    if (file && normal(file.propertyAddress) === normal(input.propertyAddress)) input.forceCreate = true;
  }
  const vat = await Promise.all(
    professionals.slice(0, 2).map((p) => resolveSolicitorReferralVat(agencyId, p?.firmId)),
  );
  const tokens = new Map<string, string>();
  const coreTxHook = async (db: Prisma.TransactionClient, saleId: string) => {
    // The sale, current buyer round and this conditional claim commit or roll back together.
    const claim = await db.saleIntake.updateMany({
      where: { id, revision, authorId, workspace, agencyId, saleId: null },
      data: { saleId },
    });
    if (!claim.count) throw new IntakeError("This draft changed elsewhere. Reopen it to continue.", 409);
    const hasUpper = d.links?.some((n) => n.side === "up");
    const hasLower = d.links?.some((n) => n.side === "down");
    const chainFree = !d.links?.length && d.ends?.up && d.ends?.down;
    const { activeBuyerRoundId } = await db.propertyTransaction.update({
      where: { id: saleId },
      select: { activeBuyerRoundId: true },
      data: {
        ...(chainFree ? { noChainNeededAt: new Date(), noChainNeededById: authorId } : {}),
        hasManagementPack: !!d.managed && input.tenure === "freehold",
        isSharedOwnership: !!d.sharedOwnership && !input.isShareOfFreehold,
      },
    });
    // Record only explicitly supplied answers. A gap does not mean chain free.
    if (d.onward || hasUpper || d.ends?.up)
      await db.clientMoveInfo.create({
        data: {
          transactionId: saleId,
          side: "vendor",
          buyingOnward: !!(d.onward || hasUpper),
        },
      });
    if (hasLower || d.ends?.down || input.purchaseType === "cash_from_proceeds")
      await db.clientMoveInfo.create({
        data: {
          transactionId: saleId,
          side: "purchaser",
          sellingRelated: !!hasLower || input.purchaseType === "cash_from_proceeds",
          fundsSource: input.purchaseType === "cash_from_proceeds" ? "sale" : null,
        },
      });
    if (input.contacts.length)
      await db.contact.createMany({
        data: input.contacts.map((p) => {
          const portalToken = randomUUID();
          if (p.email && copies.has(p.email.toLowerCase())) tokens.set(p.email.toLowerCase(), portalToken);
          return {
            propertyTransactionId: saleId,
            name: p.name,
            roleType: p.roleType,
            companyName: p.companyName || null,
            isBusiness: !!p.companyName,
            phone: p.phone || null,
            email: p.email || null,
            portalToken,
            buyerRoundId: p.roleType === "purchaser" ? activeBuyerRoundId : null,
          };
        }),
      });
    const docs = files.filter((f) => f !== d.picture);
    if (docs.length)
      await db.transactionDocument.createMany({
        data: docs.map((f) => ({
          transactionId: saleId,
          filename: f.name,
          storagePath: f.path,
          fileSize: f.size,
          mimeType: f.type,
          source: f === d.memo ? "mos" : "agent",
          uploadedById: authorId,
        })),
      });
    for (const [i, feePence] of fees.entries())
      if (feePence != null) {
        await syncReferralRow(db, {
          transactionId: saleId,
          buyerRoundId: i === 0 ? activeBuyerRoundId : null,
          kind: i === 0 ? "buyer_solicitor" : "seller_solicitor",
          firmField: "solicitor",
          firmId: professionals[i]!.firmId,
          contactId: professionals[i]!.contactId,
          feePence,
          vat: vat[i],
          received: false,
          earned: false,
        });
      }
  };
  try {
    const result = await createSaleFlow(session, input, { coreTxHook, intake: { receiptCodes, inviteIndexes } });
    if (result.duplicate === "contact")
      throw new IntakeError("Check the contact details for " + result.withName + ".");
    if (result.duplicate === "address") {
      const current = await prisma.saleIntake.findUniqueOrThrow({ where: { id } });
      if (current.saleId) return savedResult(current);
      const allowed = await prisma.propertyTransaction.findFirst({
        where: scopeOwnershipWhere(scope, result.duplicateId),
        select: { id: true },
      });
      if (!allowed) throw new IntakeError("There’s already a file for this property. Ask your team to check it.");
      return result;
    }
    const failed: string[] = [];
    if (!result.held) {
      await Promise.all(
        Array.from(tokens, async ([address, token]) => {
          const sent = await sendPortalInviteByToken(token, {
            origin: process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk",
            actingUserId: authorId,
            actingUserRole: session.user.role,
            copy: copies.get(address),
          }).catch(() => null);
          if (!sent?.ok) failed.push(address);
        }),
      );
    }
    const outcome = { ...result, mosAutoConfirmed: result.mosAutoConfirmed && receiptCodes.length === 2, failed };
    await prisma.saleIntake.update({ where: { id }, data: { outcome, payload: {} } });
    for (const route of ["/agent/hub", "/agent/transactions", "/agent/chains", "/agent/work-queue"])
      revalidatePath(route, "page");
    return outcome;
  } catch (error) {
    const current = await prisma.saleIntake.findUnique({ where: { id } });
    if (current?.saleId) return savedResult(current);
    if (error instanceof AgencyCardRequired) return { needsAgencyCard: true, error: error.message };
    if (error instanceof Error && error.name === "SaleCreateError") throw new IntakeError(error.message);
    throw error;
  }
}
