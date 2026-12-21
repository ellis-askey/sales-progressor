"use client";

// /dev/input-border-impact — THROWAWAY dev prototype (Law 22).
// Purpose: show the blast radius of removing the coral hover/focus border from the
// shared `.agent-input` class (agent-system.css). A live on/off toggle over the
// affected control types, the auth input shown as UNAFFECTED (it uses LabelInput,
// its own coral), and the full list of ~43 affected files so the change can be
// approved with eyes open. Delete once the border decision is made.

import { useState } from "react";
import { CanonicalTheme } from "../canonical/CanonicalTheme";
import { SearchField } from "@/components/ui/SearchField";
import { DateField } from "@/components/ui/DateField";
import { LabelInput } from "@/components/ui/LabelInput";
import "@/app/dev/futureglass/futureglass.css";
import "@/app/agent/styles/agent-system.css";

const AFFECTED = [
  "AddBrokerModal", "AddClientEmailModal", "AddFirmModal", "AgentRemindersList",
  "AgentTodoList", "AnalyticsFilterClient", "AssignProgressorControl",
  "AutomatedEmailsListView", "BrokerPicker", "ChainsWorkspace", "CheckInsList",
  "CheckpointsPanel", "ClientPeople", "ClientPortalPreview", "ClientsEmptyState",
  "ClientsWorkspace", "CommsActivityFeed", "CompletionCardMenus", "CompletionsGroupList",
  "CompletionsWorkspace", "ContactsSection", "DiaryEventRow", "EmailDetailDrawer",
  "EnquiriesTriageList", "FutureGlassTodo", "HubOperationalSection", "MigrateSaleFlow",
  "MilestoneHistoryGrid", "NetworkConnectModal", "RescheduleChaseControl",
  "ReviewsSection", "SearchField", "SearchTabsBar", "Select", "SnoozeMenu",
  "StatusControl", "TaskScheduleMenu", "WhatsappGroupModal", "+ a few page-level forms",
];

const CORAL = "#FF6B4A";

export default function InputBorderImpactPage() {
  const [coral, setCoral] = useState(true);
  const [search, setSearch] = useState("");

  return (
    <CanonicalTheme>
      <style>{`
        /* Proposed state: neutralise the .agent-input coral hover/focus border.
           Hover returns to the resting border; focus keeps a visible (neutral)
           affordance for accessibility rather than vanishing entirely. */
        .no-coral .agent-input:hover:not(:disabled):not(:focus) {
          border-color: var(--agent-border-default, rgba(17,20,24,0.14)) !important;
        }
        .no-coral .agent-input:focus {
          border-color: var(--agent-text-secondary, rgba(17,20,24,0.42)) !important;
        }
        .ib-header h1 { font-size: 24px; font-weight: 600; letter-spacing: -0.02em; color: var(--agent-text-primary); margin: 0 0 6px; }
        .ib-header p { font-size: 14px; color: var(--agent-text-secondary); margin: 0; max-width: 66ch; }
        .ib-toggle { display: inline-flex; gap: 4px; padding: 4px; border-radius: 12px; background: var(--agent-surface-elevated, rgba(0,0,0,0.04)); border: 1px solid var(--fgsh-border, rgba(0,0,0,0.08)); }
        .ib-toggle button { border: 0; background: transparent; padding: 7px 14px; border-radius: 9px; font-size: 13px; font-weight: 600; color: var(--agent-text-secondary); cursor: pointer; }
        .ib-toggle button[data-on="true"] { background: var(--fgsh-solid, #fff); color: var(--agent-text-primary); box-shadow: 0 1px 2px rgba(0,0,0,0.08); }
        .ib-hint { font-size: 13px; color: var(--agent-text-muted); margin: 10px 0 0; }
        .ib-card { border: 1px solid var(--fgsh-border, rgba(0,0,0,0.08)); border-radius: 16px; background: var(--fgsh-solid, #fff); padding: 20px; }
        .ib-card h3 { font-size: 15px; font-weight: 600; color: var(--agent-text-primary); margin: 0 0 14px; }
        .ib-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
        .ib-field label { display: block; font-size: 12px; color: var(--agent-text-muted); margin-bottom: 6px; }
        .ib-field .agent-input { width: 100%; }
        .ib-tag { font-size: 10.5px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; padding: 3px 9px; border-radius: 999px; width: fit-content; }
        .ib-affected { color: #b2751a; background: rgba(178,117,26,0.14); }
        .ib-safe { color: #1f8a4a; background: rgba(31,138,74,0.14); }
        .ib-list { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
        .ib-chip { font-family: ui-monospace, monospace; font-size: 11px; padding: 3px 8px; border-radius: 7px; background: var(--agent-surface-elevated, rgba(0,0,0,0.04)); border: 1px solid var(--fgsh-border, rgba(0,0,0,0.08)); color: var(--agent-text-secondary); }
      `}</style>

      <header className="ib-header">
        <h1>Input border — impact preview</h1>
        <p>Removing the coral hover/focus border from the shared <code>.agent-input</code> class affects <b>~43 files</b> across the agent app. Auth is <b>not</b> in that set. Toggle below, then <b>hover and click into</b> each field to see the exact difference.</p>
      </header>

      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginTop: 16 }}>
        <span style={{ fontSize: 13, color: "var(--agent-text-secondary)", fontWeight: 600 }}>Coral on hover / focus</span>
        <div className="ib-toggle" role="group" aria-label="Toggle coral border">
          <button type="button" data-on={coral} onClick={() => setCoral(true)}>Current (coral)</button>
          <button type="button" data-on={!coral} onClick={() => setCoral(false)}>Proposed (removed)</button>
        </div>
        <span className="ib-hint" style={{ margin: 0 }}>Hover / focus the fields below to compare.</span>
      </div>

      <div className={coral ? "" : "no-coral"} style={{ display: "grid", gap: 20, marginTop: 20 }}>
        <section className="ib-card">
          <span className="ib-tag ib-affected">Affected · uses .agent-input</span>
          <h3 style={{ marginTop: 10 }}>These change across the app</h3>
          <div className="ib-grid">
            <div className="ib-field"><label>Text field</label><input className="agent-input" placeholder="e.g. 123 High Street" /></div>
            <div className="ib-field"><label>Dropdown</label>
              <select className="agent-input"><option>In-house</option><option>Outsourced</option></select>
            </div>
            <div className="ib-field"><label>Search (SearchField)</label><SearchField value={search} onChange={setSearch} placeholder="Search by address" ariaLabel="Search" futureGlass /></div>
            <div className="ib-field"><label>Date (DateField)</label><DateField aria-label="Choose a date" className="agent-input" /></div>
            <div className="ib-field" style={{ gridColumn: "1 / -1" }}><label>Note adder</label><textarea className="agent-input" rows={3} placeholder="Add a note" style={{ width: "100%", resize: "none" }} /></div>
          </div>
        </section>
      </div>

      <section className="ib-card" style={{ marginTop: 20 }}>
        <span className="ib-tag ib-safe">Not affected · auth</span>
        <h3 style={{ marginTop: 10 }}>Auth keeps its coral (uses LabelInput, not .agent-input)</h3>
        <div style={{ maxWidth: 360 }}>
          <LabelInput label="Email address" accent={CORAL} fullWidth autoComplete="off" />
        </div>
        <p className="ib-hint">Toggling above does nothing to this one — it&apos;s a different component with its own coral, so the sign-in / register / invite screens stay exactly as they are.</p>
      </section>

      <section className="ib-card" style={{ marginTop: 20 }}>
        <h3>The ~43 affected files</h3>
        <div className="ib-list">
          {AFFECTED.map((name) => <span key={name} className="ib-chip">{name}</span>)}
        </div>
      </section>
    </CanonicalTheme>
  );
}
