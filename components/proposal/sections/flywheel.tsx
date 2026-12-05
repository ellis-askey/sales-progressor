"use client";

import { useState } from "react";
import { Chapter } from "./_section";
import { Eyebrow, Reveal } from "../ui";
import { useBeacon } from "../analytics-client";

interface Stage { id: string; label: string; why: string; contributes: string; connects: string; measure: string }
const STAGES: Stage[] = [
  { id: "develop", label: "Boardwalk-led development", why: "Real operational requirements produce reusable products.", contributes: "Functionality we can sell to the whole industry.", connects: "More to offer brings in more agencies.", measure: "Reusable features released." },
  { id: "agencies", label: "More agencies", why: "Awareness and adoption start the cycle.", contributes: "Each brings real sales and genuine daily usage.", connects: "More agencies mean more transactions and chains.", measure: "Active agencies, activation rate." },
  { id: "transactions", label: "Transactions & chains", why: "The raw material for everything downstream.", contributes: "Live sales and connected property chains.", connects: "Chains introduce further agencies; data accumulates.", measure: "Live transactions, chain coverage." },
  { id: "insight", label: "Operational insight", why: "A record of how transactions progress and stall takes years to build.", contributes: "A growing, higher-quality dataset.", connects: "Supports better intelligence and automation.", measure: "Data coverage and quality." },
  { id: "intelligence", label: "Better intelligence", why: "Turns accumulated data into an advantage agencies can feel.", contributes: "Forecasting, blocker detection, automation.", connects: "A more useful platform retains customers.", measure: "Feature adoption, time saved." },
  { id: "value", label: "Value & retention", why: "A more useful platform is harder to leave and easier to recommend.", contributes: "Retention and word of mouth.", connects: "Lowers the cost of the next customer.", measure: "Retention, referrals." },
  { id: "revenue", label: "Revenue reinvested", why: "Revenue funds the next turn of the wheel.", contributes: "Reinvested into product and marketing.", connects: "Back to development and acquisition.", measure: "Revenue, reinvestment rate." },
];
const COMBO = ["Technology", "Transaction insight", "Operational expertise", "Customer relationships", "Connected chains", "Professional networks", "Continued development"];

export function Flywheel() {
  const { track } = useBeacon();
  const [i, setI] = useState(0);
  const active = STAGES[i];
  const pick = (n: number) => { setI(n); track("section_expand", { sectionId: "flywheel", detail: `stage:${STAGES[n].id}` }); };

  const size = 440, cx = 220, cy = 220, R = 150, N = STAGES.length;
  const node = (k: number) => { const a = (-90 + k * (360 / N)) * (Math.PI / 180); return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), a }; };

  return (
    <Chapter id="flywheel" feature frame="wide">
      <header className="prop-head" style={{ maxWidth: "50rem" }}>
        <Eyebrow num="08">The flywheel</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>The advantage that grows with every transaction.</p>
        <p className="prop-lede" style={{ marginTop: "1.3rem", maxWidth: "44rem" }}>A competitor could replicate our features. What they cannot replicate quickly is everything that accumulates behind them — and which takes years to build.</p>
      </header>

      <div className="prop-fly">
        <div className="prop-fly-diagram">
          <svg width="100%" viewBox={`0 0 ${size} ${size + 40}`} style={{ maxWidth: 480 }} role="img" aria-label="Growth flywheel">
            <circle cx={cx} cy={cy} r={R} fill="none" stroke="var(--prop-night-line)" strokeWidth="1.5" strokeDasharray="2 7" />
            {STAGES.map((_, k) => { const a = node(k), b = node((k + 1) % N); return <path key={k} d={`M ${a.x} ${a.y} A ${R} ${R} 0 0 1 ${b.x} ${b.y}`} fill="none" stroke={k === i ? "var(--prop-coral)" : "var(--prop-night-line)"} strokeWidth={k === i ? 3 : 1.5} />; })}
            <circle cx={cx} cy={cy} r="62" fill="var(--prop-coral)" opacity="0.14" />
            <text x={cx} y={cy - 4} textAnchor="middle" fontSize="18" fontWeight="800" fill="var(--prop-night-ink)">TSP</text>
            <text x={cx} y={cy + 14} textAnchor="middle" fontSize="8.5" fill="var(--prop-night-ink-3)">Compounding value</text>
            {STAGES.map((s, k) => {
              const p = node(k); const on = k === i;
              const lx = cx + (R + 30) * Math.cos(p.a), ly = cy + (R + 30) * Math.sin(p.a);
              const anchor = Math.abs(Math.cos(p.a)) < 0.3 ? "middle" : Math.cos(p.a) > 0 ? "start" : "end";
              return (
                <g key={s.id} style={{ cursor: "pointer" }} onClick={() => pick(k)}>
                  <circle cx={p.x} cy={p.y} r={on ? 17 : 13} fill={on ? "var(--prop-coral)" : "var(--prop-night-2)"} stroke={on ? "var(--prop-coral)" : "var(--prop-night-line)"} strokeWidth="1.5" />
                  <text x={p.x} y={p.y + 1} textAnchor="middle" dominantBaseline="middle" fontSize="11" fontWeight="700" fill={on ? "#fff" : "var(--prop-night-ink-2)"}>{k + 1}</text>
                  <text x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle" fontSize="9" fontWeight={on ? 700 : 500} fill={on ? "var(--prop-night-ink)" : "var(--prop-night-ink-3)"}>
                    {s.label.split(" & ").map((w, j, arr) => <tspan key={j} x={lx} dy={j === 0 ? 0 : 10}>{w}{j < arr.length - 1 ? " &" : ""}</tspan>)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="prop-fly-detail" aria-live="polite">
          <p className="prop-eyebrow" style={{ color: "var(--prop-coral-soft)", marginBottom: 6 }}>Stage {i + 1}</p>
          <h3 className="prop-h2" style={{ color: "var(--prop-night-ink)", marginBottom: "1.3rem" }}>{active.label}</h3>
          <dl className="prop-fly-dl">
            {[["Why it matters", active.why], ["How it contributes", active.contributes], ["How it connects", active.connects], ["What we'd measure", active.measure]].map(([t, d]) => (
              <div key={t}><dt className="prop-eyebrow" style={{ color: "var(--prop-night-ink-3)", marginBottom: 3 }}>{t}</dt><dd className="prop-body" style={{ margin: 0, fontSize: "0.98rem", color: "var(--prop-night-ink)" }}>{d}</dd></div>
            ))}
          </dl>
        </div>
      </div>

      <div className="prop-split" style={{ marginTop: "clamp(2.5rem, 5vw, 4rem)" }}>
        <div className="prop-split-aside"><Eyebrow>Why it compounds</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">It compounds because each turn makes the next easier. A larger, higher-quality dataset can support better forecasting and automation; a more useful platform retains customers and earns word of mouth; stronger retention and referral lower the cost of the next customer.</p>
          <p className="prop-body">Two honest boundaries. I am not claiming TSP is impossible to replicate, or that more data automatically produces better forecasting — accuracy depends on data quality and how it is used. And customer data is not ours to use freely: any cross-agency insight must respect permissions, confidentiality, data protection and proper anonymisation.</p>
          <p className="prop-body">Where the genuine, defensible advantage lies is in the <strong>combination</strong>, built up together over time:</p>
          <div className="prop-combo">{COMBO.map((c, k) => <span key={c} className="prop-combo-chip">{c}{k < COMBO.length - 1 && <span className="prop-combo-plus" aria-hidden>+</span>}</span>)}</div>
          <p className="prop-body">That combination is far harder to copy than any single part.</p>
        </div>
      </div>

      <style>{`
        .prop-fly { display: grid; grid-template-columns: minmax(0, 480px) minmax(0, 1fr); gap: clamp(1.5rem, 4vw, 3rem); align-items: center; }
        .prop-fly-diagram { display: flex; justify-content: center; }
        .prop-fly-dl { display: grid; gap: 1.1rem; margin: 0; }
        .prop-combo { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin: 0.4rem 0; }
        .prop-combo-chip { font-size: 0.85rem; font-weight: 600; color: var(--prop-night-ink); display: inline-flex; align-items: center; gap: 0.5rem; }
        .prop-combo-plus { color: var(--prop-coral-soft); font-weight: 700; }
        @media (max-width: 880px) { .prop-fly { grid-template-columns: 1fr; } }
      `}</style>
    </Chapter>
  );
}
