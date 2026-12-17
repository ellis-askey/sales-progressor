"use client";

// The Overview tab of a client agency's workspace. A considered dashboard, not a
// dump: performance (real metrics from their files), their service + portal
// settings (real Agency flags, toggled live), recent sales, and the setup
// checklist. App patterns throughout — agent-eyebrow headers (no icon backers),
// agent-glass surfaces, a staggered fade-up reveal, reduced-motion safe.
//
// The fee engine (how the progressor charges this client) is the next layer — it
// needs a per-client rate-card model and lands in its own build.

import Link from "next/link";
import { CaretRight, Check, Circle } from "@/components/icons/ph";
import { fmtCurrencyPence } from "@/lib/utils";
import { withFrom } from "@/lib/agent/back-nav";
import { salePill } from "@/lib/progression/sale-pill";
import { FeeEngine } from "./FeeEngine";
import type { ClientAgencyDetail } from "@/lib/services/progression-clients";

type Tab = "Overview" | "Branding" | "Sales" | "People" | "Access";

const pct = (n: number | null) => (n == null ? "N/A" : `${n}%`);
const num = (n: number | null) => (n == null ? "N/A" : String(n));

export function ClientOverview({
  detail,
  onTab,
  onResend,
}: {
  detail: ClientAgencyDetail;
  onTab: (t: Tab) => void;
  onResend: () => void;
}) {
  const checkGo = (label: string): { text: string; href?: string; go?: () => void } | null => {
    if (label === "Brand colour" || label === "Logo added") return { text: "Branding", go: () => onTab("Branding") };
    if (label === "Agent joined") return detail.independent?null:{ text: "Resend", go: onResend };
    if (label === "First sale") return !detail.feeModel?{text:"Set pricing",href:"#client-progression-fees"}:{ text: "Add", href: `/agent/transactions/new?clientAgencyId=${detail.agencyId}` };
    return null;
  };

  return (
    <>
      <FeeEngine agencyId={detail.agencyId} name={detail.name} initial={detail.feeModel} fees={detail.fees} />
      <div className="ov">
      {/* Performance */}
      <div className="ov-card span2" style={{ animationDelay: "0ms" }}>
        <p className="ov-eyebrow">Performance</p>
        <div className="ov-stat3">
          <div className="s"><div className="v">{detail.active}</div><div className="l">active</div></div>
          <div className="s"><div className="v">{detail.exchanged}</div><div className="l">exchanged</div></div>
          <div className="s"><div className="v">{detail.completed}</div><div className="l">completed</div></div>
        </div>
        <div className="ov-kv"><span className="k">Avg days to exchange</span><span className="v">{num(detail.avgDaysToExchange)}</span></div>
        <div className="ov-kv"><span className="k">Agreed → exchanged</span><span className="v good">{pct(detail.conversionPct)}</span></div>
        <div className="ov-kv"><span className="k">Fall-through rate</span><span className="v warn">{pct(detail.fallThroughPct)}</span></div>
      </div>

      {/* Recent sales */}
      <div className="ov-card" style={{ animationDelay: "60ms" }}>
        <p className="ov-eyebrow">Recent sales</p>
        {detail.sales.length === 0
          ? <p className="ov-empty">No sales yet. Add their first sale to get started.</p>
          : (<>
              {detail.sales.slice(0, 5).map((s) => {
                const p = salePill(s.status, s.exchanged);
                return (
                  <Link key={s.id} href={withFrom(`/agent/transactions/${s.id}`, `/agent/clients/${detail.agencyId}`)} className="ov-salerow">
                    <span className="ad">{s.address}</span>
                    <span className={`ov-spill ${p.cls}`}>{p.label}</span>
                    <CaretRight size={14} weight="bold" className="ov-chev" />
                  </Link>
                );
              })}
              {detail.sales.length > 5 && <button className="ov-link" onClick={() => onTab("Sales")}>View all {detail.sales.length} sales →</button>}
            </>)}
      </div>

      {/* Finish setup */}
      <div className="ov-card" style={{ animationDelay: "200ms" }}>
        <p className="ov-eyebrow">Finish setup · {detail.completePct}%</p>
        <div className="ov-meter"><i style={{ width: `${detail.completePct}%` }} /></div>
        {detail.checks.map((c) => {
          const go = c.done ? null : checkGo(c.label);
          return (
            <div className="ov-check" key={c.label}>
              {c.done
                ? <Check size={16} weight="bold" className="ov-tick" />
                : <Circle size={14} weight="regular" className="ov-tick off" />}
              <span className="lbl">{c.label}</span>
              {go && (go.href
                ? <Link href={go.href} className="go">{go.text} <span className="go-arr">→</span></Link>
                : <button className="go" onClick={go.go}>{go.text} <span className="go-arr">→</span></button>)}
            </div>
          );
        })}
      </div>

      <style>{`
        /* Performance spans the full width; Recent sales + Finish setup sit
           50/50 beneath it, stacking to one column on narrow screens. */
        .ov { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
        .ov .span2 { grid-column: 1 / -1; }
        @media (max-width: 600px) { .ov { grid-template-columns: 1fr; } }

        .ov-card {
          background: var(--agent-glass-bg, rgba(255,255,255,0.5)); border: 1px solid var(--agent-border-subtle);
          border-radius: 15px; padding: 17px; -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
          animation: ov-in .46s cubic-bezier(.22,1,.36,1) both;
        }
        @keyframes ov-in { from { opacity: 0; transform: translateY(9px); } to { opacity: 1; transform: none; } }
        .ov-eyebrow { margin: 0 0 14px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.09em; color: var(--agent-text-muted); }
        .ov-empty { margin: 0; font-size: 13px; color: var(--agent-text-muted); }

        .ov-stat3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 8px; }
        .ov-stat3 .s { text-align: center; }
        .ov-stat3 .v { font-size: 27px; font-weight: 820; letter-spacing: -0.02em; color: var(--agent-text-primary); line-height: 1; font-variant-numeric: tabular-nums; }
        .ov-stat3 .l { font-size: 10.5px; color: var(--agent-text-muted); margin-top: 5px; }
        .ov-kv { display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; padding: 8px 0; border-top: 1px solid var(--agent-border-subtle); }
        .ov-kv .k { color: var(--agent-text-secondary); }
        .ov-kv .v { font-weight: 700; color: var(--agent-text-primary); font-variant-numeric: tabular-nums; }
        .ov-kv .v.good { color: var(--agent-success, #2F7D53); }
        .ov-kv .v.warn { color: #B5831E; } :root[data-theme="dark"] .ov-kv .v.warn { color: #E0B050; }

        .ov-salerow { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-top: 1px solid var(--agent-border-subtle); text-decoration: none; transition: padding-left .15s; }
        .ov-salerow:first-of-type { border-top: 0; }
        .ov-salerow:hover { padding-left: 3px; }
        .ov-salerow .ad { flex: 1; min-width: 0; font-size: 12.5px; font-weight: 600; color: var(--agent-text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .ov-chev { color: var(--agent-text-muted); flex-shrink: 0; }
        .ov-spill { font-size: 10px; font-weight: 700; padding: 4px 9px; border-radius: 999px; white-space: nowrap; flex-shrink: 0; }
        .ov-spill.active { background: rgba(100,116,139,0.14); color: var(--agent-text-secondary); }
        .ov-spill.done { background: rgba(47,125,83,0.14); color: var(--agent-success, #2F7D53); }
        .ov-spill.hold { background: rgba(201,125,26,0.16); color: #9A5B0E; }
        .ov-spill.exchanged { background: rgba(37,99,235,0.12); color: #1D4ED8; }
        .ov-spill.withdrawn { background: rgba(199,42,42,0.11); color: #C92A2A; }
        .ov-spill.muted { background: var(--agent-glass-bg, rgba(0,0,0,0.05)); color: var(--agent-text-muted); }
        :root[data-theme="dark"] .ov-spill.hold { background: rgba(251,191,36,0.16); color: #FBBF24; }
        :root[data-theme="dark"] .ov-spill.exchanged { background: rgba(59,130,246,0.20); color: #93C5FD; }
        :root[data-theme="dark"] .ov-spill.withdrawn { background: rgba(248,113,113,0.18); color: #F8A9A9; }
        .ov-link { appearance: none; background: none; border: none; cursor: pointer; font-size: 12px; color: var(--agent-coral-ink, #BE3C1C); font-weight: 700; margin-top: 10px; padding: 0; }
        .ov-link:hover { text-decoration: underline; }


        .ov-meter { height: 8px; border-radius: 999px; background: rgba(var(--agent-coral-rgb),0.18); overflow: hidden; margin-bottom: 12px; }
        .ov-meter i { display: block; height: 100%; background: linear-gradient(90deg, var(--agent-coral), var(--agent-coral-deep)); border-radius: 999px; transition: width .9s cubic-bezier(.22,1,.36,1); }
        .ov-check { display: flex; align-items: center; gap: 9px; font-size: 12.5px; padding: 7px 0; }
        .ov-check .ov-tick { flex-shrink: 0; color: var(--agent-success, #2F7D53); }
        .ov-check .ov-tick.off { color: var(--agent-text-faint, var(--agent-text-muted)); }
        .ov-check .lbl { color: var(--agent-text-primary); }
        .ov-check .go { margin-left: auto; display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: var(--agent-coral-ink, #BE3C1C); font-weight: 700; text-decoration: none; background: none; border: none; cursor: pointer; padding: 0; }
        .ov-check .go .go-arr { transition: transform .18s cubic-bezier(.22,1,.36,1); }
        .ov-check .go:hover .go-arr { transform: translateX(3px); }

        @media (prefers-reduced-motion: reduce) { .ov-card { animation: none; } .ov-meter i, .ov-sw, .ov-sw i, .ov-check .go-arr { transition: none; } }
      `}</style>
      </div>
    </>
  );
}
