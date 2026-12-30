import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { consumeApprovalOnTx, hashPayload } from "@/lib/mcp/actions/persistence";
import type { StickyContext, StickyRequest } from "@/lib/mcp/sticky-tools-canonical";
import { newSticky, stickyColours, stickyPatch } from "./sticky-notes";

function refuse(message = "Sticky note unavailable. Read the file again."): never { throw new FileRefusal(message); }

// The restricted role has no access to StickyNote. Intersect its file check
// with the professional file guard before using the app's note store.
async function currentFile(ctx: StickyContext, saleRef: string, db?: Prisma.TransactionClient) {
  if (!ctx.actor.grantId || ctx.identity.id !== ctx.actor.userId ||
      !["director", "negotiator", "sales_progressor"].includes(ctx.identity.role)) refuse();
  const where = { ...scopeOwnershipWhere(ctx.scope, saleRef), status: { not: "draft" as const }, isDemo: false };
  const select = { id: true, propertyAddress: true, agentUserId: true, assignedUserId: true,
    agencyId: true, progressionBusinessId: true, activeBuyerRoundId: true, status: true };
  const file = db ? await db.propertyTransaction.findFirst({ where, select })
    : await ctx.mcp.withScope(ctx.scope, tx => tx.propertyTransaction.findFirst({ where, select }));
  if (!file || !(await ctx.canOpen(file))) refuse();
  return file;
}

type FileRow = Awaited<ReturnType<typeof currentFile>>;
async function snapshot(db: Prisma.TransactionClient, file: FileRow, offset: number, noteRef?: string) {
  const where = { transactionId: file.id };
  const { _count: total, _max } = await db.stickyNote.aggregate({ where, _count: true, _max: { z: true } });
  const rows = await db.stickyNote.findMany({
    where: { ...where, id: noteRef }, orderBy: [{ z: "asc" }, { id: "asc" }], skip: offset, take: 10,
  });
  const top = _max.z ?? 0;
  const items = rows.map(note => ({
    noteRef: note.id, author: note.createdByName ?? "Someone", text: note.text, colour: note.colour,
    collapsed: note.collapsed, reviewRef: hashPayload({ file, note, version: note.updatedAt.toISOString() }),
  }));
  return { items, total, top, reviewRef: hashPayload({ file, total, top }) };
}

export async function listStickies(ctx: StickyContext, saleRef: string, offset: number) {
  const file = await currentFile(ctx, saleRef);
  return prisma.$transaction(async tx => {
    const current = await currentFile(ctx, saleRef, tx);
    if (hashPayload(current) !== hashPayload(file)) refuse();
    const { items, total, reviewRef } = await snapshot(tx, current, offset);
    return { property: file.propertyAddress, items, total, reviewRef,
      nextOffset: offset + items.length < total ? offset + items.length : null };
  }, { isolationLevel: "RepeatableRead" });
}

async function plan(tx: Prisma.TransactionClient, file: FileRow, ctx: StickyContext, request: StickyRequest) {
  const { saleRef, operation, noteRef, text, colour, collapsed, reviewRef } = request;
  const add = operation === "add";
  const remove = operation === "remove";
  if (add === !!noteRef || (add && (!text?.trim() || collapsed !== undefined)) ||
      (remove && (text !== undefined || colour !== undefined || collapsed !== undefined))) refuse("Check the fields for this change.");
  const page = await snapshot(tx, file, 0, noteRef);
  const prior = add ? undefined : page.items[0];
  if (reviewRef !== (add ? page.reviewRef : prior?.reviewRef)) refuse();
  if (prior && !remove && (text ?? prior.text) === prior.text && (colour ?? prior.colour) === prior.colour &&
      (collapsed ?? prior.collapsed) === prior.collapsed) refuse("The note already has these details.");
  const index = page.total % stickyColours.length;
  const selectedColour = colour ?? prior?.colour ?? stickyColours[index];
  const rows = [{ label: "Property", value: file.propertyAddress }];
  if (prior) rows.push({ label: "Author", value: prior.author }, { label: "Current note", value: prior.text || "(blank)" },
    { label: "Current appearance", value: prior.colour + (prior.collapsed ? ", folded" : ", open") });
  if (!remove) rows.push({ label: "New note", value: (text ?? prior?.text) || "(blank)" },
    { label: "New appearance", value: selectedColour + ((collapsed ?? prior?.collapsed) ? ", folded" : ", open") });
  const heading = (add ? "Add" : remove ? "Remove" : "Edit") + " a sticky note";
  const consequence = (remove ? "Permanently remove this sticky note for everyone who can open the file."
    : "Everyone who can open this property file can read and edit the note.") + " No client will be contacted.";
  const binding = { action: "manage_sticky_note", saleId: saleRef,
    agencyId: ctx.identity.agencyId ?? ctx.identity.progressionBusinessId ?? ctx.actor.agency,
    stateVersion: hashPayload({ file, reviewRef, heading, rows, consequence }), payloadHash: hashPayload(request) };
  return { binding, heading, rows, consequence, apply: async (db: Prisma.TransactionClient) => {
    if (add) {
      const id = randomUUID();
      const entry = newSticky({ id, transactionId: saleRef, x: 36 + index * 28, y: 22 + index * 24,
        width: 224, height: 200, z: page.top + 1, colour: selectedColour }, ctx.identity);
      await db.stickyNote.create({ data: { ...entry, text: text! } });
      return { noteRef: id };
    }
    if (!noteRef) refuse();
    const where = { id: noteRef, transactionId: saleRef };
    const changed = remove ? await db.stickyNote.deleteMany({ where })
      : await db.stickyNote.updateMany({ where, data: stickyPatch({ text, colour, collapsed }) });
    if (changed.count !== 1) refuse();
    return { noteRef };
  } };
}

export async function reviewSticky(ctx: StickyContext, request: StickyRequest) {
  const file = await currentFile(ctx, request.saleRef);
  return plan(prisma, file, ctx, request);
}

export async function saveSticky(ctx: StickyContext, request: StickyRequest, ref: string) {
  const file = await currentFile(ctx, request.saleRef);
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${file.id} FOR UPDATE`;
    if (request.noteRef) await tx.$queryRaw`SELECT id FROM "StickyNote" WHERE "transactionId" = ${file.id} AND id = ${request.noteRef} FOR UPDATE`;
    const current = await currentFile(ctx, request.saleRef, tx);
    if (hashPayload(current) !== hashPayload(file)) refuse();
    const { binding, apply } = await plan(tx, current, ctx, request);
    const result = await consumeApprovalOnTx(tx, { actorUserId: ctx.actor.userId, executingGrantId: ctx.actor.grantId,
      ref, expected: binding, idempotencyKey: "sticky:" + ref }, apply);
    if ("replay" in result) refuse("This approval has already been used.");
    return result.result;
  });
}
