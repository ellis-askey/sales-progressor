"use client";

// CompLab — the Spacing, Composition & Visual Rhythm laboratory. The property
// card is shown in all five composition directions (identical content + type, so
// only the arrangement differs); the canonical spacing system is documented with
// guidance; and the Sales Hub is composed two ways at page scale. Controls vary
// density, separators, padding, theme and viewport. Scoped under .cxlab;
// production is untouched.

import { useState, type CSSProperties } from "react";
import { CornersOut, X, ArrowCounterClockwise } from "@phosphor-icons/react";
import { MASTER, MASTER_ORDER } from "./MasterCards";
import { HubPage } from "./HubPage";
import { PropertyFilePage, AllFilesPage } from "./AppPages";

type Density = "compact" | "balanced" | "comfortable";
type Theme = "light" | "dark";

const SPACES: { token: string; px: number; use: string }[] = [
  { token: "space-text", px: 3, use: "A heading and its own supporting line. The tightest relationship." },
  { token: "space-tight", px: 6, use: "Closely-related items — a value and its unit, an icon and its label." },
  { token: "space-related", px: 11, use: "Related pieces within one group." },
  { token: "space-group", px: 22, use: "Between distinct groups inside a card or panel." },
  { token: "space-section", px: 36, use: "Between sections of a page." },
  { token: "space-card", px: 22, use: "Card and panel interior padding." },
  { token: "space-row", px: 13, use: "List-row vertical padding." },
  { token: "space-gutter", px: 28, use: "Page gutters / outer margins." },
];

const BOUNDARIES: { when: string; use: string }[] = [
  { when: "Whitespace alone", use: "The default. Group related content by proximity — related elements feel related without a line around them." },
  { when: "A hairline", use: "Only to divide two groups that must sit adjacent with no gap (table rows, two parts of one card)." },
  { when: "A background surface", use: "To lift a primary or interactive group, or to hold a scrollable list." },
  { when: "A distinct container", use: "Only when the content is genuinely separate and independently actionable. Never to make information merely look organised." },
];

export function CompLab() {
  const [theme, setTheme] = useState<Theme>("light");
  const [density, setDensity] = useState<Density>("balanced");
  const [sep, setSep] = useState(true);
  const [pad, setPad] = useState(22);
  const [mobile, setMobile] = useState(false);
  const [fs, setFs] = useState<null | "current" | "signature">(null);
  const [pageSel, setPageSel] = useState<"hub" | "file" | "allfiles">("hub");
  const PAGES = { hub: HubPage, file: PropertyFilePage, allfiles: AllFilesPage };
  const PageComp = PAGES[pageSel];

  const canvasProps = (over: CSSProperties = {}): { className: string; "data-theme": Theme; "data-density": Density; "data-sep": string; style: CSSProperties } => ({
    className: "cxlab cx-canvas",
    "data-theme": theme,
    "data-density": density,
    "data-sep": sep ? "on" : "off",
    style: { ["--sp-card" as string]: `${pad}px`, ...over } as CSSProperties,
  });

  return (
    <section style={{ marginTop: 56 }}>
      <div style={{ marginBottom: 14 }}>
        <p className="text-[13px] font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--fg-accent)" }}>Laboratory</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight" style={{ color: "var(--agent-text-primary)" }}>Spacing, composition &amp; visual rhythm</h2>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed" style={{ color: "var(--agent-text-secondary)" }}>
          Same property, same words, same type — five ways to compose it. The question isn&rsquo;t padding; it&rsquo;s what leads, how
          things group, and where the eye goes first. Built on the refined typography foundation. Isolated from production.
        </p>
      </div>

      {/* controls */}
      <div className="cx-controls" style={{ marginBottom: 18 }}>
        <div className="cx-ctl-row">
          <span className="cx-cap">Density</span>
          <div className="cx-group">
            {(["compact", "balanced", "comfortable"] as Density[]).map((d) => (
              <button key={d} className={`cx-seg ${density === d ? "on" : ""}`} onClick={() => setDensity(d)}>{d[0].toUpperCase() + d.slice(1)}</button>
            ))}
          </div>
          <span className="cx-cap" style={{ marginLeft: 8 }}>Separators</span>
          <div className="cx-group">
            <button className={`cx-seg ${sep ? "on" : ""}`} onClick={() => setSep(true)}>On</button>
            <button className={`cx-seg ${!sep ? "on" : ""}`} onClick={() => setSep(false)}>Off</button>
          </div>
          <label className="cx-ctl" style={{ cursor: "default" }}>Card padding
            <input type="range" min={12} max={34} value={pad} onChange={(e) => setPad(parseInt(e.target.value))} style={{ accentColor: "var(--fg-accent)" }} />
            <span style={{ fontFamily: "var(--font-geist-mono)", fontSize: 11 }}>{pad}px</span>
          </label>
        </div>
        <div className="cx-ctl-row">
          <span className="cx-cap">View</span>
          <div className="cx-group">
            <button className={`cx-seg ${theme === "light" ? "on" : ""}`} onClick={() => setTheme("light")}>Light</button>
            <button className={`cx-seg ${theme === "dark" ? "on" : ""}`} onClick={() => setTheme("dark")}>Dark</button>
          </div>
          <div className="cx-group">
            <button className={`cx-seg ${!mobile ? "on" : ""}`} onClick={() => setMobile(false)}>Desktop</button>
            <button className={`cx-seg ${mobile ? "on" : ""}`} onClick={() => setMobile(true)}>Mobile</button>
          </div>
          <button className="cx-ctl" onClick={() => { setDensity("balanced"); setSep(true); setPad(22); setTheme("light"); setMobile(false); setFs(null); }}>
            <ArrowCounterClockwise size={14} /> Reset
          </button>
        </div>
      </div>

      {/* master card, five compositions */}
      <div className="cx-rolelabel" style={{ marginBottom: 10, fontSize: 12 }}>The property card — five compositions, identical content</div>
      <div style={{ display: "flex", gap: 16, overflowX: "auto", paddingBottom: 10, marginBottom: 30 }}>
        {MASTER_ORDER.map((id) => {
          const m = MASTER[id];
          return (
            <div key={id} {...canvasProps()} style={{ ...canvasProps().style, padding: 18, flex: "none", maxWidth: mobile ? 420 : undefined }}>
              <div className="cx-rolelabel" style={{ marginBottom: 4 }}>{m.name}</div>
              <p className="cx-meta" style={{ maxWidth: 384, marginBottom: 14, lineHeight: 1.5 }}>{m.blurb}</p>
              <m.Comp />
            </div>
          );
        })}
      </div>

      {/* canonical spacing system */}
      <div className="cx-rolelabel" style={{ marginBottom: 10, fontSize: 12 }}>The spacing system — meaning, not pixels</div>
      <div {...canvasProps()} style={{ ...canvasProps().style, padding: 24, marginBottom: 30 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 32 }}>
          <div>
            <h3 className="cx-section" style={{ marginBottom: "var(--sp-related)" }}>Relationships</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {SPACES.map((s) => (
                <div key={s.token} style={{ display: "grid", gridTemplateColumns: "150px 48px 1fr", gap: 12, alignItems: "center" }}>
                  <span style={{ fontFamily: "var(--font-geist-mono)", fontSize: 11.5, color: "var(--cx-fg)" }}>{s.token}</span>
                  <span className="cx-sp-swatch" style={{ width: Math.max(4, s.px) }} />
                  <span className="cx-meta" style={{ lineHeight: 1.45 }}>{s.use}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="cx-section" style={{ marginBottom: "var(--sp-related)" }}>When to bound</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {BOUNDARIES.map((b) => (
                <div key={b.when}>
                  <p className="cx-card">{b.when}</p>
                  <p className="cx-secondary" style={{ marginTop: "var(--sp-text)" }}>{b.use}</p>
                </div>
              ))}
            </div>
            <p className="cx-meta" style={{ marginTop: 18, lineHeight: 1.5 }}>The rule: never use two of these at once when one would do. A surface <em>and</em> a border <em>and</em> dividers is the sound of weak hierarchy.</p>
          </div>
        </div>
      </div>

      {/* full-page composition — current vs signature, for each real page */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <span className="cx-rolelabel" style={{ fontSize: 12 }}>Full-page composition — current habits vs signature</span>
        <div className="cx-group">
          {([["hub", "Sales Hub"], ["file", "Property file"], ["allfiles", "All Files"]] as const).map(([id, label]) => (
            <button key={id} className={`cx-seg ${pageSel === id ? "on" : ""}`} onClick={() => setPageSel(id)}>{label}</button>
          ))}
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "1fr 1fr", gap: 16 }}>
        {(["current", "signature"] as const).map((v) => (
          <div key={v}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span className="cx-rolelabel">{v === "current" ? "Current" : "Signature TSP"}</span>
              <button className="cx-ctl" style={{ height: 26 }} onClick={() => setFs(v)}><CornersOut size={13} /> Expand</button>
            </div>
            <div {...canvasProps()} style={{ ...canvasProps().style, overflow: "hidden" }}>
              <PageComp variant={v} />
            </div>
          </div>
        ))}
      </div>

      {/* fullscreen */}
      {fs && (
        <div {...canvasProps()} className="cxlab cx-fs" style={{ ...canvasProps().style, background: "var(--cx-canvas)" }}>
          <button className="cx-ctl" onClick={() => setFs(null)} style={{ position: "fixed", top: 16, right: 16, zIndex: 210 }}><X size={14} /> Close</button>
          <div style={{ maxWidth: 1160, margin: "0 auto", padding: "24px 0" }}>
            <PageComp variant={fs} />
          </div>
        </div>
      )}
    </section>
  );
}
