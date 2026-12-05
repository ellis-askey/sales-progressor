"use client";

import { Chapter } from "./_section";
import { Eyebrow, Pull, Reveal, CountUp, TickList, num } from "../ui";

const FRAGMENTS = [
  "Separate software subscriptions that don't talk to each other",
  "Workflows that live in people's heads, inboxes and spreadsheets",
  "Communication scattered across email, phone, WhatsApp and portals",
  "Transactions progressed largely by manual chasing",
  "Professional relationships — solicitors, brokers, surveyors — tracked ad hoc",
  "Property chains nobody has a complete view of",
  "A buyer and seller experience that is often poor",
  "Historical information lost the moment a sale completes",
  "Reporting stitched together after the fact",
  "Staff administration bolted on wherever it fits",
];

const MEASURES = [
  "Mandatory upfront digital sales packs, before a property is listed",
  "Digital property logbooks and common data standards",
  "Reusable digital identity and streamlined anti-money-laundering checks",
  "Binding conditional contracts, with penalties for withdrawal",
  "A Smart Data scheme for property information",
  "Professionalisation of estate agents through a Code of Practice",
];

const PHASES = [
  { when: "Now — 2026", what: "Listing-information guidance, a non-statutory Code of Practice for agents, and voluntary identification of sales-pack data standards.", tag: "Active / non-legislative" },
  { when: "Next — 2027–2028", what: "A professional charter, consultation on mandatory agent qualifications, and consultation on the Smart Data scheme and leasehold reforms.", tag: "Consultation" },
  { when: "By the end of this Parliament", what: "Legislation to require sales packs before listing, binding contracts, and the data standards that make digital packs and logbooks standard.", tag: "Proposed legislation" },
];

export function WhyNow() {
  return (
    <Chapter id="why-now" feature frame="wide">
      <header className="prop-head" style={{ maxWidth: "52rem" }}>
        <Eyebrow num="02">Why now</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>
          The industry is pouring its energy into winning instructions. The harder, more valuable problem is what happens after you&rsquo;ve won them.
        </p>
      </header>

      <div className="prop-split" style={{ marginBottom: "clamp(2.5rem, 5vw, 4rem)" }}>
        <div className="prop-split-aside"><Eyebrow>The fragmented agency</Eyebrow></div>
        <div className="prop-flow">
          <p className="prop-body">The energy in estate agency technology is overwhelmingly pointed at the top of the funnel and at the newest tools: portals, Rightmove and Zoopla, lead generation, valuations, and — lately — adding AI to almost everything. Those are real markets and genuinely useful. They are also crowded, and mostly about winning instructions rather than running the business once you&rsquo;ve won them.</p>
          <p className="prop-body">The part that stays stubbornly difficult is the operational middle: how an agency works day to day, and how a transaction is progressed from an accepted offer to a set of keys. In my assessment that is still spread across too many disconnected places.</p>
          <div className="prop-frag-grid">
            {FRAGMENTS.map((f, i) => (
              <Reveal key={i} delay={i * 30} className="prop-frag"><span className="prop-frag-dot" aria-hidden />{f}</Reveal>
            ))}
          </div>
        </div>
      </div>

      <Reveal>
        <div className="prop-card" style={{ padding: "clamp(1.6rem, 4vw, 2.6rem)", borderColor: "var(--prop-coral-soft)", background: "rgba(255,138,101,0.06)" }}>
          <Pull style={{ color: "var(--prop-night-ink)" }}>
            Adding AI to a fragmented system does not un-fragment it. The valuable move is not a better assistant — it is <span style={{ color: "var(--prop-coral-soft)" }}>connecting the underlying operations</span>, so that anything working across them, AI included, has the whole transaction to work with.
          </Pull>
          <p className="prop-caption" style={{ marginTop: "1.2rem" }}>That is the opportunity I want to build into: the infrastructure that connects these parts of an agency&rsquo;s business. This is my read of where the under-served opportunity sits, not a claim that nobody else is working on pieces of it.</p>
        </div>
      </Reveal>

      {/* Reform */}
      <div style={{ marginTop: "clamp(3.5rem, 7vw, 6rem)" }}>
        <Eyebrow>The next two to three years</Eyebrow>
        <p className="prop-body" style={{ marginTop: "1.2rem", maxWidth: "46rem" }}>
          In June 2026 the government published its Home Buying and Selling Reform roadmap, following consultations that closed at the end of 2025. Its own framing places digitalisation and data at the heart of it — and the problem it sets out to fix is the one TSP is built around.
        </p>

        <div className="prop-reform-figs">
          <Reveal className="prop-reform-fig">
            <div className="prop-figure prop-figure--coral"><CountUp to={33} format={(n) => `${Math.round(n)}%`} /></div>
            <div className="prop-figure-label">of agreed transactions currently fall through</div>
          </Reveal>
          <Reveal delay={90} className="prop-reform-fig">
            <div className="prop-figure prop-figure--coral"><CountUp to={120} format={(n) => `${Math.round(n)}`} /></div>
            <div className="prop-figure-label">days, on average, from instruction to completion</div>
          </Reveal>
          <Reveal delay={180} className="prop-reform-fig">
            <div className="prop-figure prop-figure--coral">£<CountUp to={400} format={(n) => num(Math.round(n))} />m</div>
            <div className="prop-figure-label">estimated annual consumer cost of failed transactions</div>
          </Reveal>
        </div>
        <p className="prop-caption" style={{ marginTop: "0.6rem" }}>Figures as set out in the government&rsquo;s roadmap. The reforms aim to halve fall-throughs and take time out of the process.</p>

        <div className="prop-two" style={{ marginTop: "clamp(2rem, 4vw, 3rem)", alignItems: "start" }}>
          <div>
            <h3 className="prop-h3" style={{ marginBottom: "1rem" }}>What the roadmap proposes</h3>
            <TickList items={MEASURES} />
            <p className="prop-caption" style={{ marginTop: "1.2rem" }}>Binding conditional contracts are especially relevant to us — contracts that commit the parties earlier go directly to the fall-through problem good progression exists to reduce.</p>
          </div>
          <div>
            <h3 className="prop-h3" style={{ marginBottom: "1rem" }}>The phasing</h3>
            <ol className="prop-phases">
              {PHASES.map((p, i) => (
                <Reveal as="li" key={i} delay={i * 70} className="prop-phase">
                  <div className="prop-phase-line"><span className="prop-phase-dot" aria-hidden />{i < PHASES.length - 1 && <span className="prop-phase-rail" aria-hidden />}</div>
                  <div>
                    <div className="prop-between" style={{ alignItems: "baseline", gap: "0.75rem" }}>
                      <span className="prop-h3" style={{ fontSize: "1rem" }}>{p.when}</span>
                      <span className="prop-chip" style={{ fontSize: "0.68rem" }}>{p.tag}</span>
                    </div>
                    <p className="prop-caption" style={{ marginTop: "0.4rem" }}>{p.what}</p>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>
        </div>

        <div className="prop-inset" style={{ padding: "clamp(1.4rem, 3vw, 2rem)", marginTop: "clamp(2rem, 4vw, 3rem)" }}>
          <p className="prop-body"><strong>This is a direction of travel backed by a published roadmap, not a fixed set of dated requirements already in force.</strong> The larger mandatory changes are proposed legislation the government intends to bring forward when parliamentary time allows. My argument does not depend on reform landing on a particular date. Two things follow:</p>
          <ol className="prop-why-takeaways">
            <li><strong>The reforms are fundamentally a data and connection project</strong> — upfront information, shared standards, reusable identity, earlier commitment, fewer fall-throughs. Legislation delivers none of it on its own; it still has to be built through real technology and connected workflows. Someone builds that layer.</li>
            <li><strong>The operational problems already exist today</strong>, regardless of the timetable. Agencies are losing transactions to fall-through and time to fragmentation now. There is already something worth selling.</li>
          </ol>
          <p className="prop-body" style={{ marginTop: "1.2rem" }}>The 2027–2029 period is an opportunity to establish ourselves — not a deadline, and not a dependency. By the time the heavier reforms land, the ambition is to already be the kind of established, data-rich platform those reforms make more valuable.</p>
          <p className="prop-fnote" style={{ marginTop: "1rem" }}>
            Source: <a className="prop-link" href="https://www.gov.uk/government/consultations/home-buying-and-selling-reform/outcome/home-buying-and-selling-reform-roadmap" target="_blank" rel="noreferrer noopener">gov.uk — Home buying and selling reform roadmap</a> (MHCLG, 19 June 2026).
          </p>
        </div>
      </div>

      <style>{`
        .prop-frag-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.55rem 1.5rem; margin-top: 0.5rem; }
        .prop-frag { display: grid; grid-template-columns: 1rem 1fr; gap: 0.5rem; align-items: start; color: var(--prop-night-ink-2); font-size: 0.95rem; line-height: 1.5; }
        .prop-frag-dot { width: 6px; height: 6px; border-radius: 1px; background: var(--prop-coral-soft); margin-top: 0.55em; transform: rotate(45deg); }
        .prop-reform-figs { display: grid; grid-template-columns: repeat(3, 1fr); gap: clamp(1rem, 3vw, 2.5rem); margin-top: clamp(1.5rem, 3vw, 2.5rem); }
        .prop-phases { list-style: none; margin: 0; padding: 0; display: grid; gap: 0; }
        .prop-phase { display: grid; grid-template-columns: 1.6rem 1fr; gap: 0.9rem; padding-bottom: 1.4rem; }
        .prop-phase-line { display: flex; flex-direction: column; align-items: center; }
        .prop-phase-dot { width: 12px; height: 12px; border-radius: 999px; background: var(--prop-coral); flex-shrink: 0; margin-top: 3px; }
        .prop-phase-rail { width: 2px; flex: 1; background: var(--prop-night-line); margin-top: 4px; }
        .prop-why-takeaways { margin: 1.2rem 0 0; padding-left: 1.1rem; display: grid; gap: 0.9rem; }
        .prop-why-takeaways li { color: var(--prop-night-ink-2); font-size: 1.02rem; line-height: 1.6; }
        .prop-why-takeaways li::marker { color: var(--prop-coral-soft); font-weight: 700; }
        @media (max-width: 720px) { .prop-frag-grid, .prop-reform-figs { grid-template-columns: 1fr; } }
      `}</style>
    </Chapter>
  );
}
