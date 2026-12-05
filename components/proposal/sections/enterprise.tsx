"use client";

import { Chapter } from "./_section";
import { Eyebrow, Pull, Reveal } from "../ui";

const SEGMENTS = [
  { label: "Independent agent", note: "Simple, uncluttered" },
  { label: "Growing office", note: "More structure" },
  { label: "Multi-branch business", note: "Oversight & control" },
  { label: "Enterprise group", note: "Depth & integration" },
];

export function Enterprise() {
  return (
    <Chapter id="enterprise" alt>
      <header className="prop-head" style={{ maxWidth: "48rem" }}>
        <Eyebrow num="03">Thinking bigger</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>Have we been thinking too small?</p>
      </header>

      <div className="prop-split">
        <div className="prop-split-aside"><Eyebrow>The realisation</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">One thing that stuck with me from our recent conversations was the discussion around Boardwalk potentially doing something like <strong>80 exchanges a month</strong>. Much of my thinking had been shaped, almost unconsciously, around the independent agent and the smaller office — the businesses I set out to help. Sitting with your numbers made me reconsider the scale TSP should be built for.</p>
          <p className="prop-body">An agency operating at your scale is not simply a larger version of a small one. It has genuinely different needs: multiple teams and branches, more complex oversight, higher reliability expectations, proper permissions, integrations with the systems you already run, reporting that holds up at volume, and migrations that cannot afford to go wrong. Developing alongside an agency with Boardwalk&rsquo;s scale and ambition gives us the opportunity to build against enterprise-level operational requirements — while continuing to serve smaller independent agencies.</p>
          <p className="prop-body">This does not mean the independent and smaller-agency approach was wrong; that market is real and remains part of the plan. It means designing the underlying infrastructure so it can support both ends of the market, with a user experience tailored appropriately to each.</p>
        </div>
      </div>

      <Reveal>
        <div style={{ margin: "clamp(3rem, 6vw, 5rem) 0", textAlign: "center" }}>
          <Pull style={{ fontStyle: "normal", fontWeight: 480, maxWidth: "22ch", marginInline: "auto" }}>
            Build to handle the biggest. <span className="prop-coral-text">Design to be accessible to the smallest.</span>
          </Pull>
        </div>
      </Reveal>

      {/* Spectrum diagram */}
      <Reveal>
        <div className="prop-card prop-card--pad">
          <div className="prop-spectrum">
            {SEGMENTS.map((s, i) => (
              <div key={s.label} className="prop-spectrum-col" style={{ ["--i" as string]: i }}>
                <div className="prop-spectrum-bar" style={{ height: `${44 + i * 26}px` }} />
                <div className="prop-spectrum-label">{s.label}</div>
                <div className="prop-caption">{s.note}</div>
              </div>
            ))}
          </div>
          <div className="prop-spectrum-base">
            <span>One shared infrastructure — reliability · security · permissions · scalability</span>
          </div>
        </div>
      </Reveal>

      <div className="prop-split" style={{ marginTop: "clamp(2.5rem, 5vw, 3.5rem)" }}>
        <div className="prop-split-aside"><Eyebrow>Why it matters</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">The principle is that the platform&rsquo;s foundations — reliability, security, permissions, scalability — are built to a standard that serves a large, multi-branch operation, while the experience each customer sees is shaped to their size. A solo agent should find it simple and uncluttered; an enterprise group should find the depth and control it needs. One infrastructure, two very different experiences on top of it.</p>
          <p className="prop-body">There is a strategic consequence worth stating plainly. The aim is for TSP to be a business that can succeed on its own, with its own customer base and its own momentum, rather than a bespoke system built around any single agency. A broad, diverse customer base makes TSP stronger and more sustainable — which is good for the product, and good for everyone who holds a stake in it.</p>
        </div>
      </div>

      <style>{`
        .prop-spectrum { display: grid; grid-template-columns: repeat(4, 1fr); gap: clamp(0.75rem, 2vw, 1.75rem); align-items: end; }
        .prop-spectrum-col { text-align: center; }
        .prop-spectrum-bar { background: linear-gradient(180deg, var(--prop-coral-soft), var(--prop-coral)); border-radius: 8px 8px 0 0; margin-bottom: 0.7rem; opacity: calc(0.55 + var(--i) * 0.15); }
        .prop-spectrum-label { font-weight: 640; font-size: 0.95rem; color: var(--prop-ink); }
        .prop-spectrum-base { margin-top: 0.5rem; padding-top: 0.9rem; border-top: 2px solid var(--prop-coral); text-align: center; }
        .prop-spectrum-base span { font-size: 0.82rem; font-weight: 600; color: var(--prop-ink-3); letter-spacing: 0.01em; }
        @media (max-width: 640px) { .prop-spectrum { grid-template-columns: 1fr 1fr; gap: 1rem; } }
      `}</style>
    </Chapter>
  );
}
