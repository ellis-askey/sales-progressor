// weather-fixtures.ts — isolated weather data for the dev state inspector. Never
// hits the provider; drives every view state the real column must handle. Fixed
// timestamps keep renders deterministic.

import type { WeatherData, WeatherViewState } from "@/lib/weather/types";

const CLEAR: WeatherData = {
  locationLabel: "Bath",
  current: { tempC: 12, kind: "clear", isDay: true, conditionText: "Sunny", highC: 13, lowC: 6, rainChance: 10, windMph: 9 },
  forecast: [
    { dateISO: "2026-12-07", label: "Today", kind: "clear", conditionText: "Sunny", maxC: 13, minC: 6 },
    { dateISO: "2026-12-08", label: "Mon", kind: "partly", conditionText: "Partly cloudy", maxC: 11, minC: 5 },
    { dateISO: "2026-12-09", label: "Tue", kind: "rain", conditionText: "Light rain", maxC: 9, minC: 4 },
  ],
  asOfISO: "2026-12-07T09:00:00Z",
};

const WET: WeatherData = {
  locationLabel: "Manchester",
  current: { tempC: 8, kind: "rain", isDay: true, conditionText: "Moderate rain", highC: 9, lowC: 5, rainChance: 85, windMph: 24 },
  forecast: [
    { dateISO: "2026-12-07", label: "Today", kind: "rain", conditionText: "Moderate rain", maxC: 9, minC: 5 },
    { dateISO: "2026-12-08", label: "Mon", kind: "thunder", conditionText: "Thundery showers", maxC: 8, minC: 4 },
    { dateISO: "2026-12-09", label: "Tue", kind: "cloudy", conditionText: "Overcast", maxC: 7, minC: 3 },
  ],
  asOfISO: "2026-12-07T09:00:00Z",
};

export const WEATHER_STATES: { id: string; label: string; state: WeatherViewState }[] = [
  { id: "clear", label: "Clear", state: { status: "ok", data: CLEAR } },
  { id: "wet", label: "Wet", state: { status: "ok", data: WET } },
  { id: "stale", label: "Stale", state: { status: "stale", data: CLEAR, since: "2 hours ago" } },
  { id: "loading", label: "Loading", state: { status: "loading" } },
  { id: "error", label: "Provider error", state: { status: "error" } },
  { id: "no-location", label: "No location", state: { status: "no-location" } },
  { id: "not-configured", label: "Not configured", state: { status: "not-configured" } },
];

export const WEATHER_BY_ID = Object.fromEntries(WEATHER_STATES.map((w) => [w.id, w.state])) as Record<string, WeatherViewState>;
