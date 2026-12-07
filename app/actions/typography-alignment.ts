"use server";

// Design Alignment — Typography decisions. Persisted per-account in
// agentPreferences.designAlignment.typography, guarded by the SAME server-enforced
// gate as the experimental appearance (raw authenticated identity, immutable id,
// default-deny, impersonation-safe). A decision records a section's status, the
// tuned token VALUES (so the exact approved numbers survive), a note, and the
// manifest version it was made against. Approving one section never implies
// another; changing a value creates a fresh proposal (the workspace re-versions).
//
// This persists DESIGN DECISIONS only. It does NOT change the live application's
// typography — that is a separate, later implementation step.

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveAuthorizedUserId } from "@/lib/agent/experimental-appearance";

export type TypographyStatus = "proposed" | "refine" | "approved";
const VALID: TypographyStatus[] = ["proposed", "refine", "approved"];

async function authorisedRealId(): Promise<string | null> {
  const raw = await getServerSession(authOptions);
  const realId = raw?.user?.id;
  const authorizedId = await resolveAuthorizedUserId();
  return realId && authorizedId && realId === authorizedId ? realId : null;
}

/** Sanitise tuned values to primitive strings/numbers only (CSS var → value). */
function cleanValues(v: unknown): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (v && typeof v === "object") {
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (typeof k !== "string" || !k) continue;
      if (typeof val === "string") out[k] = val.slice(0, 64);
      else if (typeof val === "number" && Number.isFinite(val)) out[k] = val;
    }
  }
  return out;
}

export async function setTypographyDecisionAction(input: {
  sectionId: string;
  status: TypographyStatus;
  values?: Record<string, string | number>;
  note?: string;
  version: string;
}) {
  const realId = await authorisedRealId();
  if (!realId) return { ok: false as const, error: "Not authorised" };
  if (typeof input.sectionId !== "string" || !input.sectionId) return { ok: false as const, error: "Invalid section" };
  if (!VALID.includes(input.status)) return { ok: false as const, error: "Invalid status" };

  const user = await prisma.user.findUnique({ where: { id: realId }, select: { agentPreferences: true } });
  const root =
    user?.agentPreferences && typeof user.agentPreferences === "object"
      ? (user.agentPreferences as Record<string, unknown>)
      : {};
  const align = root.designAlignment && typeof root.designAlignment === "object" ? { ...(root.designAlignment as Record<string, unknown>) } : {};
  const typo = align.typography && typeof align.typography === "object" ? { ...(align.typography as Record<string, unknown>) } : {};

  typo[input.sectionId] = {
    status: input.status,
    values: cleanValues(input.values),
    note: typeof input.note === "string" ? input.note.slice(0, 2000) : "",
    version: typeof input.version === "string" ? input.version : "",
    at: new Date().toISOString(),
  };
  align.typography = typo;

  await prisma.user.update({
    where: { id: realId },
    data: { agentPreferences: { ...root, designAlignment: align } as Prisma.InputJsonValue },
  });
  revalidatePath("/dev/components/align/typography");
  return { ok: true as const, sectionId: input.sectionId, status: input.status };
}

export async function clearTypographyDecisionAction(sectionId: string) {
  const realId = await authorisedRealId();
  if (!realId) return { ok: false as const, error: "Not authorised" };

  const user = await prisma.user.findUnique({ where: { id: realId }, select: { agentPreferences: true } });
  const root =
    user?.agentPreferences && typeof user.agentPreferences === "object"
      ? (user.agentPreferences as Record<string, unknown>)
      : {};
  const align = root.designAlignment && typeof root.designAlignment === "object" ? { ...(root.designAlignment as Record<string, unknown>) } : {};
  const typo = align.typography && typeof align.typography === "object" ? { ...(align.typography as Record<string, unknown>) } : {};
  delete typo[sectionId];
  align.typography = typo;

  await prisma.user.update({
    where: { id: realId },
    data: { agentPreferences: { ...root, designAlignment: align } as Prisma.InputJsonValue },
  });
  revalidatePath("/dev/components/align/typography");
  return { ok: true as const, sectionId };
}
