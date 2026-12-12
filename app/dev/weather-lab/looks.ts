// looks.ts — the art direction. A WeatherLook is composed from a time-of-day base
// (sun position + palette + ambient light) and a condition modifier (how much
// cloud / rain / snow / fog / storm, and how much the sun is dimmed). Keeping this
// on the CPU means the whole atmosphere is tunable here without touching GLSL, and
// any two Looks interpolate — so transitions are a single eased lerp of the vector.

import type { Condition, TimeOfDay, WeatherLook } from "./types";

type Vec3 = [number, number, number];

// ── time-of-day base: where the light sits, its colour, and the clear-sky palette ─
type TimeBase = {
  sunPos: [number, number];
  sunIntensity: number;
  isMoon: number;
  sunColor: Vec3;
  skyTop: Vec3;
  skyHorizon: Vec3;
  skyHaze: Vec3;
  stars: number;
};

const TIME_BASE: Record<TimeOfDay, TimeBase> = {
  morning: {
    sunPos: [0.2, 0.42],
    sunIntensity: 0.85,
    isMoon: 0,
    sunColor: [1.0, 0.93, 0.78],
    skyTop: [0.23, 0.45, 0.78],
    skyHorizon: [0.82, 0.84, 0.86],
    skyHaze: [1.0, 0.82, 0.62],
    stars: 0,
  },
  midday: {
    sunPos: [0.62, 0.86],
    sunIntensity: 1.0,
    isMoon: 0,
    sunColor: [1.0, 0.98, 0.92],
    skyTop: [0.17, 0.42, 0.82],
    skyHorizon: [0.62, 0.78, 0.95],
    skyHaze: [0.95, 0.97, 1.0],
    stars: 0,
  },
  sunset: {
    sunPos: [0.84, 0.17],
    sunIntensity: 1.1,
    isMoon: 0,
    sunColor: [1.0, 0.63, 0.34],
    skyTop: [0.17, 0.2, 0.45],
    skyHorizon: [1.0, 0.52, 0.33],
    skyHaze: [1.0, 0.45, 0.28],
    stars: 0.08,
  },
  night: {
    sunPos: [0.26, 0.74],
    sunIntensity: 0.5,
    isMoon: 1,
    sunColor: [0.78, 0.84, 1.0],
    skyTop: [0.02, 0.03, 0.09],
    skyHorizon: [0.07, 0.1, 0.2],
    skyHaze: [0.12, 0.16, 0.3],
    stars: 1,
  },
};

// ── condition modifier: the atmosphere + how the light reads through it ───────────
type CondMod = {
  cloud: number;
  cloudDark: number;
  rain: number;
  snow: number;
  fog: number;
  storm: number;
  wind: number;
  // multiplies the time-of-day sun intensity (overcast/storm bury the sun).
  sunMul: number;
};

const COND_MOD: Record<Condition, CondMod> = {
  clear: { cloud: 0.06, cloudDark: 0.0, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.12, sunMul: 1.0 },
  partly: { cloud: 0.42, cloudDark: 0.08, rain: 0, snow: 0, fog: 0, storm: 0, wind: 0.28, sunMul: 0.92 },
  cloudy: { cloud: 0.92, cloudDark: 0.4, rain: 0, snow: 0, fog: 0.08, storm: 0, wind: 0.3, sunMul: 0.4 },
  fog: { cloud: 0.5, cloudDark: 0.15, rain: 0, snow: 0, fog: 0.92, storm: 0, wind: 0.08, sunMul: 0.45 },
  rain: { cloud: 0.96, cloudDark: 0.55, rain: 0.8, snow: 0, fog: 0.25, storm: 0, wind: 0.5, sunMul: 0.3 },
  snow: { cloud: 0.9, cloudDark: 0.3, rain: 0, snow: 0.85, fog: 0.3, storm: 0, wind: 0.35, sunMul: 0.6 },
  thunder: { cloud: 1.0, cloudDark: 0.78, rain: 0.9, snow: 0, fog: 0.2, storm: 1.0, wind: 0.6, sunMul: 0.18 },
};

function mix3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// Compose the final Look. `intensity` (0..1) scales the precip + cloud coverage +
// storm so the lab's intensity slider is physically meaningful, not just motion.
export function resolveLook(condition: Condition, time: TimeOfDay, intensity: number): WeatherLook {
  const b = TIME_BASE[time];
  const m = COND_MOD[condition];
  const k = 0.55 + intensity * 0.45; // never fully drop the atmosphere at low intensity

  // Overcast/storm skies trend grey-blue and darker; blend the clear palette toward
  // a desaturated storm tone by how much cloud + darkening there is.
  const murk = Math.min(1, m.cloud * 0.6 + m.cloudDark * 0.8);
  const storm3: Vec3 = time === "night" ? [0.05, 0.06, 0.1] : [0.46, 0.49, 0.54];
  const skyTop = mix3(b.skyTop, storm3, murk * 0.7);
  const skyHorizon = mix3(b.skyHorizon, mix3(storm3, [0.6, 0.62, 0.66], 0.4), murk * 0.6);

  return {
    sunPos: b.sunPos,
    sunIntensity: b.sunIntensity * m.sunMul,
    isMoon: b.isMoon,
    sunColor: b.sunColor,
    skyTop,
    skyHorizon,
    skyHaze: mix3(b.skyHaze, storm3, murk * 0.5),
    cloud: Math.min(1, m.cloud * k + (m.cloud > 0 ? 0.0 : 0)),
    cloudDark: m.cloudDark,
    rain: m.rain * k,
    snow: m.snow * k,
    fog: m.fog * (0.7 + intensity * 0.3),
    storm: m.storm,
    stars: b.stars,
    wind: m.wind,
  };
}

export function lerpLook(a: WeatherLook, b: WeatherLook, t: number): WeatherLook {
  return {
    sunPos: [lerp(a.sunPos[0], b.sunPos[0], t), lerp(a.sunPos[1], b.sunPos[1], t)],
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, t),
    isMoon: lerp(a.isMoon, b.isMoon, t),
    sunColor: mix3(a.sunColor, b.sunColor, t),
    skyTop: mix3(a.skyTop, b.skyTop, t),
    skyHorizon: mix3(a.skyHorizon, b.skyHorizon, t),
    skyHaze: mix3(a.skyHaze, b.skyHaze, t),
    cloud: lerp(a.cloud, b.cloud, t),
    cloudDark: lerp(a.cloudDark, b.cloudDark, t),
    rain: lerp(a.rain, b.rain, t),
    snow: lerp(a.snow, b.snow, t),
    fog: lerp(a.fog, b.fog, t),
    storm: lerp(a.storm, b.storm, t),
    stars: lerp(a.stars, b.stars, t),
    wind: lerp(a.wind, b.wind, t),
  };
}

export const isNight = (t: TimeOfDay) => t === "night";
