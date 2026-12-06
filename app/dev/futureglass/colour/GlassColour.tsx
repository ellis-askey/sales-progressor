"use client";

// GlassColour.tsx — section 9. How the palette behaves on translucent glass over
// very different backdrops: light, dark, warm, cool, a property-photo-like wash
// and busy content. Each glass card carries the same payload — text hierarchy, a
// semantic state and a primary action — so legibility is directly comparable. The
// reduced-effects rendering (parent data-glass="reduced") is the CSS-fallback
// path, kept visually coherent with the full material.

import { SEM, Icon } from "./sem";

const BACKS: { id: string; label: string; bg: string; busy?: boolean }[] = [
  { id: "light", label: "Light background", bg: "var(--cc-canvas)" },
  { id: "dark", label: "Deep background", bg: "#101014" },
  { id: "warm", label: "Warm backdrop", bg: "linear-gradient(135deg, #ffd8a8, #ff9f6b 55%, #e8605a)" },
  { id: "cool", label: "Cool backdrop", bg: "linear-gradient(135deg, #a8c6ff, #6b8bff 55%, #6a5ae0)" },
  { id: "photo", label: "Property photo", bg: "linear-gradient(120deg, #cfd8e3 0%, #9fb3c8 30%, #6b7f94 55%, #3a4656 100%)" },
  { id: "busy", label: "Complex content", bg: "repeating-linear-gradient(45deg, #2b3a55 0 14px, #3a4e73 14px 28px), radial-gradient(circle at 70% 30%, #ff8a5c, transparent 40%)" },
];

export function GlassColour() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-group)" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
        {BACKS.map((b) => (
          <div key={b.id}>
            <div className="cc-meta" style={{ marginBottom: 8 }}>{b.label}</div>
            <div style={{ borderRadius: 18, padding: 20, background: b.bg }}>
              {/* on a busy/photo/dark backdrop the glass carries its own gentle
                  scrim via its fill opacity; on-dark text keeps a faint shadow */}
              <div className="cc-glass" style={{ padding: "var(--sp-card)" }}>
                <div className={b.busy || b.id === "dark" || b.id === "photo" ? "cc-glass-oncontent" : ""}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
                    <span className="cc-card">14 Maple Court</span>
                    <span className="cc-status" style={{ color: SEM.ok.fg }}><Icon kind={SEM.ok.icon} size={13} /> On track</span>
                  </div>
                  <p className="cc-secondary" style={{ marginTop: "var(--sp-text)" }}>Chelmsford, Essex. At exchange.</p>
                  <div style={{ marginTop: "var(--sp-related)", display: "flex", gap: 8 }}>
                    <button className="cc-btn cc-t-glass" style={{ height: 30 }}>Send update</button>
                    <button className="cc-btn-sec" style={{ height: 30 }}>Open</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="cc-surface" style={{ padding: "var(--sp-card)" }}>
        <h4 className="cc-section" style={{ marginBottom: "var(--sp-related)", fontSize: 16 }}>What glass asks of colour</h4>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "var(--sp-group)" }}>
          {[
            ["Controlled opacity, not more blur", "The fill carries a fraction more white (light) or dark (deep) so text always has a consistent ground — rather than cranking blur, which muddies the content behind."],
            ["Adaptive foreground on dark", "Over deep or busy backdrops, text drops to the on-dark label tokens and keeps a 1px text-shadow so it clears bright regions of the photo. Production already ships these --label-*-on-dark tokens."],
            ["Hover carries no colour", "A hover wash on glass must be a near-neutral white/black — a tinted hover bleeds the backdrop through and the control turns pink or green."],
            ["Semantic colours stay legible", "On glass, semantic meaning leads with the icon and label; the tinted surface is dropped, because a translucent tint over a translucent surface loses its hue."],
            ["Fallback stays coherent", "Switch the lab to reduced effects: the glass becomes a solid surface with the same tokens, so the colour system reads identically without the blur."],
          ].map(([t, d]) => (
            <div key={t}>
              <div className="cc-body" style={{ fontWeight: 550 }}>{t}</div>
              <p className="cc-tok-use" style={{ marginTop: 3 }}>{d}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
