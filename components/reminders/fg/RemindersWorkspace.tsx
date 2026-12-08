"use client";

// RemindersWorkspace — the Future Glass redesign of /agent/work-queue. A dedicated
// operational workspace for working through outstanding chases, composed on the SAME
// canonical system as the redesigned Hub: the .fg-surface material, the .hw-row
// operational anatomy, the genuine travelling-glass control (GlassTabs), the section
// bloom (SectionReveal) and the semantic urgency tokens. Rendered ONLY in Future Glass
// appearance (gated in app/agent/work-queue/page.tsx); Current mode keeps
// AgentRemindersList unchanged.
//
// PRESENTATION ONLY. It consumes the SAME props the Current list does, reuses the SAME
// server actions (tasks/enquiries/transactions), the SAME canonical sub-components and
// the SAME classification / grouping / autopilot logic. Only the composition, surfaces,
// hierarchy and motion are reconsidered.
//
// Composition is content-aware. Your manual work (Needs your attention · Coming up)
// leads in the primary column; what's handled or waiting (On autopilot · Chased) sits in
// a secondary column that only exists when it has content — so an empty autopilot never
// strands half the screen. The toolbar is a composed command bar, not a full-bleed
// search: a bounded search, the travelling-glass side filter, and a quiet Snoozed switch.

import { useState, useTransition, useEffect, useMemo, type ReactNode } from "react";
import { MagnifyingGlass, Warning, Clock, Robot, PaperPlaneTilt, CheckCircle } from "@phosphor-icons/react";
import { GlassTabs, GlassStyles } from "@/app/dev/futureglass/liquid-glass";
import { Client } from "@/app/dev/components/align/surfaces/shared";
import { PositiveEmpty } from "@/app/dev/components/align/hub/states";
import { SectionReveal } from "@/components/hub/SectionReveal";
import { type SnoozeChoice } from "@/components/reminders/SnoozeMenu";
import { ConfirmMilestoneDateModal, milestoneNeedsDatePrompt } from "@/components/milestones/ConfirmMilestoneDateModal";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { completeTaskAction, snoozeTaskAction, snoozeManyAction, wakeupReminderAction, runReminderEngineAction, advanceChaseTaskAction, advanceManyChaseTasksAction } from "@/app/actions/tasks";
import { refreshNavBadges } from "@/lib/agent/nav-badges-client";
import { classifyReminder } from "@/lib/reminders/classify";
import { pickLiveChase } from "@/lib/reminders/pick-live-chase";
import { toUKDateStr } from "@/lib/utils";
import type { AutopilotStatus } from "@/lib/services/reminder-autopilot";
import type { getAgentReminderLogs } from "@/lib/services/reminders";
import type { EnquiryEscalationReminder } from "@/lib/services/enquiry-escalations";
import { SectionCard, FileCard, EnquiryCard, SnoozedView } from "./RemindersCards";
import "./reminders-fg.css";

type AgentReminderLog = Awaited<ReturnType<typeof getAgentReminderLogs>>[number];
type MilestoneInfo = Record<string, { outstanding: string; responsible: "client" | "solicitor" | null; name?: string }>;
type AutopilotMap = Map<string, AutopilotStatus>;
type UrgencyGroup = "escalated" | "overdue" | "due_today" | "upcoming";
type GroupKey = "overdue" | "upcoming" | "chased" | "autopilot";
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

type SectionDef = { key: GroupKey; title: string; sub: string; tone: "danger" | "warning" | "neutral" | "muted"; icon: ReactNode };
const SECTIONS: Record<GroupKey, SectionDef> = {
  overdue: { key: "overdue", title: "Needs your attention", sub: "Due today or overdue", tone: "danger", icon: <Warning size={15} weight="fill" /> },
  upcoming: { key: "upcoming", title: "Coming up", sub: "Yours over the next few working days", tone: "warning", icon: <Clock size={15} /> },
  autopilot: { key: "autopilot", title: "On autopilot", sub: "We're chasing these for you", tone: "muted", icon: <Robot size={15} weight="fill" /> },
  chased: { key: "chased", title: "Chased", sub: "Chased by you, waiting on a reply", tone: "neutral", icon: <PaperPlaneTilt size={15} /> },
};

export function RemindersWorkspace({
  logs, milestoneInfo, autopilot, hideChase, currentUserId, enquiryEscalations = [], demo = false,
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

  // ── active-view grouping (same logic as Current) ───────────────────────────────
  const manual = activeFiltered.filter((l) => autopilot?.get(l.id)?.kind !== "auto");
  const auto = activeFiltered.filter((l) => autopilot?.get(l.id)?.kind === "auto");
  const isDueNow = (l: AgentReminderLog) => { const c = classifyActive(l, now, cutoff); return c === "escalated" || c === "overdue" || c === "due_today"; };
  const humanChased = (l: AgentReminderLog) => (pickLiveChase(l.chaseTasks)?.manualChaseCount ?? 0) > 0;
  const worstFirst = (arr: AgentReminderLog[]) => [...arr].sort((a, b) => {
    const ra = rankOf[classifyActive(a, now, cutoff) ?? "upcoming"]; const rb = rankOf[classifyActive(b, now, cutoff) ?? "upcoming"];
    return ra !== rb ? ra - rb : +new Date(a.nextDueDate) - +new Date(b.nextDueDate);
  });
  const groups: Record<GroupKey, AgentReminderLog[]> = {
    overdue: worstFirst(manual.filter(isDueNow)),
    upcoming: manual.filter((l) => classifyActive(l, now, cutoff) === "upcoming"),
    chased: manual.filter((l) => humanChased(l) && classifyActive(l, now, cutoff) === null).sort((a, b) => +new Date(a.nextDueDate) - +new Date(b.nextDueDate)),
    autopilot: worstFirst(auto),
  };
  const anyActive = activeFiltered.length > 0 || enquiryEscalations.length > 0;
  const toggle = (k: GroupKey) => setCollapsed((c) => ({ ...c, [k]: !c[k] }));

  // counts drive the live toolbar subtitle + the content-aware column layout
  const needsCount = groups.overdue.length + enquiryEscalations.length;
  const primaryHas = needsCount > 0 || groups.upcoming.length > 0;
  const secondaryHas = groups.autopilot.length > 0 || groups.chased.length > 0;

  const toolbarSub = useMemo(() => {
    const parts: string[] = [];
    if (needsCount) parts.push(`${needsCount} need${needsCount === 1 ? "s" : ""} you`);
    if (groups.upcoming.length) parts.push(`${groups.upcoming.length} coming up`);
    if (groups.autopilot.length) parts.push(`${groups.autopilot.length} on autopilot`);
    if (groups.chased.length && parts.length < 3) parts.push(`${groups.chased.length} awaiting reply`);
    return parts.slice(0, 3).join(" · ");
  }, [needsCount, groups.upcoming.length, groups.autopilot.length, groups.chased.length]);

  // dynamic sub for Needs your attention — the escalated/overdue/due-today breakdown
  const needsSub = useMemo(() => {
    let esc = 0, ovd = 0, due = 0;
    for (const l of groups.overdue) { const c = classifyActive(l, now, cutoff); if (c === "escalated") esc++; else if (c === "overdue") ovd++; else if (c === "due_today") due++; }
    const parts: string[] = [];
    if (esc) parts.push(`${esc} escalated`);
    if (ovd) parts.push(`${ovd} overdue`);
    if (due) parts.push(`${due} due today`);
    if (enquiryEscalations.length) parts.push(`${enquiryEscalations.length} enquiry ${enquiryEscalations.length === 1 ? "chase" : "chases"}`);
    return parts.slice(0, 3).join(", ") || SECTIONS.overdue.sub;
  }, [groups.overdue, enquiryEscalations.length, now, cutoff]);

  const fileProps = (gk: GroupKey) => ({
    groupKey: gk, milestoneInfo, autopilot, hideChase, currentUserId, loading, exitingIds, now, cutoff,
    onComplete: handleComplete, onChased: handleChased, onSnooze: handleSnooze,
    onChasedAll: handleChasedAll, onSnoozeAll: handleSnoozeAll, onCompleteAll: handleCompleteAll,
  });

  const sideOpts = [
    { value: "all" as const, label: "All" },
    { value: "seller" as const, label: "Seller" },
    { value: "buyer" as const, label: "Buyer" },
  ];

  return (
    <div className="rem">
      {/* Command bar — bounded search + travelling-glass side filter + quiet Snoozed switch */}
      <div className="rem-toolbar">
        <div className="rem-toolbar-l">
          <h2 className="rem-title">Reminders</h2>
          {view === "active" && toolbarSub && <p className="rem-sub" aria-live="polite">{toolbarSub}</p>}
        </div>
        <div className="rem-toolbar-r">
          <label className="rem-search">
            <MagnifyingGlass size={15} weight="bold" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search address or reminder" aria-label="Search reminders" />
          </label>
          <div className="hw-tabs-wrap rem-tabs">
            <Client fallback={<div className="hw-tabs-fallback">{sideOpts.map((o) => <button key={o.value} type="button" className="hw-tab-fb" data-on={o.value === side || undefined} onClick={() => setSide(o.value)}>{o.label}</button>)}</div>}>
              <GlassStyles />
              <GlassTabs<typeof side> aria-label="Filter by side" value={side} onValueChange={setSide} options={sideOpts} size="md" highlightClassName="bg-white dark:bg-neutral-700" />
            </Client>
          </div>
          <button type="button" className={`rem-snoozed${view === "snoozed" ? " is-active" : ""}`} aria-pressed={view === "snoozed"} onClick={() => setView((v) => (v === "active" ? "snoozed" : "active"))}>
            {view === "active" ? <>Snoozed{snoozedCount ? <b> {snoozedCount}</b> : ""}</> : <>← Active</>}
          </button>
        </div>
      </div>

      {view === "snoozed" ? (
        <SnoozedView groups={groupByFile(snoozedFiltered)} milestoneInfo={milestoneInfo} loading={loading} exitingIds={exitingIds} onWake={handleWakeup} onSnooze={handleSnooze} onBack={() => setView("active")} filtered={!!q || side !== "all"} />
      ) : !anyActive ? (
        <section className="hw-card fg-surface rem-sec rem-allclear">
          <div className="rem-secbody-inner">
            <PositiveEmpty
              heading={q || side !== "all" ? "No matches" : "You're all caught up"}
              text={q || side !== "all" ? "No active reminders match this view." : "Nothing needs chasing right now. Snoozed chases wait under Snoozed."} />
          </div>
        </section>
      ) : (
        <div className="rem-canvas" data-cols={secondaryHas ? 2 : 1}>
          <div className="rem-col">
            {!primaryHas ? (
              <SectionReveal order={0}>
                <section className="hw-card fg-surface rem-sec rem-allclear">
                  <div className="rem-secbody-inner"><PositiveEmpty heading="You're on top of it" text="Nothing needs you right now. What's running is in the next column." /></div>
                </section>
              </SectionReveal>
            ) : (
              [SECTIONS.overdue, SECTIONS.upcoming].map((def, i) => {
                const sectionLogs = groups[def.key];
                const enq = def.key === "overdue" ? enquiryEscalations : [];
                const count = sectionLogs.length + enq.length;
                if (count === 0) return null;
                return (
                  <SectionReveal key={def.key} order={i}>
                    <SectionCard tone={def.tone} icon={def.icon} title={def.title} sub={def.key === "overdue" ? needsSub : def.sub} count={count} open={!collapsed[def.key]} onToggle={() => toggle(def.key)}>
                      {groupByFile(sectionLogs).map((g) => <FileCard key={`${def.key}-${g.txId}`} group={g} {...fileProps(def.key)} />)}
                      {enq.map((e) => <EnquiryCard key={e.transactionId} reminder={e} />)}
                    </SectionCard>
                  </SectionReveal>
                );
              })
            )}
          </div>

          {secondaryHas && (
            <div className="rem-col rem-col-aux">
              {[SECTIONS.autopilot, SECTIONS.chased].map((def, i) => {
                const sectionLogs = groups[def.key];
                if (sectionLogs.length === 0) return null;
                return (
                  <SectionReveal key={def.key} order={i + 2}>
                    <SectionCard tone={def.tone} icon={def.icon} title={def.title} sub={def.sub} count={sectionLogs.length} open={!collapsed[def.key]} onToggle={() => toggle(def.key)}>
                      {groupByFile(sectionLogs).map((g) => <FileCard key={`${def.key}-${g.txId}`} group={g} {...fileProps(def.key)} />)}
                    </SectionCard>
                  </SectionReveal>
                );
              })}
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

export default RemindersWorkspace;
