"use client";

import { useMemo, useState } from "react";
import { Chapter } from "./_section";
import { Eyebrow, Slider, PresetRow, Disclosure, Readout, Donut, Legend, Drawer, Note, ResetButton, PButton, Reveal, CountUp, gbp, num } from "../ui";
import { agencyRevenue, boardwalkEconomics, fallThrough, combinedModel, gbpCompact, pct, BOARDWALK_AVG_FEE, BOARDWALK_REVENUE_TARGET } from "@/lib/proposal/model";
import { useBeacon } from "../analytics-client";

const INDIVIDUAL: [number, number, number][] = [[5, 250, 3000], [10, 500, 6000], [15, 750, 9000], [30, 1500, 18000], [60, 3000, 36000], [80, 4000, 48000]];
const SCALE: [number, number, number, number][] = [[20, 100, 5000, 60000], [50, 500, 25000, 300000], [100, 1000, 50000, 600000], [250, 2500, 125000, 1500000], [500, 5000, 250000, 3000000]];
const COMBINED: [string, string, number][] = [
  ["Agency exchanges", "100 agencies × 10/mo at £50", 600000],
  ["Boardwalk", "80/mo on tiered pricing", 44400],
  ["Progressor network", "10 progression businesses", 23880],
  ["Operational software", "30% of 100 agencies on the £49 bundle", 17640],
];
const STREAM_COLORS = ["#ff6b4a", "#ff9470", "#3d4b58", "#ffc0a6"];
const AGENCY_PRESETS = [20, 50, 100, 250, 500, 1000];
const EXCH_PRESETS = [5, 10, 15, 30, 60, 80];

export function Commercial() {
  const { track } = useBeacon();
  const [agencies, setAgencies] = useState(100);
  const [exch, setExch] = useState(10);
  const [drawer, setDrawer] = useState(false);
  const r = useMemo(() => agencyRevenue({ agencies, exchangesPerAgency: exch }), [agencies, exch]);

  // Boardwalk inline
  const [bwExch, setBwExch] = useState(80);
  const bw = useMemo(() => boardwalkEconomics({ exchanges: bwExch, avgFee: BOARDWALK_AVG_FEE, annualRevenueTarget: BOARDWALK_REVENUE_TARGET }), [bwExch]);

  return (
    <Chapter id="commercial" frame="wide">
      <header className="prop-head" style={{ maxWidth: "48rem" }}>
        <Eyebrow num="11">The opportunity</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>Revenue grows with successful exchanges.</p>
        <p className="prop-lede prop-measure" style={{ marginTop: "1.3rem" }}>The commercial opportunity should be clear without touching a single calculator. Every figure here is reproduced from what we&rsquo;ve discussed.</p>
      </header>

      <div className="prop-split">
        <div className="prop-split-aside"><Eyebrow>£50 per exchange</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">The standard agency charge is <strong>£50 per successful exchange</strong> — we charge when a sale exchanges, the point at which it becomes legally committed. (That is distinct from when the agency itself is paid, which can happen at a different time.) Charging on the outcome, rather than on seats or logins, keeps us aligned with what the agency actually cares about.</p>
          <p className="prop-body">A relatively small number of customers adds up to meaningful revenue through straightforward volume.</p>
        </div>
      </div>

      {/* Static tables */}
      <div className="prop-two" style={{ marginTop: "clamp(2rem, 4vw, 3rem)", alignItems: "start", gap: "clamp(1.25rem,3vw,2.5rem)" }}>
        <div>
          <p className="prop-eyebrow" style={{ marginBottom: "0.9rem" }}>One agency, by volume</p>
          <div className="prop-table-wrap"><table className="prop-table"><thead><tr><th>Exchanges / mo</th><th>Monthly</th><th>Annual</th></tr></thead><tbody>
            {INDIVIDUAL.map(([e, mo, an]) => <tr key={e}><td>{e}</td><td>{gbp(mo)}</td><td>{gbp(an)}</td></tr>)}
          </tbody></table></div>
        </div>
        <div>
          <p className="prop-eyebrow" style={{ marginBottom: "0.9rem" }}>Across a customer base</p>
          <div className="prop-table-wrap"><table className="prop-table"><thead><tr><th>Agencies</th><th>Exch / mo</th><th>Monthly</th><th>Annual</th></tr></thead><tbody>
            {SCALE.map(([a, t, mo, an]) => <tr key={a} data-hi={a === 100}><td>{num(a)}</td><td>{num(t)}</td><td>{gbp(mo)}</td><td>{gbp(an)}</td></tr>)}
          </tbody></table></div>
          <p className="prop-caption" style={{ marginTop: "0.7rem" }}>One hundred agencies averaging ten exchanges a month is a thousand exchanges — £600,000 a year.</p>
        </div>
      </div>

      {/* Inline agency calculator */}
      <Reveal>
        <div className="prop-comm" style={{ marginTop: "clamp(2.5rem, 5vw, 3.5rem)" }} onPointerDown={() => track("calculator_open", { detail: "agency-revenue", sectionId: "commercial" })}>
          <div className="prop-card prop-card--pad">
            <div className="prop-between" style={{ marginBottom: "1.3rem" }}><h3 className="prop-h3">Explore the agency revenue</h3><ResetButton onClick={() => { setAgencies(100); setExch(10); }} /></div>
            <div className="prop-stack" style={{ gap: "1.4rem" }}>
              <div><Slider label="Agency customers" value={agencies} min={5} max={1000} step={5} onChange={setAgencies} /><div style={{ marginTop: "0.6rem" }}><PresetRow options={AGENCY_PRESETS} value={AGENCY_PRESETS.includes(agencies) ? agencies : -1} onChange={(v) => setAgencies(v as number)} format={(v) => num(v as number)} /></div></div>
              <div><Slider label="Average monthly exchanges / agency" value={exch} min={1} max={80} step={1} onChange={setExch} /><div style={{ marginTop: "0.6rem" }}><PresetRow options={EXCH_PRESETS} value={EXCH_PRESETS.includes(exch) ? exch : -1} onChange={(v) => setExch(v as number)} /></div></div>
            </div>
            <p className="prop-caption" style={{ marginTop: "1.3rem" }}>{num(agencies)} agencies averaging {num(exch)} exchanges each is <strong style={{ color: "var(--prop-ink)" }}>{num(r.totalMonthlyExchanges)}</strong> monthly exchanges.</p>
          </div>
          <div className="prop-feature" style={{ borderRadius: "var(--prop-r-lg)", padding: "clamp(1.5rem,4vw,2.4rem)", display: "flex", flexDirection: "column", justifyContent: "center" }}>
            <p className="prop-eyebrow" style={{ color: "var(--prop-coral-soft)", marginBottom: "1rem" }}>At these assumptions</p>
            <div className="prop-figure prop-figure--coral">{gbp(r.annualRevenue)}</div>
            <div className="prop-figure-label" style={{ color: "var(--prop-night-ink-2)" }}>annualised software revenue · {gbp(r.monthlyRevenue)}/mo</div>
          </div>
        </div>
      </Reveal>

      {/* Boardwalk economics */}
      <div style={{ marginTop: "clamp(3rem, 6vw, 5rem)" }}>
        <div className="prop-split">
          <div className="prop-split-aside"><Eyebrow>Boardwalk&rsquo;s economics</Eyebrow></div>
          <div className="prop-flow" style={{ maxWidth: "38rem" }}>
            <p className="prop-body">For Boardwalk specifically, we discussed volume-based pricing: <strong>£50 for the first 60 monthly exchanges, then £35 beyond that</strong>. At 80 exchanges a month that is £3,700 a month, or £44,400 a year.</p>
            <p className="prop-body">The useful lens is proportion. At 80 exchanges and an average fee of £4,300, those exchanges represent around £4.1m of annual commission — so TSP costs roughly <strong>1.08% of the commission it helps protect</strong>, and around 0.63% of the £7m annual revenue ambition we&rsquo;ve discussed (a separate figure, subject to confirmation). One additional completion that might otherwise have fallen through could more than cover the monthly software cost.</p>
          </div>
        </div>
        <Reveal>
          <div className="prop-bw-figs">
            <div><Slider label="Boardwalk monthly exchanges" value={bwExch} min={0} max={120} step={1} onChange={setBwExch} /></div>
            <div className="prop-bw-stat"><div className="prop-stat-value prop-stat-value--coral">{gbp(bw.monthlyCost)}</div><div className="prop-stat-label">per month · {gbp(bw.annualCost)}/yr</div></div>
            <div className="prop-bw-stat"><div className="prop-stat-value">{pct(bw.pctOfCommission, 2)}</div><div className="prop-stat-label">of illustrated commission</div></div>
            <div className="prop-bw-stat"><div className="prop-stat-value">{pct(bw.pctOfTarget, 2)}</div><div className="prop-stat-label">of the £7m ambition</div></div>
          </div>
        </Reveal>

        <Disclosure title="Fall-through — the economic sensitivity" onOpen={() => track("calculator_open", { detail: "fall-through", sectionId: "commercial" })}>
          <FallThrough />
        </Disclosure>
      </div>

      {/* Combined scenario */}
      <div style={{ marginTop: "clamp(3rem, 6vw, 5rem)" }}>
        <p className="prop-eyebrow" style={{ marginBottom: "0.9rem" }}>The combined picture</p>
        <p className="prop-body prop-measure" style={{ marginBottom: "1.5rem" }}>These streams complement one another because they come from the same customers and the same activity, without overlapping. As one illustrative combined scenario:</p>
        <div className="prop-two" style={{ alignItems: "center", gap: "clamp(1.5rem,4vw,3rem)" }}>
          <div className="prop-table-wrap"><table className="prop-table"><thead><tr><th>Stream</th><th>Assumption</th><th>Annual</th></tr></thead><tbody>
            {COMBINED.map(([s, a, v]) => <tr key={s}><td>{s}</td><td style={{ color: "var(--prop-ink-3)", fontWeight: 400 }}>{a}</td><td>{gbp(v)}</td></tr>)}
            <tr data-total="true"><td>Combined annualised gross revenue</td><td></td><td>{gbp(685920)}</td></tr>
          </tbody></table></div>
          <div style={{ textAlign: "center" }}>
            <Donut segments={COMBINED.map(([s, , v], i) => ({ label: s, value: v, color: STREAM_COLORS[i] }))} size={190} centerLabel={gbpCompact(685920)} centerSub="per year" />
            <div style={{ marginTop: "1.2rem", textAlign: "left", maxWidth: 280, marginInline: "auto" }}><Legend items={COMBINED.map(([s, , v], i) => ({ label: s, color: STREAM_COLORS[i], value: gbp(v) }))} /></div>
          </div>
        </div>
        <Note>Each line is computed separately and nothing is double-counted — Boardwalk is priced once on its own tier. The combined figure assumes separately chargeable agency and progressor activity; it does not assume that the same transaction attracts both pricing models unless that is commercially agreed. Illustrative gross software revenue only — not profit, cash flow, contracted recurring revenue or a valuation.</Note>
        <div style={{ marginTop: "1.5rem" }}>
          <PButton variant="ghost" onClick={() => { setDrawer(true); track("calculator_open", { detail: "combined-model", sectionId: "commercial" }); }}>
            Open the full commercial model
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden><path d="M3 8h9m0 0L8.5 4.5M12 8l-3.5 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </PButton>
        </div>
      </div>

      <CombinedDrawer open={drawer} onClose={() => setDrawer(false)} />

      <style>{`
        .prop-comm { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: clamp(1rem, 2.5vw, 1.75rem); align-items: stretch; }
        .prop-bw-figs { display: grid; grid-template-columns: 1.4fr 1fr 1fr 1fr; gap: clamp(1rem, 2.5vw, 2rem); align-items: center; margin-top: clamp(1.5rem,3vw,2.5rem); }
        .prop-bw-stat { text-align: left; }
        @media (max-width: 860px) { .prop-comm { grid-template-columns: 1fr; } .prop-bw-figs { grid-template-columns: 1fr 1fr; } }
      `}</style>
    </Chapter>
  );
}

function FallThrough() {
  const [agreed, setAgreed] = useState(100);
  const [base, setBase] = useState(0.3);
  const [imp, setImp] = useState(0.2);
  const ft = useMemo(() => fallThrough({ agreedSales: agreed, baselineFalloutPct: base, improvedFalloutPct: imp, avgFee: BOARDWALK_AVG_FEE }), [agreed, base, imp]);
  return (
    <>
      <p className="prop-body" style={{ marginBottom: "1.4rem" }}>Take the same number of agreed sales and reduce the proportion that fall through, and the impact is large, because each saved sale carries a full fee. The same agreed-sales base is used in both scenarios; software cost on the extra exchanges is shown separately. This is gross commission, not profit, and the improvement is neither guaranteed nor entirely down to TSP.</p>
      <div className="prop-two" style={{ gap: "1.5rem" }}>
        <div className="prop-stack" style={{ gap: "1.4rem" }}>
          <Slider label="Agreed sales" value={agreed} min={10} max={400} step={5} onChange={setAgreed} />
          <Slider label="Current fall-through rate" value={base} min={0} max={0.6} step={0.01} onChange={setBase} format={(v) => pct(v, 0)} />
          <Slider label="Improved fall-through rate" value={imp} min={0} max={0.6} step={0.01} onChange={setImp} format={(v) => pct(v, 0)} />
        </div>
        <div className="prop-stack">
          <Readout label="Additional successful exchanges" value={num(Math.round(ft.additionalExchanges * 10) / 10)} hint={`${ft.baselineExchanges.toFixed(0)} → ${ft.improvedExchanges.toFixed(0)}`} />
          <Readout label="Additional gross commission" value={gbp(Math.round(ft.additionalGrossCommission))} coral />
          <Readout label="Additional TSP software charge" value={gbp(Math.round(ft.additionalSoftwareCost))} hint="Shown separately — not netted off" />
        </div>
      </div>
    </>
  );
}

const COLORS = ["#ff6b4a", "#ff9470", "#3d4b58", "#ffc0a6"];
function CombinedDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [agencies, setAgencies] = useState(100);
  const [exch, setExch] = useState(10);
  const [incBw, setIncBw] = useState(true);
  const [bwExch, setBwExch] = useState(80);
  const [biz, setBiz] = useState(10);
  const [adopt, setAdopt] = useState(0.3);
  const r = useMemo(() => combinedModel({ agency: { agencies, exchangesPerAgency: exch }, includeBoardwalk: incBw, boardwalkExchanges: bwExch, progressor: { businesses: biz, directorsPerBusiness: 1, additionalMembersPerBusiness: 2, salesPerBusinessPerMonth: 10, pctViaIntroduction: 0.2, networkExchangeRate: 0.6 }, software: { customers: agencies, adoptionPct: adopt } }), [agencies, exch, incBw, bwExch, biz, adopt]);
  const donut = r.streams.filter((s) => s.monthly > 0).map((s, i) => ({ label: s.label, value: s.monthly, color: COLORS[i] }));
  const reset = () => { setAgencies(100); setExch(10); setIncBw(true); setBwExch(80); setBiz(10); setAdopt(0.3); };
  return (
    <Drawer open={open} onClose={onClose} title="The full commercial model" footer={<ResetButton onClick={reset} />}>
      <p className="prop-body" style={{ marginBottom: "1.4rem" }}>Every stream together. Fixed network assumptions: 1 director + 2 members each, 10 sales/business/month, 20% via introduction, 60% of those exchange.</p>
      <div className="prop-stack" style={{ gap: "1.3rem" }}>
        <Slider label="Agency customers" value={agencies} min={5} max={1000} step={5} onChange={setAgencies} />
        <Slider label="Avg exchanges / agency / month" value={exch} min={1} max={60} step={1} onChange={setExch} />
        <div className="prop-inset" style={{ padding: "0.85rem 1rem" }}>
          <label className="prop-between" style={{ cursor: "pointer", marginBottom: incBw ? "0.6rem" : 0 }}><span className="prop-field-label" style={{ color: "var(--prop-ink)" }}>Include Boardwalk</span><input type="checkbox" checked={incBw} onChange={(e) => setIncBw(e.target.checked)} /></label>
          {incBw && <Slider label="Boardwalk exchanges / month" value={bwExch} min={1} max={120} step={1} onChange={setBwExch} />}
        </div>
        <Slider label="Progression businesses" value={biz} min={0} max={200} step={1} onChange={setBiz} />
        <Slider label="Bundle adoption" value={adopt} min={0} max={1} step={0.05} onChange={setAdopt} format={(v) => pct(v, 0)} />
      </div>
      <div className="prop-card prop-card--pad" style={{ marginTop: "1.4rem" }}>
        <div style={{ display: "flex", gap: "1.2rem", alignItems: "center", flexWrap: "wrap" }}>
          <Donut segments={donut} size={140} centerLabel={gbpCompact(r.annualTotal)} centerSub="per year" />
          <div style={{ flex: 1, minWidth: 160 }}><Legend items={r.streams.filter((s) => s.monthly > 0).map((s, i) => ({ label: s.label, color: COLORS[i], value: `${gbp(s.annual)}/yr` }))} /></div>
        </div>
        <div className="prop-between" style={{ marginTop: "1.2rem", paddingTop: "1.2rem", borderTop: "1px solid var(--prop-line)" }}>
          <div><div className="prop-stat-value prop-stat-value--coral" style={{ fontSize: "1.8rem" }}><CountUp to={r.monthlyTotal} format={(n) => gbp(Math.round(n))} /></div><div className="prop-stat-label">combined monthly revenue</div></div>
        </div>
      </div>
      <Note>Illustrative gross revenue, not profit. Boardwalk priced once; no stream double-counts another. Figures stay in your browser.</Note>
    </Drawer>
  );
}
