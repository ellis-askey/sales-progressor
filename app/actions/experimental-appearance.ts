"use server";

// Toggle the experimental "Future Glass" appearance for the single authorised
// account. Guarded by the SAME raw-identity gate as the read path
// (lib/agent/experimental-appearance.ts): the preference is written only when the
// REAL authenticated user is the authorised account — default-deny for everyone
// else, including admins/superadmins and any impersonating operator. Writes to the
// authorised account's OWN record (by real id), never the view-as target.

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveAuthorizedUserIds, EXPERIMENTAL_APPEARANCE_PREF_KEY } from "@/lib/agent/experimental-appearance";

export async function setExperimentalAppearanceAction(enabled: boolean) {
  // RAW authenticated identity — NOT requireSession() (which would be the
  // view-as target). Default deny. Either appearance-allowlisted account may
  // persist its OWN opt-in (writes only to the real id, never a view-as target).
  const raw = await getServerSession(authOptions);
  const realId = raw?.user?.id;
  const allowlist = await resolveAuthorizedUserIds();
  if (!realId || !allowlist.has(realId)) {
    return { ok: false as const, error: "Not authorised" };
  }

  // Read-merge-write so we never clobber the account's other prefs.
  const user = await prisma.user.findUnique({
    where: { id: realId },
    select: { agentPreferences: true },
  });
  const existing =
    user?.agentPreferences && typeof user.agentPreferences === "object"
      ? (user.agentPreferences as Record<string, unknown>)
      : {};

  await prisma.user.update({
    where: { id: realId },
    data: { agentPreferences: { ...existing, [EXPERIMENTAL_APPEARANCE_PREF_KEY]: enabled === true } },
  });

  // Only the authorised account's own comms render depends on this flag.
  revalidatePath("/agent/comms");
  return { ok: true as const, enabled: enabled === true };
}
