"use client";

// RemindersWorkspace — the Future Glass redesign of /agent/work-queue. A dedicated
// operational workspace for working through outstanding chases. Rendered ONLY in
// Future Glass appearance (gated in app/agent/work-queue/page.tsx); Current mode
// keeps AgentRemindersList unchanged.
//
// PRESENTATION ONLY. It consumes the SAME props the Current list does, reuses the
// SAME server actions (tasks/enquiries/transactions) and the SAME canonical
// sub-components (SnoozeMenu, ChaseSplitButton, ChaseDrawer, AutoChaseCountdown,
// AutoChasePreviewModal, AddFirmModal, AddClientEmailModal, ConfirmMilestoneDateModal),
// and the SAME classification/grouping/autopilot logic. Only the composition,
// surfaces, hierarchy and motion are reconsidered.

import { useState, useTransition, useEffect, useMemo, type ReactNode } from "react";
import { CaretRight, CheckCircle, MagnifyingGlass, Warning, Clock, Robot, PaperPlaneTilt } from "@phosphor-icons/react";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { type SnoozeChoice } from "@/components/reminders/SnoozeMenu";
import { ConfirmMilestoneDateModal, milestoneNeedsDatePrompt } from "@/components/milestones/ConfirmMilestoneDateModal";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { completeTaskAction, snoozeTaskAction, snoozeManyAction, wakeupReminderAction, runReminderEngineAction, advanceChaseTaskAction, advanceManyChaseTasksAction } from "@/app/actions/tasks";
import { refreshNavBadges } from "@/lib/agent/nav-badges-client";
import { classifyReminder } from "@/lib/reminders/classify";
import { pickLiveChase } from "@/lib/reminders/pick-live-chase";
import { toUKDateStr } from "@/lib/utils";
import type { AutopilotStatus } from "@/lib/services/reminder-autopilot";
import type { getAgentReminderLogs } from "@/lib/services/reminders";
import type { EnquiryEscalationReminder } from "@/lib/services/enquiry-escalations";
import { FileCard, EnquiryCard, SnoozedView } from "./RemindersCards";
import "./reminders-fg.css";

type AgentReminderLog = Awaited<ReturnType<typeof getAgentReminderLogs>>[number];
type MilestoneInfo = Record<string, { outstanding: string; responsible: "client" | "solicitor" | null; name?: string }>;
type AutopilotMap = Map<string, AutopilotStatus>;
type UrgencyGroup = "escalated" | "overdue" | "due_today" | "upcoming";
const PATH = "/agent/work-queue";

// ── pure helpers (identical logic to the Current list) ───────────────────────────
function isSunday(d: Date) { return d.getDay() === 0; }
function addBusinessDays(from: Date, days: number): Date {
  const r = new Date(from); let added = 0;
  while (added < days) { r.setDate(r.getDate() + 1); if (!isSunday(r)) added++; }
  return r;
}
function classifyActive(log: AgentReminderLog, now: Date, cutoff: string): UrgencyGroup | null {
  const b = classifyReminder(log, now);
  if (b === "escalated") return "escalated";
  if (b === "overdue") return "overdue";
  if (b === "due_today") return "due_today";
  if (b === "upcoming") return toUKDateStr(log.nextDueDate) <= cutoff ? "upcoming" : null;
  return null;
}
function reminderDisplayName(log: AgentReminderLog, mi?: MilestoneInfo): string {
  const code = log.reminderRule.targetMilestoneCode;
  return (code ? mi?.[code]?.name : undefined) ?? log.reminderRule.name.replace(/^Chase:\s*/i, "");
}
function splitAddress(address: string): { line: string; location: string } {
  const parts = address.split(",").map((p) => p.trim());
  if (parts.length <= 1) return { line: address, location: "" };
  return { line: parts.slice(0, -2).join(", ") || parts[0], location: parts.slice(-2).join(", ") };
}
function relativeDays(when: Date | string): string {
  const d = Math.floor((Date.now() - new Date(when).getTime()) / 86400000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
}
function lastChaseActor(comm: { isAutomated?: boolean; createdById?: string | null; createdBy?: { name: string | null } | null } | undefined, me?: string | null): string | null {
  if (!comm) return null;
  if (comm.isAutomated) return "Autopilot";
  if (comm.createdById && me && comm.createdById === me) return "you";
  return comm.createdBy?.name ?? null;
}
function groupByFile(logs: AgentReminderLog[]) {
  const map = new Map<string, { txId: string; address: string; logs: AgentReminderLog[] }>();
  for (const log of logs) {
    const txId = log.transaction.id;
    if (!map.has(txId)) map.set(txId, { txId, address: log.transaction.propertyAddress, logs: [] });
    map.get(txId)!.logs.push(log);
  }
  return Array.from(map.values());
}
const rankOf: Record<UrgencyGroup, number> = { escalated: 0, overdue: 1, due_today: 2, upcoming: 3 };

const SIDE_TOKENS: React.CSSProperties = {
  ["--surface-muted" as string]: "var(--fgsh-active-bg, rgba(17,20,24,0.06))",
  ["--border" as string]: "var(--fgsh-border, rgba(17,20,24,0.08))",
  ["--text-muted" as string]: "var(--fgsh-text-2, #5b6168)",
  ["--foreground" as string]: "var(--fgsh-text, #1a1d21)",
  ["--radius-control" as string]: "10px",
  ["--control-height-sm" as string]: "32px",
  ["--text-sm" as string]: "13px",
  ["--sc-selection-bg" as string]: "var(--agent-coral-deep, #e04e2a)",
  ["--sc-selection-fg" as string]: "var(--agent-text-on-coral, #fff)",
  ["--sc-selection-border" as string]: "transparent",
  ["--shadow-resting" as string]: "0 2px 6px rgba(255,107,74,0.28)",
};

type SectionDef = { key: UrgencyGroup | "chased" | "autopilot"; title: string; sub: string; tone: "danger" | "warning" | "neutral" | "muted"; icon: ReactNode; you: boolean };
const SECTIONS: SectionDef[] = [
  { key: "overdue", title: "Needs your attention", sub: "Due today or overdue", tone: "danger", icon: <Warning size={15} weight="fill" />, you: true },
  { key: "upcoming", title: "Coming up", sub: "Yours over the next few working days", tone: "warning", icon: <Clock size={15} />, you: true },
  { key: "chased", title: "Chased", sub: "Chased by you, waiting on a reply", tone: "neutral", icon: <PaperPlaneTilt size={15} />, you: true },
  { key: "autopilot", title: "On autopilot", sub: "The system has these", tone: "muted", icon: <Robot size={15} weight="fill" />, you: false },
];

export function RemindersWorkspace({
  logs, photoByTx, milestoneInfo, autopilot, hideChase, currentUserId, enquiryEscalations = [], demo = false,
}: {
  logs: AgentReminderLog[];
  photoByTx?: Map<string, string | null>;
  milestoneInfo?: MilestoneInfo;
  autopilot?: AutopilotMap;
  hideChase?: boolean;
  currentUserId?: string | null;
  enquiryEscalations?: EnquiryEscalationReminder[];
  /** dev specimen only — skips the mount freshness backstop (a server action) so
   *  the fixtures page renders without a session. The real page never sets it. */
  demo?: boolean;
}) {
  const [, startTransition] = useTransition();
  const [loading, setLoading] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [side, setSide] = useState<"all" | "seller" | "buyer">("all");
  const [view, setView] = useState<"active" | "snoozed">("active");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({ overdue: false, upcoming: false, chased: true, autopilot: true });
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const [exitingIds, setExitingIds] = useState<Set<string>>(new Set());
  const [optimisticSnoozeAdd, setOptimisticSnoozeAdd] = useState(0);
  const [datePrompt, setDatePrompt] = useState<{ taskId: string; code: string | null } | null>(null);
  const [doneQueue, setDoneQueue] = useState<{ taskId: string; code: string | null }[]>([]);
  const { toast } = useAgentToast();

  // taskId -> logId (for optimistic hide)
  const taskToLog = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of logs) { const t = pickLiveChase(l.chaseTasks); if (t) m.set(t.id, l.id); }
    return m;
  }, [logs]);

  useEffect(() => { if (demo) return; startTransition(() => { runReminderEngineAction(PATH).catch(() => {}); }); }, [demo]);
  useEffect(() => { setHiddenIds(new Set()); setExitingIds(new Set()); setOptimisticSnoozeAdd(0); }, [logs]);

  const now = useMemo(() => new Date(), [logs]);
  const cutoff = useMemo(() => toUKDateStr(addBusinessDays(now, 3)), [now]);

  const visibleLogs = logs.filter((l) => !hiddenIds.has(l.id));
  const snoozedLogs = visibleLogs.filter((l) => l.snoozedUntil && new Date(l.snoozedUntil) > now);
  const nonSnoozed = visibleLogs.filter((l) => !(l.snoozedUntil && new Date(l.snoozedUntil) > now));

  const q = search.trim().toLowerCase();
  const matches = (l: AgentReminderLog) => {
    if (q && !(l.transaction.propertyAddress.toLowerCase().includes(q) || l.reminderRule.name.toLowerCase().includes(q))) return false;
    const code = l.reminderRule.targetMilestoneCode;
    if (side === "seller" && !code?.startsWith("VM")) return false;
    if (side === "buyer" && !code?.startsWith("PM")) return false;
    return true;
  };
  const activeFiltered = nonSnoozed.filter(matches);
  const snoozedFiltered = snoozedLogs.filter(matches);
  const snoozedCount = snoozedLogs.length + optimisticSnoozeAdd;

  // ── action handlers (same server actions + optimistic pattern as Current) ──────
  const act = (id: string, fn: () => Promise<unknown>) => {
    setLoading(id);
    startTransition(async () => {
      try { await fn(); await refreshNavBadges(); } finally { setLoading(null); }
    });
  };
  const hideByTask = (taskId: string) => { const lid = taskToLog.get(taskId); if (lid) setHiddenIds((s) => new Set(s).add(lid)); };
  const easeOut = (ids: string[], after: () => void) => {
    setExitingIds((s) => { const n = new Set(s); ids.forEach((i) => n.add(i)); return n; });
    setTimeout(after, 150);
  };
  const runComplete = (taskId: string, eventDate?: string) => {
    const lid = taskToLog.get(taskId);
    easeOut(lid ? [lid] : [], () => {
      if (lid) setHiddenIds((s) => new Set(s).add(lid));
      act(taskId, async () => {
        const r = await completeTaskAction(taskId, PATH, eventDate);
        if (r && "blocked" in r && r.blocked) {
          if (lid) setHiddenIds((s) => { const n = new Set(s); n.delete(lid); return n; });
          toast.error("Can't mark done yet", { description: `Finish ${r.missing.map((m) => m.name).join(", ")} first.` });
        }
      });
    });
  };
  const handleComplete = (taskId: string, code: string | null) => {
    if (code && milestoneNeedsDatePrompt(code)) setDatePrompt({ taskId, code });
    else runComplete(taskId);
  };
  const handleChased = (taskId: string) => { const lid = taskToLog.get(taskId); easeOut(lid ? [lid] : [], () => { if (lid) setHiddenIds((s) => new Set(s).add(lid)); act(taskId, () => advanceChaseTaskAction(taskId, PATH)); }); };
  const handleChasedAll = (taskIds: string[], logIds: string[]) => { easeOut(logIds, () => { setHiddenIds((s) => { const n = new Set(s); logIds.forEach((i) => n.add(i)); return n; }); act(taskIds[0] ?? "all", () => advanceManyChaseTasksAction(taskIds, PATH)); }); };
  const handleSnooze = (taskId: string, choice: SnoozeChoice) => { const lid = taskToLog.get(taskId); easeOut(lid ? [lid] : [], () => { if (lid) { setHiddenIds((s) => new Set(s).add(lid)); setOptimisticSnoozeAdd((n) => n + 1); } act(taskId, () => snoozeTaskAction(taskId, choice, PATH)); }); };
  const handleSnoozeAll = (logIds: string[], taskIds: string[], choice: SnoozeChoice) => { easeOut(logIds, () => { setHiddenIds((s) => { const n = new Set(s); logIds.forEach((i) => n.add(i)); return n; }); setOptimisticSnoozeAdd((n) => n + logIds.length); act(taskIds[0] ?? "all", () => snoozeManyAction(taskIds, choice, PATH)); }); };
  const handleCompleteAll = (tasks: { taskId: string; code: string | null }[]) => {
    const needDate = tasks.filter((t) => t.code && milestoneNeedsDatePrompt(t.code));
    const now2 = tasks.filter((t) => !(t.code && milestoneNeedsDatePrompt(t.code)));
    now2.forEach((t) => runComplete(t.taskId));
    if (needDate.length) { setDatePrompt(needDate[0]); setDoneQueue(needDate.slice(1)); }
  };
  const handleWakeup = (logId: string) => { easeOut([logId], () => { setHiddenIds((s) => new Set(s).add(logId)); act(logId, () => wakeupReminderAction(logId, PATH)); }); };

  // ── active-view grouping ───────────────────────────────────────────────────────
  const manual = activeFiltered.filter((l) => autopilot?.get(l.id)?.kind !== "auto");
  const auto = activeFiltered.filter((l) => autopilot?.get(l.id)?.kind === "auto");
  const isDueNow = (l: AgentReminderLog) => { const c = classifyActive(l, now, cutoff); return c === "escalated" || c === "overdue" || c === "due_today"; };
  const humanChased = (l: AgentReminderLog) => (pickLiveChase(l.chaseTasks)?.manualChaseCount ?? 0) > 0;
  const worstFirst = (arr: AgentReminderLog[]) => [...arr].sort((a, b) => {
    const ra = rankOf[classifyActive(a, now, cutoff) ?? "upcoming"]; const rb = rankOf[classifyActive(b, now, cutoff) ?? "upcoming"];
    return ra !== rb ? ra - rb : +new Date(a.nextDueDate) - +new Date(b.nextDueDate);
  });
  const groups: Record<string, AgentReminderLog[]> = {
    overdue: worstFirst(manual.filter(isDueNow)),
    upcoming: manual.filter((l) => classifyActive(l, now, cutoff) === "upcoming"),
    chased: manual.filter((l) => humanChased(l) && classifyActive(l, now, cutoff) === null).sort((a, b) => +new Date(a.nextDueDate) - +new Date(b.nextDueDate)),
    autopilot: worstFirst(auto),
  };
  const anyActive = activeFiltered.length > 0 || enquiryEscalations.length > 0;
  const toggle = (k: string) => setCollapsed((c) => ({ ...c, [k]: !c[k] }));

  const youSections = SECTIONS.filter((s) => s.you);
  const autoSection = SECTIONS.find((s) => s.key === "autopilot")!;

  return (
    <div className="rfg">
      {/* Toolbar: search + side filter + snoozed */}
      <div className="rfg-toolbar">
        <label className="rfg-search">
          <MagnifyingGlass size={15} weight="bold" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search address or reminder" aria-label="Search reminders" />
        </label>
        <div className="rfg-toolbar-r">
          <div className="arc-scope" style={SIDE_TOKENS}>
            <SegmentedControl value={side} onValueChange={(v) => setSide(v as typeof side)} options={[{ value: "all", label: "All" }, { value: "seller", label: "Seller" }, { value: "buyer", label: "Buyer" }]} />
          </div>
          <button type="button" className={`rfg-snoozed-toggle${view === "snoozed" ? " is-active" : ""}`} onClick={() => setView((v) => (v === "active" ? "snoozed" : "active"))}>
            {view === "active" ? <>Snoozed{snoozedCount ? <b> {snoozedCount}</b> : ""}</> : <>← Active</>}
          </button>
        </div>
      </div>

      {view === "snoozed" ? (
        <SnoozedView groups={groupByFile(snoozedFiltered)} photoByTx={photoByTx} milestoneInfo={milestoneInfo} loading={loading} exitingIds={exitingIds} onWake={handleWakeup} onSnooze={handleSnooze} onBack={() => setView("active")} filtered={!!q || side !== "all"} />
      ) : !anyActive ? (
        <div className="rfg-empty"><EmptyState icon={<CheckCircle size={22} weight="fill" />} title={q || side !== "all" ? "No matches" : "You're all caught up"} description={q || side !== "all" ? "No active reminders match this view." : "Nothing needs chasing right now. Snoozed chases wait under Snoozed."} /></div>
      ) : (
        <div className="rfg-columns">
          <div className="rfg-col rfg-col-you">
            {youSections.map((s) => {
              const sectionLogs = groups[s.key] ?? [];
              const enq = s.key === "overdue" ? enquiryEscalations : [];
              const count = sectionLogs.length + enq.length;
              if (count === 0) return null;
              const open = !collapsed[s.key];
              return (
                <Section key={s.key} def={s} count={count} open={open} onToggle={() => toggle(s.key)}>
                  {groupByFile(sectionLogs).map((g) => (
                    <FileCard key={`${s.key}-${g.txId}`} group={g} groupKey={s.key} photoUrl={photoByTx?.get(g.txId) ?? null} milestoneInfo={milestoneInfo} autopilot={autopilot}
                      hideChase={hideChase} currentUserId={currentUserId} loading={loading} exitingIds={exitingIds}
                      onComplete={handleComplete} onChased={handleChased} onSnooze={handleSnooze}
                      onChasedAll={handleChasedAll} onSnoozeAll={handleSnoozeAll} onCompleteAll={handleCompleteAll} />
                  ))}
                  {enq.map((e) => <EnquiryCard key={e.transactionId} reminder={e} photoUrl={photoByTx?.get(e.transactionId) ?? null} />)}
                </Section>
              );
            })}
          </div>
          {(groups.autopilot ?? []).length > 0 && (
            <div className="rfg-col rfg-col-auto">
              <Section def={autoSection} count={groups.autopilot.length} open={!collapsed.autopilot} onToggle={() => toggle("autopilot")}>
                {groupByFile(groups.autopilot).map((g) => (
                  <FileCard key={`auto-${g.txId}`} group={g} groupKey="autopilot" photoUrl={photoByTx?.get(g.txId) ?? null} milestoneInfo={milestoneInfo} autopilot={autopilot}
                    hideChase={hideChase} currentUserId={currentUserId} loading={loading} exitingIds={exitingIds}
                    onComplete={handleComplete} onChased={handleChased} onSnooze={handleSnooze}
                    onChasedAll={handleChasedAll} onSnoozeAll={handleSnoozeAll} onCompleteAll={handleCompleteAll} />
                ))}
              </Section>
            </div>
          )}
        </div>
      )}

      {datePrompt && (
        <ConfirmMilestoneDateModal open milestoneCode={datePrompt.code} onClose={() => { setDatePrompt(null); setDoneQueue([]); }}
          onConfirm={(eventDate) => { const t = datePrompt; setDatePrompt(null); runComplete(t.taskId, eventDate); if (doneQueue.length) { setDatePrompt(doneQueue[0]); setDoneQueue((qq) => qq.slice(1)); } }} />
      )}
    </div>
  );
}

// ── Section (collapsible) ────────────────────────────────────────────────────────
function Section({ def, count, open, onToggle, children }: { def: SectionDef; count: number; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="rfg-section" data-tone={def.tone} id={`section-${def.key}`} style={{ scrollMarginTop: 80 }}>
      <button type="button" className="rfg-sechdr" aria-expanded={open} onClick={onToggle}>
        <span className={`rfg-caret${open ? " is-open" : ""}`}><CaretRight size={13} weight="bold" /></span>
        <span className="rfg-sec-ico">{def.icon}</span>
        <span className="rfg-sec-title">{def.title}</span>
        <span className="rfg-sec-sub">{def.sub}</span>
        <span className="rfg-sec-count" data-tone={def.tone}>{count}</span>
      </button>
      <div className="rfg-secbody" data-open={open} aria-hidden={!open}>
        <div className="rfg-secbody-inner">{open ? children : null}</div>
      </div>
    </section>
  );
}

export default RemindersWorkspace;
