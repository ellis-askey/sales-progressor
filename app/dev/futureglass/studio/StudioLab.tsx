"use client";

// StudioLab — Controls, Components & Micro-interactions. The consolidation lab:
// one coherent, interactive component system built on the foundation established
// across the earlier labs (Geist E+B, semantic spacing, the E colour system, the
// Future Glass material) and on the codebase's real primitives. A section index,
// global controls, and an honest decision register. Scoped under .sx; production
// is untouched.

import { useState, type CSSProperties } from "react";
import { ArrowCounterClockwise, CornersOut, X } from "@phosphor-icons/react";
import { StudioCtx } from "./primitives";
import { useMotionLevel } from "./motion";
import { ButtonsSection, InputsSection, SelectionSection } from "./Controls";
import { MenusSection, SurfacesSection, AccordionSection, TableSection } from "./Surfaces";
import { OverlaysSection } from "./Overlays";
import { FeedbackSection } from "./Feedback";
import { MotionSection } from "./MotionSection";
import { Playgrounds } from "./Playgrounds";
import { Register } from "./Register";

type Theme = "light" | "dark";
type Density = "compact" | "balanced" | "comfortable";
type Accent = "neutral" | "coral";
type Glass = "full" | "reduced";

const SECTIONS: { id: string; n: string; label: string; Comp: React.ComponentType }[] = [
  { id: "buttons", n: "01", label: "Buttons", Comp: ButtonsSection },
  { id: "inputs", n: "02", label: "Inputs & fields", Comp: InputsSection },
  { id: "selection", n: "03", label: "Selection & toggles", Comp: SelectionSection },
  { id: "menus", n: "04", label: "Menus & tooltips", Comp: MenusSection },
  { id: "overlays", n: "05", label: "Overlays", Comp: OverlaysSection },
  { id: "surfaces", n: "06", label: "Cards & rows", Comp: SurfacesSection },
  { id: "accordion", n: "07", label: "Accordions", Comp: AccordionSection },
  { id: "table", n: "08", label: "Table & data", Comp: TableSection },
  { id: "feedback", n: "09", label: "Feedback & loading", Comp: FeedbackSection },
  { id: "motion", n: "10", label: "Motion system", Comp: MotionSection },
  { id: "playground", n: "11", label: "Playground", Comp: Playgrounds },
  { id: "register", n: "12", label: "Decision register", Comp: Register },
];

export function StudioLab() {
  const [theme, setTheme] = useState<Theme>("light");
  const [density, setDensity] = useState<Density>("balanced");
  const [accent, setAccent] = useState<Accent>("neutral");
  const [glass, setGlass] = useState<Glass>("full");
  const [reduceMotion, setReduceMotion] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [fs, setFs] = useState(false);
  const ml = useMotionLevel(reduceMotion);

  const scopeProps = {
    className: "sx",
    "data-theme": theme, "data-density": density, "data-accent": accent,
    "data-glass": glass, "data-motion": ml, "data-view": mobile ? "mobile" : "desktop",
    style: { background: "var(--sx-canvas)", borderRadius: 18, padding: mobile ? 16 : 24 } as CSSProperties,
  };

  const Body = (
    <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr" : "188px 1fr", gap: 20, alignItems: "start" }}>
      {/* section index */}
      {!mobile && (
        <nav className="sx-nav" aria-label="Component sections">
          <div className="sx-cap" style={{ padding: "0 10px 6px" }}>Sections</div>
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#sx-${s.id}`}><span className="sx-tnum" style={{ opacity: 0.5, marginRight: 7 }}>{s.n}</span>{s.label}</a>
          ))}
        </nav>
      )}
      {/* sections */}
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 40 }}>
        {SECTIONS.map((s) => (
          <section key={s.id} id={`sx-${s.id}`} style={{ scrollMarginTop: 16 }}>
            <div style={{ marginBottom: 16 }}>
              <span className="sx-rolelabel">{s.n} · {s.label}</span>
              <h3 className="sx-page" style={{ fontSize: 22, marginTop: 2 }}>{s.label}</h3>
            </div>
            <s.Comp />
          </section>
        ))}
      </div>
    </div>
  );

  return (
    <StudioCtx.Provider value={{ motion: ml, forced: null }}>
      <section style={{ marginTop: 56 }}>
        <div style={{ marginBottom: 14 }}>
          <p className="text-[13px] font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--fg-accent)" }}>Laboratory</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight" style={{ color: "var(--agent-text-primary)" }}>Controls, components &amp; micro-interactions</h2>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed" style={{ color: "var(--agent-text-secondary)" }}>
            The proposed canonical TSP component system, consolidating everything the earlier labs established. Real, interactive
            components built on the codebase&rsquo;s own primitives and motion tokens — press them, interrupt them, complete a sequence.
            Nothing here touches production; see the decision register for what&rsquo;s proposed versus recommended for retention.
          </p>
        </div>

        {/* global controls */}
        <div className="sx-controls" style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 18 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span className="sx-cap" style={{ marginRight: 2 }}>Theme</span>
            <div className="sx-cgroup"><Seg on={theme === "light"} onClick={() => setTheme("light")}>Light</Seg><Seg on={theme === "dark"} onClick={() => setTheme("dark")}>Dark</Seg></div>
            <span className="sx-cap" style={{ marginLeft: 6 }}>Primary</span>
            <div className="sx-cgroup"><Seg on={accent === "neutral"} onClick={() => setAccent("neutral")}>Neutral ink</Seg><Seg on={accent === "coral"} onClick={() => setAccent("coral")}>Accessible coral</Seg></div>
            <span className="sx-cap" style={{ marginLeft: 6 }}>Density</span>
            <div className="sx-cgroup">{(["compact", "balanced", "comfortable"] as Density[]).map((d) => <Seg key={d} on={density === d} onClick={() => setDensity(d)}>{d[0].toUpperCase() + d.slice(1)}</Seg>)}</div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span className="sx-cap" style={{ marginRight: 2 }}>Material</span>
            <div className="sx-cgroup"><Seg on={glass === "full"} onClick={() => setGlass("full")}>Full glass</Seg><Seg on={glass === "reduced"} onClick={() => setGlass("reduced")}>Reduced</Seg></div>
            <span className="sx-cap" style={{ marginLeft: 6 }}>Motion</span>
            <div className="sx-cgroup"><Seg on={!reduceMotion} onClick={() => setReduceMotion(false)}>Full</Seg><Seg on={reduceMotion} onClick={() => setReduceMotion(true)}>Reduced</Seg></div>
            <span className="sx-cap" style={{ marginLeft: 6 }}>Viewport</span>
            <div className="sx-cgroup"><Seg on={!mobile} onClick={() => setMobile(false)}>Desktop</Seg><Seg on={mobile} onClick={() => setMobile(true)}>Mobile</Seg></div>
            <button className="sx-ctl" onClick={() => setFs(true)}><CornersOut size={14} /> Fullscreen</button>
            <button className="sx-ctl" onClick={() => { setTheme("light"); setDensity("balanced"); setAccent("neutral"); setGlass("full"); setReduceMotion(false); setMobile(false); }}><ArrowCounterClockwise size={14} /> Reset</button>
          </div>
        </div>

        <div {...scopeProps}>{Body}</div>

        {fs && (
          <div {...scopeProps} className="sx sx-fs" style={{ ...scopeProps.style, padding: mobile ? 16 : "32px 28px" }}>
            <button className="sx-ctl" onClick={() => setFs(false)} style={{ position: "fixed", top: 16, right: 16, zIndex: 210 }}><X size={14} /> Close</button>
            <div style={{ maxWidth: 1180, margin: "0 auto" }}>{Body}</div>
          </div>
        )}
      </section>
    </StudioCtx.Provider>
  );
}

function Seg({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button className={`sx-cseg ${on ? "on" : ""}`} onClick={onClick}>{children}</button>;
}
