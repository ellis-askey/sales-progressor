"use client";

// SemanticStates.tsx — sections 7 & 8. The operational-state catalogue (real
// terms from risk.ts, the hub lenses, enquiry triage, reminders), the several
// accessible ways to communicate a state (never colour alone), and the attention
// hierarchy: a Hub where routine work stays quiet and only the genuinely
// exceptional sale pulls the eye.

import { STATES, ATTENTION, type AttnItem } from "./colour-data";
import { SEM, Icon, Dot, StateLabel, Chip, type SemKey } from "./sem";

const GROUPS = ["Sale", "Reminders", "Enquiries", "Milestones", "Comms", "System"];

export function SemanticStates() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-section)" }}>

      {/* catalogue */}
      <div>
        <h4 className="cc-section" style={{ marginBottom: "var(--sp-related)" }}>The operational states</h4>
        <p className="cc-tok-use" style={{ marginBottom: "var(--sp-related)", maxWidth: 620 }}>
          Every state is the app&rsquo;s own term, mapped to a semantic role. Note what is <em>not</em> coloured as a problem: a withdrawn sale is neutral, not red; on hold is a calm pause; on track and completed are quietly positive, not celebratory.
        </p>
        <div className="cc-surface" style={{ padding: "var(--sp-card)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "var(--sp-group) var(--sp-gutter)" }}>
          {GROUPS.map((g) => (
            <div key={g}>
              <div className="cc-meta" style={{ marginBottom: 8 }}>{g}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
                {STATES.filter((s) => s.group === g).map((s) => (
                  <div key={s.state} style={{ display: "grid", gridTemplateColumns: "148px 1fr", gap: 12, alignItems: "baseline" }}>
                    <StateLabel sem={s.sem as SemKey}>{s.state}</StateLabel>
                    <span className="cc-tok-use">{s.meaning}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* several ways to say the same state */}
      <div>
        <h4 className="cc-section" style={{ marginBottom: "var(--sp-related)" }}>One state, several ways to say it</h4>
        <p className="cc-tok-use" style={{ marginBottom: "var(--sp-related)", maxWidth: 620 }}>
          &ldquo;Replies overdue&rdquo; shown six ways. Colour never carries the meaning alone — every treatment keeps a shape or a word, so the state survives dark mode, a glass background and colour-blindness.
        </p>
        <div className="cc-surface" style={{ padding: "var(--sp-card)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--sp-group)" }}>
          <Method name="Indicator dot + label"><span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><Dot sem="warn" /><span className="cc-secondary" style={{ color: "var(--cc-text)" }}>Replies overdue</span></span></Method>
          <Method name="Icon + label (default)"><StateLabel sem="warn" strong>Replies overdue</StateLabel></Method>
          <Method name="Chip (dense rows only)"><Chip sem="warn">Replies overdue</Chip></Method>
          <Method name="Tinted surface"><div style={{ display: "flex", alignItems: "center", gap: 8, background: SEM.warn.bg, border: `1px solid ${SEM.warn.bd}`, color: SEM.warn.fg, borderRadius: 10, padding: "9px 12px", fontSize: 13, fontWeight: 500 }}><Icon kind={SEM.warn.icon} size={14} /> Replies overdue since Tuesday</div></Method>
          <Method name="Edge indicator"><div style={{ borderLeft: `2.5px solid ${SEM.warn.fg}`, paddingLeft: 12 }}><div className="cc-secondary" style={{ color: "var(--cc-text)" }}>8 Harbour View</div><div className="cc-meta">Replies overdue</div></div></Method>
          <Method name="Contextual text"><p className="cc-body">Replies are <span style={{ color: SEM.warn.fg, fontWeight: 550 }}>overdue</span> from the seller&rsquo;s solicitor.</p></Method>
        </div>
      </div>

      {/* attention hierarchy Hub */}
      <div>
        <h4 className="cc-section" style={{ marginBottom: "var(--sp-related)" }}>Attention hierarchy</h4>
        <p className="cc-tok-use" style={{ marginBottom: "var(--sp-related)", maxWidth: 620 }}>
          A real morning: one genuinely at-risk sale, an escalation, overdue replies, a quiet file, good news and routine progress. The question is whether the eye lands on the one that matters. Five levels of treatment, not everything orange.
        </p>
        <div className="cc-soft" style={{ overflow: "hidden" }}>
          {ATTENTION.map((it, i) => <AttnRow key={it.address} it={it} first={i === 0} />)}
        </div>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: "var(--sp-related)" }}>
          {[["5 Urgent", "attn"], ["4 Needs action", "err"], ["3 Worth noticing", "warn"], ["2 Good to know", "info"], ["1 Routine", "neutral"]].map(([l, s]) => (
            <span key={l} style={{ display: "inline-flex", alignItems: "center", gap: 7 }}><Dot sem={s as SemKey} /><span className="cc-meta">{l}</span></span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Method({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="cc-meta" style={{ marginBottom: 10 }}>{name}</div>
      {children}
    </div>
  );
}

// Escalating treatment by level: L5 gets an edge + tinted ground + strong label;
// L4 a strong label; L3 a plain label; L2 quiet; L1 just a neutral dot.
function AttnRow({ it, first }: { it: AttnItem; first: boolean }) {
  const m = SEM[it.sem as SemKey];
  const edge = it.level >= 5;
  const tint = it.level >= 5;
  return (
    <div className={first ? "" : "cc-hair"} style={{
      display: "flex", gap: 13, alignItems: "flex-start",
      padding: "var(--sp-row) var(--sp-card)",
      borderLeft: edge ? `3px solid ${m.fg}` : "3px solid transparent",
      background: tint ? m.bg : "transparent",
    }}>
      <span style={{ marginTop: 3, color: m.fg, flex: "none" }}>
        {it.level >= 3 ? <Icon kind={m.icon} size={15} /> : <Dot sem={it.sem as SemKey} />}
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 9, flexWrap: "wrap" }}>
          <span className="cc-card" style={{ fontSize: 15 }}>{it.address}</span>
          <span className="cc-meta">{it.locality}</span>
          <span className="cc-status" style={{ color: m.fg, fontWeight: it.level >= 4 ? 600 : 500 }}>{it.state}</span>
        </div>
        <p className="cc-body" style={{ marginTop: "var(--sp-text)", color: it.level >= 4 ? "var(--cc-text)" : "var(--cc-text-2)" }}>{it.line}.</p>
      </div>
      <div style={{ textAlign: "right", flex: "none" }}>
        {it.level >= 4
          ? <button className="cc-btn" style={{ height: 28, padding: "0 12px" }}>Open</button>
          : <button className="cc-btn cc-t-text" style={{ height: 28 }}>Open</button>}
        <p className="cc-meta" style={{ marginTop: 6 }}>{it.when}</p>
      </div>
    </div>
  );
}
