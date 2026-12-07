"use server";

// Design Alignment — Iconography decision. One overall approval for the proposed
// standard, persisted per-account in agentPreferences.designAlignment.iconography,
// guarded by the same server-enforced gate. Persists a decision only; changes no
// production icon usage.

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveAuthorizedUserId } from "@/lib/agent/experimental-appearance";

export type IconStatus = "proposed" | "refine" | "approved";
const VALID: IconStatus[] = ["proposed", "refine", "approved"];

async function authorisedRealId(): Promise<string | null> {
  const raw = await getServerSession(authOptions);
  const realId = raw?.user?.id;
  const authorizedId = await resolveAuthorizedUserId();
  return realId && authorizedId && realId === authorizedId ? realId : null;
}

export async function setIconographyDecisionAction(input: { status: IconStatus; note?: string; version: string }) {
  const realId = await authorisedRealId();
  if (!realId) return { ok: false as const, error: "Not authorised" };
  if (!VALID.includes(input.status)) return { ok: false as const, error: "Invalid status" };

  const user = await prisma.user.findUnique({ where: { id: realId }, select: { agentPreferences: true } });
  const root = user?.agentPreferences && typeof user.agentPreferences === "object" ? (user.agentPreferences as Record<string, unknown>) : {};
  const align = root.designAlignment && typeof root.designAlignment === "object" ? { ...(root.designAlignment as Record<string, unknown>) } : {};
  align.iconography = { status: input.status, note: typeof input.note === "string" ? input.note.slice(0, 2000) : "", version: typeof input.version === "string" ? input.version : "", at: new Date().toISOString() };

  await prisma.user.update({ where: { id: realId }, data: { agentPreferences: { ...root, designAlignment: align } as Prisma.InputJsonValue } });
  revalidatePath("/dev/components/align/iconography");
  return { ok: true as const, status: input.status };
}
