"use client";

// PrimaryAction.tsx — the primary-action investigation (section 6). The app
// today reaches for a coral fill almost everywhere; this asks where each
// treatment actually belongs. A palette of treatments, then the scenarios that
// decide between them: one action, several, a repeating list action, a
// destructive action, a contextual top-bar action, and the same on glass.

import { ACTION_TREATMENTS } from "./colour-data";

function Btn({ cls, children, style }: { cls: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return <button className={`cc-btn ${cls}`} style={style}>{children}</button>;
}

export function PrimaryAction() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-section)" }}>
      {/* the treatment palette */}
      <div>
        <h4 className="cc-section" style={{ marginBottom: "var(--sp-related)" }}>The treatments</h4>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 12 }}>
          {ACTION_TREATMENTS.map((t) => (
            <div key={t.id} className="cc-surface" style={{ padding: "var(--sp-card)", display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
              <div><Btn cls={t.cls}>Send update</Btn></div>
              <div>
                <div className="cc-body" style={{ fontWeight: 500 }}>{t.label}</div>
                <p className="cc-tok-use" style={{ marginTop: 2 }}>{t.note}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* scenarios */}
      <div>
        <h4 className="cc-section" style={{ marginBottom: "var(--sp-related)" }}>Where each belongs</h4>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>

          {/* one action */}
          <div className="cc-soft" style={{ padding: "var(--sp-card)" }}>
            <div className="cc-meta" style={{ marginBottom: 10 }}>One important action</div>
            <p className="cc-body">Contracts are ready. Send the completion-date update to Sarah.</p>
            <div style={{ marginTop: "var(--sp-group)" }}><Btn cls="">Send update</Btn></div>
            <p className="cc-tok-use" style={{ marginTop: 10 }}>One action, so the primary treatment can be the strongest the philosophy allows.</p>
          </div>

          {/* multiple actions */}
          <div className="cc-soft" style={{ padding: "var(--sp-card)" }}>
            <div className="cc-meta" style={{ marginBottom: 10 }}>Several actions together</div>
            <p className="cc-body">One leads; the others must read as clearly lesser.</p>
            <div style={{ marginTop: "var(--sp-group)", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <Btn cls="">Send update</Btn>
              <button className="cc-btn-sec">Log a note</button>
              <button className="cc-btn-quiet">Cancel</button>
            </div>
            <p className="cc-tok-use" style={{ marginTop: 10 }}>Primary, secondary (outline), tertiary (text). Three ranks, one coral at most.</p>
          </div>

          {/* repeating list action */}
          <div className="cc-soft" style={{ padding: "var(--sp-card)" }}>
            <div className="cc-meta" style={{ marginBottom: 10 }}>An action repeated down a list</div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {["8 Harbour View", "Flat 2, Elm House", "Rose Cottage"].map((a, i) => (
                <div key={a} className={i ? "cc-hair" : ""} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", gap: 12 }}>
                  <span className="cc-secondary" style={{ color: "var(--cc-text)" }}>{a}</span>
                  <button className="cc-btn cc-t-text" style={{ height: 28 }}>Reply</button>
                </div>
              ))}
            </div>
            <p className="cc-tok-use" style={{ marginTop: 10 }}>Repeated twenty times, a coral fill becomes wallpaper. A text action keeps the list calm and the colour meaningful.</p>
          </div>

          {/* destructive */}
          <div className="cc-soft" style={{ padding: "var(--sp-card)" }}>
            <div className="cc-meta" style={{ marginBottom: 10 }}>A destructive action</div>
            <p className="cc-body">Withdraw this sale? Both parties will be notified.</p>
            <div style={{ marginTop: "var(--sp-group)", display: "flex", gap: 10 }}>
              <button className="cc-btn cc-btn-danger">Withdraw sale</button>
              <button className="cc-btn-quiet">Keep it open</button>
            </div>
            <p className="cc-tok-use" style={{ marginTop: 10 }}>Destructive is its own colour, shown only at the point of decision — never the resting state of a button.</p>
          </div>

          {/* contextual top-bar action (glass) */}
          <div className="cc-soft" style={{ padding: 0, overflow: "hidden" }}>
            <div className="cc-glass" style={{ borderRadius: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "12px var(--sp-card)" }}>
              <div style={{ minWidth: 0 }}>
                <div className="cc-secondary" style={{ color: "var(--cc-text)", fontWeight: 550 }}>14 Maple Court</div>
                <div className="cc-meta">At exchange</div>
              </div>
              <Btn cls="cc-t-glass" style={{ height: 32 }}>Send update</Btn>
            </div>
            <div style={{ padding: "var(--sp-card)" }}>
              <div className="cc-meta" style={{ marginBottom: 6 }}>A contextual action in the top bar</div>
              <p className="cc-tok-use">On floating glass the action is glass too — it belongs to the material, and a coral fill would fight the translucency.</p>
            </div>
          </div>

          {/* on glass over content */}
          <div style={{ position: "relative", borderRadius: 16, overflow: "hidden", padding: "var(--sp-card)", background: "linear-gradient(135deg, var(--cc-attn-bg), var(--cc-info-bg) 60%, var(--cc-ok-bg))" }}>
            <div className="cc-glass" style={{ padding: "var(--sp-card)" }}>
              <div className="cc-meta" style={{ marginBottom: 8 }}>A primary action on a glass surface</div>
              <p className="cc-body" style={{ marginBottom: "var(--sp-group)" }}>The action still has to clear the material beneath it.</p>
              <div style={{ display: "flex", gap: 10 }}>
                <Btn cls="">Send update</Btn>
                <button className="cc-btn-sec">Later</button>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
