"use client";

// MasterCards — the same property, five composition philosophies. Typography,
// colour, surface and content are constant; only the ARRANGEMENT changes:
// grouping, alignment, whitespace, boundaries, reading order, and what leads.
// A sales progressor's real question is "what stage, what do I do next, when" —
// so most directions lead with that, not the price.

import { PROPERTY as P } from "./comp-data";

const W = 384;

function Dot({ ok }: { ok?: boolean }) {
  return <span className="cx-dot" style={{ background: ok === false ? "var(--cx-warn)" : "var(--cx-ok)" }} />;
}
function Progress({ w = 100 }: { w?: number }) {
  return (
    <div style={{ height: 3, borderRadius: 999, background: "var(--cx-hair)", width: w }}>
      <div style={{ height: "100%", width: `${(P.progressDay / P.progressTotal) * 100}%`, background: "var(--cx-fg3)", borderRadius: 999 }} />
    </div>
  );
}

/* A — Current TSP: an accurate representation of today's app — a competent card
   (Geist, agent tokens, StatNumber-style figures, a real status pill, one
   divider). Not a strawman: the gap with E is subtlety, not ugliness. The figures
   share equal billing and the stage sits inside a sentence, so the eye has no
   single obvious lead — which is what E addresses. */
function MasterA() {
  const Stat = ({ v, l }: { v: string; l: string }) => (
    <div><div className="cx-num-sm cx-tnum" style={{ fontSize: 18 }}>{v}</div><div className="cx-meta" style={{ marginTop: 3 }}>{l}</div></div>
  );
  return (
    <div className="cx-surface-soft" style={{ width: W, padding: "var(--sp-card)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <h3 className="cx-card">{P.address}</h3>
          <p className="cx-secondary" style={{ marginTop: 2 }}>{P.locality} · {P.postcode}</p>
        </div>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, flex: "none", fontSize: 11.5, fontWeight: 600, color: "var(--cx-ok)", background: "rgba(18,133,90,0.1)", padding: "3px 9px", borderRadius: 999 }}><Dot /> On track</span>
      </div>
      <div style={{ marginTop: "var(--sp-group)", display: "flex", gap: 30 }}>
        <Stat v={P.price} l="Agreed price" />
        <Stat v="12 Dec" l="Completion" />
        <Stat v={`${P.progressDay}/${P.progressTotal}`} l="Progress" />
      </div>
      <div className="cx-hair" style={{ marginTop: "var(--sp-group)", paddingTop: "var(--sp-related)" }}>
        <p className="cx-secondary">Stage: At exchange. {P.action}.</p>
        <p className="cx-secondary" style={{ marginTop: "var(--sp-tight)" }}>{P.update}</p>
        <p className="cx-meta" style={{ marginTop: "var(--sp-tight)" }}>Seller Sarah Mitchell · Ref {P.ref} · {P.updatedAt}</p>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: "var(--sp-related)" }}>
        <button className="cx-btn">Send update</button>
        <button className="cx-btn-quiet">View file</button>
      </div>
    </div>
  );
}

/* B — Architectural minimalism: a quiet frame, left-aligned, whitespace does the
   grouping. An aligned fact column (no labels shouting), the action given room,
   the price just one figure among several. No dividers, no eyebrow, no pill. */
function MasterB() {
  const Fact = ({ k, v }: { k: string; v: React.ReactNode }) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16 }}>
      <span className="cx-secondary" style={{ color: "var(--cx-fg3)" }}>{k}</span>
      <span className="cx-secondary cx-tnum" style={{ color: "var(--cx-fg)", fontWeight: 500 }}>{v}</span>
    </div>
  );
  return (
    <div className="cx-surface" style={{ width: W, padding: "calc(var(--sp-card) + 4px)" }}>
      <h3 className="cx-card">{P.address}</h3>
      <p className="cx-secondary" style={{ marginTop: "var(--sp-text)" }}>{P.locality}, {P.postcode}</p>

      <div style={{ marginTop: "var(--sp-group)", display: "flex", flexDirection: "column", gap: "var(--sp-tight)" }}>
        <Fact k="Stage" v="At exchange, on track" />
        <Fact k="Completion" v={P.completion} />
        <Fact k="Agreed price" v={P.price} />
      </div>

      <p className="cx-body" style={{ marginTop: "var(--sp-group)" }}>{P.action}.</p>
      <p className="cx-secondary" style={{ marginTop: "var(--sp-related)" }}>{P.update}, {P.updatedAt}.</p>

      <div style={{ marginTop: "var(--sp-group)", display: "flex", alignItems: "center", gap: 18 }}>
        <button className="cx-btn" style={{ background: "transparent", color: "var(--cx-accent)", padding: 0, height: "auto", fontSize: 14 }}>Send update</button>
        <button className="cx-btn-quiet" style={{ padding: 0, height: "auto" }}>View file</button>
      </div>
    </div>
  );
}

/* C — Apple-inspired: one focal statement (what stage, completing when), generous
   breathing room, everything else restrained and grouped beneath it. */
function MasterC() {
  return (
    <div className="cx-surface-soft" style={{ width: W, padding: "calc(var(--sp-card) + 8px)" }}>
      <h3 className="cx-card">{P.address}</h3>
      <p className="cx-secondary" style={{ marginTop: "var(--sp-text)" }}>{P.locality}</p>

      <div style={{ marginTop: "calc(var(--sp-section) - 4px)" }}>
        <div className="cx-section" style={{ display: "flex", alignItems: "center", gap: 9 }}><Dot /> At exchange</div>
        <p className="cx-body" style={{ marginTop: "var(--sp-tight)", color: "var(--cx-fg2)" }}>Completing {P.completion}.</p>
      </div>

      <p className="cx-body" style={{ marginTop: "var(--sp-group)" }}>{P.action}.</p>

      <div style={{ marginTop: "calc(var(--sp-section) - 4px)", display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <p className="cx-meta">Agreed price</p>
          <p className="cx-num-sm" style={{ marginTop: 3 }}>{P.price}</p>
        </div>
        <button className="cx-btn">Send update</button>
      </div>
    </div>
  );
}

/* D — Professional density: everything visible, tight but calm, strongly aligned,
   scannable at a glance. Address and status share the top line; a compact fact
   strip; the action is the one line that carries weight. One hairline only. */
function MasterD() {
  return (
    <div className="cx-surface" style={{ width: W, padding: "calc(var(--sp-card) - 4px)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <h3 className="cx-card">{P.address}</h3>
        <span className="cx-status"><Dot /> At exchange</span>
      </div>
      <p className="cx-meta" style={{ marginTop: 2 }}>{P.locality}, {P.postcode}</p>

      <div style={{ marginTop: "var(--sp-related)", display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
        {[["Completion", "12 Dec"], ["Price", "£485k"], ["Progress", `${P.progressDay}/${P.progressTotal}`]].map(([k, v]) => (
          <div key={k}>
            <p className="cx-meta">{k}</p>
            <p className="cx-num-sm cx-tnum" style={{ marginTop: 2, fontSize: 14.5 }}>{v}</p>
          </div>
        ))}
      </div>

      <div className="cx-hair" style={{ marginTop: "var(--sp-related)", paddingTop: "var(--sp-related)" }}>
        <p className="cx-body" style={{ fontWeight: 500 }}>{P.action}.</p>
        <p className="cx-secondary" style={{ marginTop: "var(--sp-tight)" }}>{P.update}</p>
      </div>

      <div style={{ marginTop: "var(--sp-related)", display: "flex", alignItems: "center", gap: 8 }}>
        <button className="cx-btn" style={{ height: 32 }}>Send update</button>
        <button className="cx-btn-quiet" style={{ height: 32 }}>View file</button>
        <span className="cx-meta" style={{ marginLeft: "auto" }}>{P.updatedAt}</span>
      </div>
    </div>
  );
}

/* E — Signature TSP: operational-first. The stage and the one outstanding action
   lead the hierarchy; the completion date anchors it; the price and parties sit
   quietly below. Grouping comes from whitespace and alignment, with a single
   hairline separating "where it is" from "what's happened". No eyebrow, no pill,
   no dots-as-punctuation — calm, considered, unmistakably operational. */
function MasterE() {
  return (
    <div className="cx-surface-soft" style={{ width: W, padding: "var(--sp-card)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <h3 className="cx-card">{P.address}</h3>
        <span className="cx-status"><Dot /> On track</span>
      </div>
      <p className="cx-secondary" style={{ marginTop: "var(--sp-text)" }}>{P.locality}, {P.postcode}</p>

      <div style={{ marginTop: "var(--sp-group)" }}>
        <p className="cx-panel">At exchange, completing {P.completion}</p>
        <p className="cx-body" style={{ marginTop: "var(--sp-tight)" }}>{P.action}, {P.actionDue}.</p>
        <div style={{ marginTop: "var(--sp-related)" }}><Progress /></div>
      </div>

      <div className="cx-hair" style={{ marginTop: "var(--sp-group)", paddingTop: "var(--sp-related)" }}>
        <p className="cx-secondary">{P.update}</p>
        <div style={{ marginTop: "var(--sp-related)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <span className="cx-meta" style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{P.price} agreed with {P.seller}</span>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flex: "none" }}>
            <button className="cx-btn" style={{ height: 32 }}>Send update</button>
            <button className="cx-btn-quiet" style={{ height: 32 }}>Open</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export const MASTER: Record<string, { name: string; blurb: string; Comp: () => React.ReactNode }> = {
  A: { name: "A · Current TSP", blurb: "Today's habits: uppercase eyebrow, dominant price, middle-dot meta, dividers, a status pill.", Comp: MasterA },
  B: { name: "B · Architectural minimalism", blurb: "Whitespace and an aligned fact column do the grouping. No dividers, no badges; price is one figure, not the headline.", Comp: MasterB },
  C: { name: "C · Apple-inspired", blurb: "One focal statement — the stage and completion — with generous air; everything else restrained beneath it.", Comp: MasterC },
  D: { name: "D · Professional density", blurb: "Everything visible, tight but calm and strongly aligned. One hairline. Scannable at a glance for a busy desk.", Comp: MasterD },
  E: { name: "E · Signature TSP", blurb: "Operational-first: stage and the one outstanding action lead; the date anchors; price and parties sit quietly. Calm, aligned, unmistakably a working tool.", Comp: MasterE },
};

export const MASTER_ORDER = ["A", "B", "C", "D", "E"] as const;
