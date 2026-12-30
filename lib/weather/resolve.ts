// lib/weather/resolve.ts — build the Hub weather view-state, server-side, for an
// agency. Weather availability must NEVER block the Hub, so this never throws: any
// failure resolves to a graceful view-state. Caching/dedup/refresh live in the
// adapter's fetch cache (shared by normalised location).

import type { WeatherViewState } from "@/lib/weather/types";
import { resolveWeatherPostcode } from "@/lib/weather/location";
import { getWeather } from "@/lib/weather/weatherapi";

export async function getHubWeatherState(userId: string | null | undefined): Promise<WeatherViewState> {
  try {
    if (!process.env.WEATHERAPI_KEY) return { status: "not-configured" };
    const postcode = await resolveWeatherPostcode(userId);
    return getWeatherForLocation(postcode);
  } catch {
    return { status: "error" };
  }
}

// Both the Hub and an authorised personal settings read must distinguish
// unavailable forecasts from an absent or unrecognised location.
export async function getWeatherForLocation(postcode: string | null): Promise<WeatherViewState> {
  try {
    if (!process.env.WEATHERAPI_KEY) return { status: "not-configured" };
    if (!postcode) return { status: "no-location" };
    const r = await getWeather(postcode);
    if (r.ok) return { status: "ok", data: r.data };
    if (r.reason === "not-configured") return { status: "not-configured" };
    if (r.reason === "no-location") return { status: "no-location" };
    return { status: "error" }; // rate-limited / transient
  } catch {
    return { status: "error" };
  }
}
