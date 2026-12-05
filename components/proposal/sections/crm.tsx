"use client";

import { useState } from "react";
import { Chapter } from "./_section";
import { Eyebrow, Pull, Reveal, cx } from "../ui";
import { useBeacon } from "../analytics-client";

const STAGES = [
  { key: "enter", title: "Enter", body: "Sales progression, transaction management, client portals and chain collaboration give an agency an immediate, low-risk reason to adopt TSP. It sits alongside the existing CRM rather than threatening it, and it solves a painful, visible problem — chasing, fall-throughs, client communication — from day one. The barrier to saying yes is low." },
  { key: "expand", title: "Expand", body: "Once we're in, we add operational functionality gradually: forms, tasks, staff onboarding, reporting, communication, documents, workflows. Each addition is individually easy to adopt and makes the platform a little more central to how the agency works. No big-bang migration, just steadily increasing usefulness." },
  { key: "connect", title: "Connect", body: "As more of the agency's operations live on TSP, the parts reinforce one another. Staff, clients, transactions, professional relationships, information and — in time — AI assistants work against the same underlying infrastructure. The value is not only replacing individual subscriptions; it is that connected information and workflows do things no collection of separate tools can." },
  { key: "consolidate", title: "Consolidate", body: "By the time an agency relies on TSP for much of its daily operation, and trusts it, replacing the remaining CRM functionality stops being a terrifying leap and becomes a natural next step. The CRM becomes the last piece of the ecosystem to fall into place, not the first obstacle to adoption — and at that point we are competing in a substantially larger market than sales progression alone." },
];

interface Tool { id: string; label: string; enter: number; crm?: boolean }
const TOOLS: Tool[] = [
  { id: "progression", label: "Sales progression", enter: 0 },
  { id: "portals", label: "Client portals", enter: 0 },
  { id: "chain", label: "Chain collaboration", enter: 0 },
  { id: "forms", label: "Forms", enter: 1 },
  { id: "tasks", label: "Tasks", enter: 1 },
  { id: "onboarding", label: "Staff onboarding", enter: 1 },
  { id: "documents", label: "Documents", enter: 2 },
  { id: "comms", label: "Communication", enter: 2 },
  { id: "reporting", label: "Reporting", enter: 2 },
  { id: "workflows", label: "Workflows", enter: 2 },
  { id: "crm", label: "CRM", enter: 3, crm: true },
];

export function Crm() {
  const { track } = useBeacon();
  const [stage, setStage] = useState(0);
  const inside = TOOLS.filter((t) => t.enter <= stage);
  const outside = TOOLS.filter((t) => t.enter > stage);

  const pick = (i: number) => { setStage(i); track("section_expand", { sectionId: "crm", detail: `stage:${STAGES[i].key}` }); };

  return (
    <Chapter id="crm" feature frame="wide">
      <header className="prop-head" style={{ maxWidth: "50rem" }}>
        <Eyebrow num="07">The CRM is last</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>The CRM is the last piece, not the first.</p>
      </header>

      <div className="prop-split" style={{ marginBottom: "clamp(2.5rem, 5vw, 4rem)" }}>
        <div className="prop-split-aside"><Eyebrow>The thinking</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">The obvious move, if you build software for estate agencies, is to build a better CRM and replace what they already have. Leading with CRM replacement is one of the hardest things you can attempt in this market. An agency&rsquo;s CRM is the system the whole business runs through. Replacing it means a painful migration, real operational risk, staff retraining, and a leap of faith before any value is felt. Agencies are reluctant to take that on for an unproven supplier — you are asking for the biggest possible commitment at the moment you have earned the least trust.</p>
          <p className="prop-body">The sequence I believe in runs the other way: <strong>enter through progression, expand through operations, connect through data and AI, and eventually consolidate the CRM.</strong></p>
        </div>
      </div>

      {/* Interactive consolidation */}
      <Reveal>
        <div className="prop-crm">
          <div className="prop-crm-stages" role="tablist" aria-label="Consolidation stages">
            {STAGES.map((s, i) => (
              <button key={s.key} role="tab" aria-selected={i === stage} className={cx("prop-crm-tab")} data-active={i === stage} data-done={i < stage} onClick={() => pick(i)}>
                <span className="prop-crm-tab-n">{i + 1}</span>
                <span>{s.title}</span>
              </button>
            ))}
          </div>

          <div className="prop-crm-stage-grid">
            <div className="prop-crm-outside">
              <p className="prop-eyebrow" style={{ marginBottom: "1rem" }}>The agency&rsquo;s separate tools</p>
              <div className="prop-crm-chips">
                {outside.length === 0 ? <span className="prop-caption">Everything now runs on TSP.</span> :
                  outside.map((t) => <span key={t.id} className={cx("prop-crm-chip", t.crm && "prop-crm-chip--crm")}>{t.label}</span>)}
              </div>
            </div>

            <div className="prop-crm-arrow" aria-hidden>
              <svg width="30" height="20" viewBox="0 0 30 20" fill="none"><path d="M0 10h24m0 0l-6-6m6 6l-6 6" stroke="var(--prop-coral-soft)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </div>

            <div className="prop-crm-inside">
              <div className="prop-crm-ring">
                <div className="prop-crm-core">TSP</div>
                <p className="prop-eyebrow" style={{ color: "var(--prop-coral-soft)", margin: "0.9rem 0 0.8rem" }}>One connected platform</p>
                <div className="prop-crm-chips">
                  {inside.map((t) => <span key={t.id} className={cx("prop-crm-chip", "prop-crm-chip--in", t.crm && "prop-crm-chip--crm-in")}>{t.label}</span>)}
                </div>
              </div>
            </div>
          </div>

          <div className="prop-crm-detail" aria-live="polite">
            <h3 className="prop-h3" style={{ color: "var(--prop-night-ink)", marginBottom: "0.5rem" }}>{stage + 1}. {STAGES[stage].title}</h3>
            <p className="prop-body">{STAGES[stage].body}</p>
            <div className="prop-flex" style={{ marginTop: "1.2rem" }}>
              <button className="prop-btn prop-btn--ghost prop-btn--sm" onClick={() => setStage((s) => Math.max(0, s - 1))} disabled={stage === 0}>Previous</button>
              <button className="prop-btn prop-btn--primary prop-btn--sm" onClick={() => pick(Math.min(STAGES.length - 1, stage + 1))} disabled={stage === STAGES.length - 1}>Next stage</button>
            </div>
          </div>
        </div>
      </Reveal>

      <Reveal>
        <div style={{ margin: "clamp(2.5rem, 5vw, 4rem) 0 clamp(1.5rem,3vw,2.5rem)", textAlign: "center" }}>
          <Pull style={{ color: "var(--prop-night-ink)", maxWidth: "24ch", marginInline: "auto" }}>
            Sales progression is our entry point. It doesn&rsquo;t have to be the <span style={{ color: "var(--prop-coral-soft)" }}>boundary of our business.</span>
          </Pull>
        </div>
      </Reveal>

      <p className="prop-caption prop-measure" style={{ marginInline: "auto", textAlign: "center" }}>
        CRM consolidation is a longer-term strategic opportunity, not something to build next. It needs the right integrations, genuine migration and data-portability capabilities, mature features and proven reliability before it is responsible to attempt. This is the direction, not a near-term commitment.
      </p>

      <style>{`
        .prop-crm-stages { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.5rem; margin-bottom: 1.75rem; }
        .prop-crm-tab { display: flex; align-items: center; gap: 0.5rem; justify-content: center; background: rgba(255,255,255,0.04); border: 1px solid var(--prop-night-line); border-radius: 999px; color: var(--prop-night-ink-2); font-family: inherit; font-weight: 600; font-size: 0.9rem; padding: 0.55rem 0.9rem; cursor: pointer; transition: all 0.16s ease; }
        .prop-crm-tab[data-active="true"] { background: var(--prop-coral); border-color: var(--prop-coral); color: #fff; }
        .prop-crm-tab[data-done="true"]:not([data-active="true"]) { border-color: var(--prop-coral-soft); color: var(--prop-night-ink); }
        .prop-crm-tab-n { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 999px; background: rgba(255,255,255,0.12); font-size: 0.72rem; }
        .prop-crm-tab[data-active="true"] .prop-crm-tab-n { background: rgba(255,255,255,0.25); }
        .prop-crm-stage-grid { display: grid; grid-template-columns: 1fr auto 1.3fr; gap: clamp(1rem, 3vw, 2rem); align-items: center; }
        .prop-crm-outside, .prop-crm-inside { min-height: 200px; }
        .prop-crm-chips { display: flex; flex-wrap: wrap; gap: 0.5rem; }
        .prop-crm-chip { font-size: 0.85rem; font-weight: 600; padding: 0.42rem 0.75rem; border-radius: 8px; border: 1px solid var(--prop-night-line); color: var(--prop-night-ink-3); background: rgba(255,255,255,0.02); animation: prop-chip-in 0.4s ease both; }
        .prop-crm-chip--crm { border-style: dashed; border-color: var(--prop-coral-soft); color: var(--prop-coral-soft); font-weight: 700; }
        .prop-crm-chip--in { color: var(--prop-night-ink); border-color: rgba(255,255,255,0.22); background: rgba(255,255,255,0.06); }
        .prop-crm-chip--crm-in { border-color: var(--prop-coral); color: var(--prop-coral-soft); }
        @keyframes prop-chip-in { from { opacity: 0; transform: translateY(6px) scale(0.96); } to { opacity: 1; transform: none; } }
        .prop-crm-ring { border: 1.5px solid var(--prop-coral); border-radius: var(--prop-r-lg); padding: clamp(1.1rem, 3vw, 1.8rem); background: rgba(255,138,101,0.06); position: relative; }
        .prop-crm-core { position: absolute; top: -14px; left: 1.5rem; background: var(--prop-coral); color: #fff; font-weight: 800; font-size: 0.8rem; letter-spacing: 0.04em; padding: 0.25rem 0.7rem; border-radius: 7px; }
        .prop-crm-arrow { display: grid; place-items: center; }
        .prop-crm-detail { margin-top: 2rem; max-width: 46rem; }
        @media (max-width: 820px) {
          .prop-crm-stage-grid { grid-template-columns: 1fr; }
          .prop-crm-arrow { transform: rotate(90deg); }
          .prop-crm-outside, .prop-crm-inside { min-height: auto; }
        }
      `}</style>
    </Chapter>
  );
}
