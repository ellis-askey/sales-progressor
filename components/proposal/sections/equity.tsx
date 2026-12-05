"use client";

import { Chapter } from "./_section";
import { Eyebrow, Reveal, Disclosure } from "../ui";

const RELATIONSHIPS = [
  { who: "Boardwalk as a customer", body: "Access to the platform and to agreed new functionality shaped around your operational needs. Software pricing and included development scope are agreed separately; the customer contract is distinct from the investment." },
  { who: "Boardwalk as an operational development partner", body: "The source of real requirements that become reusable products, with early access and structured feedback through daily use." },
  { who: "Nick & Jack as partners", body: "Participation in the value and success of TSP through agreed equity, strategic influence and commercial leadership. The capital funds the company's growth, not a personal share sale." },
];
const RISKS = [
  ["Single-agency bias", "Protect the core product and prioritise reusable features with wider demand."],
  ["Production & infrastructure", "Build to a commercial standard, review cost at higher usage, stage releases."],
  ["Data, security & AI", "Tenant isolation, permissions, approved data use, human oversight and audit trails."],
  ["Support & key-person dependency", "Document systems, improve onboarding, recruit when justified."],
  ["Acquisition & competition", "Track conversion, retention, gross margin and acquisition cost; adjust spend."],
  ["Ownership & conflicting priorities", "Separate customer and shareholder agreements, with clear authority, IP rights and dispute resolution agreed up front."],
];

export function Equity() {
  return (
    <Chapter id="equity">
      <header className="prop-head" style={{ maxWidth: "48rem" }}>
        <Eyebrow num="15">Partnership & equity</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>A meaningful stake in what we build.</p>
      </header>

      <div className="prop-split">
        <div className="prop-split-aside"><Eyebrow>The structure</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">My proposal is for an initial capital investment into The Sales Progressor Ltd in return for a <strong>minority equity stake</strong>, meaningful enough to give us a real run at growth rather than a short campaign followed by another funding conversation. The percentage would reflect the capital committed, the value of the business as it already exists, and the strategic contribution we agree. I&rsquo;d retain majority ownership and lead the technical direction; you&rsquo;d have a genuine stake and a meaningful role in shaping commercial growth and the company&rsquo;s long-term direction.</p>
        </div>
      </div>

      <div className="prop-rel">
        {RELATIONSHIPS.map((r, i) => (
          <Reveal key={r.who} delay={i * 70} className="prop-rel-card">
            <span className="prop-rel-n prop-tabular">{String(i + 1).padStart(2, "0")}</span>
            <h3 className="prop-h3" style={{ margin: "0.6rem 0 0.5rem" }}>{r.who}</h3>
            <p className="prop-body" style={{ fontSize: "0.95rem" }}>{r.body}</p>
          </Reveal>
        ))}
      </div>

      <div className="prop-split" style={{ marginTop: "clamp(2.5rem, 5vw, 3.5rem)" }}>
        <div className="prop-split-aside"><Eyebrow>Over time</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">I&rsquo;d be open to a defined route to further equity if we hit significant, mutually-agreed growth milestones — sustained customer revenue, profitable acquisition, retention, further investment. Anything like that would be capped and defined in advance, not an automatic entitlement, and structured to stay fair to all of us.</p>
          <p className="prop-body">Two protections benefit everyone: reusable intellectual property and future reusable developments are intended to remain within TSP, subject to proper documentation; and Boardwalk&rsquo;s private information and proprietary configurations stay protected. A platform with a broad, diverse national customer base is a stronger and more sustainable business than one built around any single account — which is better for the product and for everyone who holds a stake in it.</p>
          <p className="prop-fnote">No specific percentage, valuation, milestone award or investor commitment is being put forward here as agreed; those are for us to work through together, and then for lawyers to document.</p>
        </div>
      </div>

      <div className="prop-two" style={{ marginTop: "clamp(2rem, 4vw, 3rem)", alignItems: "start", gap: "clamp(1.5rem, 4vw, 3rem)" }}>
        <div>
          <Disclosure title="What the formal agreement would cover">
            <p className="prop-body" style={{ fontSize: "0.98rem" }}>Capital and equity terms, shareholder rights, IP ownership and future developments, roles, technical and commercial decision-making, budgets, reserved matters, future funding, reinvestment, confidentiality, data protection, conflicts of interest and exit arrangements.</p>
          </Disclosure>
        </div>
        <div>
          <p className="prop-eyebrow" style={{ marginBottom: "1rem" }}>The main risks, honestly</p>
          <div className="prop-risks">
            {RISKS.map(([k, v]) => <div key={k} className="prop-risk"><div className="prop-risk-k">{k}</div><div className="prop-risk-v">{v}</div></div>)}
          </div>
        </div>
      </div>

      <style>{`
        .prop-rel { display: grid; grid-template-columns: repeat(3, 1fr); gap: clamp(1rem, 2.5vw, 1.75rem); margin-top: clamp(2rem, 4vw, 3rem); }
        .prop-rel-card { border: 1px solid var(--prop-line); border-radius: var(--prop-r); padding: 1.3rem 1.4rem; background: var(--prop-surface); }
        .prop-rel-n { font-size: 0.8rem; font-weight: 700; color: var(--prop-coral-deep); }
        .prop-risks { display: grid; gap: 0; border: 1px solid var(--prop-line); border-radius: var(--prop-r); overflow: hidden; }
        .prop-risk { display: grid; grid-template-columns: 11rem 1fr; gap: 1rem; padding: 0.85rem 1.1rem; border-bottom: 1px solid var(--prop-line); align-items: start; }
        .prop-risk:last-child { border-bottom: 0; }
        .prop-risk-k { font-weight: 640; color: var(--prop-ink); font-size: 0.9rem; }
        .prop-risk-v { color: var(--prop-ink-2); font-size: 0.9rem; line-height: 1.5; }
        @media (max-width: 820px) { .prop-rel { grid-template-columns: 1fr; } .prop-risk { grid-template-columns: 1fr; gap: 0.3rem; } }
      `}</style>
    </Chapter>
  );
}
