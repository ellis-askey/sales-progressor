"use client";

// Workspace — a representative TSP application page that sits beside the nav and
// responds to the current selection. Deliberately lightweight (static mock
// content); it exists to give the navigation realistic proportions and context,
// not to reproduce the real pages. No production data, no side effects.

import { motion } from "motion/react";
import { NAV_GROUPS, CONTEXTS, type NavLeaf } from "./nav-data";
import type { NavState } from "./nav-state";

function findLeaf(id: string): NavLeaf | undefined {
  for (const g of NAV_GROUPS) {
    const hit = g.items.find((i) => i.id === id);
    if (hit) return hit;
  }
  return undefined;
}

const SUMMARY: Record<string, { stats: [string, string][]; rows: [string, string][] }> = {
  hub: {
    stats: [["Needs your attention", "7"], ["Completing this week", "3"], ["At exchange", "5"], ["New enquiries", "2"]],
    rows: [["14 Maple Court", "Exchange expected Friday"], ["8 Harbour View", "Buyer's survey booked"], ["Flat 2, Elm House", "Searches returned"]],
  },
  reminders: {
    stats: [["Due today", "4"], ["Overdue", "1"], ["This week", "9"], ["Snoozed", "2"]],
    rows: [["Chase buyer's solicitor", "14 Maple Court · overdue"], ["Confirm completion funds", "8 Harbour View · today"], ["Request management pack", "Flat 2, Elm House · today"]],
  },
  completions: {
    stats: [["Today", "1"], ["This week", "3"], ["Next week", "4"], ["This month", "11"]],
    rows: [["14 Maple Court", "Completing 12 Dec · on track"], ["Rose Cottage", "Completing 15 Dec · awaiting funds"]],
  },
};

export function Workspace({ state }: { state: NavState }) {
  const leaf = findLeaf(state.section);
  const ctx = state.mode === "contextual" && state.contextSection ? CONTEXTS[state.contextSection] : null;
  const ctxItem = ctx?.groups.flatMap((g) => g.items).find((i) => i.id === state.item);

  const title = ctx ? ctxItem?.label ?? ctx.title : leaf?.label ?? "Hub";
  const crumb = ctx ? ctx.title : "Sales Progressor";
  const data = SUMMARY[state.section] ?? SUMMARY.hub;

  return (
    <div className="nvx-workspace">
      {/* page topbar */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 20px", borderBottom: "1px solid var(--nvx-border-soft)" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11.5, color: "var(--nvx-text-3)", marginBottom: 2 }}>{crumb}</div>
          <motion.h3 key={title} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} style={{ margin: 0, fontSize: 19, fontWeight: 680, color: "var(--nvx-text)", letterSpacing: "-0.01em" }}>{title}</motion.h3>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <span style={{ height: 32, padding: "0 12px", borderRadius: 9, border: "1px solid var(--nvx-border)", display: "grid", placeItems: "center", fontSize: 12.5, fontWeight: 600, color: "var(--nvx-text-2)" }}>Filter</span>
          <span style={{ height: 32, padding: "0 14px", borderRadius: 9, background: "var(--nvx-accent)", color: "#fff", display: "grid", placeItems: "center", fontSize: 12.5, fontWeight: 650 }}>New sale</span>
        </div>
      </div>

      {/* body */}
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 20 }}>
        <motion.div key={state.section + (state.item ?? "")} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24 }}>
          {/* stat cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 18 }}>
            {data.stats.map(([label, value]) => (
              <div key={label} style={{ borderRadius: 14, border: "1px solid var(--nvx-border-soft)", background: "var(--nvx-field-bg)", padding: "14px 16px" }}>
                <div style={{ fontSize: 24, fontWeight: 720, color: "var(--nvx-text)", letterSpacing: "-0.02em" }}>{value}</div>
                <div style={{ fontSize: 12, color: "var(--nvx-text-3)", marginTop: 2 }}>{label}</div>
              </div>
            ))}
          </div>

          {/* list */}
          <div style={{ borderRadius: 16, border: "1px solid var(--nvx-border-soft)", overflow: "hidden" }}>
            {data.rows.map(([a, b], i) => (
              <div key={a} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderTop: i ? "1px solid var(--nvx-border-soft)" : 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                  <span style={{ width: 34, height: 34, borderRadius: 9, background: "var(--nvx-active-bg)", flex: "none" }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--nvx-text)" }}>{a}</div>
                    <div style={{ fontSize: 12, color: "var(--nvx-text-3)" }}>{b}</div>
                  </div>
                </div>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--nvx-accent)" }}>Open</span>
              </div>
            ))}
            {[0, 1, 2].map((i) => (
              <div key={`sk${i}`} style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderTop: "1px solid var(--nvx-border-soft)", opacity: 0.55 }}>
                <span style={{ width: 34, height: 34, borderRadius: 9, background: "var(--nvx-active-bg)", flex: "none" }} />
                <div style={{ flex: 1 }}>
                  <div style={{ height: 9, width: "38%", borderRadius: 5, background: "var(--nvx-active-bg)", marginBottom: 7 }} />
                  <div style={{ height: 8, width: "56%", borderRadius: 5, background: "var(--nvx-active-bg)" }} />
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
