import { randomUUID } from "node:crypto";
import type { Prisma, SaleIntake } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { deleteFromStorage, storageObjectExists } from "@/lib/supabase-storage";
import { saleAddressKey } from "@/lib/utils/address";
import { findContactConflict } from "@/lib/contacts/dedupe";
import { attachment, IntakeError, mapSale, submission } from "./input";

export function ownsObject(author: string, id: string, path: string) {
  const prefix = "intake/" + author + "/" + id + "/";
  return path.startsWith(prefix) && /^[\da-f-]{36}\.(pdf|jpeg|webp|png)$/.test(path.slice(prefix.length));
}

// Only release a removed object after commit. Never trust a client-supplied path on its own.
export async function clearUndo(row: SaleIntake) {
  const d = (row.payload as { d?: { undoPaper?: unknown; papers?: unknown[]; memo?: unknown; picture?: unknown } })?.d;
  const undo = attachment.safeParse(d?.undoPaper);
  if (!undo.success || !ownsObject(row.authorId, row.id, undo.data.path)) return;
  if ([d?.memo, d?.picture, ...(d?.papers || [])].some((f) => attachment.safeParse(f).data?.path === undo.data.path))
    return;
  await deleteFromStorage(undo.data.path).catch(() => undefined);
}

export type TransferRef = { id: string; revision: number };

// Relisting must use the same server-owned revision that produced the duplicate prompt.
// Never accept file paths, buyer lists or an agency id from the modal.
export async function prepareTransfer(
  ref: TransferRef,
  file: { id: string; agencyId: string; propertyAddress: string },
  authorId: string,
  buyer: { name: string; email?: string | null; phone?: string | null },
  review?: { db: Prisma.TransactionClient; workspace: string },
) {
  if (!ref?.id || !Number.isInteger(ref.revision)) throw new IntakeError("Reopen the draft.");
  const claim = { id: ref.id, revision: ref.revision, authorId, agencyId: file.agencyId, saleId: null,
    ...(review ? { workspace: review.workspace } : {}) };
  const row = await (review?.db ?? prisma).saleIntake.findFirst({ where: claim });
  if (!row) throw new IntakeError("This draft has changed. Reopen it before continuing.");
  const state = submission.parse(row.payload);
  const { d } = state;
  const { input, receiptCodes } = mapSale(
    state,
    row.workspace.startsWith("business:") ? file.agencyId : undefined,
    authorId,
  );
  if (saleAddressKey(input.propertyAddress) !== saleAddressKey(file.propertyAddress))
    throw new IntakeError("Check the property before continuing.");
  const [first, ...others] = input.contacts.filter((p) => p.roleType === "purchaser");
  if (findContactConflict(buyer, others)) throw new IntakeError("Check the joint buyers’ contact details.");
  const documents = [...(d.papers ?? []), ...(d.memo ? [d.memo] : [])];
  const files = [...documents, ...(d.picture ? [d.picture] : [])];
  if (d.picture && !d.picture.type.startsWith("image/")) throw new IntakeError("Choose a photo.");
  await Promise.all(
    files.map(async (f) => {
      if (!ownsObject(authorId, row.id, f.path) || !(await storageObjectExists(f.path)))
        throw new IntakeError("Reattach the missing document before adding the buyer.");
    }),
  );
  return {
    row,
    first, others, documents, memo: d.memo, picture: d.picture,
    companyName: first?.companyName,
    receiptCodes: d.memo ? receiptCodes : [],
    async commit(db: Prisma.TransactionClient, buyerRoundId: string) {
      // saleId is unique to the original creation. Consume only this draft, keeping the files.
      const claimed = await db.saleIntake.deleteMany({ where: claim });
      if (!claimed.count) throw new IntakeError("The draft changed. Reopen it before adding the buyer.");
      if (others.length)
        await db.contact.createMany({
          data: others.map((p) => ({
            propertyTransactionId: file.id,
            buyerRoundId,
            name: p.name,
            companyName: p.companyName || null,
            isBusiness: !!p.companyName,
            phone: p.phone || null,
            email: p.email || null,
            roleType: "purchaser" as const,
            portalToken: randomUUID(),
          })),
        });
      if (documents.length)
        await db.transactionDocument.createMany({
          data: documents.map((f) => ({
            transactionId: file.id,
            filename: f.name,
            storagePath: f.path,
            fileSize: f.size,
            mimeType: f.type,
            source: f === d.memo ? "mos" : "agent",
            uploadedById: authorId,
          })),
        });
      if (d.picture)
        await db.propertyTransaction.updateMany({
          where: { id: file.id, agencyId: file.agencyId, photoStoragePath: null },
          data: { photoStoragePath: d.picture.path },
        });
    },
  };
}
