"use client";

import { useMemo, useState } from "react";
import { Chapter } from "./_section";
import { Eyebrow, Slider, Readout, Note, ResetButton, Reveal, gbp } from "../ui";
import { progressorNetwork, pct } from "@/lib/proposal/model";
import { useBeacon } from "../analytics-client";

const FLOW = [
  { title: "The estate agency", body: "Retains ownership of its account and chooses the progression company it wants to work with." },
  { title: "TSP", body: "Provides the software, the discovery, the introductions and the connected infrastructure.", mid: true },
  { title: "The independent progressor", body: "Retains responsibility for service delivery and its own commercial relationships." },
];
const PRICING = [
  ["£59 / month", "per director"],
  ["£39 / month", "per additional team member"],
  ["£5", "per added sale"],
  ["+ £10", "only on a successful exchange generated through a TSP introduction"],
];

export function Network() {
  const { track } = useBeacon();
  const [biz, setBiz] = useState(10);
  const [dir, setDir] = useState(1);
  const [members, setMembers] = useState(2);
  const [sales, setSales] = useState(10);
  const [intro, setIntro] = useState(0.2);
  const [rate, setRate] = useState(0.6);
  const r = useMemo(() => progressorNetwork({ businesses: biz, directorsPerBusiness: dir, additionalMembersPerBusiness: members, salesPerBusinessPerMonth: sales, pctViaIntroduction: intro, networkExchangeRate: rate }), [biz, dir, members, sales, intro, rate]);
  const reset = () => { setBiz(10); setDir(1); setMembers(2); setSales(10); setIntro(0.2); setRate(0.6); };

  return (
    <Chapter id="network" alt frame="wide">
      <header className="prop-head" style={{ maxWidth: "48rem" }}>
        <Eyebrow num="12">Progression network</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>A network, not a managed service.</p>
        <p className="prop-lede prop-measure" style={{ marginTop: "1.3rem" }}>Alongside selling software to agencies directly, there is a complementary business model: connecting agencies that need external progression support with independent progression businesses.</p>
      </header>

      <Reveal>
        <div className="prop-netflow">
          {FLOW.map((f, i) => (
            <div key={f.title} className="prop-netflow-cell">
              <div className={f.mid ? "prop-feature" : "prop-card"} style={{ height: "100%", padding: "1.4rem", borderRadius: "var(--prop-r)" }}>
                <h3 className="prop-h3" style={{ marginBottom: "0.5rem", color: f.mid ? "var(--prop-night-ink)" : undefined }}>{f.title}</h3>
                <p className="prop-body" style={{ fontSize: "0.95rem", color: f.mid ? "var(--prop-night-ink-2)" : undefined }}>{f.body}</p>
              </div>
              {i < FLOW.length - 1 && <svg className="prop-netflow-arrow" width="26" height="16" viewBox="0 0 26 16" fill="none" aria-hidden><path d="M0 8h22m0 0l-5-5m5 5l-5 5" stroke="var(--prop-coral)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </div>
          ))}
        </div>
      </Reveal>

      <div className="prop-split" style={{ marginTop: "clamp(2rem, 4vw, 3rem)" }}>
        <div className="prop-split-aside"><Eyebrow>The model</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">The structure keeps each party in its proper role. Over time the network could give agencies real visibility when choosing a progressor — experience, capacity, fees, verified transaction volumes and exchange performance — so the choice is better informed than it is today. TSP supplies the platform and the introductions; it does not deliver the progression service itself.</p>
          <div className="prop-pricing">
            {PRICING.map(([amt, desc]) => (
              <div key={amt} className="prop-pricing-row"><span className="prop-pricing-amt">{amt}</span><span className="prop-pricing-desc">{desc}</span></div>
            ))}
          </div>
          <p className="prop-body">The distinction between business a progressor brings in themselves and business introduced through TSP is deliberate, and designed to be fair. We are not charging extra when a progressor brings their own existing customers onto the platform — that is simply the £5 per added sale. The additional £10 applies only when TSP has generated the opportunity and it results in a successful exchange, recognising the value of a genuine piece of business created through the network. A network-generated exchange therefore produces <strong>£15 of transaction-related revenue in total</strong>, including the £5 base charge.</p>
        </div>
      </div>

      <Reveal>
        <div className="prop-net-calc" onPointerDown={() => track("calculator_open", { detail: "progressor-network", sectionId: "network" })}>
          <div className="prop-card prop-card--pad">
            <div className="prop-between" style={{ marginBottom: "1.2rem" }}><h3 className="prop-h3">Model the network</h3><ResetButton onClick={reset} /></div>
            <div className="prop-stack" style={{ gap: "1.3rem" }}>
              <Slider label="Progression businesses" value={biz} min={1} max={200} step={1} onChange={setBiz} />
              <div className="prop-two" style={{ gap: "1.25rem" }}>
                <Slider label="Directors each" value={dir} min={1} max={5} step={1} onChange={setDir} />
                <Slider label="Team members each" value={members} min={0} max={10} step={1} onChange={setMembers} />
              </div>
              <Slider label="Sales added / business / month" value={sales} min={1} max={60} step={1} onChange={setSales} />
              <Slider label="Share via TSP introduction" value={intro} min={0} max={1} step={0.05} onChange={setIntro} format={(v) => pct(v, 0)} />
              <Slider label="Exchange rate on introduced sales" value={rate} min={0} max={1} step={0.05} onChange={setRate} format={(v) => pct(v, 0)} />
            </div>
          </div>
          <div className="prop-stack">
            <Readout label="Monthly subscriptions" value={gbp(r.monthlySubscription)} />
            <Readout label="Monthly transaction fees" value={gbp(r.monthlyTransaction)} hint="£5 on every added sale" />
            <Readout label="Network exchange fees" value={gbp(r.monthlyNetworkExchange)} hint="£10 only on introduced sales that exchange" />
            <div className="prop-feature" style={{ padding: "1.3rem 1.5rem", borderRadius: "var(--prop-r)" }}>
              <div className="prop-stat-value prop-stat-value--coral">{gbp(r.annualTotal)}</div>
              <div className="prop-stat-label" style={{ color: "var(--prop-night-ink-2)" }}>annualised network revenue · {gbp(r.monthlyTotal)}/mo</div>
            </div>
          </div>
        </div>
      </Reveal>

      <Note>As an illustration, ten progression businesses — each with a director, two team members and around ten added sales a month, a fifth introduced through TSP and roughly 60% of those exchanging — would generate in the order of {gbp(23880)} a year. All pricing is proposed and subject to commercial validation.</Note>

      <style>{`
        .prop-netflow { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.5rem; }
        .prop-netflow-cell { position: relative; }
        .prop-netflow-arrow { position: absolute; right: -16px; top: 50%; transform: translateY(-50%); z-index: 1; }
        .prop-pricing { display: grid; gap: 0; border: 1px solid var(--prop-line); border-radius: var(--prop-r); overflow: hidden; }
        .prop-pricing-row { display: grid; grid-template-columns: 9rem 1fr; gap: 1rem; padding: 0.85rem 1.1rem; align-items: baseline; border-bottom: 1px solid var(--prop-line); }
        .prop-pricing-row:last-child { border-bottom: 0; }
        .prop-pricing-amt { font-weight: 700; color: var(--prop-coral-deep); font-variant-numeric: tabular-nums; }
        .prop-pricing-desc { color: var(--prop-ink-2); font-size: 0.95rem; }
        .prop-net-calc { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: clamp(1rem, 2.5vw, 1.75rem); align-items: start; margin-top: clamp(2rem, 4vw, 3rem); }
        @media (max-width: 760px) { .prop-netflow { grid-template-columns: 1fr; } .prop-netflow-arrow { display: none; } .prop-net-calc { grid-template-columns: 1fr; } .prop-pricing-row { grid-template-columns: 7rem 1fr; } }
      `}</style>
    </Chapter>
  );
}
