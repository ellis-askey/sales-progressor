"use server";

// setUserWeatherPostcode — the signed-in user's PERSONAL Hub weather location.
// Weather is a personal convenience, so this is user-level (any authenticated user,
// agency staff or independent progressor — no director/admin gate). Stored on the
// existing User.agentPreferences JSON (no new DB field, no migration). Writes ONLY
// the caller's own record. Revalidates the Hub so the weather card refreshes.

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { isLikelyPostcode, normalisePostcode } from "@/lib/weather/postcode";

type Result = { ok: true; value: string | null } | { ok: false; error: string };

export async function setUserWeatherPostcode(input: string | null): Promise<Result> {
  const session = await requireSession();

  let value: string | null = null;
  if (input != null && input.trim() !== "") {
    if (!isLikelyPostcode(input)) return { ok: false, error: "Enter a valid UK postcode." };
    value = normalisePostcode(input);
  }

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { agentPreferences: true } });
  const existing = user?.agentPreferences && typeof user.agentPreferences === "object" ? (user.agentPreferences as Record<string, unknown>) : {};
  await prisma.user.update({ where: { id: session.user.id }, data: { agentPreferences: { ...existing, weatherPostcode: value } } });

  revalidatePath("/agent/hub");
  return { ok: true, value };
}
