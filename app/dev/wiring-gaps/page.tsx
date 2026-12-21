"use client";

// /dev/wiring-gaps — THROWAWAY dev prototype (Law 22).
// Purpose: byte-for-byte before/after of the controls on the "done" Future Glass
// pages that still use a bespoke implementation, next to the canonical component
// they would be wired to — so the founder can approve each wiring before any
// migration happens. The left column reproduces the real bespoke markup/classes
// (same classes => same pixels); the right column renders the actual canonical.
// Delete when: the wiring decisions are made and the gaps closed (or dropped).

import { useState, type ReactNode } from "react";
import { CanonicalTheme } from "../canonical/CanonicalTheme";
import { Button } from "@/components/arc/button/button";
import { SearchField } from "@/components/ui/SearchField";
import { AgentTextarea } from "@/components/ui/AgentTextarea";
import { DateField } from "@/components/ui/DateField";
import { CountBadge } from "@/components/ui/CountBadge";
import { Switch } from "@/app/dev/futureglass/liquid-glass/controls/Switch";
import "@/app/dev/futureglass/futureglass.css";
import "@/app/agent/styles/agent-system.css";

function Row({ title, count, note, before, after }: {
  title: string; count: string; note?: string; before: ReactNode; after: ReactNode;
}) {
  return (
    <section className="wg-row">
      <div className="wg-head">
        <h3>{title}</h3>
        <span className="wg-count">{count}</span>
      </div>
      {note ? <p className="wg-note">{note}</p> : null}
      <div className="wg-grid">
        <div className="wg-col">
          <span className="wg-tag wg-before">Current · bespoke</span>
          <div className="wg-stage">{before}</div>
        </div>
        <div className="wg-col">
          <span className="wg-tag wg-after">Canonical</span>
          <div className="wg-stage">{after}</div>
        </div>
      </div>
    </section>
  );
}

export default function WiringGapsPage() {
  const [search, setSearch] = useState("");
  const [swA, setSwA] = useState(false);
  const [swB, setSwB] = useState(true);

  return (
    <CanonicalTheme>
      <style>{`
        .wg-header h1 { font-size: 24px; font-weight: 600; letter-spacing: -0.02em; color: var(--agent-text-primary); margin: 0 0 6px; }
        .wg-header p { font-size: 14px; color: var(--agent-text-secondary); margin: 0; max-width: 64ch; }
        .wg-row { border: 1px solid var(--fgsh-border, rgba(0,0,0,0.08)); border-radius: 16px; background: var(--fgsh-solid, #fff); padding: 18px 20px; }
        .wg-head { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
        .wg-head h3 { font-size: 16px; font-weight: 600; color: var(--agent-text-primary); margin: 0; }
        .wg-count { font-size: 12px; color: var(--agent-text-muted); font-variant-numeric: tabular-nums; }
        .wg-note { font-size: 13px; color: var(--agent-text-secondary); margin: 6px 0 0; }
        .wg-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 14px; }
        @media (max-width: 680px) { .wg-grid { grid-template-columns: 1fr; } }
        .wg-col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
        .wg-tag { font-size: 10.5px; font-weight: 600; letter-spacing: 0.07em; text-transform: uppercase; padding: 3px 9px; border-radius: 999px; width: fit-content; }
        .wg-before { color: #b2751a; background: rgba(178,117,26,0.14); }
        .wg-after { color: #1f8a4a; background: rgba(31,138,74,0.14); }
        :root[data-theme="dark"] .wg-before, [data-night="true"] .wg-before { color: #e0a84a; background: rgba(224,168,74,0.16); }
        :root[data-theme="dark"] .wg-after, [data-night="true"] .wg-after { color: #86b189; background: rgba(134,177,137,0.16); }
        .wg-stage { border: 1px dashed var(--fgsh-border, rgba(0,0,0,0.14)); border-radius: 12px; padding: 18px; display: flex; align-items: center; min-height: 76px; }
        .wg-inline { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
        .wg-chip-bespoke { display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 7px; border-radius: 999px; background: #e5522f; color: #fff; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
        .wg-stage input.agent-input, .wg-stage textarea.agent-input { width: 100%; }
      `}</style>

      <header className="wg-header">
        <h1>Wiring gaps — before / after</h1>
        <p>The current bespoke control (left) next to the canonical component it would be wired to (right), rendered live and byte-for-byte. Toggle light / dark with the switch bottom-right. Nothing here is wired yet — this is for you to approve each change first.</p>
      </header>

      <Row
        title="Buttons"
        count="26 spots · worst on Chains + Automated emails"
        note="Three button systems are in use. The bespoke .agent-btn coral class vs the canonical Button (same coral, same sizes — no brand loss, no resize)."
        before={
          <div className="wg-inline">
            <button type="button" className="agent-btn agent-btn-sm agent-btn-primary">Save changes</button>
            <button type="button" className="agent-btn agent-btn-sm agent-btn-ghost-bordered">Skip</button>
          </div>
        }
        after={
          <div className="wg-inline">
            <Button variant="primary" size="sm">Save changes</Button>
            <Button variant="secondary" size="sm">Skip</Button>
          </div>
        }
      />

      <Row
        title="Search"
        count="14 spots across most pages"
        before={<input className="agent-input" placeholder="Search by address" aria-label="Search" style={{ width: "100%" }} />}
        after={<SearchField value={search} onChange={setSearch} placeholder="Search by address" ariaLabel="Search" futureGlass />}
      />

      <Row
        title="Text area"
        count="10 spots"
        before={<textarea className="agent-input" rows={3} placeholder="Add a note" style={{ width: "100%", resize: "none" }} />}
        after={<AgentTextarea rows={3} placeholder="Add a note" style={{ width: "100%" }} />}
      />

      <Row
        title="Date picker"
        count="6 spots"
        before={<input type="date" className="agent-input" aria-label="Choose a date" style={{ width: "100%" }} />}
        after={<DateField aria-label="Choose a date" className="agent-input" style={{ width: "100%" }} />}
      />

      <Row
        title="Toggle / switch"
        count="2 spots"
        before={
          <label className="wg-inline" style={{ fontSize: 14, color: "var(--agent-text-primary)" }}>
            <input type="checkbox" role="switch" checked={swA} onChange={(e) => setSwA(e.target.checked)} /> Notifications
          </label>
        }
        after={<Switch checked={swB} onChange={setSwB} label="Notifications" />}
      />

      <Row
        title="Count badge"
        count="1 spot (Chains)"
        before={<span className="wg-chip-bespoke">3</span>}
        after={<CountBadge value={3} variant="reminders" tone="danger" />}
      />
    </CanonicalTheme>
  );
}
