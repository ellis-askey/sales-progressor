// lib/weather/weatherapi.ts — the WeatherAPI.com provider adapter (server-only).
//
// • Server-side credential: WEATHERAPI_KEY (never exposed to the client).
// • Shared caching by normalised location + request dedup + refresh: Next's fetch
//   cache keyed on the request URL (postcode normalised into `q`), revalidated every
//   30 min — comfortably within the free plan's limits and avoiding per-render calls.
// • No background polling: the Hub server-renders and reads the cache.
// • Graceful handling of a missing key, an unresolvable location, and rate limits.
// • Free plan = a 3-day forecast INCLUDING today, so we return exactly those days.
//
// The key's absence returns { ok:false, reason:"not-configured" } — it never throws
// and never blocks the Hub; the UI shows a graceful state and runs on fixtures in
// the dev inspector.

import { conditionKind, type WeatherData, type ForecastDay } from "@/lib/weather/types";
import { normalisePostcode } from "@/lib/weather/location";

const REVALIDATE_SECONDS = 1800; // 30 minutes — shared cache + refresh window

export type WeatherFetchResult =
  | { ok: true; data: WeatherData }
  | { ok: false; reason: "not-configured" | "no-location" | "rate-limited" | "error" };

type WApiCondition = { text: string; code: number };
type WApiDay = { maxtemp_c: number; mintemp_c: number; daily_chance_of_rain: number; condition: WApiCondition };
type WApiForecastDay = { date: string; day: WApiDay };
type WApiResponse = {
  location: { name: string };
  current: { temp_c: number; is_day: number; wind_mph: number; condition: WApiCondition };
  forecast: { forecastday: WApiForecastDay[] };
};

function dayLabel(dateISO: string, index: number): string {
  if (index === 0) return "Today";
  // noon avoids any timezone date-shift when deriving the weekday
  const d = new Date(`${dateISO}T12:00:00`);
  return new Intl.DateTimeFormat("en-GB", { weekday: "short" }).format(d);
}

function mapForecast(days: WApiForecastDay[]): ForecastDay[] {
  return days.slice(0, 3).map((fd, i) => ({
    dateISO: fd.date,
    label: dayLabel(fd.date, i),
    kind: conditionKind(fd.day.condition.code),
    conditionText: fd.day.condition.text,
    maxC: fd.day.maxtemp_c,
    minC: fd.day.mintemp_c,
  }));
}

/** Fetch current + 3-day forecast for a postcode. Pure result, never throws. */
export async function getWeather(postcode: string): Promise<WeatherFetchResult> {
  const key = process.env.WEATHERAPI_KEY;
  if (!key) return { ok: false, reason: "not-configured" };

  const q = encodeURIComponent(normalisePostcode(postcode));
  const url = `https://api.weatherapi.com/v1/forecast.json?key=${key}&q=${q}&days=3&aqi=no&alerts=no`;

  let res: Response;
  try {
    res = await fetch(url, { next: { revalidate: REVALIDATE_SECONDS, tags: ["weather"] } });
  } catch {
    return { ok: false, reason: "error" };
  }

  if (res.status === 400) return { ok: false, reason: "no-location" }; // unresolvable postcode
  if (res.status === 429) return { ok: false, reason: "rate-limited" };
  if (!res.ok) return { ok: false, reason: "error" };

  let j: WApiResponse;
  try { j = (await res.json()) as WApiResponse; } catch { return { ok: false, reason: "error" }; }
  const today = j.forecast?.forecastday?.[0]?.day;
  if (!j.current || !today) return { ok: false, reason: "error" };

  const data: WeatherData = {
    locationLabel: j.location?.name ?? "Your area",
    current: {
      tempC: j.current.temp_c,
      kind: conditionKind(j.current.condition.code),
      isDay: j.current.is_day === 1,
      conditionText: j.current.condition.text,
      highC: today.maxtemp_c,
      lowC: today.mintemp_c,
      rainChance: today.daily_chance_of_rain,
      windMph: j.current.wind_mph,
    },
    forecast: mapForecast(j.forecast.forecastday),
    asOfISO: new Date().toISOString(),
  };
  return { ok: true, data };
}
