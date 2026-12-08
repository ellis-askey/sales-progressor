"use client";

// /dev/reminders-fg — THROWAWAY specimen (Law 22). Renders the real FG
// RemindersWorkspace with ISOLATED, deterministic fixtures so every bucket + state can be
// reviewed without the account gate or live data. Deletion trigger: once the FG Reminders
// page is signed off, remove this page. Actions fire the real handlers against fixture ids
// (which safely no-op server-side) — do NOT use this to test genuine sends; it is for
// visual / state / responsive review only. The harness loads themes.css + marks the
// wrapper .agent-shell-root so light AND dark theme faithfully.

import { useEffect, useMemo, useState } from "react";
import { RemindersWorkspace } from "@/components/reminders/fg/RemindersWorkspace";
import type { getAgentReminderLogs } from "@/lib/services/reminders";
import type { AutopilotStatus } from "@/lib/services/reminder-autopilot";
import type { EnquiryEscalationReminder } from "@/lib/services/enquiry-escalations";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/shell-futureglass.css";

type AgentReminderLog = Awaited<ReturnType<typeof getAgentReminderLogs>>[number];
type Scenario = "populated" | "mixed" | "large" | "empty" | "loading" | "error";

const DAY = 86400000;
const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY);

function mk(opts: {
  id: string; address: string; code: string; ruleName: string; due: number; priority?: "normal" | "escalated";
  manualChases?: number; chaseCount?: number; fallbackKind?: string | null; snoozed?: number | null; tx?: string;
}): AgentReminderLog {
  const txId = opts.tx ?? `${opts.id}-tx`;
  const dueDate = iso(opts.due);
  const task = [{
    id: `${opts.id}-t`, status: "pending", priority: opts.priority ?? "normal", chaseCount: opts.chaseCount ?? 0,
    manualChaseCount: opts.manualChases ?? 0, dueDate, lastChasedAt: opts.manualChases ? iso(-1) : null,
    fallbackKind: opts.fallbackKind ?? null, escalationReason: opts.priority === "escalated" ? "No reply after 3 chases" : null,
    escalatedAt: opts.priority === "escalated" ? iso(-1) : null, escalatedBy: opts.priority === "escalated" ? { name: "Dana Ashford" } : null,
    communications: opts.manualChases ? [{ createdAt: iso(-1), method: "email", isAutomated: false, createdById: "me", createdBy: { name: "Dana Ashford" } }] : [],
  }];
  return {
    id: opts.id, status: "active", nextDueDate: dueDate, snoozedUntil: opts.snoozed != null ? iso(opts.snoozed) : null,
    buyerRoundId: null, statusReason: null,
    reminderRule: { name: opts.ruleName, description: "", targetMilestoneCode: opts.code, repeatEveryDays: 3, escalateAfterChases: 3, graceDays: 0, anchorMilestone: { name: "", blocksExchange: false } },
    chaseTasks: task,
    transaction: {
      id: txId, propertyAddress: opts.address, photoStoragePath: null, activeBuyerRoundId: null, assignedUserId: "me", agencyId: "ag-1",
      clientEmailsPaused: false, vendorSolicitorEmailsPaused: false, purchaserSolicitorEmailsPaused: false,
      contacts: [
        { id: `${opts.id}-v`, name: "Margaret Hill", roleType: "vendor", email: "m@x.co", phone: null, portalToken: "t", unsubscribedAt: null, emailBouncedAt: null, chasesPausedUntil: null, buyerRoundId: null },
        { id: `${opts.id}-p`, name: "Tom Reilly", roleType: "purchaser", email: "t@x.co", phone: null, portalToken: "t", unsubscribedAt: null, emailBouncedAt: null, chasesPausedUntil: null, buyerRoundId: null },
      ],
      vendorSolicitorFirm: { id: "f1", name: "Oakfield Law" }, vendorSolicitorContact: { id: "s1", name: "J. Price", email: "jp@oak.co", phone: null, secondaryEmail: null },
      purchaserSolicitorFirm: opts.fallbackKind === "blocker_solicitor" ? null : { id: "f2", name: "Barron & Co" },
      purchaserSolicitorContact: opts.fallbackKind === "blocker_solicitor" ? null : { id: "s2", name: "R. Barron", email: "rb@bc.co", phone: null, secondaryEmail: null },
    },
    handoverDue: false, solicitorHandoverDue: false, solicitorCapped: false,
  } as unknown as AgentReminderLog;
}

const LONG_ADDR = "Apartment 14, The Old Granary Warehouse, 221b Canalside Wharf Road, Castlefield, Manchester, M15 4PX";
const ENQ: EnquiryEscalationReminder = { transactionId: "txH", propertyAddress: "40 Priory Gate, Chester, CH1 2BB", photoStoragePath: null, escalatedAt: iso(-1), openedAt: iso(-6), nudgeCount: 2, solicitorName: "Barron & Co", chaseTaskId: "etask-1", contacts: [], milestoneName: "Initial enquiries" } as unknown as EnquiryEscalationReminder;

function build(kind: Scenario): { logs: AgentReminderLog[]; autopilot: Map<string, AutopilotStatus>; enq: EnquiryEscalationReminder[] } {
  if (kind === "empty" || kind === "loading" || kind === "error") return { logs: [], autopilot: new Map(), enq: [] };
  const logs: AgentReminderLog[] = []; const autopilot = new Map<string, AutopilotStatus>();
  const auto = (l: AgentReminderLog, o: Omit<Extract<AutopilotStatus, { kind: "auto" }>, "kind">) => { logs.push(l); autopilot.set(l.id, { kind: "auto", ...o }); };

  if (kind === "large") {
    for (let i = 0; i < 8; i++) logs.push(mk({ id: `n${i}`, address: `${3 + i} Maple Avenue, Leeds, LS${i} 4AB`, code: i % 2 ? "PM08" : "VM12", ruleName: "Chase: searches returned", due: -(i + 1), priority: i < 2 ? "escalated" : "normal", manualChases: i % 3, chaseCount: i % 3 }));
    for (let i = 0; i < 6; i++) logs.push(mk({ id: `u${i}`, address: `${10 + i} Oak Lane, York, YO${i} 7HH`, code: "PM10", ruleName: "Chase: deposit received", due: 1 + (i % 3) }));
    for (let i = 0; i < 6; i++) auto(mk({ id: `a${i}`, address: `${20 + i} Elm Court, Bristol, BS${i} 1TH`, code: "PM12", ruleName: "Chase: searches ordered", due: 1 + i }), { pipeline: i % 2 ? "solicitor" : "client", nextSend: iso(0.1 + i * 0.3).toISOString() });
    for (let i = 0; i < 3; i++) logs.push(mk({ id: `c${i}`, address: `${30 + i} Hill Road, Bath, BA${i} 3AA`, code: "VM16", ruleName: "Chase: contract approved", due: 8 + i, manualChases: 2, chaseCount: 2 }));
    logs.push(mk({ id: "s0", address: "5 Dover Lane, York, YO1 7HH", code: "PM14", ruleName: "Chase: completion date", due: 3, snoozed: 5 }));
    return { logs, autopilot, enq: ENQ ? [ENQ] : [] };
  }

  // needs your attention (grouped file + a blocked file)
  logs.push(mk({ id: "need1", address: "14 Rosemary Gardens, Harrogate, HG1 2QR", code: "VM12", ruleName: "Chase: searches returned", due: -3, priority: "escalated", manualChases: 3, chaseCount: 3, tx: "txA" }));
  logs.push(mk({ id: "need2", address: "14 Rosemary Gardens, Harrogate, HG1 2QR", code: "PM08", ruleName: "Chase: mortgage offer", due: -1, manualChases: 1, chaseCount: 1, tx: "txA" }));
  logs.push(mk({ id: "need3", address: "6 Broker Way, Leeds, LS1 4AB", code: "VM14", ruleName: "Chase: enquiries answered", due: 0, fallbackKind: "blocker_solicitor" }));

  if (kind === "populated") {
    // coming up (incl a long address + long context via an unknown code so the chase
    // template doesn't supply its own copy.line)
    logs.push(mk({ id: "up1", address: "221 Baker Street, London, NW1 6XE", code: "PM10", ruleName: "Chase: deposit received", due: 2 }));
    logs.push(mk({ id: "up2", address: LONG_ADDR, code: "VM97", ruleName: "Chase: management pack returned", due: 1 }));
    // chased
    logs.push(mk({ id: "ch1", address: "40 Oak Rise, Sheffield, S1 2GH", code: "VM16", ruleName: "Chase: contract approved", due: 8, manualChases: 2, chaseCount: 2 }));
    logs.push(mk({ id: "ch2", address: "12 Mill Lane, Derby, DE1 3QP", code: "PM08", ruleName: "Chase: mortgage offer", due: 10, manualChases: 3, chaseCount: 3 }));
    // snoozed (grouped)
    logs.push(mk({ id: "sz1", address: "5 Dover Lane, York, YO1 7HH", code: "PM14", ruleName: "Chase: completion date", due: 3, snoozed: 5, tx: "txS" }));
    logs.push(mk({ id: "sz2", address: "5 Dover Lane, York, YO1 7HH", code: "VM12", ruleName: "Chase: searches returned", due: 4, snoozed: 7, tx: "txS" }));
  }

  // autopilot (always, so the distinctive treatment is visible; one paused)
  auto(mk({ id: "ap1", address: "3 Elm Court, Bristol, BS8 1TH", code: "PM12", ruleName: "Chase: searches ordered", due: 1 }), { pipeline: "client", nextSend: iso(0.05).toISOString() });
  auto(mk({ id: "ap2", address: "77 Hill Road, Bath, BA2 3AA", code: "VM18", ruleName: "Chase: exchange ready", due: 4 }), { pipeline: "solicitor", nextSend: iso(2).toISOString() });
  if (kind === "populated") auto(mk({ id: "ap3", address: "9 Canal Side, Manchester, M1 5PE", code: "VM16", ruleName: "Chase: contract approved", due: 2 }), { pipeline: "client", nextSend: iso(0.1).toISOString(), pausedUntil: iso(3).toISOString() });

  return { logs, autopilot, enq: [ENQ] };
}

export default function RemindersFgSpecimen() {
  const [dark, setDark] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [scenario, setScenario] = useState<Scenario>("populated");
  useEffect(() => {
    const prev = document.documentElement.getAttribute("data-theme");
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    return () => { if (prev) document.documentElement.setAttribute("data-theme", prev); };
  }, [dark]);

  const { logs, autopilot, enq } = useMemo(() => build(scenario), [scenario]);
  const milestoneInfo = useMemo(() => Object.fromEntries(
    ["VM12", "PM08", "VM14", "PM10", "VM16", "PM12", "VM18", "PM14", "VM97"].map((c) => [c, {
      outstanding: c === "VM97"
        ? "The seller's solicitor needs to return the completed management pack from the managing agent, including the buildings insurance schedule, the last three years of service-charge accounts and the ground-rent statement, before the buyer's solicitor can raise their enquiries and the sale can progress to exchange."
        : "the outstanding step is confirmed",
      responsible: c.startsWith("VM") ? "solicitor" : "client" as "client" | "solicitor", name: undefined,
    }]),
  ), []);

  const overlay = scenario === "loading" ? "loading" : scenario === "error" ? "error" : null;
  const btn = (on: boolean): React.CSSProperties => ({ height: 30, padding: "0 12px", borderRadius: 999, border: "1px solid rgba(128,128,128,0.4)", background: on ? "var(--agent-coral,#ff6b4a)" : "transparent", color: on ? "#fff" : (dark ? "#ecedef" : "#1a1d21"), fontSize: 12.5, fontWeight: 600, cursor: "pointer" });
  const SCN: Scenario[] = ["populated", "mixed", "large", "empty", "loading", "error"];

  return (
    <div className="agent-shell-root fgsh-root" data-appearance="futureglass" style={{ padding: 24, background: dark ? "#111113" : "#eef0f3", minHeight: "100vh" }}>
      <header style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 18, flexWrap: "wrap" }}>
        <h1 style={{ fontSize: 18, fontWeight: 650, margin: 0, color: dark ? "#ecedef" : "#1a1d21" }}>FG Reminders workspace</h1>
        <button type="button" onClick={() => setDark((d) => !d)} style={btn(false)}>{dark ? "Light" : "Dark"}</button>
        <button type="button" onClick={() => setAdmin((a) => !a)} style={btn(admin)}>Admin</button>
        <span style={{ width: 1, height: 20, background: "rgba(128,128,128,0.3)", margin: "0 4px" }} />
        {SCN.map((s) => <button key={s} type="button" onClick={() => setScenario(s)} style={btn(scenario === s)}>{s}</button>)}
      </header>
      <RemindersWorkspace demo logs={logs} autopilot={autopilot} milestoneInfo={milestoneInfo} enquiryEscalations={scenario === "mixed" || scenario === "populated" || scenario === "large" ? enq : []} hideChase={admin} currentUserId="me" previewOverlay={overlay} />
    </div>
  );
}
