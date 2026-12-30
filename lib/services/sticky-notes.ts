// Sticky notes on a property file — internal scratchpad. Shared read and input helpers for
// file actions and the independently approved assistant operation. Everything is gated by file
// ownership (access-scope helper, Law 7): the notes are only returned to someone
// who can open the file, and never reach the client portal.

import { prisma } from "@/lib/prisma";
import { scopeOwnershipWhere, type AccessScope } from "@/lib/security/access-scope";

export type StickyNoteDTO = {
  id: string;
  x: number; y: number;
  width: number; height: number;
  z: number;
  colour: string;
  text: string;
  collapsed: boolean;
  author: string;
  createdAt: number; // ms
};

export async function getStickyNotesForFile(transactionId: string, scope: AccessScope): Promise<StickyNoteDTO[]> {
  const owned = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!owned) return [];

  const rows = await prisma.stickyNote.findMany({
    where: { transactionId },
    orderBy: { z: "asc" },
  });
  return rows.map((r) => ({
    id: r.id,
    x: r.x, y: r.y, width: r.width, height: r.height, z: r.z,
    colour: r.colour, text: r.text, collapsed: r.collapsed,
    author: r.createdByName ?? "Someone",
    createdAt: r.createdAt.getTime(),
  }));
}


export const stickyColours = ["butter", "coral", "sage", "sky", "lilac", "slate"] as const;
const COLOURS = new Set<string>(stickyColours);
const clampColour = (c: string) => (COLOURS.has(c) ? c : "butter");

export function newSticky(input: {
  id: string; transactionId: string;
  x: number; y: number; width: number; height: number; z: number; colour: string;
}, user: { id: string; name?: string | null }) {
  return {
    id: input.id,
    transactionId: input.transactionId,
    x: Math.round(input.x), y: Math.round(input.y),
    width: Math.round(input.width), height: Math.round(input.height),
    z: Math.round(input.z),
    colour: clampColour(input.colour),
    text: "",
    createdById: user.id,
    createdByName: user.name ?? null,
  };
}

export function stickyPatch(patch: { x?: number; y?: number; width?: number; height?: number; z?: number; colour?: string; text?: string; collapsed?: boolean }) {
  const data: Record<string, unknown> = {};
  if (patch.x != null) data.x = Math.round(patch.x);
  if (patch.y != null) data.y = Math.round(patch.y);
  if (patch.width != null) data.width = Math.round(patch.width);
  if (patch.height != null) data.height = Math.round(patch.height);
  if (patch.z != null) data.z = Math.round(patch.z);
  if (patch.colour != null) data.colour = clampColour(patch.colour);
  if (patch.text != null) data.text = patch.text.slice(0, 4000);
  if (patch.collapsed != null) data.collapsed = patch.collapsed;
  return data;
}
