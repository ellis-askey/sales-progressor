"use client";

// SpacingSpec — the read-only, agreed spacing & alignment STANDARD. The named
// semantic scale the whole system spaces by. Values come from the single source
// (standards.ts), consumed by the component library too.

import { useEffect, useState } from "react";
import { SPACING_STEPS } from "../standards";

export function SpacingSpec({ embeddedTheme }: { embeddedTheme?: "sunset" | "dark" } = {}) {
  const [localTheme, setTheme] = useState<"sunset" | "dark">("sunset");
  const theme = embeddedTheme ?? localTheme;
  useEffect(() => {
    if (embeddedTheme) return;
    const el = document.documentElement; const p = el.getAttribute("data-theme");
    el.setAttribute("data-theme", theme);
    return () => { if (p) el.setAttribute("data-theme", p); else el.removeAttribute("data-theme"); };
  }, [theme, embeddedTheme]);

  return (
    <div className={embeddedTheme ? undefined : "agent-shell-root"}>
      <div className="da">
        <div className="da-top">
          <div className="da-eyebrow">Design standard · Spacing &amp; alignment</div>
          <h1 className="da-title">Spacing &amp; alignment</h1>
          <p className="da-sub">The agreed semantic spacing scale for TSP. Space by named relationship, not by arbitrary pixels — grouping comes from proximity and alignment, not from drawing a container around everything. Read-only.</p>
          <div className="da-ver">Agreed · a semantic scale with a single density multiplier</div>
        </div>

        <div className="da-controls">
          <span className="da-lbl">Theme</span>
          <Seg value={theme} onChange={(v) => setTheme(v as "sunset" | "dark")} options={[["sunset", "Light"], ["dark", "Dark"]]} />
        </div>

        <section className="da-section">
          <div className="da-section-h"><div><div className="da-section-name">The scale</div><p className="da-section-blurb">Eight named steps. Each has one meaning; use the step whose relationship matches, never a one-off value.</p></div></div>
          <div className="da-body">
            {SPACING_STEPS.map((s) => (
              <div className="spec-role" key={s.name} style={{ gridTemplateColumns: "120px 1fr", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <span className="spec-name" style={{ width: 58 }}>{s.name}</span>
                  <span style={{ height: 12, width: s.px * 4, maxWidth: 220, background: "var(--agent-coral)", borderRadius: 3 }} />
                </div>
                <div className="spec-meta">
                  <div className="spec-vals">{s.px}px</div>
                  <div className="spec-use">{s.use}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="da-rules">
          <h3>Usage rules &amp; prohibited usage</h3>
          <div className="da-rule"><b>Named steps only</b><span>Use a named step whose meaning matches the relationship. No arbitrary pixel spacing outside the scale.</span></div>
          <div className="da-rule"><b>Group by proximity</b><span>Create groups with proximity + alignment, not by wrapping everything in a bordered container.</span></div>
          <div className="da-rule"><b>Density presets</b><span>Compact / balanced / comfortable rescale a single multiplier; relationships hold their proportions.</span></div>
          <div className="da-rule"><b>Alignment</b><span>Align to a consistent optical grid; right-align tabular figures so columns line up.</span></div>
        </div>

        <div className="da-rules">
          <h3>Responsive behaviour &amp; permitted exceptions</h3>
          <div className="da-rule"><b>Narrow viewports</b><span>Section and gutter steps may step down one level on narrow viewports; the smaller relational steps are preserved.</span></div>
          <div className="da-rule"><b>Touch targets</b><span>Interactive controls keep a 44px minimum touch target regardless of the visual spacing.</span></div>
        </div>
      </div>
    </div>
  );
}

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return <div className="da-seg">{options.map(([v, l]) => <button key={v} data-on={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
