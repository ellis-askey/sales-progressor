"use client";

// Shared surface renderers — used by BOTH the review workspace and the read-only
// spec so they render the IDENTICAL real materials (fg containers, the colour-on-glass
// frosted material, and the genuine WebGL optical glass), on the real app background.

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { GlassCard } from "../../../futureglass/liquid-glass";
import type { FamilyMember } from "./manifest";
import type { Theme } from "../standards";

export function Client({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const [m, setM] = useState(false); useEffect(() => setM(true), []);
  return m ? <>{children}</> : <>{fallback ?? null}</>;
}

// Paints the REAL themed app background (.app-bg-layer, off <html data-theme>) behind
// its children so translucency + shadows read against the actual background.
export function Canvas({ onBg, theme, children }: { onBg: boolean; theme: Theme; children: ReactNode }) {
  return (
    <div className="surf-canvas" data-bg={onBg ? "app" : "plain"} data-mode={theme}>
      {onBg && <div className="app-bg-layer surf-bglayer" aria-hidden />}
      <div className="surf-canvas-inner">{children}</div>
    </div>
  );
}

export function Specimen({ m, theme, empty, selected, onSelect, children }: { m: FamilyMember; theme: Theme; empty?: boolean; selected?: boolean; onSelect?: () => void; children?: ReactNode }) {
  const style: CSSProperties = { borderRadius: m.radius, padding: m.role === "flat" ? 0 : 18, width: "100%", boxSizing: "border-box", minHeight: empty ? 96 : undefined };
  const content = empty ? (m.role === "flat" ? <span className="surf-flat-hint">Flat — no container</span> : null) : children;

  if (m.render === "flat") return <div className="surf-flat" style={{ padding: 18 }}>{content}</div>;
  if (m.render === "webgl") return <Client fallback={<div className="surf-fallback" style={style}>{content}</div>}><GlassCard className="surf-card-webgl" style={style}>{content}</GlassCard></Client>;
  if (m.render === "frosted") return <div className="cxc" data-theme={theme === "dark" ? "dark" : "light"} style={{ width: "100%" }}><div className="cc-glass" style={style}>{content}</div></div>;
  if (m.render === "floating") return <div className="surf-floating" style={style}>{content}</div>;

  const cls = [m.className, m.id === "interactive" ? "surf-interactive" : "", m.id === "semantic" ? "surf-semantic" : ""].filter(Boolean).join(" ");
  return (
    <div className={cls} data-selected={m.id === "interactive" && selected ? "true" : undefined} data-tone={m.id === "semantic" ? "warning" : undefined}
      style={{ ...style, cursor: m.id === "interactive" ? "pointer" : undefined }}
      onClick={m.id === "interactive" ? onSelect : undefined} tabIndex={m.interactive ? 0 : undefined}>
      {content}
    </div>
  );
}

export function PropContent({ big }: { big?: boolean }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
        <span style={{ fontSize: big ? "var(--agent-text-h3)" : "var(--agent-text-h4)", fontWeight: 500, letterSpacing: "-0.01em", color: "var(--agent-text-primary)" }}>14 Maple Court</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, height: 20, padding: "0 9px", borderRadius: 999, fontSize: "var(--agent-text-micro)", fontWeight: 500, color: "var(--agent-success)", background: "color-mix(in srgb, var(--agent-success) 12%, transparent)", border: "1px solid color-mix(in srgb, var(--agent-success) 30%, transparent)" }}><span style={{ width: 5, height: 5, borderRadius: 999, background: "var(--agent-success)" }} />On track</span>
      </div>
      <span style={{ fontSize: "var(--agent-text-body-sm)", color: "var(--agent-text-secondary)" }}>Pinner HA5 3QP · exchange about 2 days away</span>
      <div style={{ height: 5, borderRadius: 999, background: "color-mix(in srgb, var(--agent-text-primary) 8%, transparent)", marginTop: 2 }}><span style={{ display: "block", height: "100%", width: "88%", borderRadius: 999, background: "var(--agent-coral)" }} /></div>
      <span style={{ fontSize: "var(--agent-text-micro)", color: "var(--agent-text-muted)", fontVariantNumeric: "tabular-nums" }}>£625,000 · 88%</span>
    </div>
  );
}
