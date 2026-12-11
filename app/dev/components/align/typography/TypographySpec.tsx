"use client";

// TypographySpec — the read-only, agreed typography STANDARD. No comparison, no
// adjustable values, no feedback or approval controls: the finished specification.
// Values come from the single source (the manifest); the live component library
// consumes the same values, so nothing is duplicated. To deliberately revise the
// standard, the editable workspace remains at ?edit=1.

import { useEffect, useState } from "react";
import { TYPO_TOKENS, TYPO_SECTIONS, TYPO_RULES, TYPO_MANIFEST_VERSION, type TypoRole } from "./manifest";

const VAL: Record<string, string> = Object.fromEntries(TYPO_TOKENS.map((t) => [t.var, t.proposed]));

export function TypographySpec({ embeddedTheme }: { embeddedTheme?: "sunset" | "dark" } = {}) {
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
          <div className="da-eyebrow">Design standard · Typography</div>
          <h1 className="da-title">Typography &amp; hierarchy</h1>
          <p className="da-sub">The agreed typographic standard for TSP. These roles and values govern the typography of every component and, in time, every page. Read-only.</p>
          <div className="da-ver">Agreed · {TYPO_MANIFEST_VERSION} · Geist Sans + Geist Mono</div>
        </div>

        <div className="da-controls">
          <span className="da-lbl">Theme</span>
          <Seg value={theme} onChange={(v) => setTheme(v as "sunset" | "dark")} options={[["sunset", "Light"], ["dark", "Dark"]]} />
        </div>

        {TYPO_SECTIONS.map((sec) => (
          <section className="da-section" key={sec.id}>
            <div className="da-section-h">
              <div><div className="da-section-name">{sec.title}</div><p className="da-section-blurb">{sec.blurb}</p></div>
            </div>
            <div className="da-body">
              {sec.roles.map((r) => <RoleRow key={r.name} r={r} />)}
            </div>
          </section>
        ))}

        <div className="da-rules">
          <h3>Usage rules &amp; prohibited usage</h3>
          {TYPO_RULES.map(([k, v]) => <div className="da-rule" key={k}><b>{k}</b><span>{v}</span></div>)}
        </div>

        <div className="da-rules">
          <h3>Responsive behaviour &amp; permitted exceptions</h3>
          <div className="da-rule"><b>Mobile input floor</b><span>Field values stay at a 16px minimum on mobile to prevent iOS zoom, even where the role is smaller.</span></div>
          <div className="da-rule"><b>Fluid headings</b><span>The scale is fixed by role; headings do not fluidly resize. Long single-line identifiers (addresses, names) ellipsise; multi-line content wraps and clamps.</span></div>
          <div className="da-rule"><b>OpenDyslexic</b><span>The accessibility font override is a permitted exception to the family rule.</span></div>
          <div className="da-rule"><b>10px overline</b><span>10px is permitted only for non-essential overline chrome; 11px is the content floor.</span></div>
        </div>
      </div>
    </div>
  );
}

function RoleRow({ r }: { r: TypoRole }) {
  const size = VAL[r.size] ?? "14px";
  const weight = VAL[r.weight] ?? "400";
  const line = VAL[r.line] ?? "1.5";
  const tracking = VAL[r.tracking] ?? "0";
  return (
    <div className="spec-role">
      <div className="spec-specimen" style={{ fontSize: size, fontWeight: weight as unknown as number, lineHeight: line, letterSpacing: tracking, fontVariantNumeric: r.numeric ? "tabular-nums lining-nums" : undefined }}>
        {r.numeric ? "1,234,567 · £625,000" : r.name}
      </div>
      <div className="spec-meta">
        <div className="spec-name">{r.name}</div>
        <div className="spec-vals">{size} · {weight} · {line} · {tracking}{r.numeric ? " · tabular" : ""}</div>
        <div className="spec-use"><b>Use</b> {r.use}</div>
        <div className="spec-use spec-avoid"><b>Avoid</b> {r.avoid}</div>
      </div>
    </div>
  );
}

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return <div className="da-seg">{options.map(([v, l]) => <button key={v} data-on={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
