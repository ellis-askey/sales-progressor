"use client";

// Shared weather glyph — the same Phosphor set + day/night mapping the shipped Hub
// card uses, so the overlay reads consistently with production iconography.

import {
  Sun, Moon, CloudSun, CloudMoon, Cloud, CloudFog, CloudRain, CloudSnow, CloudLightning,
} from "@phosphor-icons/react";
import type { WeatherKind } from "@/lib/weather/types";

export function WeatherGlyph({ kind, isDay, size = 40, weight = "fill" as const }: { kind: WeatherKind; isDay: boolean; size?: number; weight?: "thin" | "light" | "regular" | "bold" | "fill" | "duotone" }) {
  const p = { size, weight, "aria-hidden": true as const };
  switch (kind) {
    case "clear": return isDay ? <Sun {...p} /> : <Moon {...p} />;
    case "partly": return isDay ? <CloudSun {...p} /> : <CloudMoon {...p} />;
    case "cloudy": return <Cloud {...p} />;
    case "fog": return <CloudFog {...p} />;
    case "rain": return <CloudRain {...p} />;
    case "snow": return <CloudSnow {...p} />;
    case "thunder": return <CloudLightning {...p} />;
  }
}
