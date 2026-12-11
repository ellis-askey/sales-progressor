"use client";

// IconographySpec — one considered, comprehensive iconography STANDARD, presented in
// the format that becomes the permanent rules page. Reuses the REAL brand mark, the
// REAL searchable icon catalogue, and real Phosphor glyphs. One overall approval + an
// optional refinement field (no per-icon approval, no competing families, no sliders).

import { useEffect, useMemo, useState, useTransition, type CSSProperties, type ComponentType } from "react";
import {
  CaretRight, CaretDown, ArrowLeft, MagnifyingGlass, FunnelSimple, Plus, PencilSimple, Check, Trash, X,
  ArrowClockwise, Envelope, ChatCircle, Phone, FileText, Paperclip, House, FolderOpen, User, Users,
  CheckSquare, Flag, LinkSimple, CheckCircle, Warning, WarningCircle, Info, Gear, Eye, CircleNotch,
} from "@phosphor-icons/react";
import { BrandMark } from "@/components/brand/BrandMark";
import { IconCatalog } from "../../_ds/IconCatalog";
import { AUDIT_META } from "../../../icon-lab/data/inventory.generated";
import {
  FAMILY, CROSS_LIBRARY, SIZES, SIZE_RULES, WEIGHTS, WEIGHT_NOTE, SEMANTIC_MAP, SEMANTIC_RULE,
  COLOUR_RULES, A11Y_RULES, BRAND, ICON_CHECKABLE, ICON_JUDGEMENT, ICON_MANIFEST_VERSION,
} from "./manifest";
import { applyAgreedTokens, type Theme } from "../standards";
import { setIconographyDecisionAction } from "@/app/actions/iconography-alignment";

type Rec = { status: string; note?: string } | undefined;

const ICONS: Record<string, ComponentType<{ size?: number; weight?: "regular" | "fill" | "bold" }>> = {
  CaretRight, CaretDown, ArrowLeft, MagnifyingGlass, FunnelSimple, Plus, PencilSimple, Check, Trash, X,
  ArrowClockwise, Envelope, ChatCircle, Phone, FileText, Paperclip, House, FolderOpen, User, Users,
  CheckSquare, Flag, LinkSimple, CheckCircle, Warning, WarningCircle, Info, Gear, Eye, CircleNotch,
};

export function IconographySpec({ decision, embeddedTheme }: { decision: Rec; embeddedTheme?: Theme }) {
  const [localTheme, setTheme] = useState<Theme>("sunset");
  const theme = embeddedTheme ?? localTheme;
  const [rec, setRec] = useState<Rec>(decision);
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();
  const agreed = useMemo<CSSProperties>(() => applyAgreedTokens(theme) as CSSProperties, [theme]);

  useEffect(() => {
    if (embeddedTheme) return;
    const el = document.documentElement; const p = el.getAttribute("data-theme"); const n = el.getAttribute("data-night");
    el.setAttribute("data-theme", theme); if (theme === "dark") el.setAttribute("data-night", "true"); else el.removeAttribute("data-night");
    return () => { if (p) el.setAttribute("data-theme", p); else el.removeAttribute("data-theme"); if (n) el.setAttribute("data-night", n); else el.removeAttribute("data-night"); };
  }, [theme, embeddedTheme]);

  function decide(status: "approved" | "refine") {
    setRec({ status, note });
    startTransition(async () => { await setIconographyDecisionAction({ status, note: note || undefined, version: ICON_MANIFEST_VERSION }).catch(() => {}); });
  }

  return (
    <div className={embeddedTheme ? undefined : "agent-shell-root"} style={agreed}>
      <div className="da">
        <div className="da-top">
          <div className="da-eyebrow">Design standard · Iconography</div>
          <h1 className="da-title">Iconography</h1>
          <p className="da-sub">One considered icon standard for TSP: Phosphor as the single family, a semantic sizing + weight system, a definitive icon→purpose mapping, colour, alignment and accessibility rules, and the complete searchable catalogue. Recovered from the real audit ({AUDIT_META.uniqueLibraryIcons} unique icons · {AUDIT_META.phosphor} Phosphor · {AUDIT_META.lucide} Lucide · ~{AUDIT_META.approxUsages} usages).</p>
          <div className="da-ver">{embeddedTheme ? "Agreed standard" : "Proposed"} · {ICON_MANIFEST_VERSION}</div>
        </div>

        <div className="da-controls">
          <span className="da-lbl">Theme</span>
          <Seg value={theme} onChange={(v) => setTheme(v as Theme)} options={[["sunset", "Light"], ["dark", "Dark"]]} />
        </div>

        {/* 1 — Brand identity */}
        <Section title="Brand identity" blurb="The canonical TSP mark and lockup — preserved exactly, never redrawn or recoloured.">
          <div className="ico-brand">
            <div className="ico-brand-row">
              {[64, 44, 38, 32].map((s) => <div key={s} style={{ textAlign: "center" }}><BrandMark size={s} /><div className="ico-cap">{s}px</div></div>)}
            </div>
            <div className="ico-lockup">
              <BrandMark size={38} />
              <div style={{ display: "flex", flexDirection: "column", marginLeft: 10 }}>
                <span style={{ fontSize: 20, fontWeight: 800, color: "#FF6B4A", letterSpacing: "0.02em", lineHeight: 1 }}>TSP</span>
                <span style={{ fontSize: 9.5, fontWeight: 700, color: "#8A7A72", letterSpacing: "0.14em", marginTop: 3 }}>SALES PROGRESSOR</span>
              </div>
            </div>
          </div>
          <code className="ico-src">{BRAND.markSource}</code>
          {BRAND.rules.map(([k, v]) => <Rule key={k} k={k} v={v} />)}
        </Section>

        {/* 2 — Family */}
        <Section title="Recommended family — Phosphor" blurb={FAMILY.rationale}>
          <table className="da-roles"><thead><tr><th>Current (Lucide / mixed)</th><th>Canonical (Phosphor)</th><th>Purpose</th></tr></thead>
            <tbody>{CROSS_LIBRARY.map((s) => <tr key={s.from}><td>{s.from}</td><td><b>{s.to}</b></td><td>{s.purpose}</td></tr>)}</tbody>
          </table>
          <Rule k="Exceptions" v={FAMILY.exceptions} />
        </Section>

        {/* 3 — Sizing */}
        <Section title="Icon sizing" blurb={SIZE_RULES}>
          <div className="ico-size-row">
            {SIZES.map((s) => (
              <div key={s.role} className="ico-size">
                <House size={s.px} />
                <div className="ico-cap">{s.px}px</div>
                <div className="ico-size-role">{s.role}</div>
              </div>
            ))}
          </div>
          <table className="da-roles"><thead><tr><th>Role</th><th>Size</th><th>Where</th></tr></thead>
            <tbody>{SIZES.map((s) => <tr key={s.role}><td><b>{s.role}</b></td><td style={{ fontVariantNumeric: "tabular-nums" }}>{s.px}px</td><td>{s.where}</td></tr>)}</tbody>
          </table>
        </Section>

        {/* 4 — Weights */}
        <Section title="Icon weights" blurb="Regular is the canonical default; fill marks active, selected and status.">
          <div className="ico-weight-row">
            {(["regular", "fill", "bold"] as const).map((w) => (
              <div key={w} className="ico-weight"><House size={22} weight={w} /><div className="ico-cap">{w}</div></div>
            ))}
          </div>
          <table className="da-roles"><thead><tr><th>State</th><th>Weight</th><th>Note</th></tr></thead>
            <tbody>{WEIGHTS.map((w) => <tr key={w.state}><td><b>{w.state}</b></td><td>{w.weight}</td><td>{w.note}</td></tr>)}</tbody>
          </table>
          <div className="da-reach">{WEIGHT_NOTE}</div>
        </Section>

        {/* 5 — Optical alignment */}
        <Section title="Optical alignment" blurb="Icons are optically centred with text and within controls; icon-to-label spacing uses the agreed spacing tokens. Icon-only controls are centred in a ≥44px target.">
          <div className="ico-align-demos">
            <button className="agent-btn agent-btn-primary agent-btn-md"><Plus size={16} style={{ marginRight: 6, verticalAlign: "-2px" }} />New sale</button>
            <button className="agent-btn agent-btn-md"><FunnelSimple size={16} style={{ marginRight: 6, verticalAlign: "-2px" }} />Filter</button>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "var(--agent-text-body-sm)", color: "var(--agent-text-secondary)" }}><Envelope size={14} />Inline with text</span>
            <button className="agent-btn agent-btn-md" aria-label="Close" style={{ width: 36, height: 36, padding: 0, display: "inline-grid", placeItems: "center" }}><X size={16} weight="bold" /></button>
          </div>
          <Rule k="Centralise corrections" v="Where an asymmetric glyph needs an optical nudge, centralise it in the icon component — never scatter per-component positional offsets." />
        </Section>

        {/* 6 — Semantic usage */}
        <Section title="Semantic usage" blurb={SEMANTIC_RULE}>
          <div className="ico-sem-grid">
            {SEMANTIC_MAP.map((row) => {
              const I = ICONS[row.icon];
              return (
                <div key={row.purpose} className="ico-sem">
                  <span className="ico-sem-glyph">{I ? <I size={18} weight={row.kind === "status" ? "fill" : "regular"} /> : null}</span>
                  <div style={{ minWidth: 0 }}>
                    <div className="ico-sem-purpose">{row.purpose}</div>
                    <div className="ico-sem-meta"><code>{row.icon}</code> <span className={`ico-kind ico-kind-${row.kind}`}>{row.kind}</span></div>
                  </div>
                </div>
              );
            })}
          </div>
        </Section>

        {/* 7 — Colour & interaction */}
        <Section title="Colour &amp; interaction" blurb="Icons inherit colour from their container; semantic states use the agreed colour tokens.">
          <div className="ico-colour-row">
            {([["Default", "var(--agent-text-secondary)", "regular"], ["Active", "var(--agent-coral-deep)", "fill"], ["Disabled", "var(--agent-text-disabled)", "regular"], ["Success", "var(--agent-success)", "fill"], ["Warning", "var(--agent-warning)", "fill"], ["Error", "var(--agent-danger)", "fill"], ["Info", "var(--agent-info)", "regular"]] as const).map(([l, c, w]) => (
              <div key={l} className="ico-colour"><span style={{ color: c }}>{l === "Success" ? <CheckCircle size={20} weight={w} /> : l === "Warning" ? <Warning size={20} weight={w} /> : l === "Error" ? <WarningCircle size={20} weight={w} /> : l === "Info" ? <Info size={20} weight={w} /> : <House size={20} weight={w} />}</span><div className="ico-cap">{l}</div></div>
            ))}
          </div>
          {COLOUR_RULES.map(([k, v]) => <Rule key={k} k={k} v={v} />)}
        </Section>

        {/* 8 — Accessibility */}
        <Section title="Accessibility" blurb="Icons never carry meaning alone; icon-only controls are named and keyboard-operable.">
          {A11Y_RULES.map(([k, v]) => <Rule key={k} k={k} v={v} />)}
        </Section>

        {/* 9 — Catalogue (the real searchable catalogue) */}
        <Section title="Complete searchable catalogue" blurb="The real audited catalogue — every icon, grouped by function, with usage counts and source files. Search by name or area.">
          <IconCatalog theme={theme === "dark" ? "dark" : "light"} />
        </Section>

        {/* Compliance preparation */}
        <div className="da-rules"><h3>Compliance (prepared — enforced once approved)</h3>
          <div className="da-rule"><b>Machine-checkable</b><span>{ICON_CHECKABLE.join(" · ")}</span></div>
          <div className="da-rule"><b>Visual judgement</b><span>{ICON_JUDGEMENT.join(" · ")}</span></div>
        </div>

        {/* One overall approval */}
        {!embeddedTheme && (
        <section className="da-section" data-state={rec?.status === "approved" ? "approved" : undefined}>
          <div className="da-section-h"><div><div className="da-section-name">Approve the iconography standard{rec?.status === "approved" ? <span className="da-badge" style={{ color: "var(--agent-success)", background: "color-mix(in srgb, var(--agent-success) 12%, transparent)", borderColor: "color-mix(in srgb, var(--agent-success) 30%, transparent)" }}>Approved</span> : null}</div><p className="da-section-blurb">One overall approval. On approval this becomes the read-only Iconography specification and the rules feed compliance.</p></div></div>
          <div className="da-body">
            <div className="surf-decide">
              <input className="da-note" placeholder="Optional refinement (saves on a button click)" value={note} onChange={(e) => setNote(e.target.value)} />
              <button className="da-abtn" data-on={rec?.status === "refine" ? "refine" : undefined} disabled={pending} onClick={() => decide("refine")}>Request refinement</button>
              <button className="da-abtn" data-on={rec?.status === "approved" ? "approved" : undefined} disabled={pending} onClick={() => decide("approved")}>Approve</button>
              {rec && <span className="da-saved">saved</span>}
            </div>
          </div>
        </section>
        )}
      </div>
    </div>
  );
}

function Section({ title, blurb, children }: { title: string; blurb: string; children: React.ReactNode }) {
  return (
    <section className="da-section">
      <div className="da-section-h"><div><div className="da-section-name" dangerouslySetInnerHTML={{ __html: title }} /><p className="da-section-blurb">{blurb}</p></div></div>
      <div className="da-body">{children}</div>
    </section>
  );
}
function Rule({ k, v }: { k: string; v: string }) { return <div className="da-rule" style={{ gridTemplateColumns: "180px 1fr" }}><b>{k}</b><span>{v}</span></div>; }
function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return <div className="da-seg">{options.map(([v, l]) => <button key={v} data-on={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
