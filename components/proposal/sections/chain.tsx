"use client";

import { useMemo, useState } from "react";
import { Chapter } from "./_section";
import { Eyebrow, Slider, Disclosure, Readout, Note, num } from "../ui";
import { pct } from "@/lib/proposal/model";
import { useBeacon } from "../analytics-client";

const STEPS = [
  "Boardwalk adds its sales to the platform.",
  "Those sales form part of property chains.",
  "Other agents in each chain are invited to collaborate.",
  "Some invited agents become TSP customers.",
  "Those customers add their own sales — and the network grows outward.",
];

export function Chain() {
  const { track } = useBeacon();
  const [step, setStep] = useState(0);
  const [agencies, setAgencies] = useState(20);
  const [avgSales, setAvgSales] = useState(10);
  const [invites, setInvites] = useState(1.5);
  const [unique, setUnique] = useState(0.6);
  const [conv, setConv] = useState(0.1);
  const [calcOn, setCalcOn] = useState(false);
  const m = useMemo(() => { const g = agencies * avgSales * invites; const u = g * unique; return { g, u, c: u * conv }; }, [agencies, avgSales, invites, unique, conv]);
  const onCalc = () => { if (!calcOn) { setCalcOn(true); track("calculator_open", { detail: "chain-acquisition", sectionId: "chain" }); } };

  return (
    <Chapter id="chain" alt frame="wide">
      <header className="prop-head" style={{ maxWidth: "48rem" }}>
        <Eyebrow num="09">Connected network</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>Every chain is an introduction.</p>
        <p className="prop-lede prop-measure" style={{ marginTop: "1.3rem" }}>A route to customer growth built into the normal operation of the product, rather than bolted on as a marketing tactic.</p>
      </header>

      <div className="prop-chain">
        <div className="prop-card prop-card--pad"><ChainDiagram step={step} /></div>
        <div className="prop-card prop-card--pad" style={{ display: "flex", flexDirection: "column" }}>
          <p className="prop-eyebrow" style={{ marginBottom: 10 }}>Step {step + 1} of {STEPS.length}</p>
          <p className="prop-lede" style={{ fontSize: "1.1rem", minHeight: "3.4em" }}>{STEPS[step]}</p>
          <p className="prop-body" style={{ fontSize: "0.98rem", marginTop: "0.8rem" }}>
            {step === STEPS.length - 1
              ? "Authorised automation supports this — the back end can help complete missing chain details and chase outstanding updates through properly authorised communications, widening the network while improving the product."
              : "They experience TSP through a transaction they already have every reason to care about — their own live deal — rather than a cold demo."}
          </p>
          <div className="prop-flex" style={{ marginTop: "auto", paddingTop: "1.4rem" }}>
            <button className="prop-btn prop-btn--ghost prop-btn--sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>Back</button>
            <button className="prop-btn prop-btn--primary prop-btn--sm" onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))} disabled={step === STEPS.length - 1}>{step === STEPS.length - 1 ? "Done" : "Next"}</button>
          </div>
        </div>
      </div>

      <p className="prop-body prop-measure" style={{ marginTop: "clamp(2rem, 4vw, 3rem)" }}>
        This is a potential organic acquisition channel that complements direct marketing, industry introductions and demonstrations — not a claim of viral growth. It only ever works within what each participant is authorised to see; the picture is always permission-bounded.
      </p>

      <div style={{ marginTop: "1.75rem" }}>
        <Disclosure title="Explore the acquisition model (illustrative)" onOpen={onCalc}>
          <p className="prop-body" style={{ marginBottom: "1.4rem" }}>A rough feel for how chain invitations could compound — not a forecast, and not validated. It accounts for duplicate invitations and overlapping agencies rather than treating every connection as a unique opportunity.</p>
          <div className="prop-two" style={{ gap: "1.5rem" }}>
            <div className="prop-stack" style={{ gap: "1.4rem" }}>
              <Slider label="Participating agencies" value={agencies} min={1} max={500} step={1} onChange={(v) => { onCalc(); setAgencies(v); }} />
              <Slider label="Avg active sales / agency" value={avgSales} min={1} max={60} step={1} onChange={(v) => { onCalc(); setAvgSales(v); }} />
              <Slider label="Invitation opportunities / sale" value={invites} min={0} max={4} step={0.1} onChange={(v) => { onCalc(); setInvites(v); }} format={(v) => v.toFixed(1)} />
              <Slider label="Unique (non-duplicate) rate" value={unique} min={0} max={1} step={0.05} onChange={(v) => { onCalc(); setUnique(v); }} format={(v) => pct(v, 0)} />
              <Slider label="Invitation → customer conversion" value={conv} min={0} max={0.5} step={0.01} onChange={(v) => { onCalc(); setConv(v); }} format={(v) => pct(v, 0)} />
            </div>
            <div className="prop-stack">
              <Readout label="Gross invitation opportunities / month" value={num(Math.round(m.g))} />
              <Readout label="After removing duplicates" value={num(Math.round(m.u))} />
              <Readout label="Illustrative new customers / month" value={num(Math.round(m.c))} coral hint="Hypothetical conversion — not validated" />
            </div>
          </div>
          <Note>Entirely illustrative. Conversion rates are hypothetical and do not imply guaranteed viral growth. Access is always limited to what each participant is authorised to see; the network above uses fictional agencies.</Note>
        </Disclosure>
      </div>

      <style>{`
        .prop-chain { display: grid; grid-template-columns: 1.3fr 1fr; gap: clamp(1rem, 2.5vw, 1.75rem); align-items: stretch; }
        @media (max-width: 820px) { .prop-chain { grid-template-columns: 1fr; } }
      `}</style>
    </Chapter>
  );
}

function ChainDiagram({ step }: { step: number }) {
  const linesVisible = step >= 1, invitedVisible = step >= 2, convertVisible = step >= 3, furtherVisible = step >= 4;
  const op = (on: boolean) => ({ opacity: on ? 1 : 0.1, transition: "opacity 0.45s ease" });
  const invited = [{ x: 80 }, { x: 210, c: true }, { x: 340, c: true }];
  return (
    <svg width="100%" viewBox="0 0 420 320" role="img" aria-label={`Chain network, step ${step + 1}`}>
      <rect x={150} y={18} width={120} height={46} rx={11} fill="var(--prop-night)" />
      <text x={210} y={38} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--prop-night-ink)">Boardwalk</text>
      <text x={210} y={54} textAnchor="middle" fontSize="9" fill="var(--prop-night-ink-3)">Active agency</text>
      <g stroke="var(--prop-line-2)" strokeWidth="1.3" style={op(linesVisible)}>
        {invited.map((n, i) => <path key={i} d={`M 210 64 C 210 110, ${n.x + 20} 110, ${n.x + 20} 150`} fill="none" />)}
      </g>
      {invited.map((n, i) => {
        const converted = convertVisible && n.c;
        return (
          <g key={i} style={op(invitedVisible)}>
            <rect x={n.x} y={150} width={40} height={40} rx={9} fill={converted ? "var(--prop-coral-tint)" : "var(--prop-surface)"} stroke={converted ? "var(--prop-coral)" : "var(--prop-line-2)"} strokeWidth="1.4" />
            <path d={`M ${n.x + 10} 176 l 10 -9 l 10 9 v 9 h -20 z`} fill="none" stroke={converted ? "var(--prop-coral-deep)" : "var(--prop-ink-3)"} strokeWidth="1.4" strokeLinejoin="round" />
            <text x={n.x + 20} y={206} textAnchor="middle" fontSize="8.5" fill="var(--prop-ink-3)">{converted ? "TSP customer" : "Invited"}</text>
            <g style={op(furtherVisible && !!n.c)} stroke="var(--prop-line)" strokeWidth="1.1">
              <path d={`M ${n.x + 10} 206 C ${n.x + 10} 240, ${n.x - 6} 240, ${n.x - 6} 266`} fill="none" />
              <path d={`M ${n.x + 30} 206 C ${n.x + 30} 240, ${n.x + 46} 240, ${n.x + 46} 266`} fill="none" />
              <circle cx={n.x - 6} cy={276} r={9} fill="none" stroke="var(--prop-ink-3)" strokeWidth="1.2" />
              <circle cx={n.x + 46} cy={276} r={9} fill="none" stroke="var(--prop-ink-3)" strokeWidth="1.2" />
            </g>
          </g>
        );
      })}
      {furtherVisible && <text x={210} y={308} textAnchor="middle" fontSize="9" fill="var(--prop-ink-3)">Further connected chains</text>}
    </svg>
  );
}
