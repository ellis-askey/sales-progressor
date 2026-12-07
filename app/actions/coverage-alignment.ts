"use server";

// Design Alignment — Application coverage. Per-entry review status persisted in
// agentPreferences.designAlignment.coverage[pageId][entryId], guarded by the same
// server-enforced gate. Records progress only; changes no production page.

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveAuthorizedUserId } from "@/lib/agent/experimental-appearance";

export type EntryStatus = "not_reviewed" | "refine" | "approved" | "reuse" | "excepted";
const VALID: EntryStatus[] = ["not_reviewed", "refine", "approved", "reuse", "excepted"];

async function authorisedRealId(): Promise<string | null> {
  const raw = await getServerSession(authOptions);
  const realId = raw?.user?.id;
  const authorizedId = await resolveAuthorizedUserId();
  return realId && authorizedId && realId === authorizedId ? realId : null;
}

export async function setCoverageEntryAction(input: { pageId: string; entryId: string; status: EntryStatus; note?: string }) {
  const realId = await authorisedRealId();
  if (!realId) return { ok: false as const, error: "Not authorised" };
  if (!input.pageId || !input.entryId) return { ok: false as const, error: "Invalid entry" };
  if (!VALID.includes(input.status)) return { ok: false as const, error: "Invalid status" };

  const user = await prisma.user.findUnique({ where: { id: realId }, select: { agentPreferences: true } });
  const root = user?.agentPreferences && typeof user.agentPreferences === "object" ? (user.agentPreferences as Record<string, unknown>) : {};
  const align = root.designAlignment && typeof root.designAlignment === "object" ? { ...(root.designAlignment as Record<string, unknown>) } : {};
  const coverage = align.coverage && typeof align.coverage === "object" ? { ...(align.coverage as Record<string, unknown>) } : {};
  const page = coverage[input.pageId] && typeof coverage[input.pageId] === "object" ? { ...(coverage[input.pageId] as Record<string, unknown>) } : {};

  if (input.status === "not_reviewed") delete page[input.entryId];
  else page[input.entryId] = { status: input.status, note: typeof input.note === "string" ? input.note.slice(0, 1000) : "", at: new Date().toISOString() };
  coverage[input.pageId] = page;
  align.coverage = coverage;

  await prisma.user.update({ where: { id: realId }, data: { agentPreferences: { ...root, designAlignment: align } as Prisma.InputJsonValue } });
  revalidatePath("/dev/components/align");
  return { ok: true as const };
}
