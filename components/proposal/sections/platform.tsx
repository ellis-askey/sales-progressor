"use client";

import { useState } from "react";
import { Chapter } from "./_section";
import { Eyebrow, Chip, Reveal } from "../ui";

type Status = "live" | "developing" | "future";
interface Cap { id: string; title: string; status: Status; body: string; angle: number }

const CAPS: Cap[] = [
  { id: "progression", title: "Sales progression", status: "live", angle: -90, body: "The operational core — property files, milestones, live timelines, next actions, reminders, chasing and task management." },
  { id: "client", title: "Client experience", status: "live", angle: -30, body: "Buyer and seller portals, configurable updates, documents and referrals, so clients stay informed without being chased." },
  { id: "chain", title: "Chain collaboration", status: "live", angle: 30, body: "Connected sales, cross-agency visibility and shared professional contacts — the whole chain, not just one part of it." },
  { id: "oversight", title: "Agency oversight", status: "live", angle: 90, body: "Risk indicators on every sale, exchange forecasting and reporting, so directors see trouble before it becomes a fall-through." },
  { id: "comms", title: "Communications", status: "live", angle: 150, body: "Email integration and communication management, tied to the transaction rather than lost in an inbox." },
  { id: "progressor", title: "Progressor workspaces", status: "live", angle: 210, body: "Independent progression businesses run their own books, with memo-of-sale extraction and bulk migration." },
];

const STATUS_LABEL: Record<Status, string> = { live: "Live", developing: "Developing", future: "Future" };

export function Platform() {
  const [activeId, setActiveId] = useState("progression");
  const active = CAPS.find((c) => c.id === activeId)!;
  const size = 420, cx = 210, cy = 210, R = 150;
  const pos = (a: number) => ({ x: cx + R * Math.cos((a * Math.PI) / 180), y: cy + R * Math.sin((a * Math.PI) / 180) });

  return (
    <Chapter id="platform" frame="wide">
      <header className="prop-head" style={{ maxWidth: "48rem" }}>
        <Eyebrow num="04">The platform</Eyebrow>
        <p className="prop-statement" style={{ marginTop: "1rem" }}>The business already exists.</p>
        <p className="prop-lede prop-measure" style={{ marginTop: "1.3rem" }}>
          Not an idea that needs funding to become a product — a working platform, built around the realities of property transactions.
        </p>
      </header>

      <div className="prop-plat">
        <div className="prop-plat-diagram" aria-hidden>
          <svg width="100%" viewBox={`0 0 ${size} ${size}`} style={{ maxWidth: 460 }}>
            <g stroke="var(--prop-line-2)" strokeWidth="1">
              {CAPS.map((c) => { const p = pos(c.angle); return <line key={c.id} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke={c.id === activeId ? "var(--prop-coral)" : "var(--prop-line-2)"} strokeWidth={c.id === activeId ? 2 : 1} />; })}
            </g>
            <circle cx={cx} cy={cy} r="54" fill="var(--prop-night)" />
            <text x={cx} y={cy - 4} textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--prop-night-ink)">The</text>
            <text x={cx} y={cy + 14} textAnchor="middle" fontSize="14" fontWeight="700" fill="var(--prop-night-ink)">transaction</text>
            {CAPS.map((c) => {
              const p = pos(c.angle); const on = c.id === activeId;
              return (
                <g key={c.id} style={{ cursor: "pointer" }} onClick={() => setActiveId(c.id)}>
                  <circle cx={p.x} cy={p.y} r={on ? 38 : 34} fill={on ? "var(--prop-coral-tint)" : "var(--prop-surface)"} stroke={on ? "var(--prop-coral)" : "var(--prop-line-2)"} strokeWidth="1.5" />
                  <circle cx={p.x} cy={p.y - 10} r="3.2" fill={on ? "var(--prop-coral-deep)" : "var(--prop-ink-3)"} />
                  <text x={p.x} y={p.y + 12} textAnchor="middle" fontSize="8.4" fontWeight="600" fill={on ? "var(--prop-ink)" : "var(--prop-ink-3)"}>
                    {c.title.split(" ").map((w, i) => <tspan key={i} x={p.x} dy={i === 0 ? 0 : 10}>{w}</tspan>)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div>
          <div className="prop-plat-list">
            {CAPS.map((c) => (
              <button key={c.id} type="button" className="prop-plat-item" data-active={c.id === activeId} onClick={() => setActiveId(c.id)}>
                <span className="prop-plat-dot" aria-hidden />
                <span className="prop-plat-item-title">{c.title}</span>
                <Chip tone="live" dot>{STATUS_LABEL[c.status]}</Chip>
              </button>
            ))}
          </div>
          <Reveal>
            <div className="prop-inset" style={{ padding: "1.3rem 1.5rem", marginTop: "1.1rem" }} aria-live="polite">
              <h3 className="prop-h3" style={{ marginBottom: "0.5rem" }}>{active.title}</h3>
              <p className="prop-body" style={{ fontSize: "1rem" }}>{active.body}</p>
            </div>
          </Reveal>
        </div>
      </div>

      <div className="prop-split" style={{ marginTop: "clamp(2.5rem, 5vw, 4rem)" }}>
        <div className="prop-split-aside"><Eyebrow>What matters</Eyebrow></div>
        <div className="prop-flow" style={{ maxWidth: "38rem" }}>
          <p className="prop-body">I established The Sales Progressor in 2024 and built the technology around real experience working with agents, solicitors, buyers and sellers. TSP today has real users, paying customers and established infrastructure — not a blank sheet of paper. Having worked alongside Boardwalk for roughly a year, I also have a practical feel for how your business runs.</p>
          <p className="prop-body">What matters is that these parts <strong>connect</strong>. A client update is tied to a milestone; a milestone sits inside a chain; a chain is visible across agencies. The product has been shaped by a year of watching how transactions actually succeed and fail, rather than drawn up in the abstract.</p>
          <p className="prop-body">Some of what comes later — wider operational modules, deeper AI, secure connectivity for AI assistants — is a mix of existing, developing and future work, and I mark the difference as I go. From January 2027, TSP operates as a software-only business, focused on building the platform, growing its customers and developing the wider opportunity.</p>
        </div>
      </div>

      <style>{`
        .prop-plat { display: grid; grid-template-columns: minmax(0, 460px) minmax(0, 1fr); gap: clamp(1.5rem, 4vw, 3rem); align-items: center; margin-top: 1rem; }
        .prop-plat-diagram { display: flex; justify-content: center; }
        .prop-plat-list { display: flex; flex-direction: column; gap: 3px; }
        .prop-plat-item { width: 100%; display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 0.6rem; background: transparent; border: 1px solid transparent; border-radius: 10px; padding: 0.7rem 0.85rem; cursor: pointer; font-family: inherit; text-align: left; transition: background 0.15s ease, border-color 0.15s ease; }
        .prop-plat-item:hover { background: var(--prop-surface-2); }
        .prop-plat-item[data-active="true"] { background: var(--prop-surface); border-color: var(--prop-line); box-shadow: var(--prop-shadow-sm); }
        .prop-plat-item-title { font-size: 0.95rem; font-weight: 620; color: var(--prop-ink); }
        .prop-plat-dot { width: 8px; height: 8px; border-radius: 999px; background: var(--prop-good); flex-shrink: 0; }
        @media (max-width: 820px) { .prop-plat { grid-template-columns: 1fr; } .prop-plat-diagram { order: 2; } }
      `}</style>
    </Chapter>
  );
}
