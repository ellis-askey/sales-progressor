"use client";

// FgGlass — the optical-glass surface for the Future Glass application shell
// (the persistent rail + the floating top bar). Deliberately the SAME material
// engine + fallback conditions as the live shell's AgxGlass (components/layout/
// AgentShellExperimental.tsx) so Future Glass chrome is genuine refractive glass,
// not a translucent CSS approximation — and so it reads identically to the shell
// it sits beside. Driven by the Shell Glass Lab defaults via useShellGlass, so a
// FutureGlassShell / dev specimen wrapped in <ShellGlassProvider> renders exactly
// the shipped look untouched.
//
// Consumed by BOTH the real FutureGlassShell and the /dev shell specimen (Law 22
// / §14 dev↔app parity) — one reusable implementation, never a fork.

import { type ReactNode, type HTMLAttributes } from "react";
import { LiquidGlass } from "@/components/quick-dock/LiquidGlass";
import { LiquidLens } from "@/components/liquid/LiquidLens";
import { useShellGlass, engineOf, cssKeyOf } from "@/lib/agent/shell-glass";

// iOS / Safari / Firefox can't run the refraction filter, so they get the frosted
// blur — the same browsers + rule the bottom QuickActionDock uses.
export function detectGlassFallback(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const iOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const safari = /^((?!chrome|android|crios|fxios|edg|opr).)*safari/i.test(ua);
  const firefox = /firefox|fxios/i.test(ua);
  return iOS || safari || firefox;
}

export function FgGlass({
  fallback,
  isDark,
  radius = 20,
  className = "",
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { fallback: boolean; isDark: boolean; radius?: number; children: ReactNode }) {
  const { settings } = useShellGlass();
  const engine = engineOf(settings.material);
  const r = Math.round(radius * settings.radiusScale);
  const tint = isDark ? settings.tintDark : settings.tintLight;

  // CSS materials (foundry V2/V3/V4) are pure CSS — work everywhere, no fallback branch.
  if (engine === "css") {
    return <div className={`agx-mat agx-mat-${cssKeyOf(settings.material)} ${className}`} style={{ borderRadius: r }} {...rest}>{children}</div>;
  }
  // Canvas + slab-lens both degrade to the frosted blur on iOS/Safari/Firefox.
  if (fallback) {
    const bf = `blur(${settings.frostBlur}px) saturate(190%)`;
    return <div className={`agx-frost ${className}`} style={{ borderRadius: r, backdropFilter: bf, WebkitBackdropFilter: bf }} {...rest}>{children}</div>;
  }
  if (engine === "lens") {
    return <LiquidLens radius={r} strength={settings.lensStrength} thickness={settings.lensThickness} displacement={settings.lensDisplacement || undefined} blur={settings.lensBlur} tint={tint} className={className} {...rest}>{children}</LiquidLens>;
  }
  return <LiquidGlass radius={r} blur={settings.blur} thickness={settings.thickness} displace={settings.displace} aberration={settings.aberration} tint={tint} className={className} {...rest}>{children}</LiquidGlass>;
}
