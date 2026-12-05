"use client";

import { Chapter } from "./_section";
import { Eyebrow, Reveal } from "../ui";

const ESSENCE = [
  ["We already have something real.", "TSP is a working business — live software, paying customers, real infrastructure, and a year of operating alongside Boardwalk. This is not an idea that needs funding to become a product. It needs investment and the right partners to grow."],
  ["The industry's real problem is under-served.", "Most of the attention and money in estate agency technology goes into portals, lead generation and bolting AI onto existing tools. The deeper problem — how an agency actually operates, and how a transaction is managed from offer to completion — is still fragmented, manual and disconnected. That is the gap I want to build into."],
  ["There is an opportunity to think much bigger.", "Your scale and ambition have pushed me to design TSP as infrastructure that can serve the largest agencies as comfortably as the smallest — and to see a route from sales progression into the wider platform an agency runs its business on."],
  ["Our strengths complement one another.", "You know how to grow an agency and a commercial operation; I know how to turn those requirements into reliable technology. Together that is a genuinely strong combination."],
  ["And the timing is right.", "The next two to three years are an unusually good window to establish ourselves, for reasons I'll come to."],
];

export function Opening() {
  return (
    <Chapter id="opening" frame="read">
      <header className="prop-head">
        <Eyebrow num="01">The opening</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>
          Our recent conversations have changed how I think about what The Sales Progressor could become.
        </p>
      </header>

      <div className="prop-flow" style={{ maxWidth: "38rem" }}>
        <p className="prop-body prop-dropcap"><strong style={{ fontWeight: 650 }}>Nick, Jack,</strong> — I&rsquo;ve put this together because our recent conversations have genuinely changed how I think about what The Sales Progressor could become.</p>
        <p className="prop-body">When I started TSP, I was building for independent agents and smaller agencies — people losing their week to chasing, spreadsheets and fragmented communication, with no real visibility over their own pipeline. That problem is real, and the product solves it well. Talking to you both — about how Boardwalk runs, the volume you&rsquo;re doing, and where you want to be in a few years — has made me reconsider the scale I should be building at.</p>
        <p className="prop-body">This is a proposal to two people I&rsquo;ve worked alongside for a year, written at my most considered. You both bring extensive experience of running and growing an estate agency. My experience sits across property transactions, technology and product development. Bringing those strengths together creates an opportunity considerably bigger than anything we could achieve independently — and that is what this document is about.</p>
      </div>

      <Reveal>
        <p className="prop-eyebrow" style={{ margin: "clamp(2.5rem, 5vw, 4rem) 0 1.75rem" }}>The essence of it</p>
      </Reveal>
      <ol className="prop-essence">
        {ESSENCE.map(([lead, body], i) => (
          <Reveal as="li" key={i} delay={i * 60} className="prop-essence-item">
            <span className="prop-essence-num prop-tabular">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <h3 className="prop-h3" style={{ marginBottom: "0.4rem" }}>{lead}</h3>
              <p className="prop-body" style={{ fontSize: "1rem" }}>{body}</p>
            </div>
          </Reveal>
        ))}
      </ol>

      <Reveal>
        <div className="prop-inset" style={{ padding: "clamp(1.4rem, 3vw, 2rem)", marginTop: "clamp(2.5rem, 5vw, 3.5rem)" }}>
          <p className="prop-body prop-body-ink">
            In short: an initial growth investment of <strong>£75,000–£100,000</strong> into TSP, a <strong>minority equity partnership</strong>, and an active commercial leadership role for the two of you — with Boardwalk as both our flagship customer and our principal operational development partner. I&rsquo;d lead product and technology; you&rsquo;d lead commercial growth and marketing; and we&rsquo;d set the strategy, priorities and budgets together.
          </p>
        </div>
      </Reveal>

      <style>{`
        .prop-essence { list-style: none; margin: 0; padding: 0; display: grid; gap: 1.6rem; }
        .prop-essence-item { display: grid; grid-template-columns: 2.6rem 1fr; gap: 1rem; align-items: start; }
        .prop-essence-num { font-size: 0.85rem; font-weight: 700; color: var(--prop-coral-deep); padding-top: 0.15rem; }
      `}</style>
    </Chapter>
  );
}
