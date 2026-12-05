"use client";

// ReferenceCard — the flagship specimen: one realistic sales-progression card
// that exercises a broad range of typographic roles and relies on TYPE (not
// badges, borders or colour) to establish the reading order:
//   1 what it is (address) · 2 the key figure (price + completion) ·
//   3 what needs attention (status + milestone) · 4 context · 5 what's next.
// Only .tl-* classes carry styling, so it restyles with the active direction.
// Non-typographic styling (.tl-card surface, padding, layout) is constant.

export function ReferenceCard({ width = 360 }: { width?: number }) {
  return (
    <div className="tl-card" style={{ width, padding: 22 }}>
      {/* 1 — what this is */}
      <div className="tl-eyebrow">Exchange this week</div>
      <h3 className="tl-card-title" style={{ marginTop: 8 }}>14 Maple Court</h3>
      <p className="tl-secondary" style={{ marginTop: 2 }}>Chelmsford, Essex · CM1 4RD</p>

      {/* 2 — the key figure */}
      <div style={{ marginTop: 18, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div className="tl-num-display">£485,000</div>
          <div className="tl-meta" style={{ marginTop: 4 }}>Agreed price</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="tl-num-compact">Fri 12 Dec</div>
          <div className="tl-meta" style={{ marginTop: 4 }}>Completion · day 46 of 60</div>
        </div>
      </div>

      <div className="tl-row-sep" style={{ margin: "18px 0" }} />

      {/* 3 — what needs attention */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <h4 className="tl-panel">Progress</h4>
        <span className="tl-status" style={{ color: "#12855a" }}>On track</span>
      </div>
      <p className="tl-body">Contracts have exchanged. Completion is set for Friday 12 December, with keys released on the day.</p>
      <p className="tl-secondary" style={{ marginTop: 6 }}>
        Both solicitors have confirmed, and completion funds have been requested from the buyer&rsquo;s lender.
      </p>

      {/* 4 — context */}
      <div style={{ marginTop: 14, display: "flex", flexWrap: "wrap", gap: "2px 14px" }}>
        <span className="tl-meta">Seller&nbsp;<span style={{ color: "var(--tl-fg2)" }}>Sarah Mitchell</span></span>
        <span className="tl-meta">Progressor&nbsp;<span style={{ color: "var(--tl-fg2)" }}>You</span></span>
        <span className="tl-meta">Ref&nbsp;<span className="tl-num" style={{ color: "var(--tl-fg2)" }}>SP-10428</span></span>
      </div>

      {/* 5 — what's next */}
      <div style={{ marginTop: 18, display: "flex", alignItems: "center", gap: 10 }}>
        <button className="tl-action" style={{ height: 34, padding: "0 16px", borderRadius: 999, border: 0, background: "var(--tl-accent)", color: "#fff", cursor: "pointer" }}>
          Send update
        </button>
        <button className="tl-action-2" style={{ height: 34, padding: "0 12px", borderRadius: 999, border: 0, background: "transparent", cursor: "pointer" }}>
          View file
        </button>
        <span className="tl-timestamp" style={{ marginLeft: "auto" }}>Updated 2h ago</span>
      </div>
    </div>
  );
}
