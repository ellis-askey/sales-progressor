// lib/weather/types.ts — the canonical, pure weather types + condition mapping.
// Shared by the server adapter (lib/weather/weatherapi.ts) and the presentation
// components (re-exported from app/dev/components/align/hub/weather-types.ts), so
// there is one source for the shapes and the WeatherAPI code → kind mapping.
// WeatherAPI.com free plan = a 3-day forecast INCLUDING today; the outlook reflects
// that horizon exactly and never fabricates a 4th day.

export type WeatherKind = "clear" | "partly" | "cloudy" | "fog" | "rain" | "snow" | "thunder";

export type CurrentWeather = {
  tempC: number;
  kind: WeatherKind;
  isDay: boolean;
  conditionText: string;
  highC: number;
  lowC: number;
  rainChance: number; // 0–100
  windMph: number;
};

export type ForecastDay = {
  dateISO: string;
  label: string; // "Today" | "Tue" | "Wed"
  kind: WeatherKind;
  conditionText: string;
  maxC: number;
  minC: number;
};

export type WeatherData = {
  locationLabel: string;
  current: CurrentWeather;
  forecast: ForecastDay[]; // up to 3, first is Today
  asOfISO: string;
};

export type WeatherViewState =
  | { status: "ok"; data: WeatherData }
  | { status: "stale"; data: WeatherData; since: string }
  | { status: "loading" }
  | { status: "error" }
  | { status: "no-location" }
  | { status: "not-configured" };

// WeatherAPI free-plan terms require attribution by name or logo. Kept as a discreet,
// legible provider credit (not a prominent footer line, not hidden).
export const WEATHER_ATTRIBUTION = { label: "WeatherAPI.com", href: "https://www.weatherapi.com/" };

// WeatherAPI.com condition code → our kind. Unknown codes fall back to cloudy.
export function conditionKind(code: number): WeatherKind {
  if (code === 1000) return "clear";
  if (code === 1003) return "partly";
  if (code === 1006 || code === 1009) return "cloudy";
  if ([1030, 1135, 1147].includes(code)) return "fog";
  if ([1087, 1273, 1276, 1279, 1282].includes(code)) return "thunder";
  if ([1066, 1069, 1072, 1114, 1117, 1210, 1213, 1216, 1219, 1222, 1225, 1237, 1255, 1258, 1261, 1264].includes(code)) return "snow";
  if (code >= 1063 && code <= 1252) return "rain";
  return "cloudy";
}
