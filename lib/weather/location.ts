// lib/weather/location.ts — resolve the Hub weather location (a postcode) for the
// signed-in USER. Weather is a personal convenience, so the location is stored per
// user on User.agentPreferences.weatherPostcode (set inline on the Hub weather card,
// see app/actions/user-weather.ts). No universal default; a transaction address, IP
// geolocation and browser location are never used. Unset → the card prompts to add
// one. (The never-shipped Agency.weatherPostcode column is deprecated — see schema.)

import { prisma } from "@/lib/prisma";
import { isLikelyPostcode, normalisePostcode } from "@/lib/weather/postcode";

export { isLikelyPostcode, normalisePostcode };

/** The configured weather postcode for a user, or null. Scoped to the userId the
 *  caller is authorised for (the session's own id). */
export async function resolveWeatherPostcode(userId: string | null | undefined): Promise<string | null> {
  if (!userId) return null;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { agentPreferences: true } });
  const prefs = user?.agentPreferences;
  const raw = prefs && typeof prefs === "object" ? (prefs as Record<string, unknown>).weatherPostcode : null;
  const pc = typeof raw === "string" ? raw : null;
  return isLikelyPostcode(pc) ? normalisePostcode(pc) : null;
}
