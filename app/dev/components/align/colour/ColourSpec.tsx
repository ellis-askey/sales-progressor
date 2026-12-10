"use client";

// ColourSpec — the read-only, agreed Colour & Semantic States STANDARD. No
// comparison, adjustable values, feedback or approval controls. Values come from the
// single source (the colour manifest); the component library and the compliance
// checker consume the same values, so nothing is duplicated. The editable workspace
// remains at ?edit=1 to deliberately revise the standard in future.

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { COLOUR_TOKENS, COLOUR_SECTIONS, STATUS_MAP, COLOUR_RULES, COLOUR_MANIFEST_VERSION, type ColourToken } from "./manifest";
import { applyAgreedTokens, type Theme } from "../standards";

const group = (g: string) => COLOUR_TOKENS.filter((t) => t.group === g);
const SEM_FAMILIES = ["success", "warning", "danger", "info", "progress", "hold", "pending", "attention"];
const ROLE_COLOUR: Record<string, string> = {
  ok: "--agent-success", warn: "--agent-warning", err: "--agent-danger", info: "--agent-info",
  progress: "--agent-progress", hold: "--agent-hold", pending: "--agent-pending", attention: "--agent-attention",
  neutral: "--agent-text-muted", categorical: "--agent-vendor-accent",
};

export function ColourSpec({ embeddedTheme }: { embeddedTheme?: "sunset" | "dark" } = {}) {
  const [localTheme, setTheme] = useState<Theme>("sunset");
  const theme = embeddedTheme ?? localTheme;
  const agreed = useMemo<CSSProperties>(() => applyAgreedTokens(theme) as CSSProperties, [theme]);

  useEffect(() => {
    if (embeddedTheme) return;
    const el = document.documentElement; const p = el.getAttribute("data-theme");
    el.setAttribute("data-theme", theme); if (theme === "dark") el.setAttribute("data-night", "true"); else el.removeAttribute("data-night");
    return () => { if (p) el.setAttribute("data-theme", p); else el.removeAttribute("data-theme"); el.removeAttribute("data-night"); };
  }, [theme, embeddedTheme]);

  return (
    <div className={embeddedTheme ? undefined : "agent-shell-root"} style={agreed}>
      <div className="da">
        <div className="da-top">
          <div className="da-eyebrow">Design standard · Colour &amp; semantic states</div>
          <h1 className="da-title">Colour &amp; semantic states</h1>
          <p className="da-sub">The agreed colour system for TSP: brand, neutrals, a complete semantic set, interactive states, a definitive status→meaning mapping, feedback, data-viz, and intentional dark equivalents. Neutral ink does the work; coral is the signature; semantics mean one thing everywhere. Read-only.</p>
          <div className="da-ver">Agreed · {COLOUR_MANIFEST_VERSION}</div>
        </div>

        <div className="da-controls">
          <span className="da-lbl">Theme</span>
          <Seg value={theme} onChange={(v) => setTheme(v as Theme)} options={[["sunset", "Light"], ["dark", "Dark"]]} />
          <span className="da-lbl" style={{ marginLeft: 8 }}>Swatches show the agreed light + dark value for every token.</span>
        </div>

        {/* 1 — Brand */}
        <Section title="Brand colours" blurb="Coral is the signature on a short, disciplined list — the active-nav indicator, focus, the brand mark, and coral-ink links — never a fill wash. Primary actions are neutral ink so their label clears AA.">
          <Swatches tokens={group("Brand")} theme={theme} />
          <div className="spec-demo">
            <button className="agent-btn agent-btn-primary agent-btn-md">Send update</button>
            <button className="agent-btn agent-btn-md">Secondary</button>
            <button className="agent-btn agent-btn-md" style={{ border: 0, background: "transparent" }}>Ghost</button>
            <a href="#" className="lib-coral-link" onClick={(e) => e.preventDefault()}>Coral link</a>
            <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 5, fontSize: 13, color: "var(--agent-text-primary)" }}>Active nav<span style={{ height: 2, width: "100%", background: "var(--agent-coral)", borderRadius: 2 }} /></span>
          </div>
          <Rule k="Use" v="Active-nav indicator, focus ring, brand mark, coral-ink links. One coral moment per screen." />
          <Rule k="Prohibited" v="White-on-coral fills (≈2.4:1, fails AA). Coral as a primary button fill, or on every link/icon. Ink the button; coral-ink the text." />
        </Section>

        {/* 2 — Neutral hierarchy */}
        <Section title="Neutral hierarchy" blurb="The warm-neutral ink ramp does most of the work. Hierarchy comes from this ramp, not from colour.">
          <Swatches tokens={group("Neutral · text")} theme={theme} />
          <Swatches tokens={group("Neutral · surface")} theme={theme} />
          <Swatches tokens={group("Neutral · border")} theme={theme} />
          <Rule k="Use" v="Primary → secondary → tertiary → muted for text; disabled vs placeholder are distinct roles; a coherent surface + border ladder." />
          <Rule k="Prohibited" v="Hardcoded white/slate surfaces that don't invert in dark; using disabled grey as ordinary low-priority text." />
        </Section>

        {/* 3 — Semantic families */}
        <Section title="Semantic colour families" blurb="A complete, coordinated set — success, warning, danger, info, plus progress, hold, pending, attention — each with foreground, subtle tint and border, in both themes. One meaning everywhere.">
          <div className="spec-fam">
            {SEM_FAMILIES.map((f) => <FamilyPill key={f} family={f} />)}
          </div>
          <Swatches tokens={COLOUR_TOKENS.filter((t) => t.group.startsWith("Semantic"))} theme={theme} />
          {sectionById("semantic")?.roles.map((r) => <Rule key={r.name} k={r.name} v={`${r.communicates} — use: ${r.use} Avoid: ${r.avoid}`} />)}
        </Section>

        {/* 4 — Interactive states */}
        <Section title="Interactive states" blurb="Colour behaviour across controls for every state. Selected, focused and successful stay meaningfully distinct.">
          {sectionById("states")?.roles.map((r) => <Rule key={r.name} k={r.name} v={`${r.communicates} — use: ${r.use} Avoid: ${r.avoid}`} />)}
        </Section>

        {/* 5 — Operational status mappings */}
        <Section title="Operational status mappings" blurb="Every operational status mapped to one semantic role, resolving today's contradictions. Categorical distinctions (party, stage band) stay categorical.">
          <StatusTable />
        </Section>

        {/* 6 — Feedback & notifications */}
        <Section title="Feedback &amp; notifications" blurb="Pills, inline validation, alerts, toasts and notification indicators — bordered, never a wash, always backed by an icon + label.">
          {sectionById("feedback")?.roles.map((r) => <Rule key={r.name} k={r.name} v={`${r.communicates} — use: ${r.use} Avoid: ${r.avoid}`} />)}
        </Section>

        {/* 7 — Data visualisation */}
        <Section title="Data visualisation" blurb="A categorical palette distinct from the semantic set, so a chart category never reads as success, failure or risk. Trends use success/danger deliberately.">
          <Swatches tokens={group("Categorical")} theme={theme} />
          {sectionById("dataviz")?.roles.map((r) => <Rule key={r.name} k={r.name} v={`${r.communicates} — use: ${r.use} Avoid: ${r.avoid}`} />)}
        </Section>

        {/* 8 — Light & dark */}
        <Section title="Light &amp; dark mode" blurb="Every role has an intentional dark reading — lifted, gently desaturated foregrounds AND real dark tints/borders (not an inherited light value). The swatches above list both readings for every token; toggle the theme to view them live.">
          <Rule k="Dark foregrounds" v="success #34D399 · warning #FBBF24 · danger #F87171 · info #60A5FA · progress #35C9C9 · hold #C9A978 · pending #9AA0A8 · attention #FF9276." />
          <Rule k="Dark Future Glass controls" v="Disclosure bars, unchecked checkbox marks and neutral filter pills borrow the graphite secondary control ramp. Coral remains the selection and focus colour. Informational blue remains semantic." />
          <Rule k="Dark tints" v="Semantic *-bg / *-border have real dark readings (they no longer inherit the light value)." />
        </Section>

        {/* 9 — Accessibility */}
        <Section title="Accessibility" blurb="Compliance is the floor, not the target. Meaning is never carried by colour alone.">
          <Rule k="Text contrast" v="Every text pair ≥ 4.5:1 (3:1 for large/non-text), both themes. This is auto-enforced in the component library below." />
          <Rule k="White-on-coral" v="Prohibited (≈2.4:1). Primary actions are neutral ink; coral-as-text uses coral-ink (#C0371B light / #FF9276 dark), which passes." />
          <Rule k="Not colour alone" v="Every semantic colour is backed by a label and usually an icon (WCAG 1.4.1). A bare coloured dot is never the only signal." />
        </Section>

        {/* Rules + exceptions */}
        <div className="da-rules">
          <h3>Colour rules &amp; prohibited usage</h3>
          {COLOUR_RULES.map(([k, v]) => <div className="da-rule" key={k}><b>{k}</b><span>{v}</span></div>)}
        </div>
        <div className="da-rules">
          <h3>Permitted exceptions</h3>
          <div className="da-rule"><b>Agency brand colour</b><span>An agency's configured brand colour replaces coral via the brand-theme engine; the semantic set and neutrals do not change.</span></div>
          <div className="da-rule"><b>Portalled surfaces</b><span>Toasts and portal content that render outside the shell re-declare their text tokens inline — a known, contained exception.</span></div>
          <div className="da-rule"><b>Command Centre</b><span>The superadmin Command Centre keeps its own dark utilitarian palette, out of scope for this standard.</span></div>
          <div className="da-rule"><b>WebGL legends</b><span>Map/canvas layers that can't read CSS variables use the resolved brand hex as a documented fallback.</span></div>
        </div>
      </div>
    </div>
  );
}

function sectionById(id: string) { return COLOUR_SECTIONS.find((s) => s.id === id); }

function Section({ title, blurb, children }: { title: string; blurb: string; children: React.ReactNode }) {
  return (
    <section className="da-section">
      <div className="da-section-h"><div><div className="da-section-name" dangerouslySetInnerHTML={{ __html: title }} /><p className="da-section-blurb">{blurb}</p></div></div>
      <div className="da-body">{children}</div>
    </section>
  );
}

function Swatches({ tokens, theme }: { tokens: ColourToken[]; theme: Theme }) {
  if (!tokens.length) return null;
  return (
    <div className="spec-sw-grid">
      {tokens.map((t) => {
        const chip = theme === "dark" ? t.propDark : t.propLight;
        return (
          <div className="spec-sw" key={t.var}>
            <span className="spec-sw-chip" style={{ background: chip === "—" ? "transparent" : chip, border: chip === "—" ? "1px dashed var(--agent-border-strong)" : undefined }} />
            <div style={{ minWidth: 0 }}>
              <div className="spec-sw-name">{t.label}{t.isNew ? " ·new" : ""}</div>
              <code className="spec-sw-var">{t.var}</code>
              <div className="spec-sw-vals">L {t.propLight} · D {t.propDark}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function FamilyPill({ family }: { family: string }) {
  const v = `--agent-${family}`;
  const label = family[0].toUpperCase() + family.slice(1);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 24, padding: "0 11px", borderRadius: 999, fontSize: "var(--agent-text-micro)", fontWeight: 500, color: `var(${v})`, background: `color-mix(in srgb, var(${v}) 12%, transparent)`, border: `1px solid color-mix(in srgb, var(${v}) 32%, transparent)` }}>
      <span style={{ width: 6, height: 6, borderRadius: 999, background: `var(${v})` }} />{label}
    </span>
  );
}

function StatusTable() {
  const families = [...new Set(STATUS_MAP.map((r) => r.family))];
  return (
    <div className="cc2-statuswrap">
      <table className="cc2-status">
        <thead><tr><th>Status</th><th>Role</th><th>Resolves</th></tr></thead>
        <tbody>
          {families.flatMap((fam) => [
            <tr key={fam} className="cc2-fam"><td colSpan={3}>{fam}</td></tr>,
            ...STATUS_MAP.filter((r) => r.family === fam).map((r) => (
              <tr key={fam + r.status}>
                <td><b>{r.status}</b></td>
                <td><span className="cc2-role" style={{ color: `var(${ROLE_COLOUR[r.role] ?? "--agent-text-secondary"})` }}><span style={{ width: 7, height: 7, borderRadius: 999, background: `var(${ROLE_COLOUR[r.role] ?? "--agent-text-muted"})`, display: "inline-block" }} />{r.role}</span></td>
                <td className="cc2-note">{r.note ?? ""}</td>
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  );
}

function Rule({ k, v }: { k: string; v: string }) {
  return <div className="da-rule" style={{ gridTemplateColumns: "160px 1fr" }}><b>{k}</b><span>{v}</span></div>;
}

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return <div className="da-seg">{options.map(([v, l]) => <button key={v} data-on={value === v} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
