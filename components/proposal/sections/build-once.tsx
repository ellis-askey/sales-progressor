"use client";

import { useMemo, useState } from "react";
import { Chapter } from "./_section";
import { Eyebrow, Reveal, ResetButton, Note, TickList, gbp } from "../ui";
import { formsConsolidation, FORMS_BUNDLE_ANNUAL, FORMS_BUNDLE_MONTHLY, pct } from "@/lib/proposal/model";
import { useBeacon } from "../analytics-client";

const CYCLE = [
  ["Identify", "Boardwalk identifies a genuine operational requirement."],
  ["Develop", "TSP builds a secure, production-ready solution."],
  ["Use", "Boardwalk puts it into day-to-day operations."],
  ["Refine", "We fix and improve it against real use."],
  ["Release", "Once we're happy, it goes to the wider industry."],
  ["Reinvest", "Revenue and feedback fund the next round."],
];
const BENEFITS = [
  "Forms that populate property files automatically",
  "Tasks tied to actual transactions and staff",
  "Everything sharing the same operational context",
  "AI able to reach across all of it, over time",
];
interface Sub { id: string; label: string; annual: number }
const DEFAULT_SUBS: Sub[] = [{ id: "typeform", label: "Typeform", annual: 550 }, { id: "todoist", label: "Todoist", annual: 550 }];

export function BuildOnce() {
  const { track } = useBeacon();
  const [subs, setSubs] = useState(DEFAULT_SUBS);
  const [touched, setTouched] = useState(false);
  const r = useMemo(() => formsConsolidation({ subscriptionsAnnual: subs.map((s) => s.annual) }), [subs]);
  const onInteract = () => { if (!touched) { setTouched(true); track("calculator_open", { detail: "forms", sectionId: "build-once" }); } };
  const setAnnual = (id: string, annual: number) => { onInteract(); setSubs((p) => p.map((s) => (s.id === id ? { ...s, annual } : s))); };
  const addSub = () => { onInteract(); setSubs((p) => [...p, { id: `s${p.length}-${Math.round(p.reduce((a, s) => a + s.annual, 1))}`, label: "New subscription", annual: 0 }]); };
  const maxBar = Math.max(r.existingAnnual, FORMS_BUNDLE_ANNUAL, 1);

  return (
    <Chapter id="build-once">
      <header className="prop-head" style={{ maxWidth: "48rem" }}>
        <Eyebrow num="06">Build once</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>Build once. Sell many times.</p>
        <p className="prop-lede prop-measure" style={{ marginTop: "1.3rem" }}>Boardwalk&rsquo;s real operational needs become the starting point for software we can sell across the whole industry.</p>
      </header>

      {/* Cycle */}
      <Reveal>
        <ol className="prop-cycle">
          {CYCLE.map(([title, body], i) => (
            <li key={title} className="prop-cycle-step">
              <span className="prop-cycle-n prop-tabular">{i + 1}</span>
              <h3 className="prop-h3" style={{ fontSize: "1rem", margin: "0.6rem 0 0.3rem" }}>{title}</h3>
              <p className="prop-caption">{body}</p>
              {i < CYCLE.length - 1 && <span className="prop-cycle-arrow" aria-hidden>→</span>}
            </li>
          ))}
        </ol>
      </Reveal>

      <div className="prop-split" style={{ marginTop: "clamp(2.5rem, 5vw, 4rem)" }}>
        <div className="prop-split-aside"><Eyebrow>Reusable, not bespoke</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">The crucial word is <strong>reusable</strong>. This is not a bespoke development shop that exists to serve one agency. It is a repeatable product-development model in which a real requirement from a real agency becomes a commercial product many agencies pay for. Boardwalk gets technology shaped around its needs; TSP sells the reusable result again and again. Private configurations and genuinely Boardwalk-specific data stay separate and protected; the reusable capability belongs to the platform.</p>
          <p className="prop-body">Take a concrete example. Boardwalk currently pays for tools like Typeform and Todoist — the sort of standalone subscriptions almost every agency carries, at roughly £500–£600 a year each. I built initial alternatives to both in an afternoon. That does not mean an afternoon produces a finished, commercial-grade product — it doesn&rsquo;t, and other developers can build similar tools just as quickly. What it demonstrates is how fast a real requirement can become something tangible.</p>
          <p className="prop-body">The genuine advantage is not speed, and it is not only price. It is connection — and a generic task app has no idea what a property transaction is. TSP can be designed so that it does.</p>
        </div>
      </div>

      {/* Forms consolidation calculator */}
      <Reveal>
        <div className="prop-two" style={{ marginTop: "clamp(2.5rem, 5vw, 3.5rem)", alignItems: "stretch" }}>
          <div className="prop-card prop-card--pad">
            <div className="prop-between" style={{ marginBottom: "1.1rem" }}>
              <h3 className="prop-h3">Your current software</h3>
              <ResetButton onClick={() => { setSubs(DEFAULT_SUBS); setTouched(false); }} />
            </div>
            <div className="prop-stack">
              {subs.map((s) => (
                <div key={s.id} className="prop-inset" style={{ padding: "0.85rem 1rem" }}>
                  <div className="prop-between" style={{ marginBottom: "0.55rem" }}>
                    <input className="prop-input" style={{ height: 34, maxWidth: 200, fontSize: "0.88rem", fontWeight: 600 }} value={s.label} aria-label="Subscription name" onChange={(e) => setSubs((p) => p.map((x) => (x.id === s.id ? { ...x, label: e.target.value } : x)))} />
                    <span className="prop-field-value">{gbp(s.annual)}/yr</span>
                  </div>
                  <input className="prop-slider" type="range" min={0} max={2000} step={25} value={s.annual} aria-label={`${s.label} annual cost`} onChange={(e) => setAnnual(s.id, Number(e.target.value))}
                    style={{ ["--prop-track" as string]: `linear-gradient(90deg, var(--prop-coral) ${(s.annual / 2000) * 100}%, var(--prop-line-2) ${(s.annual / 2000) * 100}%)` }} />
                </div>
              ))}
              <button className="prop-btn prop-btn--ghost prop-btn--sm" onClick={addSub}>+ Add a subscription to consolidate</button>
            </div>
          </div>
          <div className="prop-card prop-card--pad">
            <h3 className="prop-h3" style={{ marginBottom: "1.3rem" }}>The integrated TSP bundle</h3>
            <div className="prop-stack-sm" style={{ gap: "1.2rem" }}>
              <div>
                <div className="prop-between" style={{ marginBottom: 6 }}><span className="prop-field-label">Current combined spend</span><span className="prop-field-value">{gbp(r.existingAnnual)}/yr</span></div>
                <div className="prop-bar-track"><div className="prop-bar-fill prop-bar-fill--muted" style={{ width: `${(r.existingAnnual / maxBar) * 100}%` }} /></div>
              </div>
              <div>
                <div className="prop-between" style={{ marginBottom: 6 }}><span className="prop-field-label">TSP Forms + Tasks</span><span className="prop-field-value">{gbp(FORMS_BUNDLE_ANNUAL)}/yr</span></div>
                <div className="prop-bar-track"><div className="prop-bar-fill" style={{ width: `${(FORMS_BUNDLE_ANNUAL / maxBar) * 100}%` }} /></div>
                <p className="prop-caption" style={{ marginTop: 6 }}>£{FORMS_BUNDLE_MONTHLY}/month · £29 each, or £49 together</p>
              </div>
            </div>
            <div className="prop-two" style={{ marginTop: "1.6rem", gap: "1rem" }}>
              <div><div className="prop-stat-value prop-stat-value--coral">{r.annualSaving >= 0 ? gbp(r.annualSaving) : "—"}</div><div className="prop-stat-label">Illustrative annual saving</div></div>
              <div><div className="prop-stat-value">{r.pctSaving > 0 ? pct(r.pctSaving, 1) : "—"}</div><div className="prop-stat-label">Cost reduction</div></div>
            </div>
          </div>
        </div>
      </Reveal>

      <Reveal>
        <div className="prop-feature" style={{ borderRadius: "var(--prop-r-lg)", padding: "clamp(1.5rem, 4vw, 2.4rem)", marginTop: "clamp(1.5rem, 3vw, 2.5rem)" }}>
          <p className="prop-h3" style={{ color: "var(--prop-night-ink)", marginBottom: "1.2rem" }}>The benefit isn&rsquo;t only price</p>
          <div className="prop-two" style={{ gap: "1rem 2.5rem" }}><TickList items={BENEFITS.slice(0, 2)} /><TickList items={BENEFITS.slice(2)} /></div>
          <p className="prop-caption" style={{ marginTop: "1.2rem" }}>Each tool we add is one more part of the agency&rsquo;s business living inside one connected system — worth more than the subscriptions it replaces. Added subscriptions in the model are hypothetical and don&rsquo;t imply those tools have been built.</p>
        </div>
      </Reveal>

      <Note>Baseline: two subscriptions at £550 each (£1,100/yr) vs the £588/yr bundle — a saving of {gbp(512)} (~46.5%). Proposed pricing, subject to commercial validation.</Note>

      <style>{`
        .prop-cycle { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(6, 1fr); gap: clamp(0.5rem, 1.5vw, 1.25rem); }
        .prop-cycle-step { position: relative; padding: 1.1rem 0.9rem; border: 1px solid var(--prop-line); border-radius: var(--prop-r); background: var(--prop-surface); }
        .prop-cycle-n { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 999px; background: var(--prop-coral-tint); color: var(--prop-coral-deep); font-size: 0.8rem; font-weight: 700; }
        .prop-cycle-arrow { position: absolute; right: -0.9rem; top: 50%; transform: translateY(-50%); color: var(--prop-coral); font-weight: 700; z-index: 1; }
        .prop-cycle-step:last-child .prop-cycle-arrow { display: none; }
        @media (max-width: 900px) { .prop-cycle { grid-template-columns: 1fr 1fr 1fr; } .prop-cycle-arrow { display: none; } }
        @media (max-width: 560px) { .prop-cycle { grid-template-columns: 1fr 1fr; } }
      `}</style>
    </Chapter>
  );
}
