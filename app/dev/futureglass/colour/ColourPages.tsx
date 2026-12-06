"use client";

// ColourPages.tsx — full-page previews (section 11) at realistic scale: the Sales
// Hub, an individual property file, and All Files. The markup and content are
// identical across philosophies; only the colour tokens move (the parent sets
// data-philo), so these show how the whole system feels — in quiet and busy
// states — not just how a swatch looks. Status terms are the app's own.

import { PROPERTY as P, FILES, MILESTONES, PARTIES, ACTIVITY, HUB_PIPELINE, ATTENTION } from "./colour-data";
import { SEM, Icon, Dot, StateLabel, type SemKey } from "./sem";

const HUB_STATS = [
  { label: "Need you today", value: "4", sem: "attn" as SemKey },
  { label: "At exchange", value: "5", sem: "ok" as SemKey },
  { label: "Completing this week", value: "3", sem: "info" as SemKey },
  { label: "Gone quiet", value: "2", sem: "warn" as SemKey },
];

// a status per All-Files row (real terms; a realistic mix of quiet and busy)
const FILE_STATE: Record<string, { state: string; sem: SemKey }> = {
  "14 Maple Court": { state: "On track", sem: "ok" },
  "8 Harbour View": { state: "Replies overdue", sem: "warn" },
  "Flat 2, Elm House": { state: "Awaiting replies", sem: "pend" },
  "Rose Cottage": { state: "At risk", sem: "attn" },
  "27 Kingfisher Road": { state: "On track", sem: "ok" },
  "The Old Granary, Mill Lane": { state: "Exchanged", sem: "ok" },
};

/* ── Hub ──────────────────────────────────────────────────────────────────── */
function Hub() {
  return (
    <div style={{ padding: "calc(var(--sp-gutter) + 6px)" }}>
      <h2 className="cc-page">Hub</h2>
      <p className="cc-secondary" style={{ marginTop: "var(--sp-text)" }}>Tuesday 9 December. Four sales need you today.</p>

      <div style={{ marginTop: "var(--sp-section)", display: "flex", gap: 44, flexWrap: "wrap" }}>
        {HUB_STATS.map((s) => (
          <div key={s.label}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span className="cc-num cc-tnum">{s.value}</span>
            </div>
            <div className="cc-secondary" style={{ marginTop: 5, display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Dot sem={s.sem} /> {s.label}
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: "var(--sp-section)" }}>
        <h3 className="cc-section">Needs you today</h3>
        <div className="cc-soft" style={{ marginTop: "var(--sp-related)", overflow: "hidden" }}>
          {ATTENTION.slice(0, 5).map((it, i) => {
            const m = SEM[it.sem as SemKey];
            const hot = it.level >= 4;
            return (
              <div key={it.address} className={i ? "cc-hair" : ""} style={{
                display: "flex", gap: 13, alignItems: "flex-start", padding: "var(--sp-row) var(--sp-card)",
                borderLeft: it.level >= 5 ? `3px solid ${m.fg}` : "3px solid transparent",
                background: it.level >= 5 ? m.bg : "transparent",
              }}>
                <span style={{ marginTop: 3, color: m.fg, flex: "none" }}>{it.level >= 3 ? <Icon kind={m.icon} size={15} /> : <Dot sem={it.sem as SemKey} />}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 9, flexWrap: "wrap" }}>
                    <span className="cc-card" style={{ fontSize: 15 }}>{it.address}</span>
                    <span className="cc-meta">{it.locality}</span>
                    <span className="cc-status" style={{ color: m.fg, fontWeight: hot ? 600 : 500 }}>{it.state}</span>
                  </div>
                  <p className="cc-body" style={{ marginTop: "var(--sp-text)", color: hot ? "var(--cc-text)" : "var(--cc-text-2)" }}>{it.line}.</p>
                </div>
                <div style={{ textAlign: "right", flex: "none" }}>
                  {hot ? <button className="cc-btn" style={{ height: 28, padding: "0 12px" }}>Open</button> : <button className="cc-btn cc-t-text" style={{ height: 28 }}>Open</button>}
                  <p className="cc-meta" style={{ marginTop: 6 }}>{it.when}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ marginTop: "var(--sp-section)" }}>
        <h3 className="cc-section">Pipeline</h3>
        <div style={{ marginTop: "var(--sp-related)", display: "flex", gap: 40, flexWrap: "wrap" }}>
          {HUB_PIPELINE.map((p) => (
            <div key={p.stage}><div className="cc-num-sm cc-tnum" style={{ fontSize: 22 }}>{p.count}</div><div className="cc-meta" style={{ marginTop: 4 }}>{p.stage}</div></div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Property file ────────────────────────────────────────────────────────── */
function File() {
  return (
    <div style={{ padding: "calc(var(--sp-gutter) + 6px)", maxWidth: 820, margin: "0 auto" }}>
      <p className="cc-secondary"><a className="cc-link">All files</a></p>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 16, marginTop: "var(--sp-text)" }}>
        <h2 className="cc-page">{P.address}</h2>
        <StateLabel sem="ok" strong>On track</StateLabel>
      </div>
      <p className="cc-secondary" style={{ marginTop: "var(--sp-text)" }}>{P.locality}, {P.postcode}. {P.tenure}.</p>

      <div style={{ marginTop: "var(--sp-group)" }}>
        <p className="cc-card" style={{ fontSize: 15 }}>At exchange, completing {P.completion}</p>
        <p className="cc-body" style={{ marginTop: "var(--sp-tight)" }}>{P.action}, <span style={{ color: SEM.warn.fg, fontWeight: 550 }}>due today</span>.</p>
      </div>

      <div style={{ marginTop: "var(--sp-group)", display: "flex", gap: 44, flexWrap: "wrap" }}>
        {[[P.price, "Agreed price"], ["12 Dec", "Completion"], [`${P.progressDay}/${P.progressTotal}`, "Progress"]].map(([v, l]) => (
          <div key={l}><div className="cc-num-sm cc-tnum" style={{ fontSize: 20 }}>{v}</div><div className="cc-meta" style={{ marginTop: 4 }}>{l}</div></div>
        ))}
      </div>

      <div style={{ marginTop: "var(--sp-section)", display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 40 }}>
        <div>
          <h3 className="cc-section">Milestones</h3>
          <div style={{ marginTop: "var(--sp-related)" }}>
            {MILESTONES.map((m, i) => (
              <div key={m.title} style={{ display: "flex", gap: 12, paddingBottom: i < MILESTONES.length - 1 ? "var(--sp-related)" : 0 }}>
                <span style={{ marginTop: 1, color: m.done ? SEM.ok.fg : "var(--cc-text-3)", flex: "none" }}>
                  {m.done ? <Icon kind="check" size={15} /> : <span className="cc-dot" style={{ background: "var(--cc-text-3)" }} />}
                </span>
                <div style={{ display: "flex", justifyContent: "space-between", flex: 1, gap: 12 }}>
                  <span className="cc-body" style={{ color: m.done ? "var(--cc-text)" : "var(--cc-text-2)" }}>{m.title}</span>
                  <span className="cc-meta cc-tnum">{m.date}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h3 className="cc-section">People</h3>
          <div style={{ marginTop: "var(--sp-related)", display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
            {PARTIES.map((p) => (
              <div key={p.role} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <span className="cc-secondary" style={{ color: "var(--cc-text-3)" }}>{p.role}</span>
                <span className="cc-secondary" style={{ color: "var(--cc-text)", fontWeight: 500 }}>{p.name}</span>
              </div>
            ))}
          </div>
          <h3 className="cc-section" style={{ marginTop: "var(--sp-section)" }}>Latest activity</h3>
          <div style={{ marginTop: "var(--sp-related)", display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
            {ACTIVITY.map((a, i) => (
              <div key={i}><p className="cc-secondary"><span className="cc-strong">{a.who}</span> {a.what}.</p><p className="cc-meta" style={{ marginTop: 2 }}>{a.when}</p></div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ marginTop: "var(--sp-section)", display: "flex", gap: 10 }}>
        <button className="cc-btn">Send update</button>
        <button className="cc-btn-sec">Log a note</button>
      </div>
    </div>
  );
}

/* ── All Files ────────────────────────────────────────────────────────────── */
function AllFiles() {
  return (
    <div style={{ padding: "calc(var(--sp-gutter) + 6px)" }}>
      <h2 className="cc-page">All files</h2>
      <p className="cc-secondary" style={{ marginTop: "var(--sp-text)" }}>{FILES.length} active sales.</p>

      <div className="cc-surface" style={{ marginTop: "var(--sp-section)", overflow: "hidden", padding: 0 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1.9fr 1.2fr 0.8fr 0.9fr", gap: 16, padding: "10px var(--sp-card)" }}>
          {["Property", "Status", "Completion", "Price"].map((h, i) => (<span key={h} className="cc-meta" style={{ textAlign: i >= 2 ? "right" : "left" }}>{h}</span>))}
        </div>
        {FILES.map((f, i) => {
          const st = FILE_STATE[f.address] ?? { state: "On track", sem: "ok" as SemKey };
          return (
            <div key={f.address} className={i ? "cc-hair" : ""} style={{ display: "grid", gridTemplateColumns: "1.9fr 1.2fr 0.8fr 0.9fr", gap: 16, padding: "var(--sp-row) var(--sp-card)", alignItems: "center",
              borderLeft: st.sem === "attn" ? `3px solid ${SEM.attn.fg}` : "3px solid transparent" }}>
              <div style={{ minWidth: 0 }}>
                <div className="cc-body" style={{ fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.address}</div>
                <div className="cc-meta">{f.locality}</div>
              </div>
              <StateLabel sem={st.sem}>{st.state}</StateLabel>
              <span className="cc-secondary cc-tnum" style={{ textAlign: "right" }}>{f.completion}</span>
              <span className="cc-secondary cc-tnum" style={{ textAlign: "right", color: "var(--cc-text)", fontWeight: 500 }}>{f.price}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ColourPage({ page }: { page: "hub" | "file" | "allfiles" }) {
  return page === "hub" ? <Hub /> : page === "file" ? <File /> : <AllFiles />;
}
