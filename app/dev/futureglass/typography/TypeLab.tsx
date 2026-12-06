"use client";

// TypeLab — the Typography & Visual Hierarchy laboratory. One active direction
// (+ live control overrides + theme) styles the specimen and every app preview
// at once; the reference card is also rendered in ALL directions for direct
// comparison, and a two-panel compare mode pits any two configs side by side.
// Everything is scoped under .typelab — production typography is untouched.

import { useMemo, useState, type CSSProperties } from "react";
import { DIRECTIONS, DIR_BY_ID, PRESETS, dirToVars, type Overrides, type ThemeMode } from "./type-directions";
import { ReferenceCard } from "./ReferenceCard";
import { Specimen } from "./Specimen";
import { AppPreviews } from "./AppPreviews";

const FONTS = [
  { id: "default", label: "Direction default", v: undefined },
  { id: "geist", label: "Geist", v: "var(--font-geist-sans), system-ui, sans-serif" },
  { id: "system", label: "System (SF/Segoe)", v: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif' },
  { id: "inter", label: "Inter", v: "var(--font-inter), system-ui, sans-serif" },
];

function root(dirId: string, theme: ThemeMode, o: Overrides = {}): { style: CSSProperties } {
  return { style: dirToVars(DIR_BY_ID[dirId], theme, o) as CSSProperties };
}

export function TypeLab() {
  const [dirId, setDirId] = useState("recommended");
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [o, setO] = useState<Overrides>({});
  const [fontId, setFontId] = useState("default");
  const [mobile, setMobile] = useState(false);
  const [compare, setCompare] = useState(false);
  const [cmpA, setCmpA] = useState({ dir: "current", theme: "light" as ThemeMode });
  const [cmpB, setCmpB] = useState({ dir: "recommended", theme: "light" as ThemeMode });
  const [exported, setExported] = useState<string | null>(null);

  const dir = DIR_BY_ID[dirId];
  const ov: Overrides = { ...o, font: FONTS.find((f) => f.id === fontId)?.v };
  const activeStyle = dirToVars(dir, theme, ov) as CSSProperties;

  const set = (patch: Partial<Overrides>) => setO((p) => ({ ...p, ...patch }));
  const reset = () => { setO({}); setFontId("default"); setMobile(false); setCompare(false); setTheme("light"); setExported(null); };

  const exportCss = () => {
    const vars = dirToVars(dir, theme, ov);
    const body = Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`).join("\n");
    const css = `/* TSP typography — ${dir.name} (${theme}) */\n.tsp-typography {\n${body}\n}`;
    try { navigator.clipboard?.writeText(css); } catch {}
    setExported(css);
  };

  const sliders = useMemo(() => [
    { k: "base", label: "Base size", min: 12, max: 18, step: 0.5, val: o.base ?? dir.base, unit: "px" },
    { k: "headingWeight", label: "Heading weight", min: 500, max: 700, step: 10, val: o.headingWeight ?? dir.wDisplay, unit: "" },
    { k: "bodyWeight", label: "Body weight", min: 380, max: 520, step: 10, val: o.bodyWeight ?? dir.wBody, unit: "" },
    { k: "supportWeight", label: "Support weight", min: 400, max: 600, step: 10, val: o.supportWeight ?? dir.wMedium, unit: "" },
    { k: "headingTrack", label: "Heading tracking", min: -0.035, max: 0.01, step: 0.001, val: o.headingTrack ?? dir.trackDisplay, unit: "em" },
    { k: "bodyTrack", label: "Body tracking", min: -0.015, max: 0.01, step: 0.001, val: o.bodyTrack ?? dir.trackBody, unit: "em" },
    { k: "lineHeight", label: "Line height ×", min: 0.9, max: 1.15, step: 0.01, val: o.lineHeight ?? 1, unit: "" },
    { k: "secondaryContrast", label: "2nd contrast", min: 1, max: 1.6, step: 0.05, val: o.secondaryContrast ?? 1, unit: "" },
    { k: "density", label: "Density", min: 0.8, max: 1.2, step: 0.02, val: o.density ?? 1, unit: "" },
  ] as const, [o, dir]);

  return (
    {/* --font-inter is provided by the server layout (see app/dev/futureglass/layout.tsx) */}
    <section style={{ marginTop: 56 }}>
      <div style={{ marginBottom: 14 }}>
        <p className="text-[13px] font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--fg-accent)" }}>Laboratory</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight" style={{ color: "var(--agent-text-primary)" }}>Typography &amp; visual hierarchy</h2>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed" style={{ color: "var(--agent-text-secondary)" }}>
          Five typographic directions on real TSP content. Pick a direction, tune it live, and watch the specimen and every app
          preview restyle. Compare any two side by side. Isolated: nothing here changes production typography.
        </p>
      </div>

      {/* ── Controls ──────────────────────────────────────────────────────── */}
      <div className="tl-controls" style={{ marginBottom: 20 }}>
        <div className="tl-ctl-row">
          <span className="tl-cap">Direction</span>
          <div className="tl-group">
            {DIRECTIONS.map((d) => (
              <button key={d.id} className={`tl-seg ${dirId === d.id ? "on" : ""}`} onClick={() => setDirId(d.id)}>{d.name}</button>
            ))}
          </div>
        </div>
        <div className="tl-ctl-row">
          <span className="tl-cap">Preset</span>
          {PRESETS.map((p) => (
            <button key={p.id} className="tl-ctl" onClick={() => setO(p.o)}>{p.name}</button>
          ))}
          <span className="tl-cap" style={{ marginLeft: 8 }}>Font</span>
          <div className="tl-group">
            {FONTS.map((f) => <button key={f.id} className={`tl-seg ${fontId === f.id ? "on" : ""}`} onClick={() => setFontId(f.id)}>{f.label}</button>)}
          </div>
        </div>
        <div className="tl-ctl-row">
          {sliders.map((s) => (
            <label key={s.k} className="tl-slider">
              {s.label}
              <input type="range" min={s.min} max={s.max} step={s.step} value={s.val}
                onChange={(e) => set({ [s.k]: parseFloat(e.target.value) } as Partial<Overrides>)} />
              <span style={{ minWidth: 40 }}>{typeof s.val === "number" ? (s.unit === "em" ? s.val.toFixed(3) : s.val) : s.val}{s.unit}</span>
            </label>
          ))}
        </div>
        <div className="tl-ctl-row">
          <span className="tl-cap">View</span>
          <div className="tl-group">
            <button className={`tl-seg ${theme === "light" ? "on" : ""}`} onClick={() => setTheme("light")}>Light</button>
            <button className={`tl-seg ${theme === "dark" ? "on" : ""}`} onClick={() => setTheme("dark")}>Dark</button>
          </div>
          <div className="tl-group">
            <button className={`tl-seg ${!mobile ? "on" : ""}`} onClick={() => setMobile(false)}>Desktop</button>
            <button className={`tl-seg ${mobile ? "on" : ""}`} onClick={() => setMobile(true)}>Mobile</button>
          </div>
          <button className={`tl-ctl ${compare ? "on" : ""}`} onClick={() => setCompare((c) => !c)}>Compare</button>
          <button className="tl-ctl" onClick={exportCss}>Export tokens</button>
          <button className="tl-ctl" onClick={reset}>Reset</button>
        </div>
        <div className="text-[12.5px]" style={{ color: "var(--agent-text-muted)", maxWidth: 680 }}>{dir.blurb}</div>
      </div>

      {exported && (
        <pre style={{ margin: "0 0 20px", padding: 14, borderRadius: 12, background: "var(--agent-surface-subtle, rgba(0,0,0,0.05))", color: "var(--agent-text-secondary)", fontSize: 11, lineHeight: 1.5, overflowX: "auto", maxHeight: 220 }}>{exported}</pre>
      )}

      {/* ── The reference card, in every direction ───────────────────────── */}
      <div className="tl-rolelabel" style={{ marginBottom: 10, fontSize: 12 }}>The reference card — same content, each direction</div>
      <div style={{ display: "flex", gap: 14, overflowX: "auto", paddingBottom: 8, marginBottom: 28 }}>
        {DIRECTIONS.map((d) => (
          <div key={d.id} className="typelab tl-canvas" data-theme={theme} style={{ ...root(d.id, theme).style, padding: 18, flex: "none" }}>
            <div className="tl-rolelabel" style={{ marginBottom: 10 }}>{d.name}</div>
            <ReferenceCard />
          </div>
        ))}
      </div>

      {/* ── Compare mode ─────────────────────────────────────────────────── */}
      {compare && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 28 }}>
          {[{ st: cmpA, set: setCmpA }, { st: cmpB, set: setCmpB }].map((panel, idx) => (
            <div key={idx} className="typelab tl-canvas" data-theme={panel.st.theme} style={{ ...root(panel.st.dir, panel.st.theme).style, padding: 18 }}>
              <div className="tl-ctl-row" style={{ marginBottom: 12 }}>
                <select value={panel.st.dir} onChange={(e) => panel.set({ ...panel.st, dir: e.target.value })} style={{ fontSize: 12, padding: "4px 8px", borderRadius: 8 }}>
                  {DIRECTIONS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
                <div className="tl-group">
                  <button className={`tl-seg ${panel.st.theme === "light" ? "on" : ""}`} onClick={() => panel.set({ ...panel.st, theme: "light" })}>Light</button>
                  <button className={`tl-seg ${panel.st.theme === "dark" ? "on" : ""}`} onClick={() => panel.set({ ...panel.st, theme: "dark" })}>Dark</button>
                </div>
              </div>
              <ReferenceCard width={340} />
            </div>
          ))}
        </div>
      )}

      {/* ── Live specimen + app previews (active direction) ──────────────── */}
      <div className="typelab tl-canvas" data-theme={theme} style={{ ...activeStyle, padding: mobile ? 18 : 28 }}>
        <div style={{ maxWidth: mobile ? 390 : "100%", margin: mobile ? "0 auto" : undefined }}>
          <div className="tl-rolelabel" style={{ marginBottom: 14, fontSize: 12 }}>Specimen — {dir.name}</div>
          <Specimen dir={dir} />
          <div className="tl-rolelabel" style={{ margin: "34px 0 14px", fontSize: 12 }}>In context</div>
          <AppPreviews />
        </div>
      </div>
    </section>
  );
}
