"use client";

// AppPages — the two remaining full-page composition comparisons: an individual
// property file and the All Files list. Same information in both variants;
// "current" boxes and badges it, "signature" leads with operational meaning,
// groups by whitespace + alignment, and uses one surface with hairlines instead
// of many containers. All content preserved.

import { PROPERTY as P, MILESTONES, ACTIVITY, PARTIES, FILES } from "./comp-data";

function Dot({ ok }: { ok?: boolean }) {
  return <span className="cx-dot" style={{ background: ok === false ? "var(--cx-warn)" : "var(--cx-ok)" }} />;
}

/* ── Property file ────────────────────────────────────────────────────────── */
function FileSignature() {
  return (
    <div style={{ padding: "calc(var(--sp-gutter) + 6px)", maxWidth: 820, margin: "0 auto" }}>
      <p className="cx-secondary">All files</p>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 16, marginTop: "var(--sp-text)" }}>
        <h2 className="cx-page">{P.address}</h2>
        <span className="cx-status"><Dot /> On track</span>
      </div>
      <p className="cx-secondary" style={{ marginTop: "var(--sp-text)" }}>{P.locality}, {P.postcode}. {P.tenure}.</p>

      <div style={{ marginTop: "var(--sp-group)" }}>
        <p className="cx-panel">At exchange, completing {P.completion}</p>
        <p className="cx-body" style={{ marginTop: "var(--sp-tight)" }}>{P.action}, {P.actionDue}.</p>
      </div>

      <div style={{ marginTop: "var(--sp-group)", display: "flex", gap: 44 }}>
        {[[P.price, "Agreed price"], ["12 Dec", "Completion"], [`${P.progressDay}/${P.progressTotal}`, "Progress"]].map(([v, l]) => (
          <div key={l}><div className="cx-num-sm cx-tnum" style={{ fontSize: 20 }}>{v}</div><div className="cx-meta" style={{ marginTop: 4 }}>{l}</div></div>
        ))}
      </div>

      <div style={{ marginTop: "var(--sp-section)", display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 40 }}>
        <div>
          <h3 className="cx-section">Milestones</h3>
          <div style={{ marginTop: "var(--sp-related)" }}>
            {MILESTONES.map((m, i) => (
              <div key={m.title} style={{ display: "flex", gap: 12, paddingBottom: i < MILESTONES.length - 1 ? "var(--sp-related)" : 0 }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <span className="cx-dot" style={{ background: m.done ? "var(--cx-ok)" : "var(--cx-fg3)" }} />
                  {i < MILESTONES.length - 1 && <span style={{ width: 1, flex: 1, background: "var(--cx-hair)", marginTop: 4 }} />}
                </div>
                <div style={{ marginTop: -3, display: "flex", justifyContent: "space-between", flex: 1, gap: 12 }}>
                  <span className="cx-body" style={{ color: m.done ? "var(--cx-fg)" : "var(--cx-fg2)", fontWeight: m.done ? 430 : 500 }}>{m.title}</span>
                  <span className="cx-meta cx-tnum">{m.date}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h3 className="cx-section">People</h3>
          <div style={{ marginTop: "var(--sp-related)", display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
            {PARTIES.map((p) => (
              <div key={p.role} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <span className="cx-secondary" style={{ color: "var(--cx-fg3)" }}>{p.role}</span>
                <span className="cx-secondary" style={{ color: "var(--cx-fg)", fontWeight: 500 }}>{p.name}</span>
              </div>
            ))}
          </div>
          <h3 className="cx-section" style={{ marginTop: "var(--sp-section)" }}>Latest activity</h3>
          <div style={{ marginTop: "var(--sp-related)", display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
            {ACTIVITY.map((a, i) => (
              <div key={i}>
                <p className="cx-secondary"><span className="cx-strong">{a.who}</span> {a.what}.</p>
                <p className="cx-meta" style={{ marginTop: 2 }}>{a.when}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ marginTop: "var(--sp-section)", display: "flex", gap: 10 }}>
        <button className="cx-btn">Send update</button>
        <button className="cx-btn-quiet cx-btn-bordered">Log a note</button>
      </div>
    </div>
  );
}

function FileCurrent() {
  return (
    <div style={{ padding: "var(--sp-gutter)", maxWidth: 820, margin: "0 auto" }}>
      <div className="cx-surface" style={{ padding: "var(--sp-card)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 10, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--cx-accent)" }}>Property file</span>
          <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--cx-ok)", background: "rgba(18,133,90,0.1)", padding: "3px 9px", borderRadius: 999 }}>On track</span>
        </div>
        <h2 className="cx-page" style={{ marginTop: 10 }}>{P.address}</h2>
        <p className="cx-secondary">{P.locality} · {P.postcode} · {P.tenure}</p>
      </div>
      <div style={{ marginTop: 14, display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12 }}>
        {[[P.price, "Agreed price"], ["12 Dec", "Completion"], ["At exchange", "Stage"]].map(([v, l]) => (
          <div key={l} className="cx-surface" style={{ padding: 16 }}><div className="cx-num-sm cx-tnum" style={{ fontSize: 18 }}>{v}</div><div className="cx-meta" style={{ marginTop: 4 }}>{l}</div></div>
        ))}
      </div>
      <div className="cx-surface" style={{ padding: "var(--sp-card)", marginTop: 14 }}>
        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--cx-fg3)", marginBottom: 12 }}>Milestones</p>
        {MILESTONES.map((m, i) => (
          <div key={m.title} className={i ? "cx-hair" : ""} style={{ display: "flex", justifyContent: "space-between", padding: "9px 0" }}>
            <span className="cx-secondary">{m.done ? "✓ " : "○ "}{m.title}</span>
            <span className="cx-meta cx-tnum">{m.date}</span>
          </div>
        ))}
      </div>
      <div className="cx-surface" style={{ padding: "var(--sp-card)", marginTop: 14 }}>
        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: "var(--cx-fg3)", marginBottom: 12 }}>Activity</p>
        {ACTIVITY.map((a, i) => (
          <div key={i} className={i ? "cx-hair" : ""} style={{ padding: "9px 0" }}>
            <p className="cx-secondary"><span className="cx-strong">{a.who}</span> {a.what}.</p>
            <p className="cx-meta" style={{ marginTop: 2 }}>{a.when}</p>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 14, display: "flex", gap: 8 }}>
        <button className="cx-btn">Send update</button>
        <button className="cx-btn-quiet">Log a note</button>
      </div>
    </div>
  );
}

/* ── All Files ────────────────────────────────────────────────────────────── */
function AllFilesSignature() {
  return (
    <div style={{ padding: "calc(var(--sp-gutter) + 6px)" }}>
      <h2 className="cx-page">All files</h2>
      <p className="cx-secondary" style={{ marginTop: "var(--sp-text)" }}>{FILES.length} active sales.</p>

      <div className="cx-surface-soft" style={{ marginTop: "var(--sp-section)", overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1.1fr 0.9fr 0.9fr", gap: 16, padding: "10px var(--sp-card)" }}>
          {["Property", "Stage", "Completion", "Price"].map((h, i) => (
            <span key={h} className="cx-meta" style={{ textAlign: i >= 2 ? "right" : "left" }}>{h}</span>
          ))}
        </div>
        {FILES.map((f, i) => (
          <div key={f.address} className={i ? "cx-hair" : ""} style={{ display: "grid", gridTemplateColumns: "2fr 1.1fr 0.9fr 0.9fr", gap: 16, padding: "var(--sp-row) var(--sp-card)", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
              <Dot ok={f.onTrack} />
              <div style={{ minWidth: 0 }}>
                <div className="cx-body" style={{ fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.address}</div>
                <div className="cx-meta">{f.locality}</div>
              </div>
            </div>
            <span className="cx-secondary">{f.stage}</span>
            <span className="cx-secondary cx-tnum" style={{ textAlign: "right" }}>{f.completion}</span>
            <span className="cx-secondary cx-tnum" style={{ textAlign: "right", color: "var(--cx-fg)", fontWeight: 500 }}>{f.price}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AllFilesCurrent() {
  return (
    <div style={{ padding: "var(--sp-gutter)" }}>
      <h2 className="cx-page">All Files</h2>
      <p className="cx-secondary" style={{ marginTop: 4 }}>Manage every active sale in one place.</p>
      <div style={{ marginTop: "var(--sp-section)", display: "flex", flexDirection: "column", gap: 10 }}>
        {FILES.map((f) => (
          <div key={f.address} className="cx-surface" style={{ padding: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="cx-card">{f.address}</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: "var(--cx-fg2)", background: "var(--cx-sunken)", padding: "2px 8px", borderRadius: 999 }}>{f.stage}</span>
              </div>
              <p className="cx-meta" style={{ marginTop: 3 }}>{f.locality} · completes {f.completion}</p>
            </div>
            <div style={{ textAlign: "right", flex: "none" }}>
              <div className="cx-num-sm cx-tnum" style={{ fontSize: 15 }}>{f.price}</div>
              <span style={{ fontSize: 11, fontWeight: 600, color: f.onTrack ? "var(--cx-ok)" : "var(--cx-warn)" }}>{f.onTrack ? "On track" : "Needs attention"}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PropertyFilePage({ variant }: { variant: "current" | "signature" }) {
  return variant === "current" ? <FileCurrent /> : <FileSignature />;
}
export function AllFilesPage({ variant }: { variant: "current" | "signature" }) {
  return variant === "current" ? <AllFilesCurrent /> : <AllFilesSignature />;
}
