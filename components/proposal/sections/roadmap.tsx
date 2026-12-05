"use client";

import { useState } from "react";
import { Chapter } from "./_section";
import { Eyebrow, TickList, cx } from "../ui";

interface Phase { n: string; title: string; product: string[]; commercial: string[]; outcome: string }
const PHASES: Phase[] = [
  { n: "01", title: "Establish the foundation", product: ["Onboard Boardwalk", "Agree success measures", "Refine migration & core progression workflows"], commercial: ["Agree the partnership & funding", "Start marketing TSP straight away"], outcome: "A credible product and a launchpad for growth." },
  { n: "02", title: "Expand the operational platform", product: ["Review subscriptions & workflows", "Build production-ready forms, tasks & modules", "Expand integrations & the progressor network"], commercial: ["Build credibility & grow the customer base", "Gather feedback", "Introduce competitively-priced modules"], outcome: "More reasons to adopt, and more value per customer." },
  { n: "03", title: "Scale nationally", product: ["Strengthen onboarding, support & reliability", "Advance AI & automation", "Recruit where justified"], commercial: ["Establish repeatable acquisition", "Demonstrate outcomes through case studies", "Track sustainable margins"], outcome: "Repeatable, sustainable commercial growth." },
  { n: "04", title: "Build the wider ecosystem", product: ["Extend commercially-proven modules", "Secure AI connectivity across authorised workflows"], commercial: ["Grow the professional network", "Explore consolidating the remaining agency software"], outcome: "A broader agency operating platform." },
];

export function Roadmap() {
  const [i, setI] = useState(0);
  const p = PHASES[i];
  return (
    <Chapter id="roadmap" alt frame="wide">
      <header className="prop-head" style={{ maxWidth: "48rem" }}>
        <Eyebrow num="16">The roadmap</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>A phased route to the wider vision.</p>
        <p className="prop-lede prop-measure" style={{ marginTop: "1.3rem" }}>Product and commercial run as parallel workstreams, and growth starts immediately — not after the platform is finished.</p>
      </header>

      <div className="prop-rm-track" role="tablist" aria-label="Roadmap phases">
        {PHASES.map((ph, k) => (
          <button key={ph.n} role="tab" aria-selected={k === i} className={cx("prop-rm-node")} data-active={k === i} data-done={k < i} onClick={() => setI(k)}>
            <span className="prop-rm-num">{ph.n}</span>
            <span className="prop-rm-title">{ph.title}</span>
          </button>
        ))}
      </div>

      <div className="prop-card prop-card--pad" style={{ marginTop: "1.5rem" }} aria-live="polite">
        <div className="prop-two" style={{ gap: "clamp(1.5rem, 4vw, 3rem)", alignItems: "start" }}>
          <div>
            <p className="prop-eyebrow" style={{ marginBottom: "0.9rem" }}>Product & operations</p>
            <TickList items={p.product} />
          </div>
          <div>
            <p className="prop-eyebrow" style={{ marginBottom: "0.9rem" }}>Commercial</p>
            <TickList items={p.commercial} />
          </div>
        </div>
        <div className="prop-feature" style={{ borderRadius: "var(--prop-r)", padding: "1.1rem 1.4rem", marginTop: "1.6rem" }}>
          <span className="prop-eyebrow" style={{ color: "var(--prop-coral-soft)" }}>Unlocks</span>
          <p className="prop-h3" style={{ color: "var(--prop-night-ink)", marginTop: 6 }}>{p.outcome}</p>
        </div>
      </div>

      <p className="prop-caption prop-measure" style={{ marginTop: "1.5rem" }}>Every proposed addition clears the same bar: does it solve a recurring problem, does it provide genuine value, and is it commercially sustainable? These are proposed phases, not fixed delivery dates; the workstreams overlap, and scope, spending and resourcing get agreed as the business grows.</p>

      <style>{`
        .prop-rm-track { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.5rem; margin-top: clamp(1.5rem, 3vw, 2.5rem); }
        .prop-rm-node { display: flex; flex-direction: column; align-items: flex-start; gap: 0.6rem; text-align: left; background: transparent; border: 0; cursor: pointer; font-family: inherit; padding: 0 0 1rem; border-bottom: 2px solid var(--prop-line); transition: border-color 0.2s ease; }
        .prop-rm-node[data-active="true"] { border-color: var(--prop-coral); }
        .prop-rm-node[data-done="true"] { border-color: var(--prop-coral-soft); }
        .prop-rm-num { width: 34px; height: 34px; border-radius: 999px; display: grid; place-items: center; font-weight: 700; font-size: 0.8rem; background: var(--prop-surface); border: 1.5px solid var(--prop-line-2); color: var(--prop-ink-3); transition: all 0.18s ease; }
        .prop-rm-node[data-active="true"] .prop-rm-num { background: var(--prop-coral); border-color: var(--prop-coral); color: #fff; }
        .prop-rm-title { font-size: 0.9rem; font-weight: 640; color: var(--prop-ink-3); }
        .prop-rm-node[data-active="true"] .prop-rm-title { color: var(--prop-ink); }
        @media (max-width: 760px) { .prop-rm-track { grid-template-columns: 1fr 1fr; } }
      `}</style>
    </Chapter>
  );
}
