// fixtures.ts — realistic UK weather fixtures for the lab. NEVER hits the provider.
// Two shapes:
//   • WeatherData (canonical, 3-day) feeds the compact card + the legacy comparison.
//   • LabForecast (7-day + 24h hourly) feeds the expanded premium charts. The live
//     WeatherAPI free plan is 3-day only, so the 7-day series is lab fixture data
//     and is clearly labelled as an outlook when adopted.

import type { Condition } from "./types";
import type { WeatherData, WeatherKind } from "@/lib/weather/types";

export type HourPoint = { hour: number; tempC: number; precipPct: number; windMph: number };
export type DayPoint = { label: string; kind: WeatherKind; maxC: number; minC: number; rainChance: number; windMph: number };

type CurrentFull = {
  tempC: number; feelsC: number; kind: WeatherKind; conditionText: string;
  highC: number; lowC: number; rainChance: number; windMph: number;
  humidity: number; uvIndex: number; sunrise: string; sunset: string;
};
// Seed entries may omit the four "sun" fields; labForecast() fills them from
// DEFAULT_SUN, so the resolved LabForecast always has the full current shape.
type CurrentSeed = Omit<CurrentFull, "humidity" | "uvIndex" | "sunrise" | "sunset"> &
  Partial<Pick<CurrentFull, "humidity" | "uvIndex" | "sunrise" | "sunset">>;

export type LabForecast = {
  location: string;
  current: CurrentFull;
  hourly: HourPoint[]; // next 24h
  daily: DayPoint[]; // 7 days incl. today
};
type LabSeed = { location: string; current: CurrentSeed; hourly: HourPoint[]; daily: DayPoint[] };

const DOW = ["Today", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function hours(base: number, swing: number, precip: number, wind: number): HourPoint[] {
  return Array.from({ length: 24 }, (_, h) => {
    // diurnal curve: coolest ~05:00, warmest ~15:00
    const t = Math.sin(((h - 9) / 24) * Math.PI * 2);
    return {
      hour: h,
      tempC: Math.round((base + t * swing) * 10) / 10,
      precipPct: Math.max(0, Math.min(100, Math.round(precip + Math.sin(h * 0.7) * 14))),
      windMph: Math.max(1, Math.round(wind + Math.sin(h * 0.4 + 1) * 5)),
    };
  });
}

function days(seed: DayPoint[]): DayPoint[] {
  return seed.map((d, i) => ({ ...d, label: DOW[i] ?? d.label }));
}

// Each condition gets a believable UK location + week. Values are deliberately
// distinct so switching conditions in the lab reads clearly on the charts.
const LAB: Record<Condition, LabSeed> = {
  clear: {
    location: "Bath",
    current: { tempC: 13, feelsC: 12, kind: "clear", conditionText: "Sunny", highC: 14, lowC: 6, rainChance: 8, windMph: 9, humidity: 54, uvIndex: 2, sunrise: "07:58", sunset: "16:04" },
    hourly: hours(11, 3, 6, 9),
    daily: days([
      { label: "Today", kind: "clear", maxC: 14, minC: 6, rainChance: 8, windMph: 9 },
      { label: "Tue", kind: "partly", maxC: 12, minC: 5, rainChance: 20, windMph: 11 },
      { label: "Wed", kind: "clear", maxC: 13, minC: 4, rainChance: 10, windMph: 8 },
      { label: "Thu", kind: "cloudy", maxC: 11, minC: 6, rainChance: 35, windMph: 13 },
      { label: "Fri", kind: "rain", maxC: 10, minC: 5, rainChance: 70, windMph: 18 },
      { label: "Sat", kind: "partly", maxC: 12, minC: 4, rainChance: 25, windMph: 10 },
      { label: "Sun", kind: "clear", maxC: 13, minC: 3, rainChance: 12, windMph: 7 },
    ]),
  },
  partly: {
    location: "York",
    current: { tempC: 11, feelsC: 9, kind: "partly", conditionText: "Partly cloudy", highC: 12, lowC: 5, rainChance: 22, windMph: 12, humidity: 63, uvIndex: 1, sunrise: "08:08", sunset: "15:48" },
    hourly: hours(10, 2.5, 24, 12),
    daily: days([
      { label: "Today", kind: "partly", maxC: 12, minC: 5, rainChance: 22, windMph: 12 },
      { label: "Tue", kind: "cloudy", maxC: 11, minC: 6, rainChance: 40, windMph: 14 },
      { label: "Wed", kind: "rain", maxC: 10, minC: 5, rainChance: 68, windMph: 17 },
      { label: "Thu", kind: "partly", maxC: 11, minC: 4, rainChance: 28, windMph: 11 },
      { label: "Fri", kind: "clear", maxC: 12, minC: 3, rainChance: 14, windMph: 9 },
      { label: "Sat", kind: "cloudy", maxC: 10, minC: 5, rainChance: 45, windMph: 13 },
      { label: "Sun", kind: "partly", maxC: 11, minC: 4, rainChance: 26, windMph: 10 },
    ]),
  },
  cloudy: {
    location: "Leeds",
    current: { tempC: 9, feelsC: 7, kind: "cloudy", conditionText: "Overcast", highC: 10, lowC: 6, rainChance: 38, windMph: 14 },
    // placeholder optional fields set below
    hourly: hours(9, 1.8, 38, 14),
    daily: days([
      { label: "Today", kind: "cloudy", maxC: 10, minC: 6, rainChance: 38, windMph: 14 },
      { label: "Tue", kind: "rain", maxC: 9, minC: 5, rainChance: 72, windMph: 18 },
      { label: "Wed", kind: "cloudy", maxC: 8, minC: 4, rainChance: 50, windMph: 15 },
      { label: "Thu", kind: "rain", maxC: 9, minC: 5, rainChance: 65, windMph: 20 },
      { label: "Fri", kind: "partly", maxC: 10, minC: 4, rainChance: 30, windMph: 12 },
      { label: "Sat", kind: "cloudy", maxC: 9, minC: 5, rainChance: 48, windMph: 14 },
      { label: "Sun", kind: "cloudy", maxC: 8, minC: 4, rainChance: 42, windMph: 13 },
    ]),
  },
  fog: {
    location: "Bristol",
    current: { tempC: 7, feelsC: 5, kind: "fog", conditionText: "Freezing fog", highC: 8, lowC: 2, rainChance: 12, windMph: 4 },
    hourly: hours(6, 1.5, 12, 4),
    daily: days([
      { label: "Today", kind: "fog", maxC: 8, minC: 2, rainChance: 12, windMph: 4 },
      { label: "Tue", kind: "fog", maxC: 7, minC: 1, rainChance: 10, windMph: 5 },
      { label: "Wed", kind: "cloudy", maxC: 9, minC: 3, rainChance: 35, windMph: 9 },
      { label: "Thu", kind: "partly", maxC: 10, minC: 4, rainChance: 24, windMph: 10 },
      { label: "Fri", kind: "clear", maxC: 9, minC: 2, rainChance: 14, windMph: 7 },
      { label: "Sat", kind: "fog", maxC: 8, minC: 1, rainChance: 10, windMph: 4 },
      { label: "Sun", kind: "cloudy", maxC: 9, minC: 3, rainChance: 30, windMph: 8 },
    ]),
  },
  rain: {
    location: "Manchester",
    current: { tempC: 8, feelsC: 5, kind: "rain", conditionText: "Moderate rain", highC: 9, lowC: 5, rainChance: 88, windMph: 24 },
    hourly: hours(8, 1.6, 82, 24),
    daily: days([
      { label: "Today", kind: "rain", maxC: 9, minC: 5, rainChance: 88, windMph: 24 },
      { label: "Tue", kind: "thunder", maxC: 8, minC: 4, rainChance: 90, windMph: 28 },
      { label: "Wed", kind: "rain", maxC: 8, minC: 4, rainChance: 75, windMph: 22 },
      { label: "Thu", kind: "cloudy", maxC: 9, minC: 5, rainChance: 55, windMph: 16 },
      { label: "Fri", kind: "rain", maxC: 8, minC: 4, rainChance: 70, windMph: 20 },
      { label: "Sat", kind: "partly", maxC: 10, minC: 4, rainChance: 32, windMph: 13 },
      { label: "Sun", kind: "cloudy", maxC: 9, minC: 5, rainChance: 46, windMph: 15 },
    ]),
  },
  snow: {
    location: "Aviemore",
    current: { tempC: -1, feelsC: -6, kind: "snow", conditionText: "Light snow", highC: 0, lowC: -4, rainChance: 72, windMph: 16 },
    hourly: hours(-2, 1.4, 70, 16),
    daily: days([
      { label: "Today", kind: "snow", maxC: 0, minC: -4, rainChance: 72, windMph: 16 },
      { label: "Tue", kind: "snow", maxC: -1, minC: -6, rainChance: 80, windMph: 18 },
      { label: "Wed", kind: "cloudy", maxC: 1, minC: -3, rainChance: 45, windMph: 12 },
      { label: "Thu", kind: "snow", maxC: 0, minC: -5, rainChance: 68, windMph: 15 },
      { label: "Fri", kind: "partly", maxC: 2, minC: -4, rainChance: 30, windMph: 10 },
      { label: "Sat", kind: "clear", maxC: 3, minC: -5, rainChance: 18, windMph: 8 },
      { label: "Sun", kind: "snow", maxC: 1, minC: -3, rainChance: 60, windMph: 13 },
    ]),
  },
  thunder: {
    location: "Birmingham",
    current: { tempC: 15, feelsC: 15, kind: "thunder", conditionText: "Thundery showers", highC: 17, lowC: 11, rainChance: 92, windMph: 21 },
    hourly: hours(15, 2.2, 86, 21),
    daily: days([
      { label: "Today", kind: "thunder", maxC: 17, minC: 11, rainChance: 92, windMph: 21 },
      { label: "Tue", kind: "rain", maxC: 15, minC: 10, rainChance: 78, windMph: 19 },
      { label: "Wed", kind: "thunder", maxC: 16, minC: 11, rainChance: 85, windMph: 23 },
      { label: "Thu", kind: "cloudy", maxC: 15, minC: 10, rainChance: 50, windMph: 15 },
      { label: "Fri", kind: "partly", maxC: 16, minC: 9, rainChance: 34, windMph: 12 },
      { label: "Sat", kind: "rain", maxC: 15, minC: 10, rainChance: 66, windMph: 18 },
      { label: "Sun", kind: "partly", maxC: 17, minC: 9, rainChance: 30, windMph: 11 },
    ]),
  },
};

// Default sun times used when a fixture omits them (keeps the overlay honest).
const DEFAULT_SUN = { humidity: 60, uvIndex: 1, sunrise: "08:02", sunset: "15:56" };

export function labForecast(condition: Condition): LabForecast {
  const f = LAB[condition];
  return { ...f, current: { ...DEFAULT_SUN, ...f.current } };
}

// Map a LabForecast into the canonical 3-day WeatherData the compact card + legacy
// comparison consume. isDay is supplied by the caller (derived from time-of-day).
export function toWeatherData(condition: Condition, isDay: boolean): WeatherData {
  const f = labForecast(condition);
  const c = f.current;
  return {
    locationLabel: f.location,
    current: { tempC: c.tempC, kind: c.kind, isDay, conditionText: c.conditionText, highC: c.highC, lowC: c.lowC, rainChance: c.rainChance, windMph: c.windMph },
    forecast: f.daily.slice(0, 3).map((d, i) => ({
      dateISO: `2026-12-${String(8 + i).padStart(2, "0")}`,
      label: d.label,
      kind: d.kind,
      conditionText: d.kind === "clear" ? "Sunny" : d.kind === "partly" ? "Partly cloudy" : d.kind === "cloudy" ? "Overcast" : d.kind === "fog" ? "Fog" : d.kind === "rain" ? "Rain" : d.kind === "snow" ? "Snow" : "Thunder",
      maxC: d.maxC,
      minC: d.minC,
    })),
    asOfISO: "2026-12-08T09:00:00Z",
  };
}
