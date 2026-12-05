"use client";

import { Chip, PButton } from "../ui";

export function Cover({ onExplore }: { onExplore: () => void }) {
  return (
    <section id="sec-cover" className="prop-cover">
      <div className="prop-cover-grid prop-frame prop-frame--wide">
        <div className="prop-cover-copy">
          <div className="prop-wrap" style={{ marginBottom: "2rem" }}>
            <Chip tone="coral">Confidential</Chip>
            <Chip>Strategic partnership proposal</Chip>
            <Chip>Bristol · 11 December 2026</Chip>
          </div>
          <p className="prop-eyebrow" style={{ marginBottom: "1.4rem" }}>The Sales Progressor × Boardwalk Property Co</p>
          <h1 className="prop-display">Beyond<br />Sales<br />Progression<span className="prop-stop">.</span></h1>
          <p className="prop-lede" style={{ marginTop: "1.8rem", maxWidth: "30ch" }}>
            Building the next generation of estate agency technology. Built around a real agency. Designed for the wider industry.
          </p>
          <div className="prop-wrap" style={{ marginTop: "2.2rem", alignItems: "center", gap: "1.25rem" }}>
            <PButton onClick={onExplore}>
              Begin reading
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden><path d="M8 3v9m0 0l-3.5-3.5M8 12l3.5-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </PButton>
            <span className="prop-caption" style={{ maxWidth: "26ch" }}>Prepared by Ellis Askey for Nick and Jack.</span>
          </div>
        </div>
        <div className="prop-cover-art" aria-hidden><NetworkMotif /></div>
      </div>

      {/* Central proposition — the hook */}
      <div className="prop-feature prop-cover-prop">
        <div className="prop-frame">
          <p className="prop-eyebrow" style={{ color: "var(--prop-coral-soft)", marginBottom: "1.3rem" }}>The proposition</p>
          <p className="prop-statement" style={{ maxWidth: "20ch", fontSize: "clamp(1.9rem, 4.6vw, 3.4rem)" }}>
            What if every operational problem we solve for Boardwalk became a{" "}
            <span style={{ color: "var(--prop-coral-soft)" }}>commercial opportunity</span> across the entire industry?
          </p>
        </div>
      </div>

      <style>{`
        .prop-cover { position: relative; }
        .prop-cover-grid { min-height: 100vh; display: grid; grid-template-columns: 1.05fr 0.95fr; align-items: center; gap: clamp(1.5rem, 4vw, 3.5rem); padding-block: clamp(5rem, 10vh, 7rem) clamp(2rem, 5vh, 4rem); }
        .prop-cover-art { display: flex; justify-content: center; }
        .prop-cover-prop { padding-block: clamp(3rem, 7vw, 5.5rem); }
        @media (max-width: 900px) {
          .prop-cover-grid { grid-template-columns: 1fr; min-height: auto; padding-top: 6rem; }
          .prop-cover-art { order: 2; max-width: 440px; margin-top: 1rem; }
        }
      `}</style>
    </section>
  );
}

function NetworkMotif() {
  // An architectural network growing from a single coral core: agency nodes,
  // chain links between them, radiating outward. Quietly premium line-art.
  const nodes = [
    { x: 250, y: 60, r: 13 }, { x: 410, y: 130, r: 11 }, { x: 440, y: 290, r: 13 },
    { x: 330, y: 400, r: 10 }, { x: 150, y: 400, r: 12 }, { x: 60, y: 270, r: 11 },
    { x: 80, y: 120, r: 10 }, { x: 250, y: 250, r: 0 },
  ];
  const cx = 250, cy = 250;
  const links: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 0], [0, 4], [1, 5], [2, 6]];
  return (
    <svg width="100%" viewBox="0 0 500 460" fill="none" style={{ maxWidth: 480 }}>
      <defs>
        <radialGradient id="prop-core" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="var(--prop-coral-soft)" />
          <stop offset="1" stopColor="var(--prop-coral-deep)" />
        </radialGradient>
      </defs>
      {/* spokes from core */}
      <g stroke="var(--prop-line-2)" strokeWidth="1">
        {nodes.slice(0, 7).map((n, i) => <line key={i} x1={cx} y1={cy} x2={n.x} y2={n.y} />)}
      </g>
      {/* chain links between agencies */}
      <g stroke="var(--prop-line)" strokeWidth="1" strokeDasharray="2 5">
        {links.map(([a, b], i) => <line key={i} x1={nodes[a].x} y1={nodes[a].y} x2={nodes[b].x} y2={nodes[b].y} />)}
      </g>
      {/* agency nodes */}
      {nodes.slice(0, 7).map((n, i) => (
        <g key={i} className="prop-float" style={{ animationDelay: `${i * 0.4}s` }}>
          <circle cx={n.x} cy={n.y} r={n.r} fill="var(--prop-surface)" stroke="var(--prop-ink-3)" strokeWidth="1.3" />
          <path d={`M ${n.x - n.r * 0.45} ${n.y + n.r * 0.35} l ${n.r * 0.45} ${-n.r * 0.55} l ${n.r * 0.45} ${n.r * 0.55} v ${n.r * 0.5} h ${-n.r * 0.9} z`} fill="none" stroke="var(--prop-ink-3)" strokeWidth="1" strokeLinejoin="round" />
        </g>
      ))}
      {/* coral core */}
      <circle cx={cx} cy={cy} r="42" fill="url(#prop-core)" />
      <circle cx={cx} cy={cy} r="42" fill="none" stroke="var(--prop-coral)" strokeWidth="1" opacity="0.4" className="prop-pulse" />
      <text x={cx} y={cy + 5} textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff" letterSpacing="0.04em">TSP</text>
      <style>{`
        @keyframes prop-floaty { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
        .prop-float { animation: prop-floaty 5s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
        @keyframes prop-pulsey { 0% { transform: scale(1); opacity: 0.5; } 100% { transform: scale(1.5); opacity: 0; } }
        .prop-pulse { transform-box: fill-box; transform-origin: center; animation: prop-pulsey 3.5s ease-out infinite; }
        @media (prefers-reduced-motion: reduce) { .prop-float, .prop-pulse { animation: none; } }
      `}</style>
    </svg>
  );
}
