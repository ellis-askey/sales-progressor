// /dev/weather-lab — THROWAWAY lab (Law 22). Types for the premium procedural
// weather environment prototype. Deletion trigger: once the atmospheric renderer
// + card composition are signed off and migrated into the Future Glass Hub, remove
// app/dev/weather-lab/*.
//
// The lab reuses the canonical weather model (WeatherKind, UK units) from
// lib/weather/types so a future migration is a lift-and-shift, not a rewrite.

import type { WeatherKind } from "@/lib/weather/types";

// Conditions mirror the canonical WeatherKind exactly (clear/partly/cloudy/fog/
// rain/snow/thunder) so nothing is lab-only.
export type Condition = WeatherKind;

export type TimeOfDay = "morning" | "midday" | "sunset" | "night";

// Two rendering approaches the lab can compare side by side.
//   "shader"   — the proposed WebGL procedural atmosphere (this prototype).
//   "legacy"   — the shipped CSS "living sky" (WeatherDaySwitcher), for comparison.
export type Approach = "shader" | "legacy";

export type CardSize = "compact" | "standard" | "expanded";

// The continuous, art-directed parameter set the shader consumes. EVERY field is
// numeric so any two Looks can be linearly interpolated — that is what makes the
// cross-condition and time-of-day transitions seamless (we lerp Looks, not swap
// shaders). CPU-side so the look is art-directable without touching GLSL.
export type WeatherLook = {
  // Light disc position in UV space (0..1, origin bottom-left). May sit off-screen
  // or below the horizon (y < 0) at night.
  sunPos: [number, number];
  // Disc + glare strength (0 = no visible disc, e.g. heavy overcast / below horizon).
  sunIntensity: number;
  // 1 = render the disc as the moon (cool, no warm glare bloom); 0 = the sun.
  isMoon: number;
  // Palette (linear-ish sRGB, 0..1).
  sunColor: [number, number, number];
  skyTop: [number, number, number];
  skyHorizon: [number, number, number];
  skyHaze: [number, number, number]; // scattering tint banked around the sun + horizon
  // Atmosphere weights (0..1 unless noted).
  cloud: number; // coverage
  cloudDark: number; // under-lighting / overcast + storm darkening
  rain: number;
  snow: number;
  fog: number;
  storm: number; // lightning activity
  stars: number; // night star density
  wind: number; // -1..1 drift; signs the precip angle + cloud travel
};

export type LabState = {
  condition: Condition;
  time: TimeOfDay;
  intensity: number; // 0..1 global multiplier on precip/clouds/motion
  approach: Approach;
  size: CardSize;
  paused: boolean;
  quality: number; // internal-resolution scale 0.5..1 (×DPR cap)
  compare: boolean; // show the legacy card beside the shader card
};

export const CONDITIONS: { id: Condition; label: string }[] = [
  { id: "clear", label: "Clear" },
  { id: "partly", label: "Partly cloudy" },
  { id: "cloudy", label: "Overcast" },
  { id: "fog", label: "Fog" },
  { id: "rain", label: "Rain" },
  { id: "snow", label: "Snow" },
  { id: "thunder", label: "Thunderstorm" },
];

export const TIMES: { id: TimeOfDay; label: string }[] = [
  { id: "morning", label: "Morning" },
  { id: "midday", label: "Midday" },
  { id: "sunset", label: "Sunset" },
  { id: "night", label: "Night" },
];

export const SIZES: { id: CardSize; label: string; w: number; h: number }[] = [
  // compact matches the Hub weather column footprint; standard + expanded are the
  // premium treatments.
  { id: "compact", label: "Compact", w: 300, h: 420 },
  { id: "standard", label: "Standard", w: 380, h: 520 },
  { id: "expanded", label: "Expanded", w: 760, h: 560 },
];
