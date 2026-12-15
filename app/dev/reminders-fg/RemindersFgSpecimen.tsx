"use client";

// Shared Align and standalone specimen for the live RemindersWorkspace. Synthetic
// fixtures run through demo mode and never dispatch operational server actions.

import { useEffect, useMemo, useState } from "react";
import { RemindersWorkspace } from "@/components/reminders/fg/RemindersWorkspace";
import { ShellFeedbackProvider, ShellFeedbackIsland, useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { FutureGlassTopBar } from "@/components/layout/futureglass/FutureGlassTopBar";
import type { getAgentReminderLogs } from "@/lib/services/reminders";
import type { AutopilotStatus } from "@/lib/services/reminder-autopilot";
import type { EnquiryEscalationReminder } from "@/lib/services/enquiry-escalations";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/shell-futureglass.css";

type AgentReminderLog = Awaited<ReturnType<typeof getAgentReminderLogs>>[number];
type Scenario = "populated" | "mixed" | "large" | "empty" | "loading" | "error" | "unavailable";

const DAY = 86400000;
const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY);

function mk(opts: {
  id: string; address: string; code: string; ruleName: string; due: number; priority?: "normal" | "escalated";
  manualChases?: number; chaseCount?: number; fallbackKind?: string | null; snoozed?: number | null; tx?: string;
  // Realistic "genuinely blocked" fixtures: a missing solicitor / client email is modelled
  // by ACTUALLY omitting the record, so the real autopilot category (set via manual())
  // drives the affordance — never a fabricated fallbackKind value.
  noSolicitor?: "vendor" | "purchaser"; noClientEmail?: "vendor" | "purchaser";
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
        { id: `${opts.id}-v`, name: "Margaret Hill", roleType: "vendor", email: opts.noClientEmail === "vendor" ? null : "m@x.co", phone: null, portalToken: "t", unsubscribedAt: null, emailBouncedAt: null, chasesPausedUntil: null, buyerRoundId: null },
        { id: `${opts.id}-p`, name: "Tom Reilly", roleType: "purchaser", email: opts.noClientEmail === "purchaser" ? null : "t@x.co", phone: null, portalToken: "t", unsubscribedAt: null, emailBouncedAt: null, chasesPausedUntil: null, buyerRoundId: null },
      ],
      vendorSolicitorFirm: opts.noSolicitor === "vendor" ? null : { id: "f1", name: "Oakfield Law" },
      vendorSolicitorContact: opts.noSolicitor === "vendor" ? null : { id: "s1", name: "J. Price", email: "jp@oak.co", phone: null, secondaryEmail: null },
      purchaserSolicitorFirm: opts.noSolicitor === "purchaser" ? null : { id: "f2", name: "Barron & Co" },
      purchaserSolicitorContact: opts.noSolicitor === "purchaser" ? null : { id: "s2", name: "R. Barron", email: "rb@bc.co", phone: null, secondaryEmail: null },
    },
    handoverDue: false, solicitorHandoverDue: false, solicitorCapped: false,
  } as unknown as AgentReminderLog;
}

const LONG_ADDR = "Apartment 14, The Old Granary Warehouse, 221b Canalside Wharf Road, Castlefield, Manchester, M15 4PX";
const ENQ: EnquiryEscalationReminder = { transactionId: "txH", propertyAddress: "40 Priory Gate, Chester, CH1 2BB", photoStoragePath: null, escalatedAt: iso(-1), openedAt: iso(-6), nudgeCount: 2, solicitorName: "Barron & Co", chaseTaskId: "etask-1", contacts: [], milestoneName: "Initial enquiries" } as unknown as EnquiryEscalationReminder;

export function buildRemindersFixture(kind: Scenario): { logs: AgentReminderLog[]; autopilot: Map<string, AutopilotStatus>; enq: EnquiryEscalationReminder[] } {
  if (kind === "empty" || kind === "loading" || kind === "error") return { logs: [], autopilot: new Map(), enq: [] };
  const logs: AgentReminderLog[] = []; const autopilot = new Map<string, AutopilotStatus>();
  const auto = (l: AgentReminderLog, o: Omit<Extract<AutopilotStatus, { kind: "auto" }>, "kind">) => { logs.push(l); autopilot.set(l.id, { kind: "auto", ...o }); };
  // A manual reminder with its AUTHORITATIVE autopilot status (reason + category) — the
  // same shape resolveAutopilot produces in production. This is what drives the add
  // affordances (#1) and the "why this is manual" reasons (#2), so the specimen exercises
  // the real category path instead of a fabricated fallbackKind.
  const manual = (l: AgentReminderLog, o: Omit<Extract<AutopilotStatus, { kind: "manual" }>, "kind">) => { logs.push(l); autopilot.set(l.id, { kind: "manual", ...o }); };

  if (kind === "large") {
    // 12 property groups (> the 8-file PRIMARY_CAP) so the "+N more" disclosure triggers in
    // Needs your attention; worst-first keeps the escalated/overdue ones inside the cap.
    for (let i = 0; i < 12; i++) manual(mk({ id: `n${i}`, address: `${3 + i} Maple Avenue, Leeds, LS${i} 4AB`, code: i % 2 ? "PM08" : "VM12", ruleName: "Chase: searches returned", due: -(i + 1), priority: i < 2 ? "escalated" : "normal", manualChases: i % 3, chaseCount: i % 3 }), { reason: null, category: "info" });
    for (let i = 0; i < 6; i++) logs.push(mk({ id: `u${i}`, address: `${10 + i} Oak Lane, York, YO${i} 7HH`, code: "PM10", ruleName: "Chase: deposit received", due: 1 + (i % 3) }));
    for (let i = 0; i < 6; i++) auto(mk({ id: `a${i}`, address: `${20 + i} Elm Court, Bristol, BS${i} 1TH`, code: "PM12", ruleName: "Chase: searches ordered", due: 1 + i }), { pipeline: i % 2 ? "solicitor" : "client", nextSend: iso(0.1 + i * 0.3).toISOString() });
    for (let i = 0; i < 6; i++) logs.push(mk({ id: `c${i}`, address: `${30 + i} Hill Road, Bath, BA${i} 3AA`, code: "VM16", ruleName: "Chase: contract approved", due: 8 + i, manualChases: 2, chaseCount: 2 }));
    for (let i = 0; i < 6; i++) logs.push(mk({ id: `s${i}`, address: `${5 + i} Dover Lane, York, YO1 7HH`, code: "PM14", ruleName: "Chase: completion date", due: 3, snoozed: 5 + i }));
    return { logs, autopilot, enq: ENQ ? [ENQ] : [] };
  }

  // needs your attention (grouped file + a blocked file)
  manual(mk({ id: "need1", address: "14 Rosemary Gardens, Harrogate, HG1 2QR", code: "VM12", ruleName: "Chase: searches returned", due: -3, priority: "escalated", manualChases: 3, chaseCount: 3, tx: "txA" }), { reason: "You've chased and escalated it", category: "info" });
  manual(mk({ id: "need2", address: "14 Rosemary Gardens, Harrogate, HG1 2QR", code: "PM08", ruleName: "Chase: mortgage offer", due: -1, manualChases: 1, chaseCount: 1, tx: "txA" }), { reason: null, category: "info" });
  if (kind === "mixed") {
    autopilot.set(logs[0].id, { kind: "manual", category: "solicitor_autochase_off", reason: "Solicitor auto-chase is off for this file" });
    autopilot.set(logs[1].id, { kind: "manual", category: "autochase_off", reason: "Client auto-chase is paused for this file" });
  }
  // Genuinely blocked files — the record is ACTUALLY missing, and the authoritative
  // category drives the affordance (#1) + its modal. No fabricated fallbackKind.
  manual(mk({ id: "need3", address: "6 Broker Way, Leeds, LS1 4AB", code: "VM14", ruleName: "Chase: enquiries answered", due: 0, noSolicitor: "vendor" }), { reason: "No solicitor on file yet", category: "blocker_solicitor" });
  manual(mk({ id: "need4", address: "88 Kingsway, Hull, HU1 3DZ", code: "PM08", ruleName: "Chase: mortgage offer", due: -1, noClientEmail: "purchaser" }), { reason: "No email on file for the client", category: "blocker_client_email" });
  // Manual "why" reasons (#2): a per-row info reason, a solicitor hand-over, and a
  // file-level auto-chase-off fact (rendered once per file in the footer).
  manual(mk({ id: "need5", address: "2 Vicarage Close, Ripon, HG4 1LT", code: "PM10", ruleName: "Chase: deposit received", due: -2 }), { reason: "Client opted out of emails", category: "info" });
  manual(mk({ id: "need6", address: "19 Fountains View, Ripon, HG4 2AB", code: "VM18", ruleName: "Chase: exchange ready", due: -1 }), { reason: "No reply from the solicitor, chase them directly", category: "solicitor_handover" });
  manual(mk({ id: "need7", address: "7 Abbey Mill, Ripon, HG4 3CD", code: "PM12", ruleName: "Chase: searches ordered", due: 0 }), { reason: "Client auto-chase is off", category: "autochase_off" });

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

export function RemindersFgSpecimen(props: { embedded?: boolean; theme?: "light" | "dark" } = {}) {
  return <ShellFeedbackProvider><RemindersFixture {...props} /></ShellFeedbackProvider>;
}

function RemindersFixture({ embedded = false, theme }: { embedded?: boolean; theme?: "light" | "dark" }) {
  const feedback = useShellFeedback();
  const [pending, setPending] = useState<ReturnType<typeof feedback.publish> | null>(null);
  const [localDark, setDark] = useState(false);
  const dark = embedded ? theme === "dark" : localDark;
  const [mobile, setMobile] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [scenario, setScenario] = useState<Scenario>("populated");
  useEffect(() => {
    if (embedded) return;
    const prev = document.documentElement.getAttribute("data-theme");
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    return () => { if (prev) document.documentElement.setAttribute("data-theme", prev); else document.documentElement.removeAttribute("data-theme"); };
  }, [dark, embedded]);

  const { logs, autopilot, enq } = useMemo(() => buildRemindersFixture(scenario), [scenario]);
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
  const SCN: Scenario[] = ["populated", "mixed", "large", "empty", "loading", "error", "unavailable"];

  return (
    <div className="agent-shell-root fgsh-root" data-appearance="futureglass" style={{ padding: 24, background: dark ? "#111113" : "#eef0f3", minHeight: embedded ? 0 : "100vh", maxWidth: mobile ? 390 : undefined }}>
      <div style={{ position: "relative", marginBottom: 32 }}>
        <FutureGlassTopBar crumbs={[{ label: "Reminders" }]} centerSlot={<ShellFeedbackIsland />} />
      </div>
      <header style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 18, flexWrap: "wrap" }}>
        <h1 style={{ fontSize: 18, fontWeight: 650, margin: 0, color: dark ? "#ecedef" : "#1a1d21" }}>FG Reminders workspace</h1>
        {embedded ? <button type="button" onClick={() => setMobile(!mobile)} aria-pressed={mobile} style={btn(mobile)}>Mobile width</button> : <button type="button" onClick={() => setDark((d) => !d)} style={btn(false)}>{dark ? "Light" : "Dark"}</button>}
        <button type="button" onClick={() => setAdmin((a) => !a)} style={btn(admin)}>Admin</button>
        <span style={{ width: 1, height: 20, background: "rgba(128,128,128,0.3)", margin: "0 4px" }} />
        <button type="button" style={btn(false)} onClick={() => setPending(feedback.publish({ title: "Snoozing reminder", detail: "14 Rosemary Gardens" }))} disabled={!!pending}>Pending</button>
        <button type="button" style={btn(false)} onClick={() => { pending?.succeed("Reminder snoozed"); setPending(null); }} disabled={!pending}>Resolve</button>
        <button type="button" style={btn(false)} onClick={() => feedback.publish({ kind: "info", title: "Automation paused" })}>Info</button>
        <button type="button" style={btn(false)} onClick={() => feedback.error("Couldn't snooze the reminder", "Try the action again from the property group.")}>Error</button>
        <button type="button" style={btn(false)} onClick={() => {
          feedback.notify("Reminder woken");
          feedback.error("Couldn't confirm the step", "Finish the earlier steps first.");
          feedback.notify("Chase recorded");
        }}>Overlapping actions</button>
        {SCN.map((s) => <button key={s} type="button" onClick={() => setScenario(s)} style={btn(scenario === s)}>{s}</button>)}
      </header>
      <RemindersWorkspace key={scenario} demo photoByTx={new Map([["txA", "/dev/workspace-lab/house-a.jpg"]])} logs={logs} autopilot={autopilot} milestoneInfo={milestoneInfo} enquiryEscalations={scenario === "mixed" || scenario === "populated" || scenario === "large" ? enq : []} hideChase={admin} currentUserId="me" previewOverlay={overlay} remindersUnavailable={scenario === "unavailable"} />
    </div>
  );
}

export { buildRemindersFixture as buildReminderFixture };
