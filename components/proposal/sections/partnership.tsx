"use client";

import { Chapter } from "./_section";
import { Eyebrow, Reveal } from "../ui";

const ROLES = [
  { who: "Ellis", role: "Product & technology", body: "Product vision, development, design, architecture, AI, integrations, infrastructure, security and the technical roadmap — turning our operational ideas into reliable software that scales, and making sure what we build is genuinely reusable rather than a pile of one-offs." },
  { who: "Nick & Jack", role: "Commercial growth", body: "Marketing, positioning, customer acquisition, industry relationships and commercial development. Your specific responsibilities are something we'd shape around your individual strengths and interests." },
  { who: "Boardwalk", role: "Operational development partner", body: "Both a flagship customer and our principal operational development partner: you identify the tools and workflows that would genuinely improve a real, growing agency; I build them to a commercial standard; you get early access and feed back through daily use." },
];

export function Partnership() {
  return (
    <Chapter id="partnership" alt>
      <header className="prop-head" style={{ maxWidth: "48rem" }}>
        <Eyebrow num="05">The partnership</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>Complementary strengths. A shared ambition.</p>
        <p className="prop-lede prop-measure" style={{ marginTop: "1.3rem" }}>This works because the three of us bring genuinely different things. It is a partnership built on three contributions, not a management hierarchy.</p>
      </header>

      <div className="prop-roles">
        {ROLES.map((r, i) => (
          <Reveal key={r.who} delay={i * 80} className="prop-role">
            <div className="prop-role-head">
              <span className="prop-role-num prop-tabular">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <p className="prop-eyebrow" style={{ marginBottom: "0.35rem" }}>{r.who}</p>
                <h3 className="prop-h2">{r.role}</h3>
              </div>
            </div>
            <p className="prop-body" style={{ fontSize: "1rem", marginTop: "0.9rem" }}>{r.body}</p>
          </Reveal>
        ))}
      </div>

      <Reveal>
        <div className="prop-feature" style={{ borderRadius: "var(--prop-r-lg)", padding: "clamp(1.6rem, 4vw, 2.6rem)", marginTop: "clamp(2rem, 4vw, 3rem)", textAlign: "center" }}>
          <div className="prop-role-arrows" aria-hidden>
            {[0, 1, 2].map((i) => <svg key={i} width="16" height="22" viewBox="0 0 16 22" fill="none"><path d="M8 0v16m0 0l-4-4m4 4l4-4" stroke="var(--prop-coral-soft)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>)}
          </div>
          <p className="prop-h2" style={{ color: "var(--prop-night-ink)", maxWidth: "26ch", marginInline: "auto" }}>A shared strategy, and a nationally scalable technology business.</p>
        </div>
      </Reveal>

      <div className="prop-split" style={{ marginTop: "clamp(2.5rem, 5vw, 3.5rem)" }}>
        <div className="prop-split-aside"><Eyebrow>How we&rsquo;d work</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">The combination is the point. You bring a deep understanding of what makes an agency successful commercially; I bring the ability to translate that into technology that works and scales. Software for this industry is too often built by people who have never run an agency, or stalls because the people who understand the business cannot build the product. This partnership has both.</p>
          <p className="prop-body">We&rsquo;d agree the wider strategy, the commercial objectives and the budgets together, and each of us would have the autonomy to deliver within our own area. A monthly product and strategy review to agree priorities based on operational value, wider demand, cost and complexity. The larger decisions — major commercial commitments, recruitment, investment — shaped jointly. This is about combining complementary strengths, not creating management layers.</p>
          <p className="prop-body">One distinction stays crisp throughout, because it matters legally and commercially: <strong>Boardwalk&rsquo;s relationship with TSP as a customer is separate from your potential involvement as shareholders and strategic partners in TSP.</strong> Two different relationships, kept cleanly apart.</p>
        </div>
      </div>

      <style>{`
        .prop-roles { display: grid; grid-template-columns: repeat(3, 1fr); gap: clamp(1rem, 2.5vw, 2rem); }
        .prop-role { border-top: 2px solid var(--prop-coral); padding-top: 1.4rem; }
        .prop-role-head { display: grid; grid-template-columns: auto 1fr; gap: 0.8rem; align-items: start; }
        .prop-role-num { font-size: 0.85rem; font-weight: 700; color: var(--prop-ink-3); padding-top: 0.15rem; }
        .prop-role-arrows { display: flex; justify-content: center; gap: clamp(4rem, 20vw, 10rem); marginBottom: 1rem; margin-bottom: 1.2rem; }
        @media (max-width: 820px) { .prop-roles { grid-template-columns: 1fr; } .prop-role-arrows { gap: 3rem; } }
      `}</style>
    </Chapter>
  );
}
