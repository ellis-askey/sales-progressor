"use client";

// Vocabulary.tsx — the proposed canonical colour roles, grouped. Each role shows
// its live colour (which tracks the selected philosophy + playground), its token
// name, what it's for and — where it matters — where NOT to use it. This is the
// "complete colour vocabulary" (section 5).

import { TEXT_ROLES, SURFACE_ROLES, INTERACTIVE_ROLES, SEMANTIC_ROLES, type Swatch } from "./colour-data";
import { SEM, Icon, type SemKey } from "./sem";

function Use({ s }: { s: Swatch }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <span className="cc-body" style={{ fontWeight: 500 }}>{s.label}</span>
        <span className="cc-tok">{s.tok}</span>
      </div>
      <p className="cc-tok-use" style={{ marginTop: 2 }}>{s.use}{s.not ? <> <span style={{ color: "var(--cc-err)" }}>{s.not}</span></> : null}</p>
    </div>
  );
}

export function Vocabulary() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "var(--sp-section) var(--sp-gutter)" }}>
      {/* TEXT — rendered as real text on the surface, not swatches */}
      <section>
        <h4 className="cc-section" style={{ marginBottom: "var(--sp-related)" }}>Text</h4>
        <div className="cc-surface" style={{ padding: "var(--sp-card)", display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
          {TEXT_ROLES.map((s) => (
            <div key={s.tok} style={{ display: "grid", gridTemplateColumns: "118px 1fr", gap: 14, alignItems: "baseline" }}>
              <span style={{ color: s.tok === "--cc-inverse" ? undefined : `var(${s.tok})`, fontWeight: 500, fontSize: 14,
                ...(s.tok === "--cc-inverse" ? { color: "var(--cc-inverse)", background: "var(--cc-text)", padding: "2px 8px", borderRadius: 6, justifySelf: "start" } : {}),
                ...(s.tok === "--cc-link" || s.tok === "--cc-interactive" ? { textDecoration: s.tok === "--cc-link" ? "none" : undefined } : {}) }}>
                {s.label}
              </span>
              <Use s={s} />
            </div>
          ))}
        </div>
      </section>

      {/* SURFACES — swatches showing the actual surface tone/elevation */}
      <section>
        <h4 className="cc-section" style={{ marginBottom: "var(--sp-related)" }}>Surfaces</h4>
        <div className="cc-surface" style={{ padding: "var(--sp-card)", display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
          {SURFACE_ROLES.map((s) => (
            <div key={s.tok} style={{ display: "grid", gridTemplateColumns: "72px 1fr", gap: 14, alignItems: "center" }}>
              <span className="cc-swatch" style={{
                background: s.tok === "--cc-glass" ? "var(--cc-glass-fill)" : s.tok === "--cc-scrim" ? "var(--cc-scrim)" : `var(${s.tok})`,
                borderColor: s.tok === "--cc-glass" ? "var(--cc-glass-border)" : "var(--cc-hair)",
                height: 40,
                ...(s.tok === "--cc-raised" ? { boxShadow: "0 1px 2px rgba(0,0,0,0.06), 0 6px 16px rgba(17,20,24,0.1)" } : {}),
              }} />
              <Use s={s} />
            </div>
          ))}
        </div>
      </section>

      {/* INTERACTIVE */}
      <section>
        <h4 className="cc-section" style={{ marginBottom: "var(--sp-related)" }}>Interactive</h4>
        <div className="cc-surface" style={{ padding: "var(--sp-card)", display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
          {INTERACTIVE_ROLES.map((s) => {
            const sw = s.tok === "--cc-btn-quiet" ? "var(--cc-text-2)" : s.tok === "--cc-hover" ? "var(--cc-hover)" : s.tok === "--cc-selected" ? "var(--cc-selected)" : `var(${s.tok})`;
            return (
              <div key={s.tok + s.label} style={{ display: "grid", gridTemplateColumns: "72px 1fr", gap: 14, alignItems: "center" }}>
                <span className="cc-swatch" style={{ background: sw, height: 40, borderColor: "var(--cc-hair)" }} />
                <Use s={s} />
              </div>
            );
          })}
        </div>
      </section>

      {/* SEMANTIC — coordinated fg / bg / border / icon per role */}
      <section>
        <h4 className="cc-section" style={{ marginBottom: "var(--sp-related)" }}>Semantic</h4>
        <div className="cc-surface" style={{ padding: "var(--sp-card)", display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
          {SEMANTIC_ROLES.map((s) => {
            const m = SEM[s.tok as SemKey];
            return (
              <div key={s.tok} style={{ display: "grid", gridTemplateColumns: "118px 1fr", gap: 14, alignItems: "center" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: m.fg, background: m.bg, border: `1px solid ${m.bd}`, borderRadius: 8, padding: "4px 9px", fontSize: 12.5, fontWeight: 600, justifySelf: "start" }}>
                  <Icon kind={m.icon} size={13} /> {s.label}
                </span>
                <div style={{ minWidth: 0 }}>
                  <span className="cc-tok">--cc-{s.tok} · -bg · -bd</span>
                  <p className="cc-tok-use" style={{ marginTop: 2 }}>{s.use}</p>
                </div>
              </div>
            );
          })}
          <p className="cc-tok-use" style={{ marginTop: 4, color: "var(--cc-text-3)" }}>
            Each role carries a coordinated foreground, tinted surface, border and icon. Use the lightest treatment that reads — a coloured foreground and an icon is usually enough; the tinted surface is for when a whole region must be marked.
          </p>
        </div>
      </section>
    </div>
  );
}
