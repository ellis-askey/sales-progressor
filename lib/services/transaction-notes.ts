import { prisma } from "@/lib/prisma";
import type { Prisma, PrismaClient } from "@prisma/client";

// Optional injected client (default: the app singleton) so an alternative, e.g. the
// restricted MCP connection, can run this write on its own transaction. Existing
// callers pass nothing and are unchanged.
type Db = Prisma.TransactionClient | PrismaClient;

export type TransactionNoteItem = {
  id: string;
  content: string;
  createdAt: Date;
  createdBy: { id: string; name: string } | null;
};

export async function getNotesForTransaction(transactionId: string): Promise<TransactionNoteItem[]> {
  return prisma.transactionNote.findMany({
    where: { transactionId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      content: true,
      createdAt: true,
      createdBy: { select: { id: true, name: true } },
    },
  }) as Promise<TransactionNoteItem[]>;
}

export async function createNote(
  transactionId: string,
  content: string,
  createdById: string,
  db: Db = prisma
): Promise<TransactionNoteItem> {
  return db.transactionNote.create({
    data: { transactionId, content, createdById },
    select: {
      id: true,
      content: true,
      createdAt: true,
      createdBy: { select: { id: true, name: true } },
    },
  }) as Promise<TransactionNoteItem>;
}

export async function deleteNote(id: string): Promise<void> {
  await prisma.transactionNote.delete({ where: { id } });
}
