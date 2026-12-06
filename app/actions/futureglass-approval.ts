"use server";

// Future Glass design-system approvals. Persisted per-account in
// agentPreferences.futureglassApprovals (no new DB complexity), guarded by the
// SAME server-enforced gate as the experimental appearance
// (lib/agent/experimental-appearance.ts): only the single authorised account can
// record a decision, on the RAW authenticated identity, default-deny. An approval
// attaches to a specific item + manifest version; a later version bump invalidates
// it (the workspace shows "re-review needed").

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveAuthorizedUserId } from "@/lib/agent/experimental-appearance";
import { FG_APPROVAL_PREF_KEY, type FgApprovalStatus } from "@/app/dev/futureglass/approve/manifest";

const VALID: FgApprovalStatus[] = ["approved", "refine", "deferred", "reopened"];

async function authorisedRealId(): Promise<string | null> {
  const raw = await getServerSession(authOptions);
  const realId = raw?.user?.id;
  const authorizedId = await resolveAuthorizedUserId();
  return realId && authorizedId && realId === authorizedId ? realId : null;
}

function readApprovals(prefs: unknown): Record<string, unknown> {
  const root = prefs && typeof prefs === "object" ? (prefs as Record<string, unknown>) : {};
  const a = root[FG_APPROVAL_PREF_KEY];
  return a && typeof a === "object" ? { ...(a as Record<string, unknown>) } : {};
}

export async function setFutureglassApprovalAction(input: {
  itemId: string;
  status: FgApprovalStatus;
  version: string;
  note?: string;
}) {
  const realId = await authorisedRealId();
  if (!realId) return { ok: false as const, error: "Not authorised" };
  if (typeof input.itemId !== "string" || !input.itemId) return { ok: false as const, error: "Invalid item" };
  if (!VALID.includes(input.status)) return { ok: false as const, error: "Invalid status" };
  const version = typeof input.version === "string" ? input.version : "";
  const note = typeof input.note === "string" ? input.note.slice(0, 2000) : undefined;

  const user = await prisma.user.findUnique({ where: { id: realId }, select: { agentPreferences: true } });
  const root =
    user?.agentPreferences && typeof user.agentPreferences === "object"
      ? (user.agentPreferences as Record<string, unknown>)
      : {};
  const approvals = readApprovals(user?.agentPreferences);
  approvals[input.itemId] = { status: input.status, version, note, at: new Date().toISOString() };

  await prisma.user.update({
    where: { id: realId },
    data: { agentPreferences: { ...root, [FG_APPROVAL_PREF_KEY]: approvals } as Prisma.InputJsonValue },
  });
  revalidatePath("/dev/futureglass/approve");
  return { ok: true as const, itemId: input.itemId, status: input.status };
}

/** Reopen = remove the decision (back to pending). */
export async function clearFutureglassApprovalAction(itemId: string) {
  const realId = await authorisedRealId();
  if (!realId) return { ok: false as const, error: "Not authorised" };

  const user = await prisma.user.findUnique({ where: { id: realId }, select: { agentPreferences: true } });
  const root =
    user?.agentPreferences && typeof user.agentPreferences === "object"
      ? (user.agentPreferences as Record<string, unknown>)
      : {};
  const approvals = readApprovals(user?.agentPreferences);
  delete approvals[itemId];

  await prisma.user.update({
    where: { id: realId },
    data: { agentPreferences: { ...root, [FG_APPROVAL_PREF_KEY]: approvals } as Prisma.InputJsonValue },
  });
  revalidatePath("/dev/futureglass/approve");
  return { ok: true as const, itemId };
}
