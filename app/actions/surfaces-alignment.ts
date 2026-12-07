"use server";

// Design Alignment — Surfaces decisions. Persisted per-account in
// agentPreferences.designAlignment.surfaces, guarded by the SAME server-enforced gate
// (raw authenticated identity, immutable id, default-deny). Records a section's
// status, tuned values, a note, and the manifest version. Persists DECISIONS only;
// changes no production surface.

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveAuthorizedUserId } from "@/lib/agent/experimental-appearance";

export type SurfaceStatus = "proposed" | "refine" | "approved";
const VALID: SurfaceStatus[] = ["proposed", "refine", "approved"];

async function authorisedRealId(): Promise<string | null> {
  const raw = await getServerSession(authOptions);
  const realId = raw?.user?.id;
  const authorizedId = await resolveAuthorizedUserId();
  return realId && authorizedId && realId === authorizedId ? realId : null;
}

function cleanValues(v: unknown): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (v && typeof v === "object") {
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (typeof k !== "string" || !k) continue;
      if (typeof val === "string") out[k] = val.slice(0, 200);
      else if (typeof val === "number" && Number.isFinite(val)) out[k] = val;
    }
  }
  return out;
}

export async function setSurfaceDecisionAction(input: { sectionId: string; status: SurfaceStatus; values?: Record<string, string | number>; note?: string; version: string }) {
  const realId = await authorisedRealId();
  if (!realId) return { ok: false as const, error: "Not authorised" };
  if (typeof input.sectionId !== "string" || !input.sectionId) return { ok: false as const, error: "Invalid section" };
  if (!VALID.includes(input.status)) return { ok: false as const, error: "Invalid status" };

  const user = await prisma.user.findUnique({ where: { id: realId }, select: { agentPreferences: true } });
  const root = user?.agentPreferences && typeof user.agentPreferences === "object" ? (user.agentPreferences as Record<string, unknown>) : {};
  const align = root.designAlignment && typeof root.designAlignment === "object" ? { ...(root.designAlignment as Record<string, unknown>) } : {};
  const surfaces = align.surfaces && typeof align.surfaces === "object" ? { ...(align.surfaces as Record<string, unknown>) } : {};

  surfaces[input.sectionId] = {
    status: input.status,
    values: cleanValues(input.values),
    note: typeof input.note === "string" ? input.note.slice(0, 2000) : "",
    version: typeof input.version === "string" ? input.version : "",
    at: new Date().toISOString(),
  };
  align.surfaces = surfaces;

  await prisma.user.update({ where: { id: realId }, data: { agentPreferences: { ...root, designAlignment: align } as Prisma.InputJsonValue } });
  revalidatePath("/dev/components/align/surfaces");
  return { ok: true as const, sectionId: input.sectionId, status: input.status };
}

export async function clearSurfaceDecisionAction(sectionId: string) {
  const realId = await authorisedRealId();
  if (!realId) return { ok: false as const, error: "Not authorised" };
  const user = await prisma.user.findUnique({ where: { id: realId }, select: { agentPreferences: true } });
  const root = user?.agentPreferences && typeof user.agentPreferences === "object" ? (user.agentPreferences as Record<string, unknown>) : {};
  const align = root.designAlignment && typeof root.designAlignment === "object" ? { ...(root.designAlignment as Record<string, unknown>) } : {};
  const surfaces = align.surfaces && typeof align.surfaces === "object" ? { ...(align.surfaces as Record<string, unknown>) } : {};
  delete surfaces[sectionId];
  align.surfaces = surfaces;
  await prisma.user.update({ where: { id: realId }, data: { agentPreferences: { ...root, designAlignment: align } as Prisma.InputJsonValue } });
  revalidatePath("/dev/components/align/surfaces");
  return { ok: true as const, sectionId };
}
