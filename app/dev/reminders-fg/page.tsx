"use client";

// /dev/reminders-fg — THROWAWAY specimen (Law 22). Renders the real FG
// RemindersWorkspace with ISOLATED safe fixtures so every state can be reviewed
// without the account gate or live data. Deletion trigger: once the FG Reminders
// page is signed off, remove this page. Actions fire the real handlers against
// fixture ids (which safely no-op server-side) — do NOT use this to test genuine
// sends; it is for visual/state/responsive review.

import { useEffect, useState } from "react";
import { RemindersWorkspace } from "@/components/reminders/fg/RemindersWorkspace";
import type { getAgentReminderLogs } from "@/lib/services/reminders";
import type { AutopilotStatus } from "@/lib/services/reminder-autopilot";
import type { EnquiryEscalationReminder } from "@/lib/services/enquiry-escalations";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/shell-futureglass.css";

type AgentReminderLog = Awaited<ReturnType<typeof getAgentReminderLogs>>[number];

const DAY = 86400000;
const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY);

let n = 0;
function mk(opts: {
  address: string; code: string; ruleName: string; due: number; priority?: "normal" | "escalated";
  manualChases?: number; chaseCount?: number; fallbackKind?: string | null; snoozed?: number | null;
  scheduled?: boolean; tx?: string; lastAuto?: boolean;
}): AgentReminderLog {
  n++;
  const txId = opts.tx ?? `tx-${n}`;
  const dueDate = iso(opts.due);
  const task = opts.scheduled ? [] : [{
    id: `task-${n}`, status: "pending", priority: opts.priority ?? "normal", chaseCount: opts.chaseCount ?? 0,
    manualChaseCount: opts.manualChases ?? 0, dueDate, lastChasedAt: opts.manualChases ? iso(-2) : null,
    fallbackKind: opts.fallbackKind ?? null, escalationReason: opts.priority === "escalated" ? "No reply after 3 chases" : null,
    escalatedAt: opts.priority === "escalated" ? iso(-1) : null, escalatedBy: opts.priority === "escalated" ? { name: "Dana Ashford" } : null,
    communications: opts.manualChases ? [{ createdAt: iso(-2), method: "email", isAutomated: !!opts.lastAuto, createdById: "me", createdBy: { name: "Dana Ashford" } }] : [],
  }];
  return {
    id: `log-${n}`, status: "active", nextDueDate: dueDate, snoozedUntil: opts.snoozed != null ? iso(opts.snoozed) : null,
    buyerRoundId: null, statusReason: null,
    reminderRule: { name: opts.ruleName, description: "", targetMilestoneCode: opts.code, repeatEveryDays: 3, escalateAfterChases: 3, graceDays: 0, anchorMilestone: { name: "", blocksExchange: false } },
    chaseTasks: task,
    transaction: {
      id: txId, propertyAddress: opts.address, photoStoragePath: null, activeBuyerRoundId: null, assignedUserId: "me", agencyId: "ag-1",
      clientEmailsPaused: false, vendorSolicitorEmailsPaused: false, purchaserSolicitorEmailsPaused: false,
      contacts: [
        { id: `c-${n}-v`, name: "Margaret Hill", roleType: "vendor", email: "m@x.co", phone: null, portalToken: "t", unsubscribedAt: null, emailBouncedAt: null, chasesPausedUntil: null, buyerRoundId: null },
        { id: `c-${n}-p`, name: "Tom Reilly", roleType: "purchaser", email: "t@x.co", phone: null, portalToken: "t", unsubscribedAt: null, emailBouncedAt: null, chasesPausedUntil: null, buyerRoundId: null },
      ],
      vendorSolicitorFirm: { id: "f1", name: "Oakfield Law" }, vendorSolicitorContact: { id: "s1", name: "J. Price", email: "jp@oak.co", phone: null, secondaryEmail: null },
      purchaserSolicitorFirm: opts.fallbackKind === "blocker_solicitor" ? null : { id: "f2", name: "Barron & Co" },
      purchaserSolicitorContact: opts.fallbackKind === "blocker_solicitor" ? null : { id: "s2", name: "R. Barron", email: "rb@bc.co", phone: null, secondaryEmail: null },
    },
    handoverDue: false, solicitorHandoverDue: false, solicitorCapped: false,
  } as unknown as AgentReminderLog;
}

function buildScenario(empty: boolean) {
  if (empty) return { logs: [] as AgentReminderLog[], autopilot: new Map<string, AutopilotStatus>(), enq: [] as EnquiryEscalationReminder[] };
  const logs: AgentReminderLog[] = [
    mk({ address: "14 Rosemary Gardens, Harrogate, HG1 2QR", code: "VM12", ruleName: "Chase: searches returned", due: -3, priority: "escalated", manualChases: 3, chaseCount: 3, tx: "txA" }),
    mk({ address: "14 Rosemary Gardens, Harrogate, HG1 2QR", code: "PM08", ruleName: "Chase: mortgage offer", due: -1, manualChases: 1, chaseCount: 1, tx: "txA" }),
    mk({ address: "6 Broker Way, Leeds, LS1 4AB", code: "VM14", ruleName: "Chase: enquiries answered", due: 0, manualChases: 0, tx: "txB", fallbackKind: "blocker_solicitor" }),
    mk({ address: "221 Baker Street, London, NW1 6XE", code: "PM10", ruleName: "Chase: deposit received", due: 2, tx: "txC" }),
    mk({ address: "9 Canal Side, Manchester, M1 5PE", code: "VM16", ruleName: "Chase: contract approved", due: 6, manualChases: 2, chaseCount: 2, tx: "txD" }),
    mk({ address: "3 Elm Court, Bristol, BS8 1TH", code: "PM12", ruleName: "Chase: searches ordered", due: 1, tx: "txE" }),
    mk({ address: "77 Hill Road, Bath, BA2 3AA", code: "VM18", ruleName: "Chase: exchange ready", due: 4, tx: "txF" }),
    mk({ address: "5 Dover Lane, York, YO1 7HH", code: "PM14", ruleName: "Chase: completion date", due: 3, snoozed: 5, tx: "txG" }),
  ];
  const autopilot = new Map<string, AutopilotStatus>([
    [logs[3].id, { kind: "auto", pipeline: "client", nextSend: iso(2).toISOString() }],
    [logs[5].id, { kind: "auto", pipeline: "solicitor", nextSend: iso(1).toISOString() }],
    [logs[6].id, { kind: "auto", pipeline: "client", nextSend: iso(0.1).toISOString(), pausedUntil: iso(3).toISOString() }],
  ]);
  const enq: EnquiryEscalationReminder[] = [
    { transactionId: "txH", propertyAddress: "40 Priory Gate, Chester, CH1 2BB", photoStoragePath: null, escalatedAt: iso(-1), openedAt: iso(-6), nudgeCount: 2, solicitorName: "Barron & Co", chaseTaskId: "etask-1", contacts: [], milestoneName: "Initial enquiries" } as unknown as EnquiryEscalationReminder,
  ];
  return { logs, autopilot, enq };
}

export default function RemindersFgSpecimen() {
  const [dark, setDark] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    const prev = document.documentElement.getAttribute("data-theme");
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    return () => { if (prev) document.documentElement.setAttribute("data-theme", prev); };
  }, [dark]);
  const { logs, autopilot, enq } = buildScenario(empty);
  const milestoneInfo = Object.fromEntries(["VM12", "PM08", "VM14", "PM10", "VM16", "PM12", "VM18", "PM14"].map((c) => [c, { outstanding: "the outstanding step is confirmed", responsible: c.startsWith("VM") ? "solicitor" : "client" as "client" | "solicitor", name: undefined }]));
  const btn = (on: boolean): React.CSSProperties => ({ height: 30, padding: "0 12px", borderRadius: 999, border: "1px solid rgba(128,128,128,0.4)", background: on ? "var(--agent-coral,#ff6b4a)" : "transparent", color: on ? "#fff" : (dark ? "#ecedef" : "#1a1d21"), fontSize: 12.5, fontWeight: 600, cursor: "pointer" });

  return (
    <div className="agent-shell-root fgsh-root" data-appearance="futureglass" style={{ padding: 24, background: dark ? "#111113" : "#eef0f3", minHeight: "100vh" }}>
      <header style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 18, flexWrap: "wrap" }}>
        <h1 style={{ fontSize: 18, fontWeight: 650, margin: 0, color: dark ? "#ecedef" : "#1a1d21" }}>FG Reminders workspace</h1>
        <button type="button" onClick={() => setDark((d) => !d)} style={btn(false)}>{dark ? "Light" : "Dark"}</button>
        <button type="button" onClick={() => setEmpty((e) => !e)} style={btn(empty)}>Empty</button>
        <button type="button" onClick={() => setAdmin((a) => !a)} style={btn(admin)}>Admin (hideChase)</button>
      </header>
      <RemindersWorkspace demo logs={logs} autopilot={autopilot} milestoneInfo={milestoneInfo} enquiryEscalations={enq} hideChase={admin} currentUserId="me" />
    </div>
  );
}
