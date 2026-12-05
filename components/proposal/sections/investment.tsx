"use client";

import { useMemo, useState } from "react";
import { Chapter } from "./_section";
import { Eyebrow, Slider, Readout, Disclosure, Note, ResetButton, Reveal, num, gbp } from "../ui";
import { investmentBudget, acquisition, DEFAULT_BUDGET_TOTAL, DEFAULT_BUDGET_ALLOCATIONS, type BudgetAllocation } from "@/lib/proposal/model";
import { useBeacon } from "../analytics-client";

export function Investment() {
  const { track } = useBeacon();
  const [total, setTotal] = useState(DEFAULT_BUDGET_TOTAL);
  const [alloc, setAlloc] = useState<BudgetAllocation[]>(DEFAULT_BUDGET_ALLOCATIONS);
  const [monthly, setMonthly] = useState(6250);
  const r = useMemo(() => investmentBudget(total, alloc, monthly), [total, alloc, monthly]);
  const set = (id: string, amount: number) => setAlloc((p) => p.map((a) => (a.id === id ? { ...a, amount } : a)));
  const reset = () => { setTotal(DEFAULT_BUDGET_TOTAL); setAlloc(DEFAULT_BUDGET_ALLOCATIONS); setMonthly(6250); };

  const [acqB, setAcqB] = useState(24000);
  const [cac, setCac] = useState(1200);
  const [avg, setAvg] = useState(10);
  const acq = useMemo(() => acquisition({ budget: acqB, costPerAcquisition: cac, avgExchangesPerCustomer: avg }), [acqB, cac, avg]);

  return (
    <Chapter id="investment">
      <header className="prop-head" style={{ maxWidth: "48rem" }}>
        <Eyebrow num="13">Investment</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>Build and grow at the same time.</p>
      </header>

      <div className="prop-split">
        <div className="prop-split-aside"><Eyebrow>Why invest now</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">The instinct with a technology business is to build the whole platform first and sell it later. That is the wrong order for us. We already have a product to sell, and waiting until the wider platform is built would waste the best thing we have. Bringing more agencies on now builds credibility, improves the feedback we get, and — through the flywheel — increases the transaction data and chain connections that shape what we build next. <strong>Product development and commercial growth should run at the same time, not in sequence.</strong></p>
          <p className="prop-body">I&rsquo;m proposing an initial <strong>£75,000–£100,000</strong> growth investment into TSP — roughly £6,250 to £8,333 a month over twelve months — aimed at establishing the business commercially.</p>
        </div>
      </div>

      <Reveal>
        <div className="prop-inv" style={{ marginTop: "clamp(2rem, 4vw, 3rem)" }} onPointerDown={() => track("calculator_open", { detail: "investment-budget", sectionId: "investment" })}>
          <div className="prop-card prop-card--pad">
            <div className="prop-between" style={{ marginBottom: "1.2rem" }}><h3 className="prop-h3">Growth budget</h3><ResetButton onClick={reset} /></div>
            <Slider label="Total growth capital" value={total} min={50000} max={150000} step={5000} onChange={setTotal} format={(v) => gbp(v)} />
            <div className="prop-stack-sm" style={{ marginTop: "1.5rem" }}>
              {alloc.map((a) => (
                <div key={a.id}>
                  <div className="prop-between" style={{ marginBottom: 4 }}><span className="prop-field-label">{a.label}</span><span className="prop-field-value">{gbp(a.amount)}</span></div>
                  <input className="prop-slider" type="range" min={0} max={40000} step={1000} value={a.amount} aria-label={a.label} onChange={(e) => set(a.id, Number(e.target.value))}
                    style={{ ["--prop-track" as string]: `linear-gradient(90deg, var(--prop-coral) ${(a.amount / 40000) * 100}%, var(--prop-line-2) ${(a.amount / 40000) * 100}%)` }} />
                </div>
              ))}
            </div>
          </div>
          <div className="prop-stack">
            <div className="prop-two"><Readout label="Monthly equivalent" value={gbp(Math.round(r.monthlyEquivalent))} /><Readout label="Allocated" value={gbp(r.allocated)} /></div>
            <Readout label="Unallocated / over budget" value={gbp(r.remaining)} coral={r.remaining === 0} hint={r.remaining === 0 ? "Reconciles to the total" : r.remaining > 0 ? "Still to allocate" : "Over the selected total"} />
            <div className="prop-inset" style={{ padding: "1.1rem 1.25rem" }}>
              <div className="prop-stat-label" style={{ marginTop: 0, marginBottom: 10 }}>Runway at an assumed monthly spend</div>
              <Slider label="Assumed monthly spend" value={monthly} min={2000} max={15000} step={250} onChange={setMonthly} format={(v) => gbp(v)} />
              <div className="prop-stat-value" style={{ marginTop: 14, fontSize: "1.7rem" }}>{r.durationMonths ? `${r.durationMonths.toFixed(1)} months` : "—"}</div>
            </div>
          </div>
        </div>
      </Reveal>

      <div className="prop-split" style={{ marginTop: "clamp(2rem, 4vw, 3rem)" }}>
        <div className="prop-split-aside"><Eyebrow>A starting point</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">That allocation is a starting point for discussion, not an instruction on how to spend the money. You both bring commercial judgement about where this spend actually works, and we&rsquo;d agree the budget, the channels and the objectives together, then review them against real acquisition and retention results. The growth budget is also distinct from any separately-required development, infrastructure, operating or founder-remuneration funding.</p>
        </div>
      </div>

      <div style={{ marginTop: "1.75rem" }}>
        <Disclosure title="Optional: marketing → customer acquisition (illustrative)" onOpen={() => track("calculator_open", { detail: "acquisition", sectionId: "investment" })}>
          <p className="prop-body" style={{ marginBottom: "1.4rem" }}>The relationship between spend and customers, on explicitly illustrative assumptions. Customers don&rsquo;t arrive immediately, the acquisition cost isn&rsquo;t proven, and full-adoption annual revenue is not revenue earned during the acquisition period.</p>
          <div className="prop-two" style={{ gap: "1.5rem" }}>
            <div className="prop-stack" style={{ gap: "1.4rem" }}>
              <Slider label="Acquisition budget" value={acqB} min={0} max={100000} step={1000} onChange={setAcqB} format={(v) => gbp(v)} />
              <Slider label="Assumed cost per customer" value={cac} min={200} max={5000} step={100} onChange={setCac} format={(v) => gbp(v)} />
              <Slider label="Avg monthly exchanges / customer" value={avg} min={1} max={40} step={1} onChange={setAvg} />
            </div>
            <div className="prop-stack">
              <Readout label="Potential agency customers" value={num(Math.round(acq.customersAcquired))} />
              <Readout label="Added monthly exchanges" value={num(Math.round(acq.monthlyExchanges))} />
              <Readout label="Annual revenue at full adoption" value={gbp(Math.round(acq.annualRevenueFullAdoption))} coral hint="Not first-year revenue — acquisition is phased" />
            </div>
          </div>
        </Disclosure>
      </div>

      <Note>Indicative allocation, not supplier quotes or commitments. The growth budget is distinct from separately-required development, infrastructure, operating or founder-remuneration funding.</Note>

      <style>{`
        .prop-inv { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: clamp(1rem, 2.5vw, 1.75rem); align-items: start; }
        @media (max-width: 820px) { .prop-inv { grid-template-columns: 1fr; } }
      `}</style>
    </Chapter>
  );
}
