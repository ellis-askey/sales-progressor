"use client";

// AppPreviews — realistic TSP scenarios that INHERIT the typography system
// (only .tl-* roles + constant surfaces), so they restyle with the direction.
// These let typography be judged in real layouts, spacious and dense.

function Dot({ c }: { c: string }) {
  return <span style={{ width: 7, height: 7, borderRadius: 999, background: c, flex: "none" }} />;
}

export function AppPreviews() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: 16 }}>
      {/* Hub attention card */}
      <Frame label="Hub · attention card">
        <div className="tl-card" style={{ padding: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span className="tl-eyebrow">Needs a reply</span>
            <span className="tl-timestamp">2h ago</span>
          </div>
          <h4 className="tl-card-title" style={{ marginTop: 7 }}>8 Harbour View</h4>
          <p className="tl-secondary" style={{ marginTop: 4 }}>The buyer&rsquo;s solicitor has raised enquiries on the lease.</p>
          <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 10 }}>
            <button className="tl-action" style={{ height: 32, padding: "0 14px", borderRadius: 999, border: 0, background: "var(--tl-accent)", color: "#fff" }}>Reply</button>
            <span className="tl-action-2">Snooze</span>
          </div>
        </div>
      </Frame>

      {/* Property list rows */}
      <Frame label="All Files · list rows">
        <div className="tl-card" style={{ padding: 6 }}>
          {[["14 Maple Court", "Chelmsford · CM1 4RD", "£485,000", "#12855a", "Exchanged"], ["8 Harbour View", "Maldon · CM9 5HG", "£329,950", "#c77d1a", "Enquiries"], ["Flat 2, Elm House", "Colchester · CO1 1TG", "£214,000", "#3b6fd4", "Searches"]].map(([a, b, price, c, st], i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 12px", borderTop: i ? "1px solid var(--tl-border-2)" : 0 }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="tl-td tl-w-medium">{a}</div>
                <div className="tl-meta" style={{ marginTop: 1 }}>{b}</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="tl-td tl-num tl-w-semi">{price}</div>
                <div className="tl-meta" style={{ marginTop: 1, display: "inline-flex", alignItems: "center", gap: 5 }}><Dot c={c as string} />{st}</div>
              </div>
            </div>
          ))}
        </div>
      </Frame>

      {/* Property detail header */}
      <Frame label="Property file · header">
        <div className="tl-card" style={{ padding: 20 }}>
          <div className="tl-breadcrumb">All Files <span style={{ color: "var(--tl-fg3)" }}>›</span> 14 Maple Court</div>
          <h3 className="tl-page-title" style={{ marginTop: 6 }}>14 Maple Court</h3>
          <p className="tl-secondary" style={{ marginTop: 2 }}>Chelmsford, Essex · CM1 4RD · Leasehold</p>
          <div style={{ marginTop: 16, display: "flex", gap: 28 }}>
            {[["£485,000", "Agreed price"], ["46/60", "Days elapsed"], ["12 Dec", "Completion"]].map(([n, l]) => (
              <div key={l}><div className="tl-num-compact">{n}</div><div className="tl-meta" style={{ marginTop: 3 }}>{l}</div></div>
            ))}
          </div>
        </div>
      </Frame>

      {/* Dashboard stat card */}
      <Frame label="Dashboard · statistic">
        <div className="tl-card" style={{ padding: 20 }}>
          <div className="tl-eyebrow" style={{ color: "var(--tl-fg3)" }}>This month</div>
          <div className="tl-num-display" style={{ marginTop: 10 }}>£1.24m</div>
          <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 8 }}>
            <span className="tl-status tl-num" style={{ color: "#12855a" }}>+18%</span>
            <span className="tl-meta">vs last month · 11 completions</span>
          </div>
        </div>
      </Frame>

      {/* Data table */}
      <Frame label="Data table">
        <div className="tl-card" style={{ padding: 0, overflow: "hidden" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 90px 76px", gap: 10, padding: "10px 14px", borderBottom: "1px solid var(--tl-border-2)" }}>
            <span className="tl-th">Property</span><span className="tl-th" style={{ textAlign: "right" }}>Price</span><span className="tl-th" style={{ textAlign: "right" }}>Days</span>
          </div>
          {[["14 Maple Court", "£485,000", "46"], ["8 Harbour View", "£329,950", "31"], ["Flat 2, Elm House", "£214,000", "19"], ["Rose Cottage", "£612,000", "8"]].map((r, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 90px 76px", gap: 10, padding: "9px 14px", borderTop: i ? "1px solid var(--tl-border-2)" : 0 }}>
              <span className="tl-td">{r[0]}</span>
              <span className="tl-td tl-num" style={{ textAlign: "right" }}>{r[1]}</span>
              <span className="tl-td tl-num" style={{ textAlign: "right", color: "var(--tl-fg2)" }}>{r[2]}</span>
            </div>
          ))}
        </div>
      </Frame>

      {/* Milestone timeline */}
      <Frame label="Milestone timeline">
        <div className="tl-card" style={{ padding: 18 }}>
          <h4 className="tl-panel" style={{ marginBottom: 12 }}>Recent milestones</h4>
          {[["Contracts exchanged", "12 Dec", "#12855a"], ["Searches returned", "28 Nov", "var(--tl-fg3)"], ["Mortgage offer issued", "19 Nov", "var(--tl-fg3)"]].map(([t, d, c], i) => (
            <div key={i} style={{ display: "flex", gap: 11, paddingBottom: i < 2 ? 12 : 0 }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}><Dot c={c as string} />{i < 2 && <span style={{ width: 1, flex: 1, background: "var(--tl-border)", marginTop: 4 }} />}</div>
              <div style={{ marginTop: -3 }}>
                <div className="tl-td tl-w-medium">{t}</div>
                <div className="tl-timestamp" style={{ marginTop: 1 }}>{d}</div>
              </div>
            </div>
          ))}
        </div>
      </Frame>

      {/* Settings section */}
      <Frame label="Settings · section">
        <div className="tl-card" style={{ padding: 18 }}>
          <h4 className="tl-card-title-sm">Notifications</h4>
          <p className="tl-support" style={{ marginTop: 3 }}>Choose how we keep you posted on your sales.</p>
          <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 12 }}>
            {[["Email updates", "Daily digest at 8am"], ["Push alerts", "Enquiries and replies"]].map(([a, b]) => (
              <div key={a} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div><div className="tl-input-label" style={{ color: "var(--tl-fg)" }}>{a}</div><div className="tl-helper">{b}</div></div>
                <div style={{ width: 38, height: 22, borderRadius: 999, background: "var(--tl-accent)", flex: "none" }} />
              </div>
            ))}
          </div>
        </div>
      </Frame>

      {/* Confirmation dialog */}
      <Frame label="Confirmation dialog">
        <div className="tl-card" style={{ padding: 20 }}>
          <h3 className="tl-dialog-title">Mark as completed?</h3>
          <p className="tl-secondary" style={{ marginTop: 6 }}>This records completion for 14 Maple Court and notifies both parties. You can&rsquo;t undo it.</p>
          <div style={{ marginTop: 16, display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button className="tl-action-2" style={{ height: 34, padding: "0 14px", borderRadius: 10, border: "1px solid var(--tl-border)", background: "transparent" }}>Cancel</button>
            <button className="tl-action" style={{ height: 34, padding: "0 16px", borderRadius: 10, border: 0, background: "var(--tl-accent)", color: "#fff" }}>Mark complete</button>
          </div>
        </div>
      </Frame>

      {/* Form */}
      <Frame label="Form · fields">
        <div className="tl-card" style={{ padding: 18 }}>
          <div className="tl-input-label" style={{ color: "var(--tl-fg)" }}>Completion date</div>
          <div className="tl-sunken" style={{ marginTop: 6, padding: "9px 12px", display: "flex", justifyContent: "space-between" }}><span className="tl-input-value tl-num">12 Dec 2026</span><span className="tl-placeholder">▾</span></div>
          <div className="tl-helper" style={{ marginTop: 6 }}>Working days only; we&rsquo;ll roll weekends forward.</div>
          <div className="tl-input-label" style={{ color: "var(--tl-fg)", marginTop: 14 }}>Message to the buyer</div>
          <div className="tl-sunken" style={{ marginTop: 6, padding: "9px 12px", minHeight: 48 }}><span className="tl-placeholder">Add a short note…</span></div>
          <div className="tl-validation" style={{ marginTop: 6 }}>A message is required before sending.</div>
        </div>
      </Frame>

      {/* Activity entry */}
      <Frame label="Activity · entry">
        <div className="tl-card" style={{ padding: 16 }}>
          <div style={{ display: "flex", gap: 11 }}>
            <div style={{ width: 30, height: 30, borderRadius: 999, background: "var(--tl-sunken)", flex: "none" }} />
            <div style={{ minWidth: 0 }}>
              <div className="tl-secondary"><span className="tl-emphasis">You</span> sent an update to Sarah Mitchell</div>
              <div className="tl-notification" style={{ marginTop: 4, color: "var(--tl-fg2)" }}>&ldquo;Contracts have exchanged. Completion is set for Friday 12 December.&rdquo;</div>
              <div className="tl-timestamp" style={{ marginTop: 5 }}>Today at 14:08</div>
            </div>
          </div>
        </div>
      </Frame>
    </div>
  );
}

function Frame({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="tl-rolelabel" style={{ marginBottom: 7 }}>{label}</div>
      {children}
    </div>
  );
}
