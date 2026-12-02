"use client";

// The Chain-tab right rail. A three-way switch — Activity / Vendor / Purchaser —
// over the default notes feed and the real Steps checklist. Defaults to Activity
// (the feed). Selecting Vendor or Purchaser renders the exact same MilestonePanel
// the Activity tab uses (controlled to that side via forcedSide), so confirming,
// skipping, undoing, unlocking and client emails all behave identically here.
//
// Replaces the old ChainSidePanel (seller/buyer mini-steps + inline compose). The
// add-a-note box is gone — notes are logged from the dock now.

import { useState } from "react";
import { MilestonePanel, type MilestonePanelProps } from "@/components/milestones/MilestonePanel";
import { ActivityTimeline } from "@/components/activity/ActivityTimeline";
import type { ActivityEntry } from "@/lib/services/comms";
import type { ChainFeedProps } from "@/app/actions/chain-side-panel";

type View = "activity" | "vendor" | "purchaser";

type Props = Omit<MilestonePanelProps, "forcedSide"> & {
  feedEntries: ActivityEntry[];
  feedProps: ChainFeedProps | null;
};

export function ChainRailTabs({ feedEntries, feedProps, ...panelProps }: Props) {
  const [view, setView] = useState<View>("activity");

  return (
    <div className="crt">
      <div className="crt-toggle" role="tablist" aria-label="Chain rail view">
        <span className="crt-ind" data-view={view} aria-hidden />
        <button type="button" role="tab" aria-selected={view === "activity"} className={`crt-tgl${view === "activity" ? " on" : ""}`} onClick={() => setView("activity")}>Activity</button>
        <button type="button" role="tab" aria-selected={view === "vendor"} className={`crt-tgl${view === "vendor" ? " on" : ""}`} onClick={() => setView("vendor")}>Vendor</button>
        <button type="button" role="tab" aria-selected={view === "purchaser"} className={`crt-tgl${view === "purchaser" ? " on" : ""}`} onClick={() => setView("purchaser")}>Purchaser</button>
      </div>

      {view === "activity" ? (
        <div className="crt-feed">
          {!feedProps || feedEntries.length === 0 ? (
            <p className="crt-empty">No notes or confirmations yet.</p>
          ) : (
            // Chrome on (filter + search), matching the Activity tab. It sits
            // below the three-way toggle; the feed flows so the bar's glass
            // shadow isn't clipped by an overflow scroller (the rail itself is
            // the sticky scroll context — see the chain page layout).
            <ActivityTimeline
              initialLimit={50}
              entries={feedEntries}
              transactionId={panelProps.transactionId}
              currentUserId={feedProps.currentUserId}
              currentUserName={feedProps.currentUserName}
              currentUserImage={feedProps.currentUserImage}
              currentUserRole={feedProps.currentUserRole}
              teamMembers={feedProps.teamMembers}
              contacts={feedProps.contacts}
            />
          )}
        </div>
      ) : (
        <MilestonePanel {...panelProps} forcedSide={view} />
      )}

      <style>{CSS}</style>
    </div>
  );
}

const CSS = `
.crt{ display:flex; flex-direction:column; gap:12px; }
.crt-toggle{ position:relative; display:grid; grid-template-columns:repeat(3,1fr); gap:4px; padding:4px; border-radius:11px;
  background:var(--agent-surface-sunken, rgba(0,0,0,0.04)); border:1px solid var(--agent-border-subtle); }
.crt-ind{ position:absolute; top:4px; bottom:4px; left:4px; width:calc(33.333% - 5.34px); border-radius:8px;
  background:linear-gradient(180deg,var(--agent-coral),var(--agent-coral-deep)); box-shadow:inset 0 1px 0 rgba(255,255,255,0.28);
  transition:transform 280ms cubic-bezier(0.22,1,0.36,1); z-index:0; }
.crt-ind[data-view="vendor"]{ transform:translateX(calc(100% + 4px)); }
.crt-ind[data-view="purchaser"]{ transform:translateX(calc(200% + 8px)); }
.crt-tgl{ position:relative; z-index:1; border:1px solid transparent; cursor:pointer; padding:8px 10px; border-radius:8px; font:inherit; font-size:12.5px; font-weight:680; background:transparent; color:var(--agent-text-muted); transition:color .18s, background .15s; }
.crt-tgl.on{ color:#fff; }
.crt-tgl:not(.on):hover{ color:var(--agent-text-secondary); background:rgba(120,120,130,0.14); }
@media (prefers-reduced-motion:reduce){ .crt-ind{ transition:none; } }

/* No overflow scroller here: the sticky rail (chain page) is the scroll context,
   so the feed flows and the filter bar's soft glass shadow is never clipped. */
.crt-feed{ padding-top:2px; }
.crt-empty{ margin:8px 2px; font-size:12px; color:var(--agent-text-muted); }
`;
