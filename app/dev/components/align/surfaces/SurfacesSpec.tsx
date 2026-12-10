"use client";

// SurfacesSpec — the read-only, agreed Surfaces, Borders & Elevation STANDARD. The
// approved family rendered from its REAL materials on the real app background, plus
// the exact border / radius / elevation specifications and the definitive usage,
// nesting and composition rules. No comparison panels, adjustable values or approval
// controls. The editable workspace remains at ?edit=1.

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { GlassStyles } from "../../../futureglass/liquid-glass";
import {
  FAMILY, BORDER_RULES, RADIUS_SCALE, NESTED_RADIUS_RULE, ELEVATION, INPUT_SHADOWS,
  MATERIAL_RULES, NESTING_RULES, SURFACE_CHECKABLE, SURFACE_JUDGEMENT, SURFACE_MANIFEST_VERSION,
} from "./manifest";
import { applyAgreedTokens, type Theme } from "../standards";
import { Canvas, Specimen, PropContent } from "./shared";

export function SurfacesSpec({ embeddedTheme }: { embeddedTheme?: "sunset" | "dark" } = {}) {
  const [localTheme, setTheme] = useState<Theme>("sunset");
  const theme = embeddedTheme ?? localTheme;
  const [onBg, setOnBg] = useState(true);
  const agreed = useMemo<CSSProperties>(() => applyAgreedTokens(theme) as CSSProperties, [theme]);

  useEffect(() => {
    if (embeddedTheme) return;
    const el = document.documentElement; const p = el.getAttribute("data-theme"); const n = el.getAttribute("data-night");
    el.setAttribute("data-theme", theme); if (theme === "dark") el.setAttribute("data-night", "true"); else el.removeAttribute("data-night");
    return () => { if (p) el.setAttribute("data-theme", p); else el.removeAttribute("data-theme"); if (n) el.setAttribute("data-night", n); else el.removeAttribute("data-night"); };
  }, [theme, embeddedTheme]);

  return (
    <div className={embeddedTheme ? undefined : "agent-shell-root"} style={agreed}>
      <GlassStyles />
      <div className="da">
        <div className="da-top">
          <div className="da-eyebrow">Design standard · Surfaces, borders &amp; elevation</div>
          <h1 className="da-title">Surfaces, borders &amp; elevation</h1>
          <p className="da-sub">The agreed surface system for TSP: one cohesive family built from the Future Glass containers and the genuine optical glass, a subtle neutral hairline as the canonical border, and a coherent radius + elevation scale. These govern every surface. Read-only.</p>
          <div className="da-ver">Agreed · {SURFACE_MANIFEST_VERSION}</div>
        </div>

        <div className="da-controls">
          <span className="da-lbl">Theme</span>
          <Seg value={theme} onChange={(v) => setTheme(v as Theme)} options={[["sunset", "Light"], ["dark", "Dark"]]} />
          <span className="da-lbl" style={{ marginLeft: 6 }}>Background</span>
          <Seg value={onBg ? "bg" : "plain"} onChange={(v) => setOnBg(v === "bg")} options={[["bg", "App background"], ["plain", "Plain"]]} />
        </div>

        {/* The family */}
        <div className="surf-gal">
          <div className="surf-galhead"><div className="da-section-name">The surface family</div><p className="da-section-blurb">Nine agreed members, from their real materials — empty (the material) and populated (agreed type, colour, spacing).</p></div>
          {FAMILY.map((m) => (
            <div className="surf-row" key={m.id}>
              <div className="surf-meta">
                <div className="surf-name">{m.name}{m.interactive ? <span className="surf-live">live</span> : null}</div>
                <div className="surf-blurb">{m.blurb}</div>
                <code className="surf-src">{m.basis} · radius {m.radius}px · border {m.role === "inset" ? "inner shadow + hairline" : m.role === "glass" ? "material edge" : "subtle hairline"}</code>
              </div>
              <Canvas onBg={onBg} theme={theme}>
                <div className="surf-pair">
                  <Specimen m={m} theme={theme} empty selected />
                  <Specimen m={m} theme={theme} selected><PropContent /></Specimen>
                </div>
              </Canvas>
            </div>
          ))}
        </div>

        {/* Borders */}
        <section className="da-section">
          <div className="da-section-h"><div><div className="da-section-name">Borders — subtle neutral hairline (canonical)</div><p className="da-section-blurb">The default: a 1px black-based hairline in light, white-based in dark, at a low opacity. Glass keeps its own translucent edge; insets use an inner shadow.</p></div></div>
          <div className="da-body">
            <table className="da-roles"><thead><tr><th>Token / purpose</th><th>Light</th><th>Dark</th></tr></thead>
              <tbody>
                <tr><td><b>Surface hairline</b> — --agent-border-subtle</td><td>rgba(45,24,16,0.06)</td><td>rgba(255,255,255,0.05)</td></tr>
                <tr><td><b>Defining / menus</b> — --agent-border-default</td><td>rgba(45,24,16,0.10)</td><td>rgba(255,255,255,0.08)</td></tr>
                <tr><td><b>Glass edge</b> — --agent-glass-border (+ bright top)</td><td>rgba(255,255,255,0.70) / 0.88</td><td>rgba(255,255,255,0.07) / 0.12</td></tr>
                <tr><td><b>Focus</b> — --agent-border-focus (crisp, no glow)</td><td>rgba(255,138,101,0.45)</td><td>rgba(255,107,74,0.50)</td></tr>
                <tr><td><b>Selection</b> — coral tint + border / 3px left-bar</td><td>#FF6B4A</td><td>#FF6B4A</td></tr>
              </tbody>
            </table>
            <table className="da-roles" style={{ marginTop: 12 }}><thead><tr><th>Purpose</th><th>Rule</th></tr></thead>
              <tbody>{BORDER_RULES.map(([k, v]) => <tr key={k}><td><b>{k}</b></td><td>{v}</td></tr>)}</tbody>
            </table>
          </div>
        </section>

        {/* Radius */}
        <section className="da-section">
          <div className="da-section-h"><div><div className="da-section-name">Corner radius</div><p className="da-section-blurb">The deliberate hierarchy. Nested inner radius = outer − padding, so curves stay concentric.</p></div></div>
          <div className="da-body">
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
              {[["Hero", 18], ["Card", 16], ["Compact", 14], ["Inset", 12], ["Control", 10]].map(([l, r]) => (
                <div key={l as string} style={{ textAlign: "center" }}>
                  <div style={{ width: 72, height: 54, borderRadius: r as number, background: "var(--agent-surface-elevated)", border: "1px solid var(--agent-border-subtle)", boxShadow: "0 1px 3px rgba(var(--agent-shadow-rgb),0.06)" }} />
                  <div className="surf-elev-name" style={{ marginTop: 6 }}>{l as string}</div>
                  <code className="surf-elev-val">{r as number}px</code>
                </div>
              ))}
            </div>
            <table className="da-roles"><thead><tr><th>Role</th><th>Value</th><th>Note</th></tr></thead>
              <tbody>{RADIUS_SCALE.map((r) => <tr key={r.role}><td><b>{r.role}</b></td><td style={{ fontVariantNumeric: "tabular-nums" }}>{r.value}</td><td className="surf-note">{r.note ?? ""}</td></tr>)}</tbody>
            </table>
            <div className="da-reach">Nested radius rule: <b>{NESTED_RADIUS_RULE}</b>.</div>
          </div>
        </section>

        {/* Elevation */}
        <section className="da-section">
          <div className="da-section-h"><div><div className="da-section-name">Elevation &amp; shadows</div><p className="da-section-blurb">The coherent scale: recessed → flat → resting → hover → hero → floating → drawer. Dark separates by tone + a subtle top highlight. Input shadows preserved.</p></div></div>
          <div className="da-body">
            <div className="surf-elev-grid">
              {ELEVATION.map((e) => (
                <div key={e.role} className="surf-elev">
                  <div className="surf-elev-chip" style={{ boxShadow: theme === "dark" ? e.dark : e.light, background: "var(--agent-surface-elevated)", borderRadius: 12, border: "1px solid var(--agent-border-subtle)" }} />
                  <div className="surf-elev-name">{e.role}</div>
                  <code className="surf-elev-val">{theme === "dark" ? e.dark : e.light}</code>
                </div>
              ))}
            </div>
            <div className="surf-input-demo">
              <span className="da-lbl">Input shadows (preserved) + crisp focus, no glow</span>
              <input className="surf-input" placeholder="Hover / focus me" />
              <code className="surf-elev-val">hover {INPUT_SHADOWS.hover} · focus {INPUT_SHADOWS.focus} · dark hover {INPUT_SHADOWS.darkHover} · dark focus {INPUT_SHADOWS.darkFocus}</code>
            </div>
          </div>
        </section>

        {/* Rules */}
        <div className="da-rules"><h3>Material rules</h3>{MATERIAL_RULES.map(([k, v]) => <div className="da-rule" key={k}><b>{k}</b><span>{v}</span></div>)}</div>
        <div className="da-rules"><h3>Nesting — when to use a container (and when not)</h3>{NESTING_RULES.map(([k, v]) => <div className="da-rule" key={k}><b>{k}</b><span>{v}</span></div>)}</div>
        <div className="da-rules"><h3>Machine-checkable vs judgement</h3>
          <div className="da-rule"><b>Machine-checkable</b><span>{SURFACE_CHECKABLE.join(" · ")}</span></div>
          <div className="da-rule"><b>Visual judgement</b><span>{SURFACE_JUDGEMENT.join(" · ")}</span></div>
        </div>
      </div>
    </div>
  );
}

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return <div className="da-seg">{options.map(([v, l]) => <button key={v} data-on={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
