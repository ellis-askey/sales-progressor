"use client";

// DimensionsSpec — the read-only, agreed Dimensions & Responsiveness STANDARD.
// One breakpoint system (shared with Tailwind), a three-level model, and
// container-aware components. Values come from the single source (manifest.ts).

import { useEffect, useState } from "react";
import { BREAKPOINTS, CONTAINER_TIERS, DIMENSIONS_RULES, HUB_COMPOSITION, DIMENSIONS_MANIFEST_VERSION } from "./manifest";

export function DimensionsSpec({ embeddedTheme }: { embeddedTheme?: "sunset" | "dark" } = {}) {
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
          <div className="da-eyebrow">Design standard · Dimensions &amp; responsiveness</div>
          <h1 className="da-title">Dimensions &amp; responsiveness</h1>
          <p className="da-sub">Assess more than containment. As content width grows, consider fluid sizing, stacking, workspace recomposition or contextual disclosure. Add adjacent context when it helps users work. Preserve comfortable reading measures where a narrow composition is appropriate.</p>
          <p className="da-sub">One breakpoint system, three levels — application, composition, component. Components respond to their own available width, not just the viewport, so a narrow column always looks deliberately designed. Reflow, never shrink. Read-only.</p>
          <div className="da-ver">Agreed · {DIMENSIONS_MANIFEST_VERSION}</div>
        </div>

        <div className="da-controls">
          <span className="da-lbl">Theme</span>
          <Seg value={theme} onChange={(v) => setTheme(v as "sunset" | "dark")} options={[["sunset", "Light"], ["dark", "Dark"]]} />
        </div>

        <section className="da-section">
          <div className="da-section-h"><div><div className="da-section-name">Application breakpoints (shell chrome)</div><p className="da-section-blurb">The one viewport scale — matched to Tailwind&rsquo;s defaults plus 3xl, so there is never a second conflicting system. These size the shell; content inside a column uses container queries.</p></div></div>
          <div className="da-body">
            {BREAKPOINTS.map((b) => (
              <div className="spec-role" key={b.id} style={{ gridTemplateColumns: "150px 1fr", alignItems: "baseline" }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                  <span className="spec-name" style={{ width: 54 }}>{b.id}</span>
                  <span className="spec-vals">{b.range}</span>
                </div>
                <div className="spec-meta"><div className="spec-use">{b.intent}</div></div>
              </div>
            ))}
          </div>
        </section>

        <section className="da-section">
          <div className="da-section-h"><div><div className="da-section-name">Component container tiers</div><p className="da-section-blurb">A card reflows by its OWN width. The same card is wide on a roomy screen and stacked in a narrow column — on the same page, at the same time.</p></div></div>
          <div className="da-body">
            {CONTAINER_TIERS.map((t) => (
              <div className="spec-role" key={t.id} style={{ gridTemplateColumns: "150px 1fr", alignItems: "baseline" }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                  <span className="spec-name" style={{ width: 54 }}>{t.id}</span>
                  <span className="spec-vals">{t.range}</span>
                </div>
                <div className="spec-meta"><div className="spec-use">{t.behaviour}</div></div>
              </div>
            ))}
          </div>
        </section>

        <section className="da-section">
          <div className="da-section-h"><div><div className="da-section-name">Hub composition transition points</div><p className="da-section-blurb">Determined by the workspace container width, not a guessed viewport — so the operational workspace reads as intentionally designed at every size.</p></div></div>
          <div className="da-body">
            {HUB_COMPOSITION.map((h) => (
              <div className="spec-role" key={h.at} style={{ gridTemplateColumns: "190px 1fr", alignItems: "baseline" }}>
                <span className="spec-name">{h.at}</span>
                <div className="spec-meta"><div className="spec-use">{h.layout}</div></div>
              </div>
            ))}
          </div>
        </section>

        <div className="da-rules">
          <h3>Rules</h3>
          {DIMENSIONS_RULES.map((r) => (
            <div className="da-rule" key={r.title}><b>{r.title}</b><span>{r.body}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return <div className="da-seg">{options.map(([v, l]) => <button key={v} data-on={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
