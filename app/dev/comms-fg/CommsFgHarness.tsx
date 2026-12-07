"use client";

// Controlled verification harness for the Updates (comms) appearance work. It
// renders the REAL <CommsActivityFeed/> and its real underlying components with
// identical dense fixtures under both appearances — it is NOT a reimplementation
// of the page. Dev-only (the server page notFound()s in production). No mutations,
// no network: pure presentation of fixture DayBuckets.

import { useEffect, useState } from "react";
import { AppBackground } from "@/components/decor/AppBackground";
import { CommsActivityFeed, type DayBucket, type UpdateRow } from "@/components/comms/CommsActivityFeed";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

// A spread of every UpdateKind / who / side, with long and short content.
function rows(seed: number): UpdateRow[] {
  const all: UpdateRow[] = [
    { id: `m${seed}`, atIso: hoursAgo(seed + 1), who: "agent", side: "vendor", kind: "milestone", code: "VM12", stageKey: "contracts", sentence: "Contracts received and checked — we've sent them to the buyer's solicitor", byName: "Priya Shah", byImage: null },
    { id: `n${seed}`, atIso: hoursAgo(seed + 3), who: "agent", side: null, kind: "note", content: "Vendor called to say they'd prefer to complete before the end of the month if the chain allows it. Keeping the pressure on the buyer's side.", byName: "Alex Morgan", byImage: null },
    { id: `r${seed}`, atIso: hoursAgo(seed + 5), who: "solicitor", side: "vendor", kind: "reply", content: "We expect to return the outstanding enquiries on the management pack and the deed of covenant by the end of the week, subject to the freeholder." },
    { id: `p${seed}`, atIso: hoursAgo(seed + 8), who: "agent", side: null, kind: "price", oldPrice: 62500000, newPrice: 61000000, reason: "Reduced by £15,000 following the Level 2 survey findings on the roof.", byName: "Dan Okafor" },
    { id: `d${seed}`, atIso: hoursAgo(seed + 11), who: "agent", side: "purchaser", kind: "document", filename: "Local-authority-search.pdf", mimeType: "application/pdf", docUrl: "#", byName: "Ruth Elliott" },
    { id: `a${seed}`, atIso: hoursAgo(seed + 14), who: "client", side: "purchaser", kind: "notification", sentence: "The buyer viewed their portal and confirmed their solicitor's details", pill: "Client activity" },
  ];
  return all.slice(0, (seed % 3) + 4);
}

const ADDRS = [
  "14 Maple Court, Pinner HA5 3QP",
  "The Old Rectory, Fitzmaurice-Kellerman Lane, Little Chalfont-under-Lyne HP7 9ZZ",
  "Flat 2, Elm House, Harrow HA1 1BB",
  "8 Harbour View, Northwood HA6 2DL",
  "23 Beech Grove, Ruislip HA4 7AT",
  "5 Willow Lane, Eastcote HA4 9TN",
  "77 Kingsway, Wembley HA9 8EN",
  "12 Oakmead Road, Stanmore HA7 2JL",
];
const STATUSES = ["active", "active", "on_hold", "completed", "active", "withdrawn", "active", "active"];
const STAGES = ["Conveyancing", "Nearing exchange", "Onboarding", "Post-exchange", "In progress", "In progress", "Conveyancing", "Nearing exchange"];

function day(label: string, defaultOpen: boolean, n: number, offset = 0): DayBucket {
  return {
    label,
    defaultOpen,
    txGroups: Array.from({ length: n }).map((_, i) => {
      const k = (i + offset) % ADDRS.length;
      return {
        transactionId: `tx-${label}-${i}`,
        transactionAddress: ADDRS[k],
        photoUrl: null,
        expectedExchangeIso: i % 3 === 0 ? hoursAgo(-24 * (i + 2)) : null,
        status: STATUSES[k],
        snapshot: i % 5 === 4 ? null : { percent: 12 + ((i * 17) % 80), stage: STAGES[k], nextAction: i % 2 === 0 ? "Chase the buyer's solicitor for the signed contract" : null },
        updates: rows(i + offset + 1),
      };
    }),
  };
}

const DENSE: DayBucket[] = [
  day("Today", true, 5, 0),
  day("Yesterday", true, 4, 2),
  day("Monday, 1 December", false, 6, 1),
  day("Friday, 28 November", false, 3, 4),
];

export function CommsFgHarness() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [fg, setFg] = useState(true);

  useEffect(() => {
    const el = document.documentElement;
    const prev = el.getAttribute("data-theme");
    el.setAttribute("data-theme", theme);
    if (theme === "dark") el.setAttribute("data-night", "true"); else el.removeAttribute("data-night");
    return () => { if (prev) el.setAttribute("data-theme", prev); else el.removeAttribute("data-theme"); el.removeAttribute("data-night"); };
  }, [theme]);

  return (
    <div className="agent-shell-root" data-theme={theme} style={{ minHeight: "100vh", position: "relative" }}>
      <AppBackground />
      <div style={{ position: "relative", zIndex: 1 }}>
        {/* harness controls — not part of the page */}
        <div style={{ position: "sticky", top: 0, zIndex: 50, display: "flex", gap: 8, alignItems: "center", padding: "10px 16px", background: "var(--agent-surface-glass)", borderBottom: "0.5px solid var(--agent-border-subtle)", backdropFilter: "blur(12px)" }}>
          <strong style={{ fontSize: 13, color: "var(--agent-text-primary)" }}>Updates harness</strong>
          <span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>real CommsActivityFeed · fixtures</span>
          <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
            <HBtn on={!fg} onClick={() => setFg(false)}>Current</HBtn>
            <HBtn on={fg} onClick={() => setFg(true)}>Future Glass</HBtn>
            <span style={{ width: 10 }} />
            <HBtn on={theme === "light"} onClick={() => setTheme("light")}>Light</HBtn>
            <HBtn on={theme === "dark"} onClick={() => setTheme("dark")}>Dark</HBtn>
          </div>
        </div>
        <div style={{ padding: "16px 0" }}>
          <div className="px-4 md:px-8 pb-4 space-y-4" data-appearance={fg ? "futureglass" : undefined}>
            <CommsActivityFeed days={DENSE} appearance={fg ? "futureglass" : "current"} />
          </div>
        </div>
      </div>
    </div>
  );
}

function HBtn({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} style={{ height: 28, padding: "0 12px", borderRadius: 999, border: "0.5px solid var(--agent-border-subtle)", cursor: "pointer", fontSize: 12, fontWeight: 600, color: on ? "var(--agent-text-primary)" : "var(--agent-text-muted)", background: on ? "var(--agent-surface-elevated)" : "transparent" }}>
      {children}
    </button>
  );
}
