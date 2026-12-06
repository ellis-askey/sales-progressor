"use client";

// HubPage — the Sales Hub, composed two ways, at realistic page scale. Isolated
// components can look fine yet assemble into a cluttered page; this is the test
// that matters. "current" reproduces today's habits (bordered stat cards, an
// uppercase section label, per-item cards with dot-meta and stage pills). The
// "signature" composition groups by whitespace and alignment, lets figures lead,
// and uses one shared surface and functional status instead of many containers.

import { HUB_ATTENTION, HUB_STATS, HUB_PIPELINE } from "./comp-data";

function Dot({ ok }: { ok?: boolean }) {
  return <span className="cx-dot" style={{ background: ok === false ? "var(--cx-warn)" : "var(--cx-ok)" }} />;
}

/* ── Current ──────────────────────────────────────────────────────────────── */
function CurrentHub() {
  return (
    <div style={{ padding: "var(--sp-gutter)" }}>
      <h2 className="cx-page">Sales Hub</h2>
      <p className="cx-secondary" style={{ marginTop: 4 }}>Everything that needs you this week, all in one place.</p>

      <div style={{ marginTop: "var(--sp-section)", display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
        {HUB_STATS.map((s) => (
          <div key={s.label} className="cx-surface" style={{ padding: 16 }}>
            <div className="cx-num cx-tnum" style={{ fontSize: 28 }}>{s.value}</div>
            <div className="cx-meta" style={{ marginTop: 6 }}>{s.label}</div>
          </div>
        ))}
      </div>

      <h3 className="cx-section" style={{ marginTop: "var(--sp-section)", marginBottom: 12 }}>Needs your attention</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {HUB_ATTENTION.map((it) => (
          <div key={it.address} className="cx-surface" style={{ padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h4 className="cx-card">{it.address}</h4>
              <span style={{ fontSize: 11, fontWeight: 600, color: "var(--cx-fg2)", background: "var(--cx-sunken)", padding: "3px 8px", borderRadius: 999 }}>{it.stage}</span>
            </div>
            <p className="cx-secondary" style={{ marginTop: 6 }}>{it.need}.</p>
            <p className="cx-meta" style={{ marginTop: 8 }}>{it.locality} · {it.when}</p>
            <div className="cx-hair" style={{ marginTop: 12, paddingTop: 12, display: "flex", gap: 8 }}>
              <button className="cx-btn" style={{ height: 30 }}>Reply</button>
              <button className="cx-btn-quiet" style={{ height: 30 }}>Snooze</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Signature ────────────────────────────────────────────────────────────── */
function SignatureHub() {
  return (
    <div style={{ padding: "calc(var(--sp-gutter) + 6px)" }}>
      <h2 className="cx-page">Hub</h2>
      <p className="cx-secondary" style={{ marginTop: "var(--sp-text)" }}>Tuesday 9 December. Seven sales need you today.</p>

      {/* figures lead, grouped by whitespace — no per-stat containers */}
      <div style={{ marginTop: "var(--sp-section)", display: "flex", gap: 44 }}>
        {HUB_STATS.map((s) => (
          <div key={s.label}>
            <div className="cx-num cx-tnum" style={{ fontSize: 30 }}>{s.value}</div>
            <div className="cx-secondary" style={{ marginTop: 5, color: "var(--cx-fg2)" }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* one surface holds the attention group; items separated by hairlines, not boxed */}
      <div style={{ marginTop: "var(--sp-section)" }}>
        <h3 className="cx-section">Needs you today</h3>
        <div className="cx-surface-soft" style={{ marginTop: "var(--sp-related)", overflow: "hidden" }}>
          {HUB_ATTENTION.map((it, i) => (
            <div key={it.address} className={i ? "cx-hair" : ""} style={{ padding: "var(--sp-row) var(--sp-card)", display: "flex", alignItems: "flex-start", gap: 13 }}>
              <span style={{ marginTop: 5 }}><Dot ok={it.onTrack} /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 9, flexWrap: "wrap" }}>
                  <span className="cx-card">{it.address}</span>
                  <span className="cx-meta">{it.locality}</span>
                  <span className="cx-meta" style={{ color: "var(--cx-fg2)" }}>{it.stage}</span>
                </div>
                <p className="cx-body" style={{ marginTop: "var(--sp-text)", color: "var(--cx-fg2)" }}>{it.need}.</p>
              </div>
              <div style={{ textAlign: "right", flex: "none" }}>
                <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                  <button className="cx-btn" style={{ height: 28, background: "transparent", color: "var(--cx-accent)", padding: 0 }}>Reply</button>
                  <button className="cx-btn-quiet" style={{ height: 28, padding: 0 }}>Snooze</button>
                </div>
                <p className="cx-meta" style={{ marginTop: 6 }}>{it.when}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* pipeline as a quiet aligned strip, figures leading */}
      <div style={{ marginTop: "var(--sp-section)" }}>
        <h3 className="cx-section">Pipeline</h3>
        <div style={{ marginTop: "var(--sp-related)", display: "flex", gap: 40 }}>
          {HUB_PIPELINE.map((p) => (
            <div key={p.stage}>
              <div className="cx-num-sm cx-tnum" style={{ fontSize: 22 }}>{p.count}</div>
              <div className="cx-meta" style={{ marginTop: 4 }}>{p.stage}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function HubPage({ variant }: { variant: "current" | "signature" }) {
  return variant === "current" ? <CurrentHub /> : <SignatureHub />;
}
